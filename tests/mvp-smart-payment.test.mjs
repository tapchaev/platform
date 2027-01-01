import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createFixture} from '../server/account-fixture.mjs'
import {createYooKassa} from '../server/yookassa.mjs'

const methods=['bank_card','sbp','yoo_money','sberbank','tinkoff_bank','alfa_pay']
const order={id:'sale',attempt:'attempt',product:'course',merchant:'100500',amount:12345,currency:'RUB',capture:true}
const returnUrl='http://127.0.0.1:8123/?return=1'
function stand(t){
  const db=new DatabaseSync(':memory:'),now=()=>Date.UTC(2026,11,31)
  t.after(()=>db.close())
  db.exec('CREATE TABLE orders(attempt TEXT,payment TEXT)')
  const fixture=createFixture(now),posts=[]
  const control={}
  async function fetch(url,options){
    const {origin,pathname}=new URL(url)
    assert.equal(origin,'https://api.yookassa.ru')
    assert.equal(options.redirect,'error')
    if(options.method==='POST')posts.push({key:options.headers['Idempotence-Key'],body:JSON.parse(options.body)})
    const response=await fixture.fetch(url,options)
    if(!response.ok)return response
    const data=await response.json()
    if(pathname==='/v3/me')Object.assign(data,control.shop)
    else if(pathname.startsWith('/v3/payments')&&!data.items)Object.assign(data,control.payment)
    if(pathname==='/v3/payments'&&options.method==='POST')Object.assign(data,control.creation)
    return Response.json(data)
  }
  const config={db,now,fetch,shopId:order.merchant,key:'test_fixture',method:'smart',returnUrl,
    shopCreatedAt:new Date(now()-60000).toISOString()}
  const open=(options={})=>createYooKassa({...config,...options})
  return {open,control,posts,fixture}
}

test('Умный платёж передаёт выбор ЮKassa и продолжает ту же попытку после перезапуска',async t=>{
  const {open,posts,fixture}=stand(t),provider=open()
  const pending=await provider.create(order)
  assert.equal(pending.status,'pending')
  assert.equal(Object.hasOwn(pending,'method'),false)
  assert.equal(provider.checkoutOrigin,'https://yoomoney.ru')
  assert.equal(pending.url,provider.checkoutOrigin+'/api-pages/v2/payment-confirm/epl?orderId='+pending.payment)
  assert.equal(posts[0].key,order.attempt)
  const {body}=posts[0]
  assert.deepEqual(body.amount,{value:'123.45',currency:'RUB'})
  assert.equal(body.capture,true)
  assert.deepEqual(body.confirmation,{type:'redirect',return_url:returnUrl})
  for(const field of ['payment_method_data','payment_method_id','payment_token','save_payment_method'])
    assert.equal(Object.hasOwn(body,field),false)
  assert.deepEqual(await open().create(order),pending)
  await assert.rejects(open().create({...order,amount:12346}))
  assert.equal(posts.length,1)
  assert.equal(fixture.decide(pending.payment,false),true)
  const canceled=await open().find(order.attempt)
  assert.equal(canceled.status,'cancelled')
  assert.equal(Object.hasOwn(canceled,'method'),false)
  assert.equal(fixture.decide(pending.payment,true,'sbp'),false)
  assert.deepEqual(fixture.counts,{created:1,captured:0,refunded:0})
})

for(const method of methods)test('Умный платёж и полный возврат · '+method,async t=>{
  const {open,fixture}=stand(t),provider=open()
  const {payment}=await provider.create(order)
  assert.equal(fixture.decide(payment,true,method),true)
  assert.equal(fixture.decide(payment,true,method),false)
  const paid=await open().find(order.attempt)
  assert.equal(paid.status,'paid')
  assert.equal(paid.method,method)
  const object={id:payment,status:'succeeded',payment_method:{type:'forged'}}
  const raw=Buffer.from(JSON.stringify({type:'notification',event:'payment.succeeded',object}))
  assert.deepEqual(await provider.verify({raw}),paid)
  const refunded=await provider.refund({...order,payment,request:'refund'})
  assert.equal(refunded.status,'refunded')
  assert.equal(refunded.method,method)
  const ledger=await provider.ledger({merchant:order.merchant,product:order.product})
  assert.equal(ledger.complete,true)
  assert.equal(ledger.entries[0].method,method)
  assert.equal(ledger.entries[0].status,'refunded')
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:1})
})

test('Умный платёж не допускает чужой, боевой или отключённый магазин и неподходящие способы',async t=>{
  const {open,control,posts}=stand(t)
  assert.throws(()=>open({key:'live_fixture'}))
  assert.throws(()=>open({key:['test_fixture']}))
  assert.throws(()=>open({method:'sbp',fetch:undefined}))
  assert.throws(()=>open({method:'unrecognized'}))
  for(const shop of [{test:false},{test:'true'},{account_id:'another'},{status:'disabled'},{status:undefined},
    {payment_methods:[]},{payment_methods:['b2b_sberbank','electronic_certificate']},{payment_methods:'bank_card'}]){
    control.shop=shop
    await assert.rejects(open().create(order))
  }
  assert.equal(posts.length,0)
  for(const method of ['bank_card','yoo_money']){
    control.shop={payment_methods:[method]}
    await open().ready()
  }
})

