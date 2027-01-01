import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,readdirSync} from 'node:fs'
import {chapters,minutes} from '../school/path.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const createPath=new Function(read('school/progress.js')+'\nreturn createLinuxPath')()
const order=chapters.flatMap(c=>c.ids)
function path(ids){
  const m=new Map([['cyborg.linux.path.v1',JSON.stringify({history:ids.map((id,i)=>({id,time:i+1}))})]])
  return createPath(chapters,minutes,{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)})
}
test('«Дальше» ведёт к следующему непройденному уроку',()=>{
  assert.equal(path([1]).after(1),2)
  // The lesson being finished is not in the history yet.
  assert.equal(path([1,2]).after(3),4)
  // Finished ones are skipped, then the gap behind is offered.
  assert.equal(path(order.slice(0,16)).after(4),order[16])
  assert.equal(path(order.slice(1)).after(order.at(-1)),1)
  assert.equal(path(order).after(order.at(-1)),undefined)
})
test('старые адреса ведут на одну страницу курса или сервера',()=>{
  const source=read('school/strict/navigation.js'),from=source.indexOf('function retired'),to=source.indexOf('function Keeper')
  const retired=new Function('path',source.slice(from,to)+'\nreturn retired')({chapters})
  const at=(pathname,query='')=>retired(pathname,new URLSearchParams(query))
  assert.equal(at('/courses'),'')
  assert.equal(at('/lab'),'')
  assert.equal(at('/lab','lesson=4'),'')
  assert.equal(at('/courses','tab=plan'),'#/courses')
  assert.equal(at('/courses','tab=debt'),'#/courses?kind=left')
  assert.equal(at('/lab','kind=exam'),'#/courses?kind=exam')
  assert.equal(at('/lab','chapter=5'),'#/courses/5')
  assert.equal(at('/lesson/3','setup=1'),'#/lab?lesson=3')
  assert.equal(at('/','laboratory=1'),'#/lab')
})
test('у сервера ученика одно имя',()=>{
  const files=dir=>readdirSync(new URL('../'+dir,import.meta.url),{withFileTypes:true}).flatMap(e=>
    e.isDirectory()?files(dir+e.name+'/'):/\.(js|mjs|html|swift)$/.test(e.name)?[dir+e.name]:[])
  for(const name of ['school/','lab/pilot/','lab/mac/'].flatMap(files))
    assert.doesNotMatch(read(name),/Мо(я|ей|ю) лаборатори/,name)
})
test('ошибка в команде объясняется по буквам',()=>{
  const source=read('school/first-login.js'),from=source.indexOf('const known='),to=source.indexOf('function attempt')
  const slip=new Function(source.slice(from,to)+'\nreturn slip')()
  assert.match(slip('рщыетфьу',1),/раскладка/)
  assert.match(slip('Hostname',1),/маленькие/)
  assert.match(slip('host name',1),/слитно/)
  assert.match(slip('hostnme',1),/опечатку/)
  assert.match(slip('cdsites',2),/пробел/)
  assert.equal(slip('cd sites',2),'')
  assert.equal(slip('whoami',1),'')
})
test('вторая половина двойного щелчка не нажимает то, что появилось на том же месте',()=>{
  const source=read('school/strict/navigation.js'),from=source.indexOf('let last={}'),to=source.indexOf('function capture')
  const settle=new Function(source.slice(from,to)+'\nreturn settle')()
  const button=text=>({textContent:text,closest(){return this}})
  const click=(target,timeStamp,more)=>{
    let stopped=false
    settle({detail:1,clientX:50,clientY:50,target,timeStamp,preventDefault(){stopped=true},stopImmediatePropagation(){},...more})
    return stopped
  }
  const done=button('Завершить разбор'),next=button('Дальше')
  assert.equal(click(done,1000),false)
  assert.equal(click(next,1120),true)
  assert.equal(click(next,1180),true)
  assert.equal(click(next,2000),false)
  assert.equal(click(done,2100,{clientX:300}),false)
  // The same button may be pressed as fast as one likes, the keyboard is never held back.
  assert.equal(click(done,2200,{clientX:300}),false)
  assert.equal(click(next,2250,{detail:0}),false)
  assert.equal(click(done,2300),false)
  assert.equal(click(done,2310,{type:'input'}),false)
  assert.equal(click(next,2390),false)
  // Firefox sends detail=1 and pointerId=-1 on consecutive Enter presses.
  const key={detail:1,pointerId:-1,clientX:0,clientY:0}
  assert.equal(click(done,2500,key),false)
  assert.equal(click(next,2510,key),false)
  assert.equal(click(done,2520,{...key,pointerId:1}),false)
  assert.equal(click(next,2530,{...key,pointerId:1}),true)
  const copy1=button('Копировать'),copy2=button('Копировать')
  copy1.isConnected=true
  assert.equal(click(copy1,3000,{pageY:300}),false)
  assert.equal(click(copy2,3050,{pageY:800}),false)
  copy2.isConnected=false
  assert.equal(click(next,3080,{pageY:1400}),true)
  const support=button('Поддержка')
  support.matches=selector=>selector.includes('.ob-order a')
  assert.equal(click(support,3090),false)
  assert.equal(click(done,3100),true)
  assert.equal(click(next,3130,{type:'keydown'}),false)
  assert.equal(click(done,3140),false)
})
test('запрещённое хранилище не мешает открыть курс',()=>{
  const source=read('build.mjs'),from=source.indexOf('const siteStore={'),to=source.indexOf('\n}\n',from)+2
  const store=new Function('window','with(window){'+source.slice(from,to).replace('const siteStore','var siteStore')+';return siteStore}')
  const denied=store(Object.defineProperty({},'localStorage',{get(){throw Error('denied')}}))
  assert.equal(denied.getItem('a'),null)
  assert.equal(denied.length,0)
  assert.throws(()=>denied.setItem('a','1'))
  // Everything that reads while the course starts goes through the guarded store.
  assert.doesNotMatch(source,/\)\(localStorage|,localStorage\)|=localStorage\.getItem\(draftKey/)
})
test('пройденные раньше уроки 1 и 2 остаются пройденными, разминка их не меняет',()=>{
  const source=read('school/first-login.js')
  const {passed}=new Function('localStorage',source+'\nreturn createChapter')({getItem:()=>null,setItem(){}})({createElement(){}},()=>[],{history:[]})
  assert.ok(passed(1,['hostname','whoami','pwd','hostname']))
  assert.ok(passed(2,['ls','cd sites','mkdir portfolio','cd portfolio','pwd','mkdir images','cd images','pwd']))
  assert.ok(!passed(1,['salam','hostname']))
  const from=source.indexOf('const units='),to=source.indexOf('// What the terminal itself')
  const units=new Function("const sites='',project='';"+source.slice(from,to)+'return units')()
  const warm=units.flatMap(u=>u.steps.flatMap(step=>step[6]?.before||[]))
  for(const {say,type} of warm)assert.ok(say&&type)
  // A real mistake in both lessons.
  for(const u of units){
    const all=u.steps.flatMap(step=>step[6]?.before||[])
    assert.ok(all.some(x=>/not found|No such/.test(x.out)),u.title)
  }
})
