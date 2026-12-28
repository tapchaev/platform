import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cards} from '../school/review/cards.mjs'
import {chapters} from '../school/path.mjs'
import {createReviewBook} from '../school/review/book.mjs'

const now=+new Date(2026,1,1,9,30)
const history=[{id:1,time:now},{id:2,time:now}]
const dataStore=()=>{
  const values=new Map()
  return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),values}
}
test('every lesson has a command, every chapter a scenario, keys and questions are unique',()=>{
  const ids=chapters.flatMap(c=>c.ids)
  assert.equal(cards.length,ids.length+chapters.length)
  for(const id of ids)assert.equal(cards.filter(c=>c.id==='cmd-'+id&&c.lesson===id).length,1)
  for(const chapter of chapters)assert.equal(cards.filter(c=>chapter.ids.includes(c.lesson)&&c.kind==='Собеседование').length,1)
  for(const card of cards){
    assert.ok(card.question&&card.answer&&card.why)
    assert.ok(ids.includes(card.lesson))
  }
  for(const field of ['id','question'])assert.equal(new Set(cards.map(c=>c[field])).size,cards.length)
})
test('completed lessons only, including noncontiguous original IDs. No writes on opening',()=>{
  const store=dataStore(),book=createReviewBook(cards,store)
  assert.deepEqual(book.plan([],now).unlocked,[])
  const plan=book.plan([{id:12},{id:100},{id:12}],now)
  assert.deepEqual(plan.due.map(c=>c.id),['cmd-12','case-12'])
  assert.equal(store.values.size,0)
})
test('delays, boundaries, prioritization, and local persistence',()=>{
  const store=dataStore(),book=createReviewBook(cards,store)
  const [a,b,c]=book.plan(history,now).due
  book.rate(a,'again',now)
  book.rate(b,'hard',now)
  assert.deepEqual(book.plan(history,now+599999).due,[c])
  const another=createReviewBook(cards,store)
  assert.equal(another.plan(history,now).next,now+600000)
  assert.deepEqual(another.plan(history,now+600000).due.map(x=>x.id),[a.id,c.id])
  assert.equal(another.plan(history,+new Date(2026,1,2,9,30)).due[1].id,b.id)
  assert.ok([...store.values.keys()].every(k=>k.startsWith(book.prefix)))
})
test('successful intervals grow in calendar days across DST, lapses reset to the first step',()=>{
  const book=createReviewBook(cards,dataStore())
  let t=now
  for(const days of [3,7,14,30,30]){
    const card=book.plan(history,t).due.find(q=>q.id==='cmd-1')
    book.rate(card,'good',t)
    const next=new Date(t)
    next.setDate(next.getDate()+days)
    assert.equal(book.plan(history,t).next,+next)
    assert.equal(book.plan(history,+next-1).due.some(c=>c.id===card.id),false)
    t=+next
  }
  book.rate(book.plan(history,t).due[0],'again',t)
  const first=book.plan(history,t+600000).due[0]
  assert.equal(first.record.stage,0)
  assert.equal(book.choices(first)[2].after,'через 3 дня')
})
test('two course tabs keep other grades and cannot reschedule a stale card',()=>{
  const store=dataStore(),a=createReviewBook(cards,store),b=createReviewBook(cards,store)
  const [one,two]=a.plan(history,now).due
  b.rate(two,'hard',now)
  assert.equal(a.rate(one,'again',now),true)
  assert.equal(a.rate(two,'good',now),false)
  assert.equal(b.plan(history,now).due.length,1)
  assert.equal(a.plan(history,now).next,now+600000)
})
test('unreadable records are isolated, write failures preserve in-memory training',()=>{
  const store=dataStore(),book=createReviewBook(cards,store)
  store.setItem(book.prefix+'cmd-1','{')
  store.setItem(book.prefix+'case-1','{"stage":500,"due":"late"}')
  assert.equal(book.plan(history,now).due.length,3)
  store.setItem=()=>{throw Error('quota')}
  book.rate(book.plan(history,now).due[0],'hard',now)
  assert.equal(book.saved(),false)
  assert.equal(book.plan(history,now).due.length,2)
  const blocked=createReviewBook(cards,{getItem(){throw Error('denied')}})
  blocked.rate(blocked.plan(history,now).due[1],'good',now)
  assert.equal(blocked.plan(history,now).due.length,2)
})
