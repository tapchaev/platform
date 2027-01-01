import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {createAccounts,openBase} from '../server/accounts.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {createTesters,inviteDigest} from '../server/testers.mjs'
import {studentConsent as consent} from '../school/owner.mjs'

const site='http://127.0.0.1:8081'
const random=()=>randomBytes(32).toString('hex')
const cohort={version:'pilot-1',text:'Проверка по приглашению'}
const yandexProfile={psuid:'user-001',login:'private-login',first_name:'private-given',
  last_name:'private-family',display_name:'private-display',sex:'private-gender'}
async function school(t,change={}){
  const db=openBase(':memory:'),regular=openBase(':memory:'),messages=[]
  const pepper=random(),promo=random()
  const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,promo),limit:5}
  const tester=createTesters({db,pepper,settings})
  let time=Date.now()
  const students={db:regular,pepper:random(),consent,client:'school',secret:random(),
    sendCode:async(to,code)=>messages.push({to,code}),
    fetch:async(url,options)=>{
      assert.equal(options.redirect,'error')
      if(url.pathname==='/token'){
        assert.equal(url.host,'oauth.yandex.ru')
        assert.ok(options.body.get('code_verifier'))
        return Response.json({access_token:'token'})
      }
      assert.equal(url.host,'login.yandex.ru')
      assert.equal(options.headers.Authorization,'OAuth token')
      return Response.json({client_id:'school',...yandexProfile})
    },...change}
  const lab=createLabAccount({db,access:tester.active})
  const server=createAccounts({db,site,pepper,tester,students,lab,sessionChoice:true,consent:cohort,
    now:()=>time,log:()=>{},serveCourse(req,res,url,access){
      res.writeHead(access('course')==='open'?200:401)
      res.end()
    }})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();db.close();regular.close()})
  const base='http://127.0.0.1:'+server.address().port
  function browser(){
    const jar=new Map()
    return async(path,data,status=200,extra={})=>{
      const form=data instanceof URLSearchParams
      const {method=data?'POST':'GET',...headers}=extra
      const response=await fetch(base+(path.startsWith('/')?path:'/api/'+path),{
        redirect:'manual',method,body:form?data:JSON.stringify(data),headers:{
          origin:site,'content-type':form?'application/x-www-form-urlencoded':'application/json',
          cookie:[...jar.values()].join('; '),...headers}})
      assert.equal(response.status,status,method+' '+path.split('?')[0])
      for(const field of response.headers.getSetCookie()){
        const pair=field.split(';')[0]
        jar.set(pair.split('=')[0],pair)
      }
      if(status===303)return new URL(response.headers.get('location'))
      const text=await response.text()
      return text?JSON.parse(text):null
    }
  }
  const guest=browser()
  async function policy(path){
    const {version,digest}=await guest(path)
    return {consent:version,digest,remember:false}
  }
  const student=await policy('consent?student=1'),pilot=await policy('consent')
  const mail=async(b,email='a@example.test')=>{
    assert.deepEqual(await b('email/start',{email,...student}),{ok:true})
    const {code}=messages.at(-1)
    await b('email/verify',{code})
    return b('me')
  }
  const enroll=async b=>{
    const {key}=await b('tester/prepare',{promo,...pilot})
    await b('tester/create',{key,...pilot})
    return key
  }
  const count=()=>db.prepare('SELECT issued FROM tester_counts').get().issued
  return {db,regular,server,browser,student,pilot,messages,mail,promo,enroll,count,tick:ms=>time+=ms}
}

test('Регистрация по почте сохраняет отдельный прогресс. Пять приглашений остаются тестерам',async t=>{
  const {db,regular,browser,student,pilot,mail,promo,enroll,count,tick}=await school(t)
  const b=browser(),registration={email:true,yandex:true}
  assert.deepEqual(await b('me'),{in:false,registration,tester:false})
  assert.notEqual(student.digest,pilot.digest)
  await b('email/start',{email:'a@example.test',...pilot},403)
  await b('tester/prepare',{promo,...student},403)
  const first=await mail(b)
  assert.ok(first.in&&first.emailLinked&&first.temporary)
  assert.equal(first.tester,false)
  assert.equal(count(),0)
  assert.equal(db.prepare('SELECT count(*) AS n FROM users').get().n,0)
  assert.equal(regular.prepare('SELECT count(*) AS n FROM users').get().n,1)
  await b('/full/',undefined,401)
  await b('/full/assets/lesson-47.js',undefined,401,{method:'HEAD'})
  await b('lab',undefined,401,{'X-Profile':first.profile})
  await b('order/buy',{},404)
  await b('tester/prepare',{promo,...pilot},409)
  const progress=(await import('../school/backup.mjs')).createBackup({length:0,getItem:()=>null},[]).save()
  const saved=await b('progress',{progress,baseVersion:0},200,{method:'PUT','X-Profile':first.profile})
  assert.equal(saved.version,1)
  const p=browser(),key=await enroll(p),profile=await p('me')
  assert.ok(profile.in&&profile.tester)
  assert.notEqual(first.profile,profile.profile)
  assert.equal((await p('progress')).progress,null)
  await p('/full/')
  await p('email/start',{email:'a@example.test',...student},409)
  await p('login',new URLSearchParams(student),409)
  await p('progress',undefined,409,{'X-Profile':first.profile})
  await b('tester/login',{key,...pilot},409)
  for(let i=0;i<4;i++)await enroll(browser())
  await browser()('tester/prepare',{promo,...pilot},409)
  assert.equal(count(),5)
  await b('logout',{})
  tick(61000)
  const again=await mail(b)
  assert.equal(again.profile,first.profile)
  assert.equal((await b('progress')).version,1)
  await b('forget',{confirm:true},200,{'X-Profile':first.profile})
  assert.equal((await b('me')).in,false)
  assert.equal(regular.prepare('SELECT count(*) AS n FROM users').get().n,0)
  assert.equal(count(),5)
  await b('tester/login',{...pilot,key})
  assert.equal((await b('me')).profile,profile.profile)
  await b('/full/')
})

