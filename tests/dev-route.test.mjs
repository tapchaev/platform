import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,minutes,developer} from '../school/path.mjs'
import {createBackup} from '../school/backup.mjs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const create=new Function(read('school/progress.js')+'\nreturn createLinuxPath')()
const key='cyborg.linux.path.v1',order=chapters.flatMap(c=>c.ids),dev=developer.flatMap(p=>p.ids)
const boxOf=(value={})=>{const m=new Map(Object.entries(value).map(([k,v])=>[k,JSON.stringify(v)]));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),get length(){return m.size},key:i=>[...m.keys()][i]}}
const done=ids=>ids.map((id,i)=>({id,time:1e12+i}))
function student(store,history=[],last){
  const path=create(chapters,minutes,store,{},[],minutes,dev)
  const user={history:done(history),choices:{},steps:{},last}
  path.initialize([{lessons:order.map(id=>({id}))}],user)
  return {path,user}
}
test('выбранный маршрут ведёт «Дальше» и «Продолжить» по своим урокам',()=>{
  const store=boxOf(),{path,user}=student(store)
  assert.equal(path.mine().text,'0 из 49')
  path.setRoute('dev')
  assert.equal(path.nextId(),dev[0])
  assert.equal(path.mine().text,'0 из 18')
  user.history.push({id:dev[0],time:1e12});path.sync()
  assert.equal(path.after(dev[0]),dev[1])
  assert.equal(path.nextId(),dev[1])
  assert.match(path.place(dev[1]),/^Я пишу код · Урок 2 из 18 · в полном курсе 13/)
  // Урок не из маршрута не уводит с него.
  assert.equal(path.after(1),dev[1])
  assert.match(path.place(1),/^Глава 1 · Урок 1 из 49/)
})
test('маршрут помнят перезагрузка, главная до загрузки курса и файл прогресса',()=>{
  const store=boxOf(),{path}=student(store)
  path.setRoute('dev')
  assert.equal(create(chapters,minutes,store,{},[],minutes,dev).start().href,'#/lesson/'+dev[0])
  assert.equal(student(store).path.nextId(),dev[0])
  const other=boxOf(),from=createBackup(store,order),to=createBackup(other,order)
  assert.ok(to.add(to.open(from.save())))
  assert.equal(JSON.parse(other.getItem(key)).route,'dev')
})
test('пройденное раньше засчитано, а после маршрута открывается остальной курс',()=>{
  const {path}=student(boxOf(),order.slice(0,16),12)
  path.setRoute('dev')
  assert.equal(path.nextId(),17)
  path.setRoute('all')
  assert.equal(path.nextId(),order[16])
  const end=student(boxOf(),dev,49).path
  end.setRoute('dev')
  assert.ok(end.mine().finished)
  assert.equal(end.after(49),1)
  assert.equal(end.start().finished,false)
})
test('маршрут идёт по порядку, даже если начат урок из его середины',()=>{
  const store=boxOf(),{path,user}=student(store,[1],24)
  user.choices[24]='nnn';path.sync()
  path.setRoute('dev')
  assert.equal(path.nextId(),dev[0])
})