test('После перезапуска способ сверяется с доступными магазину до подтверждения оплаты',async t=>{
  const {open,control,fixture}=stand(t)
  const {payment}=await open().create(order)
  assert.equal(fixture.decide(payment,true,'sbp'),true)
  control.shop={payment_methods:['bank_card','yoo_money']}
  await assert.rejects(open().find(order.attempt))
  control.shop={payment_methods:['sbp']}
  assert.equal((await open().find(order.attempt)).method,'sbp')
})

test('Для штатного транспорта тестового магазина доступны только карта и ЮMoney',async t=>{
  const {open,fixture}=stand(t)
  // Use the default-transport branch without allowing any network traffic.
  t.mock.method(globalThis,'fetch',fixture.fetch)
  const provider=open({fetch:undefined})
  for(const method of methods){
    const {payment}=await provider.create({...order,id:method,attempt:method})
    assert.equal(fixture.decide(payment,true,method),true)
    if(['bank_card','yoo_money'].includes(method))assert.equal((await provider.find(method)).method,method)
    else await assert.rejects(provider.find(method))
  }
})

test('При обрыве после списания повтор находит подтверждённый способ без нового платежа',async t=>{
  const {open,fixture}=stand(t)
  const fetch=async(url,options)=>{
    const response=await fixture.fetch(url,options)
    if(options.method==='POST'){
      const {id}=await response.json()
      assert.equal(fixture.decide(id,true,'sberbank'),true)
      throw Error('lost response')
    }
    return response
  }
  await assert.rejects(open({fetch}).create(order),/lost response/)
  const paid=await open().find(order.attempt)
  assert.equal(paid.status,'paid')
  assert.equal(paid.method,'sberbank')
  assert.deepEqual(await open().create(order),paid)
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:0})
})

test('Возврат требует совпадения платежа с исходным заказом до отправки запроса',async t=>{
  const {open,posts,fixture}=stand(t),provider=open()
  const {payment}=await provider.create(order)
  assert.equal(fixture.decide(payment,true,'sbp'),true)
  const input={...order,payment,request:'refund'}
  for(const patch of [{amount:12346},{product:'other'},{merchant:'another'},{currency:'USD'},{method:'bank_card'}])
    await assert.rejects(provider.refund({...input,...patch}))
  assert.equal(posts.length,1)
  assert.equal((await provider.refund({...input,method:'sbp'})).status,'refunded')
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:1})
})

test('Успех в ответе на создание требует чтения платежа, повтор сверяет сохранённый идентификатор',async t=>{
  const {open,control,fixture,posts}=stand(t)
  control.creation={status:'succeeded',paid:true,captured_at:new Date().toISOString(),payment_method:{type:'bank_card'}}
  const pending=await open().create(order)
  assert.equal(pending.status,'pending')
  control.payment={id:'different'}
  await assert.rejects(open().create(order))
  control.payment=null
  assert.equal(fixture.decide(pending.payment,true,'yoo_money'),true)
  const paid=await open().create(order)
  assert.equal(paid.method,'yoo_money')
  assert.equal(paid.payment,pending.payment)
  assert.equal(posts.length,1)
})

test('Умный платёж отклоняет подмену параметров заказа и адреса формы',async t=>{
  const {open,control}=stand(t),provider=open()
  for(const url of ['https://yoomoney.ru.example.invalid/','https://someone@yoomoney.ru/',
    'http://yoomoney.ru/','blob:https://yoomoney.ru/anything','https://yoomoney.ru:8443/',['https://yoomoney.ru/']]){
    control.payment={confirmation:{type:'redirect',confirmation_url:url}}
    await assert.rejects(provider.create(order))
  }
  for(const patch of [{recipient:{account_id:'other'}},{test:false},{payment_method:{}},
    {payment_method:{type:'smart'}},{amount:{value:'123.46',currency:'RUB'}},
    {amount:{value:'123.45',currency:'USD'}},{metadata:{source:'cyberobarg-ext',order_id:'other',attempt:order.attempt,product:order.product}}]){
    control.payment=patch
    await assert.rejects(provider.create(order))
  }
})

test('Умный платёж требует проверенный способ и фактическое списание, разрешает смену до оплаты',async t=>{
  const {open,fixture,control}=stand(t),provider=open()
  const {payment}=await provider.create(order)
  control.payment={payment_method:{type:'sbp'}}
  assert.equal((await provider.find(order.attempt)).status,'pending')
  for(const invalid of ['smart','tbank','b2b_sberbank','electronic_certificate',null,{}])
    assert.equal(fixture.decide(payment,true,invalid),false)
  assert.equal(fixture.decide(payment,true),true)
  for(const patch of [{payment_method:undefined},{payment_method:{type:'unknown'}},{paid:false},
    {status:'waiting_for_capture'},{captured_at:undefined},{test:false}]){
    control.payment=patch
    await assert.rejects(provider.find(order.attempt))
  }
  control.payment=null
  assert.equal((await provider.find(order.attempt)).method,'bank_card')
})

for(const method of ['bank_card','sbp'])test('Выделенный способ запрещает подмену · '+method,async t=>{
  const {open,control,fixture,posts}=stand(t),provider=open({method})
  const {payment}=await provider.create(order)
  assert.deepEqual(posts[0].body.payment_method_data,{type:method})
  assert.equal(fixture.decide(payment,true,'yoo_money'),false)
  assert.equal(fixture.decide(payment,true),true)
  for(const payment_method of [undefined,{type:'yoo_money'}]){
    control.payment={payment_method}
    await assert.rejects(provider.find(order.attempt))
  }
  control.payment=null
  assert.equal((await provider.find(order.attempt)).method,method)
})
