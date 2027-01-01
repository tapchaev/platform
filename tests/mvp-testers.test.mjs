import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {openBase,createAccounts} from '../server/accounts.mjs'
import {createTesters,inviteDigest} from '../server/testers.mjs'
import {restoreTesters} from '../server/restore-accounts.mjs'

const pepper=randomBytes(32).toString('hex'),promo='Якорь-ХВОЯ-773'
const policy={version:'pilot-1',text:'Проверка правил использования учебного профиля.'}
const config={campaign:'pilot-2027',invite:inviteDigest(pepper,promo),limit:2}
function lab(t,changes={}){
  const db=openBase(':memory:')
  t.after(()=>db.close())
  let clock=1800000000000
  const now=()=>clock,settings={...config,...changes}
  const tester=createTesters({db,pepper,settings,now})
  return {db,now,tester,move:ms=>clock+=ms}
}

test('Пропуск тестера · отдельный выпуск, обязательные параметры и защищённая база',t=>{
  for(const other of ["INSERT INTO users VALUES(1,'mail.synthetic',1,1)",'CREATE TABLE refunds(id INTEGER)']){
    const base=openBase(':memory:')
    try{
      base.exec(other)
      assert.throws(()=>createTesters({db:base,pepper,settings:config}),/tester database required/)
      assert.equal(base.prepare("SELECT 1 FROM sqlite_schema WHERE name='tester_counts'").get(),undefined)
    }finally{base.close()}
  }
  for(const settings of [{limit:0},{limit:1.5},{invite:promo},{campaign:''}]){
    const db=openBase(':memory:')
    try{assert.throws(()=>createTesters({db,pepper,settings:{...config,...settings}}))}finally{db.close()}
  }
  const {db,tester}=lab(t)
  assert.equal(tester.active(1),false)
  const setup={db,tester,pepper,consent:policy,site:'https://course.example.test',serveCourse(){},sessionChoice:true}
  for(const change of [{demoMail:true},{orders:{}},{consent:null},{sendCode(){}},{client:'fake'},{sessionChoice:false},{serveCourse:null}])
    assert.throws(()=>createAccounts({...setup,...change}),/isolated profiles/)
  db.exec('CREATE TABLE orders(id INTEGER)')
  assert.throws(()=>createTesters({db,pepper,settings:config}))
})

test('Один общий код не открывает чужую запись. Новая регистрация требует сохранённый ключ',async t=>{
  const {db,now,move,tester}=lab(t)
  const site='https://course.example.test'
  const server=createAccounts({db,tester,pepper,consent:policy,now,site,sessionChoice:true,
    serveCourse(req,res,url,access){res.writeHead(access('course')==='open'?200:403);res.end()}})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const endpoint='http://127.0.0.1:'+server.address().port
  async function send(path,status,data,cookie='',headers={}){
    const res=await fetch(endpoint+path,{method:data?'POST':'GET',redirect:'error',
      headers:{'content-type':'application/json',origin:site,cookie,...headers},body:JSON.stringify(data)})
    assert.equal(res.status,status,path)
    if(path.startsWith('/api/'))assert.match(res.headers.get('cache-control'),/no-store/)
    const body=await res.text()
    return {value:body?JSON.parse(body):{},cookie:res.headers.get('set-cookie')||''}
  }
  const {value:{version:consent,digest}}=await send('/api/consent',200)
  const proof={consent,digest,remember:false}
  const prepare='/api/tester/prepare',create='/api/tester/create',login='/api/tester/login'
  const enroll=async()=> (await send(prepare,200,{...proof,promo:'  '+promo.toLowerCase()+' '})).value.key
  const count=()=>db.prepare('SELECT count(*) n FROM users').get().n
  await send('/api/login',404)
  await send('/api/email/start',404,{})
  await send('/api/order/buy',404,{})
  await send('/full/',403)
  await send(prepare,403,{...proof,promo},'',{origin:'https://other.invalid'})
  await send(prepare,403,{...proof,promo,digest:'stale'})
  await send(prepare,403,{...proof,promo:'другой'})
  await send(prepare+'?promo=1',400,{...proof,promo})
  await send(login,403,{...proof,key:promo})
  const stale=await enroll()
  move(600001)
  await send(create,403,{...proof,key:stale})
  const key=await enroll()
  assert.match(key,/^CO-(?:[A-F0-9]{5}-){7}[A-F0-9]{5}$/)
  assert.equal(count(),0)
  await send(login,403,{...proof,key})
  const {cookie:set,value}=await send(create,200,{...proof,key})
  assert.deepEqual(value,{ok:true})
  assert.match(set,/^__Host-session=short\..*HttpOnly.*SameSite=Lax.*Secure/)
  assert.doesNotMatch(set,/Max-Age=/i)
  const one=set.split(';')[0]
  assert.equal(count(),1)
  await send(create,403,{...proof,key})
  await send(prepare,409,{...proof,promo},one)
  const {value:first}=await send('/api/me',200,undefined,one)
  assert.ok(first.in&&first.profile)
  await send('/full/',200,undefined,one)
  assert.equal(tester.active(1),true)
  const [two,three]=await Promise.all([enroll(),enroll()])
  assert.notEqual(two,key)
  assert.notEqual(two,three)
  const {cookie:second}=await send(create,200,{...proof,key:two})
  assert.notEqual((await send('/api/me',200,undefined,second.split(';')[0])).value.profile,first.profile)
  await send(create,409,{...proof,key:three})
  await send(prepare,409,{...proof,promo})
  assert.equal(count(),2)
  await send('/api/logout',200,{},one)
  await send('/full/',403,undefined,one)
  const {cookie:renew}=await send(login,200,{...proof,key,remember:true})
  assert.match(renew,/Max-Age=7776000/)
  const again=renew.split(';')[0]
  assert.equal((await send('/api/me',200,undefined,again)).value.profile,first.profile)
  for(const table of ['users','tester_grants','consents','sessions']){
    const rows=JSON.stringify(db.prepare('SELECT * FROM '+table).all())
    for(const text of [key,promo,two,three,one.split('=')[1]])assert.equal(rows.includes(text),false)
  }
  await send('/api/forget',200,{confirm:true},again,{'x-profile':first.profile})
  await send(login,403,{...proof,key})
  assert.equal(count(),1)
  await send(prepare,409,{...proof,promo})
  assert.equal(tester.active(1),false)
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY);INSERT INTO recovery_lock VALUES(1)')
  createTesters({db,pepper,settings:{...config,campaign:'next'}})
  assert.equal(db.prepare('SELECT count(*) n FROM tester_counts').get().n,1)
  await send('/api/readyz',503)
  await send('/full/',403,undefined,second.split(';')[0])
  await send(login,503,{...proof,key:two})
  assert.equal(tester.active(2),false)
})

