import test from 'node:test'
import assert from 'node:assert/strict'
import {combine,openBase} from '../server/accounts.mjs'
import {createCourseOutcome} from '../server/course-outcome.mjs'
import {chapters,works} from '../school/path.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

// Synthetic rows in temporary databases check the intersection rule only.
// No running Lab, provider, network listener or actual student records.
const linux=chapters.flatMap(c=>c.ids),net=[1,2,3,4,5,6,12,13,7,8,9,14,10,11,15],app=[1,2,3]
const practice=tasks.map(t=>t.id),tracks={linux,net,app,practice}
const path='cyborg.linux.path.v1',first='cyborg.linux.first.v1'
const network='cyborg.linux.net.v1',application='cyborg.linux.app.v1'
const packet=data=>JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:123,data})
const finished=ids=>({done:Object.fromEntries(ids.map(id=>[id,123]))})
const full=()=>({[path]:{history:linux.map(id=>({id,time:123}))},[network]:finished(net),[application]:finished(app)})

function fixture(t){
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'first',1,1),(2,'second',1,1)")
  const put=db.prepare('INSERT OR REPLACE INTO progress VALUES(?,1,123,?)')
  const save=(data,id=1)=>put.run(id,combine(null,packet(data)))
  return {db,save,put}
}

test('Стабильные ID остаются отдельными от номеров уроков и работ',t=>{
  const {db,save}=fixture(t)
  assert.deepEqual(Object.values(tracks).map(ids=>ids.length),[49,15,3,47])
  assert.equal(tasks.reduce((sum,t)=>sum+Object.keys(t.checks).length,0),250)
  for(const task of tasks){
    assert.equal(works[task.n-1],task.id)
    assert.equal(linux[task.no-1],task.id)
  }
  assert.equal(linux[46],14)
  assert.equal(works[20],6)
  assert.equal(linux[20],45)
  save(full())
  const result=createCourseOutcome({db,readVerifiedWorks:()=>[...practice].reverse()})(1)
  for(const [key,ids] of Object.entries(tracks)){
    assert.deepEqual(result[key],{done:ids.length,total:ids.length,ids,next:null})
  }
  assert.deepEqual(result.browser,{done:67,total:67,complete:true})
  assert.equal(result.complete,true)
})

for(const [track,ids] of Object.entries(tracks))test('Каждый обязательный ID нужен для итога · '+track,t=>{
  const {db,save}=fixture(t)
  let confirmed
  const read=createCourseOutcome({db,readVerifiedWorks:()=>confirmed})
  for(const id of ids){
    const data=full(),label=track+'/'+id
    confirmed=track==='practice'?practice.filter(n=>n!==id):practice
    if(track==='linux')data[path].history=data[path].history.filter(e=>e.id!==id)
    if(track==='net'||track==='app')delete data[track==='net'?network:application].done[id]
    save(data)
    const result=read(1)
    assert.deepEqual(result[track],{done:ids.length-1,total:ids.length,ids:ids.filter(n=>n!==id),next:id},label)
    assert.equal(result.browser.done,track==='practice'?67:66,label)
    assert.equal(result.practice.done,track==='practice'?46:47,label)
    assert.equal(result.complete,false,label)
  }
  t.diagnostic('По одному пропуску на каждый ID · '+ids.length)
})

test('Открытие, закладки, ручные отметки, четыре пробы и локальные квитанции не заменяют занятия и ВМ',t=>{
  const {db,save}=fixture(t)
  const data={
    [path]:{route:'dev',last:49,place:3,steps:{3:99},choices:{4:'nn'},checked:linux},
    [network]:{steps:{1:9},last:1},[application]:{steps:{2:9},last:2},
    complete:true,verified:practice
  }
  for(const key of ['foto','sait','avariya','sluzhba'])data['cyborg.linux.zahod.v1.'+key]={state:{done:true}}
  for(const {id,checks} of tasks){
    const total=Object.keys(checks).length
    const receipt={time:123,example:false,passed:total,total,failed:[],verified:true}
    for(const prefix of ['cyborg.linux.vbox.last.v1.','cyborg.linux.vbox.earned.v1.','daymayr.practice.result.v1.'])data[prefix+id]=receipt
  }
  save(data)
  const read=createCourseOutcome({db})
  assert.equal(read(1).browser.done,0)
  assert.equal(read(1).practice.done,0)
  save({...data,...full()})
  assert.equal(read(1).browser.complete,true)
  assert.equal(read(1).practice.done,0)
  assert.equal(read(1).complete,false)
})

test('Ранние прохождения №1–2 сохраняются при повторе. Нужен верный путь, а не только названия команд',t=>{
  const {db,save}=fixture(t)
  const one={commands:[],time:1,passed:['salam','uname -n','id -un','pwd -L','cat /etc/hostname']}
  const two={commands:['ls'],time:2,passed:['ls -la','cd ~/sites','mkdir -p portfolio','cd portfolio','pwd','mkdir images','cd images','pwd -P']}
  const read=createCourseOutcome({db})
  save({[first]:{1:one,2:two}})
  assert.deepEqual(read(1).linux.ids,[1,2])
  save({[first]:{1:one,2:{...two,passed:two.passed.map(s=>s.replace('portfolio','wrong'))}}})
  assert.deepEqual(read(1).linux.ids,[1])
  save({[first]:{1:{commands:one.passed,time:1},2:{...two,time:0}}})
  assert.equal(read(1).linux.done,0)
})

test('Профили, изменение зачёта, повторы, неизвестные ID и повреждённые записи',t=>{
  const {db,save,put}=fixture(t)
  const calls=[]
  let confirmed=[1,2,45,45,'6',999,{id:6}]
  const read=createCourseOutcome({db,readVerifiedWorks:user=>{calls.push(user);return user===1?confirmed:[]}})
  for(const value of [0,null,'1',-1,3])assert.equal(read(value),null)
  assert.deepEqual(calls,[])
  assert.equal(read(2).browser.done,0)
  save({[path]:{history:[{id:3,time:1},{id:3,time:2},{id:4,time:0},{id:'5',time:4},{id:500,time:1}]},
    [network]:{done:{'1':1,'01':1,2:-1,16:4}},[application]:{done:{1:1,2:'2',4:1}}})
  const result=read(1)
  assert.deepEqual(result.linux.ids,[3])
  assert.deepEqual(result.net.ids,[1])
  assert.deepEqual(result.app.ids,[1])
  assert.deepEqual(result.practice.ids,[45])
  assert.deepEqual(calls,[2,1])
  for(const bad of ['{',JSON.stringify({app:'other',version:1,data:full()}),packet(full()).replace('"version":1','"version":2')]){
    put.run(1,bad)
    assert.equal(read(1).browser.done,0)
  }
  save(full(),1)
  save(full(),2)
  db.exec('PRAGMA query_only=ON')
  confirmed=practice
  assert.equal(read(1).complete,true)
  assert.equal(read(2).complete,false)
  confirmed=[]
  assert.equal(read(1).complete,false)
  confirmed=null
  assert.throws(()=>read(1),TypeError)
})
