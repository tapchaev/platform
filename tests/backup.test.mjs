import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createBackup} from '../school/backup.mjs'
import {combine,openBase} from '../server/accounts.mjs'
import {createCourseOutcome} from '../server/course-outcome.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {chapters} from '../school/path.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {createLpicPractice,fullLpicBank} from '../school/review/lpic.mjs'

function memory(entries={}){
  const map=new Map(Object.entries(entries).map(([k,v])=>[k,JSON.stringify(v)]))
  return {map,get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem(k,v){map.set(k,v)},read:k=>JSON.parse(map.get(k)??'null')}
}
const order=chapters.flatMap(c=>c.ids),path='cyborg.linux.path.v1',net='cyborg.linux.net.v1',cases='cyborg.linux.investigations.v1'
const file=(data,extra)=>JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:5000,data,...extra})

test('В сводке, импорте и копии остаются только постоянные ID своего курса',()=>{
  const app='cyborg.linux.app.v1',store=memory(),backup=createBackup(store,order)
  const noisy={steps:{'00':1,'01':1,99:2,18:3,4:2},done:{'01':1,0:4,99:7,9:5,3:8},last:9}
  const read=backup.open(file({[app]:noisy,[net]:noisy}))
  assert.deepEqual(read.file,{lessons:0,net:2,app:1,works:0})
  assert.equal(backup.add(read),true)
  const saved=JSON.parse(backup.save()).data
  assert.deepEqual(saved[app],{steps:{},done:{3:8},last:0})
  assert.deepEqual(saved[net],{steps:{4:2},done:{3:8,9:5},last:9})
  for(const [key,catalog] of [[net,networks],[app,apps]]){
    const done=Object.fromEntries(Array.from({length:99},(_,i)=>[i+1,1000]))
    const raw=backup.open(file({[key]:{done}})).data.get(key)
    assert.deepEqual(Object.keys(raw.done).map(Number),catalog.map(l=>l.id).sort((a,b)=>a-b))
  }
})

