import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {openBase,createAccounts} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {createFixture} from '../server/account-fixture.mjs'
import {createYooKassa} from '../server/yookassa.mjs'

// Real loopback notification receiver. The provider has no network transport.
async function stand(t){
  let at=1000000000
  const now=()=>at,db=openBase(':memory:'),bank=createFixture(now)
  db.exec("INSERT INTO users VALUES(1,'first',1,1),(2,'second',1,1)")
  const provider=createYooKassa({db,key:'test_fixture',shopId:'100500',method:'sbp',now,
    returnUrl:'http://127.0.0.1:8123/',fetch:(...args)=>bank.fetch(...args)})
  const offer={product:'course',version:'v1',title:'Тест',description:'Материалы',terms:'Условия',
    amount:12345,currency:'RUB',opens:1,support:'https://example.invalid/help'}
  const orders=createOrders({db,provider,offer,merchant:'100500',now,allowRepeat:true,requireAcceptance:true})
  const server=createAccounts({db,orders,now,site:'http://127.0.0.1',client:'local',secret:'local',
    pepper:'x'.repeat(32),fetch:()=>assert.fail('Unexpected identity request'),log:()=>{}})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));db.close()})
  async function send(event){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/order/event',{
      method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',body:JSON.stringify(event)
    })
    await res.arrayBuffer()
    return res.status
  }
  const read=()=>orders.run(1,'read')
  async function decision(success=true){
    const view=await read()
    const {order}=await orders.run(1,'buy',{version:offer.version,
      accepted:view.reorder?.approval||view.approval,...(view.order?{replaces:view.order.id}:{})})
    const payment=db.prepare('SELECT payment FROM orders WHERE id=?').get(order.id).payment
    at+=1000
    assert.ok(bank.decide(payment,success))
    const object=await (await bank.fetch('/v3/payments/'+payment)).json()
    return {type:'notification',event:'payment.'+object.status,object}
  }
  async function reverse({object:{id,amount}}){
    at+=1000
    const response=await bank.fetch('/v3/refunds',{method:'POST',
      headers:{'Idempotence-Key':'external-'+id},body:JSON.stringify({payment_id:id,amount})})
    assert.equal(response.status,200)
    return {type:'notification',event:'refund.succeeded',object:await response.json()}
  }
  return {send,capture:()=>decision(true),decline:()=>decision(false),reverse,read,orders,provider,bank,db}
}

const receipts=view=>view.order.receipts.map(({kind,created})=>[kind,created])

test('подтверждённое списание записывается до ответа HTTP 200 без второго обращения к банку',async t=>{
  const {send,capture,read,provider,bank}=await stand(t)
  const paid=await capture()
  const find=provider.find
  let calls=0
  provider.find=async()=>{calls++;throw Error('offline')}
  const status=await send(paid)
  const before=await read()
  assert.equal(status,200)
  assert.equal(before.order.status,'paid','HTTP 200 requires a reconciled order')
  assert.equal(before.access,'open')
  assert.deepEqual(receipts(before),[['paid',Date.parse(paid.object.captured_at)]])
  assert.equal(calls,0)
  provider.find=find
  assert.equal(await send(paid),200)
  const saved=await read()
  assert.equal(saved.access,'open')
  assert.deepEqual(receipts(saved),[['paid',Date.parse(paid.object.captured_at)]])
  assert.deepEqual(bank.counts,{created:1,captured:1,refunded:0})
})

test('запоздалое уведомление об оплате при уже видимом возврате не теряет результат из-за обрыва',async t=>{
  const {send,capture,read,reverse,provider,bank}=await stand(t)
  const paid=await capture()
  assert.equal(await send(paid),200)
  const refund=await reverse(paid)
  const find=provider.find
  provider.find=async()=>{throw Error('offline')}
  const status=await send(paid)
  const partial=await read()
  assert.equal(status,200)
  assert.equal(partial.order.status,'refunded','HTTP 200 requires a reconciled order')
  assert.equal(partial.access,'closed')
  assert.deepEqual(receipts(partial),[['paid',Date.parse(paid.object.captured_at)],['refunded',Date.parse(refund.object.created_at)]])
  provider.find=find
  assert.equal(await send(paid),200)
  assert.equal((await read()).access,'closed')
  assert.equal(await send(refund),200)
  assert.deepEqual(receipts(await read()),[['paid',Date.parse(paid.object.captured_at)],['refunded',Date.parse(refund.object.created_at)]])
  assert.deepEqual(bank.counts,{created:1,captured:1,refunded:1})
})

