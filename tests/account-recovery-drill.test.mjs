// Recovery rehearsal on throwaway SQLite files. No listener or external transport.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {createAccounts,openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {createYooKassa} from '../server/yookassa.mjs'
import {createFixture} from '../server/account-fixture.mjs'
import {coursePreview} from '../server/course-preview.mjs'

const site='http://127.0.0.1:8123',asset='/full/assets/lesson.json'
const progress=JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:1,
  data:{'cyborg.linux.path.v1':{history:[{id:3,time:2000}],steps:{},choices:{},last:3}}})
const copyScript=fileURLToPath(new URL('../server/copy.mjs',import.meta.url))
const copy=(from,to,...options)=>execFileSync(process.execPath,[copyScript,from,to,...options],{env:{},stdio:'pipe'})

// Keep the cookies across replacement of the application process.
function device(server,jar=new Map()){
  async function call(url,body,status=200,profile){
    const form=body instanceof URLSearchParams
    const req={method:body?url==='/api/progress'?'PUT':'POST':'GET',url,socket:{remoteAddress:'127.0.0.1'},
      headers:{origin:site,cookie:[...jar.values()].join('; '),...(profile?{'x-profile':profile}:{}),
        'content-type':form?'application/x-www-form-urlencoded':'application/json'},
      async *[Symbol.asyncIterator](){if(body)yield Buffer.from(form?body.toString():JSON.stringify(body))}}
    const headers={}
    const result=await new Promise((resolve,reject)=>{
      server.emit('request',req,{
        statusCode:200,setHeader:(k,v)=>{headers[k]=v},hasHeader:k=>k in headers,
        writeHead(code,h){this.statusCode=code;Object.assign(headers,h)},
        end(data){resolve({status:this.statusCode,text:String(data??'')})},destroy(){reject(Error('response closed'))}
      })
    })
    assert.equal(result.status,status,url)
    for(const entry of [headers['Set-Cookie']??[]].flat())jar.set(entry.split('=')[0],entry.split(';')[0])
    if(status===303)return new URL(headers.Location)
    return url.startsWith('/api/')?JSON.parse(result.text):result.text
  }
  const approval=async()=>{
    const {version,digest}=await call('/api/consent')
    return {consent:version,digest}
  }
  const begin=async()=>call('/api/login',new URLSearchParams(await approval()),303)
  async function yandex(){
    const state=(await begin()).searchParams.get('state')
    await call('/api/login/done?code=demo&state='+state,null,303)
    return (await call('/api/me')).profile
  }
  async function email(profile){
    const {demoCode}=await call('/api/email/start',{...await approval(),email:'learner@example.test',link:!!profile},200,profile)
    await call('/api/email/verify',{code:demoCode},200,profile)
    const me=await call('/api/me')
    assert.ok(me.in&&me.emailLinked)
    return me.profile
  }
  return {call,jar,begin,yandex,email}
}

function rehearsal(t){
  const dir=mkdtempSync(join(tmpdir(),'cyberobarg-recovery-'))
  const file=name=>join(dir,name)
  const running=new Set()
  t.after(()=>{for(const stop of running)stop();rmSync(dir,{recursive:true,force:true})})
  const free=file('free'),full=file('full')
  for(const path of [free,full]){
    mkdirSync(join(path,'assets'),{recursive:true})
    writeFileSync(join(path,'.generated.json'),path===free?'[]':'["lesson.json"]')
  }
  writeFileSync(join(full,'assets','lesson.json'),'{"lesson":5}')
  const course=coursePreview({free,full,opens:1}),bank=createFixture()
  const created=new Date(Date.now()-60000).toISOString()
  let posts=0,offline=false
  async function transport(url,options){
    if(options.method==='POST')posts++
    if(offline)throw Error('offline')
    return bank.fetch(url,options)
  }
  function start(name){
    const db=openBase(file(name))
    const ordersAt=shopCreatedAt=>createOrders({db,merchant:'100500',offer:course.offer,requireAcceptance:true,
      provider:createYooKassa({db,shopId:'100500',method:'sbp',key:'test_fixture',returnUrl:site+'/',shopCreatedAt,fetch:transport})})
    const orders=ordersAt(created)
    const server=createAccounts({db,site,client:'demo',secret:'fixture',pepper:'x'.repeat(32),
      fetch:async url=>Response.json(url.pathname==='/token'?{access_token:'demo'}:{client_id:'demo',psuid:'user-1'}),
      orders,serveCourse:course.serve,consent:course.consent,demoMail:true,sessionChoice:true})
    const stop=()=>{server.emit('close');db.close();running.delete(stop)}
    running.add(stop)
    return {db,orders,ordersAt,stop,device:jar=>device(server,jar)}
  }
  function restore(name,from='snapshot'){
    copy(file(from),file(name),'--restore')
    return start(name)
  }
  return {file,start,restore,bank,posts:()=>posts,disconnect:value=>{offline=value}}
}

