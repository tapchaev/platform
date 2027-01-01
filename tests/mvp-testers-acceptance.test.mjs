import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {openBase,createAccounts} from '../server/accounts.mjs'
import {restoreTesters} from '../server/restore-accounts.mjs'
import {createTesters,inviteDigest} from '../server/testers.mjs'

// Everything is synthetic. Dispatch directly to the real request handler.
// No network listener, user data, real invitation, external mail or bank.
const site='https://cohort.example.invalid'
const policy={version:'local-1',text:'Согласие для проверки на синтетических данных'}
const start=Date.parse('2027-01-03T00:00:00+03:00'),hour=3600000
const path='cyborg.linux.path.v1'
const packet=id=>JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:start,
  data:{[path]:{history:[{id,time:start}]}}})
const ids=value=>JSON.parse(value.progress).data[path].history.map(e=>e.id)

function setup(t,pepper=randomBytes(32).toString('hex')){
  const db=openBase(':memory:')
  t.after(()=>db.close())
  let clock=start
  const now=()=>clock,at=ms=>clock=start+ms
  const promo='synthetic-'+randomBytes(12).toString('hex')
  const settings={campaign:'offline-a',invite:inviteDigest(pepper,promo),limit:3}
  const issued=()=>db.prepare('SELECT issued FROM tester_counts WHERE campaign=?').get(settings.campaign).issued
  const revoke=user=>db.prepare('UPDATE tester_grants SET revoked=? WHERE user=?').run(now(),user)
  const rows=name=>db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all().map(row=>({...row}))
  const snapshot=()=>Object.fromEntries(['users','consents','sessions','progress','tester_grants','tester_counts']
    .map(name=>[name,rows(name)]))
  async function instance(changes={},consent=policy){
    const tester=createTesters({db,pepper,now,settings:{...settings,...changes}})
    let requests=0
    const options={db,tester,site,pepper,now,consent,sessionChoice:true,log(){},
      fetch(){requests++;throw Error('Network disabled')},
      serveCourse(req,res,url,access){
        const state=access('linux')
        res.writeHead(state==='open'?200:403,{'Cache-Control':'private, no-store'})
        res.end(JSON.stringify({state}))
      }}
    const server=createAccounts(options)
    t.after(()=>{
      assert.equal(server.listening,false)
      server.close()
      assert.equal(requests,0)
    })
    async function call(url,status,{data,method=data?'POST':'GET',session={},onBody}={}){
      const req={url,method,socket:{remoteAddress:'127.0.0.1'},
        headers:{origin:site,'content-type':'application/json',cookie:session.cookie||'',
          ...(session.profile?{'x-profile':session.profile}:{})},
        async *[Symbol.asyncIterator](){
          if(onBody)onBody()
          if(data)yield Buffer.from(JSON.stringify(data))
        }}
      const result=await new Promise((resolve,reject)=>{
        const res={
          writeHead(status,headers){this.status=status;this.headers=headers;this.headersSent=true},
          end(body){resolve({status:this.status,headers:this.headers,body})},
          destroy(){reject(Error('Response interrupted'))}
        }
        server.emit('request',req,res)
      })
      if(Array.isArray(status))assert.ok(status.includes(result.status),method+' '+url+' '+result.status)
      else assert.equal(result.status,status,method+' '+url)
      assert.match(result.headers['Cache-Control'],/no-store/)
      const set=result.headers['Set-Cookie'],header=Array.isArray(set)?set[0]:set
      return {status:result.status,data:result.body?JSON.parse(result.body):null,cookie:header?.split(';')[0]}
    }
    const {data:rules}=await call('/api/consent',200)
    const proof={consent:rules.version,digest:rules.digest,remember:false}
    const enroll=(action,fields,status=200,session)=>call('/api/tester/'+action,status,{session,data:{...proof,...fields}})
    async function prepare(invite=promo){return (await enroll('prepare',{promo:invite})).data.key}
    async function session(key,action='create',remember=false){
      const {cookie}=await enroll(action,{key,remember})
      const {data:me}=await call('/api/me',200,{session:{cookie}})
      assert.equal(me.in,true)
      assert.equal(me.temporary,!remember)
      assert.ok(me.profile)
      return {key,cookie,profile:me.profile}
    }
    const register=async()=>session(await prepare())
    const full=(session,status=200)=>call('/full/',status,{session})
    const write=(session,id,status=200,onBody)=>call('/api/progress',status,
      {session,data:{progress:packet(id)},method:'PUT',onBody})
    const read=async session=>(await call('/api/progress',200,{session})).data
    return {options,call,proof,enroll,prepare,register,session,full,write,read}
  }
  return {db,pepper,promo,at,instance,issued,revoke,rows,snapshot}
}

