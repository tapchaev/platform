// Offline pilot disaster-recovery drill. Run with Node 24+ and OpenSSL.
// Only a fresh temporary directory, local in-process requests and synthetic
// data. Do not pass an invitation, a key path or an existing database.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {copyFileSync,renameSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,utimesSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {openBase,createAccounts} from '../server/accounts.mjs'
import {createTesters} from '../server/testers.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {restoreTesters} from '../server/restore-accounts.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

const file=path=>fileURLToPath(new URL('../'+path,import.meta.url))
const tmp=mkdtempSync(join(tmpdir(),'pilot-drill-')),owner=join(tmp,'owner'),home=join(tmp,'stand')
const data=join(home,'data'),backups=join(home,'backups'),keys=join(home,'keys')
const live=join(data,'accounts.db'),plain=join(tmp,'decrypted.db'),target=join(tmp,'restored.db')
const invitation=randomBytes(24).toString('hex'),site='https://pilot.example.invalid'
const copy=file('server/copy.mjs'),start=Date.now(),now=()=>start
const count=(db,name)=>db.prepare('SELECT count(*) n FROM '+name).get().n
const seats=db=>db.prepare('SELECT issued FROM tester_counts').get().issued
const mode=path=>statSync(path).mode&0o777
const cleanup=[]
function run(command,args,{cwd=tmp,input,fail=false}={}){
  // macOS OpenSSL passphrase reads require a closed stdin when using -passin file:.
  const child=spawnSync(command,args,{cwd,input,encoding:'utf8',timeout:45000,
    stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],
    env:{PATH:process.env.PATH,TMPDIR:tmp,DRILL_HOME:home,DRILL_NODE:process.execPath,DRILL_COPY:copy}})
  // Never print child input, credentials or profile contents on failure.
  assert.ok(!child.error&&child.signal===null&&child.status!==null,'could not run '+command)
  assert.equal(child.status===0,!fail,'unexpected exit from '+command+' '+(command==='openssl'?args[0]:args[0].split('/').pop()))
  return child.stdout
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
  for(const path of [home,data,backups,keys])mkdirSync(path,{mode:0o700})
  const generator=file('deploy/accounts/pilot-keys.mjs')
  const output=run(process.execPath,[generator,owner],{input:invitation+'\n'})
  assert.ok(!output.includes(invitation))
  assert.equal(mode(owner),0o700)
  assert.deepEqual(readdirSync(owner).sort(),['accounts.json','backup.crt','backup.key','recovery.pass'])
  for(const name of readdirSync(owner))assert.equal(mode(join(owner,name)),0o600)
  const raw=readFileSync(join(owner,'accounts.json'),'utf8'),config=JSON.parse(raw)
  assert.ok(!raw.includes(invitation)&&config.settings.limit===5)
  assert.ok(readFileSync(join(owner,'backup.key'),'utf8').startsWith('-----BEGIN ENCRYPTED PRIVATE KEY-----'))
  run(process.execPath,[generator,owner],{input:invitation,fail:true})
  copyFileSync(join(owner,'backup.crt'),join(keys,'backup.crt'))

  const db=base(openBase(live)),api=accounts(db,config)
  db.exec('PRAGMA wal_autocheckpoint=0; PRAGMA wal_checkpoint(TRUNCATE)')
  const pending=(await api.enroll('prepare',{promo:invitation})).data.key
  const profiles=[]
  for(let id=1;id<=5;id++){
    const {key}=(await api.enroll('prepare',{promo:invitation})).data
    const session=await api.sign('create',key)
    const progress=JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:start,
      data:{'cyborg.linux.path.v1':{history:[{id,time:start}]}}})
    await api.call('/api/progress',200,{...session,method:'PUT',data:{progress}})
    profiles.push({key,...session})
  }
  await api.enroll('prepare',{promo:invitation},409)
  assert.equal(seats(db),5)
  assert.equal(count(db,'sessions'),5)
  db.prepare('INSERT INTO logins VALUES(?,?,?,?,?)').run('pending.drill','drill','test','/profile',start+60000)
  const device=()=>randomBytes(32).toString('base64url'),key=device(),other=device()
  const {code}=api.lab.device('start',{key})
  const {pair}=api.lab.student(1,'pair',{code}).station
  api.lab.device('confirm',{key,pair})
  api.lab.student(2,'pair',{code:api.lab.device('start',{key:other}).code})
  const begin=id=>api.lab.device('begin',{key,id,n:id,action:'check'}).ticket
  const task=tasks.find(t=>t.id===3)
  // Complete device reports stay in review. This drill never grants a VM credit.
  api.lab.device('result',{key,ticket:begin(3),passed:Object.keys(task.checks)})
  const ticket=begin(4)
  assert.equal(count(db,'lab_attempts'),2)
  assert.equal(count(db,'lab_stations'),2)
  assert.ok(statSync(live+'-wal').size>0)
  console.log('OK disposable owner files, 5 profiles, committed WAL data, session and Lab fixtures')

  // Keep the shipped lock, retention policy and CMS command unchanged.
  // Point the template at the private directory and the local copy process.
  const invocation='docker exec daymayr-accounts node server/copy.mjs "$volume/accounts.db" "$volume/copy.db"'
  const template=readFileSync(file('deploy/accounts/backup.sh.j2'),'utf8')
  assert.ok(template.includes('home={{ home }}')&&template.includes(invocation))
  const takeCopy='"$DRILL_NODE" "$DRILL_COPY" "$home/data/accounts.db" "$home/data/copy.db"'
  const script=template.replace('home={{ home }}','home="$DRILL_HOME"').replace(invocation,takeCopy).replace(/^mode=\$\(docker exec .*$/m,'mode=off')
  assert.ok(!/docker|\{\{|\{%/.test(script))
  for(const [name,days] of [['old.cms',16],['old.part',3],['recent.part',0]]){
    const path=join(backups,'accounts-'+name)
    writeFileSync(path,'fixture')
    utimesSync(path,start/1000-days*86400,start/1000-days*86400)
  }
  // Darwin ships no flock(1). The adapter locks the same inherited open file
  // description as the shell, so the lock must outlive the Python process.
  const compat=`if ! command -v flock >/dev/null; then
  flock(){
    python3 - "$@" <<'LOCK'
import fcntl, signal, sys
args=sys.argv[1:]
if args==['-n','9']:
    try: fcntl.flock(9,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError: sys.exit(1)
elif args==['-w','120','9']:
    signal.alarm(120)
    fcntl.flock(9,fcntl.LOCK_EX)
else: sys.exit(2)
LOCK
  }
fi
`
  // Two real shells, identical timestamps. Pause the first immediately after
  // its copy, until the second observes contention on fd 9. Bound both waits.
  const lock='flock -w 120 9'
  assert.ok(script.includes(lock))
  const race=script.replace(lock,`if [ "$job" = two ]; then
  read -r -t 10 state <&7
  test "$state" = copied
  rc=0; flock -n 9 || rc=$?
  test "$rc" = 1
  echo blocked >&8
fi
`+lock+`
if [ "$job" = two ]; then
  test -f "$home/first-complete"
  test ! -f "$home/data/copy.db"
fi`).replace(takeCopy,takeCopy+`
if [ "$job" = one ]; then
  echo copied >&7
  read -r -t 10 state <&8
  test "$state" = blocked
  test -s "$home/data/copy.db"
fi`)
  const concurrent=compat+`set -euo pipefail
mkfifo turn1 turn2
exec 7<>turn1 8<>turn2
date(){ echo 20270101T000000Z; }
backup(){
`+race+`
  if [ "$job" = one ]; then touch "$home/first-complete"; fi
}
(job=one; backup) &
first=$!
(job=two; backup) &
second=$!
rc=0
wait "$first" || rc=1
wait "$second" || rc=1
exit "$rc"
`
  run('/bin/bash',['-s'],{input:concurrent})
  assert.deepEqual(readdirSync(data).filter(f=>f.startsWith('copy.db')),[])
  assert.deepEqual(readdirSync(keys),['backup.crt'])
  const names=readdirSync(backups),archives=names.filter(n=>/^accounts-20270101T000000Z-[a-f0-9]{12}\.cms$/.test(n)).sort()
  assert.ok(archives.length===2&&names.length===3&&names.includes('accounts-recent.part'))
  const files=archives.map(n=>join(backups,n)),bytes=files.map(f=>readFileSync(f))
  assert.ok(files.every(f=>mode(f)===0o600)&&bytes.every(b=>!b.includes('SQLite format 3')))
  // Force an existing output name to verify the final hard link cannot
  // replace a previously published backup, even on a name collision.
  const collision=script.replace(/^name=accounts-.*$/m,'name='+archives[0].slice(0,-4))
  assert.ok(collision!==script)
  run('/bin/bash',['-s'],{input:compat+collision,fail:true})
  assert.ok(files.every((f,i)=>readFileSync(f).equals(bytes[i])))
  assert.deepEqual(readdirSync(data).filter(f=>f.startsWith('copy.db')),[])
  // A missing public certificate must leave both archives untouched.
  renameSync(join(keys,'backup.crt'),join(tmp,'offline.crt'))
  run('/bin/bash',['-s'],{input:compat+script,fail:true})
  assert.deepEqual(readdirSync(data).filter(f=>f.startsWith('copy.db')),[])
  assert.deepEqual(readdirSync(backups).filter(f=>f.endsWith('.cms')).sort(),archives)
  assert.ok(files.every((f,i)=>readFileSync(f).equals(bytes[i])))
  console.log('OK contention, serialized cleanup, 2 archives in one second, forced name collision rejected')
  assert.equal(count(db,'sessions'),5)
  assert.equal(count(db,'lab_stations'),2)
  db.close()
  for(const [index,sealed] of files.entries()){
    const opened=index?join(tmp,'second.db'):plain
    writeFileSync(opened,'',{mode:0o600,flag:'wx'})
    run('openssl',['cms','-decrypt','-binary','-inform','DER','-passin','file:recovery.pass',
      '-recip','backup.crt','-inkey','backup.key','-in',sealed,'-out',opened],{cwd:owner})
    const snapshot=base(new DatabaseSync(opened,{readOnly:true}))
    assert.equal(snapshot.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(snapshot.prepare('PRAGMA foreign_key_check').get(),undefined)
    for(const [name,n] of Object.entries({sessions:0,logins:0,users:5,consents:5,progress:5,tester_grants:5,
      lab_stations:0,lab_attempts:1,recovery_lock:1}))assert.equal(count(snapshot,name),n,name)
    assert.equal(seats(snapshot),5)
    assert.equal(snapshot.prepare('SELECT status FROM lab_attempts').get().status,'review')
    snapshot.close()
  }
  run(process.execPath,[copy,plain,target,'--restore'])
  run(process.execPath,[copy,plain,target,'--restore'],{fail:true})
  assert.equal(mode(target),0o600)
  console.log('OK backup script, CMS decrypt, retention, integrity, scrubbed copy and no overwrite')

  // Only a separately verified source can release the recovery lock.
  const latest=base(new DatabaseSync(live,{readOnly:true})),restored=base(openBase(target))
  const after=accounts(restored,config)
  assert.equal((await after.call('/api/healthz')).data.ok,true)
  assert.equal((await after.call('/api/readyz',503)).data.ok,false)
  await after.enroll('login',{key:profiles[0].key},503)
  assert.throws(()=>after.lab.student(1,'read'),{status:503})
  assert.throws(()=>restoreTesters({db:restored}),/account links differ/)
  assert.throws(()=>restoreTesters({db:restored,latest:restored}),/account links differ/)
  for(const [column,change,repair,message] of [
    ['users','seen=seen+1','seen=seen-1',/users differ/],
    ['consents','accepted=accepted+1','accepted=accepted-1',/consents differ/],
    ['tester_counts','issued=4','issued=5',/tester counts differ/],
    ['tester_grants','revoked=1','revoked=NULL',/tester grants differ/],
    ['progress','version=version+1','version=version-1',/progress differ/],
    ['lab_attempts',"status='partial'","status='review'",/lab attempts differ/]
  ]){
    restored.exec('UPDATE '+column+' SET '+change)
    assert.throws(()=>restoreTesters({db:restored,latest}),message)
    assert.equal(count(restored,'recovery_lock'),1)
    assert.equal(after.tester.active(1),false)
    restored.exec('UPDATE '+column+' SET '+repair)
  }
  restoreTesters({db:restored,latest})
  assert.equal(count(restored,'recovery_lock'),0)
  assert.equal(count(restored,'sessions'),0)
  assert.equal(count(restored,'logins'),0)
  await after.call('/api/readyz')
  console.log('OK health 200 while readiness 503, independent reference required, 6 kinds of drift rejected')

  for(const old of profiles){
    assert.equal((await after.call('/api/me',200,old)).data.in,false)
    await after.call('/api/progress',401,old)
  }
  await after.enroll('create',{key:pending},403)
  for(const station of [key,other])assert.throws(()=>after.lab.device('refresh',{key:station}),{status:401})
  assert.throws(()=>after.lab.device('result',{key,ticket,passed:[]}),{status:401})
  const report=after.lab.student(1,'read')
  assert.equal(report.station,null)
  assert.equal(report.works.length,1)
  assert.equal(report.works[0].status,'review')
  assert.equal(report.outcome.practice.done,0)
  for(const [i,old] of profiles.entries()){
    const fresh=await after.sign('login',old.key)
    assert.ok(old.profile===fresh.profile&&old.cookie!==fresh.cookie)
    const {progress}=(await after.call('/api/progress',200,fresh)).data
    assert.deepEqual(JSON.parse(progress).data['cyborg.linux.path.v1'].history.map(row=>row.id),[i+1])
  }
  const newStation=device(),freshCode=after.lab.device('start',{key:newStation}).code
  const freshPair=after.lab.student(1,'pair',{code:freshCode}).station.pair
  assert.equal(after.lab.device('confirm',{key:newStation,pair:freshPair}).state,'active')
  await after.enroll('prepare',{promo:invitation},409)
  assert.equal(seats(restored),5)
  assert.equal(count(restored,'users'),5)
  restored.exec('DELETE FROM users WHERE id=5')
  await after.enroll('login',{key:profiles[4].key},403)
  await after.enroll('prepare',{promo:invitation},409)
  assert.equal(seats(restored),5)
  assert.equal(count(restored,'users'),4)
  restored.close()
  const restarted=accounts(base(openBase(target)),config)
  assert.equal((await restarted.call('/api/readyz')).data.ok,true)
  assert.ok((await restarted.sign('login',profiles[0].key)).profile===profiles[0].profile)
  await restarted.enroll('prepare',{promo:invitation},409)
  console.log('OK stale sessions and Lab rejected, 5 profiles recovered, new pairing, seat limit after deletion and restart')
}finally{
  try{for(const close of cleanup.reverse())close()}finally{rmSync(tmp,{recursive:true,force:true})}
}