test('a new browser receives the whole progress',()=>{
  const old=memory({[path]:{steps:{1:4},choices:{3:'nnn'},last:3,history:[{id:1,time:10},{id:2,time:20}]},[net]:{done:{1:30},steps:{2:3},last:2},
    'cyborg.linux.display.v1':{name:'Марат',hints:true},'cyborg.linux.vbox.earned.v1.3':{passed:6,total:6,time:9,example:false},'private.other':{secret:1}})
  const text=createBackup(old,order).save(5000),fresh=memory(),backup=createBackup(fresh,order)
  assert.equal(text.includes('secret'),false)
  const opened=backup.open(text)
  assert.deepEqual([opened.file,opened.here,opened.saved],[{lessons:2,net:1,app:0,works:1},{lessons:0,net:0,app:0,works:0},5000])
  assert.equal(backup.add(opened),true)
  assert.equal(fresh.read(path).last,3)
  assert.equal(fresh.read(path).choices[3],'nnn')
  assert.deepEqual(fresh.read(net),{steps:{2:3},done:{1:30},last:2})
  assert.equal(fresh.read('cyborg.linux.display.v1').name,'Марат')
  assert.equal(fresh.read('cyborg.linux.vbox.earned.v1.3').passed,6)
})
test('loading an older file never takes anything back',()=>{
  const store=memory({[path]:{steps:{},choices:{4:'nnnn'},last:4,history:[{id:1,time:10},{id:2,time:20},{id:3,time:30}]},[net]:{done:{1:1,2:2},steps:{3:4},last:3},'cyborg.linux.display.v1':{name:'Аня'}})
  const backup=createBackup(store,order)
  const opened=backup.open(file({[path]:{choices:{4:'n'},last:1,history:[{id:1,time:99},{id:11,time:40}]},[net]:{done:{1:9},steps:{3:1,2:5},last:1},'cyborg.linux.display.v1':{name:'Марат'}}))
  backup.add(opened)
  assert.deepEqual(store.read(path).history,[{id:1,time:10},{id:2,time:20},{id:3,time:30},{id:11,time:40}])
  assert.equal(store.read(path).choices[4],'nnnn');assert.equal(store.read(path).last,4)
  assert.deepEqual(store.read(net),{steps:{3:4},done:{1:1,2:2},last:3})
  assert.equal(store.read('cyborg.linux.display.v1').name,'Аня')
  const before=JSON.stringify([...store.map]);backup.add(opened);assert.equal(JSON.stringify([...store.map]),before)
})
test('foreign and damaged files are refused in plain words',()=>{
  const backup=createBackup(memory(),order)
  for(const text of ['','{','[]','null','{"app":"other","data":{}}',file(null),'x'.repeat(2e6+1),undefined])assert.match(backup.open(text).error,/не файл прогресса/)
  assert.match(backup.open(file({},{version:2})).error,/более новой/)
})
test('a file cannot smuggle unknown keys, prototypes or simulator text',()=>{
  const store=memory(),backup=createBackup(store,order)
  const evil=`{"app":"cyborg-obarg-progress","version":1,"saved":1,"data":{"__proto__":{"x":1},"cyborg.linux.theme.v1":"dark","evil":1,"${path}":{"steps":{"__proto__":{"y":1},"1":2},"history":[{"id":777,"time":1},{"id":1,"time":"1"}],"last":"<img>"},"${cases}":{"cases":[{"done":true,"tests":"<img onerror=1>"}]}}}`
  backup.add(backup.open(evil))
  assert.deepEqual([...store.map.keys()].sort(),[cases,path].sort())
  assert.equal(store.map.get(cases).includes('img'),false)
  assert.deepEqual(store.read(cases).medals,[true,false,false,false,false,false])
  assert.deepEqual(store.read(path).history,[]);assert.equal(store.read(path).last,undefined);assert.equal({}.y,undefined)
})
test('work inside the simulator stays when only its medals grow',()=>{
  const mine={index:2,cases:[1,2,3,4,5,6].map(n=>({n})),medals:[true]},store=memory({[cases]:mine}),backup=createBackup(store,order)
  backup.add(backup.open(file({[cases]:{medals:[false,true]}})))
  assert.deepEqual(store.read(cases).cases,mine.cases);assert.deepEqual(store.read(cases).medals.slice(0,3),[true,true,false])
})
test('a full storage is reported',()=>{
  const store=memory();store.setItem=()=>{throw Error('quota')}
  const backup=createBackup(store,order)
  assert.equal(backup.add(backup.open(file({[net]:{done:{1:1}}}))),false)
})
test('на двух устройствах остаётся последнее повторение, а не своё',()=>{
  const day=864e5,now=Date.UTC(2026,11,29),card='cyborg.linux.review.v1.x',lpic='cyborg.linux.lpic1.v1.101.62',last='cyborg.linux.vbox.last.v1.10'
  const meet=(key,mine,theirs)=>{
    const a=memory({[key]:mine}),b=memory({[key]:theirs}),A=createBackup(a,order),B=createBackup(b,order)
    A.add(A.open(B.save()));return a.read(key)
  }
  const old={seen:now-5*day,due:now-2*day,stage:1},fresh={seen:now,due:now+7*day,stage:2}
  assert.deepEqual(meet(card,old,fresh),fresh);assert.deepEqual(meet(card,fresh,old),fresh)
  // «Не помню» сегодня важнее, чем «помню» на прошлой неделе, хотя срок у неё ближе.
  const forgot={seen:now,due:now+6e5,stage:0},knew={seen:now-7*day,due:now+23*day,stage:3}
  assert.deepEqual(meet(card,knew,forgot),forgot)
  // Записи без отметки времени сравниваются по сроку.
  assert.deepEqual(meet(card,{due:now-2*day,stage:1},{due:now+7*day,stage:2}),{due:now+7*day,stage:2})
  assert.deepEqual(meet(lpic,{at:now-day,ok:true},{at:now,ok:false}),{at:now,ok:false})
  assert.deepEqual(meet(last,{passed:3,total:3,time:now,example:false},{passed:1,total:3,time:now-day,example:false}).passed,3)
  // Негодная запись не вытесняет хорошую, даже если называет себя самой новой.
  for(const bad of [{seen:now+day,due:'x',stage:1},{seen:now+day,due:now,stage:9},[],'x'])assert.deepEqual(meet(card,old,bad),old)
})
test('урок, начатый заново, не возвращается к старому месту с другого устройства',()=>{
  const far={steps:{3:9},choices:{3:'nnnnn'},history:[{id:3,time:5}],last:3},fresh={steps:{3:0},choices:{3:''},again:{3:900},history:[{id:3,time:5}],last:3}
  const meet=(mine,theirs)=>{const a=memory({[path]:mine}),A=createBackup(a,order);A.add(A.open(file({[path]:theirs})));return a.read(path)}
  for(const [mine,theirs] of [[far,fresh],[fresh,far]]){
    const got=meet(mine,theirs);assert.deepEqual([got.steps[3],got.choices[3],got.again,got.history.length],[0,'',{3:900},1])
  }
  // Дальше снова побеждает тот, кто ушёл дальше после нового начала.
  assert.equal(meet(fresh,{...fresh,choices:{3:'nn'}}).choices[3],'nn')
})