test('Два профиля открываются до начала продаж. Прогресс и отзыв одной записи изолированы',async t=>{
  const {instance,issued,rows,revoke}=setup(t)
  const api=await instance()
  const a=await api.register(),b=await api.register()
  assert.notEqual(a.profile,b.profile)
  assert.equal(issued(),2)
  await Promise.all([api.full(a),api.full(b),api.write(a,49),api.write(b,11)])
  assert.deepEqual(ids(await api.read(a)),[49])
  assert.deepEqual(ids(await api.read(b)),[11])
  await api.write({...b,profile:a.profile},4,409)
  const a2=await api.session(a.key,'login')
  assert.equal(a2.profile,a.profile)
  assert.deepEqual(ids(await api.read(a2)),[49])
  const id=rows('tester_grants')[0].user
  // An operator revokes this profile after the handler reads its session
  // but before the progress transaction acquires the database.
  await api.write(a,3,401,()=>revoke(id))
  for(const session of [a,a2]){
    await api.full(session,403)
    await api.call('/api/progress',401,{session})
    await api.write(session,4,401)
  }
  await api.enroll('login',{key:a.key},403)
  await api.full(b)
  assert.deepEqual(ids(await api.read(b)),[11])
  assert.deepEqual(ids({progress:rows('progress').find(row=>row.user===id).data}),[49])
  assert.equal(issued(),2)
})

test('Остановка приёма, смена приглашения и другая группа не переписывают права записавшихся',async t=>{
  const {instance,issued,promo,pepper}=setup(t)
  const first=await instance()
  const a=await first.register(),unfinished=await first.prepare()
  const paused=await instance({registration:false})
  await paused.enroll('prepare',{promo},409)
  await paused.enroll('create',{key:unfinished},403)
  await paused.full(a)
  assert.equal((await paused.session(a.key,'login')).profile,a.profile)
  const next=promo+'-new'
  const rotated=await instance({invite:inviteDigest(pepper,next)})
  await rotated.enroll('prepare',{promo},403)
  const b=await rotated.session(await rotated.prepare(next))
  await rotated.full(a)
  await rotated.full(b)
  const other=await instance({campaign:'offline-b'})
  await other.full(a,403)
  await other.enroll('login',{key:b.key},403)
  const c=await other.register()
  await rotated.full(c,403)
  assert.equal(issued(),2)
})

test('За последнюю запись конкурируют две уже подготовленные заявки. Удаление не возвращает место',async t=>{
  const {instance,issued,rows,promo}=setup(t)
  const api=await instance({limit:1})
  const keys=await Promise.all([api.prepare(),api.prepare()])
  assert.equal(issued(),0)
  assert.equal(rows('users').length,0)
  const replies=await Promise.all(keys.map(key=>api.enroll('create',{key},[200,409])))
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409])
  assert.equal(issued(),1)
  for(const name of ['users','tester_grants','sessions','consents'])assert.equal(rows(name).length,1)
  const winner=await api.session(keys[replies.findIndex(r=>r.status===200)],'login')
  await api.call('/api/forget',200,{session:winner,data:{confirm:true}})
  for(const name of ['users','tester_grants','sessions','consents'])assert.equal(rows(name).length,0)
  const restarted=await instance({limit:1})
  await restarted.enroll('prepare',{promo},409)
  assert.equal(issued(),1)
})

test('Переход между версиями согласия не подменяет ранее принятое решение',async t=>{
  const {instance,rows,at}=setup(t)
  const first=await instance(),key=await first.prepare()
  assert.equal(rows('consents').length,0)
  await first.enroll('create',{key,digest:'устарело'},403)
  assert.equal(rows('consents').length,0)
  const original=await first.session(key)
  const expected={user:rows('users')[0].id,version:policy.version,digest:first.proof.digest,accepted:start}
  assert.deepEqual(rows('consents'),[expected])
  at(hour)
  await first.session(key,'login')
  assert.deepEqual(rows('consents'),[expected])
  const revised=await instance({},{...policy,version:'local-2',text:'Обновлённое согласие'})
  await revised.enroll('login',{key,...first.proof},403)
  assert.deepEqual(rows('consents'),[expected])
  assert.equal((await revised.session(key,'login')).profile,original.profile)
  assert.deepEqual(rows('consents'),[expected,
    {user:expected.user,version:'local-2',digest:revised.proof.digest,accepted:start+hour}])
})

