import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter02} from '../school/workshops/02.mjs'
import {workEnter,workRun,workState} from '../school/workshops/engine.mjs'

// Keep the factory independent of module scope, as in the embedded lesson.
const lesson=Function('return ('+chapter02+')()')()[36]
const run=(n,line,state=workState(lesson,n))=>workRun(lesson,n,state,line)

test('поиск · обычный путь и закладки всех 19 шагов',()=>{
  assert.equal(lesson.steps.length,19)
  let state=lesson.start
  for(const [n,step] of lesson.steps.entries()){
    assert.deepEqual(state,workState(lesson,n))
    const r=run(n,step.cmd,state)
    assert.ok(r.passed,step.name)
    assert.equal(r.next??n+1,n+1)
    state=workEnter(lesson,n+1,r.state)
  }
  assert.ok(state.live&&state.small)
  assert.deepEqual(state.report,['/usr/local/bin/make-cover','/srv/photo/make-cover.conf'])
})

test('поиск · which -a на втором шаге уже показывает и первую команду, и все совпадения',()=>{
  const first=run(1,'which make-cover')
  assert.ok(first.passed)
  assert.equal(first.next??2,2)
  assert.ok(!run(2,'which make-cover',first.state).passed)
  const all=run(1,'which -a make-cover')
  assert.ok(all.passed)
  assert.equal(all.out.split('\n')[0],first.out)
  assert.equal(all.out,run(2,'which -a make-cover',first.state).out)
  assert.equal(all.next,3)
  assert.equal(lesson.steps[all.next].name,'Почему первой будет новая')
  assert.deepEqual(workEnter(lesson,all.next,all.state),workState(lesson,3))
  assert.ok(run(all.next,'printenv PATH',all.state).passed)
  assert.equal(run(2,'which -a make-cover').next??3,3)
  assert.equal(run(1,'which -a make-cover && ls -l /bin').next,3)
  const changed=run(1,'which -a make-cover && locate cover.jpg && which make-cover')
  assert.ok(changed.passed)
  assert.equal(changed.next,undefined)
  for(const cmd of ['which -a make-cover && неизвестно','which -a make-cover && locate cover.jpg','which -a other']){
    const r=run(1,cmd)
    assert.ok(!r.passed,cmd)
    assert.equal(r.next,undefined,cmd)
  }
})

test('поиск · один и тот же подсчёт требует разных исправлений для свежих снимков и всех файлов',()=>{
  const find='find . -type f -name "*.jpg"',recent=find+' -mtime -1',count=' | wc -l'
  const early=run(10,recent+count)
  assert.ok(!early.passed)
  assert.equal(early.out,'1')
  assert.match(early.advice,/без подсчёта/)
  assert.ok(run(10,recent,early.state).passed)
  const late=run(13,recent+count)
  assert.ok(!late.passed)
  assert.equal(late.out,'2')
  assert.match(late.advice,/убери.*-mtime -1.*wc -l/i)
  assert.doesNotMatch(late.advice,/без подсчёта/)
  const withLink=run(13,'find . -name "*.jpg"'+count)
  assert.ok(!withLink.passed)
  assert.equal(withLink.out,'4')
  assert.match(withLink.advice,/ссылк/)
  const fixed=run(13,find+count,late.state)
  assert.ok(fixed.passed)
  assert.equal(fixed.out,'3')
})
