// The browser may leave a page while still writing a form. Reproduce the
// incomplete upload on an ephemeral loopback socket with no outside service.
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {request} from 'node:http'
import {createAccounts,openBase} from '../server/accounts.mjs'

async function local(t){
  const db=openBase(':memory:'),logs=[],sent=[],site='https://example.test'
  const server=createAccounts({db,site,sendCode:async message=>{sent.push(message)},pepper:'t'.repeat(40),
    consent:{version:'test',text:'Local fixture'},client:'demo',secret:'demo',
    log:event=>logs.push(event),serveCourse:()=>{throw Object.assign(Error('private fixture'),{code:'ECONNRESET'})}})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    server.closeAllConnections()
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  return {server,db,logs,sent,site,url:'http://127.0.0.1:'+server.address().port}
}

test('Прерванная отправка формы не создаёт профиль или код и отличается от ошибки сервера',{timeout:10000},async t=>{
  const {server,db,logs,sent,site,url}=await local(t)
  for(const [path,type] of [['/api/email/start','application/json'],['/api/login','application/x-www-form-urlencoded']]){
    const arrived=once(server,'request')
    const upload=request(url+path,{method:'POST',agent:false,headers:{
      origin:site,'content-type':type,'content-length':'512'}})
    upload.on('error',()=>{})
    upload.write('partial')
    const [req]=await arrived
    const closed=new Promise(resolve=>req.once('close',resolve))
    assert.equal(req.complete,false)
    upload.destroy()
    await closed
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(req.destroyed,true)
  }
  assert.deepEqual(logs,['request interrupted','request interrupted'])
  assert.deepEqual(sent,[])
  for(const table of ['users','logins','sessions'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0)
  assert.equal((await fetch(url+'/api/readyz')).status,200)
})
test('Сбой обработчика с тем же кодом сохраняет 500 и не публикует его текст',async t=>{
  const {logs,url}=await local(t)
  const response=await fetch(url+'/')
  assert.equal(response.status,500)
  assert.deepEqual(await response.json(),{error:'server'})
  assert.deepEqual(logs,['request failed'])
})
