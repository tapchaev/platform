import test from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough} from 'node:stream'
import {once} from 'node:events'
import {catalogue} from '../lab/practice-only/launcher/course.mjs'
import {checkExit,desktop} from '../lab/practice-only/launcher/desktop.mjs'

test('каталог без стенда обслуживает только свой локальный адрес, проверка готовности не меняет состояние',async t=>{
  let probes=0,loads=0
  const app=catalogue((req,res)=>{loads++;res.end('local')},async()=>{
    probes++
    return {agent:false,protocol:null,virtualbox:false}
  })
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(()=>app.close())
  const site='http://127.0.0.1:'+app.address().port
  assert.equal(await (await fetch(site)).text(),'local')
  assert.deepEqual([probes,loads],[0,1])
  const result=await fetch(site+'/lab-status')
  assert.match(result.headers.get('cache-control'),/no-store/)
  assert.deepEqual(await result.json(),{agent:false,protocol:null,virtualbox:false})
  assert.equal((await fetch(site+'/lab-status',{method:'POST'})).status,405)
  assert.deepEqual([probes,loads],[1,1])
})

test('рабочее окно не завершает занятую операцию, изменение сессии требует нового подтверждения',async()=>{
  let state={busy:true}
  const leave=checkExit(async()=>state)
  assert.equal(await leave(false),'busy')
  state={busy:false,unknown:false,sessions:1,phones:0,running:[]}
  assert.equal(await leave(true),'confirm')
  state.sessions=2
  assert.equal(await leave(true),'confirm')
  assert.equal(await leave(true),'close')
  state.unknown=true
  assert.equal(await leave(false),'confirm')
  state={...state,unknown:false,sessions:0}
  assert.equal(await leave(false),'close')
})

test('по локальному каналу управления доступны только выход и подтверждение',async()=>{
  const stream=new PassThrough()
  let reads=0
  const events=[]
  const result=desktop(async()=>{reads++;return {busy:false,sessions:1,running:[]}},stream,m=>events.push(m))
  stream.end('update\ninstall-virtualbox\nunknown\nquit\nconfirm\n')
  await result
  assert.equal(reads,2)
  assert.deepEqual(events,[{status:'confirm'}])
})
