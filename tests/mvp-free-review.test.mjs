import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {freeReview} from '../school/review/free.mjs'
import {cards} from '../school/review/cards.mjs'
import {netCards} from '../school/net/cards.mjs'
import {appCards} from '../school/app/cards.mjs'
import {fullLpicBank,createLpicPractice} from '../school/review/lpic.mjs'
import {createReviewBook} from '../school/review/book.mjs'
import {createBackup} from '../school/backup.mjs'
import {topics,createTopicMap} from '../school/cabinet/topics.mjs'
import {chapters} from '../school/path.mjs'

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const opened=[1,2,3,4,'net-1','net-2','net-3']
const free=freeReview(file),bank=[...cards,...netCards,...appCards]
const order=chapters.flatMap(t=>t.ids),topicMap=createTopicMap(topics,chapters)
const plain=x=>JSON.parse(JSON.stringify(x))
test('Бесплатное повторение · только карточки семи уроков, без банка экзамена и кода собеседования',()=>{
  assert.deepEqual(free.cards,bank.filter(c=>opened.includes(c.lesson)))
  assert.deepEqual([...new Set(free.cards.map(c=>c.lesson))],opened)
  assert.equal(new Set(free.cards.map(c=>c.id)).size,11)
  const bundle=[free.source,free.cabinet,free.catalog,JSON.stringify(free.cards)].join('\n')
  for(const item of [...bank.filter(c=>!opened.includes(c.lesson)),...fullLpicBank]){
    assert.ok(!bundle.includes(item.question),item.id)
    if(item.why&&!free.cards.some(c=>c.why===item.why))assert.ok(!bundle.includes(item.why),item.id)
  }
  assert.doesNotMatch(bundle,/createInterview|createLpicUI|createLpicPractice|Собеседование с Асланом/)
  assert.ok(free.source.includes(file('school/review/quiz.js')))
  assert.ok(free.cabinet.includes('Повторение'))
  assert.ok(free.catalog.includes('Повторение'))
})

