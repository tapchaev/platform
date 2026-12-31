import test from 'node:test'
import assert from 'node:assert/strict'
import {createAccounts,openBase} from '../server/accounts.mjs'
import {once} from 'node:events'

async function fixture(t,config={}){
  const db=openBase(':memory:'),site='http://127.0.0.1:8081',mail=[]
  let time=Date.now()
  const server=createAccounts({db,site,client:'test',secret:'test',pepper:'x'.repeat(32),
    sessionChoice:true,consent:{version:'1',text:'demo'},now:()=>time,
    fetch:async url=>Response.json(url.pathname==='/token'?{access_token:'opaque'}:{client_id:'test',psuid:'user-1'}),
    sendCode:async(to,code)=>mail.push({to,code}),...config})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();db.close()})
  const url='http://127.0.0.1:'+server.address().port
  const policy=await (await fetch(url+'/api/consent')).json()
  const start={email:'test@example.test',consent:'1',digest:policy.digest}
  function browser(){
    const jar=new Map()
    async function request(path,data,expected=200,headers={}){
      const r=await fetch(url+'/api/'+path,{method:data?'POST':'GET',body:data instanceof URLSearchParams?data:data?JSON.stringify(data):undefined,
        redirect:'manual',
        headers:{origin:site,'content-type':'application/json',cookie:[...jar.values()].join('; '),...headers}})
      for(const row of r.headers.getSetCookie())jar.set(row.split('=')[0],row.split(';')[0])
      assert.equal(r.status,expected,path)
      return r.status===303?r:r.json()
    }
    request.login=async()=>{
      const init=await request('login',new URLSearchParams({consent:'1',digest:policy.digest}),303,{'content-type':'application/x-www-form-urlencoded'})
      const state=new URL(init.headers.get('location')).searchParams.get('state')
      await request('login/done?code=fixture&state='+state,null,303)
      return request('me')
    }
    return request
  }
  return {browser,db,start,mail,tick:ms=>time+=ms}
}
test('Почта: согласие, привязка к браузеру, однократность, повторный вход',async t=>{
  const {browser,mail,start,db,tick}=await fixture(t),a=browser(),b=browser()
  await a('email/start',{...start,digest:'stale'},403)
  await a('email/start',start,403,{origin:'https://example.test'})
  await a('email/start',{...start,email:'invalid'},400)
  assert.equal(mail.length,0)
  assert.deepEqual(await a('email/start',start),{ok:true})
  const {code}=mail[0]
  assert.match(code,/^\d{6}$/)
  await b('email/verify',{code},400)
  await a('email/verify',{code})
  await a('email/verify',{code},400)
  const me=await a('me')
  assert.ok(me.in&&me.temporary&&me.emailLinked)
  tick(61000)
  await b('email/start',{...start,remember:true})
  await b('email/verify',mail[1])
  assert.equal((await b('me')).profile,me.profile)
  assert.equal((await b('me')).temporary,false)
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
  await a('logout-everywhere',{})
  assert.equal((await b('me')).in,false)
})
test('Почта: лимит отправок, старый код, срок и число попыток',async t=>{
  const {browser,mail,start,tick}=await fixture(t),a=browser()
  await a('email/start',start)
  await a('email/start',start,429)
  tick(300001)
  await a('email/verify',mail[0],400)
  await a('email/start',start)
  const bad={code:mail[1].code==='000000'?'111111':'000000'}
  for(let i=0;i<5;i++)await a('email/verify',bad,400)
  await a('email/verify',mail[1],400)
  assert.equal((await a('me')).in,false)
})
test('Привязка требует подтверждения обоих способов входа и сохраняет старый профиль',async t=>{
  const {browser,mail,start,db,tick}=await fixture(t),student=browser(),other=browser()
  const original=await student.login()
  assert.equal(original.in,true)
  assert.equal(original.emailLinked,false)
  const headers={'X-Profile':original.profile}
  await student('email/start',{...start,link:true},403)
  await student('email/start',{...start,link:true},409,{'X-Profile':'old'})
  await student('email/start',{...start,link:true},200,headers)
  await student('email/verify',{code:mail[0].code},403)
  assert.equal((await student('me')).emailLinked,false)
  assert.deepEqual(await student('email/verify',{code:mail[0].code},200,headers),{ok:true,linked:true})
  const linked=await student('me')
  assert.equal(linked.emailLinked,true)
  assert.equal(linked.profile,original.profile)
  tick(61000)
  await other('email/start',start)
  await other('email/verify',{code:mail[1].code})
  assert.equal((await other('me')).profile,original.profile)
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
  await student('forget',{confirm:true},200,headers)
  assert.equal((await other('me')).in,false)
  assert.equal(db.prepare('SELECT count(*) n FROM email_links').get().n,0)
})
test('Отказ в автоматическом объединении двух разных профилей',async t=>{
  const {browser,mail,start,tick,db}=await fixture(t),a=browser(),b=browser()
  await a('email/start',start)
  await a('email/verify',mail[0])
  const email=await a('me'),yandex=await b.login()
  assert.notEqual(email.profile,yandex.profile)
  tick(61000)
  const header={'X-Profile':yandex.profile}
  await b('email/start',{...start,link:true},200,header)
  await b('email/verify',mail[1],409,header)
  assert.equal((await b('me')).emailLinked,false)
  assert.equal((await a('me')).profile,email.profile)
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,2)
  await b('email/verify',mail[1],400,header)
})
test('Привязка истекает через 15 минут от Яндекс ID и привязана к этому сеансу',async t=>{
  const {browser,mail,start,tick}=await fixture(t),a=browser(),b=browser()
  const headers={'X-Profile':(await a.login()).profile}
  const link={...start,link:true}
  await b('email/start',link,403,headers)
  tick(14*60000)
  await a('email/start',link,200,headers)
  tick(61000)
  await a('email/verify',mail[0],403,headers)
  await a('email/start',link,403,headers)
  await a.login()
  await a('email/start',link,200,headers)
  await a.login()
  await a('email/verify',mail[1],403,headers)
  assert.equal((await a('me')).emailLinked,false)
})
test('После повтора действует одно последнее письмо. На диск не записываются адрес и код',async t=>{
  const {browser,mail,start,tick,db}=await fixture(t),a=browser(),b=browser()
  await a('email/start',start)
  tick(61000)
  await b('email/start',start)
  await a('email/verify',mail[0],400)
  await b('email/verify',mail[1])
  for(const name of ['users','sessions','email_links','consents']){
    const rows=db.prepare('SELECT * FROM '+name).all()
    assert.ok(rows.length)
    assert.doesNotMatch(JSON.stringify(rows),/test@example\.test/)
    assert.ok(!rows.some(r=>Object.values(r).includes(mail[1].code)))
  }
})
test('Отказ доставки не выдаёт код или сеанс. Повтор ограничен',async t=>{
  let failed
  const {browser,start}=await fixture(t,{sendCode:async(to,code)=>{failed=code;throw Error('delivery')}})
  const a=browser()
  const r=await a('email/start',start,503)
  assert.ok(failed)
  assert.ok(!JSON.stringify(r).includes(failed))
  await a('email/verify',{code:failed},400)
  await a('email/start',start,429)
  assert.equal((await a('me')).in,false)
})
test('Показ кода только на локальном стенде и только для example.test',async t=>{
  const {browser,start}=await fixture(t,{sendCode:undefined,demoMail:true})
  const a=browser()
  await a('email/start',{...start,email:'a@not-example.test'},400)
  const r=await a('email/start',start)
  assert.match(r.demoCode,/^\d{6}$/)
  await a('email/verify',{code:r.demoCode})
  assert.equal((await a('me')).in,true)
  const db=openBase(':memory:')
  try{
    assert.throws(()=>createAccounts({db,site:'https://example.test',client:'test',secret:'test',pepper:'x'.repeat(32),demoMail:true}),/loopback/)
  }finally{db.close()}
})
