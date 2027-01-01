import test from 'node:test'
import assert from 'node:assert/strict'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {createYooKassa} from '../server/yookassa.mjs'
import {createFixture} from '../server/account-fixture.mjs'

// Only an in-memory imitation of the v3 API. No external shop or HTTP listener.
const offer={version:'fixture',title:'Тест',description:'Материалы',terms:'Тестовые условия',
  product:'course',amount:12345,currency:'RUB',opens:1,support:'https://example.invalid/help'}
const returnUrl='http://127.0.0.1:8123/'
function stand(t){
  const db=openBase(':memory:'),fixture=createFixture(),requests=[]
  db.exec("INSERT INTO users VALUES(1,'fixture',1,1)")
  t.after(()=>db.close())
  const control={time:Date.now(),intercept:null}
  const now=()=>control.time
  async function fetch(url,options={}){
    const request={path:new URL(url).pathname,method:options.method||'GET',
      key:new Headers(options.headers).get('Idempotence-Key'),body:options.body&&JSON.parse(options.body)}
    requests.push(request)
    const send=()=>fixture.fetch(url,options)
    return control.intercept?control.intercept(request,send):send()
  }
  const config={db,shopId:'100500',key:'test_fixture',shopCreatedAt:new Date(control.time-60000).toISOString(),method:'sbp',returnUrl,fetch,now}
  const start=()=>createOrders({db,provider:createYooKassa(config),merchant:config.shopId,offer,now})
  const row=()=>db.prepare('SELECT * FROM orders WHERE user=1').get()
  const posts=()=>requests.filter(req=>req.method==='POST')
  return {db,fixture,requests,control,config,start,row,posts}
}
const buy=orders=>orders.run(1,'buy',{version:offer.version})
const event=object=>({raw:Buffer.from(JSON.stringify({type:'notification',event:'payment.succeeded',object})),headers:{}})

test('ЮKassa · время подтверждения требует существующей даты и явного часового пояса',async t=>{
  const {start,fixture,row,control}=stand(t),orders=start()
  const {order}=await buy(orders)
  assert.ok(fixture.decide(row().payment,true))
  const verify=()=>orders.run(1,'check',{id:order.id})
  let date,created
  control.intercept=async(req,send)=>{
    const response=await send()
    if(!req.path.startsWith('/v3/payments/'))return response
    return Response.json({...await response.json(),captured_at:date,created_at:created})
  }
  for(date of ['2027-02-29T04:05:06.007Z','2027-01-31T04:05:06','2028-02-29T24:00:00Z',
    '2028-02-29T12:15:00+09:60','2027-03-01','02/19/2027',123456789]){
    const status=await verify()
    assert.equal(status.unavailable,true,String(date))
    assert.equal(status.order.status,'pending')
    assert.equal(status.order.receipts.length,0)
  }
  date='2028-02-29T04:05:06.007+03:00'
  created='2028-02-29T01:05:06.008Z'
  assert.equal((await verify()).unavailable,true)
  assert.equal(row().status,'pending')
  created='2028-02-29T01:05:06.007Z'
  assert.equal((await verify()).order.paidAt,Date.parse('2028-02-29T01:05:06.007Z'))
  date='2028-02-29T01:05:06.007Z'
  assert.equal((await verify()).unavailable,undefined)
})

