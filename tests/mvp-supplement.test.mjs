import test from 'node:test'
import assert from 'node:assert/strict'
import {supplement} from '../tools/mvp-supplement.mjs'

test('Отчёт MVP отделяет пропущенные выпуск и откат от успешных проверок',()=>{
  const jobs=supplement({})
  assert.deepEqual(jobs.map(x=>x.label),['rollback','practice'])
  for(const item of jobs){
    assert.ok(item.reason)
    assert.ok(!item.args)
  }
  for(const key of ['MVP_PREVIOUS_FREE_WEB','MVP_PREVIOUS_FULL_WEB'])
    assert.throws(()=>supplement({[key]:'/one'}),/предыдущей/)
})
test('Оба выпуска и настоящий локальный комплект включают четыре последовательные проверки',()=>{
  const dir='/sample folder/Архивы'
  const jobs=supplement({MVP_PREVIOUS_FREE_WEB:'/before/free',MVP_PREVIOUS_FULL_WEB:'/before/full',MVP_PRACTICE_DIR:dir})
  assert.deepEqual(jobs,[
    {args:['--test','tests/mvp-rollback.mjs']},
    {args:['tests/mvp-rollback-browser.mjs']},
    {args:['-I','-B','-S','lab/practice-only/verify-desktop.py',dir,'--site-port','4173'],program:'python3'},
    {args:['tests/mvp-lab-desktop-archive.mjs',dir]}
  ])
})
