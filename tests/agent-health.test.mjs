import {test} from 'node:test'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
import {name,probe,responder} from '../lab/pilot/agent-health.mjs'

test('Запуск · готов только слушающий агент, общий запрос для двух вкладок',async()=>{
 const child=new EventEmitter(),channel=new EventEmitter()
 let messages=0
 child.connected=channel.connected=true
 child.send=msg=>{messages++;queueMicrotask(()=>channel.emit('message',msg))}
 channel.send=msg=>queueMicrotask(()=>child.emit('message',msg))
 const listener={listening:false}
 responder(channel,listener)
 const ready=probe(child)
 assert.equal(await ready(),false)
 listener.listening=true
 assert.deepEqual(await Promise.all([ready(),ready()]),[true,true])
 assert.equal(messages,2)
 listener.listening=false
 assert.equal(await ready(),false)
 assert.equal(child.listenerCount('message'),0)
 assert.equal(child.listenerCount('disconnect'),0)
})
test('Запуск · ложный ответ, потеря процесса и таймаут не означают готовность',async()=>{
 const child=new EventEmitter()
 child.connected=true
 child.send=({id})=>{
  child.emit('message',{app:'other',id,listening:true})
  child.emit('message',{app:name,id:id-1,listening:true})
 }
 const ready=probe(child,40)
 assert.equal(await ready(),false)
 child.send=()=>child.emit('disconnect')
 assert.equal(await ready(),false)
 child.send=()=>{throw Error('Closed')}
 assert.equal(await ready(),false)
 child.send=(_,cb)=>cb(Error('Broken pipe'))
 assert.equal(await ready(),false)
 child.connected=false
 assert.equal(await ready(),false)
 assert.equal(child.listenerCount('message'),0)
 assert.equal(child.listenerCount('disconnect'),0)
})