test('ЮKassa · две вкладки, СБП с немедленным списанием, сверка уведомления и полный возврат',async t=>{
  const {db,start,fixture,requests,posts,row}=stand(t),orders=start()
  const [a,b]=await Promise.all([buy(orders),buy(orders)])
  assert.equal(a.order.id,b.order.id)
  assert.equal(a.order.status,'pending')
  assert.equal(new URL(a.order.url).origin,'https://yoomoney.ru')
  assert.equal(posts().length,1)
  const [create]=posts()
  assert.equal(create.path,'/v3/payments')
  assert.equal(create.key,row().attempt)
  assert.equal(create.body.capture,true)
  assert.equal(create.body.payment_method_data.type,'sbp')
  assert.equal(create.body.confirmation.type,'redirect')
  assert.equal(create.body.confirmation.return_url,returnUrl)
  assert.deepEqual(create.body.amount,{value:'123.45',currency:'RUB'})
  const id=row().payment,readPayment='/v3/payments/'+id
  const payment=await (await fixture.fetch('https://api.yookassa.ru'+readPayment)).json()
  const forged=event({...payment,status:'succeeded',paid:true})
  await assert.rejects(orders.notify(forged))
  assert.equal(row().status,'pending')
  fixture.decide(id,true)
  const success=event(await (await fixture.fetch('https://api.yookassa.ru'+readPayment)).json())
  const before=requests.length
  await orders.notify(success)
  assert.ok(requests.slice(before).some(req=>req.method==='GET'&&req.path===readPayment))
  await orders.notify(success)
  assert.equal(row().status,'paid')
  const refund=()=>orders.run(1,'refund',{id:a.order.id})
  await Promise.all([refund(),refund()])
  await orders.notify(success)
  assert.equal(row().status,'refunded')
  assert.equal(posts().length,2)
  const reversal=posts()[1]
  assert.equal(reversal.path,'/v3/refunds')
  assert.equal(reversal.key,db.prepare('SELECT request FROM refunds').get().request)
  assert.notEqual(reversal.key,create.key)
  assert.equal(reversal.body.payment_id,id)
  assert.deepEqual(reversal.body.amount,create.body.amount)
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:1})
})

test('ЮKassa · потеря ответов после списания и возврата, повторная сверка после перезапуска',async t=>{
  const {start,fixture,control,row}=stand(t)
  control.intercept=async(req,send)=>{
    const response=await send()
    if(req.method!=='POST')return response
    if(req.path==='/v3/payments')fixture.decide((await response.json()).id,true)
    throw Error('lost response')
  }
  const {order}=await buy(start())
  const restarted=start()
  await restarted.sweep()
  assert.equal(row().status,'paid')
  assert.equal((await buy(restarted)).order.id,order.id)
  await restarted.run(1,'refund',{id:order.id})
  control.intercept=null
  await start().sweep()
  assert.equal(row().status,'refunded')
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:1})
})

test('ЮKassa · боевой ключ, боевой или чужой магазин не допускают создание платежа',async t=>{
  const {start,config,control,posts,requests}=stand(t)
  assert.throws(()=>createYooKassa({...config,key:'live_fixture'}))
  assert.equal(requests.length,0)
  for(const settings of [{test:false,account_id:'100500'},{test:true,account_id:'another'}]){
    control.intercept=(req,send)=>req.path==='/v3/me'?Response.json(settings):send()
    const result=await buy(start())
    assert.equal(result.order.url,undefined)
    assert.equal(posts().length,0)
    assert.ok(requests.some(req=>req.path==='/v3/me'))
  }
})

test('ЮKassa · чужой получатель, боевой платёж и неподтверждённое списание не дают доступа',async t=>{
  const {start,fixture,control,row}=stand(t),orders=start()
  await buy(orders)
  const {payment,id}=row()
  fixture.decide(payment,true)
  for(const patch of [{recipient:{account_id:'other'}},{test:false},{paid:false},{payment_method:{type:'cash'}},
    {amount:{value:'123.46',currency:'RUB'}},{amount:{value:'123.45',currency:'USD'}}]){
    control.intercept=async(req,send)=>{
      const response=await send()
      if(req.path!=='/v3/payments/'+payment)return response
      return Response.json({...await response.json(),...patch})
    }
    const result=await orders.run(1,'check',{id})
    assert.equal(result.order.status,'pending',JSON.stringify(patch))
    assert.equal(result.access,'closed')
  }
  control.intercept=null
  assert.equal((await orders.run(1,'check',{id})).access,'open')
})

test('ЮKassa · после истечения срока идемпотентности неизвестный результат не отправляется повторно',async t=>{
  const {start,control,posts}=stand(t)
  control.intercept=(req,send)=>{
    if(req.method==='POST')throw Error('timeout')
    return send()
  }
  await buy(start())
  assert.equal(posts().length,1)
  control.intercept=null
  control.time+=25*60*60*1000
  await buy(start())
  assert.equal(posts().length,1)
})

