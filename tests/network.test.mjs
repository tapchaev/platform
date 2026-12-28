import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const src=readFileSync(new URL('../school/studio-stand.js',import.meta.url),'utf8')
const {fresh,check,tick,repair}=runInNewContext(src+'\ncreateStudioStand()')
const fixes={
  dns:['192.0.2.20','dns','client'],
  hosts:['Удалить привязку','hosts','dns'],
  port:['443','ports','new'],
  proxy:['8080','app','config'],
  cert:['Новый · до 30 июня 2027','cert','date']
}
function solve(s,id){
  const [value,...pair]=fixes[id]
  pair.forEach(key=>check(s,key))
  assert.equal(repair(s,id,value,pair.reverse()),'')
  assert.equal(Object.keys(s.observed).length,0)
  assert.equal(s.done,false)
}

test('Guessing, duplicate evidence, unrelated observations and incorrect values do not apply changes',()=>{
  const s=fresh(0)
  const [ip,...pair]=fixes.dns
  assert.ok(repair(s,'dns',ip,pair))
  check(s,'client')
  check(s,'new')
  assert.ok(repair(s,'dns',ip,['client','client']))
  assert.ok(repair(s,'dns',ip,['client','new']))
  check(s,'dns')
  assert.ok(repair(s,'dns','192.0.2.10',pair))
  assert.equal(s.fixes.length,0)
  assert.equal(s.done,false)
})

test('A direct check cannot close a ticket, and a DNS change respects cached answers',()=>{
  const s=fresh(0)
  solve(s,'dns')
  check(s,'client')
  assert.equal(s.view.mode,'v1')
  tick(s)
  check(s,'new')
  assert.equal(s.view.mode,'v2')
  assert.equal(s.done,false)
  check(s,'client')
  assert.equal(s.done,true)
})

for (const [index,source] of ['dns','port','hosts','proxy','cert'].entries()){
  test('Single fault: '+source,()=>{
    const s=fresh(index)
    solve(s,source)
    tick(s)
    check(s,'client')
    assert.equal(s.done,true)
  })
}

for(const entry of ['hosts','dns'])for(const web of ['cert','proxy','port']){
  for(const order of [[entry,web],[web,entry]]){
    test('Combined failure: '+order.join(' then '),()=>{
      const s=fresh(5)
      s.issues=[entry,web]
      check(s,'client')
      assert.equal(s.view.mode,'v1')
      solve(s,order[0])
      tick(s)
      check(s,'client')
      assert.equal(s.done,false)
      solve(s,order[1])
      tick(s)
      check(s,'client')
      assert.equal(s.done,true)
      assert.equal(s.fixes.length,2)
      assert.notEqual(fresh(5,s).issues.join(),s.issues.join())
    })
  }
}
