import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {playLessons} from '../school/play-lessons.mjs'

const table=file=>readFileSync(new URL('../docs/audit/2026-12-31/'+file+'.tsv',import.meta.url),'utf8')
  .trim().split('\n').slice(1).map(line=>line.split('\t'))
const value=s=>Number(s.replace(',','.'))
const linux=chapters.flatMap(t=>t.ids).map(String)
const ids={Linux:linux,'Сети':networks.map(t=>String(t.id)),
  'Приложение':apps.map(t=>'app-'+t.id),'Быстрые пробы':['foto','sait','avariya','sluzhba']}

test('ведомость оценок · 71 занятие, порядок на экране, постоянный ID и арифметика срезов',()=>{
  const occurrences=new Set(),sources=new Map()
  for(const [domain,round,no,id,title,...tail] of table('scores')){
    assert.equal(ids[domain]?.[Number(no)-1],id,[domain,no,id].join(' '))
    const report=tail.pop(),sum=value(tail.pop()),scores=tail.map(value)
    assert.equal(scores.length,9)
    assert.ok(scores.every(x=>Number.isInteger(4*x)&&x>=0&&x<=1),title)
    assert.equal(scores.reduce((a,b)=>a+b),sum,title)
    const key=[domain,no,round].join('/')
    assert.ok(!occurrences.has(key),key)
    occurrences.add(key)
    assert.match(report,/^accept-g[1-7][a-z]?\.md$/)
    const task=domain+'/'+id
    sources.set(task,(sources.get(task)||0)+1)
  }
  assert.equal(sources.size,71)
  for(const [task,count] of sources)assert.ok(count>=2,task+' · нет независимого повтора')
})

test('ведомость браузера · размеры, число шагов и полей сверены с текущими упражнениями',()=>{
  const models=Object.assign({},playLessons,...Object.values(workshops).map(create=>create()))
  const seen=new Set()
  for(const [width,no,id,count,commands,forms,hints,examples,past,modes,goal,answers,entry,status] of table('controls')){
    const key=width+'/'+id
    assert.ok(['1440','320'].includes(width)&&!seen.has(key),key)
    assert.equal(linux[Number(no)-1],id)
    seen.add(key)
    assert.equal(Number(count),Number(commands)+Number(forms),key)
    assert.ok(Number(hints)>0&&hints===examples,key)
    assert.ok(Number(past)>0,key)
    assert.equal(Number(modes),Number(no)>=3?2:0,key)
    assert.equal(Number(goal),Number(no)>=3?1:0,key)
    if(Number(no)>=3){
      assert.equal(Number(count),models[id].steps.length,key)
      assert.equal(Number(forms),models[id].steps.filter(t=>t.form).length,key)
      assert.equal(answers,'2',key)
    }else assert.equal(answers,'0',key)
    assert.equal(entry,'1',key)
    assert.equal(status,'пройдено',key)
  }
  assert.equal(seen.size,98)
})