test('ЮKassa · отменённый платёж не превращается в покупку после повторного запроса',async t=>{
  const {start,fixture,row}=stand(t),orders=start()
  await buy(orders)
  assert.equal(fixture.decide(row().payment,false),true)
  await orders.sweep()
  const repeat=await buy(orders)
  assert.equal(repeat.order.status,'cancelled')
  assert.equal(repeat.access,'closed')
  assert.deepEqual(fixture.counts,{created:1,captured:0,refunded:0})
})

test('согласие с ценой и условиями требуется отдельно и связано с конкретным снимком',async t=>{
  const {config,db,posts}=stand(t)
  const options={db,merchant:config.shopId,provider:createYooKassa(config),requireAcceptance:true}
  const orders=createOrders({...options,offer})
  const {approval}=await orders.run(1,'read')
  assert.ok(approval)
  await assert.rejects(buy(orders),{status:409})
  const changed=createOrders({...options,offer:{...offer,amount:offer.amount+100}})
  const data={version:offer.version,accepted:approval}
  await assert.rejects(changed.run(1,'buy',data),{status:409})
  assert.equal(posts().length,0)
  const {order}=await orders.run(1,'buy',data)
  assert.ok(order.url)
  assert.equal(db.prepare('SELECT digest FROM order_acceptances WHERE sale=?').get(order.id).digest,approval)
  await orders.run(1,'buy',data)
  assert.equal(posts().length,1)
})

test('две редакции каталога не подменяют сумму оплаты, старый заказ продолжается по принятому снимку',async t=>{
  const {config,db,posts,fixture,row}=stand(t)
  const open=offer=>createOrders({db,merchant:config.shopId,provider:createYooKassa(config),requireAcceptance:true,offer})
  const first=open(offer)
  const changed=open({...offer,amount:15000,version:'v2'})
  const fresh=await changed.run(1,'read')
  const original=await first.run(1,'read')
  const {order}=await first.run(1,'buy',{version:offer.version,accepted:original.approval})
  await assert.rejects(changed.run(1,'buy',{version:'v2',accepted:fresh.approval}),{status:409})
  const check=await changed.run(1,'check',{id:order.id})
  assert.equal(check.approval,original.approval)
  assert.equal(check.order.offer.amount,offer.amount)
  const resume=await changed.run(1,'buy',{version:check.order.offer.version,accepted:check.approval})
  assert.equal(resume.order.url,order.url)
  assert.equal(posts().length,1)
  fixture.decide(row().payment,true)
  await changed.sweep()
  assert.equal((await changed.run(1,'read')).order.status,'paid')
})

test('после обрыва до отправки и смены каталога только явный повтор оплачивает принятый снимок',async t=>{
  const {config,control,db,posts,row}=stand(t)
  const open=offer=>createOrders({db,merchant:config.shopId,provider:createYooKassa(config),requireAcceptance:true,offer})
  const first=open(offer)
  const {approval}=await first.run(1,'read')
  const body={version:offer.version,accepted:approval}
  control.intercept=()=>{throw Error('offline')}
  const {order}=await first.run(1,'buy',body)
  const attempt=row().attempt
  assert.equal(order.url,undefined)
  control.intercept=null
  const next=open({...offer,amount:15000,version:'v2'})
  await next.sweep()
  const checked=await next.run(1,'check',{id:order.id})
  assert.equal(checked.order.retry,true)
  assert.equal(posts().length,0)
  const resumed=await next.run(1,'buy',body)
  assert.ok(resumed.order.url)
  assert.equal(resumed.order.id,order.id)
  assert.equal(posts().length,1)
  assert.equal(posts()[0].key,attempt)
  assert.equal(posts()[0].body.amount.value,'123.45')
})