test('Незавершённая регистрация живёт 10 минут, временный вход 12 часов, постоянный 90 дней',async t=>{
  const {instance,at,issued}=setup(t)
  const api=await instance(),a=await api.prepare(),b=await api.prepare()
  const ten=10*60000
  at(ten-1)
  const short=await api.session(a)
  at(ten)
  await api.enroll('create',{key:b},403)
  const long=await api.session(a,'login',true)
  assert.equal(issued(),1)
  at(ten-1+12*hour-1)
  await api.full(short)
  at(ten-1+12*hour)
  await api.full(short,403)
  await api.full(long)
  at(ten+90*24*hour-1)
  await api.full(long)
  at(ten+90*24*hour)
  await api.full(long,403)
  assert.equal((await api.session(a,'login')).profile,short.profile)
})

test('При блокировке восстановления нет записи, регистрации, удаления и доступа к полному курсу',async t=>{
  const {instance,db,promo,snapshot}=setup(t)
  const api=await instance(),a=await api.register(),next=await api.prepare()
  await api.write(a,3)
  const before=snapshot()
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  await api.call('/api/healthz',200)
  await api.call('/api/readyz',503)
  await api.full(a,403)
  await api.enroll('prepare',{promo},503)
  await api.enroll('create',{key:next},503)
  await api.enroll('login',{key:a.key},503)
  await api.write(a,4,401)
  await api.call('/api/forget',401,{session:a,data:{confirm:true}})
  assert.deepEqual(snapshot(),before)
  // Model the recovery tool clearing live sessions before unlocking.
  db.exec('DELETE FROM sessions; DELETE FROM recovery_lock')
  await api.call('/api/readyz',200)
  await api.full(a,403)
  const restored=await api.session(a.key,'login')
  assert.deepEqual(ids(await api.read(restored)),[3])
})

for(const target of ['consents','sessions'])test('Откат всей регистрации при отказе записи в '+target,async t=>{
  const {instance,db,snapshot}=setup(t)
  const api=await instance(),key=await api.prepare(),before=snapshot()
  db.exec('CREATE TEMP TRIGGER fail BEFORE INSERT ON '+target+" BEGIN SELECT RAISE(ABORT,'offline-fault'); END")
  await api.enroll('create',{key},500)
  assert.equal(db.isTransaction,false)
  assert.deepEqual(snapshot(),before)
  db.exec('DROP TRIGGER fail')
  await api.enroll('login',{key},403)
  assert.deepEqual(snapshot(),before)
  const valid=await api.register()
  await api.full(valid)
})

test('Регистрация работает без внешних служб. Параметры провайдеров по отдельности несовместимы с группой',async t=>{
  const {instance,db}=setup(t)
  const api=await instance(),a=await api.register()
  for(const extra of [{client:'synthetic'},{secret:'synthetic'},{sendCode(){}},{orders:{}},
    {demoMail:true},{sessionChoice:false},{consent:null},{serveCourse:null}]){
    assert.throws(()=>createAccounts({...api.options,...extra}),/tester cohort/)
  }
  for(const route of ['/api/login','/api/login/done','/api/order','/api/order/access']){
    await api.call(route,404,{session:a})
  }
  for(const route of ['/api/login','/api/email/start','/api/email/verify','/api/order/buy',
    '/api/order/simulate','/api/order/check','/api/order/event']){
    await api.call(route,404,{session:a,data:{}})
  }
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='orders'").get().n,0)
})

test('Офлайн-сверка базы тестеров сравнивает согласия, квоту и отзыв. Старые сеансы не возвращаются',async t=>{
  const original=setup(t),source=await original.instance()
  const a=await source.register(),b=await source.register()
  await source.write(a,45)
  await source.write(b,6)
  original.revoke(2)
  const copy=setup(t,original.pepper),target=await copy.instance()
  const {db}=copy
  db.exec('DELETE FROM tester_counts')
  for(const name of ['users','tester_counts','tester_grants','progress','sessions','consents']){
    for(const entry of original.rows(name)){
      const values=Object.values(entry)
      db.prepare('INSERT INTO '+name+' VALUES('+values.map(()=>'?').join(',')+')').run(...values)
    }
  }
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  const restore=()=>restoreTesters({db,latest:original.db})
  const variant=(query,error)=>{
    db.exec(query)
    assert.throws(restore,error)
    assert.equal(db.isTransaction,false)
    assert.equal(copy.rows('recovery_lock').length,1)
  }
  variant('UPDATE tester_counts SET issued=1',/tester counts differ/)
  db.exec('UPDATE tester_counts SET issued=2')
  variant('UPDATE tester_counts SET paused=1',/tester counts differ/)
  db.exec('UPDATE tester_counts SET paused=0')
  variant('UPDATE tester_counts SET generation=1',/tester counts differ/)
  db.exec('UPDATE tester_counts SET generation=0')
  variant('UPDATE tester_grants SET revoked=NULL WHERE user=2',/tester grants differ/)
  copy.revoke(2)
  variant('UPDATE consents SET accepted=accepted-1 WHERE user=1',/consents differ/)
  db.exec('UPDATE consents SET accepted=accepted+1 WHERE user=1')
  variant('CREATE TABLE orders(id INTEGER PRIMARY KEY)',/tester database required/)
  db.exec('DROP TABLE orders')
  assert.deepEqual(copy.snapshot(),original.snapshot())
  restore()
  assert.equal(copy.rows('recovery_lock').length,0)
  assert.equal(copy.rows('sessions').length,0)
  await target.full(a,403)
  await target.enroll('login',{key:b.key},403)
  const resumed=await target.session(a.key,'login')
  assert.equal(resumed.profile,a.profile)
  assert.deepEqual(ids(await target.read(resumed)),[45])
  assert.equal(copy.issued(),2)
  assert.deepEqual(copy.rows('consents'),original.rows('consents'))
  await source.full(a)
})

