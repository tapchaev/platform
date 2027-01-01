import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {combine,openBase} from '../server/accounts.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'
import {chapters} from '../school/path.mjs'

// A linked device can submit an attempt but cannot grant course credit.
// Exercise the real in-process adapter with disposable synthetic records.
test('67 занятий и 47 полных отчётов устройства без независимого подтверждения не дают итог',t=>{
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'first',1,1),(2,'second',1,1)")
  const done=n=>Object.fromEntries(Array.from({length:n},(_,i)=>[i+1,123]))
  const history=chapters.flatMap(c=>c.ids).map(id=>({id,time:123}))
  const data={'cyborg.linux.path.v1':{history},'cyborg.linux.net.v1':{done:done(15)},'cyborg.linux.app.v1':{done:done(3)}}
  const progress=combine(null,JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:123,data}))
  db.prepare('INSERT INTO progress VALUES(1,1,123,?)').run(progress)

  const {student,device}=createLabAccount({db,access:user=>user===1})
  const key=randomBytes(32).toString('base64url')
  const {code}=device('start',{key})
  const {pair}=student(1,'pair',{code}).station
  assert.equal(device('confirm',{key,pair}).state,'active')
  for(const {id,n,checks,restartCheck} of tasks){
    const action=restartCheck?(n===49?'verify-shop':'verify-restart'):'check'
    const {ticket}=device('begin',{key,id,n,action})
    const result=device('result',{key,ticket,passed:Object.keys(checks)})
    assert.equal(result.status,'review','task id '+id)
  }
  const summary=student(1,'read')
  assert.equal(summary.works.length,47)
  assert.ok(summary.works.every(r=>r.status==='review'&&!r.credited&&r.passed===r.total))
  assert.equal(summary.outcome.browser.done,67)
  assert.equal(summary.outcome.practice.done,0)
  assert.equal(summary.outcome.complete,false)
  assert.deepEqual(student(2,'read').works,[])
  assert.equal(student(1,'unlink',{pair}).outcome.complete,false)
})
