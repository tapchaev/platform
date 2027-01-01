import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {openBase,profileKey,combine} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {restoreAccounts} from '../server/restore-accounts.mjs'
import {courseTerms} from '../school/trial-offer.mjs'
import {createLabAccount} from '../server/lab-account.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

// Only synthetic in-memory accounts and the inert operational catalogue.
// A simulated review tests the state transition. It does not validate any VM.
const start=Date.parse('2027-01-11T00:00:00+03:00'),minute=60_000
const freshKey=()=>randomBytes(32).toString('base64url')
const work=n=>tasks.find(t=>t.n===n)
const keys=n=>Object.keys(work(n).checks)
const action=n=>n===49?'verify-shop':[15,36,38,39].includes(n)?'verify-restart':'check'

function setup(t,gate){
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES (1,'student-a',10,10),(2,'student-b',20,20)")
  let time=start
  const allowed=new Set()
  const profile=user=>profileKey(db.prepare('SELECT * FROM users WHERE id=?').get(user))
  const now=()=>time
  const create=()=>createLabAccount({db,now,access:gate??(user=>allowed.has(user))})
  const {student,device,operator}=create()
  const read=(user=1)=>student(user,'read')
  const row=(n,user=1)=>read(user).works.find(w=>w.n===n)
  function request(key=freshKey()){
    const data=device('start',{key})
    assert.equal(data.state,'waiting')
    assert.equal(typeof data.code,'string')
    assert.equal(data.code.length,8)
    assert.equal(data.expires,time+10*minute)
    assert.ok(!JSON.stringify(data).includes(key))
    return {key,code:data.code}
  }
  function connect(user=1,key=freshKey()){
    const {code}=request(key)
    student(user,'pair',{code})
    const pending=device('refresh',{key})
    assert.equal(pending.state,'confirm')
    assert.equal(pending.profile,profile(user).slice(0,5))
    assert.ok(pending.pair)
    const active=device('confirm',{key,pair:pending.pair})
    assert.equal(active.state,'active')
    const {station}=read(user)
    assert.equal(station.state,'active')
    assert.equal(station.pair,pending.pair)
    assert.equal(station.profile,pending.profile)
    return key
  }
  function begin(key,n=3,extra={}){
    const {ticket}=device('begin',{key,id:work(n).id,n,action:action(n),...extra})
    assert.ok(ticket)
    return ticket
  }
  const send=(key,ticket,passed)=>device('result',{key,ticket,passed})
  function submit(key,n=3,passed=keys(n)){
    return send(key,begin(key,n),passed)
  }
  const confirm=(attempt,ref,user=1)=>operator.confirm(profile(user),attempt,ref)
  return {db,allowed,profile,now,at:value=>time=value,create,student,device,operator,
    read,row,request,connect,begin,send,submit,confirm}
}

test('Привязку подтверждают обе стороны. Код и номер привязки принадлежат одной паре',t=>{
  const {device,student,request,profile,begin,read}=setup(t)
  const {key,code}=request(),other=request()
  assert.equal(read().station,null)
  assert.throws(()=>begin(key),{status:403})
  assert.throws(()=>student(0,'pair',{code}),{status:401})
  student(1,'pair',{code})
  assert.throws(()=>student(2,'pair',{code}),{status:409})
  const pending=device('refresh',{key})
  assert.equal(pending.state,'confirm')
  assert.equal(pending.profile,profile(1).slice(0,5))
  assert.equal(read().station.state,'confirm')
  assert.equal(read(2).station,null)
  assert.throws(()=>begin(key),{status:403})
  assert.throws(()=>device('confirm',{key:other.key,pair:pending.pair}),{status:409})
  assert.throws(()=>student(2,'unlink',{pair:pending.pair}),{status:409})
  assert.equal(device('confirm',{key,pair:pending.pair}).state,'active')
  assert.equal(device('refresh',{key}).state,'active')
  assert.equal(device('refresh',{key:other.key}).state,'waiting')
  assert.throws(()=>student(2,'pair',{code}),{status:409})
  const ticket=begin(key)
  for(const secret of [key,code,ticket,profile(1),'student-a']){
    assert.ok(!JSON.stringify(read()).includes(secret),'Личный кабинет раскрывает служебные данные')
  }
})

