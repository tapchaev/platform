import test from 'node:test'
import assert from 'node:assert/strict'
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
