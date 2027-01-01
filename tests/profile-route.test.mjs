import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,minutes,developer} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'

// Render the component tree without a browser, real storage or a server.
const source=file=>readFileSync(new URL('../school/'+file,import.meta.url),'utf8')
const createPath=Function(source('progress.js')+'\nreturn createLinuxPath')()
const ui=source('strict/catalog.js')+'\n'+source('cabinet/ui.js')
const React={
  Fragment:'fragment',
  createElement(type,props,...children){
    return typeof type==='function'?type({...props,children}):{type,props:props||{},children}
  },
  useState:init=>[typeof init==='function'?init():init],useRef:current=>({current}),useEffect(){},useLayoutEffect(){}
}
const nodes=tree=>tree?.children?[tree,...tree.children.flatMap(nodes)]:[]
const text=tree=>tree?.children?tree.children.map(text).join(' '):typeof tree==='string'||typeof tree==='number'?String(tree):''
const links=tree=>nodes(tree).filter(x=>x.type==='a')
const rows=tree=>nodes(tree).filter(x=>x.props.className==='co-line')
const row=(tree,id)=>rows(tree).find(x=>x.props['data-id']===id)
const meter=tree=>nodes(tree).find(x=>x.type==='progress'&&x.props['aria-label']==='Работы на сервере').props
const order=chapters.flatMap(c=>c.ids)
const courses=chapters.map(c=>({...c,lessons:c.ids.map(id=>({id,title:courseTitles[id]}))}))
const work=order.slice(2).map(id=>practiceTask({id,checks:{}}))
const label={train:'Тренировка',exam:'Зачёт',project:'Этап проекта'}
const success={train:'Тренировка пройдена',exam:'Зачёт сдан',project:'Этап пройден'}
const groups=Object.keys(label).map(kind=>({kind,title:label[kind],tasks:work.filter(t=>t.kind===kind)}))
const kind=id=>work.find(t=>t.id===id)?.kind
const href=id=>'#/lesson/'+id+'?lab=1'

function model(history=[],receipts=[],route='all',workHref=href,apps=0){
  const saved=JSON.stringify({history:history.map((id,i)=>({id,time:i+1})),route})
  const store={getItem:key=>key==='cyborg.linux.path.v1'?saved:null,setItem:()=>assert.fail('write to progress')}
  const path=createPath(chapters,minutes,store,{},[],minutes,developer.flatMap(p=>p.ids))
  const credited=id=>receipts.includes(id)
  path.usePractice(id=>credited(id)?100:0)
  const done=path.completedLessons(),next=path.nextId(),active=path.chapterOf(next)||chapters.at(-1)
  let params
  const effects=[]
  const env={
    schoolPath:path,courseTitles,e0:courses,Ea:()=>({choices:{}}),Wn:{steps:{}},localStorage:store,
    lessonAliases:new Map(),ox:Object.fromEntries(order.map(id=>[id,{}])),
    requestAnimationFrame:callback=>callback(),
    courseLab:{groups,kind,credited,finished:credited,supports:id=>!!kind(id),served:()=>receipts.length,
      href:workHref,info:id=>kind(id)&&{label:label[kind(id)],success:success[kind(id)]},
      matches:(id,q)=>courseTitles[id].toLowerCase().includes(q),total:list=>list.filter(t=>credited(t.id)).length,useReceipt(){}},
    courseNavigation:{params:()=>params,program:()=>'#/courses',useRoute(){}},yn:()=>({search:String(params)}),
    netUI:{passed:()=>false,count:()=>0,total:3},appUI:{count:()=>apps,total:3},
    strictUI:{title:id=>courseTitles[id],goal:()=>''},
    shopUI:{useRefresh(){}},reviewUI:{useRefresh(){},plan:()=>({unlocked:[]}),exam:()=>null},
    accountUI:{use:()=>({})},viewSettings:{values:()=>({})}
  }
  const {createCatalog,createCabinet}=Function(...Object.keys(env),ui+'\nreturn {createCatalog,createCabinet}')(...Object.values(env))
  const options={scene:()=>'',plural:(_,one)=>one,freeTasks:[],outcome:c=>c.result,developer}
  const {Catalog}=createCatalog({...React,useLayoutEffect:f=>effects.push(f)},path,()=>null,options)
  const topics={read:()=>[{id:1,x:1,y:1,is:'here',ids:[],cards:[],missed:[]}]}
  const {Cabinet}=createCabinet(React,path,topics,options)
  return {
    profile:()=>Cabinet({}),effects,
    catalog(query='',chapter){
      effects.length=0
      params=new URLSearchParams(query)
      return Catalog({courses,done:id=>done.has(id),choices:{},active,c:chapter||active,
        mode:chapter?'chapter':'courses',heroId:next||order.at(-1),tasks:[]})
    }
  }
}

test('Переход из профиля прокручивает к списку работ, обычный курс остаётся на месте',()=>{
  const {catalog,profile,effects}=model([1,2,3,4])
  const link=links(profile()).find(a=>text(a)==='Работы на сервере')
  const targets=[]
  for(const query of ['',link.props.href.split('?')[1]]){
    const page=catalog(query),input=nodes(page).find(x=>x.type==='input')
    input.props.ref.current={closest:selector=>({scrollIntoView:()=>targets.push(selector)})}
    for(const effect of effects)effect()
    assert.deepEqual(targets,query?['.co-tools']:[])
  }
})