test('У отложенного подтверждения тот же десятиминутный срок, что у кода',t=>{
  const {at,device,student,request,read}=setup(t)
  const a=request(),b=request()
  at(start+10*minute-1)
  student(1,'pair',{code:a.code})
  const {pair}=device('refresh',{key:a.key})
  assert.ok(pair)
  at(start+10*minute)
  assert.throws(()=>student(2,'pair',{code:b.code}),{status:409})
  assert.throws(()=>device('confirm',{key:a.key,pair}),{status:401})
  assert.equal(read().station,null)
  assert.equal(read(2).station,null)
})

test('Привязка действительна за одну миллисекунду до истечения кода',t=>{
  const {at,device,student,request,begin}=setup(t)
  const {key,code}=request()
  at(start+10*minute-1)
  student(1,'pair',{code})
  const {pair}=device('refresh',{key})
  assert.equal(device('confirm',{key,pair}).state,'active')
  at(start+10*minute+1)
  begin(key)
})

test('До открытия курса доступны работы 3 и 4. Для платной части право проверяется повторно',t=>{
  const {allowed,connect,begin,send,submit,row}=setup(t)
  const key=connect()
  for(const n of [3,4])assert.equal(submit(key,n).status,'review')
  for(const n of [5,21,49])assert.throws(()=>begin(key,n),{status:403})
  allowed.add(2)
  assert.throws(()=>begin(key,5),{status:403})
  allowed.add(1)
  const ticket=begin(key,5)
  allowed.delete(1)
  assert.throws(()=>send(key,ticket,keys(5)),{status:403})
  assert.ok(!row(5)?.attempt)
  allowed.add(1)
  assert.equal(submit(key,5).status,'review')
})

test('Попытка принадлежит одной установке и одному аккаунту ровно 20 минут',t=>{
  const {connect,at,begin,send,row}=setup(t)
  const a=connect(),b=connect(2)
  const first=begin(a),second=begin(b)
  assert.notEqual(first,second)
  assert.throws(()=>send(b,first,keys(3)),{status:409})
  at(start+20*minute-1)
  assert.equal(send(a,first,keys(3)).status,'review')
  assert.equal(row(3).status,'review')
  at(start+20*minute)
  assert.throws(()=>send(b,second,keys(3)),{status:409})
  assert.ok(!row(3,2)?.attempt)
  at(start+20*minute+1)
  assert.throws(()=>send(b,second,keys(3)),{status:409})
})

for(const [side,label] of [['student','ученика'],['device','Lab']])test('Отзыв со стороны '+label+' отменяет незавершённую попытку, зачёт остаётся у владельца',t=>{
  const {connect,device,student,submit,row,confirm,begin,send,read}=setup(t)
  const key=connect()
  submit(key,3)
  const {attempt}=row(3)
  confirm(attempt,'review-3')
  const ticket=begin(key,4),{pair}=read().station
  if(side==='student')student(1,'unlink',{pair})
  else device('unlink',{key})
  assert.equal(read().station,null)
  assert.throws(()=>begin(key),{status:401})
  assert.throws(()=>send(key,ticket,keys(4)),{status:401})
  connect(2,key)
  assert.notEqual(read(2).station.pair,pair)
  assert.throws(()=>student(1,'unlink',{pair}),{status:409})
  assert.throws(()=>send(key,ticket,keys(4)),{status:409})
  assert.equal(row(3).status,'confirmed')
  assert.equal(row(3).attempt,attempt)
  assert.ok(!row(3,2)?.attempt)
  assert.ok(!row(4,2)?.attempt)
  assert.equal(submit(key,4).status,'review')
  assert.equal(row(4,2).status,'review')
  assert.ok(!row(4)?.attempt)
})

test('Удаление аккаунта и повторное использование номера не наследуют привязку и результаты',t=>{
  const {db,connect,submit,begin,send,row,read,confirm,profile}=setup(t)
  const key=connect(),old=profile(1)
  submit(key,3)
  confirm(row(3).attempt,'review-3')
  const ticket=begin(key,4)
  db.exec("DELETE FROM users WHERE id=1; INSERT INTO users VALUES (1,'student-a',11,11)")
  assert.notEqual(profile(1),old)
  assert.equal(read().station,null)
  assert.ok(!row(3)?.attempt)
  assert.throws(()=>send(key,ticket,keys(4)),{status:401})
  assert.throws(()=>begin(key),{status:401})
})

