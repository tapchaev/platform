import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {existsSync,linkSync,mkdtempSync,rmSync,statSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {openBase} from '../server/accounts.mjs'
import {openStudentStore,requireStudentStorage} from '../server/student-store.mjs'
import {restoreStudents} from '../server/restore-accounts.mjs'

const config={pepper:randomBytes(32).toString('hex'),client:'test-application'}
const mail={pepper:config.pepper}
const permitText='students-2027\n'
const count=(db,table)=>db.prepare('SELECT count(*) n FROM '+table).get().n
function directory(t){
  const root=mkdtempSync(join(tmpdir(),'student-store-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const file=join(root,'accounts.db'),permit=join(root,'.first-run')
  const open=(options=config)=>openStudentStore(root,options)
  return {root,file,permit,open}
}
function fresh(t,options=config){
  const store=directory(t)
  writeFileSync(store.permit,permitText)
  return {...store,db:store.open(options)}
}
function snapshot(t){
  const live=fresh(t),copy=directory(t)
  const mailId='mail.'+randomBytes(32).toString('base64url')
  const yandexId=randomBytes(32).toString('base64url')
  live.db.prepare('INSERT INTO users VALUES(1,?,1,2),(2,?,3,4)').run(mailId,yandexId)
  live.db.prepare('INSERT INTO email_links VALUES(?,1)').run(mailId)
  live.db.exec(`INSERT INTO consents VALUES(1,'v1','terms',1),(2,'v1','terms',3);
    INSERT INTO progress VALUES(1,2,4,'saved');
    INSERT INTO sessions VALUES('v2.active',1,5);
    INSERT INTO logins VALUES('v2.pending','browser','verifier','/',5)`)
  // Capture committed WAL rows with the production tool while the source is open.
  execFileSync(process.execPath,['server/copy.mjs',live.file,copy.file],{stdio:'pipe'})
  assert.equal(count(live.db,'sessions'),1)
  assert.equal(count(live.db,'logins'),1)
  live.db.close()
  assert.throws(()=>copy.open())
  const db=openBase(copy.file),latest=new DatabaseSync(live.file,{readOnly:true})
  const restore=(changes={})=>restoreStudents({db,latest,...config,...changes})
  t.after(()=>{if(db.isOpen)db.close();latest.close()})
  return {db,latest,restore,copy}
}

test('База учеников · одно разрешение на пустой том, утрата файла не создаёт новую базу',t=>{
  const {open,file,permit}=directory(t)
  assert.throws(()=>open())
  writeFileSync(permit,'pilot-2027\n')
  assert.throws(()=>open())
  writeFileSync(permit,permitText)
  for(const settings of [{},{pepper:'short'},{...mail,client:' '}])assert.throws(()=>open(settings))
  assert.ok(existsSync(permit)&&!existsSync(file))
  writeFileSync(file+'-wal','pending')
  assert.throws(()=>open())
  unlinkSync(file+'-wal')
  open().close()
  assert.equal(statSync(file).mode&0o777,0o600)
  assert.ok(!existsSync(permit))
  writeFileSync(permit,permitText)
  assert.throws(()=>open())
  unlinkSync(permit)
  writeFileSync(file,'')
  assert.throws(()=>open())
  unlinkSync(file)
  assert.throws(()=>open())
  assert.ok(!existsSync(file))
})

test('База учеников · почта работает до и после подключения Яндекса, смена pepper или приложения исключена',t=>{
  const {db,open}=fresh(t,mail)
  assert.doesNotThrow(()=>requireStudentStorage(db,mail))
  assert.throws(()=>requireStudentStorage(db,config))
  db.close()
  const other={...config,client:'another-app'}
  assert.throws(()=>open({...other,pepper:'x'.repeat(32)}))
  open().close()
  open(mail).close()
  assert.throws(()=>open(other))
  assert.throws(()=>open({pepper:'y'.repeat(32)}))
  const same=open()
  try{
    assert.doesNotThrow(()=>requireStudentStorage(same,config))
    assert.throws(()=>requireStudentStorage(same,other))
    assert.ok(!JSON.stringify(same.prepare('SELECT * FROM student_store').all()).includes(config.pepper))
  }finally{same.close()}
})

test('База учеников · чужая БД, ссылки, лишняя схема, блокировка и тестеры отклоняются до миграции',t=>{
  const {open,file}=directory(t),other=fresh(t)
  other.db.close()
  symlinkSync(other.file,file)
  assert.throws(()=>open())
  unlinkSync(file)
  linkSync(other.file,file)
  assert.throws(()=>open())
  unlinkSync(file)
  const ordinary=openBase(file)
  ordinary.exec("INSERT INTO logins VALUES('legacy','b','v','/',1)")
  ordinary.close()
  assert.throws(()=>open())
  const check=new DatabaseSync(file,{readOnly:true})
  assert.equal(count(check,'logins'),1)
  assert.equal(check.prepare("SELECT 1 FROM sqlite_schema WHERE name='student_store'").get(),undefined)
  check.close()
  const {db}=fresh(t)
  try{
    for(const sql of ['CREATE TABLE orders(id INTEGER)','CREATE TABLE tester_grants(id INTEGER)',
      'CREATE TABLE lab_attempts(id INTEGER)','CREATE TABLE extra(id INTEGER)',
      'DROP TABLE email_links','DELETE FROM student_store','UPDATE student_store SET client=NULL',
      "INSERT INTO users VALUES(1,'tester.fixture',1,2)",
      'CREATE TABLE recovery_lock(extra TEXT)',
      'CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT; INSERT INTO recovery_lock VALUES(1)']){
      db.exec('SAVEPOINT incompatible; '+sql)
      assert.throws(()=>requireStudentStorage(db,config),sql)
      db.exec('ROLLBACK TO incompatible; RELEASE incompatible')
    }
  }finally{db.close()}
})

test('Восстановление учеников · реальная копия с WAL закрыта до сверки, повторное открытие без старых сеансов',t=>{
  const {db,latest,restore,copy}=snapshot(t)
  for(const name of ['sessions','logins'])assert.equal(count(db,name),0)
  assert.equal(count(db,'recovery_lock'),1)
  db.exec("INSERT INTO sessions VALUES('v2.stale',1,5); INSERT INTO logins VALUES('v2.old','b','v','/',5)")
  restore()
  assert.throws(()=>restore())
  db.close()
  const reopened=copy.open()
  try{
    for(const name of ['sessions','logins','recovery_lock'])assert.equal(count(reopened,name),0)
    for(const name of ['student_store','users','email_links','consents','progress'])
      assert.deepEqual(reopened.prepare('SELECT * FROM '+name).all(),latest.prepare('SELECT * FROM '+name).all())
    assert.equal(reopened.prepare('PRAGMA journal_mode').get().journal_mode,'wal')
    assert.equal(count(latest,'sessions'),1)
  }finally{reopened.close()}
})

test('Восстановление учеников · устаревшие и чужие снимки не возвращают удалённые профили и не снимают замок',t=>{
  const {db,latest,restore,copy}=snapshot(t)
  const secondHandle=new DatabaseSync(copy.file,{readOnly:true})
  try{
    for(const changes of [{latest:null},{latest:db},{latest:secondHandle},{pepper:'z'.repeat(32)},{client:'another-app'}]){
      assert.throws(()=>restore(changes))
      assert.equal(count(db,'recovery_lock'),1)
    }
  }finally{secondHandle.close()}
  for(const [damage,repair] of [
    ['UPDATE users SET seen=6 WHERE id=2','UPDATE users SET seen=4 WHERE id=2'],
    ['UPDATE email_links SET user=2','UPDATE email_links SET user=1'],
    ['UPDATE consents SET accepted=6 WHERE user=2','UPDATE consents SET accepted=3 WHERE user=2'],
    ["UPDATE progress SET data='different'","UPDATE progress SET data='saved'"],
    ['CREATE TABLE orders(id INTEGER)','DROP TABLE orders']
  ]){
    db.exec(damage)
    assert.throws(()=>restore(),damage)
    assert.equal(count(db,'recovery_lock'),1)
    db.exec(repair)
  }
  const current=new DatabaseSync(latest.location())
  current.exec('DELETE FROM users WHERE id=2')
  current.close()
  assert.throws(()=>restore(),/users differ/)
  assert.equal(count(db,'recovery_lock'),1)
  db.close()
  assert.throws(()=>copy.open())
})

test('Восстановление учеников · снимок до включения Яндекса не сбрасывает привязку даже в режиме одной почты',t=>{
  const live=fresh(t,mail),copy=directory(t)
  live.db.close()
  execFileSync(process.execPath,['server/copy.mjs',live.file,copy.file],{stdio:'pipe'})
  live.open(config).close()
  assert.throws(()=>copy.open(config))
  const db=openBase(copy.file),latest=new DatabaseSync(live.file,{readOnly:true})
  try{
    assert.equal(db.prepare('SELECT client FROM student_store').get().client,null)
    assert.throws(()=>restoreStudents({db,latest,...mail}),/student identity settings differ/)
    assert.equal(count(db,'recovery_lock'),1)
  }finally{db.close();latest.close()}
  assert.throws(()=>copy.open(mail))
  assert.throws(()=>live.open({...mail,client:'different'}))
})