async function purchase(app,buyer,bank,profile){
  const {offer,approval}=await buyer.call('/api/order',null,200,profile)
  const payload={version:offer.version,accepted:approval}
  const {order}=await buyer.call('/api/order/buy',payload,200,profile)
  const {payment}=app.db.prepare('SELECT payment FROM orders WHERE id=?').get(order.id)
  assert.ok(bank.decide(payment,true))
  const event={type:'notification',event:'payment.succeeded',object:await (await bank.fetch('/v3/payments/'+payment)).json()}
  await buyer.call('/api/order/event',event)
  assert.equal((await buyer.call('/api/order',null,200,profile)).access,'open')
  assert.equal(await buyer.call(asset),'{"lesson":5}')
  return {id:order.id,payload,event}
}

function records(db){
  return ['id,who,created FROM users','* FROM email_links','* FROM consents','* FROM progress',
    '* FROM order_acceptances','id,user,product,snapshot,merchant,attempt,payment,paidAt FROM orders']
    .map(query=>db.prepare('SELECT '+query).all())
}

test('EXT-07/08 · оплаченный снимок, обрыв сверки, возврат после копии и повторный откат',async t=>{
  const drill=rehearsal(t),source=drill.start('source'),buyer=source.device()
  const profile=await buyer.yandex()
  assert.ok(profile)
  assert.equal(await buyer.email(profile),profile)
  const saved=await buyer.call('/api/progress',{progress},200,profile)
  assert.equal(saved.version,1)
  const {id,event,payload}=await purchase(source,buyer,drill.bank,profile)
  const pending=(await buyer.begin()).searchParams.get('state')
  assert.ok(pending)
  assert.equal(source.db.prepare('SELECT count(*) n FROM logins').get().n,1)
  const expected=records(source.db)
  assert.ok(expected.every(rows=>rows.length===1))
  const started=performance.now()
  copy(drill.file('source'),drill.file('snapshot'))
  const snapshot=new DatabaseSync(drill.file('snapshot'),{readOnly:true})
  try{
    assert.deepEqual(records(snapshot),expected)
    for(const name of ['sessions','logins'])assert.equal(snapshot.prepare('SELECT count(*) n FROM '+name).get().n,0)
    assert.equal(snapshot.prepare('SELECT id FROM recovery_lock').get().id,1)
  }finally{snapshot.close()}
  // The live profile and its order remain intact after taking a snapshot.
  assert.equal((await buyer.call('/api/me')).profile,profile)
  const refunded=await buyer.call('/api/order/refund',{id},200,profile)
  assert.equal(refunded.order.status,'refunded')
  await buyer.call(asset,null,403)
  source.stop()
  for(const name of ['first','rollback']){
    const app=drill.restore(name)
    const stale=app.device(new Map(buyer.jar))
    await stale.call(asset,null,401)
    assert.equal((await stale.call('/api/me')).in,false)
    const callback=await stale.call('/api/login/done?code=demo&state='+pending,null,303)
    assert.match(callback.hash,/account=expired/)
    const user=app.device()
    assert.equal(await user.email(),profile)
    assert.deepEqual(await user.call('/api/progress'),saved)
    assert.deepEqual(records(app.db),expected)
    async function blocked(){
      const state=await user.call('/api/order',null,200,profile)
      assert.equal(state.recovering,true)
      assert.equal(state.access,'closed')
      await user.call(asset,null,403)
      await user.call('/api/order/buy',payload,503,profile)
      await user.call('/api/order/refund',{id},503,profile)
      assert.equal(drill.posts(),2)
    }
    assert.equal((await user.call('/api/order',null,200,profile)).order.status,'paid')
    await blocked()
    drill.disconnect(true)
    await assert.rejects(app.orders.resumeAfterRestore(),/offline/)
    await blocked()
    drill.disconnect(false)
    await assert.rejects(app.ordersAt(undefined).resumeAfterRestore(),{status:409})
    await blocked()
    await app.orders.resumeAfterRestore()
    await app.orders.resumeAfterRestore()
    for(let i=0;i<2;i++)await user.call('/api/order/event',event)
    const after=await user.call('/api/order/refund',{id},200,profile)
    assert.deepEqual(after,refunded)
    assert.equal(after.access,'closed')
    assert.deepEqual(after.order.receipts.map(r=>r.kind).sort(),['paid','refunded'])
    await user.call(asset,null,403)
    assert.deepEqual(records(app.db),expected)
    assert.deepEqual(drill.bank.counts,{created:1,captured:1,refunded:1})
    assert.equal(drill.posts(),2)
    app.stop()
  }
  t.diagnostic('Копия, возврат и два восстановления за '+Math.round(performance.now()-started)+' мс')
})

