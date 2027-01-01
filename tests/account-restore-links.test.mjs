import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {openBase} from '../server/accounts.mjs'
import {restoreAccounts} from '../server/restore-accounts.mjs'

const insert=(db,profile=1)=>db.prepare('INSERT INTO email_links(identity,user) VALUES (?,?)').run('test-address-id',profile)
function fixture(t){
  const db=openBase(':memory:'),latest=openBase(':memory:')
  for(const base of [db,latest]){
    t.after(()=>base.close())
    base.exec("INSERT INTO users VALUES (1,'test-identity-1',4,8),(2,'test-identity-2',4,8)")
  }
  db.exec('CREATE TABLE IF NOT EXISTS recovery_lock(id INTEGER PRIMARY KEY);INSERT INTO recovery_lock VALUES(1)')
  let calls=0
  const orders={async resumeAfterRestore(){calls++;db.exec('DELETE FROM recovery_lock')}}
  return {db,latest,orders,calls:()=>calls}
}
test('EXT-08 · пропавшая при откате привязка блокирует выдачу до банковской проверки',async t=>{
  const f=fixture(t)
  insert(f.latest)
  for(const latest of [null,f.db,f.latest]){
    await assert.rejects(restoreAccounts({...f,latest}),/account links differ/)
    assert.equal(f.calls(),0)
    assert.ok(f.db.prepare('SELECT * FROM recovery_lock').get())
  }
  insert(f.db,2)
  await assert.rejects(restoreAccounts(f),/account links differ/)
  assert.equal(f.calls(),0)
  f.db.exec('UPDATE email_links SET user=1')
  await restoreAccounts(f)
  assert.equal(f.calls(),1)
  assert.equal(f.db.prepare('SELECT * FROM recovery_lock').get(),undefined)
})
test('EXT-08 · снимок со старой привязкой тоже запрещён, даже при том же количестве адресов',async t=>{
  const f=fixture(t)
  insert(f.db)
  await assert.rejects(restoreAccounts(f),/account links differ/)
  insert(f.latest)
  f.latest.exec("UPDATE users SET who='new' WHERE id=1")
  await assert.rejects(restoreAccounts(f),/account links differ/)
  assert.equal(f.calls(),0)
})
test('EXT-08 · неизвестный формат эталона и неверное состояние копии не снимают замок',async t=>{
  const f=fixture(t)
  f.latest.exec('DROP TABLE email_links')
  await assert.rejects(restoreAccounts(f))
  assert.equal(f.calls(),0)
  f.db.exec('DELETE FROM recovery_lock')
  await assert.rejects(restoreAccounts(f),/restore lock/)
  assert.equal(f.calls(),0)
})
test('DATA-01 · разные пути к одному файлу SQLite не образуют независимый эталон',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cyberobarg-reference-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const name=join(dir,'copy'),alias=join(dir,'same')
  const create=openBase(name)
  create.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY);INSERT INTO recovery_lock VALUES(1)')
  create.close()
  linkSync(name,alias)
  const db=new DatabaseSync(name),latest=new DatabaseSync(alias,{readOnly:true})
  t.after(()=>{latest.close();db.close()})
  let called=false
  await assert.rejects(restoreAccounts({db,latest,orders:{resumeAfterRestore(){called=true}}}),/account links differ/)
  assert.equal(called,false)
  assert.ok(db.prepare('SELECT * FROM recovery_lock').get())
})
test('DATA-01 · без почты проверяется каждый профиль, включая срок хранения, согласие и прогресс',async t=>{
  const f=fixture(t)
  for(const db of [f.db,f.latest]){
    db.exec(`INSERT INTO consents VALUES (2,'demo','original',8);
      INSERT INTO progress VALUES (2,1,8,'{"saved":8}');`)
  }
  for(const sql of [
    'DELETE FROM users WHERE id=2',
    "INSERT INTO users VALUES (3,'new',9,9)",
    "UPDATE users SET who='reused' WHERE id=2",
    'UPDATE users SET created=5 WHERE id=2',
    'UPDATE users SET seen=9 WHERE id=2',
    'DELETE FROM consents',
    "UPDATE consents SET digest='updated'",
    'UPDATE consents SET accepted=9',
    'UPDATE progress SET version=2',
    'UPDATE progress SET changed=9',
    `UPDATE progress SET data='{"saved":9}'`,
    'DELETE FROM progress',
    'DROP TABLE progress'
  ]){
    f.latest.exec('SAVEPOINT difference')
    f.latest.exec(sql)
    await assert.rejects(restoreAccounts(f),sql)
    assert.equal(f.calls(),0,sql)
    assert.ok(f.db.prepare('SELECT * FROM recovery_lock').get(),sql)
    f.latest.exec('ROLLBACK TO difference; RELEASE difference')
  }
  await restoreAccounts(f)
  assert.equal(f.calls(),1)
})
test('DATA-01 · одинаковые заказы без подтверждения владельца и согласия не снимают замок',async t=>{
  const f=fixture(t)
  for(const db of [f.db,f.latest]){
    db.exec(`CREATE TABLE orders(id TEXT PRIMARY KEY,user INTEGER,product TEXT,snapshot TEXT,
      merchant TEXT,created INTEGER,attempt TEXT,status TEXT);
      INSERT INTO orders VALUES('sale',2,'course','terms','shop',9,'pay','paid');
      CREATE TABLE order_acceptances(sale TEXT PRIMARY KEY,digest TEXT,accepted INTEGER);
      INSERT INTO order_acceptances VALUES('sale','original',9)`)
  }
  for(const sql of [
    'UPDATE orders SET user=1',
    "UPDATE orders SET snapshot='other terms'",
    "UPDATE orders SET attempt='other payment'",
    "UPDATE order_acceptances SET digest='other terms'",
    'DROP TABLE order_acceptances',
    'DROP TABLE orders'
  ]){
    f.latest.exec('SAVEPOINT difference')
    f.latest.exec(sql)
    await assert.rejects(restoreAccounts(f),sql)
    assert.equal(f.calls(),0,sql)
    assert.ok(f.db.prepare('SELECT * FROM recovery_lock').get(),sql)
    f.latest.exec('ROLLBACK TO difference; RELEASE difference')
  }
  // The provider is authoritative for payment state.
  f.latest.exec("UPDATE orders SET status='refunded'")
  await restoreAccounts(f)
  assert.equal(f.calls(),1)
})
