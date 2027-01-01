import test from 'node:test'
import assert from 'node:assert/strict'
import {playLessons,playState} from '../school/play-lessons.mjs'
import {practiceSession} from './mvp-play-fixture.mjs'

const lesson=playLessons[4],name='Проверь дерево папок'
const bookmark=lesson.steps.findIndex(s=>s.name===name)
const start=playState(lesson,bookmark)

for(const [n,first,second,dir] of [[6,'script.js','analytics.js','js/'],[7,'logo.svg','background.jpg','images/']]){
  const step=lesson.steps[n]
  test('№4 · '+step.name+' · забытая папка не оставляет подсказку к утраченному файлу',()=>{
    const p=practiceSession(4,step.name)
    const damaged=p.send('mv '+first+' '+second)
    assert.ok(!damaged.error,'Восстановление уже объяснено над терминалом')
    const error=p.reload()
    assert.equal(error.advanced,0)
    assert.match(error.text,/перезапис|замен|пропал/i)
    assert.ok(error.text.includes(second))
    assert.equal(error.example,undefined)
    assert.ok(error.text.includes(first)&&error.text.includes(dir))
    assert.ok(error.text.length<140)
    const previous=p.saved()
    const restored=p.click('Восстановить файлы задания')
    assert.equal(restored.advanced,0)
    assert.deepEqual(p.saved().state,previous.start)
    assert.deepEqual(p.saved().log,previous.log)
    assert.equal(p.saved().n,n)
    assert.equal(p.send('mv '+first+' '+second+' '+dir).advanced,1)
  })
  test('№4 · '+step.name+' · если у ученика есть копия, откат не требуется',()=>{
    const p=practiceSession(4,step.name)
    p.send('cp '+second+' запас')
    p.send('mv '+first+' '+second)
    assert.doesNotMatch(p.reload().text,/данные потеряны|пропал|содержимое .*замен/i)
    p.send('mv '+second+' '+dir+first)
    assert.equal(p.send('mv запас '+dir+second).advanced,1)
  })
}

// Each command goes through the real lesson handler and a fresh bookmark read.
function session(state=start){
  const practice=practiceSession(4,name,state)
  return line=>{
    practice.send(line)
    practice.reload()
    return practice.saved()
  }
}

test('№4 · три осмотра зачтены сразу, опечатка и список файлов остаются в терминале',()=>{
  const send=session()
  const {n,log}=send('ls css js images image')
  assert.equal(n,bookmark+1)
  assert.equal(log.at(-1).bad,true)
  assert.match(log.at(-1).out,/cannot access 'image'/)
  for(const name of ['main.css','analytics.js','logo.svg'])assert.ok(log.at(-1).out.includes(name))
  assert.equal(send('pwd').n,bookmark+1)
})

test('№4 · незавершённый осмотр переживает возврат и завершается только на последней папке',()=>{
  const send=session()
  assert.equal(send('ls css js image').n,bookmark)
  assert.equal(send('pwd').n,bookmark)
  assert.equal(send('cd images').n,bookmark)
  assert.equal(send('ls . typo').n,bookmark+1)
})

test('№4 · в старой закладке с пустым остатком pwd не заменяет осмотр',()=>{
  const send=session({...start,unlisted:[]})
  assert.equal(send('pwd').n,bookmark)
  assert.equal(send('ls').n,bookmark)
  assert.equal(send('ls -R').n,bookmark+1)
})
