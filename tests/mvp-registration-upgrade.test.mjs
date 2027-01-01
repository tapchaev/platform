// A tester should be able to return with either a saved session or the
// original key when ordinary registration is enabled, disabled and restored.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openTesterStore} from '../server/tester-store.mjs'
import {openStudentStore} from '../server/student-store.mjs'
import {createTesterSite} from '../server/tester-site.mjs'
import {inviteDigest} from '../server/testers.mjs'

const random=()=>randomBytes(32).toString('hex')
function device(site){
  const cookies=new Map()
  return async(path,data,status=200,profile)=>{
    const method=!data?'GET':path==='progress'?'PUT':'POST'
    const response=await fetch(site+(path==='/full/'?path:'/api/'+path),{
      method,redirect:'error',body:JSON.stringify(data),headers:{
        origin:site,'content-type':'application/json',cookie:[...cookies.values()].join('; '),
        ...(profile?{'X-Profile':profile}:{})}})
    assert.equal(response.status,status,method+' '+path)
    for(const field of response.headers.getSetCookie()){
      const pair=field.split(';')[0]
      cookies.set(pair.split('=')[0],pair)
    }
    const body=await response.text()
    return path==='/full/'||!body?body:JSON.parse(body)
  }
}

test('Включение и откат регистрации сохраняют ключ, сеанс, место и прогресс тестера',async t=>{
  const root=mkdtempSync(join(tmpdir(),'pilot-upgrade-'))
  let api,db,regular,code
  const http=createServer((req,res)=>api.emit('request',req,res))
  function stop(){
    api?.close()
    if(regular?.isOpen)regular.close()
    if(db?.isOpen)db.close()
  }
  t.after(()=>{
    http.close()
    http.closeAllConnections()
    stop()
    rmSync(root,{recursive:true,force:true})
  })
  http.listen(0,'127.0.0.1')
  await once(http,'listening')
  const site='http://127.0.0.1:'+http.address().port
  const pepper=random(),promo=random(),studentKey=random()
  const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,promo),limit:5}
  function folder(name){
    const path=join(root,name)
    mkdirSync(path)
    if(name==='free'||name==='full'){
      writeFileSync(join(path,'index.html'),'<meta name="course-pilot" content="invite"><meta name="course-access" content="'+name+'">')
      writeFileSync(join(path,'.generated.json'),'[]')
    }else writeFileSync(join(path,'.first-run'),name+'\n')
    return path
  }
  const free=folder('free'),full=folder('full'),pilot=folder(settings.campaign),other=folder('students-2027')
  function restart(enabled){
    stop()
    db=openTesterStore(pilot,settings.campaign,settings.limit)
    const students=enabled?{pepper:studentKey,sendCode:async(_,value)=>{code=value}}:undefined
    if(students){
      regular=openStudentStore(other,students)
      students.db=regular
    }
    api=createTesterSite({site,free,full,db,pepper,settings,students})
  }

  const path='cyborg.linux.path.v1',saved=Date.now()-100
  const first=[{id:3,time:saved-1}],next=[...first,{id:47,time:saved}],independent=[{id:1,time:saved}]
  async function save(user,profile,history,baseVersion=0){
    const data={[path]:{history}}
    const progress=JSON.stringify({app:'cyborg-obarg-progress',version:1,saved,data})
    await user('progress',{progress,baseVersion},200,profile)
  }

  const existing=device(site),student=device(site)
  restart(false)
  const {version,digest}=await existing('consent')
  const pilotConsent={consent:version,digest,remember:true}
  const {key}=await existing('tester/prepare',{...pilotConsent,promo})
  await existing('tester/create',{...pilotConsent,key})
  const {profile}=await existing('me')
  assert.ok(profile)
  await save(existing,profile,first)

  async function check(enabled,version,history){
    const returning=device(site)
    await returning('tester/login',{...pilotConsent,key})
    for(const client of [existing,returning]){
      const me=await client('me')
      assert.ok(me.in)
      assert.equal(me.profile,profile)
      assert.equal(me.tester,enabled?true:undefined)
      const row=await client('progress')
      assert.equal(row.version,version)
      assert.deepEqual(JSON.parse(row.progress).data[path].history,history)
      assert.match(await client('/full/'),/content="full"/)
    }
    assert.equal(db.prepare('SELECT issued FROM tester_counts').get().issued,1)
  }
  async function byEmail(client){
    const policy=await client('consent?student=1')
    code=undefined
    await client('email/start',{email:'student@example.test',consent:policy.version,digest:policy.digest,remember:true})
    await client('email/verify',{code})
    return (await client('me')).profile
  }

  await check(false,1,first)
  restart(true)
  await check(true,1,first)
  const member=await byEmail(student)
  assert.ok(member&&member!==profile)
  await save(student,member,independent)
  await student('/full/',undefined,401)
  await save(existing,profile,next,1)
  await check(true,2,next)

  restart(false)
  assert.deepEqual(await student('me'),{in:false})
  await student('progress',undefined,401)
  await student('email/start',{},404)
  await student('/full/',undefined,401)
  await check(false,2,next)

  restart(true)
  const returning=device(site)
  assert.equal(await byEmail(returning),member)
  assert.deepEqual(JSON.parse((await returning('progress')).progress).data[path].history,independent)
  await check(true,2,next)
})
