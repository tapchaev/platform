import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {adapt} from '../lab/practice-only/desktop/adapt.mjs'
import {checkExit} from '../lab/practice-only/launcher/desktop.mjs'

// Evaluate just the adapted exit snapshot with inert JS objects. Never import
// the server, bind a socket, inspect a real host or connect to a guest.
const input=readFileSync(new URL('../lab/pilot/server.mjs',import.meta.url),'utf8')
const adapted=adapt('server.mjs',input,{web:58618,agent:58715})
const body=adapted.match(/export (async function usage\(\)\{[\s\S]+?\n\})\nconst server=http\.createServer/)
assert.ok(body,'Проверь границы локального запроса на выход')

function fixture(){
  const calls=[],machines=[{id:'one'},{id:'two'}],sessions=[]
  const state={
    machines,busy:null,inventory:undefined,pending:null,phones:0,
    activeStates:new Set(['running','paused']),
    sessionCount:()=>sessions.length,sessionNames:()=>sessions.slice(),
    voiceConnected:()=>state.phones,
    status:async()=>{calls.push('status');return [{id:'one',state:'unavailable'}]},
    readInventory:async(items,read)=>{
      const result=[]
      for(const row of items)result.push(await read(row))
      return result
    },
    inspect:async machine=>{
      calls.push(machine.id)
      if(machine.error)throw Error('offline')
      return {state:machine.state}
    }
  }
  const usage=runInNewContext('('+body[1]+')',state)
  return {state,calls,machines,sessions,usage,leave:checkExit(usage)}
}

test('выход после просмотра каталога не проверяет VirtualBox и не опрашивает гостей',async()=>{
  const {leave,calls}=fixture()
  const result=await leave(false)
  assert.deepEqual(calls,[])
  assert.equal(result,'close')
})

test('занятый стенд и незаконченная инвентаризация исключают ещё один опрос при выходе',async()=>{
  const {state,leave,calls}=fixture()
  state.pending=Promise.resolve()
  assert.equal(await leave(false),'busy')
  state.pending=null
  state.inventory=[]
  state.busy={action:'prepare'}
  assert.equal(await leave(true),'busy')
  assert.deepEqual(calls,[])
})

test('открытый терминал или телефон требуют подтверждения даже без снимка машин',async()=>{
  const {state,leave,sessions,calls}=fixture()
  sessions.push('one')
  assert.equal(await leave(false),'confirm')
  sessions.length=0
  state.phones=1
  assert.equal(await leave(true),'confirm')
  assert.equal(await leave(true),'close')
  assert.deepEqual(calls,[])
})

test('после подключения выход учитывает свежие состояния и сбой чтения без проверки гостевой системы',async()=>{
  const {state,machines,calls,leave,usage}=fixture()
  state.inventory=machines.map(({id})=>({id,state:'poweroff'}))
  machines[0].state='running'
  machines[1].state='poweroff'
  const first=await usage()
  assert.deepEqual(calls,['one','two'])
  assert.deepEqual([...first.running],['one'])
  assert.equal(first.unknown,false)
  assert.equal(await leave(false),'confirm')
  machines[0].state='poweroff'
  machines[1].error=true
  assert.equal((await usage()).unknown,true)
  assert.equal(await leave(true),'confirm')
  machines[1].error=false
  assert.equal(await leave(false),'close')
  assert.ok(calls.every(id=>id==='one'||id==='two'))
})
