import test from 'node:test'
import assert from 'node:assert/strict'
import {linuxCopy} from '../server/legacy-linux.mjs'
import {chapters} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workState,workRun} from '../school/workshops/engine.mjs'

const order=chapters.flatMap(({ids})=>ids)
const models=Object.assign({},...Object.values(workshops).map(create=>create()))

test('Linux · принимает только целые постоянные ID платных уроков',()=>{
  const coercion={valueOf(){throw Error('Не преобразовывать пользовательское значение')}}
  for(const id of [null,undefined,false,true,0,-1,1,2,3,4,50,5.25,NaN,Infinity,'5','11','../11','__proto__',5n,[11],coercion])
    assert.equal(linuxCopy(id),null)
  assert.deepEqual(order.slice(4).sort((a,b)=>a-b),Array.from({length:45},(_,i)=>i+5))
  assert.equal(linuxCopy(11).number,5)
  assert.equal(linuxCopy(5).number,26)
  assert.equal(linuxCopy(45).number,21)
  assert.equal(linuxCopy(6).number,22)
})

// Independently replay each line from the canonical bookmark, including the
// steps whose purpose is to observe a failure or an empty result.
function replay(lesson,index,step,state){
  const outputs=[]
  const lines=step.form?[step.cmd]:step.cmd.split(' && ')
  let last
  for(const [j,line] of lines.entries()){
    last=workRun(lesson,index,state,line)
    assert.equal(last.passed,j===lines.length-1,step.name)
    if(last.out)outputs.push(last.out)
    state=last.state
  }
  return {state,output:outputs.join('\n'),bad:last.bad}
}

function verifyPanels(text,panels,old=[]){
  for(const [i,[title,rows]] of panels.entries()){
    const prior=old[i]?.[0]===title?old[i][1]:[]
    for(const [label,value] of rows){
      if(prior.some(([key,was])=>key===label&&was===value))continue
      assert.ok(text.includes(title),title)
      assert.ok(text.includes(label+' — '+value),label)
    }
  }
}

function verifyInput(step,copy,state){
  if(!step.form){
    assert.equal(copy.answer,step.oneAtATime?step.cmd.replaceAll(' && ','\n'):step.cmd)
    return
  }
  const lines=copy.answer.split('\n'),answers=step.cmd.split('|')
  const values=typeof step.values==='function'?step.values(state):step.values
  assert.equal(answers.length,step.form.length)
  for(const [i,[,label]] of step.form.entries()){
    const group=step.groups?.find(([start])=>start===i)
    if(group)assert.equal(lines.shift(),group[1])
    assert.equal(lines.shift(),label+' — '+answers[i])
    assert.ok(copy.text.includes(label))
    if(values?.[i])assert.ok(copy.text.includes(label+' — '+values[i]))
  }
  assert.equal(lines.length,0)
}

for(const [n,id] of order.entries()){
  if(id<5)continue
  test('Linux №'+(n+1)+' · ID '+id+' · '+courseTitles[id],()=>{
    const source=models[id],copy=linuxCopy(id)
    assert.deepEqual(Object.keys(copy).sort(),['number','steps','summary','title'])
    assert.equal(copy.number,n+1)
    assert.equal(copy.title,courseTitles[id])
    assert.equal(copy.summary,source.end.join('\n'))
    assert.equal(copy.steps.length,source.steps.length)
    let previous
    for(const [i,step] of source.steps.entries()){
      const entry=copy.steps[i]
      assert.deepEqual(Object.keys(entry).sort(),['answer','hint','output','text','title'])
      for(const field of Object.values(entry)){
        assert.ok(typeof field==='string'&&field.trim())
        assert.doesNotMatch(field,/\[object Object\]|\bundefined\b|<script\b|export function |\bworkRun\(/i)
      }
      assert.equal(entry.title,step.name)
      assert.ok(entry.text.startsWith(step.text+'\n\n'),step.name)
      if(step.hint)assert.ok(entry.hint.includes(step.hint))
      for(const [part,why] of step.parts||[])assert.ok(entry.hint.includes('`'+part+'` — '+why))
      const state=workState(source,i),start=source.panels(state)
      verifyInput(step,entry,state)
      verifyPanels(entry.text,start,previous)
      const result=replay(source,i,step,state)
      assert.ok(entry.output.startsWith(result.output||'Тренажёр не вывел текста.'),step.name)
      previous=source.panels(result.state)
      verifyPanels(entry.output,previous,start)
    }
    const raw=JSON.stringify(copy)
    assert.deepEqual(JSON.parse(raw),copy)
    for(const [other,lesson] of Object.entries(models)){
      if(Number(other)===id)continue
      for(const {text} of lesson.steps)assert.ok(!raw.includes(JSON.stringify(text).slice(1,-1)),'Попал текст урока '+other)
    }
  })
}

test('Видны смена машины, условие из панели, ответ HTTP и тихие действия',()=>{
  const letter=linuxCopy(6).steps[16]
  assert.match(letter.text,/В письме — http:\/\/127\.0\.0\.1:48021\/\?p=81/)
  assert.match(letter.text,/student@reader-01/)
  assert.match(letter.output,/^HTTP\/1\.1 404 Not Found/)
  assert.match(letter.output,/<h1>Страница не найдена<\/h1>/)
  const report=linuxCopy(12).steps[8]
  assert.match(report.output,/Снимки в отчёте — 1 из 2/)
  assert.match(linuxCopy(27).steps[14].output,/^Тренажёр не вывел текста\./)
  assert.equal(linuxCopy(39).steps[0].answer,'Пункт загрузочного меню — Install\nНомер адаптера — 1\nНастройка сети — DHCP')
})

test('Одна копия не влияет на повторное чтение или соседний урок',()=>{
  const copy=linuxCopy(11)
  copy.steps[0].text='изменено при чтении'
  copy.steps.length=1
  const another=linuxCopy(11)
  assert.equal(another.steps.length,models[11].steps.length)
  assert.ok(another.steps[0].text.startsWith(models[11].steps[0].text))
  assert.equal(another.steps[0].answer,'pwd')
  assert.equal(another.steps[0].output,'/home/student/project_catalog')
  assert.equal(linuxCopy(35).title,courseTitles[35])
})