test('Яндекс ID не даёт прав тестера. Привязанная почта открывает тот же обычный профиль',async t=>{
  const {student,pilot,browser,messages,mail,count,tick,regular}=await school(t)
  const b=browser()
  await b('login',new URLSearchParams(pilot),403)
  await b('login',new URLSearchParams({...student,consent:'student-1'}),403)
  const auth=await b('login?next=/lesson/3',new URLSearchParams(student),303)
  assert.equal(auth.origin,'https://oauth.yandex.ru')
  assert.deepEqual(auth.searchParams.getAll('scope'),['login:info'])
  assert.equal(auth.searchParams.has('optional_scope'),false)
  assert.equal(auth.searchParams.get('redirect_uri'),site+'/api/login/done')
  assert.equal(auth.searchParams.get('code_challenge_method'),'S256')
  const callback='login/done?code=ok&state='+auth.searchParams.get('state')
  const confirm=await b(callback,undefined,303)
  assert.equal(confirm.pathname,'/api/login/confirm')
  assert.equal((await b(confirm.pathname+confirm.search,undefined,303)).hash,'#/lesson/3?account=in')
  const me=await b('me')
  const {profile,tester,emailLinked}=me
  assert.ok(profile&&!tester&&!emailLinked)
  const kept=[me,...['users','consents','sessions','logins','progress','email_links'].map(
    name=>regular.prepare('SELECT * FROM '+name).all())]
  for(const field of Object.values(yandexProfile))assert.ok(!JSON.stringify(kept).includes(field))
  await b('/full/',undefined,401)
  const headers={'X-Profile':profile}
  await b('email/start',{...student,link:true,email:'a@example.test'},200,headers)
  await b('email/verify',{code:messages[0].code},200,headers)
  assert.equal((await b('me')).emailLinked,true)
  await b('logout',{})
  tick(61000)
  assert.equal((await mail(browser())).profile,profile)
  assert.equal(count(),0)
})

test('Провайдеры подключаются по отдельности. Ошибка отправки не регистрирует ученика',async t=>{
  const onlyMail=await school(t,{client:undefined,secret:undefined,sendCode:async()=>{throw Error('unavailable')}})
  const a=onlyMail.browser()
  assert.deepEqual((await a('me')).registration,{email:true,yandex:false})
  await a('login',new URLSearchParams(onlyMail.student),404)
  await a('email/start',{email:'a@example.test',...onlyMail.student},503)
  assert.equal(onlyMail.regular.prepare('SELECT count(*) AS n FROM users').get().n,0)
  await onlyMail.enroll(a)
  assert.equal((await a('me')).tester,true)
  const onlyYandex=await school(t,{sendCode:undefined})
  const b=onlyYandex.browser()
  assert.deepEqual((await b('me')).registration,{email:false,yandex:true})
  await b('email/start',{email:'a@example.test',...onlyYandex.student},404)
  await b('login',new URLSearchParams(onlyYandex.student),303)
})

test('Запоздалый ответ Яндекса из второй вкладки не меняет уже открытый профиль',async t=>{
  for(const kind of ['tester','email']){
    let resume,started
    const waiting=new Promise(resolve=>started=resolve)
    const {student,mail,regular,browser,enroll,count}=await school(t,{fetch:async url=>{
      if(url.pathname==='/token'){
        started()
        await new Promise(resolve=>resume=resolve)
        return Response.json({access_token:'local'})
      }
      return Response.json({client_id:'school',psuid:'late-account'})
    }})
    const b=browser()
    const auth=await b('login',new URLSearchParams(student),303)
    const pending=b('login/done?code=ok&state='+auth.searchParams.get('state'),undefined,303)
    await waiting
    if(kind==='tester')await enroll(b)
    else await mail(b)
    const me=await b('me')
    resume()
    const confirm=await pending
    if(confirm.pathname==='/api/login/confirm'){
      const to=await b(confirm.pathname+confirm.search,undefined,303)
      assert.equal(to.hash,'#/profile?account=changed')
    }
    const after=await b('me')
    assert.equal(after.profile,me.profile)
    assert.equal(after.tester,kind==='tester')
    assert.equal(count(),kind==='tester'?1:0)
    await b('/full/',undefined,kind==='tester'?200:401)
    assert.equal(regular.prepare('SELECT count(*) n FROM users').get().n,kind==='tester'?0:1)
  }
})