test('возврат раньше оплаты, повторы до и после следующего заказа сохраняют историю одного владельца',async t=>{
  const {send,capture,reverse,read,orders,bank,db}=await stand(t)
  const paid=await capture(),refund=await reverse(paid)
  const initial=await read()
  assert.equal(initial.order.status,'pending')
  assert.equal(initial.access,'closed')
  const first=initial.order.id
  assert.equal(await send(refund),200)
  const settled=await read()
  assert.equal(settled.order.status,'refunded')
  assert.equal(settled.access,'closed')
  assert.deepEqual(receipts(settled),[['paid',Date.parse(paid.object.captured_at)],['refunded',Date.parse(refund.object.created_at)]])
  const duplicates=()=>Promise.all([refund,paid,refund,paid].map(send))
  assert.deepEqual(await duplicates(),[200,200,200,200])
  assert.deepEqual((await read()).order,settled.order)
  const second=await capture()
  assert.equal(await send(second),200)
  const active=await read()
  assert.notEqual(active.order.id,first)
  assert.equal(active.access,'open')
  assert.deepEqual(receipts(active),[['paid',Date.parse(second.object.captured_at)]])
  assert.deepEqual(active.history,[settled.order])
  assert.deepEqual(await duplicates(),[200,200,200,200])
  assert.deepEqual(await read(),active)
  const other=await orders.run(2,'read')
  assert.equal(other.order,null)
  assert.equal(other.history,undefined)
  assert.equal(other.access,'closed')
  assert.equal(db.prepare('SELECT count(*) n FROM receipts').get().n,3)
  assert.equal(db.prepare('SELECT count(*) n FROM refunds').get().n,1)
  assert.deepEqual(bank.counts,{created:2,captured:2,refunded:1})
})

test('задержавшийся достоверный ответ об оплате не возвращает доступ после подтверждённого возврата',async t=>{
  const {send,capture,reverse,read,provider}=await stand(t)
  const paid=await capture()
  const verify=provider.verify,requested=Promise.withResolvers(),release=Promise.withResolvers()
  provider.verify=async(...args)=>{
    const snapshot=await verify(...args)
    provider.verify=verify
    requested.resolve()
    await release.promise
    return snapshot
  }
  const delayed=send(paid)
  await requested.promise
  let settled
  try{
    const refund=await reverse(paid)
    assert.equal(await send(refund),200)
    settled=await read()
    assert.equal(settled.order.status,'refunded')
    assert.equal(settled.access,'closed')
  }finally{release.resolve()}
  assert.equal(await delayed,200)
  assert.deepEqual(await read(),settled)
})

test('проверяемый документ с чужим заказом, валютой или суммой не становится подтверждением покупателя',async t=>{
  const {send,capture,read,bank}=await stand(t)
  const paid=await capture()
  const transport=bank.fetch
  for(const patch of [
    {metadata:{...paid.object.metadata,order_id:'different'}},
    {amount:{...paid.object.amount,currency:'USD'}},
    {amount:{...paid.object.amount,value:'123.46'}}
  ]){
    bank.fetch=async(...args)=>{
      const original=await transport(...args)
      return Response.json({...await original.json(),...patch})
    }
    assert.notEqual(await send(paid),200)
    const current=await read()
    assert.equal(current.order.status,'pending')
    assert.equal(current.access,'closed')
    assert.deepEqual(receipts(current),[])
  }
  bank.fetch=transport
  assert.equal(await send(paid),200)
  assert.equal((await read()).access,'open')
})

test('уведомления об отказе и их повторы не создают чеки и не отменяют следующую покупку',async t=>{
  const {send,decline,read,capture,bank}=await stand(t)
  const canceled=await decline()
  assert.equal(canceled.event,'payment.canceled')
  assert.equal(await send(canceled),200)
  assert.equal(await send(canceled),200)
  const closed=await read()
  assert.equal(closed.order.status,'cancelled')
  assert.equal(closed.access,'closed')
  assert.deepEqual(receipts(closed),[])
  const active=await capture()
  assert.equal(await send(active),200)
  assert.equal(await send(canceled),200)
  const next=await read()
  assert.equal(next.access,'open')
  assert.deepEqual(next.history,[closed.order])
  assert.equal(next.order.status,'paid')
  assert.deepEqual(bank.counts,{created:2,captured:1,refunded:0})
})

test('адаптер без снимка платежа отвечает 503 до сверки и принимает повтор после восстановления',async t=>{
  const {send,capture,read,provider,bank}=await stand(t)
  const paid=await capture(),verify=provider.verify,find=provider.find
  provider.verify=async(...args)=>(await verify(...args)).attempt
  provider.find=async()=>{throw Error('offline')}
  assert.equal(await send(paid),503)
  const pending=await read()
  assert.equal(pending.order.status,'pending')
  assert.equal(pending.access,'closed')
  assert.deepEqual(receipts(pending),[])
  provider.find=find
  assert.equal(await send(paid),200)
  assert.equal((await read()).access,'open')
  assert.deepEqual(receipts(await read()),[['paid',Date.parse(paid.object.captured_at)]])
  assert.deepEqual(bank.counts,{created:1,captured:1,refunded:0})
})