// Tiny React adapter. A round receives real cards and uses the standard quiz and review store.
function preview(ids=opened,search=''){
  const values=new Map(),storage={
    get length(){return values.size},key:i=>[...values.keys()][i],
    getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)
  }
  const P={Fragment:'fragment',createElement:(type,props,...children)=>({type,props:{...props,children}}),
    useState:first=>[typeof first==='function'?first():first,()=>{}],useRef:()=>({}),
    useReducer:()=>[0,()=>{}],useEffect:()=>{},useLayoutEffect:()=>{}}
  const reviewBook=createReviewBook(free.cards,storage,()=>0.3)
  const events=[],history=()=>ids.map(id=>({id}))
  const scope={P,schoolPath:{results:()=>history().filter(q=>typeof q.id==='number'),number:id=>order.indexOf(id)+1},
    topicMap,reviewBook,netUI:{learned:()=>history().filter(q=>q.id?.startsWith?.('net-')),key:'net'},
    checkoutUI:{Locked:'locked'},window:{dispatchEvent:event=>events.push(event.type)},URLSearchParams,Event,yn:()=>({search})}
  const ui=runInNewContext(free.source+'\n;reviewUI',scope)
  return {ui,scope,storage,values,events,reviewBook}
}
const expand=x=>typeof x?.type==='function'?x.type(x.props):x
function find(tree,ok){
  if(!tree||typeof tree!=='object')return
  if(ok(tree))return tree
  if(typeof tree.type==='function')return find(expand(tree),ok)
  for(const child of tree.props?.children||[]){
    const match=find(child,ok)
    if(match)return match
  }
}
function round(tree){return find(tree,q=>Array.isArray(q.props?.deck))}
test('Бесплатное повторение · вопросы конца урока по Linux и сетям без посторонних ответов',()=>{
  for(const id of opened){
    const {ui}=preview([])
    const {deck}=round(ui.AtFinish({id})).props
    assert.deepEqual(plain(deck.map(c=>c.id)),free.cards.filter(c=>c.lesson===id).map(c=>c.id))
  }
  const {ui}=preview([...opened,11,49,'net-15','app-1'])
  assert.deepEqual(ui.plan().unlocked.map(c=>c.id),free.cards.map(c=>c.id))
  for(const id of [11,49,'net-4','app-3'])assert.equal(ui.AtFinish({id}),null)
  assert.equal(ui.exam(),null)
  assert.equal(ui.GraduateEntry(),null)
})
test('Бесплатное повторение · прямые ссылки на экзамен, интервью и платную тему ведут к условиям доступа',()=>{
  for(const search of ['?mode=interview','?mode=lpic1','?mode=lpic1&exam=101&retry=1','?exam=102','?topic=app','?topic=rights','?topic=missing']){
    const {ui}=preview([...opened,49,'app-2'],search)
    const page=ui.Page(),locked=find(page,x=>x.type==='locked')
    assert.equal(locked?.props.section,'review',search)
    const topic=topicMap.find(new URLSearchParams(search).get('topic'))
    assert.equal(locked.props.next,search.startsWith('?mode=lpic1')?'/review?mode=lpic1':topic?'/review?topic='+topic.id:'/review')
    assert.equal(round(page),undefined)
  }
  for(const query of ['','?topic=files','?topic=net']){
    const {ui}=preview([],query),page=ui.Page()
    assert.equal(round(page),undefined)
    assert.ok(find(page,e=>e.props.href===(query.includes('net')?'#/net/1':'#/lesson/1')),query)
  }
})
test('Бесплатное повторение · ответ из штатного вопроса сохраняет срок, закрытые карточки и LPIC на месте',()=>{
  const {ui,scope,values,storage,events,reviewBook}=preview([...opened,'app-3','net-4',49],'?topic=net')
  const exam='cyborg.linux.lpic1.v1.101.1'
  const previous=bank.filter(c=>!opened.includes(c.lesson)).map(c=>[reviewBook.prefix+c.id,JSON.stringify({seen:14,due:99,stage:2})])
  previous.push([exam,JSON.stringify({ok:true,at:17})])
  for(const [k,v] of previous)storage.setItem(k,v)
  const page=ui.Page(),session=round(page)
  assert.equal(session.props.deck.length,5)
  assert.ok(session.props.deck.every(c=>c.lesson.startsWith('net-')))
  const card=session.props.deck[0]
  const buttons=find(expand(expand(session)),x=>x.props?.className==='qz-options')
  const answer=buttons.props.children[0].props.children[0]
  answer.props.onClick()
  const key=reviewBook.prefix+card.id
  assert.ok(values.has(key))
  assert.deepEqual(events,['cyborg:review-rate'])
  const first=values.get(key)
  session.props.save(card,false)
  assert.equal(values.get(key),first)
  scope.yn=()=>({search:'?topic=files'})
  assert.ok(round(ui.Page()).props.deck.every(c=>typeof c.lesson==='number'))
  const saved=JSON.parse(createBackup(storage,order).save()).data
  for(const [k,v] of previous){assert.equal(storage.getItem(k),v);assert.deepEqual(saved[k],JSON.parse(v))}
})
test('Бесплатное повторение · пустой набор вопросов не даёт оценку знания закрытой темы',()=>{
  const {ui,reviewBook,storage}=preview([...order,'net-1','net-3'])
  for(const q of free.cards)storage.setItem(reviewBook.prefix+q.id,JSON.stringify({seen:14,due:99,stage:2}))
  const raw=topicMap.read(new Set(order),null,ui.plan())
  const visible=ui.visibleTopics(raw)
  assert.ok(raw.filter(t=>t.x).every(t=>t.is==='know'))
  assert.ok(visible.filter(t=>t.x).every(t=>t.is==='passed'))
  assert.ok(visible.some(t=>t.id==='files'&&t.cards.length>0))
  assert.ok(visible.some(t=>t.id==='rights'&&t.cards.length===0))
  const missed=ui.plan().unlocked.find(c=>c.id==='case-1')
  reviewBook.rate(missed,false)
  const retry=ui.visibleTopics(topicMap.read(new Set(order),null,ui.plan()))
  assert.equal(retry.find(t=>t.id==='files').is,'weak')
  assert.equal(retry.find(t=>t.id==='files').missed[0].id,'case-1')
  assert.doesNotThrow(()=>runInNewContext(free.cabinet+'\n'+free.catalog))
  assert.match(free.catalog,/ox\[l\.id\]\?\.project/)
})

