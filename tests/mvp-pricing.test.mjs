import test from 'node:test'
import assert from 'node:assert/strict'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import * as prices from '../school/trial-offer.mjs'

const launch=Date.parse('2027-01-11T00:00:00+03:00')
const february=Date.parse('2027-02-01T00:00:00+03:00')
test('Один курс с сетями, полная оплата в январе и новая цена с полуночи по Москве',()=>{
  assert.equal(prices.courseOpens,launch)
  assert.equal(prices.discountEnds,february)
  for(const time of [launch-1,launch,launch+1,february-1000,february-1,february,february+1,february+1000]){
    const {offer}=prices.courseTerms(time)
    assert.equal(offer.amount,time<february?290000:490000)
    assert.equal(offer.currency,'RUB')
    assert.equal(offer.opens,launch)
    assert.match(offer.title,/Linux и сети/)
    assert.match(offer.terms,/Цена фиксируется при переходе к оплате/)
    assert.match(offer.terms,/банк имитирует оплату/)
    assert.match(offer.description,/15 занятий по сетям/)
    assert.match(offer.description,/47 работ на виртуальных машинах/)
    assert.equal(offer.product,prices.courseTerms(launch).offer.product)
  }
  assert.notEqual(prices.courseTerms(launch).offer.version,prices.courseTerms(february).offer.version)
})

function setup(t,initial){
  let time=initial
  const db=openBase(':memory:'),payments=new Map()
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES (1,'a',1,1),(2,'b',1,1),(3,'c',1,1)")
  const provider={
    checkoutOrigin:'https://example.invalid',
    find:key=>payments.get(key)??null,
    ledger:meta=>({...meta,complete:true,entries:[...payments.values()]}),
    create:args=>{
      const payment={...args,payment:args.attempt,status:'pending',url:'https://example.invalid/bank'}
      payments.set(args.attempt,payment)
      return payment
    }
  }
  const store=()=>createOrders({db,provider,...prices.courseTerms(time),merchant:'demo',now:()=>time,
    allowRepeat:true,requireAcceptance:true})
  const orders=store()
  const read=id=>orders.run(id,'read')
  const buy=(id,data,which=orders)=>which.run(id,'buy',{version:data.offer.version,
    accepted:data.reorder?.approval||data.approval,...(data.reorder?{replaces:data.order.id}:{})})
  function bank(id,status){
    const row=[...payments.values()].find(x=>x.id===id)
    Object.assign(row,{status,paidAt:status==='paid'?time:null})
  }
  return {at:ms=>time=ms,db,store,orders,buy,read,bank,payments,provider}
}

test('Списание сразу, доступ с 11 января, платёж после старта открывает тот же курс',async t=>{
  const {at,orders,read,bank,buy,payments}=setup(t,launch-5)
  const {order}=await buy(1,await read(1))
  assert.equal([...payments.values()][0].capture,true)
  bank(order.id,'paid')
  const check=await orders.run(1,'check',{id:order.id})
  assert.equal(check.access,'waiting')
  assert.equal(check.order.status,'paid')
  at(launch-1)
  assert.equal((await read(1)).access,'waiting')
  at(launch)
  assert.equal((await read(1)).access,'open')
  const second=await buy(2,await read(2))
  bank(second.order.id,'paid')
  assert.equal((await orders.run(2,'check',{id:second.order.id})).access,'open')
  assert.equal((await read(3)).access,'closed')
})

test('Открытая форма не бронирует цену. Смена суммы требует согласия, оплаченная история остаётся',async t=>{
  const {at,orders,read,bank,buy,payments,db,store}=setup(t,february-1)
  const old=await read(1),form=await read(2)
  const [a,b]=await Promise.all([buy(1,old),buy(1,old)])
  assert.equal(a.order.id,b.order.id)
  bank(a.order.id,'paid')
  await orders.run(1,'check',{id:a.order.id})
  at(february)
  await assert.rejects(buy(2,form),{status:409})
  assert.equal(payments.size,1)
  const current=await read(2)
  assert.equal(current.offer.amount,490000)
  assert.notEqual(current.approval,form.approval)
  await assert.rejects(buy(2,{...current,approval:form.approval}),{status:409})
  const later=await buy(2,current)
  bank(later.order.id,'paid')
  assert.equal((await orders.run(2,'check',{id:later.order.id})).access,'open')
  for(const instance of [orders,store()]){
    const first=await instance.run(1,'read')
    assert.equal(first.order.offer.amount,290000)
    assert.equal(first.offer.amount,490000)
    assert.equal(first.access,'open')
    assert.equal((await instance.run(2,'read')).order.offer.amount,490000)
  }
  assert.deepEqual([...payments.values()].map(x=>x.amount),[290000,490000])
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_acceptances').get().n,2)
})

