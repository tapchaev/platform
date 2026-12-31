import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {lessonGoals} from '../school/trail/lesson-goals.mjs'

const order=chapters.flatMap(c=>c.ids)

test('Linux · для каждого постоянного ID есть одна своя короткая цель разбора',()=>{
  assert.equal(order.length,49)
  assert.deepEqual(new Set(Object.keys(lessonGoals)),new Set(order.map(String)))
  assert.equal(new Set(Object.values(lessonGoals)).size,order.length)
  for(const [i,id] of order.entries()){
    const goal=lessonGoals[id],label='Урок '+(i+1)+' (ID '+id+') · '+goal
    assert.ok(goal.length>=55&&goal.length<=100,label)
    assert.match(goal,/^[А-ЯЁ][а-яё]+шь(?:ся)?,? [^.!?\n]+\.$/u,label)
    assert.doesNotMatch(goal,/\s{2}|[<>`]|https?:\/\/|VirtualBox|\b(?:ISO|VM|Lab)\b| ВМ[ .,]|виртуальн|\bssh \S+@/i,label)
  }
})

test('Linux · в карточке показан результат разбора, для склада отдельно указан сервер',()=>{
  // Display positions here intentionally exercise the same ID lookup as the home page.
  const at=n=>lessonGoals[order[n-1]]
  assert.match(at(1),/сервер.*имен.*папк/i)
  assert.match(at(2),/фото.*коллекц/i)
  assert.match(at(3),/витрин.*тренажёр.*склад.*отдельном сервере/i)
  assert.match(at(5),/обложк/i)
  assert.doesNotMatch(at(5),/уч[её]тн|уч[её]тк/i)
  assert.match(at(6),/обложк.*оригинал/i)
  assert.match(at(7),/обложк.*снимк/i)
  assert.match(at(21),/портал/i)
  assert.match(at(22),/цен.*размер/i)
  assert.match(at(30),/замер/i)
  assert.doesNotMatch(at(31),/ускоришь/i)
  assert.match(at(42),/установк.*Debian.*мест/i)
  assert.match(at(44),/касс.*кухн/i)
  assert.doesNotMatch(at(44),/слыш|услыш/i)
  assert.match(at(45),/звонк.*отдел/i)
  assert.match(at(46),/писем.*внутри/i)
  assert.match(at(49),/визит.*баз/i)
})