test('Сервер сверяет номер работы, постоянный ID и вид явной проверки',t=>{
  const {allowed,connect,begin,submit,row}=setup(t)
  allowed.add(1)
  const key=connect()
  for(const n of [1,2,50])assert.throws(()=>begin(key,3,{n,id:n}),{status:400})
  for(const op of ['boot','prepare','switch','verify-restart','verify-shop']){
    assert.throws(()=>begin(key,3,{action:op}),{status:400})
  }
  for(const n of [15,36,38,39,49])assert.throws(()=>begin(key,n,{action:'check'}),{status:400})
  assert.throws(()=>begin(key,49,{action:'verify-restart'}),{status:400})
  assert.throws(()=>begin(key,15,{action:'verify-shop'}),{status:400})
  const reordered=tasks.filter(w=>w.n!==w.no)
  assert.equal(reordered.length,6)
  for(const {n,no,id} of reordered){
    assert.throws(()=>begin(key,n,{n:no}),{status:400})
    assert.equal(submit(key,n).status,'review')
    assert.equal(row(n).id,id)
  }
})

test('Неизвестный и повторный критерий не дают полного решения. Две частичные работы не складываются',t=>{
  const {connect,begin,send,submit,confirm,row}=setup(t)
  const key=connect(),all=keys(3),left=all.slice(1),right=all.slice(0,1)
  for(const invalid of [[...left,left[0]],[...left,'photos'],[...all,all[0]]]){
    const ticket=begin(key)
    assert.throws(()=>send(key,ticket,invalid),{status:400})
    assert.ok(!row(3)?.attempt)
  }
  for(const partial of [left,right]){
    assert.equal(submit(key,3,partial).status,'partial')
    assert.equal(row(3).status,'partial')
    assert.throws(()=>confirm(row(3).attempt,'review-partial'),{status:409})
  }
  assert.equal(submit(key,3,all.reverse()).status,'review')
  assert.equal(row(3).status,'review')
})

test('Дубликаты не создают новую попытку. Оператор сверяет профиль и ссылку',t=>{
  const {connect,student,device,profile,operator,confirm,begin,send,row,read,submit}=setup(t)
  const key=connect()
  const t1=begin(key),t2=begin(key)
  assert.throws(()=>send(key,t1,keys(3)),{status:409})
  assert.equal(send(key,t2,keys(3)).status,'review')
  const {attempt}=row(3)
  assert.equal(row(3).credited,false)
  assert.throws(()=>send(key,t2,keys(3)),{status:409})
  assert.throws(()=>send(key,t2,[]),{status:409})
  assert.equal(row(3).attempt,attempt)
  assert.throws(()=>student(1,'confirm',{attempt}),{status:404})
  assert.throws(()=>device('confirm',{key,attempt}),{status:400})
  assert.throws(()=>operator.confirm(profile(1).slice(0,5),attempt,'review-3'),{status:409})
  assert.throws(()=>confirm(attempt,'review-3',2),{status:409})
  assert.throws(()=>confirm(attempt,''),{status:400})
  assert.equal(read().outcome.practice.done,0)
  assert.equal(confirm(attempt,'review-3'),true)
  assert.throws(()=>confirm(attempt,'review-3'),{status:409})
  assert.throws(()=>confirm(attempt,'review-other'),{status:409})
  submit(key,4)
  assert.throws(()=>confirm(row(4).attempt,'review-3'),{status:409})
  assert.equal(row(4).status,'review')
  assert.deepEqual(read().outcome.practice.ids,[3])
  assert.equal(confirm(row(4).attempt,'review-4'),true)
  assert.deepEqual(read().outcome.practice.ids,[3,4])
})

test('Последняя неполная попытка не отменяет более ранний зачёт этой работы',t=>{
  const {connect,submit,confirm,row,read}=setup(t)
  const key=connect()
  submit(key)
  const {attempt}=row(3)
  submit(key,3,[])
  assert.notEqual(row(3).attempt,attempt)
  assert.equal(row(3).credited,false)
  confirm(attempt,'review-3')
  assert.equal(row(3).status,'partial')
  assert.equal(row(3).passed,0)
  assert.equal(row(3).credited,true)
  assert.deepEqual(read().outcome.practice.ids,[3])
  submit(key)
  assert.equal(row(3).status,'review')
  assert.equal(row(3).credited,true)
  confirm(row(3).attempt,'review-repeat')
  assert.deepEqual(read().outcome.practice.ids,[3])
  assert.equal(read().works.length,1)
})

