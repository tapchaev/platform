import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createAccounts,openBase} from '../server/accounts.mjs'
import {startPreview} from '../server/account-preview.mjs'
import {owner,checkOwner} from '../school/owner.mjs'

test('Запуск для гостей сохраняется отдельно от учебных и внешних поставщиков',async()=>{
  assert.equal(owner.accounts,false)
  assert.throws(()=>checkOwner({accounts:true,name:'',email:'',since:''}))
  for(const config of [{yandex:{}},{shop:{}}]){
    await assert.rejects(startPreview({port:0,course:{},config}),/simulated accounts and orders only/)
  }
})

test('Письмо получает адрес и код, экран и журнал их не повторяют. Удаление профиля очищает его записи',async t=>{
  const origin='https://course.example.test',email='learner@example.test',db=openBase(':memory:')
  const logs=[],calls=[]
  let code,fail=false
  const server=createAccounts({db,site:origin,client:'fixture',secret:'fixture',pepper:'x'.repeat(32),
    sessionChoice:true,consent:{version:'local',text:'Только локальный тест'},
    log:(...args)=>logs.push(args),
    sendCode:async(to,value)=>{
      calls.push(to)
      if(fail)throw Error('delivery '+to)
      code=value
    }})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));db.close()})
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  const jar=new Map()
  // The fake origin selects the HTTPS cookie settings. All requests stay on loopback.
  async function send(path,body,status=200,extra={}){
    const res=await fetch(base+path,{method:body?'POST':'GET',redirect:'error',
      headers:{Origin:origin,'Content-Type':'application/json',Cookie:[...jar.values()].join('; '),...extra},
      body:JSON.stringify(body)})
    assert.equal(res.status,status,path)
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.equal(res.headers.get('Referrer-Policy'),'no-referrer')
    assert.equal(res.headers.get('X-Content-Type-Options'),'nosniff')
    for(const entry of res.headers.getSetCookie()){
      const [pair,...opts]=entry.split('; ')
      for(const field of ['Path=/','HttpOnly','Secure','SameSite=Lax'])assert.ok(opts.includes(field),field)
      assert.ok(!opts.some(opt=>/^Domain=/i.test(opt)))
      const key=pair.split('=')[0]
      assert.ok(key.startsWith('__Host-'))
      if(opts.includes('Max-Age=0'))jar.delete(key)
      else jar.set(key,pair)
    }
    const result=await res.json()
    assert.ok(!JSON.stringify(result).includes(email),'личный адрес в ответе')
    return result
  }
  const {version,digest}=await send('consent')
  const ask={email,consent:version,digest}
  assert.deepEqual(await send('email/start',ask),{ok:true})
  assert.deepEqual(calls,[email])
  assert.match(code,/^\d{6}$/)
  assert.deepEqual(await send('email/verify',{code}),{ok:true,linked:false})
  assert.deepEqual([...jar.keys()],['__Host-session'])
  const me=await send('me')
  assert.deepEqual(Object.keys(me).sort(),['changed','emailLinked','in','profile','temporary','version'])
  assert.ok(me.in&&me.temporary&&me.emailLinked)
  const record=table=>db.prepare('SELECT count(*) AS n FROM '+table).get().n
  const tables=['users','consents','sessions','email_links']
  for(const table of tables)assert.equal(record(table),1,table)
  const id={'X-Profile':me.profile}
  assert.deepEqual(await send('forget',{confirm:true},200,id),{ok:true})
  assert.equal(jar.size,0)
  assert.deepEqual(await send('me'),{in:false})
  for(const table of tables)assert.equal(record(table),0,table)
  fail=true
  const failure=await send('email/start',{...ask,email:'unavailable@example.test'},503)
  assert.ok(!JSON.stringify(failure).includes('@'))
  assert.equal(jar.size,0)
  assert.ok(!JSON.stringify(logs).includes('@'))
  assert.ok(!JSON.stringify(logs).includes(code))
  for(const table of tables)assert.equal(record(table),0,table)
})
