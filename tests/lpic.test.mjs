import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {cards} from '../school/review/cards.mjs'
import {lpicQuestions as bank,createLpicPractice} from '../school/review/lpic.mjs'

const order=chapters.flatMap(c=>c.ids)
const all=order.map(id=>({id}))
function fixture(){
  const state=new Map()
  const storage={getItem:k=>state.get(k),setItem:(k,v)=>state.set(k,v)}
  return {state,storage,quiz:createLpicPractice(bank,storage,()=>0)}
}
test('LPIC-1 pilot contains just the approved items with a stable export lesson and matching art',()=>{
  const keys='101.62@36 102.49@28 102.50@28 102.51@28 102.14@41 102.17@41 101.59@29 101.56@31 101.57@31 101.12@26 101.20@26 102.31@12 102.32@12 101.46@20 101.26@17 101.28@42 101.29@42 102.39@23 102.35@45 102.36@45 102.42@45 102.43@45 102.44@45 102.52@48 102.1@5 102.3@5 102.9@5 101.54@10 101.33@47 101.34@47 102.6@47 102.7@47 101.44@18 101.41@19 101.45@19 101.10@40 101.17@40 101.21@40 101.42@44 102.29@44 101.14@38 101.19@38 101.53@38 101.65@32 101.22@34 101.52@34 102.45@49'
  assert.deepEqual(bank.map(q=>q.id+'@'+q.lesson).sort(),keys.split(' ').sort())
  assert.equal(new Set(bank.map(q=>q.question)).size,47)
  assert.equal(new Set(bank.map(q=>q.lesson)).size,24)
  for(const q of bank){
    assert.ok(q.question && q.why && q.answer)
    assert.ok(cards.some(c=>c.id==='cmd-'+q.lesson))
    if(q.fill)assert.ok(q.fill.length && q.prompt)
    else assert.ok(q.options.length===4 && new Set(q.options).size===4 && q.options.includes(q.answer))
  }
})
test('LPIC-1 unlocks per completed lesson, including earlier credits and out-of-order progress',()=>{
  const {quiz,state}=fixture()
  assert.deepEqual(quiz.available(all.slice(0,6)),[])
  assert.deepEqual(quiz.available(all.slice(0,7)).map(q=>q.id),['101.62'])
  assert.deepEqual(quiz.available([{id:12},{id:12},{id:999}]).map(q=>q.id),['102.31','102.32'])
  for(const {id} of all)assert.deepEqual(quiz.available([{id}]).map(q=>q.id),bank.filter(q=>q.lesson===id).map(q=>q.id))
  assert.equal(state.size,0)
})
test('LPIC-1 deals five unseen at a time and shuffles choices without changing answer keys',()=>{
  const {quiz,storage,state}=fixture()
  const seen=new Set()
  let at=1000
  for(let turn=0;turn<10;turn++){
    const batch=quiz.round(quiz.available(all))
    assert.equal(batch.length,turn===9?2:5)
    for(const q of batch){
      assert.ok(!seen.has(q.id));seen.add(q.id)
      if(!q.fill){
        const original=bank.find(c=>c.id===q.id).options
        assert.notDeepEqual(q.options,original)
        assert.deepEqual([...q.options].sort(),[...original].sort())
        for(const v of q.options)assert.equal(quiz.check(q,v),v===q.answer)
      }else for(const v of q.fill)assert.equal(quiz.check(q,'  '+v+' '),true)
      assert.equal(quiz.check(q,''),false)
      assert.equal(quiz.check(q,'wrong'),false)
      assert.equal(quiz.save(q,true,at++),true)
    }
  }
  assert.equal(seen.size,47)
  const fresh=createLpicPractice(bank,storage)
  assert.equal(fresh.available(all).filter(q=>q.record?.ok).length,47)
  assert.equal(fresh.round(fresh.available(all)).length,5)
  assert.ok([...state.keys()].every(k=>k.startsWith('cyborg.linux.lpic1.v1.')))
})
test('LPIC-1 is case sensitive, offers corrections and ignores stale tab results',()=>{
  const {quiz,state,storage}=fixture()
  const word=bank.find(c=>c.id==='101.29')
  assert.equal(quiz.check(word,'--numeric-sort'),true)
  assert.equal(quiz.check(word,'-N'),false)
  const first=quiz.round(quiz.available(all))[0]
  assert.equal(quiz.save(first,false,125),true)
  const other=createLpicPractice(bank,storage)
  assert.equal(other.save(first,true,130),false)
  let errors=other.available(all).filter(q=>q.record?.ok===false)
  assert.deepEqual(errors.map(q=>q.id),[first.id])
  assert.equal(quiz.save(quiz.round(errors)[0],true,135),true)
  assert.equal(other.available(all).filter(q=>q.record?.ok===false).length,0)
  assert.equal(state.size,1)
})
test('LPIC-1 handles corrupt, unavailable and full browser storage without losing the running session',()=>{
  for(const store of [{getItem:()=>'{',setItem(){throw Error()}},{getItem(){throw Error()}}]){
    const quiz=createLpicPractice(bank,store)
    const [item]=quiz.available(all)
    assert.equal(item.record,null)
    quiz.save(item,true)
    assert.ok(!quiz.saved())
    assert.equal(quiz.available(all)[0].record.ok,true)
  }
})

test('all 125 mock items require every distinct course credit and retain the original 47 records',async()=>{
  const {fullLpicBank}=await import('../school/review/lpic.mjs')
  assert.ok(fullLpicBank)
  assert.equal(fullLpicBank.length,125)
  const expected=[...Array.from({length:65},(_,i)=>'101.'+(i+1)),...Array.from({length:60},(_,i)=>'102.'+(i+1))]
  assert.deepEqual(fullLpicBank.map(q=>q.id).sort(),expected.sort())
  assert.equal(new Set(fullLpicBank.map(q=>q.question)).size,125)
  const {quiz,storage:store}=fixture()
  const practice=createLpicPractice(fullLpicBank,store,()=>0)
  assert.deepEqual(practice.available(all),quiz.available(all))
  for(const l of all){
    const missing=all.filter(x=>x.id!==l.id).concat(all.filter(x=>x.id!==l.id),{id:999})
    assert.deepEqual(practice.available(missing,order),quiz.available(missing))
  }
  assert.ok(quiz.save(quiz.available(all)[0],false,125))
  const graduate=practice.available([...all].reverse(),order)
  assert.equal(graduate.length,125)
  assert.deepEqual(graduate.find(q=>q.id===bank[0].id).record,{at:125,ok:false})
  for(const q of graduate.filter(q=>q.graduateOnly)){
    assert(q.why&&q.question&&q.topic)
    assert(cards.some(c=>c.id==='cmd-'+q.art))
    assert.equal(q.options.length,4)
    assert.equal(new Set(q.options).size,4)
    assert.deepEqual(q.options.filter(value=>practice.check(q,value)),[q.answer])
  }
  assert.equal(practice.round(graduate).length,5)
  assert(!practice.round(graduate).some(q=>q.id===bank[0].id))
  const first=practice.round(graduate.filter(q=>q.graduateOnly))[0]
  assert.ok(practice.save(first,true,130))
  assert.equal(quiz.available(all).length,47)
  assert.deepEqual(createLpicPractice(fullLpicBank,store).available(all,order).find(q=>q.id===first.id).record,{at:130,ok:true})
})
