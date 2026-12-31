import test from 'node:test'
import assert from 'node:assert/strict'
import {createAccounts,openBase} from '../server/accounts.mjs'

const consent={version:'test-1',text:'Только тестовая версия'}
async function stand(t){
  const db=openBase(':memory:'),site='https://school.example',clock={time:Date.now()}
  const server=createAccounts({db,site,consent,client:'app',secret:'test',pepper:'x'.repeat(32),
    now:()=>clock.time,log:()=>{},fetch:async url=>Response.json(url.pathname==='/token'?{access_token:'test'}:{client_id:'app',psuid:'user'})})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close();db.close()})
  const request=(path,options={})=>fetch('http://127.0.0.1:'+server.address().port+path,{redirect:'manual',...options})
  const start=(version=consent.version,origin=site)=>request('/api/login?next=/lesson/3',{
    method:'POST',headers:{origin},body:new URLSearchParams({consent:version})})
  async function begin(){
    const res=await start()
    assert.equal(res.status,303)
    const cookie=res.headers.get('set-cookie').split(';')[0]
    const state=new URL(res.headers.get('location')).searchParams.get('state')
    return (args='code=test',browser=cookie)=>request('/api/login/done?state='+state+'&'+args,{headers:{cookie:browser}})
  }
  return {db,request,clock,start,begin}
}

test('регистрация только с актуальным согласием, повторный вход с двух устройств',async t=>{
  const {request,db,start,begin}=await stand(t)
  assert.deepEqual(await (await request('/api/consent')).json(),consent)
  assert.equal((await request('/api/login')).status,403)
  assert.equal((await start('old')).status,403)
  assert.equal((await start(consent.version,'https://other.example')).status,403)
  assert.equal(db.prepare('SELECT count(*) n FROM logins').get().n,0)
  for(let i=0;i<2;i++){
    const finish=await begin()
    assert.match((await finish(undefined,'')).headers.get('location'),/account=expired$/)
    assert.match((await finish()).headers.get('location'),/#\/lesson\/3\?account=in$/)
    assert.match((await finish()).headers.get('location'),/account=expired$/)
  }
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,2)
  assert.deepEqual(db.prepare('SELECT * FROM consents').all().map(row=>row.version),[consent.version])
})

test('отмена, неверный state и истечение не создают профиль или согласие',async t=>{
  const {db,begin,clock}=await stand(t)
  const cancel=await begin()
  assert.match((await cancel('error=access_denied')).headers.get('location'),/lesson\/3\?account=cancelled$/)
  assert.match((await cancel()).headers.get('location'),/account=expired$/)
  const finish=await begin()
  assert.match((await finish('state=extra&code=test')).headers.get('location'),/account=expired$/)
  clock.time+=600000
  assert.match((await finish()).headers.get('location'),/lesson\/3\?account=expired$/)
  for(const name of ['users','sessions','consents'])assert.equal(db.prepare('SELECT count(*) n FROM '+name).get().n,0)
})

test('ошибка создания сессии откатывает и регистрацию, и запись согласия',async t=>{
  const {db,begin}=await stand(t)
  db.exec("CREATE TRIGGER broken BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT,'offline'); END")
  const finish=await begin()
  assert.match((await finish()).headers.get('location'),/lesson\/3\?account=failed$/)
  for(const name of ['users','sessions','consents'])assert.equal(db.prepare('SELECT count(*) n FROM '+name).get().n,0)
})
