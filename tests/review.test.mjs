import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cards} from '../school/review/cards.mjs'
import {netCards} from '../school/net/cards.mjs'
import {appCards} from '../school/app/cards.mjs'
import {chapters} from '../school/path.mjs'
import {sections} from '../school/strict/header.mjs'
import {createReviewBook} from '../school/review/book.mjs'

const now=+new Date(2026,1,1,9,30),day=864e5
const history=[{id:1,time:now},{id:2,time:now}]
const dataStore=()=>{
  const values=new Map()
  return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),values}
}
const ids=list=>list.map(c=>c.id)
const find=(book,id,time=now,learned=history)=>book.plan(learned,time).unlocked.find(c=>c.id===id)

test('у каждого вопроса четыре разных ответа, один верный и объяснение',()=>{
  const all=[...cards,...netCards,...appCards]
  assert.equal(all.length,100)
  for(const c of all){
    assert.ok(c.question&&c.why,c.id)
    assert.equal(c.options.length,4,c.id)
    assert.equal(new Set(c.options.map(t=>t.trim().toLowerCase())).size,4,c.id)
    // Непарная обратная кавычка сломала бы показ команд.
    for(const text of [c.question,c.why,...c.options])assert.equal(text.split('`').length%2,1,c.id+': '+text)
    // Верный ответ не должен выделяться длиной.
    assert.ok(c.options[0].length<=1.5*Math.max(...c.options.slice(1).map(t=>t.length)),c.id+' верный ответ виден по длине')
    assert.deepEqual(['answer','kind','art'].filter(key=>key in c),[],c.id)
  }
  for(const field of ['id','question'])assert.equal(new Set(all.map(c=>c[field])).size,all.length)
})
test('у каждого урока Linux есть вопрос на команду, у каждой главы ситуация',()=>{
  const order=chapters.flatMap(c=>c.ids)
  assert.equal(cards.length,order.length+chapters.length)
  for(const id of order)assert.equal(cards.filter(c=>c.id==='cmd-'+id&&c.lesson===id).length,1)
  for(const chapter of chapters)assert.equal(cards.filter(c=>chapter.ids.includes(c.lesson)&&c.id.startsWith('case-')).length,1)
})
test('отдельного раздела нет: вопросы в конце урока, собеседование из Кабинета',()=>{
  const read=name=>readFileSync(new URL('../school/'+name,import.meta.url),'utf8')
  assert.deepEqual(sections.map(s=>s[2]),['Учиться','Курс','Мой сервер','Заявки'])
  assert.match(read('strict/finish.js'),/reviewUI\.AtFinish/)
  assert.match(read('net/ui.js'),/reviewUI\.AtFinish/)
  assert.match(read('cabinet/ui.js'),/Собеседование с Асланом/)
  assert.match(read('strict/ui.js'),/review:'profile'/)
})
test('открываются только вопросы пройденных уроков, просмотр ничего не пишет',()=>{
  const store=dataStore(),book=createReviewBook(cards,store)
  assert.deepEqual(book.plan([],now).unlocked,[])
  assert.deepEqual(book.practice([],[],now),[])
  assert.deepEqual(ids(book.plan([{id:12},{id:100},{id:12}],now).fresh),['cmd-12','case-12'])
  assert.deepEqual(ids(book.after(12,[],now)),['cmd-12','case-12'])
  assert.equal(store.values.size,0)
})
test('в конце урока не больше трёх: свои, потом ошибка из прошлого',()=>{
  const book=createReviewBook(cards,dataStore()),learned=[{id:1},{id:2},{id:3}]
  assert.deepEqual(ids(book.after(1,[],now)),['cmd-1','case-1'])
  book.rate(find(book,'cmd-1'),true,now)
  book.rate(find(book,'case-1'),false,now)
  assert.deepEqual(ids(book.after(2,[{id:1}],now)),['cmd-2','case-1'])
  book.rate(find(book,'cmd-2'),true,now)
  book.rate(find(book,'case-1'),true,now)
  // Всё спрошено и отвечено верно: повторный проход урока не спрашивает того же.
  assert.deepEqual(book.after(2,history,now),[])
  // Срок прошёл, но ошибка всё равно раньше.
  const later=now+4*day
  book.rate(find(book,'cmd-2',later),false,later)
  assert.deepEqual(ids(book.after(3,learned,later)),['cmd-3','cmd-2','cmd-1'])
})
test('верные ответы раздвигают срок по календарным дням, ошибка возвращает сразу',()=>{
  const book=createReviewBook(cards,dataStore())
  let t=now
  for(const days of [3,7,14,30,30]){
    book.rate(find(book,'cmd-1',t),true,t)
    const next=new Date(t)
    next.setDate(next.getDate()+days)
    assert.equal(find(book,'cmd-1',t).record.due,+next)
    assert.ok(!ids(book.plan(history,+next-1).waiting).includes('cmd-1'))
    // Верный ответ раньше срока ничего не двигает.
    const early=find(book,'cmd-1',+next-1).record
    assert.equal(book.rate(find(book,'cmd-1',+next-1),true,+next-1),true)
    assert.deepEqual(find(book,'cmd-1').record,early)
    t=+next
  }
  book.rate(find(book,'cmd-1',t),false,t)
  assert.deepEqual(find(book,'cmd-1').record,{seen:t,due:t,stage:0})
  assert.deepEqual(ids(book.plan(history,t).missed),['cmd-1'])
})
test('собеседование: сначала ошибки, пять вопросов, следующее о другом',()=>{
  const learned=chapters.flatMap(c=>c.ids).slice(0,20).map(id=>({id}))
  const book=createReviewBook(cards,dataStore())
  for(const id of ['cmd-4','cmd-11'])book.rate(find(book,id,now,learned),false,now)
  const first=ids(book.practice(learned,[],now))
  assert.deepEqual(first.slice(0,2),['cmd-4','cmd-11'])
  assert.equal(new Set(first).size,5)
  const second=ids(book.practice(learned,first,now))
  assert.equal(new Set([...first,...second]).size,10)
  assert.deepEqual(ids(book.practice([{id:2}],['cmd-2'],now)),['cmd-2'])
})
test('две вкладки не затирают ответы друг друга',()=>{
  const store=dataStore(),a=createReviewBook(cards,store),b=createReviewBook(cards,store)
  const [one,two]=a.plan(history,now).fresh
  b.rate(two,false,now)
  assert.equal(a.rate(one,true,now),true)
  assert.equal(a.rate(two,true,now),false)
  assert.equal(b.plan(history,now).missed.length,1)
  assert.ok([...store.values.keys()].every(k=>k.startsWith(a.prefix)))
})
test('прежние оценки карточек читаются, битая запись и запрет хранилища не мешают',()=>{
  const store=dataStore(),book=createReviewBook(cards,store)
  store.setItem(book.prefix+'cmd-1','{')
  store.setItem(book.prefix+'case-1','{"stage":500,"due":"late"}')
  store.setItem(book.prefix+'cmd-2',JSON.stringify({seen:now-9*day,due:now-day,stage:2}))
  store.setItem(book.prefix+'lab-25',JSON.stringify({seen:now,due:now,stage:0,at:now,check:'rw2'}))
  const plan=book.plan(history,now)
  assert.equal(plan.fresh.length,2)
  assert.deepEqual(ids(plan.waiting),['cmd-2'])
  assert.equal(plan.unlocked.length,3)
  store.setItem=()=>{throw Error('quota')}
  book.rate(plan.fresh[0],false,now)
  assert.equal(book.saved(),false)
  assert.equal(book.plan(history,now).missed.length,1)
  const blocked=createReviewBook(cards,{getItem(){throw Error('denied')}})
  blocked.rate(blocked.plan(history,now).fresh[1],true,now)
  assert.equal(blocked.plan(history,now).fresh.length,2)
})

test('№18 · перед кодом HTTP в этом журнале стоит конец запроса, один размер не проходит',()=>{
  const card=cards.find(c=>c.id==='cmd-24')
  assert.ok(card.options[0].includes('" 50[23] '))
  assert.match(card.why,/502 байта/)
})
