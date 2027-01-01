import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readLessons,editCourse} from '../school/course-copy.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {materials} from '../school/virtualbox/inputs.mjs'

const source=readFileSync(new URL('../school/platform.html',import.meta.url),'utf8')
const ox=readLessons(editCourse(source,materials))
const tasks=lessons.map(row=>({...practiceTask(row),inputs:ox[row.id].homework.inputs}))
const card=no=>tasks.find(t=>t.no===no)

test('Условия для ВМ не меняют номера, доступ и критерии 47 работ',()=>{
  assert.equal(tasks.length,47)
  let total=0
  for(const [i,row] of lessons.entries()){
    const {inputs,...task}=tasks[i]
    assert.deepEqual(task,practiceTask(row))
    total+=task.count
    if(inputs){
      assert.ok(inputs.text.length||inputs.before?.length)
      for(const line of [...inputs.before||[],...inputs.text,...inputs.samples])assert.equal(typeof line,'string')
      assert.doesNotMatch(JSON.stringify(inputs),/Что прислать на проверку|Разбор решения|example[0-9]+\.sh/)
    }
  }
  assert.equal(total,250)
})

test('№3 · сервер, исходные файлы и строки заданы до проверки',()=>{
  const {text,samples}=card(3).inputs
  for(const word of ['linux-01','student','daymayr_store','db/backup','db/current','scripts/init.sh','config/config.prod','logs/config'])
    assert.ok(text.join(' ').includes(word),word)
  assert.match(text.join(' '),/уже в db\/backup/)
  assert.equal(samples.length,2)
  for(const line of samples)assert.match(line,/^\(set -C; echo .*\)$/)
  assert.match(samples[0],/-- MySQL dump for daymayr_store.*database_dump\.sql/)
  assert.match(samples[1],/DB_HOST=localhost.*config\.example/)
  assert.doesNotMatch(samples.join('\n'),/\b(?:cp|mv|mkdir|touch)\b/)
})

test('№4 · выдаём восемь файлов и подготовку, раскладку делает ученик',()=>{
  const {text,samples}=card(4).inputs
  assert.match(text.join(' '),/прежней папке/)
  assert.equal(samples.length,1)
  assert.deepEqual(Array.from(samples[0].matchAll(/^  add (\S+)/gm),m=>m[1]),
    ['style.css','script.js','photo1.jpg','photo2.png','photo3.gif','index.html','about.html','contacts.html'])
  assert.match(samples[0],/set -C/)
  assert.doesNotMatch(samples[0],/\b(?:mv|cp)\b|preview\.jpg/)
})

test('№19 · исходные метрики и события открываются по учебному номеру',()=>{
  const {samples}=card(19).inputs
  assert.equal(card(19).id,42)
  assert.equal(samples.length,2)
  assert.match(samples[0],/cpu=/)
  assert.match(samples[1],/\[WARNING\][\s\S]*\[ERROR\]|\[ERROR\][\s\S]*\[WARNING\]/)
  assert.doesNotMatch(samples.join(''),/grep|cat >|EOF|sort -/)
})

test('Сборка остановится при потере исходных данных',()=>{
  for(const n of [3,4,19]){
    const lesson=lessons.find(x=>x.no===n)
    assert.throws(()=>materials(lesson.id,''),/исходн/i)
  }
})

test('Отсутствующее условие нельзя заменить файлами из разбора учителя',()=>{
  for(const id of [3,4,42]){
    const header='## Что прислать на проверку'
    const brief=ox[id].brief
    assert.ok(brief.includes(header))
    assert.throws(()=>materials(id,'Задание без данных\n'+header+'\n'+brief),/исходн/i)
  }
})
