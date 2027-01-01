import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {assessmentGate} from '../school/web-assessment.mjs'

// Control render, effect and the network clock independently.
function fixture(load,navigation='navigate'){
  let input,effect
  const doc={addEventListener:(_,fn)=>{input=fn},removeEventListener(){}}
  doc.defaultView={performance:{getEntriesByType:()=>[{type:navigation}]}}
  const events=[]
  const React={
    createElement:type=>type,
    useState:value=>[value,v=>events.push(v?'failed':'reset')],
    useReducer:()=>[0,()=>events.push('update')],
    useEffect:fn=>{effect=fn}
  }
  const check=()=>null
  const screen=assessmentGate(React,load,()=>events.push('install'),doc)(check)
  return {events,check,type:()=>input({target:{matches:()=>true}}),draw:()=>screen({}),subscribe:()=>effect()}
}

test('Самопроверка открывается, если загрузка закончилась между отрисовкой и подпиской',async()=>{
  const view=fixture(async()=>({}))
  view.type()
  assert.equal(view.draw(),'section')
  await flush()
  assert.deepEqual(view.events,['install'])
  view.subscribe()
  await flush()
  assert.deepEqual(view.events,['install','update'])
  assert.equal(view.draw(),view.check)
})

test('Уход до отказа сервера не сохраняет ошибку при следующем входе в самопроверку',async()=>{
  const first=Promise.withResolvers(),calls=[]
  const view=fixture(n=>{calls.push(n);return n===0?first.promise:Promise.resolve({})})
  assert.equal(view.draw(),'section')
  const leave=view.subscribe()
  leave()
  first.reject(Error('offline'))
  await flush()
  assert.deepEqual(view.events,[])
  assert.equal(view.draw(),'section')
  view.subscribe()
  await flush()
  assert.deepEqual(calls,[0,1])
  assert.deepEqual(view.events,['install','update'])
  assert.equal(view.draw(),view.check)
})

test('Быстрый возврат не наследует ещё не завершившийся запрос покинутого раздела',async()=>{
  const first=Promise.withResolvers(),calls=[]
  const view=fixture(n=>{calls.push(n);return n===0?first.promise:Promise.resolve({})})
  view.draw()
  view.subscribe()()
  view.draw()
  view.subscribe()
  await flush()
  first.resolve({})
  await flush()
  assert.deepEqual(calls,[0,1])
  assert.deepEqual(view.events,['install','update'])
})

test('После обновления страницы обходим сохранённый отказ модуля лишь при первом сбое',async()=>{
  const calls=[]
  const view=fixture(async n=>{calls.push(n);if(n===0)throw Error('cached');return {}},'reload')
  view.draw()
  view.subscribe()
  await flush()
  assert.equal(calls.length,2)
  assert.ok(calls[1]>1)
  assert.deepEqual(view.events,['install','update'])
})

test('Две подписки на одну самопроверку запрашивают модуль один раз',async()=>{
  const reply=Promise.withResolvers(),calls=[]
  const view=fixture(n=>{calls.push(n);return reply.promise})
  view.draw()
  const leave=view.subscribe()
  view.draw()
  view.subscribe()
  leave()
  reply.resolve({})
  await flush()
  assert.deepEqual(calls,[0])
  assert.deepEqual(view.events,['install','update'])
})

test('После тайм-аута запоздавший ответ не устанавливает задания поверх повторного запроса',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const first=Promise.withResolvers(),second=Promise.withResolvers()
  const view=fixture(n=>n?second.promise:first.promise)
  view.draw()
  const leave=view.subscribe()
  t.mock.timers.tick(30001)
  leave()
  assert.deepEqual(view.events,['failed'])
  view.draw()
  view.subscribe()
  first.resolve({})
  await flush()
  assert.deepEqual(view.events,['failed'])
  assert.equal(view.draw(),'section')
  second.resolve({})
  await flush()
  assert.deepEqual(view.events,['failed','install','update'])
  assert.equal(view.draw(),view.check)
})
