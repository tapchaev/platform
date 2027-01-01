import test from 'node:test'
import assert from 'node:assert/strict'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {createFixture} from '../server/account-fixture.mjs'
import {createYooKassa} from '../server/yookassa.mjs'
import {startPreview} from '../server/account-preview.mjs'

const offer={version:'v1',title:'Тест',description:'Материалы',terms:'Учебные условия',
  product:'course',amount:12345,currency:'RUB',opens:1,support:'https://example.invalid/help'}

// Two store instances can serve consecutive editions of one catalogue.
// Both use the same local bank and synthetic SQLite database, with no network.
function stand(t){
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'first',1,1),(2,'second',1,1)")
  let clock=1_000_000_000
  const now=()=>clock,bank=createFixture(now)
  const provider=createYooKassa({db,shopId:'100500',key:'test_fixture',method:'sbp',now,
    returnUrl:'http://127.0.0.1:8123/',fetch:(...args)=>bank.fetch(...args),shopCreatedAt:new Date(clock-60000).toISOString()})
  const open=(amount=offer.amount)=>createOrders({db,now,offer:{...offer,amount},merchant:'100500',
    allowRepeat:true,requireAcceptance:true,provider})
  const first=open()
  const pay=id=>db.prepare('SELECT payment FROM orders WHERE id=?').get(id).payment
  const initial=async()=>({version:offer.version,accepted:(await first.run(1,'read')).approval})
  return {db,bank,provider,first,open,initial,pay,now,tick:()=>clock+=60000}
}

test('несовпавшая сумма не подтверждает фоновую сверку оплаты или возврата',async t=>{
  const {bank,provider,first,initial,pay,tick,now}=stand(t)
  const {order}=await first.run(1,'buy',await initial())
  const sweep=()=>first.sweep({background:true})
  const checked=()=>first.reconciliation().lastSuccessfulAt
  await sweep()
  const before=now()
  assert.equal(checked(),before)
  assert.ok(bank.decide(pay(order.id),true))
  tick()
  const transport=bank.fetch
  bank.fetch=async(...args)=>{
    const data=await (await transport(...args)).json()
    data.amount.value='124.45'
    return Response.json(data)
  }
  await assert.rejects(sweep(),/reconciliation incomplete/)
  assert.equal(checked(),before)
  assert.equal(first.access(1,'course'),'closed')
  bank.fetch=transport
  await sweep()
  const paid=now()
  assert.equal(checked(),paid)
  assert.equal(first.access(1,'course'),'open')

  // The bank has processed the refund but its reply never reached the site.
  const refund=provider.refund
  provider.refund=async(...args)=>{await refund(...args);throw Error('lost response')}
  tick()
  const pending=await first.run(1,'refund',{id:order.id})
  assert.equal(pending.order.status,'refunding')
  assert.equal(bank.counts.refunded,1)
  const find=provider.findRefund
  provider.findRefund=async(...args)=>({...await find(...args),amount:12445})
  await assert.rejects(sweep(),/reconciliation incomplete/)
  assert.equal(checked(),paid)
  assert.equal((await first.run(1,'read')).order.receipts.length,1)
  provider.findRefund=find
  await sweep()
  const settled=await first.run(1,'read')
  assert.equal(checked(),now())
  assert.equal(settled.order.status,'refunded')
  assert.deepEqual(settled.order.receipts.map(e=>e.kind),['paid','refunded'])
  assert.equal(settled.access,'closed')
  assert.deepEqual(bank.counts,{created:1,captured:1,refunded:1})
})

test('запоздавшая проверка до отмены не направляет старую вкладку к оплате нового заказа',async t=>{
  const {first,open,initial,bank,pay}=stand(t)
  const form=await initial(),{order}=await first.run(1,'buy',form)
  const sent=Promise.withResolvers(),release=Promise.withResolvers()
  const transport=bank.fetch
  bank.fetch=async(...args)=>{
    const prior=await transport(...args)
    bank.fetch=transport
    sent.resolve()
    await release.promise
    return prior
  }
  const delayed=first.run(1,'buy',form)
  await sent.promise
  assert.ok(bank.decide(pay(order.id),false))
  const second=open(15000)
  const cancelled=await second.run(1,'check',{id:order.id})
  const again={version:form.version,accepted:cancelled.reorder.approval,replaces:order.id}
  const current=await second.run(1,'buy',again)
  release.resolve()
  const stale=await delayed
  assert.ok(current.order.url)
  assert.notEqual(current.order.id,order.id)
  assert.equal(stale.order.id,current.order.id)
  assert.equal(stale.order.url,undefined)
  assert.equal(stale.order.retry,undefined)
  assert.equal(stale.history[0].status,'cancelled')
  await assert.rejects(first.run(1,'buy',form),{status:409})
  await assert.rejects(first.run(1,'refund',{id:order.id}),{status:404})
  await assert.rejects(second.run(2,'buy',again),{status:409})
  assert.deepEqual(bank.counts,{created:2,captured:0,refunded:0})
})

