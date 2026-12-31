import {randomUUID} from 'node:crypto'

function requireOrder(ok,status=409){
  if(!ok)throw Object.assign(Error('order'),{status})
}
const positive=n=>Number.isSafeInteger(n)&&n>0
const https=url=>typeof url==='string'&&/^https:\/\//.test(url)&&URL.canParse(url)

// One configured product. The adapter must look up a durable attempt key,
// distinguish an authoritative absence (null) from failure, and deduplicate it.
export function createOrders({db,provider,offer,merchant,now=Date.now,timeout=8000}){
  requireOrder(['product','title','description','version','terms'].every(k=>typeof offer[k]==='string'&&offer[k].trim())&&
    positive(offer.amount)&&positive(offer.opens)&&/^[A-Z]{3}$/.test(offer.currency)&&https(offer.support)&&merchant&&provider)
  db.exec(`CREATE TABLE IF NOT EXISTS orders(
    id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE RESTRICT,
    product TEXT NOT NULL, snapshot TEXT NOT NULL, merchant TEXT NOT NULL,
    created INTEGER NOT NULL, attempt TEXT UNIQUE NOT NULL, payment TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending', paidAt INTEGER, UNIQUE(user,product)
  ) STRICT;`)
  const read=db.prepare('SELECT * FROM orders WHERE user=? AND product=?')
  const insert=db.prepare(`INSERT INTO orders(id,user,product,snapshot,merchant,created,attempt)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(user,product) DO NOTHING`)
  const update=db.prepare(`UPDATE orders SET status=?,payment=?,paidAt=? WHERE id=?
    AND status='pending' AND (payment IS NULL OR payment=?)`)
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
      if(p===null&&!row.payment&&row.merchant===merchant&&row.snapshot===JSON.stringify(offer)){
        if(!buy)return {retry:true}
        p=await remote('create',{...input})
      }
    }catch{return}
    if(!p||!Object.keys(input).every(k=>p[k]===input[k])||
      typeof p.payment!=='string'||!p.payment||!['pending','paid','cancelled'].includes(p.status))return
    if(p.status==='paid'&&!positive(p.paidAt))return
    const saved=update.run(p.status,p.payment,p.status==='paid'?p.paidAt:null,row.id,p.payment)
    if(saved.changes&&p.status==='pending'&&https(p.url))return {url:p.url}
  }
  async function run(user,action,body){
    requireOrder(['read','buy','check'].includes(action),404)
    if(action==='buy'){
      requireOrder(body?.version===offer.version&&Object.keys(body).length===1)
      insert.run(randomUUID(),user,offer.product,JSON.stringify(offer),merchant,now(),randomUUID())
    }
    let row=read.get(user,offer.product),next
    if(action==='check')requireOrder(row&&row.id===body?.id,404)
    if(row?.status==='pending'&&action!=='read'){
      if(!active.has(row.id))active.set(row.id,reconcile(row,action==='buy').finally(()=>active.delete(row.id)))
      next=await active.get(row.id)
      row=read.get(user,offer.product)
    }
    const order=row?{id:row.id,created:row.created,offer:JSON.parse(row.snapshot),status:row.status,
      paidAt:row.paidAt,...(row.status==='pending'?next:{})}:null
    return {offer,order,access:'closed'}
  }
  return {run}
}
