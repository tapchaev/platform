import test from 'node:test'
import assert from 'node:assert/strict'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'

// Synthetic amounts, clock and URLs exist only inside this test.
const offer={version:'fixture',title:'Тест',description:'Материалы',terms:'Тестовые условия',
  product:'course',amount:12345,currency:'RUB',opens:5000,support:'https://example.invalid/help'}
function fixture(t){
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'first',1,1),(2,'second',1,1)")
  const payments=new Map()
  const provider={
    checkoutOrigin:'https://bank.invalid',charges:0,creates:0,
    async find(key){return payments.get(key)??null},
    async create(input){
      this.creates++
      assert.equal(input.capture,true)
      if(!payments.has(input.attempt))payments.set(input.attempt,{...input,payment:'p-'+input.attempt,
        status:'pending',url:'https://bank.invalid/pay'})
      if(this.break){this.break=false;throw Error('timeout')}
      return payments.get(input.attempt)
    },
    capture(){
      const p=[...payments.values()][0]
      if(p.status==='pending'){this.charges++;Object.assign(p,{status:'paid',paidAt:2000})}
      return p
    }
  }
  const options={db,provider,offer,merchant:'test',now:()=>3000}
  const orders=createOrders(options)
  const buy=()=>orders.run(1,'buy',{version:offer.version})
  return {db,provider,options,orders,buy}
}
test('две вкладки и потерянный ответ дают одну попытку с немедленным списанием',async t=>{
  const {buy,provider,orders,db}=fixture(t)
  provider.break=true
  const [a,b]=await Promise.all([buy(),buy()])
  assert.equal(a.order.id,b.order.id)
  assert.equal(provider.creates,1)
  assert.equal(b.order.status,'pending')
  assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n,1)
  provider.capture()
  assert.equal((await buy()).order.status,'paid')
  assert.equal((await orders.run(1,'read')).order.paidAt,2000)
  assert.equal(provider.charges,1)
  assert.equal(provider.creates,1)
  assert.equal((await orders.run(2,'read')).order,null)
})
test('сервер отвергает подмену условий и не подтверждает чужое списание',async t=>{
  const {orders,buy,provider}=fixture(t)
  for(const body of [{version:'old'},{version:'fixture',amount:1},{version:'fixture',currency:'USD'}])
    await assert.rejects(orders.run(1,'buy',body),{status:409})
  const {order}=await buy(),p=provider.capture()
  for(const field of ['merchant','amount','currency','id','attempt','payment','product','paidAt','capture']){
    const saved=p[field];p[field]=null
    assert.equal((await orders.run(1,'check',{id:order.id})).order.status,'pending',field)
    p[field]=saved
  }
  await assert.rejects(orders.run(2,'check',{id:order.id}),{status:404})
  assert.equal((await orders.run(1,'check',{id:order.id})).order.status,'paid')
})
test('после сбоя до регистрации только явный повтор использует прежний ключ',async t=>{
  const {provider,orders,buy}=fixture(t)
  const create=provider.create
  let key
  provider.create=async p=>{key=p.attempt;throw Error('down')}
  const {order}=await buy()
  assert.equal(order.retry,undefined)
  provider.create=create
  const checked=await orders.run(1,'check',{id:order.id})
  assert.equal(checked.order.retry,true)
  assert.equal(provider.creates,0)
  assert.ok((await buy()).order.url)
  assert.equal((await provider.find(key)).id,order.id)
})
test('тайм-аут не оставляет блокировку повторной проверки',async t=>{
  const {options,provider}=fixture(t)
  const orders=createOrders({...options,timeout:10})
  provider.find=()=>new Promise(()=>{})
  const {order}=await orders.run(1,'buy',{version:'fixture'})
  provider.find=async()=>null
  assert.equal((await orders.run(1,'check',{id:order.id})).order.retry,true)
  assert.equal(provider.creates,0)
})
test('сверка потерянного события, повтор, порядок, подтверждение и возврат',async t=>{
  const {provider,orders,buy,db,options}=fixture(t)
  const {order:{id}}=await buy()
  const payment=provider.capture()
  provider.verify=async event=>event.source==='fixture'?event.attempt:null
  const event={source:'fixture',attempt:payment.attempt}
  await assert.rejects(orders.notify({...event,source:'unknown'}),{status:403})
  assert.equal((await orders.run(1,'read')).order.status,'pending')
  await orders.sweep()
  await Promise.all([orders.notify(event),orders.notify(event)])
  assert.equal((await orders.run(1,'read')).order.status,'paid')
  assert.equal((await orders.run(1,'read')).order.receipts.length,1)
  await assert.rejects(orders.run(2,'refund',{id}),{status:404})
  let refund,calls=0
  provider.findRefund=async()=>refund??null
  provider.refund=async input=>{
    calls++;refund={...input,refund:'r1',status:'refunded',refundedAt:4000}
    throw Error('lost')
  }
  assert.equal((await orders.run(1,'refund',{id})).order.status,'refunding')
  refund.amount++
  await orders.notify(event)
  assert.equal((await orders.run(1,'read')).order.status,'refunding')
  refund.amount--
  const restart=createOrders(options)
  await restart.sweep()
  await restart.notify(event)
  const answer=await restart.run(1,'refund',{id})
  assert.equal(answer.order.status,'refunded')
  assert.equal(answer.order.receipts.length,2)
  assert.equal(db.prepare('SELECT count(*) n FROM refunds').get().n,1)
  assert.equal(provider.charges,1)
  assert.equal(calls,1)
})
test('отказ до списания не открывает доступ и не разрешает возврат',async t=>{
  const {provider,orders,buy,db}=fixture(t)
  const {order:{id}}=await buy()
  const p=await provider.find(db.prepare('SELECT attempt FROM orders').get().attempt)
  p.status='cancelled'
  assert.equal((await orders.run(1,'check',{id})).order.status,'cancelled')
  await assert.rejects(orders.run(1,'refund',{id}),{status:409})
  assert.equal(provider.charges,0)
})
test('внешний возврат после оплаты виден при сверке даже без локального запроса',async t=>{
  const {provider,orders,buy}=fixture(t)
  const {order:{id}}=await buy()
  const p=provider.capture()
  await orders.sweep()
  Object.assign(p,{status:'refunded',refund:'external',refundedAt:4000})
  provider.verify=async()=>p.attempt
  p.amount++
  await orders.notify({})
  assert.equal((await orders.run(1,'read')).order.status,'paid')
  p.amount--
  await orders.sweep()
  await orders.notify({})
  const answer=await orders.run(1,'check',{id})
  assert.equal(answer.order.status,'refunded')
  assert.equal(answer.order.receipts.length,2)
})
test('сбой записи одного заказа не мешает сверке следующего',async t=>{
  const {db,buy,orders,provider}=fixture(t)
  await buy()
  await orders.run(2,'buy',{version:'fixture'})
  for(const row of db.prepare('SELECT attempt FROM orders').all())
    Object.assign(await provider.find(row.attempt),{status:'paid',paidAt:2000})
  db.exec("CREATE TRIGGER broken BEFORE UPDATE ON orders WHEN NEW.user=1 BEGIN SELECT RAISE(ABORT,'offline'); END")
  await assert.rejects(orders.sweep())
  assert.equal((await orders.run(2,'read')).order.status,'paid')
})
test('внешний возврат при зависшем запросе проверяется по платежу',async t=>{
  const {provider,orders,buy}=fixture(t)
  const {order:{id}}=await buy(),p=provider.capture()
  await orders.sweep()
  provider.findRefund=async()=>({status:'pending'})
  await orders.run(1,'refund',{id})
  Object.assign(p,{status:'refunded',refund:'external',refundedAt:4000})
  await orders.sweep()
  assert.equal((await orders.run(1,'read')).order.status,'refunded')
})
test('после смены цены и перезапуска заказ сохраняет снимок, секреты конфигурации не попадают в API',async t=>{
  const {options,provider,buy}=fixture(t)
  const {order}=await buy()
  provider.capture()
  const changed=createOrders({...options,offer:{...offer,version:'new',amount:500,terms:'Другие',privateField:'only-server'}})
  const data=await changed.run(1,'check',{id:order.id})
  assert.deepEqual(data.order.offer,offer)
  assert.equal(data.offer.amount,500)
  assert.equal(data.offer.privateField,undefined)
  assert.equal(data.order.status,'paid')
  assert.equal(data.order.url,undefined)
})
test('одно право по подтверждённому заказу, срок, владелец, недоступность и возврат',async t=>{
  const {db,options,buy,provider}=fixture(t)
  let time=3000
  const orders=createOrders({...options,now:()=>time})
  const access=()=>orders.access(1,'course')
  db.prepare('INSERT INTO progress VALUES(?,?,?,?)').run(1,1,time,'{"points":999999,"paid":true}')
  assert.equal(access(),'closed')
  const {order:{id}}=await buy()
  assert.equal(access(),'closed')
  provider.capture()
  assert.equal((await orders.run(1,'check',{id})).access,'waiting')
  time=offer.opens
  assert.equal(access(),'open')
  assert.equal(orders.access(2,'course'),'closed')
  assert.equal(orders.access(1,'another'),'closed')
  db.exec('ALTER TABLE orders RENAME TO inaccessible')
  assert.throws(access,{status:503})
  db.exec('ALTER TABLE inaccessible RENAME TO orders')
  assert.equal(access(),'open')
  provider.findRefund=async()=>({status:'pending'})
  assert.equal((await orders.run(1,'refund',{id})).access,'open')
  provider.findRefund=async()=>null
  provider.refund=async p=>({...p,refund:'r',status:'refunded',refundedAt:time})
  assert.equal((await orders.run(1,'refund',{id})).access,'closed')
  assert.equal(access(),'closed')
})
test('сверка отличает неизвестный результат от доказанного отсутствия платежа',async t=>{
  const {provider,orders,db,buy}=fixture(t)
  const create=provider.create
  provider.create=async()=>{throw Error('offline')}
  const {order}=await buy()
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  provider.ledger=async scope=>({...scope,complete:true,entries:[]})
  const find=provider.find
  provider.find=async()=>{throw Error('timeout')}
  await assert.rejects(orders.resumeAfterRestore())
  await assert.rejects(buy(),{status:503})
  provider.find=find
  await orders.resumeAfterRestore()
  assert.equal(provider.creates,0)
  provider.create=create
  assert.equal((await buy()).order.id,order.id)
  assert.equal(provider.creates,1)
})
test('заблокированная копия не возвращает ссылку на незавершённую оплату',async t=>{
  const {db,buy,orders}=fixture(t)
  const {order}=await buy()
  assert.ok(order.url)
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  const answer=await orders.run(1,'check',{id:order.id})
  assert.equal(answer.order.url,undefined)
  assert.equal(answer.order.retry,undefined)
})
