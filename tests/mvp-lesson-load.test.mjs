import test from 'node:test'
import assert from 'node:assert/strict'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workExample,workState} from '../school/workshops/engine.mjs'

test('составные задания · все группы полей и отдельные команды доступны по порядку',t=>{
  let groups=0,tasks=0
  for(const create of Object.values(workshops))for(const l of Object.values(create())){
    for(const [i,step] of l.steps.entries()){
      if(step.groups){
        groups++
        assert.ok(step.form&&step.groups.length>=2,step.name)
        const starts=step.groups.map(([n])=>n)
        assert.equal(starts[0],0,step.name)
        for(const [j,[start,label]] of step.groups.entries()){
          assert.ok(step.form[start]&&label?.trim(),step.name)
          assert.ok(!j||start>starts[j-1],step.name)
        }
        const state=workState(l,i),values=typeof step.values==='function'?step.values(state):step.values
        if(values){
          assert.equal(values.length,step.form.length,step.name)
          assert.ok(!workRun(l,i,state,values.join('|')).passed,'Форма уже решена — '+step.name)
        }
      }
      if(!step.oneAtATime)continue
      tasks++
      assert.equal(typeof step.example,'function',step.name)
      const cmds=step.cmd.split(' && ')
      assert.ok(cmds.length>=2&&!step.form,step.name)
      let state=workState(l,i)
      for(const [j,cmd] of cmds.entries()){
        const sample=workExample(l,i,state)
        assert.equal(sample.cmd?.split(' && ')[0],cmd,step.name+' · '+j)
        const r=workRun(l,i,state,cmd)
        assert.ok(!r.bad,step.name+' · '+r.advice)
        assert.equal(r.passed,j===cmds.length-1,step.name)
        state=JSON.parse(JSON.stringify(r.state))
      }
    }
  }
  assert.ok(groups>0&&tasks>0)
  t.diagnostic(groups+' сгруппированных форм, '+tasks+' составных задач с отдельными целями')
})

test('№33 · перед сборкой видна схема, выбор библиотек остаётся за учеником',()=>{
  const l=workshops[9]()[40],i=19,state=workState(l,i),cmd=l.steps[i].cmd
  assert.match(l.steps[i-1].text,/компоновщик/i)
  assert.match(l.steps[i].text,/исходник.*библиотеки.*результат/i)
  assert.doesNotMatch(l.steps[i].text,/lib(?:wait|jobs)/)
  for(const [wrong,why] of [
    [cmd.replace('-L. ',''),/папк.*поиск/],
    [cmd.replace('snapshot.c -L. -l:libwait.so.1','-l:libwait.so.1 snapshot.c -L.'),/исходник.*раньше|после исходника/i],
    [cmd.replace('-l:libjobs.so.1 ',''),/числ.*задач/i],
    [cmd.replace('libwait.so.1','libjobs.so.1'),/врем.*ожидания/i],
  ]){
    const r=workRun(l,i,state,wrong)
    assert.ok(!r.passed)
    assert.match(r.advice,why)
    assert.deepEqual(r.state,state)
  }
  assert.ok(workRun(l,i,state,cmd).passed)
})
test('№36 · проверка, установка и перечитывание — по одной цели без повторной записи',()=>{
  const l=workshops[10]()[34],i=13,t=l.steps[i],cmds=t.cmd.split(' && ')
  let s=workState(l,i)
  assert.ok(t.oneAtATime)
  for(const [j,cmd] of cmds.entries()){
    const example=workExample(l,i,s)
    assert.match(example.text,[/проверь.*копию/i,/замени.*файл/i,/перечитать/i][j])
    assert.equal(example.cmd,cmds.slice(j).join(' && '))
    const result=workRun(l,i,s,cmd)
    assert.equal(result.passed,j===2)
    assert.ok(!result.bad)
    s=JSON.parse(JSON.stringify(result.state))
  }
  assert.ok(s.reloaded)
})
test('№41 · разметка знакомого образа, границы предложены, решения и просмотр за учеником',()=>{
  const l=workshops[11]()[46],i=5,t=l.steps[i],s=workState(l,i)
  assert.deepEqual(t.groups.map(([start])=>start),[0,2,5])
  assert.deepEqual(t.values,['','','1','Enter','Enter',''])
  for(const bad of [t.values.join('|'),'g|n|1|Enter|Enter|w','g|n|1|0|Enter|p','g|n|1|Enter|300|p']){
    const r=workRun(l,i,s,bad)
    assert.ok(!r.passed)
    assert.deepEqual(r.state,s)
  }
  const draft=workRun(l,i,s,t.cmd)
  assert.ok(draft.passed&&draft.state.review&&!draft.state.written)
})