test('фоновая проверка после обрыва не поглощает явное продолжение из нескольких окон',async t=>{
  const {start,fixture,control,row}=stand(t),orders=start()
  control.intercept=(req,send)=>{if(req.method==='POST')throw Error('offline');return send()}
  await buy(orders)
  const attempt=row().attempt
  const gate=Promise.withResolvers(),started=Promise.withResolvers()
  control.intercept=async(req,send)=>{
    if(req.path==='/v3/payments'&&req.method==='GET'){
      started.resolve()
      await gate.promise
    }
    return send()
  }
  const sweep=orders.sweep()
  await started.promise
  const repeat=Promise.all(Array.from({length:10},()=>buy(orders)))
  gate.resolve()
  await sweep
  const result=await repeat
  assert.ok(result.every(v=>v.order.url))
  assert.equal(new Set(result.map(v=>v.order.url)).size,1)
  assert.equal(row().attempt,attempt)
  assert.equal(fixture.counts.created,1)
})

test('заказ без записи согласия не продолжает оплату после включения обязательного согласия',async t=>{
  const {config,db,start,posts}=stand(t)
  const {order}=await buy(start())
  const strict=createOrders({db,merchant:config.shopId,provider:createYooKassa(config),requireAcceptance:true,offer})
  const check=await strict.run(1,'check',{id:order.id})
  assert.equal(check.order.url,undefined)
  assert.equal(check.order.retry,undefined)
  await assert.rejects(strict.run(1,'buy',{version:offer.version,accepted:check.approval}),{status:409})
  assert.equal(posts().length,1)
})

test('полный возврат после потери ответа и прежней отмены закрывает доступ по уведомлению',async t=>{
  const {start,fixture,row,control,posts}=stand(t),orders=start()
  const {order}=await buy(orders)
  fixture.decide(row().payment,true)
  await orders.sweep()
  let success
  control.intercept=async(req,send)=>{
    const response=await send()
    if(req.path!=='/v3/refunds')return response
    if(req.method==='POST'){
      success=await response.json()
      throw Error('lost')
    }
    const page=await response.json()
    return Response.json({...page,items:[{...success,id:'old',status:'canceled'},...page.items]})
  }
  assert.equal((await orders.run(1,'refund',{id:order.id})).order.status,'refunding')
  const next=start()
  const notice={raw:Buffer.from(JSON.stringify({type:'notification',event:'refund.succeeded',object:success}))}
  await next.notify(notice)
  assert.equal(next.access(1,offer.product),'closed')
  await next.notify(notice)
  await next.sweep()
  const result=await next.run(1,'check',{id:order.id})
  assert.equal(result.order.status,'refunded')
  assert.equal(result.order.receipts.length,2)
  assert.equal(posts().length,2)
  assert.equal(fixture.counts.refunded,1)
})

test('подтверждение после старого ответа о платеже вызывает новую сверку до ответа на уведомление',async t=>{
  const {start,fixture,row,control}=stand(t),orders=start()
  const {order}=await buy(orders)
  const id=row().payment
  const gate=Promise.withResolvers(),started=Promise.withResolvers(),verified=Promise.withResolvers()
  let count=0
  control.intercept=async(req,send)=>{
    const response=await send()
    if(req.path==='/v3/payments/'+id){
      if(++count===1){started.resolve();await gate.promise}
      else verified.resolve()
    }
    return response
  }
  const early=orders.run(1,'check',{id:order.id})
  await started.promise
  fixture.decide(id,true)
  const notification=orders.notify(event({id,status:'succeeded'}))
  await verified.promise
  await new Promise(resolve=>setImmediate(resolve))
  gate.resolve()
  await Promise.all([early,notification])
  assert.equal(row().status,'paid')
})

test('отмена возврата провайдером завершает ожидание без второго возврата',async t=>{
  const {start,fixture,row,control,posts,db}=stand(t),orders=start()
  const {order}=await buy(orders)
  fixture.decide(row().payment,true)
  await orders.sweep()
  const canceled={id:'return-1',payment_id:row().payment,status:'canceled',amount:{value:'123.45',currency:'RUB'}}
  control.intercept=(req,send)=>{
    if(req.path==='/v3/refunds'&&req.method==='GET')return Response.json({type:'list',items:[canceled]})
    return req.path.startsWith('/v3/refunds')?Response.json(canceled):send()
  }
  await orders.run(1,'refund',{id:order.id})
  await orders.sweep()
  const result=await orders.run(1,'read')
  assert.equal(result.order.status,'refund_failed')
  assert.equal(result.access,'open')
  await assert.rejects(orders.run(1,'refund',{id:order.id}),{status:409})
  assert.equal(posts().length,2)
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  await orders.resumeAfterRestore()
  assert.equal((await orders.run(1,'read')).order.status,'refund_failed')
  assert.equal(orders.access(1,'course'),'open')
})