test('Новая привязка требует согласия владельца. Старый запрос отвязки не прерывает новую',t=>{
  const {device,student,request,connect,read,begin}=setup(t)
  const old=connect(),{pair}=read().station
  const next=request()
  assert.throws(()=>student(1,'pair',{code:next.code}),{status:409})
  assert.equal(device('start',{key:old}).pair,pair)
  student(1,'unlink',{pair})
  student(1,'pair',{code:next.code})
  const pending=device('refresh',{key:next.key})
  assert.notEqual(pending.pair,pair)
  assert.throws(()=>device('confirm',{key:next.key,pair}),{status:409})
  device('confirm',{key:next.key,pair:pending.pair})
  assert.throws(()=>student(1,'unlink',{pair}),{status:409})
  assert.throws(()=>begin(old),{status:401})
  begin(next.key)
})

test('Через 12 часов авторизация Lab истекает даже для начатой проверки. История сохраняется',t=>{
  const {connect,at,begin,send,read,submit,row,confirm}=setup(t)
  const key=connect()
  submit(key)
  confirm(row(3).attempt,'review-3')
  at(start+12*60*minute-1)
  const ticket=begin(key,4)
  at(start+12*60*minute)
  assert.throws(()=>send(key,ticket,keys(4)),{status:401})
  assert.equal(read().station,null)
  assert.equal(row(3).credited,true)
  connect(1,key)
  assert.throws(()=>send(key,ticket,keys(4)),{status:409})
  assert.equal(submit(key,4).status,'review')
})

test('Сбой записи и блокировка на время восстановления не оставляют половинчатых операций',t=>{
  const {db,connect,begin,send,row,read,confirm,create}=setup(t)
  const key=connect(),ticket=begin(key)
  db.exec(`CREATE TEMP TRIGGER fail_submit AFTER UPDATE OF submitted ON lab_attempts
    BEGIN SELECT RAISE(ABORT,'storage-full'); END`)
  assert.throws(()=>send(key,ticket,keys(3)),/storage-full/)
  assert.equal(db.isTransaction,false)
  assert.deepEqual(read().works,[])
  db.exec('DROP TRIGGER fail_submit')
  assert.equal(send(key,ticket,keys(3)).status,'review')
  const {attempt}=row(3)
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  assert.throws(()=>read(),{status:503})
  assert.throws(()=>begin(key),{status:503})
  assert.throws(()=>confirm(attempt,'review-3'),{status:503})
  db.exec('DELETE FROM recovery_lock')
  assert.equal(row(3).status,'review')
  db.exec(`CREATE TEMP TRIGGER fail_review AFTER UPDATE OF confirmed ON lab_attempts
    BEGIN SELECT RAISE(ABORT,'storage-full'); END`)
  assert.throws(()=>confirm(attempt,'review-3'),/storage-full/)
  assert.equal(db.isTransaction,false)
  assert.equal(row(3).credited,false)
  db.exec('DROP TRIGGER fail_review')
  confirm(attempt,'review-3')
  const reopened=create().student(1,'read')
  assert.deepEqual(reopened,read())
  assert.deepEqual(reopened.outcome.practice.ids,[3])
})

function saveProgress(db,user,{browser=false,legacy=false}={}){
  const done=count=>({done:Object.fromEntries(Array.from({length:count},(_,i)=>[i+1,start]))})
  const data={}
  if(browser){
    const history=tasks.map(({id})=>({id,time:start}))
    const intro=commands=>({commands,passed:commands,time:start})
    data['cyborg.linux.path.v1']={history}
    data['cyborg.linux.first.v1']={
      1:intro(['hostname','whoami','pwd','hostname']),
      2:intro(['ls','cd sites','mkdir catalog','cd catalog','pwd','mkdir images','cd images','pwd'])
    }
    data['cyborg.linux.net.v1']=done(15)
    data['cyborg.linux.app.v1']=done(3)
  }
  if(legacy)for(const {id,checks} of tasks){
    const total=Object.keys(checks).length-Number([21,35,49].includes(id))
    const receipt={example:false,time:start,total,passed:total}
    data['cyborg.linux.vbox.last.v1.'+id]=receipt
    data['cyborg.linux.vbox.earned.v1.'+id]=receipt
  }
  const normalized=combine(null,JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:start,data}))
  assert.ok(normalized)
  db.prepare('INSERT OR REPLACE INTO progress VALUES(?,1,?,?)').run(user,start,normalized)
}

