import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workState,workExample} from '../school/workshops/engine.mjs'

const models=Object.assign({},...Object.values(workshops).map(create=>create()))
const ids=chapters.flatMap(c=>c.ids)
test('фоновый запуск и условная цепочка рядом дают синтаксическую ошибку до запуска процесса',()=>{
  const l=models[ids[29]],s=workState(l,4)
  for(const cmd of ['sleep 600 & && whoami','sleep 600& && whoami','sleep 600&&& whoami']){
    const r=workRun(l,4,s,cmd)
    assert.ok(r.bad)
    assert.deepEqual(r.state,s)
    assert.match(r.advice,/фонов/i)
  }
  const quoted=workRun({...l,run:(state,line)=>({out:line})},4,s,`echo 'a & && b'`)
  assert.equal(quoted.out,`echo 'a & && b'`)
})
test('после оборванной команды подсказка отличает проверку результата от повторной записи',()=>{
  for(const [no,n,re] of [[5,14,/id stylist/],[5,15,/whoami/],[6,8,/ls -li demo/]]){
    const l=models[ids[no-1]],i=n-1,ref=workState(l,i),cmd=l.steps[i].cmd
    const interrupted=workRun(l,i,ref,cmd+' && oops')
    assert.ok(!interrupted.passed)
    const guide=workExample(l,i,interrupted.state)
    assert.equal(guide.cmd,undefined)
    assert.match(guide.recovery,re)
    assert.equal(workExample(l,i,ref).cmd,cmd)
  }
})
test('№35 · после частичного успеха проверяем тип раздела без повторного форматирования',()=>{
  const l=models[ids[34]],i=9,ref=workState(l,i),cmd=l.steps[i].cmd
  assert.match(cmd,/mkfs/)
  const interrupted=workRun(l,i,ref,cmd+' && oops')
  assert.equal(interrupted.passed,false)
  const guide=workExample(l,i,interrupted.state)
  assert.equal(guide.cmd,'lsblk -f /dev/vdb')
  assert.equal(workRun(l,i,interrupted.state,guide.cmd).passed,true)
})
test('изменённая модель допускает показанный пример или объясняет способ восстановления',t=>{
  let probes=0,changed=0
  for(const l of Object.values(models))for(const [i,step] of l.steps.entries()){
    if(step.form)continue
    const ref=workState(l,i)
    const cmds=new Set([step.cmd+' && oops',...l.steps.filter(x=>!x.form).flatMap(x=>[x.cmd,...x.cmd.split(' && ')])])
    for(const cmd of cmds){
      probes++
      const r=workRun(l,i,ref,cmd)
      const saved=JSON.stringify(r.state)
      if(r.passed||saved===JSON.stringify(ref))continue
      changed++
      const guide=workExample(l,i,r.state)
      assert.equal(JSON.stringify(r.state),saved)
      if(guide.cmd)assert.ok(workRun(l,i,r.state,guide.cmd).passed,step.name)
      else {
        assert.ok(guide.recovery?.trim(),step.name)
        assert.doesNotMatch(guide.recovery,/открой подсказку|сверь ввод с примером/i)
      }
    }
  }
  t.diagnostic(probes+' проб, '+changed+' изменений без зачёта шага')
})
test('если исходные данные изменились, подсказка не отсылает к себе или исчезнувшему примеру',()=>{
  const l=models[ids[5]],i=1,start=workState(l,i)
  const removed=workRun(l,i,start,'rm images/cover.jpg')
  const guide=workExample(l,i,removed.state)
  assert.equal(guide.cmd,undefined)
  assert.doesNotMatch(guide.recovery,/открой подсказку|сверь ввод с примером/i)
  assert.match(guide.recovery,/восстанов|верни/i)
})
test('пример всех шагов работает в исходном состоянии и не меняет модель',()=>{
  for(const l of Object.values(models))for(const [i,t] of l.steps.entries()){
    const s=workState(l,i),before=JSON.stringify(s)
    assert.equal(workExample(l,i,s).cmd,t.cmd,t.name)
    assert.equal(JSON.stringify(s),before)
  }
})

test('ошибка записи в конце цепочки не меняет модель и не засчитывает ожидаемый отказ',()=>{
  for(const [no,n] of [[5,14],[6,8],[7,9],[8,2],[16,2]]){
    const l=models[ids[no-1]],i=n-1,start=workState(l,i),cmd=l.steps[i].cmd
    for(const tail of ['ls (','ls |','| bad','ls | | wc','echo >','ls | && echo ok','ls )','ls >>','ls > | wc']){
      const line=cmd+' && '+tail
      const result=workRun(l,i,start,line)
      assert.equal(result.passed,false,line)
      assert.equal(result.bad,true,line)
      assert.deepEqual(result.state,start,line)
      assert.equal(result.out,'',line)
    }
    const quoted=workRun({...l,run:(state,line)=>({out:line})},i,start,`echo 'a && (x) | y >'`)
    assert.equal(quoted.out,`echo 'a && (x) | y >'`)
  }
})
