import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {openBase} from '../server/accounts.mjs'
import {pastLessons} from '../server/past-lessons.mjs'
import {restoreAccounts} from '../server/restore-accounts.mjs'

const alice=createHash('sha256').update('mail.alice:1').digest('base64url')
const other=createHash('sha256').update('shared:1').digest('base64url')
function school(t){
  const db=openBase(':memory:'),log=[]
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'mail.alice',1,1),(2,'shared',1,1)")
  const archive=pastLessons({db,privateMailOnly:true,now:()=>3000,material(track,id){
    log.push([track,id])
    return {title:'Урок',number:5,steps:[{title:'Одна команда',text:'Задание',answer:'Ответ',internal:'private'}],summary:'Финал',internal:'private'}
  }})
  return {db,log,...archive}
}

test('Пройденные уроки привязываются к профилю и постоянным ключам. Прогресс не даёт прав',t=>{
  const {db,log,read,operator}=school(t)
  db.prepare('INSERT INTO progress VALUES(1,1,1,?)').run(JSON.stringify({
    'cyborg.linux.path.v1':{history:[{id:11,time:1}]},'cyborg.linux.net.v1':{done:{12:1}}
  }))
  assert.deepEqual(read(1),{items:[]})
  assert.equal(read(1,'linux',11),null)
  assert.deepEqual(log,[])
  const allow=(track,id)=>operator.confirm(alice,track,id,'verified-19')
  assert.equal(allow('linux',11),true)
  assert.equal(allow('linux',11),false)
  assert.equal(allow('net',12),true)
  assert.equal(allow('app',1),true)
  assert.equal(read(1).items.length,3)
  assert.deepEqual(log,[],'listing titles must not generate exercises or send answers')
  assert.equal(read(1).items.find(x=>x.track==='linux').number,5)
  assert.equal(read(1).items.find(x=>x.track==='net').number,7)
  assert.equal(read(1,'linux',11,true).id,11)
  assert.equal(read(1,'linux',11,true).steps,undefined)
  assert.equal(read(2,'linux',11,true),null)
  assert.deepEqual(log,[],'checking access must not generate the exercises')
  const copy=read(1,'linux',11)
  assert.equal(copy.id,11)
  assert.equal(copy.steps[0].text,'Задание')
  assert.doesNotMatch(JSON.stringify(copy),/private|verified-19|mail\.alice/)
  assert.equal(read(1,'linux',12),null)
  assert.equal(read(1,'net',11),null)
  assert.equal(read(2,'linux',11),null)
  assert.deepEqual(log,[['linux',11]])
  assert.equal(operator.revoke(alice,'linux',11),true)
  assert.equal(read(1,'linux',11,true),null)
  assert.equal(read(1,'linux',11),null)
  assert.equal(read(1).items.length,2)
  assert.equal(db.prepare('SELECT version FROM progress').get().version,1)
  db.exec('DELETE FROM users WHERE id=1')
  assert.equal(db.prepare('SELECT count(*) AS n FROM past_lessons').get().n,0)
  assert.throws(()=>allow('linux',11))
})

test('У решения должны быть подтверждение, личный профиль и существующий закрытый урок',t=>{
  const {operator,read}=school(t)
  for(const [course,id] of [['linux',4],['linux',0],['app',4],['net',3],['net',16],['net','12'],['linux',50],['net',11.1],['other',9]])
    assert.throws(()=>operator.confirm(alice,course,id,'verified-19'))
  for(const p of [alice.slice(1),alice+'x',other,'',1])assert.throws(()=>operator.confirm(p,'linux',11,'verified-19'))
  for(const ref of ['',null,'user@example.test','../local',' '.repeat(3)])assert.throws(()=>operator.confirm(alice,'linux',11,ref))
  assert.deepEqual(read(1),{items:[]})
})

test('При восстановлении отзыв в эталонной базе нельзя заменить старым разрешением',async t=>{
  const a=school(t),b=school(t)
  for(const pair of [a,b])pair.operator.confirm(alice,'net',12,'verified-20')
  b.operator.revoke(alice,'net',12)
  a.db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY);INSERT INTO recovery_lock VALUES(1)')
  let opened=false
  const verify=()=>restoreAccounts({db:a.db,latest:b.db,orders:{resumeAfterRestore:()=>{opened=true}}})
  await assert.rejects(verify(),/past lessons/)
  assert.equal(opened,false)
  assert.throws(()=>a.operator.confirm(alice,'app',2,'verified-21'))
  assert.throws(()=>a.read(1,'net',12))
})

test('Полный каталог повторения совпадает с программой, выдаётся по одному уроку',t=>{
  const {db}=school(t)
  const {operator,read}=pastLessons({db})
  const totals={}
  for(const [track,start,end] of [['linux',5,49],['net',4,15],['app',1,3]]){
    totals[track]=0
    for(let id=start;id<=end;id++){
      assert.equal(read(1,track,id),null)
      operator.confirm(alice,track,id,'verified-demo')
      const copy=read(1,track,id)
      assert.equal(copy.id,id)
      assert.equal(copy.track,track)
      assert.ok(copy.steps.every(s=>s.title&&s.text&&s.answer))
      totals[track]+=copy.steps.length
    }
  }
  assert.equal(read(1).items.length,60)
  assert.deepEqual(totals,{linux:902,net:83,app:34})
})