test('после обрыва до отправки возврат продолжается с исходным ключом только после полной сверки',async t=>{
  const {db,start,fixture,control,row,posts}=stand(t),orders=start()
  const {order}=await buy(orders)
  fixture.decide(row().payment,true)
  await orders.sweep()
  control.intercept=()=>{throw Error('offline')}
  assert.equal((await orders.run(1,'refund',{id:order.id})).order.status,'refunding')
  const key=db.prepare('SELECT request FROM refunds').get().request
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  const restored=start()
  control.intercept=(req,send)=>{
    if(req.path==='/v3/refunds')throw Error('offline')
    return send()
  }
  await assert.rejects(restored.resumeAfterRestore())
  assert.equal(restored.access(1,'course'),'closed')
  assert.equal(posts().length,1)
  // An unresolved refund in the provider ledger is not proof of absence.
  control.intercept=(req,send)=>req.path==='/v3/refunds'
    ?Response.json({type:'list',items:[{id:'processing',payment_id:row().payment,status:'pending'}]})
    :send()
  await assert.rejects(restored.resumeAfterRestore(),{status:409})
  assert.equal((await restored.run(1,'read')).recovering,true)
  assert.equal(posts().length,1)
  control.intercept=null
  await restored.resumeAfterRestore()
  assert.equal(posts().length,1)
  assert.equal((await restored.run(1,'read')).recovering,false)
  await restored.sweep()
  await restored.sweep()
  assert.equal(row().status,'refunded')
  assert.deepEqual(posts().filter(r=>r.path==='/v3/refunds').map(r=>r.key),[key])
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:1})
})

async function delayedRefund(t){
  const {db,start,fixture,control,row}=stand(t),orders=start()
  await buy(orders)
  const {payment}=row()
  fixture.decide(payment,true)
  await orders.sweep()
  assert.equal(orders.access(1,'course'),'open')
  const response=await fixture.fetch('/v3/refunds',{method:'POST',headers:{'Idempotence-Key':'external'},
    body:JSON.stringify({payment_id:payment,amount:{value:'123.45',currency:'RUB'}})})
  const object=await response.json()
  assert.equal(object.status,'succeeded')
  const notice={raw:Buffer.from(JSON.stringify({type:'notification',event:'refund.succeeded',object}))}
  control.intercept=async(req,send)=>{
    const response=await send()
    if(!req.path.startsWith('/v3/payments'))return response
    const data=await response.json()
    for(const entry of data.items||[data])delete entry.refunded_amount
    return Response.json(data)
  }
  return {db,orders,notice,control}
}

test('реестр возвратов не позволяет открыть доступ по отстающей сводке платежей',async t=>{
  const {db,orders,control}=await delayedRefund(t)
  db.exec('INSERT INTO recovery_lock VALUES(1)')
  await assert.rejects(orders.resumeAfterRestore(),{status:409})
  assert.equal(orders.access(1,'course'),'closed')
  control.intercept=null
  await orders.resumeAfterRestore()
  const result=await orders.run(1,'read')
  assert.equal(result.recovering,false)
  assert.equal(result.order.status,'refunded')
  assert.equal(result.access,'closed')
})

test('подтверждённый у провайдера полный возврат закрывает доступ до обновления сводки платежа',async t=>{
  const {orders,notice}=await delayedRefund(t)
  await orders.notify(notice)
  await orders.notify(notice)
  const result=await orders.run(1,'read')
  assert.equal(result.access,'closed')
  assert.equal(result.order.status,'refunded')
  assert.deepEqual(result.order.receipts.map(r=>r.kind),['paid','refunded'])
})

