import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,developer} from '../school/path.mjs'
import {changes,createChecker} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
import {first} from '../school/recall-first.mjs'
import {corrections} from '../school/corrections.mjs'
import {talkMinutes} from '../school/talk-time.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const html=read('index.html'),order=chapters.flatMap(c=>c.ids),graded={...changes,...familiar}
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const tab=()=>{const m=new Map;return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const stage=(sessionStorage=tab())=>new Function('RECALL_FIRST','recallChecker','checkRecall','recallTasks','sessionStorage',read('school/recall-steps.js')+';return recallFirst')(first,createChecker,createChecker(graded),graded,sessionStorage)

test('every self-check but the browser panel starts with an action',()=>{
  assert.deepEqual(order.filter(id=>id>2&&!first[id]),[9])
  const steps=stage()
  for(const [key,ex] of Object.entries(first)){
    const id=Number(key)
    assert.ok(ex.task&&ex.hint&&ex.more&&ex.success,id)
    assert.ok(!ex.task.includes(ex.command),id+': the answer is in the task')
    assert.notEqual(ex.command,graded[id].command)
    for(const line of [ex.command,...ex.also||[]]){
      const fresh=stage()
      assert.deepEqual([fresh.run(id,line).ok,fresh.open(id)],[true,false],id+': '+line)
    }
    assert.equal(steps.run(id,'whoami').ok,false)
    assert.ok(steps.open(id))
  }
})
test('the graded answer waits for its turn and a repeat starts from the first half',()=>{
  const steps=stage()
  assert.match(steps.run(12,graded[12].command).error,/втором задании/)
  assert.ok(steps.open(12))
  steps.run(12,first[12].command);assert.ok(!steps.open(12))
  steps.reset(12);assert.ok(steps.open(12))
})
test('a reload keeps the second assignment open until the lesson is finished',()=>{
  const memory=tab()
  stage(memory).run(12,first[12].command)
  assert.ok(!stage(memory).open(12))
  stage(memory).reset(12)
  assert.ok(stage(memory).open(12))
  assert.ok(stage({getItem:()=>'broken',setItem(){}}).open(12))
})
test('the right answer earns the lesson at once, the finish still greets it as new',()=>{
  const from=html.indexOf('case"run":case"complete":{'),to=html.indexOf('case"plans":',from)
  const Wn={history:[]};let synced=0
  const act=new Function('Wn','l','i','c','ready','fresh','sync',`let u={};const e0=[{lessons:[{id:i,command:'x'}]}],ox={[i]:{output:'ok'}},Tc=[{}],
    pilotReady=()=>ready,recallFirst={open:()=>false},checkRecall=()=>({ok:c.command==='x',output:'ok'}),recallTasks={},
    introChapter={passed:()=>true},practiceResponse=()=>'',freshCredit=fresh,schoolPath={sync};switch(l){${html.slice(from,to)}}return {data:u}`)
  const fresh=new Set(),go=(l,i,command='x',ready=true)=>act(Wn,l,i,{command},ready,fresh,()=>synced++)
  assert.ok(go('run',12,'wrong').error);assert.equal(Wn.history.length,0)
  assert.equal(go('run',12).data.credited,true)
  assert.deepEqual([Wn.history.length,synced],[1,1])
  assert.equal(go('run',12).data.credited,undefined)
  assert.equal(go('complete',12).data.xp,100)
  assert.equal(go('complete',12).data.xp,0)
  assert.equal(Wn.history.length,1)
  // The first pages have no self-check, and lesson 3 waits for its dialogue.
  go('run',1);go('run',3,'x',false);assert.equal(Wn.history.length,1)
  assert.ok(go('complete',3,'x',false).error)
  assert.equal(go('complete',1).data.xp,100)
})
test('corrected dialogues keep their length and lose the old mistakes',()=>{
  // Исправления старых разговоров живут там же, где сам старый разговор.
  const old=id=>data[id].more?.turns||data[id].dialogue
  for(const [id,edits] of Object.entries(corrections))for(const [i,,right] of edits)
    assert.ok((old(id)[i].lead||'')+old(id)[i].text,id+'/'+i+': '+right)
  const text=id=>old(id).map(t=>t.text).join('\n')
  assert.match(text(36),/sudo updatedb/)
  assert.match(text(34),/UUID=/)
  assert.match(text(22),/mdadm\.conf/)
  assert.match(text(22),/update-initramfs/)
  assert.equal(new Set(text(41).match(/^\S+:x:100\d:/gm)).size,6)
})
test('browser time is given for every lesson and adds up honestly',()=>{
  const talk=talkMinutes(data),all=order.map(id=>talk[id])
  assert.ok(all.every((n,i)=>n>=10&&n<=60&&(i<2||n%5===0)),all.join())
  const hours=all.reduce((a,b)=>a+b)/60
  assert.ok(hours>15&&hours<21,hours)
})
test('the route for developers names real lessons in order',()=>{
  const ids=developer.flatMap(p=>p.ids)
  assert.equal(new Set(ids).size,18)
  assert.ok(ids.every(id=>order.includes(id)))
  assert.deepEqual(ids,[...ids].sort((a,b)=>order.indexOf(a)-order.indexOf(b)))
})
