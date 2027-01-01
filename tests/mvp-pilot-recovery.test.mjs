// Node 24, OpenSSL and synthetic local files only. In-process request handlers
// exercise actual account creation and login without binding a network port.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {chmodSync,copyFileSync,existsSync,linkSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {openBase,createAccounts} from '../server/accounts.mjs'
import {createTesters,inviteDigest} from '../server/testers.mjs'
import {openTesterStore} from '../server/tester-store.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

process.umask(0o077)
const file=path=>fileURLToPath(new URL('../'+path,import.meta.url))
const tmp=mkdtempSync(join(tmpdir(),'pilot-owner-')),owner=join(tmp,'owner'),out=join(tmp,'restored')
const latest=join(tmp,'latest.db'),cms=join(tmp,'archive.cms'),plain=join(tmp,'snapshot.db')
const invitation=randomBytes(24).toString('hex'),pepper=randomBytes(48).toString('base64url')
const config={pepper,settings:{campaign:'pilot-2027',invite:inviteDigest(pepper,invitation),limit:5,registration:true}}
const site='https://pilot.example.invalid',start=Date.now(),now=()=>start
const count=(db,name)=>db.prepare('SELECT count(*) n FROM '+name).get().n
const mode=path=>statSync(path).mode&0o777
const cleanup=[]
function run(command,args,cwd=tmp){
  const child=spawnSync(command,args,{cwd,encoding:'utf8',timeout:45000,stdio:['ignore','pipe','pipe'],
    env:{PATH:process.env.PATH,TMPDIR:tmp,HOME:tmp}})
  assert.ok(!child.error&&child.signal===null&&child.status!==null,'could not run fixture')
  assert.ok(![invitation,pepper,config.settings.invite,tmp,'CO-','tester.'].some(item=>(child.stdout+child.stderr).includes(item)))
  return child
}
function openssl(args){assert.equal(run('openssl',args,owner).status,0,'synthetic CMS fixture')}
function seal(input,archive){
  openssl(['cms','-encrypt','-binary','-stream','-aes-256-cbc','-outform','DER','-in',input,'-out',archive,'backup.crt'])
}
function recovery(args,success=false){
  const child=run(process.execPath,[file('tools/pilot-recover.mjs'),...args])
  assert.equal(child.status,success?0:1,success?child.stderr:'expected refusal')
  if(success)assert.equal(child.stdout,'Готов новый приватный файл accounts.db.\n')
  else {
    assert.equal(child.stdout,'')
    assert.match(child.stderr,/^Восстановление остановлено\. [^\n]+\n$/)
  }
  assert.ok(!readdirSync(tmp).some(name=>name.startsWith('.pilot-restore-')))
}
function snapshot(path){
  const bytes=readFileSync(path)
  function info(){
    const {dev,ino,mode,mtimeNs,ctimeNs,nlink}=statSync(path,{bigint:true})
    return [dev,ino,mode,mtimeNs,ctimeNs,nlink]
  }
  const stat=info()
  return ()=>{
    assert.deepEqual(info(),stat)
    assert.ok(readFileSync(path).equals(bytes),'the original file changed')
  }
}
function base(db){
  cleanup.push(()=>{if(db.isOpen)db.close()})
  return db
}
function accounts(db,config){
  const tester=createTesters({db,now,...config}),lab=createLabAccount({db,now,access:tester.active})
  const server=createAccounts({db,now,site,lab,tester,pepper:config.pepper,sessionChoice:true,
    consent:{version:'drill',text:'Synthetic recovery test'},serveCourse(){throw Error('No files served')},
    fetch(){throw Error('Network disabled')}})
  assert.equal(server.listening,false)
  cleanup.push(()=>server.close())
  async function call(url,status=200,{data,cookie,profile,method=data?'POST':'GET'}={}){
    const req={url,method,socket:{remoteAddress:'127.0.0.1'},
      headers:{origin:site,'content-type':'application/json',...(cookie?{cookie}:{}),...(profile?{'x-profile':profile}:{})},
      async *[Symbol.asyncIterator](){if(data)yield Buffer.from(JSON.stringify(data))}}
    const result=await new Promise((resolve,reject)=>server.emit('request',req,{
      writeHead(code,headers){this.code=code;this.headers=headers;this.headersSent=true},
      end(body){resolve({code:this.code,headers:this.headers,body})},
      destroy(){reject(Error('Interrupted response'))}
    }))
    assert.equal(result.code,status,method+' '+url)
    const value=result.headers['Set-Cookie'],header=Array.isArray(value)?value[0]:value
    return {data:result.body?JSON.parse(result.body):null,cookie:header?.split(';')[0]}
  }
  async function enroll(action,fields,status=200){
    const {data:policy}=await call('/api/consent')
    return call('/api/tester/'+action,status,{data:{...fields,remember:true,consent:policy.version,digest:policy.digest}})
  }
  async function sign(action,key){
    const {cookie}=await enroll(action,{key})
    const {data:me}=await call('/api/me',200,{cookie})
    assert.ok(me.in&&me.profile&&cookie)
    return {cookie,profile:me.profile}
  }
  return {tester,lab,call,enroll,sign}
}

