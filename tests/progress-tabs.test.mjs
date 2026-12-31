import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,minutes,developer} from '../school/path.mjs'
import {createBackup} from '../school/backup.mjs'
import {createReviewBook} from '../school/review/book.mjs'
import {cards} from '../school/review/cards.mjs'

const source=name=>readFileSync(new URL('../school/'+name,import.meta.url),'utf8')
const create=Function('globalThis',source('progress.js')+'\nreturn createLinuxPath')
const createPlay=Function('globalThis','localStorage',source('play.js')+'\nreturn playBook')
const chapter=Function('localStorage',source('first-login.js')+'\nreturn createChapter')
const key='cyborg.linux.path.v1',first='cyborg.linux.first.v1',playKey='cyborg.linux.play.v3'
const order=chapters.flatMap(c=>c.ids),dev=developer.flatMap(c=>c.ids)
const ids=list=>list.map(x=>x.id)

// Each tab has its own profile. Writes are visible immediately, but the other
// tabs receive storage events only when we explicitly drain the queue.
function shared(initial={},talk=minutes){
  const data=new Map(Object.entries(initial).map(([k,v])=>[k,JSON.stringify(v)]))
  const listeners=new Set(),events=[]
  function open(){
    const handlers=[],receive=e=>handlers.forEach(fn=>fn(e))
    const store={
      get length(){return data.size},key:i=>[...data.keys()][i],
      getItem:k=>data.get(k)??null,
      removeItem:k=>store.setItem(k,null),
      setItem(k,value){
        const oldValue=store.getItem(k)
        if(oldValue===value)return
        if(value===null)data.delete(k);else data.set(k,value)
        for(const other of listeners)if(other!==receive)
          events.push(()=>{if(listeners.has(other))other({key:k,oldValue,newValue:value})})
      }
    }
    const scope={addEventListener(name,fn){
      if(name==='storage'){handlers.push(fn);listeners.add(receive)}
    }}
    const path=create(scope)(chapters,minutes,store,{},[],talk,dev)
    const play=createPlay(scope,store)
    const user={history:[],last:1,choices:{},steps:{}}
    function initialize(){
      chapter(store)({},null,user)
      const courses=[{lessons:order.map(id=>({id}))}]
      path.initialize(courses,user)
      return courses
    }
    return {path,play,user,store,initialize,close:()=>listeners.delete(receive)}
  }
  function drain(){
    let count=0
    while(events.length){
      assert.ok(++count<12,'вкладки не должны бесконечно переписывать историю')
      events.shift()()
    }
    return count
  }
  return {open,drain,saved:(k=key)=>JSON.parse(data.get(k)??'null')}
}

const lesson={run:true,start:{text:''},steps:[{},{},{}]}
const attempt=(n,text)=>({model:2,n,start:{text:'начало'},state:{text},log:[{at:'>',cmd:text,out:'ответ'}]})
function overlap(a,b,left,right){
  const write=a.store.setItem
  a.store.setItem=(k,v)=>{
    a.store.setItem=write
    b.play.save(15,right)
    write(k,v)
  }
  a.play.save(11,left)
}

test('записи разных уроков из одного снимка сохраняют оба состояния и историю команд',()=>{
  const left=attempt(1,'А'),right=attempt(2,'Б')
  for(const initial of [null,{15:null},{4:{n:3},15:attempt(2,'предыдущая строка')}]){
    const db=shared(initial?{[playKey]:initial}:{}),a=db.open(),b=db.open()
    overlap(a,b,left,right)
    assert.deepEqual(db.saved(playKey),initial)
    assert.deepEqual(db.saved(playKey+'.11'),left)
    assert.deepEqual(db.saved(playKey+'.15'),right)
    db.drain()
    a.close();b.close()
    const {play}=db.open()
    assert.deepEqual(play.read(11,lesson),left)
    assert.deepEqual(play.read(15,lesson),right)
  }
})

test('отложенные записи тренажёра не отменяют явный сброс урока',()=>{
  const initial={15:attempt(2,'до сброса')},left=attempt(1,'А')
  const db=shared({[playKey]:initial}),a=db.open(),b=db.open()
  assert.deepEqual(a.play.read(15,lesson),initial[15])
  overlap(a,b,left,null)
  db.drain()
  assert.deepEqual(a.play.read(11,lesson),left)
  assert.equal(a.play.read(15,lesson),null)
  b.play.save(15,attempt(1,'повтор'))
  b.play.save(15,null)
  a.play.save(11,attempt(1,'другая строка'))
  db.drain()
  assert.equal(a.play.read(15,lesson),null)
  overlap(a,b,attempt(2,'Б'),attempt(1,'новая попытка'))
  a.play.save(15,null)
  db.drain()
  assert.equal(b.play.read(15,lesson),null)
})