const last=id=>'cyborg.linux.vbox.last.v1.'+id,earned=id=>'cyborg.linux.vbox.earned.v1.'+id
const receipt=(total,time,extra)=>({total,passed:total,time,example:false,...extra})
test('Связанная Lab сохраняет старую попытку при импорте, а зачёт берёт только из подтверждений своего профиля',t=>{
  const pass=receipt(9,10),retry=receipt(10,20,{passed:8})
  const store=memory({[last(49)]:retry}),linked=createBackup(store,order,true)
  const old=linked.open(file({[last(49)]:pass,[path]:{history:[{id:1,time:8}]}}))
  assert.ok(linked.add(old))
  assert.equal(linked.news(old),false)
  const saved=combine(null,linked.save())
  const restored=linked.open(saved)
  assert.deepEqual(restored.data.get(earned(49)),pass)
  assert.deepEqual(restored.data.get(last(49)),retry)
  assert.deepEqual([restored.file.works,restored.here.works],[0,0])
  assert.equal(createBackup(memory(),order).open(saved).file.works,1)
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'tester',1,1),(2,'student',1,1)")
  for(const id of [1,2])db.prepare('INSERT INTO progress VALUES(?,1,1,?)').run(id,saved)
  const read=createCourseOutcome({db,readVerifiedWorks:id=>id===1?[3]:[]})
  assert.deepEqual(read(1).practice.ids,[3])
  assert.deepEqual(read(2).practice.ids,[])
  for(const id of [1,2])assert.deepEqual(read(id).linux.ids,[1])
})
test('зачёт только в last переживает более свежий пример или неудачу с любой стороны',()=>{
  for(const [id,total] of [[3,6],[4,5],[21,6],[35,5],[49,10]]){
    const pass=receipt(id===21||id===35||id===49?total-1:total,10)
    for(const newer of [receipt(total,20,{example:true}),receipt(total,20,{passed:id===49?8:total-1})]){
      for(const [mine,theirs] of [[pass,newer],[newer,pass]]){
        const store=memory({[last(id)]:mine}),backup=createBackup(store,order)
        const opened=backup.open(file({[last(id)]:theirs}))
        assert.ok(backup.news(opened))
        assert.ok(backup.add(opened))
        assert.deepEqual(store.read(earned(id)),pass)
        assert.deepEqual(store.read(last(id)),newer)
        assert.equal(backup.news(opened),false)
        assert.equal(backup.open(backup.save()).file.works,1)
        assert.equal(store.read(path),null)
      }
    }
  }
})
test('если для зачёта не хватило места, единственная успешная попытка остаётся в last',()=>{
  const pass=receipt(9,10),store=memory({[last(49)]:pass}),backup=createBackup(store,order)
  const write=store.setItem
  store.setItem=(key,value)=>{if(key===earned(49))throw Error('quota');write(key,value)}
  assert.equal(backup.add(backup.open(file({[last(49)]:receipt(10,20,{passed:8})}))),false)
  assert.deepEqual(store.read(last(49)),pass)
})
test('текущие условия важнее прежних, а прежние не заменяют текущие',()=>{
  for(const [id,total] of [[21,6],[35,5],[49,10]]){
    const old=receipt(total-1,9),current=receipt(total,12,{failed:[]})
    for(const [mine,theirs] of [[old,current],[current,old]]){
      const store=memory({[earned(id)]:mine}),backup=createBackup(store,order)
      backup.add(backup.open(file({[last(id)]:theirs})))
      assert.deepEqual(store.read(earned(id)),current)
    }
  }
})
test('47 работ из реального плана считаются по одному разу, только с полным результатом',()=>{
  const data={}
  for(const {id,checks} of lessons)data[last(id)]=receipt(Object.keys(checks).length,10)
  const store=memory(),backup=createBackup(store,order),opened=backup.open(file(data))
  assert.equal(opened.file.works,47)
  backup.add(opened)
  for(const {id} of lessons)assert.deepEqual(store.read(earned(id)),data[last(id)])
  assert.equal(backup.open(backup.save()).here.works,47)
})
test('ошибки для повторения остаются в последней попытке, зачёт сохраняет исходный результат',()=>{
  const [check]=Object.keys(lessons.find(l=>l.id===3).checks),pass=receipt(6,10)
  const store=memory({[last(3)]:pass}),backup=createBackup(store,order)
  for(const retry of [receipt(6,20,{passed:5,failed:[check],review:[check]}),receipt(6,30,{failed:[],review:[check]})]){
    backup.add(backup.open(file({[last(3)]:retry})))
    assert.deepEqual(store.read(last(3)),retry)
    assert.deepEqual(store.read(earned(3)),pass)
    assert.equal(backup.news(backup.open(backup.save())),false)
  }
})
test('пример, неполный или повреждённый результат не дают зачёт и не вытесняют старый',()=>{
  const attempts=[{example:true},{passed:5}]
  const bad=[{example:0},{example:undefined},{total:1,passed:1},{total:2,passed:2},
    {time:-1},{time:864e13},{failed:['dirs']},{failed:'dirs'},{passed:7},{total:0,passed:0},
    {total:{toString:0}},{passed:4,failed:['dirs','dirs']}]
  for(const patch of [...attempts,...bad]){
    const r=receipt(6,20,patch),data={[last(3)]:r,[earned(3)]:r,[last(1)]:r,[earned(999)]:r}
    const store=memory(),backup=createBackup(store,order),opened=backup.open(file(data))
    assert.equal(opened.file.works,0)
    backup.add(opened)
    assert.equal(store.read(earned(3)),null)
    assert.equal(store.read(earned(999)),null)
    assert.equal(store.read(earned(1)),null)
    assert.deepEqual(store.read(last(3)),attempts.includes(patch)?r:null)
    const pass=receipt(6,10),previous=memory({[last(3)]:pass}),copy=createBackup(previous,order)
    copy.add(copy.open(file(data)))
    assert.deepEqual(previous.read(earned(3))||previous.read(last(3)),pass)
  }
})