test('EXT-08 · копия версии 1 до email_links, миграция и привязка без второго заказа',async t=>{
  const drill=rehearsal(t),source=drill.start('source'),buyer=source.device()
  const profile=await buyer.yandex()
  const {id}=await purchase(source,buyer,drill.bank,profile)
  source.stop()
  // Only this test fixture represents the schema before email login.
  const legacy=new DatabaseSync(drill.file('source'))
  try{
    assert.equal(legacy.prepare('PRAGMA user_version').get().user_version,1)
    legacy.exec('DROP TABLE email_links')
  }finally{legacy.close()}
  copy(drill.file('source'),drill.file('snapshot'))
  const app=drill.restore('migrated')
  assert.equal(app.db.prepare('SELECT count(*) n FROM email_links').get().n,0)
  await app.device(buyer.jar).call(asset,null,401)
  const linked=app.device()
  assert.equal(await linked.yandex(),profile)
  assert.equal(await linked.email(profile),profile)
  await linked.call(asset,null,403)
  await app.orders.resumeAfterRestore()
  assert.equal(await linked.call(asset),'{"lesson":5}')
  app.stop()
  const next=drill.start('migrated'),byEmail=next.device()
  assert.equal(await byEmail.email(),profile)
  assert.equal((await byEmail.call('/api/order',null,200,profile)).order.id,id)
  assert.equal(await byEmail.call(asset),'{"lesson":5}')
  assert.equal(drill.posts(),1)
})

test('EXT-08 · реестр не восстанавливает привязку почты, сделанную после снимка',async t=>{
  const drill=rehearsal(t),source=drill.start('source'),buyer=source.device()
  const profile=await buyer.yandex()
  const {id}=await purchase(source,buyer,drill.bank,profile)
  copy(drill.file('source'),drill.file('snapshot'))
  assert.equal(await buyer.email(profile),profile)
  copy(drill.file('source'),drill.file('linked'))
  source.stop()
  // An old copy can pass the money checks while missing a later alias.
  const stale=drill.restore('stale')
  await stale.orders.resumeAfterRestore()
  const visitor=stale.device(),other=await visitor.email()
  assert.notEqual(other,profile)
  assert.equal((await visitor.call('/api/order',null,200,other)).order,null)
  await visitor.call(asset,null,403)
  const original=stale.device()
  assert.equal(await original.yandex(),profile)
  assert.equal((await original.call('/api/order',null,200,profile)).order.id,id)
  stale.stop()
  // Discard the rehearsal and recover the new copy instead of buying again.
  const recent=drill.restore('recent','linked')
  await recent.orders.resumeAfterRestore()
  const found=recent.device()
  assert.equal(await found.email(),profile)
  assert.equal((await found.call('/api/order',null,200,profile)).order.id,id)
  assert.equal(await found.call(asset),'{"lesson":5}')
  assert.equal(drill.posts(),1)
})