test('После уроков 1–4 обе работы доступны прямо из «Моего прогресса»',()=>{
  const {profile,catalog}=model([1,2,3,4])
  const page=profile(),list=catalog('kind=left')
  assert.match(text(page),/Бесплатный модуль/)
  assert.deepEqual([meter(page).value,meter(page).max],[0,2])
  assert.ok(links(page).some(a=>a.props.href==='#/courses?kind=left'))
  for(const [id,status] of [[3,'Тренировка ещё не пройдена'],[4,'Зачёт ещё не сдан']]){
    const direct=links(page).find(a=>a.props.href===href(id))
    assert.ok(text(direct).includes(status)&&text(direct).includes(courseTitles[id]))
    const item=row(list,id),[title,talk]=links(item)
    assert.equal(item.props['data-done'],false)
    assert.equal(title.props.href,href(id))
    assert.ok(text(title).includes(courseTitles[id])&&text(title).includes(status))
    assert.equal(talk.props.href,'#/lesson/'+id)
    assert.match(text(talk),/Разбор/)
  }
  assert.doesNotMatch(text(list),/Пройдена|\+ сервер/)
  assert.match(text(row(list,11)),/Тренировка на сервере/)
})

test('Начало с приложения тоже открывает его счётчик без прежней истории Linux',()=>{
  const page=model([],[],'all',href,1).profile()
  assert.match(text(page),/Весь курс/)
  const app=nodes(page).find(x=>x.type==='progress'&&x.props['aria-label']==='Своё приложение')
  assert.deepEqual([app?.props.value,app?.props.max],[1,3])
})

test('Обычный каталог, глава и поиск сохраняют разбор, серверные фильтры открывают работу',()=>{
  const direct=id=>'#/lesson/'+id+'?lab=1&from=model'
  const {catalog,profile}=model([1,2,3,4],[],'all',direct)
  assert.ok(links(profile()).some(a=>a.props.href===direct(4)))
  for(const page of [catalog('',chapters[0]),catalog('q=4'),catalog('q=Сборка каталога'),model([1,2,4],[],'all',direct).catalog()]){
    const [title,work]=links(row(page,4))
    assert.equal(title.props.href,'#/lesson/4')
    assert.equal(work.props.href,direct(4))
    assert.match(text(work),/Зачёт ещё не сдан/)
  }
  for(const query of ['kind=left','kind=exam','kind=left&q=4','kind=exam&q=4','kind=left&q=Сборка каталога']){
    assert.equal(links(row(catalog(query),4))[0].props.href,direct(4))
  }
})

test('Сдача убирает ссылку из оставшихся работ, будущий урок не помечается несданным',()=>{
  const {catalog,profile}=model([1,2,3],[4])
  assert.doesNotMatch(text(profile()),/Зачёт ещё не сдан/)
  assert.equal(row(catalog('kind=left'),4),undefined)
  assert.match(text(row(catalog('kind=exam'),4)),/Зачёт сдан/)
  assert.doesNotMatch(text(model([1,2]).profile()),/ещё не/)
  assert.doesNotMatch(text(row(model().catalog('kind=left'),4)),/ещё не/)
})

test('Полный профиль сохраняет порядок, номер урока и исходный ID при неполной сдаче',()=>{
  const remaining=[45,6,49],passed=work.map(t=>t.id).filter(id=>!remaining.includes(id))
  for(const route of ['all','dev']){
    const {catalog,profile}=model(order,passed,route,href,2)
    const page=profile(),list=catalog('kind=left')
    assert.match(text(page),/Весь курс/)
    const app=nodes(page).find(x=>x.type==='progress'&&x.props['aria-label']==='Своё приложение')
    assert.deepEqual([app?.props.value,app?.props.max],[2,3])
    assert.ok(links(page).some(a=>a.props.href==='#/dev'&&text(a)==='Своё приложение'))
    assert.deepEqual([meter(page).value,meter(page).max],[passed.length,work.length])
    assert.deepEqual(rows(list).map(r=>r.props['data-id']),remaining)
    assert.match(text(links(page).find(a=>a.props.href===href(45))),/Урок 21\. Диагностируем сеть/)
    assert.match(text(row(list,6)),/Этап проекта ещё не сдан/)
    assert.equal(links(row(list,49))[0].props.href,href(49))
    assert.equal(links(row(catalog('q=21'),45))[0].props.href,'#/lesson/45')
  }
})

test('Все разборы без сдач и все сданные работы дают разные списки',()=>{
  const pending=model(order),full=model(order,work.map(t=>t.id))
  assert.equal(links(pending.profile()).filter(a=>a.props.href.includes('?lab=1')).length,3)
  const list=rows(pending.catalog('kind=left'))
  assert.deepEqual(list.map(r=>r.props['data-id']),order.slice(2))
  for(const item of list){
    const id=item.props['data-id']
    assert.deepEqual(links(item).map(a=>a.props.href),[href(id),'#/lesson/'+id])
  }
  assert.doesNotMatch(text(full.profile()),/ещё не/)
  assert.match(text(full.catalog('kind=left')),/На сервере сделано всё/)
  assert.equal(rows(full.catalog('kind=left')).length,0)
  assert.ok(rows(full.catalog('kind=project')).every(r=>r.props['data-done']))
})
