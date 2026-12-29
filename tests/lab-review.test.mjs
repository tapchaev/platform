import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
import {cards} from '../school/review/cards.mjs'
import {createReviewBook} from '../school/review/book.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'
const deck=createLabCards(lessons)
const now=1780000000000
const samba=lessons.find(l=>l.n===25)
function fixture(){
  const data=new Map()
  const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  const load=()=>createReviewBook(cards,store,deck)
  return {book:load(),data,store,load}
}
function report(l,failed,time=now){
  const total=Object.keys(l.checks).length
  return {passed:total-failed.length,total,time,example:false,failed}
}
test('every one of the 247 VirtualBox criteria has one practice prompt and the right lesson art',()=>{
  let count=0
  assert.equal(deck.length,47)
  for(const l of lessons){
    const definition=deck.find(c=>c.lesson===l.id)
    assert.equal(definition.id,'lab-'+l.id)
    assert.ok(cards.some(c=>c.id===definition.art))
    for(const key of Object.keys(l.checks)){
      count++
      const {book}=fixture()
      assert.equal(book.fromLab(l.id,report(l,[key])),true)
      const {unlocked,due}=book.plan([],now)
      assert.equal(unlocked.length,1)
      assert.equal(due.length,1)
      const c=due[0]
      assert.equal(c.lesson,l.id)
      assert.equal(c.id,definition.id)
      assert.equal(c.record.check,key)
      assert.equal(c.why,l.checks[key])
      assert.ok(c.question.endsWith('?')&&c.answer.length>5)
    }
  }
  assert.equal(count,247)
})
test('no initial, passing, example, untrusted or incomplete result creates a review',()=>{
  const {book,data}=fixture(),r=report(samba,['rw2'])
  for(const bad of [{failed:undefined},{failed:[]},{example:true},{failed:['unknown']},{passed:-1},
    {time:0},{time:NaN},{total:22},{failed:['rw2','rw2'],passed:r.total-2},{failed:'rw2'}]){
    assert.equal(book.fromLab(samba.id,{...r,...bad}),false)
  }
  assert.equal(book.fromLab(samba.id,report(samba,[])),false)
  assert.equal(book.fromLab(1,r),false)
  assert.equal(book.fromLab(25,r),false)
  assert.equal(data.size,0)
})
test('a practice card comes first even without credit, one per task and the first remaining issue updates',()=>{
  const {book,data,load}=fixture()
  const history=[{id:1}]
  const normal=book.plan(history,now).due[0]
  book.rate(normal,'again',now-700000)
  const original=data.get(book.prefix+normal.id)
  const a=report(samba,['denied','rw2'])
  assert.equal(book.fromLab(samba.id,a),true)
  const card=load().plan(history,now).due[0]
  assert.equal(card.record.check,'rw2')
  assert.match(card.question,/запис|запись/i)
  assert.equal(book.fromLab(samba.id,a),false)
  const b=report(samba,['denied'],now+5)
  assert.equal(book.fromLab(samba.id,b),true)
  assert.equal(book.rate(card,'good',now+10),false)
  const next=book.plan(history,now+10)
  assert.equal(next.due[0].record.check,'denied')
  assert.match(next.due[0].question,/доступ|запрет/i)
  assert.equal(next.unlocked.length,3)
  assert.equal(next.due.filter(c=>c.lesson===samba.id).length,1)
  assert.equal(data.get(book.prefix+normal.id),original)
  assert.equal(data.size,2)
})
test('a graded lab card follows normal intervals, ignores replay and returns on a fresh error',()=>{
  const {book,load}=fixture()
  const r=report(samba,['smbd'])
  book.fromLab(7,r)
  assert.equal(book.labDue(7,now),true)
  assert.ok(book.rate(book.plan([],now).due[0],'again',now))
  const other=load()
  assert.equal(other.fromLab(7,r),false)
  assert.equal(other.labDue(7,now),false)
  assert.equal(other.plan([],now+599999).due.length,0)
  assert.equal(other.plan([],now+600000).due[0].record.check,'smbd')
  assert.equal(other.fromLab(7,report(samba,['guest'],now+500)),true)
  assert.equal(book.plan([],now+501).due[0].record.check,'guest')
  assert.equal(book.plan([{id:7}],now+501).unlocked.length,3)
})
test('corrupt and blocked storage never invent credit or lose an in-session review',()=>{
  const {book,store}=fixture()
  store.setItem(book.prefix+'lab-7',JSON.stringify({due:now,stage:0,at:now,check:'__proto__'}))
  assert.equal(book.plan([],now).unlocked.length,0)
  store.setItem=()=>{throw Error('quota')}
  assert.ok(book.fromLab(7,report(samba,['design'])))
  assert.equal(book.saved(),false)
  assert.ok(book.rate(book.plan([],now).due[0],'hard',now))
  assert.equal(book.plan([],now).due.length,0)
})

test('a practice card names the target of the failed check',()=>{
  function topic(n,key){
    const l=lessons.find(x=>x.n===n)
    const {book}=fixture()
    assert.ok(book.fromLab(l.id,report(l,[key])))
    return book.plan([],now).due[0]
  }
  assert.match(topic(9,'intern').answer,/id timur\.a/)
  assert.match(topic(10,'private').question,/settings\.php/)
  assert.match(topic(20,'game').answer,/game1\.game\.test A \+tcp/)
  assert.match(topic(20,'portal').answer,/portal\.game\.test/)
  assert.match(topic(21,'site').answer,/wordpress_db/)
  assert.match(topic(23,'dir').answer,/test_daymayr/)
  assert.match(topic(34,'export').answer,/installed_packages\.txt/)
})

test('the first failed criterion selects a relevant recovery prompt and preserves its lesson key',()=>{
  const examples=[
    [4,'copy',/отдельным файлом/,/-ef/],
    [12,'files',/участниками/,/review\.txt/],
    [12,'mask',/стажёра/,/027/],
    [15,'report',/отчёте/,/uptime/],
    [15,'http',/страницу/,/index\.html/],
    [19,'structure',/структуры/,/config\.env/],
    [19,'raw',/metrics\.txt/,/cpu, mem и disk/],
    [24,'client',/вход/,/журнале/],
    [24,'admin',/secadmin/,/600/],
    [27,'site',/исходники/,/app\.js/],
    [27,'script',/сценарий/,/bash -n/],
    [36,'auto',/недоступен/,/nofail/],
    [47,'trigger',/тревога/,/на тот же элемент/]
  ]
  for(const [n,key,question,answer] of examples){
    const l=lessons.find(l=>l.n===n)
    const {book,load}=fixture()
    assert.equal(book.fromLab(l.id,report(l,[key])),true)
    const [card]=load().plan([],now).due
    assert.equal(card.id,'lab-'+l.id)
    assert.match(card.question,question)
    assert.match(card.answer,answer)
  }
})