test('Выход на всех устройствах затрагивает только выбранный профиль и сохраняет право повторного входа',async t=>{
  const {instance,issued}=setup(t)
  const api=await instance(),a=await api.register(),b=await api.register()
  const second=await api.session(a.key,'login',true)
  await api.write(a,28)
  await api.call('/api/logout-everywhere',200,{session:second,data:{}})
  await api.full(a,403)
  await api.full(second,403)
  await api.full(b)
  const resumed=await api.session(a.key,'login')
  assert.deepEqual(ids(await api.read(resumed)),[28])
  assert.equal((await api.read(b)).progress,null)
  assert.equal(issued(),2)
})

test('До подтверждения личного ключа профиль не создаётся. Перезапуск сохраняет завершённые регистрации',async t=>{
  const {instance,issued,rows}=setup(t)
  const before=await instance(),known=await before.register(),pending=await before.prepare()
  await before.write(known,25)
  const after=await instance()
  await after.enroll('create',{key:pending},403)
  await after.enroll('login',{key:pending},403)
  assert.equal(issued(),1)
  assert.equal(rows('consents').length,1)
  const resumed=await after.session(known.key,'login')
  assert.equal(known.profile,resumed.profile)
  assert.deepEqual(ids(await after.read(resumed)),[25])
  assert.equal(issued(),1)
})

test('Потерянный ответ после успешного подтверждения не требует второй регистрации',async t=>{
  const {instance,issued,rows}=setup(t)
  const api=await instance({limit:1}),key=await api.prepare()
  // The client has the personal key but lost the session cookie.
  await api.enroll('create',{key})
  await api.enroll('create',{key},403)
  const recovered=await api.session(key,'login')
  await api.full(recovered)
  assert.equal(issued(),1)
  assert.equal(rows('users').length,1)
  assert.equal(rows('consents').length,1)
  assert.equal(rows('tester_grants').length,1)
})

test('Одинаковые требования к базе при запуске и восстановлении. Прежняя почтовая учётка остаётся нетронутой',async t=>{
  const previous=setup(t)
  previous.db.exec("INSERT INTO users VALUES(1,'mail.synthetic',1,1)")
  const original=previous.rows('users')
  await assert.rejects(previous.instance(),/tester database required/)
  assert.deepEqual(previous.rows('users'),original)
  assert.equal(previous.db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name IN ('tester_counts','tester_grants')").get().n,0)
  const source=setup(t),copy=setup(t)
  for(const entry of [source,copy]){
    await entry.instance()
    entry.db.exec("INSERT INTO users VALUES(1,'mail.synthetic',1,1)")
    await assert.rejects(entry.instance(),/tester database required/)
    assert.deepEqual(entry.rows('users'),original)
  }
  copy.db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  assert.throws(()=>restoreTesters({db:copy.db,latest:source.db}),/tester database required/)
  assert.equal(copy.rows('recovery_lock').length,1)
  assert.deepEqual(copy.rows('users'),original)
})

test('При запуске с новой кампанией во время сверки база остаётся неизменной',async t=>{
  const {db,instance,promo,snapshot}=setup(t)
  const source=await instance()
  await source.register()
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  const before=snapshot()
  const locked=await instance({campaign:'offline-b'})
  await locked.call('/api/readyz',503)
  await locked.enroll('prepare',{promo},503)
  assert.deepEqual(snapshot(),before)
})
