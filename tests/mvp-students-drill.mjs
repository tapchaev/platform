// Offline dual-store drill. All keys, databases and CMS archives are disposable.
// Run with Node 24, OpenSSL and bash. Neither Docker nor a network is needed.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,statSync,utimesSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {openBase} from '../server/accounts.mjs'
import {restoreStudents} from '../server/restore-accounts.mjs'
import {openStudentStore} from '../server/student-store.mjs'
import {openTesterStore} from '../server/tester-store.mjs'
import {createTesters,inviteDigest,requireTesterStorage} from '../server/testers.mjs'

// Keep the shipped script intact apart from rendering its sole Ansible variable.
// The Docker adapter maps container paths independently of the script's $home.
// A second file description must contend on the pilot lock in BOTH snapshots.
const adapters=`if ! command -v flock >/dev/null; then
  flock(){
    python3 - "$@" <<'LOCK'
import fcntl, signal, sys
args=sys.argv[1:]
if args==['-n','8']:
    try: fcntl.flock(8,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError: sys.exit(1)
elif args==['-w','120','9']:
    signal.alarm(120)
    fcntl.flock(9,fcntl.LOCK_EX)
else: sys.exit(2)
LOCK
  }
fi
docker(){
  local rc=0 dir
  (exec 8>"$DRILL_ROOT/pilot/backup.lock"; flock -n 8) || rc=$?
  test "$rc" = 1 || return 91
  test "$1 $2 $3" = "exec daymayr-accounts node" || return 92
  if [ "$4" = -p ]; then
    test "$#" = 5 || return 93
    case "$5" in
      "process.env.REGISTRATION || 'off'"|"process.env.REGISTRATION ?? 'off'") ;;
      *) return 93 ;;
    esac
    "$DRILL_NODE" -p "$5"
    return
  fi
  test "$#" = 6 && test "$4" = server/copy.mjs || return 94
  case "$5 $6" in
    "/data/accounts.db /data/copy.db") dir="$DRILL_ROOT/pilot/data" ;;
    "/students/accounts.db /students/copy.db") dir="$DRILL_ROOT/students/data" ;;
    *) return 95 ;;
  esac
  echo "$5" >> "$DRILL_ROOT/calls"
  "$DRILL_NODE" "$DRILL_COPY" "$dir/accounts.db" "$dir/copy.db"
}
`
const template=readFileSync(new URL('../deploy/accounts/backup.sh.j2',import.meta.url),'utf8')
const script=adapters+template.replace('{{ home }}','"$DRILL_ROOT/pilot"')
assert.ok(template.includes('home={{ home }}')&&!/\{\{|\{%/.test(script))
const config={pepper:randomBytes(32).toString('hex'),client:'drill-yandex'}
const count=(db,name)=>db.prepare('SELECT count(*) n FROM '+name).get().n
const archives=store=>readdirSync(store.backups).filter(name=>name.endsWith('.cms')).sort()
const contents=(store,name)=>readFileSync(join(store.backups,name))
const inputs=['/data/accounts.db','/students/accounts.db']

test('Один запуск сохраняет пилот и учеников отдельно, отказ второго снимка виден оператору',t=>{
  const tmp=mkdtempSync(join(tmpdir(),'students-drill-')),handles=[]
  t.after(()=>{
    try{for(const db of handles.reverse())if(db.isOpen)db.close()}
    finally{rmSync(tmp,{recursive:true,force:true})}
  })
  const track=db=>{handles.push(db);return db}
  const run=(command,args,{input,registration,fail=false}={})=>{
    const child=spawnSync(command,args,{cwd:tmp,encoding:'utf8',timeout:45000,input,
      stdio:[input?'pipe':'ignore','pipe','pipe'],env:{PATH:process.env.PATH,HOME:tmp,TMPDIR:tmp,
        DRILL_ROOT:tmp,DRILL_NODE:process.execPath,REGISTRATION:registration,
        DRILL_COPY:fileURLToPath(new URL('../server/copy.mjs',import.meta.url))}})
    assert.ok(!child.error&&child.signal===null&&child.status!==null,'Failed to run '+command)
    assert.equal(child.status===0,!fail,command+' '+args[0]+' exited '+child.status)
  }
  function store(name){
    const root=join(tmp,name),data=join(root,'data'),backups=join(root,'backups'),keys=join(root,'keys')
    for(const dir of [root,data,backups,keys])mkdirSync(dir,{mode:0o700})
    const key=join(tmp,name+'.key'),cert=join(keys,'backup.crt')
    run('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+name+'.invalid',
      '-keyout',key,'-out',cert])
    writeFileSync(join(data,'.first-run'),name+'-2027\n')
    const old=join(backups,'accounts-expired.cms'),time=Date.now()/1000-15*86400
    writeFileSync(old,'expired')
    utimesSync(old,time,time)
    return {name,data,backups,file:join(data,'accounts.db'),key,cert}
  }
  const pilot=store('pilot'),students=store('students')
  function backup(registration,expected,fail=false){
    const calls=join(tmp,'calls')
    writeFileSync(calls,'')
    run('/bin/bash',['-s'],{input:script,registration,fail})
    assert.deepEqual(readFileSync(calls,'utf8').trim().split('\n'),expected)
    for(const {data} of [pilot,students])assert.deepEqual(readdirSync(data).filter(n=>n.startsWith('copy.db')),[])
  }
  function decrypt(store,name,destination,{owner=store,fail=false}={}){
    mkdirSync(destination,{mode:0o700})
    const out=join(destination,'accounts.db')
    writeFileSync(out,'',{flag:'wx',mode:0o600})
    run('openssl',['cms','-decrypt','-binary','-inform','DER','-recip',owner.cert,'-inkey',owner.key,
      '-in',join(store.backups,name),'-out',out],{fail})
    return out
  }
  const cohort=track(openTesterStore(pilot.data,'pilot-2027',5))
  const regular=track(openStudentStore(students.data,config))
  const pepper=randomBytes(32).toString('hex'),promo=randomBytes(16).toString('hex')
  const testers=createTesters({db:cohort,pepper,settings:{campaign:'pilot-2027',limit:5,invite:inviteDigest(pepper,promo)}})
  for(const db of [cohort,regular])db.exec('PRAGMA wal_autocheckpoint=0; PRAGMA wal_checkpoint(TRUNCATE)')
  cohort.exec('BEGIN IMMEDIATE')
  testers.claim('create',testers.prepare(promo).key)
  cohort.exec('COMMIT')
  const mail='mail.'+randomBytes(32).toString('base64url')
  regular.prepare('INSERT INTO users VALUES(1,?,1,2),(2,?,3,4)').run(mail,randomBytes(32).toString('base64url'))
  regular.prepare('INSERT INTO email_links VALUES(?,1)').run(mail)
  for(const [db,store] of [[cohort,pilot],[regular,students]]){
    db.prepare('INSERT INTO consents VALUES(1,?,?,1)').run(store.name,'terms')
    db.prepare('INSERT INTO progress VALUES(1,1,1,?)').run(store.name)
    db.exec("INSERT INTO sessions VALUES('v2.live',1,5); INSERT INTO logins VALUES('v2.pending','b','v','/',5)")
    assert.ok(statSync(store.file+'-wal').size>0)
  }
  // Distinct recipients expose a swapped certificate path in either direction.
  backup('students-2027',inputs)
  for(const [db,store] of [[cohort,pilot],[regular,students]]){
    assert.equal(count(db,'sessions'),1)
    assert.equal(count(db,'logins'),1)
    const names=archives(store)
    assert.equal(names.length,1)
    const [name]=names
    assert.match(name,/^accounts-\d{8}T\d{6}Z-[a-f0-9]{12}\.cms$/)
    assert.equal(statSync(join(store.backups,name)).mode&0o777,0o600)
    assert.ok(!contents(store,name).includes('SQLite format 3'))
    const path=decrypt(store,name,join(tmp,store.name+'-first'))
    const raw=track(new DatabaseSync(path,{readOnly:true}))
    assert.equal(raw.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(raw.prepare('PRAGMA foreign_key_check').get(),undefined)
    for(const table of ['sessions','logins'])assert.equal(count(raw,table),0)
    assert.equal(count(raw,'recovery_lock'),1)
    for(const table of ['users','email_links','progress','consents'])
      assert.deepEqual(raw.prepare('SELECT * FROM '+table).all(),db.prepare('SELECT * FROM '+table).all())
    if(store===pilot)requireTesterStorage(raw)
    else assert.equal(count(raw,'student_store'),1)
    raw.close()
  }
  const [first]=archives(students)
  decrypt(students,first,join(tmp,'wrong-owner'),{owner:pilot,fail:true})
  // Repeat with the shared public certificate installed by registration.yml.
  copyFileSync(pilot.cert,students.cert)
  regular.exec('DELETE FROM users WHERE id=2')
  backup('students-2027',inputs)
  cohort.close()
  regular.close()
  const latest=track(new DatabaseSync(students.file,{readOnly:true}))
  const stale=track(openBase(join(tmp,'students-first','accounts.db')))
  assert.throws(()=>restoreStudents({db:stale,latest,...config}),/users differ/)
  assert.equal(count(stale,'recovery_lock'),1)
  stale.close()
  assert.throws(()=>openStudentStore(join(tmp,'students-first'),config))
  const fresh=join(tmp,'recovered'),saved=archives(students)
  assert.equal(saved.length,2)
  const db=track(openBase(decrypt(students,saved.find(name=>name!==first),fresh,{owner:pilot})))
  restoreStudents({db,latest,...config})
  db.close()
  const reopened=track(openStudentStore(fresh,config))
  for(const table of ['sessions','logins','recovery_lock'])assert.equal(count(reopened,table),0)
  for(const table of ['users','email_links','progress','consents','student_store'])
    assert.deepEqual(reopened.prepare('SELECT * FROM '+table).all(),latest.prepare('SELECT * FROM '+table).all())
  assert.equal(count(reopened,'users'),1)
  reopened.close()
  latest.close()

  // Neither a missing recipient nor a missing database may be reported as
  // a successful dual backup. Already published archives stay untouched.
  const keep=saved.map(name=>contents(students,name))
  renameSync(students.cert,join(tmp,'missing.crt'))
  backup('students-2027',inputs,true)
  renameSync(join(tmp,'missing.crt'),students.cert)
  renameSync(students.file,join(tmp,'missing.db'))
  backup('students-2027',inputs,true)
  backup(undefined,[inputs[0]])
  backup('off',[inputs[0]])
  backup('unknown',[inputs[0]],true)
  assert.deepEqual(archives(students),saved)
  assert.ok(saved.every((name,i)=>contents(students,name).equals(keep[i])))
  assert.equal(archives(pilot).length,7)
})
