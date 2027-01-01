// Synthetic accounts in a fresh temporary directory. Never use the default
// path, a real profile, the network, VM commands or an external key file.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {lstatSync,mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openBase,profileKey} from '../server/accounts.mjs'
import {createTesters,inviteDigest} from '../server/testers.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {runTesterAdmin} from '../server/tester-admin.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

const cli=fileURLToPath(new URL('../server/tester-admin.mjs',import.meta.url))
const run=(file,...args)=>runTesterAdmin([...args,'--db',file])
function temp(t){
  const root=mkdtempSync(join(tmpdir(),'tester-admin-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}
function processRun(root,file,args){
  return spawnSync(process.execPath,['--no-warnings',cli,...args,'--db',file],
    {cwd:root,env:{PATH:process.env.PATH},encoding:'utf8',timeout:5000})
}
function approval({attempt,profile,work},reference='VM-record-012'){
  return ['confirm','--attempt',attempt,'--profile',profile,'--work',String(work),'--reference',reference,'--vm-checked']
}
function fixture(t,now){
  const root=temp(t),file=join(root,'artificial accounts #1.db')
  let db=openBase(file)
  const close=()=>{db?.close();db=null}
  t.after(close)
  const pepper=randomBytes(32).toString('hex'),promo='inert test invitation'
  const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,promo),limit:5}
  const tester=createTesters({db,pepper,settings})
  const lab=createLabAccount({db,access:tester.active,now})
  const privateValues=[pepper,settings.invite,promo]
  function enroll(){
    const {key}=tester.prepare(promo)
    privateValues.push(key)
    db.exec('BEGIN IMMEDIATE')
    const user=tester.claim('create',key)
    db.exec('COMMIT')
    const row=db.prepare('SELECT who,created FROM users WHERE id=?').get(user)
    const full=profileKey(row)
    const device=randomBytes(32).toString('base64url')
    const {code}=lab.device('start',{key:device})
    lab.student(user,'pair',{code})
    const {pair}=lab.device('refresh',{key:device})
    const {profile}=lab.device('confirm',{key:device,pair})
    assert.equal(profile,full.slice(0,5))
    privateValues.push(row.who,full,device,code,pair)
    function submit(work=21,partial=false){
      const task=tasks.find(t=>t.no===work)
      const action=task.restartCheck?(task.n===49?'verify-shop':'verify-restart'):'check'
      const {ticket}=lab.device('begin',{key:device,action,id:task.id,n:task.n})
      privateValues.push(ticket)
      const passed=Object.keys(task.checks)
      if(partial)passed.pop()
      const result=lab.device('result',{key:device,ticket,passed})
      assert.equal(result.status,partial?'partial':'review')
      const row=lab.student(user,'read').works.find(w=>w.no===work)
      return {attempt:row.attempt,work,profile,submitted:new Date(row.submitted).toISOString()}
    }
    return {user,submit,profile}
  }
  return {file,root,db,lab,tester,promo,close,enroll,privateValues,call:(...args)=>run(file,...args)}
}

test('pause is durable and blocks new keys and existing offers, while enrolled students keep access',t=>{
  const {db,tester,promo,enroll,call,close}=fixture(t)
  const {user,submit}=enroll(),job=submit()
  const {key}=tester.prepare(promo),stale=tester.prepare(promo).key
  const claim=token=>{
    db.exec('BEGIN IMMEDIATE')
    try{return tester.claim('create',token)}finally{db.exec('ROLLBACK')}
  }
  assert.deepEqual(call('pause'),{paused:true})
  assert.deepEqual(call('pause'),{paused:true})
  assert.equal(call('status').paused,true)
  assert.throws(()=>tester.prepare(promo),{status:409})
  assert.throws(()=>claim(key),{status:409})
  assert.equal(tester.active(user),true)
  assert.deepEqual(call('review'),[job])
  assert.deepEqual(call('resume'),{paused:false})
  assert.throws(()=>claim(stale),{status:409})
  assert.equal(call('status').issued,1)
  const another=tester.prepare(promo).key
  call('resume')
  assert.ok(claim(another)>user)
  call('pause')
  close()
  assert.equal(call('status').paused,true)
  assert.equal(call('status').issued,1)
})

test('the operator cannot change enrollment on a damaged or recovery-locked pilot',t=>{
  const {db,call}=fixture(t)
  assert.throws(()=>call('pause','--vm-checked'))
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  for(const name of ['pause','resume'])assert.throws(()=>call(name))
  assert.equal(call('status').paused,false)
  db.exec('DROP TABLE recovery_lock; DROP INDEX lab_pending')
  for(const name of ['pause','resume'])assert.throws(()=>call(name))
})

test('status and review never create a database, initialize a non-pilot schema or expose path details',t=>{
  const root=temp(t),file=join(root,'not-created.db')
  for(const action of ['status','review']){
    const child=processRun(root,file,[action])
    assert.equal(child.status,1)
    assert.equal(child.stdout,'')
    assert.ok(!child.stderr.includes(root))
    assert.deepEqual(readdirSync(root),[])
  }
  writeFileSync(file,'')
  assert.throws(()=>run(file,'status'))
  assert.equal(lstatSync(file).size,0)
  const db=openBase(file)
  db.close()
  const original=readFileSync(file)
  for(const action of ['status','review'])assert.throws(()=>run(file,action))
  assert.deepEqual(readFileSync(file),original)
  const link=join(root,'alias')
  symlinkSync(file,link)
  assert.throws(()=>run(link,'review'))
  assert.throws(()=>run('not-an-absolute-path','status'))
})

test('occupancy counts issued places even after deletion or revocation and reports the restore lock',t=>{
  const {db,enroll,call}=fixture(t)
  assert.deepEqual(call('status'),{limit:5,issued:0,active:0,remaining:5,pending:0,full:false,locked:false,paused:false})
  const cohort=Array.from({length:5},enroll)
  cohort[0].submit()
  cohort[1].submit()
  db.prepare('DELETE FROM users WHERE id=?').run(cohort[1].user)
  db.prepare('UPDATE tester_grants SET revoked=? WHERE user=?').run(Date.now(),cohort[2].user)
  assert.deepEqual(call('status'),{limit:5,issued:5,active:3,remaining:0,pending:1,full:true,locked:false,paused:false})
  call('pause')
  call('resume')
  assert.equal(call('status').remaining,0)
  assert.throws(()=>enroll(),{status:409})
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  assert.equal(call('status').locked,true)
  const [job]=call('review')
  assert.throws(()=>call(...approval(job)))
  assert.deepEqual(call('review'),[job])
})

test('the live WAL is visible and a closed database is unchanged, including sidecars and login rows',t=>{
  const {file,root,db,enroll,call,close}=fixture(t)
  const pupil=enroll(),job=pupil.submit()
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('legacy-fixture',pupil.user,Date.now()+10000)
  const total=()=>db.prepare('SELECT total_changes() n').get().n
  const n=total()
  assert.deepEqual(call('review'),[job])
  assert.equal(call('status').pending,1)
  assert.equal(total(),n)
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,1)
  close()
  const files=readdirSync(root),contents=readFileSync(file),stat=lstatSync(file,{bigint:true})
  const result=processRun(root,file,['review'])
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(JSON.parse(result.stdout),[job])
  assert.equal(call('status').pending,1)
  assert.deepEqual(readdirSync(root),files)
  assert.deepEqual(readFileSync(file),contents)
  assert.equal(lstatSync(file,{bigint:true}).mtimeNs,stat.mtimeNs)
})

