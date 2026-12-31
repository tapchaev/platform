import test from 'node:test'
import assert from 'node:assert/strict'
import {playLessons,playState,playEnter,playShell,playMissing} from '../school/play-lessons.mjs'

const lesson=playLessons[4],n=lesson.steps.findIndex(s=>s.name==='Проверь дерево папок')
const step=lesson.steps[n],start=playState(lesson,n)

function run(state,line,done=false){
  const res=playShell(state,line)
  assert.equal(playMissing(step,res.state,res.out,res.seen)==='',done,line)
  return res.state
}

test('4 · три отдельных осмотра равносильны общему списку и рекурсивному обходу',()=>{
  const css=run(start,'ls css'),both=run(css,'ls js')
  assert.match(playMissing(step,both),/images/)
  assert.doesNotMatch(playMissing(step,both),/css|js/)
  run(JSON.parse(JSON.stringify(both)),'ls images',true)
  run(start,'ls css js images',true)
  run(start,'ls -R',true)
  run(run(start,'ls images js'),'ls ./css/',true)
})

test('4 · закладка без списка папок по-прежнему принимает общий осмотр',()=>{
  const {cwd,files}=start
  run({cwd,files},'ls css js')
  run({cwd,files},'ls -R',true)
})

test('4 · повтор, ошибка и просмотр имени файла не заменяют осмотр папки',()=>{
  let state=start
  for(const line of ['ls js','ls js','ls images','ls missing/css','ls css/main.css','ls'])state=run(state,line)
  run(state,'cd css && ls',true)
})

test('4 · сброс и смена шага забывают осмотры, исходное состояние сохраняется',()=>{
  const partial=run(start,'ls css js')
  run(start,'ls images')
  const next=playEnter(partial,lesson.steps[n+1])
  assert.deepEqual(next,{cwd:start.cwd,files:start.files})
  run(playEnter(next,step),'ls images')
})

test('4 · частичная ошибка ls не стирает увиденные папки, перенос строки не становится именем',()=>{
  const partial=run(start,'ls css js image')
  run(partial,'ls images',true)
  assert.equal(playShell(start,'mkdir first\nmkdir second'),null)
})
