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
    charges:0,creates:0,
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