test('review exposes just the work, five-character mark, attempt ID and UTC submission time for each pending result',t=>{
  let time=Date.parse('2024-12-31T23:59:59.900Z')
  const {call,db,enroll,privateValues}=fixture(t,()=>time++)
  const pupil=enroll(),other=enroll()
  const first=pupil.submit(21)
  time=Date.parse('2025-01-01T00:00:00.010Z')
  const second=pupil.submit(21)
  const partial=pupil.submit(22,true),old=pupil.submit(23),revoked=other.submit(24)
  db.prepare('UPDATE lab_attempts SET passed=? WHERE attempt=?').run('[]',old.attempt)
  db.prepare('UPDATE tester_grants SET revoked=? WHERE user=?').run(Date.now(),other.user)
  assert.equal(call('status').pending,2)
  const queue=call('review')
  assert.notEqual(first.submitted,second.submitted)
  assert.deepEqual(queue,[first,second])
  for(const secret of privateValues)assert.ok(!JSON.stringify(queue).includes(secret))
  for(const job of [partial,old,revoked])assert.throws(()=>call(...approval(job)))
  assert.equal(db.prepare("SELECT count(*) n FROM lab_attempts WHERE status='confirmed'").get().n,0)
  assert.equal(call(...approval(queue[1])).confirmed,true)
  assert.deepEqual(call('review'),[first])
})

test('confirm needs a precise, manual, independent decision and refuses bulk or mismatched input',t=>{
  const {call,db,enroll,file}=fixture(t)
  const pupil=enroll(),other=enroll()
  const job=pupil.submit(21),otherJob=other.submit(22)
  const task=tasks.find(t=>t.no===job.work)
  assert.notEqual(task.n,job.work)
  const args=approval(job)
  const invalid=[
    args.slice(0,-1),args.slice(0,-3),[...args,'--all'],[...args,'--vm-checked'],
    [...args,'--attempt',otherJob.attempt],[...args,'--db',file],
    approval({...job,work:task.n}),approval({...job,work:task.id}),
    approval({...job,profile:other.profile}),approval({...job,attempt:'*'}),
    approval({...job,attempt:otherJob.attempt}),approval(job,job.attempt),approval(job,job.profile),
    approval(job,otherJob.attempt),approval(job,'/tmp/unsafe'),approval(job,'A'.repeat(43)),
    ['review','--vm-checked'],['status','--attempt',job.attempt],['confirm-all']
  ]
  for(const request of invalid)assert.throws(()=>call(...request))
  assert.equal(db.prepare("SELECT count(*) n FROM lab_attempts WHERE status='confirmed'").get().n,0)
  assert.equal(call('review').length,2)
})