try{
  mkdirSync(owner,{mode:0o700})
  writeFileSync(join(owner,'accounts.json'),JSON.stringify(config))
  writeFileSync(join(owner,'recovery.pass'),randomBytes(48).toString('base64url')+'\n')
  openssl(['req','-x509','-newkey','rsa:2048','-sha256','-days','1','-subj','/CN=offline-pilot-test',
    '-passout','file:recovery.pass','-keyout','backup.key','-out','backup.crt'])
  const db=base(openBase(latest)),api=accounts(db,config)
  const profiles=[]
  for(let id=1;id<=5;id++){
    const {key}=(await api.enroll('prepare',{promo:invitation})).data
    const session=await api.sign('create',key)
    const progress=JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:start,
      data:{'cyborg.linux.path.v1':{history:[{id,time:start}]}}})
    await api.call('/api/progress',200,{...session,method:'PUT',data:{progress}})
    profiles.push({key,...session})
  }
  db.exec('UPDATE tester_grants SET revoked=1 WHERE user=4; DELETE FROM users WHERE id=5')
  db.exec('UPDATE tester_counts SET paused=1,generation=3')
  db.prepare('INSERT INTO logins VALUES(?,?,?,?,?)').run('pending.drill','drill','test','/profile',start+60000)
  const key=randomBytes(32).toString('base64url'),{code}=api.lab.device('start',{key})
  const {pair}=api.lab.student(1,'pair',{code}).station
  api.lab.device('confirm',{key,pair})
  const begin=id=>api.lab.device('begin',{key,id,n:id,action:'check'}).ticket
  api.lab.device('result',{key,ticket:begin(3),passed:Object.keys(tasks.find(t=>t.id===3).checks)})
  const ticket=begin(4)
  assert.equal(count(db,'lab_attempts'),2)
  assert.equal(count(db,'sessions'),4)
  assert.equal(run(process.execPath,[file('server/copy.mjs'),latest,plain]).status,0)
  db.close()
  seal(plain,cms)
  const original=[latest,plain,cms,...readdirSync(owner).map(name=>join(owner,name))].map(snapshot)
  function unchanged(){
    for(const check of original)check()
    for(const suffix of ['-wal','-shm','-journal'])assert.ok(!existsSync(latest+suffix))
  }
  function args({archive=cms,reference=latest,destination=out}={}){
    return ['--cms',archive,'--latest',reference,'--owner',owner,'--out',destination,'--verified-latest']
  }
  unchanged()
  recovery(args(),true)
  unchanged()
  if(process.env.PILOT_RESTORE_DRILL==='1'){
    const home=join(tmp,'fresh-stand')
    mkdirSync(home,{mode:0o700})
    const options={home,account_id:process.getuid(),restore_group:process.getgid(),private_config:owner,
      pilot_recovery:{cms,latest,verified_latest:true},project:file('')}
    const deploy=extra=>{
      const child=spawnSync('ansible-playbook',['-i','localhost,','-c','local','-e',JSON.stringify({...options,...extra}),
        file('tests/mvp-pilot-restore.yml')],{cwd:tmp,encoding:'utf8',timeout:65000,stdio:['ignore','pipe','pipe'],
        env:{PATH:process.env.PATH,TMPDIR:tmp,HOME:tmp,ANSIBLE_NOCOLOR:'1',ANSIBLE_LOCAL_TEMP:join(tmp,'local-tmp'),
          ANSIBLE_REMOTE_TEMP:join(tmp,'remote-tmp')}})
      assert.ok(!child.error&&child.signal===null&&child.status!==null)
      assert.ok(![invitation,pepper,config.settings.invite,'CO-'].some(value=>(child.stdout+child.stderr).includes(value)))
      return child.status
    }
    const dir=join(home,'data')
    assert.notEqual(deploy({pilot_recovery:{cms,latest,verified_latest:false}}),0)
    assert.notEqual(deploy({prior_service:{exists:true}}),0)
    assert.notEqual(deploy({pilot_recovery:{cms:plain,latest,verified_latest:true}}),0)
    assert.deepEqual(readdirSync(home),[])
    assert.equal(deploy({}),0)
    const target=join(dir,'accounts.db')
    assert.deepEqual(readdirSync(dir),['accounts.db'])
    assert.equal(mode(dir),0o700)
    assert.equal(mode(target),0o600)
    const preserved=snapshot(target)
    assert.notEqual(deploy({}),0)
    preserved()
    const copy=openTesterStore(dir,'pilot-2027',5)
    try{
      assert.equal(count(copy,'recovery_lock'),0)
      assert.equal(count(copy,'sessions'),0)
      assert.equal(count(copy,'lab_stations'),0)
      assert.equal(copy.prepare('SELECT issued FROM tester_counts').get().issued,5)
    }finally{copy.close()}
    assert.ok(!readdirSync(owner).some(name=>name.startsWith('.rehearsal-')))
    unchanged()
    console.log('OK localhost-only Ansible recovery, 4 refusals, ready clean copy and no first-run permission')
  }
  const restored=join(out,'accounts.db')
  assert.deepEqual(readdirSync(out),['accounts.db'])
  assert.equal(mode(out),0o700)
  assert.equal(mode(restored),0o600)
  const candidate=base(openTesterStore(out,'pilot-2027',5))
  for(const name of ['sessions','logins','recovery_lock','lab_stations'])assert.equal(count(candidate,name),0,name)
  assert.equal(count(candidate,'lab_attempts'),1)
  assert.equal(candidate.prepare('SELECT status FROM lab_attempts').get().status,'review')
  assert.equal(candidate.prepare('SELECT issued FROM tester_counts').get().issued,5)
  assert.equal(candidate.prepare('SELECT paused FROM tester_counts').get().paused,1)
  assert.equal(candidate.prepare('SELECT generation FROM tester_counts').get().generation,3)
  assert.equal(candidate.prepare('PRAGMA journal_mode').get().journal_mode,'wal')
  const after=accounts(candidate,config)
  assert.equal((await after.call('/api/readyz')).data.ok,true)
  const first=profiles[0]
  assert.equal((await after.call('/api/me',200,first)).data.in,false)
  await after.call('/api/progress',401,first)
  assert.throws(()=>after.lab.device('refresh',{key}),{status:401})
  assert.throws(()=>after.lab.device('result',{key,ticket,passed:[]}),{status:401})
  const fresh=await after.sign('login',first.key)
  assert.ok(fresh.profile===first.profile&&fresh.cookie!==first.cookie)
  const {progress}=(await after.call('/api/progress',200,fresh)).data
  assert.deepEqual(JSON.parse(progress).data['cyborg.linux.path.v1'].history.map(row=>row.id),[1])
  for(const profile of profiles.slice(3))await after.enroll('login',{key:profile.key},403)
  await after.enroll('prepare',{promo:invitation},409)
  candidate.close()
  const second=base(openTesterStore(out,'pilot-2027',5))
  const restarted=accounts(second,config)
  assert.equal((await restarted.call('/api/readyz')).data.ok,true)
  assert.ok((await restarted.sign('login',first.key)).profile===first.profile)
  second.close()
  unchanged()
  console.log('OK CMS, clean WAL restart, profile login and progress, stale credentials rejected, five seats preserved')

  // An old locked database can still contain stale sessions and station keys.
  // Recovery must scrub those even if copy.mjs did not do that in advance.
  const dirty=join(tmp,'dirty.db'),dirtyCms=join(tmp,'dirty.cms'),rescue=join(tmp,'rescue')
  copyFileSync(latest,dirty)
  const legacy=base(new DatabaseSync(dirty))
  legacy.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT; INSERT INTO recovery_lock VALUES(1)')
  assert.equal(count(legacy,'sessions'),4)
  assert.equal(count(legacy,'logins'),1)
  assert.equal(count(legacy,'lab_stations'),1)
  assert.equal(count(legacy,'lab_attempts'),2)
  legacy.close()
  seal(dirty,dirtyCms)
  recovery(args({archive:dirtyCms,destination:rescue}),true)
  const cleaned=base(openTesterStore(rescue,'pilot-2027',5))
  for(const name of ['sessions','logins','recovery_lock','lab_stations'])assert.equal(count(cleaned,name),0,name)
  assert.equal(count(cleaned,'lab_attempts'),1)
  cleaned.close()
  unchanged()
  console.log('OK recovery independently removes stale sessions, pending sign-ins, devices and unfinished checks')

  const blocked=join(tmp,'blocked'),preexisting=snapshot(restored)
  function refuse(options={},modify=values=>values){
    recovery(modify(args({destination:blocked,...options})))
    assert.ok(!existsSync(blocked))
    preexisting()
    unchanged()
  }
  refuse({destination:out})
  refuse({destination:latest})
  const link=join(tmp,'link')
  symlinkSync(out,link)
  refuse({destination:link})
  refuse({},values=>values.slice(0,-1))
  refuse({},values=>values.filter((_,index)=>index!==2&&index!==3))
  refuse({},values=>[...values,'--verified-latest'])
  refuse({reference:join(tmp,'missing.db')})
  refuse({reference:cms})
  refuse({reference:plain})
  refuse({reference:dirty})
  const cloned=join(tmp,'cloned.db')
  copyFileSync(plain,cloned)
  refuse({reference:cloned})
  const linked=join(tmp,'linked.db'),alias=join(tmp,'alias.db')
  copyFileSync(latest,linked)
  linkSync(linked,alias)
  refuse({reference:alias})
  unlinkSync(alias)
  symlinkSync(latest,alias)
  refuse({reference:alias})
  chmodSync(linked,0o644)
  refuse({reference:linked})
  chmodSync(linked,0o600)
  for(const suffix of ['-wal','-shm','-journal']){
    const sidecar=linked+suffix
    writeFileSync(sidecar,'active')
    const check=snapshot(sidecar)
    refuse({reference:linked})
    check()
    unlinkSync(sidecar)
  }
  const broken=join(tmp,'broken.cms'),unlocked=join(tmp,'unlocked.cms')
  writeFileSync(broken,'invalid CMS')
  refuse({archive:broken})
  seal(latest,unlocked)
  refuse({archive:unlocked})
  console.log('OK no overwrite or alternate unlock, missing reference, duplicates, links, sidecars and malformed CMS rejected')

  for(const [index,sql] of [
    'UPDATE users SET seen=seen+1 WHERE id=2',
    'UPDATE consents SET accepted=accepted+1 WHERE user=2',
    'DELETE FROM users WHERE id=3',
    'UPDATE tester_grants SET revoked=1 WHERE user=1',
    'UPDATE tester_counts SET issued=4',
    'UPDATE progress SET version=version+1 WHERE user=1',
    "UPDATE lab_attempts SET status='partial' WHERE status='review'",
    'CREATE TABLE unexpected(id INTEGER PRIMARY KEY)',
    "BEGIN; PRAGMA defer_foreign_keys=ON; UPDATE tester_counts SET campaign='wrong'; UPDATE tester_grants SET campaign='wrong'; COMMIT",
    'UPDATE tester_counts SET issued=6',
    'CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY, extra TEXT)'
  ].entries()){
    const altered=join(tmp,'changed-'+index+'.db')
    copyFileSync(latest,altered)
    const changed=base(new DatabaseSync(altered))
    changed.exec('PRAGMA foreign_keys=ON; '+sql)
    changed.close()
    const originalReference=snapshot(altered)
    refuse({reference:altered})
    originalReference()
  }
  console.log('OK discrepancies in identities, consents, issued seats, grants, progress, Lab or schema rejected, original files intact')
}finally{
  try{for(const close of cleanup.reverse())close()}finally{rmSync(tmp,{recursive:true,force:true})}
}
