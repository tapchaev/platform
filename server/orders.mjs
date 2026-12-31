import {createHash,randomUUID} from 'node:crypto'

function requireOrder(ok,status=409){
  if(!ok)throw Object.assign(Error('order'),{status})
}
const positive=n=>Number.isSafeInteger(n)&&n>0
const https=url=>typeof url==='string'&&/^https:\/\//.test(url)&&URL.canParse(url)

// One configured product. The adapter must look up a durable attempt key,
// distinguish an authoritative absence (null) from failure, and deduplicate it.
export function createOrders({db,provider,offer:config,merchant,now=Date.now,timeout=8000,requireAcceptance=false}){
  const fields=['product','title','description','version','terms','support','amount','currency','opens']
  const offer=Object.freeze(Object.fromEntries(fields.map(k=>[k,config[k]])))
  requireOrder(['product','title','description','version','terms'].every(k=>typeof offer[k]==='string'&&offer[k].trim())&&
    positive(offer.amount)&&positive(offer.opens)&&/^[A-Z]{3}$/.test(offer.currency)&&https(offer.support)&&merchant&&provider)
  db.exec(`CREATE TABLE IF NOT EXISTS orders(
    id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE RESTRICT,
    product TEXT NOT NULL, snapshot TEXT NOT NULL, merchant TEXT NOT NULL,
    created INTEGER NOT NULL, attempt TEXT UNIQUE NOT NULL, payment TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending', paidAt INTEGER, UNIQUE(user,product)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT;
  CREATE TABLE IF NOT EXISTS refunds(
    sale TEXT PRIMARY KEY REFERENCES orders, request TEXT UNIQUE NOT NULL,
    requested INTEGER NOT NULL, refund TEXT UNIQUE, refundedAt INTEGER
  ) STRICT;
  CREATE TABLE IF NOT EXISTS receipts(
    sale TEXT NOT NULL REFERENCES orders, kind TEXT NOT NULL, created INTEGER NOT NULL,
    PRIMARY KEY(sale,kind)
  ) STRICT;
  CREATE TRIGGER IF NOT EXISTS receipt_paid AFTER UPDATE OF status ON orders
    WHEN NEW.status='paid' BEGIN
      INSERT OR IGNORE INTO receipts VALUES(NEW.id,'paid',NEW.paidAt);
    END;
  CREATE TRIGGER IF NOT EXISTS receipt_refunded AFTER UPDATE OF refundedAt ON refunds
    WHEN NEW.refundedAt IS NOT NULL BEGIN
      UPDATE orders SET status='refunded' WHERE id=NEW.sale;
      INSERT OR IGNORE INTO receipts VALUES(NEW.sale,'refunded',NEW.refundedAt);
    END;
  INSERT OR IGNORE INTO receipts SELECT id,'paid',paidAt FROM orders WHERE paidAt IS NOT NULL;`)
  const snapshot=JSON.stringify(offer)
  const digest=text=>createHash('sha256').update(text).digest('hex')
  const approval=requireAcceptance?digest(snapshot):undefined
  if(approval)db.exec(`CREATE TABLE IF NOT EXISTS order_acceptances(
    sale TEXT PRIMARY KEY REFERENCES orders, digest TEXT NOT NULL, accepted INTEGER NOT NULL
  ) STRICT`)
  const read=db.prepare('SELECT * FROM orders WHERE user=? AND product=?')
  const consent=approval&&db.prepare('SELECT digest FROM order_acceptances WHERE sale=?')
  // An existing checkout belongs to the terms the buyer saw, even when
  // two versions of the catalogue serve different browser tabs.
  function checkout(row){
    if(!row)return {version:offer.version,approval}
    if(row.merchant!==merchant)return null
    if(!approval)return row.snapshot===snapshot?{version:offer.version}:null
    const accepted=consent.get(row.id)?.digest
    if(accepted!==digest(row.snapshot))return null
    return {version:JSON.parse(row.snapshot).version,approval:accepted}
  }
  const insert=db.prepare(`INSERT INTO orders(id,user,product,snapshot,merchant,created,attempt)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(user,product) DO NOTHING`)
  const update=db.prepare(`UPDATE orders SET status=?,payment=?,paidAt=? WHERE id=?
    AND status='pending' AND (payment IS NULL OR payment=?)`)
  const locked=()=>!!db.prepare('SELECT 1 FROM recovery_lock').get()
  const active=new Map()
  function intent(row){
    const {amount,currency}=JSON.parse(row.snapshot)
    return {id:row.id,attempt:row.attempt,product:row.product,merchant:row.merchant,amount,currency,capture:true}
  }
  async function remote(method,arg){
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),timeout)
    try{
      return await Promise.race([
        new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('timeout')))),
        provider[method](arg,controller.signal)
      ])
    }finally{clearTimeout(timer)}
  }
  async function reconcile(row,buy){
    const input=intent(row)
    let p
    try{
      p=await remote('find',row.attempt)
      if(p===null&&!row.payment&&checkout(row)){
        if(!buy)return {retry:true}
        p=await remote('create',{...input})
      }
    }catch{return}
    return recordPayment(row,p)
  }
  function recordPayment(row,p){
    const input=intent(row)
    if(!p||!Object.keys(input).every(k=>p[k]===input[k])||
      typeof p.payment!=='string'||!p.payment||!['pending','paid','cancelled','refunded'].includes(p.status))return
    if(p.status==='refunded'){
      if(!positive(p.paidAt)||!positive(p.refundedAt)||p.refundedAt<p.paidAt||
        typeof p.refund!=='string'||!p.refund)return
      db.exec('BEGIN IMMEDIATE')
      try{
        update.run('paid',p.payment,p.paidAt,row.id,p.payment)
        const current=read.get(row.user,row.product)
        if(current.payment===p.payment&&current.paidAt===p.paidAt&&['paid','refunding','refund_failed'].includes(current.status)){
          db.prepare('INSERT OR IGNORE INTO refunds(sale,request,requested) VALUES(?,?,?)')
            .run(row.id,'external:'+p.refund,p.refundedAt)
          db.prepare('UPDATE refunds SET refund=?,refundedAt=? WHERE sale=? AND refundedAt IS NULL')
            .run(p.refund,p.refundedAt,row.id)
        }
        db.exec('COMMIT')
      }catch(error){db.exec('ROLLBACK');throw error}
      return
    }
    if(p.status==='paid'&&!positive(p.paidAt))return
    if(row.status==='refunding')return p.status==='paid'&&p.payment===row.payment&&p.paidAt===row.paidAt
    const saved=update.run(p.status,p.payment,p.status==='paid'?p.paidAt:null,row.id,p.payment)
    if(saved.changes&&p.status==='pending'&&https(p.url)&&new URL(p.url).origin===provider.checkoutOrigin)
      return {url:p.url}
  }
  function paymentCheck(row,buy){
    if(!active.has(row.id))active.set(row.id,reconcile(row,buy).finally(()=>active.delete(row.id)))
    return active.get(row.id)
  }
  function requestRefund(row){
    db.exec('BEGIN IMMEDIATE')
    try{
      const changed=db.prepare("UPDATE orders SET status='refunding' WHERE id=? AND status='paid'").run(row.id)
      if(changed.changes)db.prepare('INSERT INTO refunds(sale,request,requested) VALUES(?,?,?)').run(row.id,randomUUID(),now())
      db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  async function reconcileRefund(row){
    const {request}=db.prepare('SELECT request FROM refunds WHERE sale=?').get(row.id)
    const input={...intent(row),payment:row.payment,request}
    let result
    try{
      result=await remote('findRefund',request)
      if(result!==null&&!['refunded','refund_failed'].includes(result?.status))return reconcile(row,false)
      if(result===null){
        if(!await reconcile(row,false))return
        if(locked()||read.get(row.user,row.product).status!=='refunding')return
        result=await remote('refund',{...input})
      }
    }catch{return}
    if(!result||typeof result.refund!=='string'||!result.refund||!Object.keys(input).every(k=>input[k]===result[k]))return
    if(result.status==='refund_failed'){
      db.prepare("UPDATE orders SET status='refund_failed' WHERE id=? AND status='refunding'").run(row.id)
      return
    }
    if(result.status!=='refunded'||!positive(result.refundedAt)||result.refundedAt<row.paidAt)return
    db.prepare('UPDATE refunds SET refund=?,refundedAt=? WHERE request=? AND refundedAt IS NULL')
      .run(result.refund,result.refundedAt,request)
  }
  // The unique order is the source of the entitlement. No second mutable flag.
  // Call with the authenticated user for every protected server response.
  function access(user,product){
    if(product!==offer.product)return 'closed'
    try{
      const row=read.get(user,product)
      if(locked()||!['paid','refunding','refund_failed'].includes(row?.status)||!row.payment||!positive(row.paidAt))return 'closed'
      const saved=JSON.parse(row.snapshot)
      if(saved.product!==product||!positive(saved.opens))return 'closed'
      return now()>=saved.opens?'open':'waiting'
    }catch{throw Object.assign(Error('unavailable'),{status:503})}
  }
  async function run(user,action,body){
    requireOrder(['read','buy','check','refund'].includes(action),404)
    if(action==='buy'||action==='refund')requireOrder(!locked(),503)
    if(action==='buy'){
      const id=randomUUID(),created=now()
      db.exec('BEGIN IMMEDIATE')
      try{
        const terms=checkout(read.get(user,offer.product))
        requireOrder(terms&&body?.version===terms.version&&Object.keys(body).length===(approval?2:1))
        if(approval)requireOrder(body.accepted===terms.approval)
        const saved=insert.run(id,user,offer.product,snapshot,merchant,created,randomUUID())
        if(approval&&saved.changes)
          db.prepare('INSERT INTO order_acceptances VALUES(?,?,?)').run(id,approval,created)
        db.exec('COMMIT')
      }catch(error){db.exec('ROLLBACK');throw error}
    }
    let row=read.get(user,offer.product),next
    if(action==='check'||action==='refund')requireOrder(row&&row.id===body?.id,404)
    if(action==='refund'){
      requireOrder(['paid','refunding','refunded'].includes(row.status))
      if(row.status==='paid')requestRefund(row)
      row=read.get(user,offer.product)
    }
    if(row?.status==='refunding'&&action!=='read'){
      const key='refund:'+row.id
      if(!active.has(key))active.set(key,reconcileRefund(row).finally(()=>active.delete(key)))
      await active.get(key)
      row=read.get(user,offer.product)
    }
    if(['pending','paid','refund_failed'].includes(row?.status)&&action!=='read'){
      next=await paymentCheck(row,action==='buy')
      row=read.get(user,offer.product)
      // A shared read-only sweep can prove absence but cannot initiate payment.
      if(action==='buy'&&next?.retry&&row.status==='pending'&&!locked()){
        next=await paymentCheck(row,true)
        row=read.get(user,offer.product)
      }
    }
    const terms=checkout(row),recovering=locked()
    const order=row?{id:row.id,created:row.created,offer:JSON.parse(row.snapshot),status:row.status,
      paidAt:row.paidAt,receipts:db.prepare('SELECT kind,created FROM receipts WHERE sale=? ORDER BY created').all(row.id),...(terms&&row.status==='pending'&&!recovering?next:{})}:null
    return {offer:recovering?null:offer,order,approval:terms?.approval,access:access(user,offer.product),recovering}
  }
  // Only use authenticated provider lookups, never the incoming event's status.
  async function notify(event){
    const verified=await remote('verify',event)
    const refund=verified?.status==='refunded'
    const attempt=refund?verified.attempt:verified
    requireOrder(typeof attempt==='string'&&attempt,403)
    const row=db.prepare('SELECT * FROM orders WHERE attempt=? AND product=?').get(attempt,offer.product)
    requireOrder(row,404)
    // A check already in flight can carry a snapshot older than this event.
    await Promise.all([active.get(row.id),active.get('refund:'+row.id)])
    if(refund){
      recordPayment(row,verified)
      requireOrder(read.get(row.user,row.product).status==='refunded')
      return
    }
    await run(row.user,'check',{id:row.id})
  }
  async function sweep(){
    const due=db.prepare("SELECT id,user FROM orders WHERE product=? AND status IN ('pending','refunding','paid','refund_failed')")
    let failed=false
    for(const row of due.all(offer.product)){
      try{await run(row.user,'check',{id:row.id})}catch{failed=true}
    }
    if(failed)throw Error('reconciliation incomplete')
  }
  // Offline only. Require a complete merchant ledger with all pages, including
  // refunds. An unknown payment needs operator recovery from a later backup.
  async function resumeAfterRestore(){
    if(!locked())return
    await sweep()
    const report=await remote('ledger',{merchant,product:offer.product})
    requireOrder(report?.complete===true&&report.merchant===merchant&&report.product===offer.product&&Array.isArray(report.entries))
    const ledger=report.entries
    const stillPaid=new Set()
    const requests=db.prepare("SELECT orders.*,refunds.request FROM orders JOIN refunds ON orders.id=refunds.sale WHERE status IN ('refund_failed','refunding')")
    const byAttempt=new Map(ledger.map(p=>[p.attempt,p]))
    for(const row of requests.all()){
      const refund=await remote('findRefund',row.request)
      if(row.status==='refunding'){
        // A saved request may predate its first POST. Keep the key and let
        // the next sweep submit it only after the whole ledger is verified.
        requireOrder(refund===null&&byAttempt.get(row.attempt)?.refundAbsent===true)
      }else{
        const expected={...intent(row),payment:row.payment,request:row.request}
        requireOrder(refund?.status==='refund_failed'&&Object.keys(expected).every(k=>refund[k]===expected[k]))
      }
      stillPaid.add(row.id)
    }
    const absent=new Set()
    const unbound=db.prepare("SELECT attempt FROM orders WHERE status='pending' AND payment IS NULL")
    for(const {attempt} of unbound.all()){
      if(await remote('find',attempt)===null)absent.add(attempt)
    }
    db.exec('BEGIN IMMEDIATE')
    try{
      const rows=db.prepare('SELECT * FROM orders').all()
      requireOrder(rows.length===ledger.length+absent.size)
      for(const row of rows){
        const p=byAttempt.get(row.attempt),expected=intent(row)
        requireOrder(row.product===offer.product&&row.merchant===merchant)
        if(absent.has(row.attempt)){
          requireOrder(!p&&row.status==='pending'&&!row.payment)
          continue
        }
        const status=stillPaid.has(row.id)?'paid':row.status
        requireOrder(p&&
          Object.keys(expected).every(k=>p[k]===expected[k])&&p.payment&&p.payment===row.payment&&
          p.status===status&&['pending','paid','refunded','cancelled'].includes(status))
        if(row.paidAt)requireOrder(p.paidAt===row.paidAt)
        if(row.status==='refunded'){
          const r=db.prepare('SELECT refund,refundedAt FROM refunds WHERE sale=?').get(row.id)
          requireOrder(r&&r.refund===p.refund&&r.refundedAt===p.refundedAt)
        }
      }
      db.exec('DELETE FROM recovery_lock; COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {run,notify,sweep,access,resumeAfterRestore}
}
