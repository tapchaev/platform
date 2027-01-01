import test from 'node:test'
import assert from 'node:assert/strict'
import {completion,supplement} from '../tools/mvp-supplement.mjs'

test('Отчёт MVP отделяет пропущенные выпуск и откат от успешных проверок',()=>{
  const jobs=supplement({})
  assert.deepEqual(jobs.map(x=>x.label),['rollback','practice','tester-practice'])
  for(const item of jobs){
    assert.ok(item.reason)
    assert.ok(!item.args)
  }
  for(const key of ['MVP_PREVIOUS_FREE_WEB','MVP_PREVIOUS_FULL_WEB'])
    assert.throws(()=>supplement({[key]:'/one'}),/предыдущей/)
})
test('Откат и оба комплекта Lab включают шесть последовательных проверок',()=>{
  const dir='/sample folder/Архивы'
  const testers=dir+' для тестеров'
  const jobs=supplement({MVP_PREVIOUS_FREE_WEB:'/before/free',MVP_PREVIOUS_FULL_WEB:'/before/full',
    MVP_PRACTICE_DIR:dir,MVP_TESTER_PRACTICE_DIR:testers})
  assert.deepEqual(jobs,[
    {args:['--test','tests/mvp-rollback.mjs']},
    {args:['tests/mvp-rollback-browser.mjs']},
    {args:['-I','-B','-S','lab/practice-only/verify-desktop.py',dir,'--site-port','4173'],program:'python3'},
    {args:['tests/mvp-lab-desktop-archive.mjs',dir]},
    {args:['-I','-B','-S','lab/practice-only/verify-desktop.py',testers,'--tester-site'],program:'python3'},
    {args:['tests/mvp-lab-desktop-archive.mjs',testers,'--tester-site']}
  ])
})
test('Проверка одной Lab не подтверждает вторую. Комплекты лежат в разных каталогах',()=>{
  const folder='/build/Lab'
  const local=supplement({MVP_PRACTICE_DIR:folder})
  const testers=supplement({MVP_TESTER_PRACTICE_DIR:folder})
  assert.deepEqual(local.filter(j=>j.label).map(j=>j.label),['rollback','tester-practice'])
  assert.deepEqual(testers.filter(j=>j.label).map(j=>j.label),['rollback','practice'])
  assert.equal(testers.filter(j=>j.args?.includes('--tester-site')).length,2)
  assert.throws(()=>supplement({MVP_PRACTICE_DIR:folder,MVP_TESTER_PRACTICE_DIR:folder+'/.'}),/разные каталоги/)
})
test('Пропуск в полном прогоне даёт код 2, короткая проверка показывает тот же пропуск',()=>{
  const done=[{ok:true},{ok:true}]
  const incomplete=[...done,{ok:null,skipped:true,label:'tester-practice'}]
  assert.deepEqual(completion(done,true),{passed:2,skipped:0,code:0})
  assert.deepEqual(completion(incomplete,true),{passed:2,skipped:1,code:2})
  assert.deepEqual(completion(incomplete,false),{passed:2,skipped:1,code:0})
  for(const rows of [[],[...done,{ok:false}],[{ok:true,skipped:true},{ok:null}]]){
    assert.throws(()=>completion(rows,true),/ошибочный/)
  }
})
