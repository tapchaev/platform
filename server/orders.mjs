import {createHash,randomUUID} from 'node:crypto'
import {isRehearsalFile} from './course-files.mjs'

function requireOrder(ok,status=409){
  if(!ok)throw Object.assign(Error('order'),{status})
}
const positive=n=>Number.isSafeInteger(n)&&n>0
// The signed offer and bank timestamp determine the term. The order stays
// paid after the last day. Never start the clock again on login or restore.
function period(offer,paidAt){
  if(offer.accessYears===undefined||!paidAt)return
  requireOrder(offer.accessYears===1&&positive(offer.opens)&&positive(paidAt))
  const accessFrom=Math.max(offer.opens,paidAt),moscow=3*3600000
  const date=new Date(accessFrom+moscow)
  const month=date.getUTCMonth()
  date.setUTCFullYear(date.getUTCFullYear()+1)
  if(date.getUTCMonth()!==month)date.setUTCDate(0) // Feb 29 → Feb 28 at the same local time
  const accessUntil=date.getTime()-moscow
  requireOrder(positive(accessUntil)&&accessUntil>accessFrom)
  return {accessFrom,accessUntil}
}
const https=url=>typeof url==='string'&&/^https:\/\//.test(url)&&URL.canParse(url)

// One configured product. The adapter must look up a durable attempt key,
// distinguish an authoritative absence (null) from failure, and deduplicate it.
export function createOrders({db,provider,offer:config,change,merchant,now=Date.now,timeout=8000,requireAcceptance=false,allowRepeat=false}){
  const fields=['product','title','description','version','terms','support','amount','currency','opens','accessYears']
  const digest=text=>createHash('sha256').update(text).digest('hex')
  function prepare(input){
    const offer=Object.freeze(Object.fromEntries(fields.filter(k=>input[k]!==undefined).map(k=>[k,input[k]])))
    requireOrder(offer.accessYears===undefined||offer.accessYears===1)
    requireOrder(['product','title','description','version','terms'].every(k=>typeof offer[k]==='string'&&offer[k].trim())&&
      positive(offer.amount)&&positive(offer.opens)&&/^[A-Z]{3}$/.test(offer.currency)&&https(offer.support)&&merchant&&provider)
    const snapshot=JSON.stringify(offer)
    return {offer,snapshot,approval:requireAcceptance?digest(snapshot):undefined}
  }
  const initial=prepare(config),{offer,snapshot,approval}=initial
  const nextPrice=change&&prepare(change.offer),changesAt=change?.at
  if(change)requireOrder(requireAcceptance&&positive(changesAt)&&nextPrice.offer.product===offer.product&&
    nextPrice.offer.currency===offer.currency&&nextPrice.offer.version!==offer.version&&nextPrice.offer.opens===offer.opens&&
    nextPrice.offer.accessYears===offer.accessYears)
  const quote=at=>nextPrice&&at>=changesAt?nextPrice:initial
  // The replacement policy is only a rehearsal with an isolated, temporary
  // database. Never change an existing shop's schema or terms on startup.
  const columns=db.prepare('PRAGMA table_info(orders)').all()
  requireOrder(!allowRepeat||requireAcceptance&&(!db.location()||
    isRehearsalFile(db)&&merchant==='100500'&&offer.accessYears===1))
  requireOrder(!columns.length||columns.some(c=>c.name==='previous')===allowRepeat)
  db.exec(`CREATE TABLE IF NOT EXISTS orders(
    id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE RESTRICT,
    product TEXT NOT NULL, snapshot TEXT NOT NULL, merchant TEXT NOT NULL,
    created INTEGER NOT NULL, attempt TEXT UNIQUE NOT NULL, payment TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending', paidAt INTEGER,
    ${allowRepeat?'previous TEXT UNIQUE REFERENCES orders(id)':'UNIQUE(user,product)'}
  ) STRICT;
  CREATE TABLE IF NOT EXISTS recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT;
  CREATE TABLE IF NOT EXISTS payment_methods(
    sale TEXT PRIMARY KEY REFERENCES orders, method TEXT NOT NULL
  ) STRICT;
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
  if(approval)db.exec(`CREATE TABLE IF NOT EXISTS order_acceptances(
    sale TEXT PRIMARY KEY REFERENCES orders, digest TEXT NOT NULL, accepted INTEGER NOT NULL
  ) STRICT`)
  if(allowRepeat)db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS first_order ON orders(user,product) WHERE previous IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS active_order ON orders(user,product) WHERE status IN ('pending','refunding');
    CREATE INDEX IF NOT EXISTS order_history ON orders(user,product,created);`)
  const read=db.prepare('SELECT * FROM orders WHERE user=? AND product=?'+
    (allowRepeat?' AND NOT EXISTS (SELECT 1 FROM orders newer WHERE newer.previous=orders.id)':''))
  const byId=db.prepare('SELECT * FROM orders WHERE id=?')
  // Capture starts a calendar term, even if the notification arrives much
  // later. Keep a contradictory timestamp out of the paid and renewal paths.
  function validCapture(row,paidAt,at){
    return positive(paidAt)&&(JSON.parse(row.snapshot).accessYears===undefined||
      (positive(row.created)&&row.created<=paidAt&&paidAt<=at))
  }
  const renewal=row=>['paid','refund_failed'].includes(row?.status)
  // first_order + UNIQUE(previous) give one chain. The transaction below
  // can extend it only after a cancellation, a refund, or the end of a term.
  function canReplace(row,at){
    if(!allowRepeat||!row||!checkout(row))return false
    if(['cancelled','refunded'].includes(row.status))return true
    return renewal(row)&&!!row.payment&&validCapture(row,row.paidAt,at)&&
      at>=period(JSON.parse(row.snapshot),row.paidAt)?.accessUntil
  }
  const consent=approval&&db.prepare('SELECT digest FROM order_acceptances WHERE sale=?')
  // An existing checkout belongs to the terms the buyer saw, even when
  // two versions of the catalogue serve different browser tabs.
  function checkout(row,current){
    if(!row)return {version:current.offer.version,approval:current.approval}
    if(row.merchant!==merchant)return null
    if(!approval)return row.snapshot===snapshot?{version:offer.version}:null
    const accepted=consent.get(row.id)?.digest
    if(accepted!==digest(row.snapshot))return null
    return {version:JSON.parse(row.snapshot).version,approval:accepted}
  }
  const insert=db.prepare(`INSERT INTO orders(id,user,product,snapshot,merchant,created,attempt${allowRepeat?',previous':''})
    VALUES(?,?,?,?,?,?,?${allowRepeat?',?':''})`)
  const update=db.prepare(`UPDATE orders SET status=?,payment=?,paidAt=? WHERE id=?
    AND status='pending' AND (payment IS NULL OR payment=?)`)
  const locked=()=>!!db.prepare('SELECT 1 FROM recovery_lock').get()
  const paidBy=db.prepare('SELECT method FROM payment_methods WHERE sale=?')
  const recordMethod=db.prepare('INSERT OR IGNORE INTO payment_methods(sale,method) VALUES(?,?)')
  function validMethod(id,method){
    const saved=paidBy.get(id)?.method
    // The provider may offer another method until capture. Never store
    // an instrument number, wallet identifier or arbitrary provider data.
    return (!saved||saved===method)&&(method===undefined||
      ['bank_card','sbp','yoo_money','sberbank','tinkoff_bank','alfa_pay'].includes(method))
  }
  const active=new Map()
  const unavailable=Symbol('provider unavailable')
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
    }catch{return unavailable}
    return recordPayment(row,p)
  }
  function recordPayment(row,p){
    const input=intent(row)
    if(!p||!Object.keys(input).every(k=>p[k]===input[k])||
      typeof p.payment!=='string'||!p.payment||!['pending','paid','cancelled','refunded'].includes(p.status)||
      row.payment&&row.payment!==p.payment||!validMethod(row.id,p.method)||
      row.paidAt&&(row.paidAt!==p.paidAt||!['paid','refunded'].includes(p.status)))return unavailable
    if(['paid','refunded'].includes(p.status)&&!validCapture(row,p.paidAt,now()))return unavailable
    if(p.status==='refunded'){
      if(!positive(p.refundedAt)||p.refundedAt<p.paidAt||
        typeof p.refund!=='string'||!p.refund)return unavailable
      db.exec('BEGIN IMMEDIATE')
      try{
        update.run('paid',p.payment,p.paidAt,row.id,p.payment)
        const current=byId.get(row.id)
        if(current.payment===p.payment&&current.paidAt===p.paidAt&&['paid','refunding','refund_failed'].includes(current.status)){
          if(p.method)recordMethod.run(row.id,p.method)
          db.prepare('INSERT OR IGNORE INTO refunds(sale,request,requested) VALUES(?,?,?)')
            .run(row.id,'external:'+p.refund,p.refundedAt)
          db.prepare('UPDATE refunds SET refund=?,refundedAt=? WHERE sale=? AND refundedAt IS NULL')
            .run(p.refund,p.refundedAt,row.id)
        }
        db.exec('COMMIT')
      }catch(error){db.exec('ROLLBACK');throw error}
      return
    }
    if(row.status==='refunding')return p.status==='paid'&&p.payment===row.payment&&p.paidAt===row.paidAt?true:unavailable
    if(p.status==='paid'){
      db.exec('BEGIN IMMEDIATE')
      try{
        const saved=update.run('paid',p.payment,p.paidAt,row.id,p.payment)
        if(saved.changes&&p.method)recordMethod.run(row.id,p.method)
        db.exec('COMMIT')
      }catch(error){db.exec('ROLLBACK');throw error}
      return
    }
    const saved=update.run(p.status,p.payment,null,row.id,p.payment)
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
      if(result?.status==='pending')return reconcile(row,false)
      if(result===null){
        const verified=await reconcile(row,false)
        if(verified!==true)return verified
        if(locked()||byId.get(row.id).status!=='refunding')return
        result=await remote('refund',{...input,...paidBy.get(row.id)})
      }
    }catch{return unavailable}
    if(result?.status==='pending')return
    if(!result||typeof result.refund!=='string'||!result.refund||!Object.keys(input).every(k=>input[k]===result[k]))return unavailable
    if(result.status==='refund_failed'){
      db.prepare("UPDATE orders SET status='refund_failed' WHERE id=? AND status='refunding'").run(row.id)
      return
    }
    if(result.status!=='refunded'||!positive(result.refundedAt)||result.refundedAt<row.paidAt)return unavailable
    db.prepare('UPDATE refunds SET refund=?,refundedAt=? WHERE request=? AND refundedAt IS NULL')
      .run(result.refund,result.refundedAt,request)
  }
  // Only the current order can grant access. No second mutable flag.
  // Call with the authenticated user for every protected server response.
  const access=(user,product)=>accessAt(user,product,now())
  function accessAt(user,product,at){
    if(product!==offer.product)return 'closed'
    try{
      const row=read.get(user,product)
      if(locked()||!['paid','refunding','refund_failed'].includes(row?.status)||!row.payment||!validCapture(row,row.paidAt,at))return 'closed'
      const saved=JSON.parse(row.snapshot)
      if(saved.product!==product||!positive(saved.opens)||approval&&!checkout(row))return 'closed'
      const term=period(saved,row.paidAt)
      if(term&&at>=term.accessUntil)return 'expired'
      return at>=(term?.accessFrom??saved.opens)?'open':'waiting'
    }catch{throw Object.assign(Error('unavailable'),{status:503})}
  }
  const receipts=db.prepare('SELECT kind,created FROM receipts WHERE sale=? ORDER BY created,kind')
  const history=allowRepeat&&db.prepare('SELECT * FROM orders WHERE user=? AND product=? AND id<>? ORDER BY created DESC,rowid DESC')
  function summary(row){
    const saved=JSON.parse(row.snapshot)
    return {id:row.id,created:row.created,offer:saved,status:row.status,...period(saved,row.paidAt),
      paidAt:row.paidAt,...paidBy.get(row.id),receipts:receipts.all(row.id)}
  }
  function purchase(user,body,verified){
    db.exec('BEGIN IMMEDIATE')
    try{
      requireOrder(!locked(),503)
      const current=read.get(user,offer.product)
      const created=now(),price=quote(created)
      const replace=body?.replaces===current?.id&&canReplace(current,created)
      if(replace&&renewal(current))requireOrder(verified===current.id)
      const previous=replace?current.id:current?.previous
      const terms=checkout(replace?null:current,price)
      // Replaying the same form can only resume the order it created.
      // A stale form may neither start nor pay for a later order.
      requireOrder(terms&&body?.version===terms.version&&Object.keys(body).length===1+Number(!!approval)+Number(!!previous))
      if(previous)requireOrder(body.replaces===previous)
      if(approval)requireOrder(body.accepted===terms.approval)
      if(!current||replace){
        const id=randomUUID()
        insert.run(id,user,offer.product,price.snapshot,merchant,created,randomUUID(),...allowRepeat?[previous||null]:[])
        if(approval)db.prepare('INSERT INTO order_acceptances VALUES(?,?,?)').run(id,price.approval,created)
      }
      db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  async function run(user,action,body,background=false){
    requireOrder(['read','buy','check','refund'].includes(action),404)
    if(action==='buy'||action==='refund')requireOrder(!locked(),503)
    if(action==='buy'){
      // Re-read the bank on submit. A tab may still contain an old renewal
      // form after the merchant discovered a conflicting capture date.
      const old=body?.replaces&&read.get(user,offer.product)
      let verified
      if(renewal(old)&&old.id===body.replaces&&canReplace(old,now())){
        // A sweep may still be returning a snapshot taken before this click.
        await active.get(old.id)
        requireOrder(await paymentCheck(old,false)!==unavailable)
        verified=old.id
      }
      purchase(user,body,verified)
    }
    let row=read.get(user,offer.product),next,refund
    const original=row?.id
    if(action==='check'||action==='refund')requireOrder(row&&row.id===body?.id,404)
    if(action==='refund'){
      requireOrder(['paid','refunding','refunded'].includes(row.status))
      if(row.status==='paid')requestRefund(row)
      row=read.get(user,offer.product)
    }
    if(row?.status==='refunding'&&action!=='read'){
      const key='refund:'+row.id
      if(!active.has(key))active.set(key,reconcileRefund(row).finally(()=>active.delete(key)))
      refund=await active.get(key)
      if(background&&refund===unavailable)throw Error('refund lookup incomplete')
      row=read.get(user,offer.product)
    }
    const verifyRenewal=action==='read'&&!locked()&&renewal(row)&&canReplace(row,now())
    if(row?.id===original&&['pending','paid','refund_failed'].includes(row?.status)&&(action!=='read'||verifyRenewal)){
      next=await paymentCheck(row,action==='buy')
      if(background&&next===unavailable)throw Error('payment lookup incomplete')
      row=read.get(user,offer.product)
      // A shared read-only sweep can prove absence but cannot initiate payment.
      if(action==='buy'&&row.id===original&&next?.retry&&row.status==='pending'&&!locked()){
        next=await paymentCheck(row,true)
        row=read.get(user,offer.product)
      }
    }
    if(background)return
    const at=now(),price=quote(at),terms=checkout(row,price),recovering=locked()
    const order=row?summary(row):null
    if(order&&terms&&row.id===original&&row.status==='pending'&&!recovering&&next!==unavailable)Object.assign(order,next)
    const result={offer:recovering?null:price.offer,order,approval:terms?.approval,access:accessAt(user,offer.product,at),recovering}
    if(order?.accessUntil&&['open','waiting'].includes(result.access))result.serverTime=at
    if(!recovering&&row?.id===original&&(next===unavailable||refund===unavailable))result.unavailable=true
    if(allowRepeat&&!recovering)result.started=at>=price.offer.opens
    if(!recovering&&!result.unavailable&&canReplace(row,at)&&
      (!renewal(row)||row.id===original&&(verifyRenewal||action!=='read')))result.reorder={approval:price.approval}
    if(!recovering&&row?.previous){
      order.replaces=row.previous
      result.history=history.all(user,offer.product,row.id).map(summary)
    }
    return result
  }
  // Only use authenticated provider lookups, never the incoming event's status.
  async function notify(event){
    const verified=await remote('verify',event)
    const snapshot=['paid','cancelled','refunded'].includes(verified?.status)
    const attempt=snapshot?verified.attempt:verified
    requireOrder(typeof attempt==='string'&&attempt,403)
    const row=db.prepare('SELECT * FROM orders WHERE attempt=? AND product=?').get(attempt,offer.product)
    requireOrder(row,404)
    // A check already in flight can carry a snapshot older than this event.
    await Promise.all([active.get(row.id),active.get('refund:'+row.id)])
    if(allowRepeat&&read.get(row.user,row.product).id!==row.id){
      await checkHistorical(row.id)
      return
    }
    if(snapshot){
      const current=byId.get(row.id)
      requireOrder(recordPayment(current,verified)!==unavailable)
      const saved=byId.get(row.id)
      // An older paid notification cannot undo a later refund.
      requireOrder(saved.payment===verified.payment&&(saved.status===verified.status||
        verified.status==='paid'&&['refunding','refund_failed','refunded'].includes(saved.status)))
      return
    }
    // Some local adapters only return an attempt key. The lookup must
    // complete before the transport acknowledges such an event.
    try{await run(row.user,'check',{id:row.id},true)}
    catch{throw Object.assign(Error('reconciliation'),{status:503})}
  }
  // The recurring check has separate budgets for unsettled orders and older
  // sales. Continue beyond the last row, then wrap without repeating a row.
  // Recovery and an operator-initiated check still examine the entire ledger.
  function rotation(status){
    let cursor=0
    const select='SELECT rowid AS position,id,user FROM orders WHERE product=? AND status IN ('+status+')'
    const forward=db.prepare(select+' AND rowid>? ORDER BY rowid LIMIT ?')
    const start=db.prepare(select+' AND rowid<=? ORDER BY rowid LIMIT ?')
    return ()=>{
      const rows=forward.all(offer.product,cursor,16)
      if(cursor&&rows.length<16)rows.push(...start.all(offer.product,cursor,16-rows.length))
      cursor=rows.at(-1)?.position||0
      return rows
    }
  }
  const pending=rotation("'pending','refunding'"),previous=rotation("'paid','refund_failed'")
  const stats={lastAttemptAt:null,lastSuccessfulAt:null,checked:0}
  // Do not feed an older sale into run('check'), which deliberately accepts
  // only the current order. Reconcile it by its own immutable attempt key.
  async function checkHistorical(id){
    const row=byId.get(id)
    if(!['paid','refund_failed'].includes(row?.status))return
    if(await paymentCheck(row,false)===unavailable)throw Error('payment lookup incomplete')
  }
  async function sweep({background=false}={}){
    if(background){stats.lastAttemptAt=now();stats.checked=0}
    const rows=background?[...pending(),...previous()]:
      db.prepare("SELECT id,user FROM orders WHERE product=? AND status IN ('pending','refunding','paid','refund_failed')").all(offer.product)
    let failed=false
    for(const row of rows){
      try{
        if(allowRepeat&&read.get(row.user,offer.product)?.id!==row.id)await checkHistorical(row.id)
        else await run(row.user,'check',{id:row.id},background)
      }catch{failed=true}
      if(background)stats.checked++
    }
    if(failed)throw Error('reconciliation incomplete')
    if(background)stats.lastSuccessfulAt=now()
  }
  // Offline only. Require a complete merchant ledger with all pages, including
  // refunds. An unknown payment needs operator recovery from a later backup.
  async function resumeAfterRestore(beforeUnlock){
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
        if(['paid','refunded'].includes(status)){
          requireOrder(validCapture(row,row.paidAt,now())&&p.paidAt===row.paidAt&&validMethod(row.id,p.method))
          if(p.method)recordMethod.run(row.id,p.method)
        }else requireOrder(row.paidAt===null&&!paidBy.get(row.id))
        if(row.status==='refunded'){
          const r=db.prepare('SELECT refund,refundedAt FROM refunds WHERE sale=?').get(row.id)
          requireOrder(r&&r.refund===p.refund&&r.refundedAt===p.refundedAt)
        }
      }
      // Receipts are derived exclusively from the two verified events. A
      // missing, extra or mistimed entry must never silently pass a restore.
      const inconsistent=db.prepare(`WITH expected(sale,kind,created) AS (
        SELECT id,'paid',paidAt FROM orders WHERE paidAt IS NOT NULL
        UNION ALL SELECT sale,'refunded',refundedAt FROM refunds WHERE refundedAt IS NOT NULL
      ) SELECT 1 WHERE EXISTS(SELECT * FROM expected EXCEPT SELECT sale,kind,created FROM receipts)
        OR EXISTS(SELECT sale,kind,created FROM receipts EXCEPT SELECT * FROM expected)`).get()
      if(inconsistent)throw Error('receipts differ')
      if(beforeUnlock&&beforeUnlock()!==undefined)throw Error('expected synchronous restore checks')
      db.exec('DELETE FROM recovery_lock; COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {run,notify,sweep,access,resumeAfterRestore,recovering:locked,reconciliation:()=>({...stats})}
}