const first='cyborg.linux.first.v1'
const intro1=['hostname','whoami','pwd','hostname']
const intro2=['ls','cd sites','mkdir portfolio','cd portfolio','pwd','mkdir images','cd images','pwd']
const source=readFileSync(new URL('../school/first-login.js',import.meta.url),'utf8')
const chapter=Function('localStorage',source+'\nreturn createChapter')(memory())({createElement(){}},()=>[],{history:[]})
const embedded=Function('introChapter','return ('+createBackup.toString()+')')(chapter)

test('при переносе вводного урока сохраняется самая дальняя закладка, включая разминку',()=>{
  for(const make of [createBackup,embedded])for(const [id,near,far] of [
    [2,{commands:intro2.slice(0,1)},{commands:intro2.slice(0,7)}],
    [2,{commands:intro2.slice(0,3),warm:['ls']},{commands:intro2.slice(0,4)}],
    [1,{commands:intro1.slice(0,2),warm:['Whoami']},{commands:intro1.slice(0,2),warm:['Whoami','whoami']}]
  ]){
    const store=memory({[first]:{[id]:near}}),backup=make(store,order)
    const opened=backup.open(file({[first]:{[id]:far}}))
    assert.ok(backup.news(opened))
    assert.ok(backup.add(opened))
    assert.deepEqual(store.read(first)[id],far)
    assert.equal(backup.news(opened),false)
    assert.equal(backup.news(backup.open(file({[first]:{[id]:near}}))),false)
  }
})
test('встроенный курс сравнивает только принятые команды и разминки',()=>{
  const place={commands:intro1.slice(0,2),warm:['Whoami']}
  const backup=embedded(memory({[first]:{1:place}}),order)
  for(const other of [{commands:['hostname','whoami','ошибка']},{commands:place.commands,warm:['Whoami','ошибка']}])
    assert.equal(backup.news(backup.open(file({[first]:{1:other}}))),false)
})
test('явное начало маршрута сохраняется при переносе в пустой профиль и при добавлении зачёта',()=>{
  const start={last:4,place:4,route:'all'}
  for(const [mine,theirs] of [[{last:1},start],[start,{last:1,history:[{id:1,time:8}]}]]){
    const store=memory({[path]:mine}),backup=createBackup(store,order)
    const opened=backup.open(file({[path]:theirs}))
    assert.ok(backup.add(opened))
    assert.equal(store.read(path).place,4)
    assert.equal(backup.news(opened),false)
  }
})
test('предпросмотр учитывает старые вводные зачёты один раз, команды без подтверждения не считает',()=>{
  const book={1:{commands:[],passed:intro1,time:8},2:{commands:[],passed:intro2,time:12}}
  for(const make of [createBackup,embedded]){
    const store=memory({[first]:book,[path]:{history:[{id:1,time:8},{id:3,time:20}]}})
    const backup=make(store,order),opened=backup.open(file({[first]:book}))
    assert.deepEqual([opened.file.lessons,opened.here.lessons],[2,3])
    const raw={1:{commands:intro1},2:{commands:intro2,passed:intro2,time:0}}
    const empty=memory(),copy=make(empty,order),unconfirmed=copy.open(file({[first]:raw}))
    assert.equal(unconfirmed.file.lessons,0)
    assert.ok(copy.add(unconfirmed))
    assert.equal(empty.read(path),null)
    assert.equal(copy.open(copy.save()).file.lessons,0)
    assert.equal(store.read(path).history.length,2)
  }
})
test('две вводные работы объединяются отдельно, полная запись заменяет частичную в обе стороны',()=>{
  const one={commands:intro1,passed:intro1,time:8},two={commands:intro2,passed:intro2,time:12}
  const a={1:one,2:{commands:['ls']}},b={1:{commands:['hostname']},2:two}
  for(const [mine,theirs] of [[a,b],[b,a]]){
    const store=memory({[first]:mine}),backup=createBackup(store,order)
    const opened=backup.open(file({[first]:theirs}))
    assert.ok(backup.news(opened))
    backup.add(opened)
    assert.deepEqual(store.read(first),{1:one,2:two})
    assert.equal(backup.news(opened),false)
  }
})
test('явный повтор вводного урока сохраняет короткую позицию и прежнюю сдачу',()=>{
  const full={commands:intro1,passed:intro1,time:8},place={commands:intro1.slice(0,2),warm:['Whoami']}
  const a={[first]:{1:full},[path]:{history:[{id:1,time:8}]}}
  for(const make of [createBackup,embedded])for(const repeat of [place,{...full,...place}]){
    const b={[path]:{again:{1:50},last:1,steps:{1:0},choices:{1:''}},[first]:{1:repeat}}
    for(const [mine,theirs] of [[a,b],[b,a]]){
      const store=memory(mine),backup=make(store,order)
      const opened=backup.open(file(theirs))
      backup.add(opened)
      assert.deepEqual(store.read(first)[1],{...full,...place})
      assert.deepEqual(store.read(path).history,[{id:1,time:8}])
      assert.equal(backup.news(opened),false)
      const raw={[path]:{again:{1:50}},[first]:{1:{commands:intro1}}}
      assert.equal(backup.news(backup.open(file(raw))),false)
    }
  }
})
test('если оба устройства знают об одном повторе, завершение повтора доходит до второго',()=>{
  const full={commands:intro1,passed:intro1,time:8},again={again:{1:50},last:1}
  const partial={...full,commands:intro1.slice(0,2)}
  for(const [mine,theirs] of [[full,partial],[partial,full]]){
    const store=memory({[first]:{1:mine},[path]:again}),backup=createBackup(store,order)
    const opened=backup.open(file({[first]:{1:theirs},[path]:again}))
    backup.add(opened)
    assert.deepEqual(store.read(first)[1],full)
    assert.equal(backup.news(opened),false)
  }
})
test('повреждённое подтверждение вводного урока не заменяет место ученика',()=>{
  const one={commands:['hostname','whoami']}
  for(const passed of [true,'да',[],['hostname'],[1,2,3,4],Array(4).fill('hostname'),Array(13).fill('x')]){
    const store=memory({[first]:{1:one}}),backup=createBackup(store,order)
    backup.add(backup.open(file({[first]:{1:{commands:['hostname'],passed,time:9}}})))
    assert.deepEqual(store.read(first)[1],one)
  }
})
test('встроенный курс перепроверяет вводные уроки после переноса через учётную запись',()=>{
  const alternate=['uname -n','id -un','pwd -P','cat /etc/hostname']
  const partial={commands:['ls','cd sites']},store=memory({[first]:{2:partial}})
  const backup=embedded(store,order),account=createBackup(memory(),order)
  const record=commands=>({commands,passed:commands,time:10})
  const broken=intro2.map(c=>c==='cd sites'?'cd Sites':c)
  backup.add(backup.open(file({[first]:{2:record(broken)}})))
  assert.deepEqual(store.read(first)[2],partial)
  const done={1:record(alternate),2:record(intro2)}
  account.add(account.open(file({[first]:done})))
  const opened=backup.open(account.save())
  backup.add(opened)
  assert.deepEqual(store.read(first),done)
  assert.equal(backup.news(opened),false)
  assert.equal(store.read(path),null)
})
test('в файл и обратно проходят все реальные ключи LPIC, посторонние номера и битые ответы отбрасываются',()=>{
  const source=memory(),bank=createLpicPractice(fullLpicBank,source),history=order.map(id=>({id}))
  for(const [i,q] of bank.available(history,order).entries())bank.save(q,i%2===0,i+1)
  const target=memory(),backup=createBackup(target,order)
  const opened=backup.open(createBackup(source,order).save())
  assert.equal(opened.data.size,125)
  backup.add(opened)
  assert.deepEqual(target.map,source.map)
  const bad=Object.fromEntries(['101.0','101.66','102.61','103.1','101.1.1','101..1','x'].map(id=>[bank.prefix+id,{at:500,ok:true}]))
  bad[bank.prefix+'101.62']={at:600,ok:1}
  backup.add(backup.open(file(bad)))
  assert.deepEqual(target.map,source.map)
})