test('позднее событие не заменяет свежую строку и не возвращает данные стёртого профиля',()=>{
  for(const erase of [false,true]){
    const db=shared(),a=db.open(),b=db.open(),left=attempt(1,'А'),fresh=attempt(2,'заново')
    overlap(a,b,left,attempt(2,'Б'))
    if(erase){
      for(const key of [playKey,playKey+'.11',playKey+'.15'])a.store.removeItem(key)
      a.store.setItem('cyborg.forgotten','123')
      a.play.save(11,fresh)
    }else{
      a.play.save(15,fresh)
      b.play.save(15,attempt(1,'устаревшая строка'))
    }
    db.drain()
    assert.deepEqual(b.play.read(11,lesson),erase?fresh:left)
    assert.deepEqual(b.play.read(15,lesson),erase?null:fresh)
  }
})

test('в обеих вкладках время урока и главы учитывает только беседу при смене маршрута',()=>{
  const talk=Object.fromEntries(order.map(id=>[id,minutes[id]-1]))
  const db=shared({},talk),a=db.open(),b=db.open()
  const courses=[a.initialize(),b.initialize()]
  db.drain()
  a.path.setRoute('dev')
  db.drain()
  const id=dev[0],index=chapters.findIndex(c=>c.ids.includes(id)),group=chapters[index].ids
  for(const [i,{path}] of [a,b].entries()){
    assert.equal(path.mine().dev,true)
    assert.ok(path.place(id).endsWith(' · '+path.format(talk[id])))
    assert.equal(path.talkTime(group),path.time(group)-group.length)
    assert.equal(courses[i][index].about,path.format(path.talkTime(group)))
  }
})

test('две записи из одного снимка сохраняют оба зачёта после обновления обеих вкладок',()=>{
  const db=shared({[key]:{history:[{id:1,time:10}],route:'dev',checked:[4]}})
  const a=db.open(),b=db.open()
  a.initialize();b.initialize();db.drain()
  const book=createReviewBook(cards,b.store,()=>0)
  const deck=book.practice(b.path.results())
  const snapshot=db.saved(),write=a.store.setItem
  let beforeB,afterB
  a.user.history.push({id:11,time:30})
  a.user.last=11
  a.user.choices[11]='nn'
  a.store.setItem=(k,v)=>{
    // A has already read and serialized the old snapshot. B reads it too
    // and completes its write before A commits. No storage events yet.
    a.store.setItem=write
    beforeB=db.saved()
    b.user.history.push({id:15,time:20})
    b.user.last=15
    b.path.sync(15)
    afterB=db.saved()
    write(k,v)
  }
  a.path.sync(11)
  const last=db.saved()
  assert.deepEqual(beforeB,snapshot)
  assert.deepEqual(ids(afterB.history),[1,15])
  assert.deepEqual(ids(last.history),[1,11])
  const history=[{id:1,time:10},{id:15,time:20},{id:11,time:30}]
  const events=db.drain()
  assert.deepEqual(db.saved(),{...last,history})
  assert.equal(events,3) // Two original writes, one repair.
  for(const tab of [a,b])assert.deepEqual(tab.user.history,history)

  assert.deepEqual(ids(deck),['cmd-1','case-1'])
  assert.ok(book.rate(deck[0],true))
  const next=ids(book.practice(b.path.results(),ids(deck)))
  assert.ok(next.includes('cmd-11')&&next.includes('cmd-15'))
  db.drain()
  a.close();b.close()
  const c=db.open(),d=db.open()
  c.initialize();d.initialize();db.drain()
  for(const tab of [c,d]){
    assert.deepEqual(tab.user.history,history)
    assert.equal(tab.path.mine().dev,true)
    assert.equal(tab.path.checked(4),true)
  }
  const backup=createBackup(c.store,order),copy=shared().open()
  const restore=createBackup(copy.store,order)
  assert.ok(restore.add(restore.open(backup.save())))
  assert.deepEqual(copy.path.results(),history)
})

test('запаздывающее событие сохраняет зачёт уже закрытой вкладки только один раз',()=>{
  const db=shared(),a=db.open(),b=db.open()
  a.initialize();b.initialize();db.drain()
  const snapshot=db.saved()
  b.user.history.push({id:11,time:10},{id:15,time:20})
  b.path.sync()
  b.close()
  a.store.setItem(key,JSON.stringify({...snapshot,history:[{id:11,time:30}]}))
  db.drain()
  assert.deepEqual(db.saved().history,[{id:11,time:10},{id:15,time:20}])
  a.path.restart(11)
  assert.deepEqual(a.user.history,db.saved().history)
  assert.equal(a.user.history.length,2)
})