test('Пять мест · заранее полученный шестой ключ не даёт места. Удаление и новый вход их не возвращают',t=>{
  const {db,tester}=lab(t,{limit:5})
  const keys=Array.from({length:6},()=>tester.prepare(promo).key)
  function claim(action,key){
    db.exec('BEGIN IMMEDIATE')
    try{
      const id=tester.claim(action,key)
      db.exec('COMMIT')
      return id
    }finally{if(db.isTransaction)db.exec('ROLLBACK')}
  }
  const ids=keys.slice(0,5).map(key=>claim('create',key))
  assert.equal(new Set(ids).size,5)
  assert.ok(ids.every(id=>tester.active(id)))
  assert.throws(()=>claim('create',keys[5]),{status:409})
  db.prepare('DELETE FROM users WHERE id=?').run(ids[2])
  assert.throws(()=>claim('login',keys[2]),{status:403})
  assert.equal(claim('login',keys[0]),ids[0])
  assert.throws(()=>tester.prepare(promo),{status:409})
  assert.equal(db.prepare('SELECT issued FROM tester_counts').get().issued,5)
})

test('Копия тестирования · сверка выдач, отзывов и квоты без банка, отзыв старых сеансов',t=>{
  const {db,tester}=lab(t),latest=lab(t).db
  for(const base of [db,latest]){
    base.exec(`INSERT INTO users VALUES(1,'tester.id',1,2);
      INSERT INTO tester_grants VALUES(1,'pilot-2027',3,NULL);
      UPDATE tester_counts SET issued=1;
      INSERT INTO sessions VALUES('v2.fixture',1,2000000000000)`)
  }
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY);INSERT INTO recovery_lock VALUES(1)')
  for(const [damage,repair,error] of [
    ['UPDATE tester_counts SET issued=2','UPDATE tester_counts SET issued=1',/counts differ/],
    ['UPDATE tester_grants SET revoked=4','UPDATE tester_grants SET revoked=NULL',/grants differ/],
    ['CREATE TABLE orders(id INTEGER)','DROP TABLE orders',/tester database/]
  ]){
    latest.exec(damage)
    assert.throws(()=>restoreTesters({db,latest}),error)
    assert.equal(tester.active(1),false)
    latest.exec(repair)
  }
  restoreTesters({db,latest})
  assert.equal(tester.active(1),true)
  assert.equal(db.prepare('SELECT * FROM sessions').get(),undefined)
  assert.ok(latest.prepare('SELECT * FROM sessions').get())
})