test('Сквозной итог требует 67 браузерных занятий и 47 независимо подтверждённых работ одного ученика',t=>{
  const {db,allowed,connect,submit,row,read,confirm,create}=setup(t)
  allowed.add(1)
  const key=connect()
  saveProgress(db,1,{legacy:true})
  saveProgress(db,2,{browser:true,legacy:true})
  assert.equal(read().outcome.browser.done,0)
  assert.equal(read(2).outcome.browser.done,67)
  assert.equal(read(2).outcome.practice.done,0)
  const attempts=new Set()
  let criteria=0
  for(const {n,no,id,checks} of tasks){
    const all=Object.keys(checks)
    criteria+=all.length
    assert.equal(submit(key,n,all.slice(1)).status,'partial')
    assert.equal(row(n).credited,false)
    assert.equal(submit(key,n).status,'review')
    const entry=row(n)
    assert.equal(entry.id,id)
    assert.equal(entry.no,no)
    assert.equal(entry.total,all.length)
    assert.equal(entry.passed,all.length)
    assert.ok(entry.attempt)
    attempts.add(entry.attempt)
  }
  assert.equal(criteria,250)
  assert.equal(attempts.size,47)
  assert.equal(read().outcome.practice.done,0)
  for(const {n} of tasks.filter(w=>w.n!==49))confirm(row(n).attempt,'review-'+n)
  assert.equal(read().outcome.practice.done,46)
  assert.equal(read().outcome.practice.next,49)
  saveProgress(db,1,{browser:true,legacy:true})
  assert.equal(read().outcome.browser.done,67)
  assert.equal(read().outcome.complete,false)
  saveProgress(db,1,{legacy:true})
  confirm(row(49).attempt,'review-49')
  assert.equal(read().outcome.practice.done,47)
  assert.equal(read().outcome.complete,false)
  assert.equal(read(2).outcome.complete,false)
  saveProgress(db,1,{browser:true})
  const first=read().outcome
  assert.equal(first.complete,true)
  assert.deepEqual(first.practice.ids,tasks.map(t=>t.id))
  assert.equal(submit(key,49,[]).status,'partial')
  assert.equal(row(49).credited,true)
  allowed.clear()
  assert.deepEqual(read().outcome,first)
  assert.deepEqual(create().student(1,'read').outcome,first)
  assert.equal(read(2).outcome.complete,false)
})

test('Устаревшая шкала 9 из 9 для работы №49 не даёт десятого критерия после обновления',t=>{
  const {allowed,db,connect,submit,row,confirm,read,create}=setup(t)
  allowed.add(1)
  const key=connect()
  const old=JSON.stringify(keys(49).slice(0,9))
  const previous=db.prepare('UPDATE lab_attempts SET passed=? WHERE attempt=?')
  submit(key,49)
  const first=row(49).attempt
  previous.run(old,first)
  assert.throws(()=>confirm(first,'old-review'),{status:409})
  submit(key,49)
  const second=row(49).attempt
  confirm(second,'review-current')
  assert.deepEqual(read().outcome.practice.ids,[49])
  // Model an older catalogue in the rehearsal database, without changing
  // production modules or shared task objects in the test process.
  previous.run(old,second)
  const snapshot=create().student(1,'read')
  assert.equal(snapshot.works[0].status,'outdated')
  assert.equal(snapshot.works[0].credited,false)
  assert.equal(snapshot.outcome.practice.done,0)
  assert.equal(snapshot.outcome.complete,false)
  submit(key,49)
  confirm(row(49).attempt,'review-new')
  assert.deepEqual(read().outcome.practice.ids,[49])
})

test('Ограничение повторных вводов кода действует только для данного профиля до конца окна',t=>{
  const {at,request,student,device}=setup(t)
  const valid=request()
  for(let i=0;i<5;i++)assert.throws(()=>student(1,'pair',{code:''}),{status:400})
  assert.throws(()=>student(1,'pair',{code:valid.code}),{status:429})
  student(2,'pair',{code:valid.code})
  assert.equal(device('refresh',{key:valid.key}).state,'confirm')
  at(start+10*minute-1)
  const next=request()
  assert.throws(()=>student(1,'pair',{code:next.code}),{status:429})
  at(start+10*minute)
  student(1,'pair',{code:next.code})
  assert.equal(device('refresh',{key:next.key}).state,'confirm')
})

