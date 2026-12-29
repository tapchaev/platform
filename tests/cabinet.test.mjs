import {test} from 'node:test'
import assert from 'node:assert/strict'
import {topics,createTopicMap} from '../school/cabinet/topics.mjs'
import {chapters} from '../school/path.mjs'
import {cards} from '../school/review/cards.mjs'
import {netCards} from '../school/net/cards.mjs'
import {appCards} from '../school/app/cards.mjs'

const map=createTopicMap(topics,chapters),order=chapters.flatMap(c=>c.ids),all=[...cards,...netCards,...appCards]
const state=(done,records={},next=order.find(id=>!done.includes(id)))=>Object.fromEntries(map.read(new Set(done),next,
  {unlocked:all.filter(c=>done.includes(c.lesson)).map(c=>({...c,record:records[c.id]||null}))}).map(t=>[t.id,t]))

test('каждый урок стоит в одной теме, по порядку, у каждого вопроса есть тема',()=>{
  assert.deepEqual(topics.flatMap(t=>t.chapters),chapters.map(c=>c.id))
  assert.deepEqual(map.read(new Set,1,{unlocked:[]}).flatMap(t=>t.ids),order)
  for(const c of all)assert.ok(map.of(c.lesson),c.id)
  assert.equal(map.of('net-3').id,'net')
  assert.equal(map.of('app-2').id,'app')
  // Точки идут от города вверх и остаются на холсте.
  for(const [i,t] of topics.entries()){assert.ok(t.x>60&&t.x<615&&t.y>20&&t.y<1180);if(i)assert.ok(t.y<topics[i-1].y)}
})
test('«знаешь» требует всех уроков и верного ответа на каждый вопрос',()=>{
  const done=order.slice(0,16),mine=cards.filter(c=>map.of(c.lesson).id==='rights')
  const right=Object.fromEntries(mine.map(c=>[c.id,{stage:1,due:1}]))
  assert.equal(state(done).rights.is,'passed')
  assert.equal(state(done,right).rights.is,'know')
  const one=state(done,{...right,[mine[2].id]:{stage:0,due:1}}).rights
  assert.equal(one.is,'weak')
  assert.deepEqual(one.missed.map(c=>c.id),[mine[2].id])
  assert.deepEqual([state(done).logs.is,state(done).site.is,state([]).files.is],['here','ahead','here'])
  // Ошибка в начатой теме видна и тогда, когда следующий урок в другом месте.
  assert.equal(state([29],{'case-29':{stage:0,due:1}},1).rights.is,'weak')
  assert.equal(state([29],{},1).rights.is,'ahead')
  assert.equal(state(['net-1'],{[netCards.find(c=>c.lesson==='net-1').id]:{stage:0,due:1}}).net.is,'weak')
})