test('уведомление не подтверждает возврат с другой суммой, датой или платежом',async t=>{
  const {orders,notice,control}=await delayedRefund(t)
  const delayed=control.intercept
  for(const patch of [{amount:{value:'123.44',currency:'RUB'}},{created_at:new Date(1).toISOString()},{payment_id:'other'}]){
    control.intercept=async(req,send)=>{
      const response=await delayed(req,send)
      if(!req.path.startsWith('/v3/refunds/'))return response
      return Response.json({...await response.json(),...patch})
    }
    await assert.rejects(orders.notify(notice))
    const result=await orders.run(1,'read')
    assert.equal(result.order.status,'paid')
    assert.equal(result.order.receipts.length,1)
  }
  control.intercept=delayed
  await orders.notify(notice)
  assert.equal(orders.access(1,'course'),'closed')
})

test('реестр без подтверждённого охвата всей истории не снимает блокировку',async t=>{
  const {config,control}=stand(t)
  const scope={merchant:'100500',product:'course'}
  for(const [age,expected] of [[undefined,false],[1100,false],[15,true]]){
    const provider=createYooKassa({...config,shopCreatedAt:age&&new Date(control.time-age*86400000).toISOString()})
    assert.equal((await provider.ledger(scope)).complete,expected)
  }
})

test('тестовый магазин с картой — только проверенный redirect, API не получает данные карты',async t=>{
  const {db,config}=stand(t)
  let response,created=0
  const fetch=async(url,request)=>{
    assert.equal(new URL(url).origin,'https://api.yookassa.ru')
    assert.equal(request.redirect,'error')
    const path=new URL(url).pathname
    if(path==='/v3/me')return Response.json({account_id:'100500',status:'enabled',test:true,payment_methods:['bank_card']})
    if(path==='/v3/payments'&&request.method==='POST'){
      const data=JSON.parse(request.body)
      assert.deepEqual(data.payment_method_data,{type:'bank_card'})
      assert.equal(data.capture,true)
      created++
      response={id:'test-payment',status:'pending',paid:false,amount:data.amount,metadata:data.metadata,
        payment_method:{type:'bank_card'},recipient:{account_id:'100500'},test:true,
        confirmation:{type:'redirect',confirmation_url:'https://yoomoney.ru/checkout/test'}}
      return Response.json(response)
    }
    assert.equal(path,'/v3/payments/test-payment')
    return Response.json(response)
  }
  const provider=createYooKassa({...config,method:'bank_card',fetch})
  const orders=createOrders({db,provider,offer,merchant:config.shopId})
  const {order}=await buy(orders)
  assert.equal(order.url,'https://yoomoney.ru/checkout/test')
  response.confirmation.confirmation_url='https://example.invalid/checkout'
  assert.equal((await buy(orders)).order.url,undefined)
  Object.assign(response,{status:'succeeded',paid:true,captured_at:new Date().toISOString()})
  assert.equal((await orders.run(1,'check',{id:order.id})).order.status,'paid')
  assert.equal(created,1)
})

test('Если ответ банка недоступен, статус сохраняется, а повтор проверки снимает предупреждение',async t=>{
  const {start,fixture,row,control,posts}=stand(t),orders=start()
  const {id}=(await buy(orders)).order
  fixture.decide(row().payment,true)
  control.intercept=()=>{throw Error('offline')}
  const check=()=>orders.run(1,'check',{id})
  const pending=await check()
  assert.equal(pending.unavailable,true)
  assert.equal(pending.order.status,'pending')
  assert.equal(pending.order.url,undefined)
  assert.equal(pending.order.retry,undefined)
  assert.equal(posts().length,1)
  control.intercept=null
  const paid=await check()
  assert.equal(paid.order.status,'paid')
  assert.equal(paid.unavailable,undefined)
  control.intercept=()=>{throw Error('offline')}
  const refund=await orders.run(1,'refund',{id})
  assert.equal(refund.unavailable,true)
  assert.equal(refund.order.status,'refunding')
  assert.equal((await check()).unavailable,true)
  assert.equal(posts().length,1)
  control.intercept=null
  const done=await check()
  assert.equal(done.order.status,'refunded')
  assert.equal(done.unavailable,undefined)
  assert.deepEqual(fixture.counts,{created:1,captured:1,refunded:1})
})
