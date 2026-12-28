import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const src=readFileSync(new URL('../school/linux-stand.js',import.meta.url),'utf8')
const {fresh,check,faults,repair,hints,resolve,command,root,tools,renameCover}=runInNewContext(src+'\ncreateLinuxStand()')

const pairs={name:['images','manifest'],access:['group','rights'],service:['status','client'],space:['exportLog','usage'],root:['version','config']}
function fix(s,id){
  const pair=pairs[id]
  pair.forEach(k=>check(s,k))
  assert.equal(repair(s,id,faults[id].correct,[...pair].reverse()),'')
  assert.equal(s.done,false)
  assert.equal(Object.keys(s.observed).length,0)
}
for(const [i,id] of ['name','access','service','space','root'].entries()){
  test(id+' · requires two observations, correction and visitor confirmation',()=>{
    const s=fresh(i)
    const snapshot=JSON.stringify(s)
    assert.equal(hints(s).length,2)
    assert.equal(JSON.stringify(s),snapshot)
    check(s,'client')
    assert.notEqual(s.view.mode,'v2')
    const pair=pairs[id]
    assert.ok(repair(s,id,faults[id].correct,pair))
    pair.forEach(k=>check(s,k))
    assert.ok(repair(s,id,faults[id].correct,[pair[0],pair[0]]))
    assert.ok(repair(s,id,faults[id].values.find(v=>v!==faults[id].correct),pair))
    assert.equal(s.fixes.length,0)
    fix(s,id)
    check(s,'client')
    assert.equal(s.view.mode,'v2')
    assert.equal(s.done,true)
  })
}
for (const other of ['name','access','root'])for(const order of [['service',other],[other,'service']]){
  test('two faults · '+order.join(' then '),()=>{
    let s=fresh(5)
    s.issues=['service',other]
    fix(s,order[0])
    check(s,'client')
    assert.equal(s.done,false)
    s=JSON.parse(JSON.stringify(s))
    fix(s,order[1])
    check(s,'client')
    assert.equal(s.done,true)
    assert.notEqual(fresh(5,s).issues.join(),s.issues.join())
  })
}
test('proof refers to the observed directory and changes after cd',()=>{
  const s=fresh(0)
  check(s,'manifest')
  check(s,'list')
  const apply=()=>repair(s,'name',faults.name.correct,['manifest','list'])
  resolve(s,'cd images')
  assert.ok(apply())
  check(s,'list')
  assert.equal(apply(),'')
  check(s,'list')
  assert.equal(s.observed.list.text,'cover.jpg')
})
test('manual commands are valid in both folders and arbitrary shell input stays inert',()=>{
  const s=fresh(1)
  for(const path of [root,root+'/images']){
    s.cwd=path
    for(const id in tools)assert.equal(resolve(s,command(s,id)).id,id)
    const snapshot=JSON.stringify(s)
    assert.ok(resolve(s,'ls && echo test').error)
    assert.equal(JSON.stringify(s),snapshot)
  }
})
test('ticket 1 · mv respects cwd, evidence and final site verification',()=>{
  const s=fresh(0)
  const long='mv images/Cover.jpg images/cover.jpg',short='mv Cover.jpg cover.jpg'
  check(s,'client')
  check(s,'list')
  assert.ok(renameCover(s,long))
  resolve(s,'cd images')
  check(s,'list')
  assert.ok(renameCover(s,long))
  assert.ok(renameCover(s,'mv Cover.jpg cover.png'))
  assert.equal(s.fixes.length,0)
  assert.equal(renameCover(s,short),'')
  assert.equal(s.history.at(-1).cmd,short)
  assert.equal(s.fixes[0].proof.length,2)
  assert.equal(s.done,false)
  assert.ok(renameCover(s,short))
  check(s,'client')
  assert.equal(s.done,true)
  assert.equal(s.view.mode,'v2')
  assert.ok(renameCover(fresh(1),long))
})
