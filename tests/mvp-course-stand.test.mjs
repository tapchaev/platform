import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {get} from 'node:http'
import {appendFileSync,cpSync,mkdirSync,mkdtempSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {courseOpens,discountEnds,trialTag} from '../school/trial-offer.mjs'
import {hash,readPair,recordPair} from '../tools/mvp-edition.mjs'
import {createFixture} from '../server/account-fixture.mjs'
import {startCourseStand} from '../server/course-stand.mjs'
import {courseFiles} from '../server/course-files.mjs'
import {checkPair} from '../tools/mvp-pair.mjs'
import {createAccountLink} from '../lab/practice-only/launcher/account-link.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

function scratch(t){
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-stand-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}

// Tiny private package, including a compressed protected asset. Never mutate a supplied release.
function release(t,separate=true){
  const root=scratch(t)
  const pair={}
  let protectedPath
  for(const kind of ['free','full']){
    const dir=pair[kind]=join(root,kind,'web')
    mkdirSync(join(dir,'assets'),{recursive:true})
    const files=[]
    function add(name,ext,text){
      const file=name+'-'+hash(text).slice(0,20)+'.'+ext
      files.push(file)
      writeFileSync(join(dir,'assets',file),text)
      return 'assets/'+file
    }
    for(let id=1;id<=(kind==='free'?4:49);id++){
      const text=JSON.stringify({brief:'Урок '+id,dialogue:[],project:'пример'})
      const path=add('lesson-'+id,'json',text)
      if(id===47){
        protectedPath='/full/'+path
        writeFileSync(join(dir,path+'.gz'),gzipSync(text))
      }
    }
    if(kind==='full')add('lesson-11','js','export default 11')
    const entry=add('course','js',JSON.stringify(files))+add('school','js','fixture')
    writeFileSync(join(dir,'.generated.json'),JSON.stringify(files))
    writeFileSync(join(dir,'index.html'),'<meta name="course-edition" content="'+hash(kind).slice(0,10)+'">'+
      '<meta name="course-access" content="'+kind+'"><meta name="course-offer" content="'+trialTag+'">'+
      (separate?'<meta name="course-rehearsal" content="separate">':'')+entry)
  }
  recordPair(pair)
  return {root,pair,protectedPath,expected:readPair(pair).manifest}
}

// Exercise the same HTTP checks on the separate-bank builds when supplied.
// The private server accepts an export with neither offline sibling.
function course(t){
  const {MVP_SEPARATE_FREE_WEB:free,MVP_SEPARATE_FULL_WEB:full}=process.env
  if(!free&&!full)return release(t)
  assert.ok(free&&full,'Both separate-bank editions are required')
  const {file,manifest:expected}=readPair({free,full})
  const root=scratch(t)
  cpSync(file,join(root,'PAIR.json'))
  for(const [kind,path] of Object.entries({free,full}))cpSync(path,join(root,kind,'web'),{recursive:true})
  const asset=Object.keys(expected.sha256).find(name=>/^full\/web\/assets\/lesson-47-\w+\.json$/.test(name))
  return {root,expected,protectedPath:asset.replace('full/web','/full')}
}

test('AUTH-01 · сборки с раздельной оплатой и с диалогом не взаимозаменяемы',async t=>{
  const separate=release(t),plain=release(t,false)
  const unexpected=()=>assert.fail('provider called')
  assert.throws(()=>checkPair(separate.root,separate.expected),/payment mode/)
  await assert.rejects(startCourseStand({root:plain.root,expected:plain.expected,identity:unexpected,deliver:unexpected,bank:unexpected}),/payment mode/)
})

test('AUTH-01 · без независимого эталона и всех трёх служб стенд не запускается',async t=>{
  const {root,expected,pair}=release(t)
  const unexpected=()=>assert.fail('provider called')
  const config={root,expected,identity:unexpected,deliver:unexpected,bank:unexpected}
  for(const field of Object.keys(config)){
    const missing={...config}
    delete missing[field]
    await assert.rejects(startCourseStand(missing),/configuration/)
  }
  for(const extra of [{host:'0.0.0.0'},{demoMail:true},{database:'disk'},{store:'disk'},{reference:{}},{identity:fetch},{bank:fetch},
    {now:()=>Infinity},{now:()=>Number.MAX_SAFE_INTEGER}]){
    await assert.rejects(startCourseStand({...config,...extra}),/configuration|clock/)
  }
  const offline=join(root,'full','index.html')
  writeFileSync(offline,'offline')
  await assert.rejects(startCourseStand(config),/package contents/)
  unlinkSync(offline)
  const file=join(pair.free,'index.html')
  appendFileSync(file,'edited')
  unlinkSync(join(root,'PAIR.json'))
  recordPair(pair)
  await assert.rejects(startCourseStand(config),/Different course builds/)
})

test('AUTH-01 · отключённый или чужой тестовый магазин не запускает выдачу',async t=>{
  const {root,expected}=release(t)
  const identity=()=>assert.fail(),deliver=()=>assert.fail()
  for(const shop of [{test:false},{status:'disabled'},{account_id:'other'},{payment_methods:[]}]){
    const bank=async path=>{
      assert.equal(path,'/v3/me')
      return Response.json({status:'enabled',account_id:'100500',test:true,...shop})
    }
    await assert.rejects(startCourseStand({root,expected,identity,deliver,bank}),/ЮKassa/)
  }
})

test('DATA-01 · у одной серии копий единственный адрес банка даже при параллельном старте',async t=>{
  const {root,expected}=release(t)
  const files=courseFiles(courseOpens-1),fixture=createFixture(()=>courseOpens)
  const unexpected=()=>assert.fail('user operation during startup')
  const start=()=>startCourseStand({root,expected,now:()=>courseOpens,identity:unexpected,deliver:unexpected,
    bank:fixture.fetch,store:files.store('current')})
  const results=await Promise.allSettled([start(),start()])
  const running=results.filter(s=>s.status==='fulfilled').map(s=>s.value)
  const origin=running[0]?.site
  try{
    assert.equal(running.length,1)
    await assert.rejects(start())
    await running.pop().close()
    running.push(await start())
    assert.equal(running[0].site,origin)
  }finally{
    await Promise.all(running.map(s=>s.close()))
    files.clean()
  }
})

for(const persistent of [false,true])test('AUTH-01 · код вне браузера, подтверждение банка и обе границы календаря'+
  (persistent?' · перезапуск, продление и восстановление SQLite':' · смена личности'),async t=>{
  const {root,expected,protectedPath}=course(t)
  t.diagnostic('Пара '+expected.editions.free+' / '+expected.editions.full)
  let time=courseOpens-120000,payment,otp,authorization,fault
  const now=()=>time,fixture=createFixture(now)
  async function bank(path,options){
    assert.ok(path.startsWith('/v3/'))
    if(fault==='offline')throw Error('offline')
    if(fault==='before'&&options.method==='POST')throw Error('request not delivered')
    const response=await fixture.fetch(path,options)
    if(path==='/v3/payments'&&options.method==='POST')payment=(await response.clone().json()).id
    if(fault==='amount')return Response.json({...await response.json(),amount:{value:'1.00',currency:'RUB'}})
    return response
  }
  function deliver(to,code){
    assert.equal(to,'first@example.test')
    otp=code
  }
  function identity(path,{body,headers}){
    if(path==='/token'){
      const challenge=createHash('sha256').update(body.get('code_verifier')).digest('base64url')
      assert.equal(challenge,authorization.get('code_challenge'))
      assert.equal(body.get('code'),'second')
      return Response.json({access_token:'local'})
    }
    assert.equal(path,'/info?format=json')
    assert.equal(headers.Authorization,'OAuth local')
    return Response.json({client_id:authorization.get('client_id'),psuid:'second-student'})
  }
  const files=persistent?courseFiles(time-60000):null
  const start=(slot='current',reference)=>startCourseStand({root,expected,identity,deliver,bank,now,
    store:files?.store(slot),reference})
  let app=await start(),site=app.site
  t.after(async()=>{try{await app?.close()}finally{files?.clean()}})
  assert.match(site,/^http:\/\/127\.0\.0\.1:\d+$/)
  const cookies=new Map()
  const cookie=()=>[...cookies.values()].join('; ')
  let profile
  async function request(path,status=200,data,headers={},method=data?'POST':'GET'){
    const form=data instanceof URLSearchParams
    // A restart deliberately discards every socket at the same origin.
    const response=await fetch(site+path,{method,headers:{origin:site,cookie:cookie(),connection:'close',
      ...(profile?{'X-Profile':profile}:{}),...(!form?{'Content-Type':'application/json'}:{}),...headers},
      body:form?data:JSON.stringify(data),redirect:'manual'})
    assert.equal(response.status,status,path)
    assert.match(response.headers.get('cache-control'),/no-store/)
    for(const entry of response.headers.getSetCookie())cookies.set(entry.split('=')[0],entry.split(';')[0])
    return response
  }
  const api=async(path,data,status)=>(await request('/api/'+path,status,data)).json()
  const {version,digest}=await api('consent')
  const consent={consent:version,digest}
  const mail={...consent,email:'first@example.test',remember:true}
  const emailLogin=async()=>{
    assert.deepEqual(await api('email/start',mail),{ok:true})
    assert.match(otp,/^\d{6}$/)
    await api('email/verify',{code:otp})
    otp=null
    const me=await api('me')
    assert.ok(me.profile)
    assert.ok(!('trialProfile' in me))
    profile=me.profile
  }
  assert.equal(await new Promise((resolve,reject)=>{
    get(site+'/',{headers:{host:'other.test'}},response=>{
      response.resume()
      resolve(response.statusCode)
    }).on('error',reject)
  }),403)
  await (await request('/')).arrayBuffer()
  await request(protectedPath,401)
  await api('email/start',{...mail,digest:'stale'},403)
  await api('email/start',{...mail,email:'person@another.test'},503)
  assert.equal(otp,undefined)
  await emailLogin()
  const first=profile
  const offer=await api('order')
  assert.equal(offer.offer.amount,290000)
  const buy=info=>({version:info.offer.version,accepted:info.approval})
  await api('order/buy',{...buy(offer),amount:1},409)
  const {order}=await api('order/buy',buy(offer))
  assert.equal(order.status,'pending')
  await api('order/simulate',{id:order.id,success:true},404)
  await request(protectedPath,403)
  assert.ok(fixture.decide(payment,true,'sbp'))
  assert.equal((await api('order/check',{id:order.id})).access,'waiting')
  time=courseOpens-1
  await request(protectedPath,403)
  time=courseOpens
  const paid=await request(protectedPath,200,undefined,{'accept-encoding':'gzip'})
  assert.equal(paid.headers.get('content-encoding'),'gzip')
  assert.match(paid.headers.get('vary'),/Cookie/)
  assert.equal(hash(Buffer.from(await paid.arrayBuffer())),expected.sha256[protectedPath.replace('/full/','full/web/')])
  await (await request('/full/')).arrayBuffer()
  for(const path of [protectedPath.slice(5),'/full/web/index.html','/PAIR.json','/course','/settings','/install','/latest.json',
    '/lab/0.4.0/DAYMAYR-Lab-linux-x64.tar.gz'])
    await request(path,404)
  const old=cookie()
  const login=await request('/api/login',303,new URLSearchParams({...consent,remember:'yes'}))
  const url=new URL(login.headers.get('location'))
  assert.equal(url.origin,site)
  authorization=url.searchParams
  await request(url.pathname+url.search,404)
  const callback=await request('/api/login/done?code=second&state='+authorization.get('state'),303)
  assert.match(callback.headers.get('location'),/account=in$/)
  await api('order',undefined,409)
  profile=(await api('me')).profile
  assert.ok(profile&&profile!==first)
  await request(protectedPath,401,undefined,{cookie:old})
  await request(protectedPath,403,undefined,{'X-Profile':first})
  await request(protectedPath,403,undefined,{},'HEAD')
  const second=await api('order')
  assert.equal(second.order,null)
  time=discountEnds
  await api('order/buy',buy(second),409)
  assert.equal(fixture.counts.created,1)
  const next=await api('order')
  assert.equal(next.offer.amount,490000)
  const later=await api('order/buy',buy(next))
  assert.ok(fixture.decide(payment,true,'bank_card'))
  for(const failure of ['offline','amount']){
    fault=failure
    const result=await api('order/check',{id:later.order.id})
    assert.ok(result.unavailable)
    assert.equal(result.access,'closed')
    await request(protectedPath,403)
  }
  fault=null
  assert.equal((await api('order/check',{id:later.order.id})).access,'open')
  await request(protectedPath)
  time=Infinity
  await request(protectedPath,503)
  time=discountEnds+1
  await api('logout',{})
  profile=undefined
  await request(protectedPath,401)
  await emailLogin()
  assert.equal(profile,first)
  assert.equal((await api('order')).order.offer.amount,290000)
  await request(protectedPath)
  assert.equal(fixture.counts.created,2)
  if(!persistent)return
  // No real VM here. The real HTTP adapter can send a report, but grading is
  // always a separate operation outside the student's API.
  const link=createAccountLink({site:Number(new URL(site).port),fetch,now})
  const {code}=await link.manage('start')
  assert.match(code,/^[A-Z2-9]{8}$/)
  await request('/api/lab-device/start',403,{key:'invalid'},{'X-Lab-Version':'1'})
  await request('/api/lab',409,undefined,{'X-Profile':''})
  await request('/api/lab/pair',403,{code},{origin:'https://other.invalid'})
  await request('/api/lab/pair',409,{code},{'X-Profile':'other'})
  const bound=await api('lab/pair',{code})
  assert.equal(bound.station.state,'confirm')
  assert.equal(bound.station.profile,first.slice(0,5))
  assert.equal((await link.manage('refresh')).profile,bound.station.profile)
  assert.equal((await link.manage('confirm')).state,'active')
  const item=tasks.find(task=>task.n===5)
  const local=async()=>({installing:false,passed:Object.keys(item.checks)})
  await link.check(item,'check',local,()=>true)
  const report=await api('lab'),attempt=report.works[0].attempt
  assert.equal(report.works[0].status,'review')
  assert.equal(report.outcome.practice.done,0)
  await request('/api/lab/confirm',404,{attempt})
  assert.equal(app.labOperator.confirm(first,attempt,'fixture-5'),true)
  assert.equal((await api('lab')).outcome.practice.done,1)
  await api('logout-everywhere',{})
  await request('/api/lab',401)
  await assert.rejects(link.manage('refresh'),{status:401})
  time+=60001 // request a new email code after the resend window
  profile=undefined
  await emailLogin()
  const reopened=await api('lab')
  assert.equal(reopened.station,null)
  assert.equal(reopened.outcome.practice.done,1)
  assert.ok(app.pastOperator.confirm(first,'linux',11,'verified-fixture'))
  await request('/api/past/linux/11',200,undefined,{},'HEAD')
  await request('/api/past/linux/12',404,undefined,{},'HEAD')
  async function restart(name,reference){
    await app?.close()
    app=null
    app=await start(name,reference)
    assert.equal(app.site,site,'restart must keep the original bank return URL')
    site=app.site
    cookies.clear()
    profile=undefined
    await request('/api/readyz')
    await request(protectedPath,401)
    await emailLogin()
    assert.equal(profile,first)
    assert.equal((await api('past/linux/11')).id,11)
    await request('/api/past/linux/12',404)
  }
  const end=Date.parse('2028-01-11T00:00:00+03:00')
  time=end-1
  await restart('current')
  await request(protectedPath)
  time=end
  await request(protectedPath,403)
  await restart('current')
  files.copy('current','stale')
  const expired=await api('order')
  assert.equal(expired.access,'expired')
  assert.equal(expired.order.id,order.id)
  assert.ok(expired.reorder)
  const form={version:expired.offer.version,accepted:expired.reorder.approval,replaces:order.id}
  fault='before'
  const interrupted=await api('order/buy',form)
  assert.equal(interrupted.unavailable,true)
  assert.equal(fixture.counts.created,2)
  fault=null
  await restart('current')
  const afterRestart=await api('order/check',{id:interrupted.order.id})
  assert.equal(afterRestart.order.retry,true)
  const renewal=await api('order/buy',form)
  assert.equal(renewal.order.id,interrupted.order.id)
  assert.ok(renewal.order.url)
  assert.equal(renewal.order.offer.amount,490000)
  assert.ok(fixture.decide(payment,true,'sbp'))
  const renewed=await api('order/check',{id:renewal.order.id})
  assert.equal(renewed.access,'open')
  assert.equal(renewed.history[0].id,order.id)
  assert.equal(renewed.history[0].accessUntil,end)
  files.copy('current','fresh')
  await app.close()
  app=null
  await assert.rejects(start('stale',files.store('current')),/orders differ/)
  await restart('fresh',files.store('current'))
  const restored=await api('order')
  assert.equal(restored.order.id,renewed.order.id)
  assert.equal(restored.order.accessUntil,Date.parse('2029-01-11T00:00:00+03:00'))
  assert.deepEqual(restored.history,renewed.history)
  await request(protectedPath)
  assert.deepEqual(fixture.counts,{created:3,captured:3,refunded:0})
})