test('Отменённая попытка не переносит скидку на новый заказ после полуночи',async t=>{
  const {at,orders,read,bank,buy,payments}=setup(t,february-10)
  const {order}=await buy(1,await read(1))
  bank(order.id,'cancelled')
  const old=await orders.run(1,'check',{id:order.id})
  assert.equal(old.order.status,'cancelled')
  at(february)
  await assert.rejects(buy(1,old),{status:409})
  const current=await read(1)
  const next=await buy(1,current)
  assert.equal(next.order.offer.amount,490000)
  assert.equal(next.history[0].offer.amount,290000)
  assert.equal(next.history[0].id,order.id)
  assert.equal(payments.size,2)
})

test('Способ оплаты берётся из подтверждённой операции и сохраняется в истории без платёжных реквизитов',async t=>{
  const {at,orders,read,bank,buy,payments,store}=setup(t,launch)
  const {order}=await buy(1,await read(1))
  const remote=[...payments.values()][0]
  Object.assign(remote,{method:'bank_card',card:'irrelevant-private-card'})
  const check=()=>orders.run(1,'check',{id:order.id})
  assert.equal((await check()).order.method,undefined)
  at(launch+800)
  bank(order.id,'paid')
  remote.method='sbp'
  assert.equal((await check()).order.method,'sbp')
  const later=store()
  assert.equal((await later.run(1,'read')).order.method,'sbp')
  assert.ok(!JSON.stringify(await read(1)).includes('irrelevant-private-card'))
  assert.equal((await read(2)).order,null)
  remote.method='bank_card'
  const mismatch=await check()
  assert.equal(mismatch.unavailable,true)
  assert.equal(mismatch.order.method,'sbp')
})

const instant=s=>Date.parse(s+'+03:00')

test('Год с открытия или подтверждения оплаты, до самой границы по Москве',async t=>{
  const {at,orders,read,bank,buy,store}=setup(t,launch-500)
  const {order:early}=await buy(1,await read(1))
  assert.equal(early.offer.accessYears,1)
  assert.match(early.offer.terms,/1 год/)
  assert.equal(early.accessUntil,undefined)
  bank(early.id,'paid')
  const pre=await orders.run(1,'check',{id:early.id})
  assert.equal(pre.access,'waiting')
  assert.equal(pre.order.accessFrom,launch)
  const end=instant('2028-01-11T00:00:00')
  assert.equal(pre.order.accessUntil,end)
  for(const [ms,state] of [[launch-1,'waiting'],[launch,'open'],[end-1,'open'],[end,'expired'],[end+1,'expired']]){
    at(ms)
    assert.equal(orders.access(1,early.offer.product),state)
    const got=await store().run(1,'read')
    assert.equal(got.access,state)
    assert.equal(got.order.status,'paid')
    assert.equal(got.order.accessUntil,end)
    assert.equal(!!got.reorder,state==='expired')
  }
  assert.equal(orders.access(2,early.offer.product),'closed')
})

for(const [start,end] of [
  ['2027-01-17T17:23:01.123','2028-01-17T17:23:01.123'],
  ['2027-03-01T00:00:00','2028-03-01T00:00:00'],
  ['2028-02-29T02:05:10.567','2029-02-28T02:05:10.567'],
  ['2028-02-29T23:59:59.999','2029-02-28T23:59:59.999']
]){
  test('Календарный год по Москве с '+start+' до '+end+', подтверждение банка запоздало',async t=>{
    const {at,orders,read,bank,buy}=setup(t,instant(start)-1000)
    const {order}=await buy(1,await read(1))
    at(instant(start))
    bank(order.id,'paid')
    at(instant(start)+65000)
    const confirmed=await orders.run(1,'check',{id:order.id})
    assert.equal(confirmed.access,'open')
    assert.equal(confirmed.order.accessFrom,instant(start))
    assert.equal(confirmed.order.accessUntil,instant(end))
    at(instant(end)-1)
    assert.equal((await read(1)).access,'open')
    at(instant(end))
    assert.equal((await read(1)).access,'expired')
  })
}