test('задержанные события не возвращают историю после стирания и создания пустого профиля',()=>{
  const db=shared({[key]:{history:[{id:11,time:10}]}}),a=db.open(),b=db.open()
  a.initialize();b.initialize();db.drain()
  b.path.toggle(11)
  b.store.removeItem(key)
  b.store.setItem('cyborg.forgotten','123')
  b.close()
  db.drain()
  assert.equal(db.saved(),null)
  db.open().initialize();db.drain()
  assert.deepEqual(db.saved().history,[])
})

test('при отказе хранилища зачёт остаётся в памяти и записывается после восстановления',()=>{
  const db=shared(),a=db.open()
  const {getItem,setItem}=a.store
  a.store.getItem=a.store.setItem=()=>{throw Error('denied')}
  assert.equal(a.path.mine().done,0)
  a.initialize()
  a.user.history.push({id:11,time:10})
  a.path.sync()
  assert.equal(a.path.saved(),false)
  assert.equal(a.path.mine().done,1)
  assert.equal(db.saved(),null)
  Object.assign(a.store,{getItem,setItem})
  a.path.sync()
  assert.equal(a.path.saved(),true)
  assert.deepEqual(db.saved().history,[{id:11,time:10}])
})

const one=['hostname','whoami','pwd','hostname']
const two=['ls','cd sites','mkdir portfolio','cd portfolio','pwd','mkdir images','cd images','pwd']
const record=(passed,time)=>({commands:[],passed,time})
test('только first.v1 для первых двух уроков даёт 49 из 49 и все главы ещё до React',()=>{
  const history=order.slice(2).map(id=>({id,time:id}))
  const db=shared({[key]:{history},[first]:{1:record(one,1),2:record(two,2)}})
  const {path,user,initialize}=db.open()
  function verify(){
    assert.equal(path.start().finished,true)
    assert.equal(path.mine().text,'49 из 49')
    assert.equal(path.nextId(),undefined)
    const done=path.completedLessons()
    assert.equal(chapters.filter(c=>c.ids.every(id=>done.has(id))).length,15)
    assert.deepEqual(path.results().slice(0,2),[{id:1,time:1},{id:2,time:2}])
  }
  verify()
  assert.deepEqual(db.saved(),{history})
  initialize()
  verify()
  assert.equal(user.history.length,49)
})

test('битые даты, флаги, чужие и незавершённые ответы не дают зачёта',()=>{
  for(const [a,b,time=1] of [
    [true,[]],[one.slice(0,3),two.slice(0,7)],[Array(4).fill('pwd'),two.map(x=>x.replace('images','wrong'))],
    [two,one],[one,two,0],[one,two,'1'],[one,two,864e13]
  ]){
    const history=[null,{id:3},{id:'4',time:4},{id:5,time:-1},{id:6,time:0.5},{id:7,time:864e13},{id:99,time:9}]
    const {path,user,initialize}=shared({[key]:{history},[first]:{1:record(a,time),2:record(b,time)}}).open()
    assert.equal(path.start().href,'#/lesson/1')
    assert.equal(path.mine().done,0)
    initialize()
    assert.equal(path.start().href,'#/lesson/1')
    assert.deepEqual(user.history,[])
  }
})

test('до загрузки курса варианты ответов проверяются так же, как при восстановлении вводных уроков',()=>{
  const {passed}=chapter({getItem:()=>null})({},null,{history:[]})
  const variants=[
    [1,['uname -n','id -un','pwd -L','cat /etc/hostname']],
    [2,['ls -la ~','cd "sites"',"mkdir 'catalog'",'cd ./catalog','pwd','mkdir -p images/.','ls','cd ./images/','pwd -P']],
    [2,['ls','cd ~/sites','mkdir catalog','cd /home/student/sites/catalog','pwd','mkdir images','cd images','pwd']]
  ]
  for(const [id,answers] of variants){
    assert.ok(passed(id,answers))
    for(const attempt of [answers,...answers.map((_,i)=>answers.with(i,'ошибка'))]){
      const {path}=shared({[first]:{[id]:record(attempt,10)}}).open()
      assert.equal(path.completedLessons().has(id),passed(id,attempt),attempt.join(', '))
    }
  }
})