test('CLI confirms exactly one real review through the operator API and never repeats a reference',t=>{
  const {call,file,root,enroll,db,lab,privateValues}=fixture(t)
  const pupil=enroll(),other=enroll(),first=pupil.submit(),second=other.submit()
  const reference='independent-VM-report-402'
  const result=processRun(root,file,approval(first,reference))
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(JSON.parse(result.stdout),{confirmed:true,attempt:first.attempt,work:first.work})
  for(const secret of [...privateValues,reference])assert.ok(!(result.stdout+result.stderr).includes(secret))
  assert.deepEqual(call('review'),[second])
  assert.equal(call('status').pending,1)
  assert.equal(lab.student(pupil.user,'read').works[0].credited,true)
  assert.equal(lab.student(other.user,'read').works[0].credited,false)
  assert.throws(()=>call(...approval(first,'another-record')))
  assert.throws(()=>call(...approval(second,reference)))
  assert.throws(()=>call(...approval(second,reference.toUpperCase())))
  assert.equal(db.prepare("SELECT count(*) n FROM lab_attempts WHERE status='confirmed'").get().n,1)
  assert.deepEqual(call(...approval(second,'another-record')),{confirmed:true,attempt:second.attempt,work:second.work})
  assert.deepEqual(call('review'),[])
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='pilot_verify_work'").get().n,0)
})

test('all 47 student-visible task numbers line up with the current rubric, including restart checks',t=>{
  const {call,enroll,db}=fixture(t)
  const {submit}=enroll()
  const expected=tasks.map(task=>submit(task.no))
  assert.deepEqual(call('review').sort((a,b)=>a.work-b.work),expected)
  const restart=expected.find(row=>tasks.find(task=>task.no===row.work).restartCheck)
  db.prepare("UPDATE lab_attempts SET action='check' WHERE attempt=?").run(restart.attempt)
  assert.throws(()=>call(...approval(restart)))
  assert.equal(call('status').pending,46)
})

test('a failed check inside the existing operator transaction rolls back every related change',t=>{
  const {db,enroll,call}=fixture(t)
  const pupil=enroll(),job=pupil.submit()
  db.exec(`CREATE TRIGGER operator_write_failure AFTER UPDATE OF confirmed ON lab_attempts
    BEGIN SELECT RAISE(ABORT,'synthetic failure'); END`)
  assert.throws(()=>call(...approval(job)))
  assert.deepEqual(call('review'),[job])
  const row=()=>db.prepare('SELECT confirmed,reference,status FROM lab_attempts WHERE attempt=?').get(job.attempt)
  assert.deepEqual({...row()},{confirmed:null,reference:null,status:'review'})
  db.exec('DROP TRIGGER operator_write_failure')
  assert.equal(call(...approval(job)).confirmed,true)
})

test('the in-transaction guard notices a grant withdrawn after the initial read',t=>{
  const {db,enroll,call}=fixture(t)
  const pupil=enroll(),job=pupil.submit()
  // The account API removes expired station records inside BEGIN IMMEDIATE,
  // before confirming a job. Model a concurrent grant change at that point.
  db.prepare('UPDATE lab_stations SET expires=1 WHERE user=?').run(pupil.user)
  db.exec(`CREATE TRIGGER withdraw_during_review AFTER DELETE ON lab_stations
    BEGIN UPDATE tester_grants SET revoked=1 WHERE user=OLD.user; END`)
  assert.throws(()=>call(...approval(job)))
  assert.deepEqual(call('review'),[job])
  assert.equal(db.prepare('SELECT count(*) n FROM lab_attempts WHERE confirmed IS NOT NULL').get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM lab_stations').get().n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM tester_grants WHERE revoked IS NOT NULL').get().n,0)
})

test('an unrelated campaign, incomplete schema or inconsistent count cannot be repaired by an approval',t=>{
  const {db,enroll,call}=fixture(t)
  const pupil=enroll(),job=pupil.submit()
  db.exec("INSERT INTO tester_counts(campaign,issued) VALUES('other-campaign',0)")
  assert.throws(()=>call('status'))
  assert.throws(()=>call(...approval(job)))
  db.exec("DELETE FROM tester_counts WHERE campaign='other-campaign'; UPDATE tester_counts SET issued=0")
  assert.throws(()=>call('review'))
  db.exec('UPDATE tester_counts SET issued=1; DROP INDEX lab_pending')
  assert.throws(()=>call(...approval(job)))
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='lab_pending'").get().n,0)
  assert.equal(db.prepare("SELECT count(*) n FROM lab_attempts WHERE status='review'").get().n,1)
})
