import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {chapters,minutes} from '../school/path.mjs'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const newPath=runInNewContext(read('school/progress.js')+'\ncreateLinuxPath')
const numbers=chapters.flatMap(c=>c.ids)
function fresh(storage={}){
  const courses=[{lessons:Array.from({length:49},(_,i)=>({id:i+1}))}]
  const user={last:1,choices:{},history:[],steps:{}}
  const path=newPath(chapters,minutes,{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v})
  path.initialize(courses,user)
  return {courses,user,path}
}
test('15 chapters contain the original 49 lessons exactly once, expected order and 6 tickets',()=>{
  const {courses,path}=fresh()
  assert.equal(courses.length,15)
  assert.deepEqual(courses.flatMap(c=>c.lessons.map(l=>l.id)),numbers)
  assert.deepEqual(numbers.slice().sort((a,b)=>a-b),Array.from({length:49},(_,i)=>i+1))
  assert.equal(path.time(numbers),5298)
  assert.deepEqual([1,2,3,4,5,6].map(k=>path.forTicket(k).id),[2,3,4,10,6,15])
  assert.equal(path.number(44),30)
  assert.equal(path.number(49),49)
})
test('chapter transition follows the syllabus, not numeric IDs. Reopening retains position and no XP for self-check',()=>{
  const storage={}
  const {path,user}=fresh(storage)
  user.history.push(...[1,2,3,4].map(id=>({time:id,id})))
  path.sync()
  assert.equal(path.start().href,'#/lesson/11')
  user.last=35
  user.choices[35]='nnn'
  user.steps[35]=7
  path.sync()
  path.toggle(35)
  const again=fresh(storage)
  // Дорога остаётся на первом непройденном, а место в уроке 35 сохранено.
  assert.equal(again.path.start().href,'#/lesson/11')
  assert.equal(again.user.choices[35],'nnn')
  assert.equal(again.user.steps[35],7)
  assert.equal(again.path.checked(35),true)
  assert.equal(again.user.history.length,4)
  again.user.history=numbers.map(id=>({id,time:id}))
  again.path.sync()
  assert.equal(fresh(storage).path.start().finished,true)
})
test('damaged saves and unavailable storage do not break lessons',()=>{
  const {user}=fresh({'cyborg.linux.path.v1':JSON.stringify({last:100,history:[{id:7,time:1},{id:7,time:2},{id:77}],choices:{7:'HTML'}})})
  assert.equal(user.history.length,1)
  assert.equal(user.last,1)
  assert.equal(user.choices[7],undefined)
  const {path}=fresh(Object.freeze({}))
  assert.equal(path.saved(),false)
  path.toggle(3)
  assert.equal(path.checked(3),true)
})
test('standalone build keeps both blog blocks and the approved command corrections',()=>{
  const s=read('index.html')
  const data=JSON.parse(s.slice(s.indexOf('ox={"1":{"brief":')+3,s.indexOf(',Wn={name:')))
  assert.equal(Object.keys(data).length,49)
  for(const id of [4,16])assert.ok(data[id].brief.includes('blog_backup.tar.gz'))
  assert.ok(data[44].brief.includes('*/5 * * * * /usr/local/bin/server_check.sh'))
  assert.ok(data[49].brief.includes("PHP_SOCK=$(find /run/php -maxdepth 1 -type s -name 'php*-fpm.sock' -print -quit)"))
  assert.ok(!data[49].brief.split('20. Обнови')[0].includes('PHP_SOCK=$(ls'))
})
test('the PHP socket, SQL and privileged file writes in 49 are correct throughout the brief',()=>{
  const text=read('index.html')
  const b=JSON.parse(text.slice(text.indexOf('ox={"1":{"brief":')+3,text.indexOf(',Wn={name:')))['49'].brief
  assert.doesNotMatch(b,/COUNT\(\)|SELECT\s+FROM visitors|daymayr_db\. TO|PHP_SOCK=\$\(ls|sudo cat > |systemctl (status|is-active) php-fpm/)
  const task=b.split('## Что прислать')[0]
  assert.equal(task.match(/PHP_SOCK=\$\(find/g)?.length,3)
  assert.equal(task.match(/sudo tee .* >\/dev\/null <</g)?.length,3)
  assert.equal(task.match(/php8\.3-fpm/g)?.length,3)
  assert.equal(task.match(/COUNT\(\*\)/g)?.length,2)
})
test('карта до загрузки кабинета учитывает личный результат, исключает пример и неполные отчёты',()=>{
 const storage={'cyborg.linux.path.v1':JSON.stringify({history:[{id:1,time:1},{id:2,time:2}]})}
 const path=newPath(chapters,minutes,{getItem:k=>storage[k]},{3:6,4:5})
 const save=(part,id,p,t,overrides={})=>{
   storage['cyborg.linux.vbox.'+part+'.v1.'+id]=JSON.stringify({passed:p,total:t,time:100+id,example:false,...overrides})
 }
 for(const overrides of [{time:-1},{time:0},{time:1.5},{time:8640000000000000},{example:true},{example:null},{passed:5},{total:5,passed:5}]){
   save('last',3,6,6,overrides)
   assert.equal(path.start().href,'#/lesson/3')
 }
 save('last',3,6,6)
 assert.equal(path.start().href,'#/lesson/4')
 save('earned',3,6,6)
 save('last',3,2,6)
 save('last',4,5,5)
 assert.equal(path.start().href,'#/lesson/11')
 assert.equal(path.completedLessons().size,4)
 assert.equal(JSON.parse(storage['cyborg.linux.path.v1']).history.length,2)
})

test('a slower tab cannot shorten the same lesson, an explicit restart can',()=>{
  const storage={}
  const a=fresh(storage),b=fresh(storage)
  for(const [tab,n] of [[a,3],[b,1]]){
    tab.user.last=11
    tab.user.steps[11]=2*n
    tab.user.choices[11]='n'.repeat(n)
    tab.path.sync(11)
  }
  assert.equal(fresh(storage).user.choices[11],'nnn')
  assert.equal(fresh(storage).user.steps[11],6)
  b.path.restart(11)
  assert.equal(fresh(storage).user.choices[11],'')
  assert.equal(fresh(storage).user.steps[11],0)
})
test('кто учился по старому порядку, не проскакивает переставленные уроки',()=>{
  const old=[1,2,3,4,11,35,36,28,41,29,31,43,26,27,12,20,17,24,42,23,6,45,37,48,7,5,10,21,47,18,19,40,44]
  const next=(done,last)=>{const {path,user}=fresh();user.history=done.map(id=>({id,time:id}));user.last=last;user.choices[last]='n';path.sync();return [path.nextId(),path.after(last)]}
  const upto=id=>old.slice(0,old.indexOf(id)+1)
  assert.deepEqual(next(upto(6),6),[45,45])
  for(const id of [18,19,40])assert.deepEqual(next(upto(id),id),[44,44])
  assert.deepEqual(next([...upto(6),45],45),[37,37])
  assert.deepEqual(next([...upto(18),44],44),[19,19])
  // Начатый урок ждёт на своём месте, дорога ведёт к первому непройденному.
  const {path,user}=fresh();user.history=upto(23).map(id=>({id,time:id}));user.last=6;user.choices[6]='n';path.sync();assert.equal(path.nextId(),45)
  const done=[];for(const id of numbers){done.push(id);assert.equal(next(done,id)[1],numbers[done.length])}
})
