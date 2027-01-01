import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,existsSync,unlinkSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openTesterStore} from '../server/tester-store.mjs'
import {createTesters,inviteDigest} from '../server/testers.mjs'

test('Потерянная, опустевшая или подменённая база не открывает набор заново',t=>{
  const dir=mkdtempSync(join(tmpdir(),'tester-store-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const permit=join(dir,'.first-run'),file=join(dir,'accounts.db')
  const campaign='pilot-2027',limit=5,pepper=randomBytes(32).toString('hex')
  const invite=inviteDigest(pepper,randomBytes(20).toString('hex'))
  const open=()=>openTesterStore(dir,campaign,limit)
  assert.throws(open,/initialization refused/)
  assert.equal(existsSync(file),false)
  writeFileSync(permit,'another\n')
  assert.throws(open,/initialization refused/)
  writeFileSync(permit,campaign+'\n')
  writeFileSync(file+'-wal','pending')
  assert.throws(open,/initialization refused/)
  unlinkSync(file+'-wal')
  const db=open()
  assert.equal(existsSync(permit),false)
  createTesters({db,pepper,settings:{campaign,invite,limit}})
  db.prepare('UPDATE tester_counts SET issued=?').run(limit)
  db.close()
  assert.throws(()=>openTesterStore(dir,'other',5),/Inconsistent/)
  assert.throws(()=>openTesterStore(dir,campaign,4),/Inconsistent/)
  const second=open()
  assert.equal(second.prepare('SELECT issued FROM tester_counts').get().issued,limit)
  second.exec('DELETE FROM tester_counts')
  second.close()
  assert.throws(open,/Inconsistent/)
  writeFileSync(file,'')
  assert.throws(open,/existing pilot/)
  unlinkSync(file)
  assert.throws(open,/initialization refused/)
  assert.equal(existsSync(file),false)
})
