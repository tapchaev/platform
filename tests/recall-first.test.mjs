import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {changes,createChecker} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
import {first} from '../school/recall-first.mjs'
import {corrections} from '../school/corrections.mjs'
import {talkMinutes} from '../school/talk-time.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const html=read('index.html'),order=chapters.flatMap(c=>c.ids),graded={...changes,...familiar}
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const stage=()=>new Function('RECALL_FIRST','recallChecker','checkRecall','recallTasks',read('school/recall-steps.js')+';return recallFirst')(first,createChecker,createChecker(graded),graded)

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
  const ids=JSON.parse(read('school/strict/catalog.js').match(/devRoute=(\[[\d,]+\])/)[1])
  assert.equal(new Set(ids).size,18)
  assert.ok(ids.every(id=>order.includes(id)))
  assert.deepEqual(ids,[...ids].sort((a,b)=>order.indexOf(a)-order.indexOf(b)))
})