function cabinet(ids,next,completed=[]){
  const {scope,values,storage}=preview(ids)
  const linux=ids.filter(id=>typeof id==='number'),allNet=ids.filter(id=>typeof id==='string'&&id.startsWith('net-'))
  const paidRecord='cyborg.linux.review.v1.case-49',record=JSON.stringify({seen:14,due:99,stage:2})
  storage.setItem(paidRecord,record)
  Object.assign(scope.schoolPath,{order,chapters,appAfter:()=>null,nextId:()=>next,solved:()=>true,firstStarted:()=>false,
    completedLessons:()=>new Set(linux),mine:()=>({}),label:id=>String(id),
    chapterOf:id=>chapters.find(c=>c.ids.includes(id))})
  Object.assign(scope.netUI,{passed:id=>allNet.includes('net-'+id),count:()=>allNet.length,total:15})
  Object.assign(scope,{e0:[],Ea:()=>({choices:{}}),Wn:{steps:{}},courseTitles:{1:'Вход',4:'Урок',11:'Пятый'},
    accountUI:{Status:()=>null,use:()=>({})},viewSettings:{values:()=>({})},shopUI:{useRefresh:()=>{}},
    courseLab:{useReceipt:()=>{},supports:id=>id>=3,finished:id=>completed.includes(id),kind:id=>id===3?'train':'exam',
      href:id=>'#/lab?lesson='+id,served:()=>completed.length},plural:(n,s)=>s})
  const root=runInNewContext(free.cabinet+'\n'+free.catalog+
    '\n;createCabinet(P,schoolPath,topicMap,{plural,Thought:"thought",freeTasks:[]}).Cabinet({})',scope)
  const elements=[],text=[]
  function walk(node){
    if(typeof node==='string'){text.push(node);return}
    if(!node||typeof node!=='object')return
    if(typeof node.type==='function')return walk(expand(node))
    elements.push(node)
    for(const child of node.props.children)walk(child)
  }
  walk(root)
  assert.equal(values.get(paidRecord),record)
  return {text:text.join(' '),first:elements.find(e=>e.props.className==='cb-step first').props.href,
    links:elements.filter(e=>e.type==='a').map(e=>e.props.href),
    meters:elements.filter(e=>e.type==='progress').map(e=>[e.props.value,e.props.max])}
}
test('Бесплатный кабинет · после Linux идёт незаконченная сеть, после семи уроков условия заказа',()=>{
  assert.equal(cabinet([],1).first,'#/lesson/1')
  assert.equal(cabinet([1,2],11).first,'#/lesson/3')
  assert.equal(cabinet([1,2,3,4],11).first,'#/net/1')
  assert.equal(cabinet([1,2,3,4,'net-3','net-1'],11).first,'#/net/2')
  const done=cabinet(opened,11,[3])
  assert.match(done.first,/^#\/order(?:\?|$)/)
  assert.deepEqual(done.meters,[[7,7],[1,2]])
  assert.ok(done.links.includes('#/lab?lesson=4'))
  assert.ok(done.links.includes('#/review'))
  assert.doesNotMatch(done.text,/Собеседование|LPIC|Весь курс/)
})
test('Бесплатный кабинет · полный профиль не увеличивает шкалу и не выдаёт закрытые вопросы',()=>{
  const previous=cabinet([...order,...opened.slice(4),'net-8','app-3'],undefined,[3,4,43,49])
  assert.deepEqual(previous.meters,[[7,7],[2,2]])
  assert.match(previous.first,/^#\/order(?:\?|$)/)
  assert.match(previous.text,/Прогресс полного курса сохранён/)
  assert.match(previous.text,/Вопросы по теме входят в полный курс/)
  assert.doesNotMatch(previous.text,/на вопрос есть верный ответ|0 из 0|Собеседование|Весь курс/)
})

test('Полная → бесплатная → полная · сохранённые результаты, ошибки, закладки и зачёт после переноса',()=>{
  const when=1_700_000_000_000
  const past=preview(),full=createReviewBook(bank,past.storage),exam=createLpicPractice(fullLpicBank,past.storage)
  const ids=[...order,'net-3','net-15','app-3']
  const history=ids.map((id,i)=>({id,time:when+i}))
  const due=full.plan(history,when).unlocked.filter(c=>[49,'net-15','app-3'].includes(c.lesson))
  assert.ok(due.length>=3)
  for(const card of due)full.rate(card,false,when)
  const graduate=exam.available(history,order).find(q=>q.graduateOnly)
  exam.save(graduate,true,when)
  const older={
    'cyborg.linux.path.v1':{steps:{49:6},choices:{49:'nnnnnn'},history:history.filter(t=>typeof t.id==='number'),checked:[1,3,4,49],route:'all',last:49},
    'cyborg.linux.net.v1':{steps:{12:6},done:{3:when,15:when+1},last:12},
    'cyborg.linux.app.v1':{steps:{2:4},done:{3:when+1},last:2},
    'cyborg.linux.vbox.earned.v1.49':{time:when,example:false,total:10,passed:10}
  }
  for(const [k,v] of Object.entries(older))past.storage.setItem(k,JSON.stringify(v))
  const copy=createBackup(past.storage,order).save(when+50)
  const guest=preview(ids,'?topic=net'),reduced=createBackup(guest.storage,order)
  assert.ok(reduced.add(reduced.open(copy)))
  const visible=round(guest.ui.Page()).props
  assert.ok(visible.deck.every(q=>q.lesson==='net-3'))
  visible.save(visible.deck[0],true)
  const restored=preview(),restore=createBackup(restored.storage,order)
  assert.ok(restore.add(restore.open(reduced.save())))
  const record=JSON.parse(restore.save()).data
  for(const [k,v] of Object.entries(older))assert.deepEqual(record[k],v,k)
  const again=createReviewBook(bank,restored.storage).plan(history)
  assert.deepEqual(again.missed.map(c=>c.id),due.map(c=>c.id))
  assert.equal(again.unlocked.find(c=>c.id===visible.deck[0].id).record.stage,1)
  const recovered=createLpicPractice(fullLpicBank,restored.storage).available(history,order)
  assert.deepEqual(recovered.find(q=>q.id===graduate.id).record,{at:when,ok:true})
})