test('замена после отмены и потери ответа использует одну принятую цену при смене каталога',async t=>{
  const {first,open,initial,bank,pay,db}=stand(t)
  const form=await initial(),{order}=await first.run(1,'buy',form)
  assert.ok(bank.decide(pay(order.id),false))
  const second=open(15000)
  const closed=await second.run(1,'check',{id:order.id})
  const repeat={version:form.version,replaces:order.id,accepted:closed.reorder.approval}
  await assert.rejects(second.run(1,'buy',{...form,replaces:order.id}),{status:409})
  const transport=bank.fetch
  bank.fetch=async(url,request)=>{
    const result=await transport(url,request)
    if(request.method==='POST'){
      bank.fetch=transport
      throw Error('lost response')
    }
    return result
  }
  const pending=await second.run(1,'buy',repeat)
  assert.equal(pending.order.url,undefined)
  assert.equal(bank.counts.created,2)
  const id=pending.order.id,newer=open(25000)
  const parallel=(action,body)=>Promise.all(Array.from({length:24},(_,i)=>
    (i%2?second:newer).run(1,action,body)))
  const attempts=await parallel('buy',repeat)
  assert.ok(attempts.every(r=>r.order.id===id&&r.order.url&&r.order.offer.amount===15000))
  assert.equal(new Set(attempts.map(r=>r.order.url)).size,1)
  assert.ok(bank.decide(pay(id),true))
  const paid=await newer.run(1,'check',{id})
  assert.equal(paid.access,'open')
  assert.equal(paid.offer.amount,25000)
  assert.equal(paid.order.offer.amount,15000)
  assert.equal(paid.history[0].offer.amount,12345)
  const settled=await parallel('refund',{id})
  assert.ok(settled.every(r=>r.order.status==='refunded'&&r.access==='closed'))
  assert.equal(db.prepare('SELECT count(*) n FROM order_acceptances').get().n,2)
  assert.equal(db.prepare('SELECT count(*) n FROM receipts').get().n,2)
  assert.deepEqual(bank.counts,{created:2,captured:1,refunded:1})
})

test('после выхода и смены профиля прежняя вкладка не возобновляет заказ и не оформляет возврат',async t=>{
  const {site,close}=await startPreview({port:0,course:{offer}})
  t.after(close)
  assert.equal(new URL(site).hostname,'127.0.0.1')
  const jar=new Map()
  async function api(path,body,profile,status=200){
    const res=await fetch(site+'/api/'+path,{method:body?'POST':'GET',headers:{
      'Content-Type':'application/json',origin:site,...(profile?{'X-Profile':profile}:{}),cookie:[...jar.values()].join('; ')},
      body:body?JSON.stringify(body):undefined,redirect:'error'})
    for(const row of res.headers.getSetCookie())jar.set(row.split('=')[0],row.split(';')[0])
    assert.equal(res.status,status,path)
    return res.json()
  }
  async function login(email){
    const {version,digest}=await api('consent')
    const {demoCode}=await api('email/start',{email,consent:version,digest})
    await api('email/verify',{code:demoCode})
    return (await api('me')).profile
  }
  const owner=await login('first@example.test')
  const input={version:offer.version,accepted:(await api('order',null,owner)).approval}
  const {order:{id}}=await api('order/buy',input,owner)
  await api('order/simulate',{id,success:true},owner)
  assert.equal((await api('order/check',{id},owner)).access,'open')
  await api('logout',{},owner)
  const actions=[['order',null],['order/buy',input],['order/check',{id}],['order/refund',{id}],['order/access?product=course',null]]
  for(const [path,data] of actions)await api(path,data,owner,401)
  const other=await login('second@example.test')
  assert.notEqual(other,owner)
  for(const [path,data] of actions)await api(path,data,owner,409)
  assert.equal((await api('order',null,other)).order,null)
  assert.equal((await api('order/access?product=course',null,other)).access,'closed')
})