test('Год истёк. Новый платёж только по новому согласию. История не ломает сверку и восстановление',async t=>{
  const {at,orders,read,bank,buy,store,db,payments}=setup(t,launch-750)
  const initial=await read(1),{order:a}=await buy(1,initial)
  bank(a.id,'paid')
  await orders.run(1,'check',{id:a.id})
  const end=instant('2028-01-11T00:00:00')
  at(end-1)
  const current=await read(1)
  assert.equal(current.reorder,undefined)
  const replace=(approval,id=a.id,version=current.offer.version)=>orders.run(1,'buy',
    {accepted:approval,replaces:id,version})
  await assert.rejects(replace(current.approval),{status:409})
  at(end)
  const expired=await read(1)
  assert.equal(expired.access,'expired')
  assert.equal(expired.order.offer.amount,290000)
  assert.equal(expired.offer.amount,490000)
  assert.equal(expired.reorder.approval,(await read(2)).approval)
  await assert.rejects(replace(initial.approval,a.id,initial.offer.version),{status:409})
  await assert.rejects(replace(expired.reorder.approval,'another'),{status:409})
  assert.equal(payments.size,1)
  const [b,c]=await Promise.all([buy(1,expired),buy(1,expired)])
  assert.equal(b.order.id,c.order.id)
  assert.notEqual(a.id,b.order.id)
  assert.equal(b.order.status,'pending')
  assert.equal(b.access,'closed')
  assert.equal(b.order.offer.amount,490000)
  assert.equal(b.history[0].accessUntil,end)
  assert.equal(b.history[0].status,'paid')
  assert.equal(payments.size,2)
  at(end+12345)
  bank(b.order.id,'paid')
  const paid=await orders.run(1,'check',{id:b.order.id})
  assert.equal(paid.access,'open')
  assert.equal(paid.order.accessUntil,instant('2029-01-11T00:00:12.345'))
  await assert.rejects(orders.run(1,'check',{id:a.id}),{status:404})
  await orders.sweep({background:true})
  await orders.sweep()
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  assert.equal(orders.access(1,a.offer.product),'closed')
  assert.equal((await read(1)).reorder,undefined)
  const old=[...payments.values()].find(x=>x.id===a.id)
  old.paidAt++
  await assert.rejects(orders.resumeAfterRestore())
  assert.equal(orders.recovering(),true)
  old.paidAt--
  await orders.resumeAfterRestore()
  assert.equal(store().access(1,a.offer.product),'open')
  const copy=await read(1)
  assert.equal(copy.history.length,1)
  assert.equal(copy.history[0].accessUntil,end)
  assert.equal(copy.order.accessUntil,paid.order.accessUntil)
  assert.equal(copy.order.receipts.length,1)
  assert.equal(copy.history[0].receipts.length,1)
  assert.equal(payments.size,2)
})

test('Платёж за пределами времени существования заказа не запускает год и не создаёт вторую попытку',async t=>{
  const {at,orders,read,buy,payments,db}=setup(t,launch)
  const {order}=await buy(1,await read(1))
  const operation=[...payments.values()][0]
  at(launch+800)
  for(const stamp of [launch-86400000*366,launch-1,launch+801]){
    Object.assign(operation,{status:'paid',paidAt:stamp})
    const state=await orders.run(1,'check',{id:order.id})
    assert.equal(state.unavailable,true)
    assert.equal(state.order.status,'pending')
    assert.equal(state.order.paidAt,null)
    assert.equal(state.order.receipts.length,0)
    assert.equal(state.access,'closed')
    assert.equal(state.reorder,undefined)
    assert.equal(orders.access(1,order.offer.product),'closed')
  }
  operation.paidAt=launch+400
  const ok=await orders.run(1,'check',{id:order.id})
  assert.equal(ok.access,'open')
  assert.equal(ok.order.accessFrom,operation.paidAt)
  assert.equal(payments.size,1)
  // Even a corrupted backup agreeing with the ledger cannot predate the order.
  operation.paidAt=launch-1
  db.prepare('UPDATE orders SET paidAt=?').run(operation.paidAt)
  db.prepare('UPDATE receipts SET created=?').run(operation.paidAt)
  assert.equal(orders.access(1,order.offer.product),'closed')
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  await assert.rejects(orders.resumeAfterRestore())
  assert.equal(orders.recovering(),true)
})

test('Расхождение на годовщину блокирует новую оплату при проверке, повторном входе и отправке старой формы',async t=>{
  const {at,orders,read,buy,payments,bank,store}=setup(t,launch)
  const {order}=await buy(1,await read(1))
  bank(order.id,'paid')
  await orders.run(1,'check',{id:order.id})
  at(instant('2028-01-11T00:00:00'))
  const valid=await read(1),operation=[...payments.values()][0]
  assert.ok(valid.reorder)
  operation.paidAt+=3600000
  for(const action of ['check','read']){
    const state=await store().run(1,action,{id:order.id})
    assert.equal(state.unavailable,true)
    assert.equal(state.reorder,undefined)
    assert.equal(state.order.paidAt,launch)
  }
  await assert.rejects(buy(1,valid,store()),{status:409})
  assert.equal(payments.size,1)
  operation.paidAt=launch
  const current=await read(1)
  assert.ok(current.reorder)
  assert.equal((await buy(1,current)).order.status,'pending')
  assert.equal(payments.size,2)
})

test('Для продления нужна сверка, начавшаяся после отправки формы, даже при фоновой проверке',async t=>{
  const {at,orders,read,bank,buy,payments,provider}=setup(t,launch)
  const {order}=await buy(1,await read(1))
  bank(order.id,'paid')
  await orders.run(1,'check',{id:order.id})
  at(instant('2028-01-11T00:00:00'))
  const form=await read(1)
  const original=provider.find,started=Promise.withResolvers(),release=Promise.withResolvers()
  let calls=0
  provider.find=async key=>{
    const remote=original(key)
    if(remote?.id!==order.id)return remote
    const snapshot={...remote}
    if(++calls===1){
      started.resolve()
      await release.promise
    }
    return snapshot
  }
  const background=orders.sweep({background:true})
  await started.promise
  ;[...payments.values()][0].paidAt++
  const attempt=assert.rejects(buy(1,form),{status:409})
  release.resolve()
  await Promise.all([background,attempt])
  assert.equal(payments.size,1)
  assert.equal(calls,2)
})