test('При восстановлении проверяются владелец и доказательство. Переносятся только отправленные работы',async t=>{
  const source=setup(t),copy=setup(t),key=source.connect()
  source.submit(key,3)
  source.confirm(source.row(3).attempt,'review-3')
  source.submit(key,4)
  const ticket=source.begin(key,3)
  const waiting=source.request()
  saveProgress(source.db,1,{browser:true})
  const {db}=copy
  // Only these two synthetic databases exist. Simulate an interrupted
  // rehearsal where the backup application did not yet clear credentials.
  for(const name of ['lab_stations','lab_attempts','progress']){
    for(const entry of source.db.prepare('SELECT * FROM '+name).all()){
      const values=Object.values(entry)
      db.prepare('INSERT INTO '+name+' VALUES('+values.map(()=>'?').join(',')+')').run(...values)
    }
  }
  db.exec('CREATE TABLE recovery_lock(id INTEGER PRIMARY KEY); INSERT INTO recovery_lock VALUES(1)')
  let checks=0
  const orders={resumeAfterRestore(){
    checks++
    db.exec('DELETE FROM recovery_lock')
  }}
  const restore=()=>restoreAccounts({db,latest:source.db,orders})
  db.exec("UPDATE lab_attempts SET reference='other' WHERE status='confirmed'")
  await assert.rejects(restore(),/lab attempts differ/)
  db.exec("UPDATE lab_attempts SET reference='review-3',user=2 WHERE status='confirmed'")
  await assert.rejects(restore(),/lab attempts differ/)
  assert.equal(checks,0)
  assert.throws(()=>copy.read(),{status:503})
  db.exec("UPDATE lab_attempts SET user=1 WHERE status='confirmed'")
  await restore()
  assert.equal(checks,1)
  assert.equal(copy.read().station,null)
  assert.deepEqual(copy.read().works,source.read().works)
  assert.deepEqual(copy.read().outcome,source.read().outcome)
  assert.deepEqual(copy.read(2).works,[])
  assert.throws(()=>copy.send(key,ticket,keys(3)),{status:401})
  assert.throws(()=>copy.student(2,'pair',{code:waiting.code}),{status:409})
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM lab_attempts WHERE status='checking'").get().n,0)
  copy.confirm(copy.row(4).attempt,'review-4')
  assert.deepEqual(copy.read().outcome.practice.ids,[3,4])
  assert.deepEqual(source.read().outcome.practice.ids,[3])
})

test('Допуск Lab при оплаченной предзаписи, истечении года и повторной оплате',async t=>{
  const payments=new Map(),end=Date.parse('2028-01-11T00:00:00+03:00')
  const terms=courseTerms(start-1)
  const {now,at,db,connect,begin,submit,send,read,row,confirm}=setup(t,
    user=>orders.access(user,terms.offer.product)==='open')
  const provider={
    checkoutOrigin:'https://example.invalid',
    find:key=>payments.get(key)??null,
    ledger:meta=>({...meta,complete:true,entries:[...payments.values()]}),
    create:args=>{
      const payment={...args,payment:args.attempt,status:'pending',url:'https://example.invalid/bank'}
      payments.set(args.attempt,payment)
      return payment
    }
  }
  at(start-1)
  const orders=createOrders({db,provider,...terms,merchant:'demo',now,allowRepeat:true,requireAcceptance:true})
  async function paid(){
    const data=await orders.run(1,'read')
    const {order}=await orders.run(1,'buy',{version:data.offer.version,
      accepted:data.reorder?.approval||data.approval,...(data.reorder?{replaces:data.order.id}:{})})
    const payment=[...payments.values()].find(x=>x.id===order.id)
    Object.assign(payment,{status:'paid',paidAt:now()})
    return orders.run(1,'check',{id:order.id})
  }
  assert.equal((await paid()).access,'waiting')
  const key=connect()
  assert.throws(()=>begin(key,5),{status:403})
  at(start)
  assert.equal(submit(key,5).status,'review')
  confirm(row(5).attempt,'review-5')
  at(end-1)
  const again=connect()
  const ticket=begin(again,6)
  at(end)
  assert.throws(()=>send(again,ticket,keys(6)),{status:403})
  assert.throws(()=>begin(again,6),{status:403})
  assert.deepEqual(read().outcome.practice.ids,[work(5).id])
  assert.equal(submit(again,4).status,'review')
  at(end+1)
  assert.equal((await paid()).access,'open')
  assert.equal(submit(again,6).status,'review')
  confirm(row(6).attempt,'review-6')
  assert.deepEqual(read().outcome.practice.ids,[work(5).id,work(6).id])
})
