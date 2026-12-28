import test from 'node:test'
import assert from 'node:assert/strict'
import {createConnection} from 'node:net'
import {once} from 'node:events'
import {PassThrough} from 'node:stream'
import {company,plan,workstation,inspectCompany} from '../lab/pilot/company.mjs'
import {machines} from '../lab/pilot/machines.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {sshTarget} from '../lab/pilot/desk.mjs'
const ids=company.map(s=>s.id)
const inventory=(active=[],setup={})=>machines.map(m=>({...m,state:active.includes(m.id)?'running':'poweroff',ready:active.includes(m.id),...setup[m.id]}))

test('Company reuses four trained servers, the host is the workstation',()=>{
 assert.deepEqual(ids,['final-01','net-01','pbx-01','monitor-01'])
 assert.deepEqual(lessons.find(t=>t.n===49).ids,['final-01'])
 for(const id of ids)assert.equal(sshTarget(49,id)?.id,id)
 for(const id of ['client-01','mail-01','voice-01','linux-01'])assert.equal(sshTarget(49,id),undefined)
 assert.deepEqual(lessons.filter(t=>t.ids.includes('client-01')).map(t=>t.n),[20,22,23,24,25])
 assert.equal(sshTarget(20,'pbx-01'),undefined)
})

test('Only the four company servers share the larger limit, including resumed machines',()=>{
 assert.match(plan(inventory(),['pbx-01'],6).reason,/памяти/)
 assert.match(plan(inventory(['linux-01']),['pbx-01'],8).reason,/памяти/)
 assert.deepEqual(plan(inventory(),ids,16),{ram:12,limit:4,reason:''})
 assert.equal(plan(inventory(ids.slice(0,3)),ids,16).reason,'')
 assert.match(plan(inventory(),ids,8).reason,/12 ГиБ/)
 assert.match(plan(inventory([],{'net-01':{ram:3}}),ids,16).reason,/13 ГиБ/)
 assert.match(plan(inventory(['linux-01']),ids,32).reason,/linux-01/)
 assert.match(plan(inventory(ids),['client-01'],64).reason,/client-01/)
 assert.ok(plan(inventory(['net-01'],{'client-01':{state:'paused'}}),['final-01'],64).reason)
 assert.equal(plan(inventory(['client-01']),['net-01'],8).reason,'')
 assert.equal(plan(inventory(['net-01','final-01']),['monitor-01'],12).reason,'')
 assert.ok(plan(inventory([],{'net-01':{state:'unavailable'}}),ids,32).reason)
})

test('The workstation binds loopback and relays only to fixed services. Closing drops the sockets',async t=>{
 const seen=[]
 const local=workstation(dest=>{
  seen.push(dest)
  const pipe=new PassThrough()
  return {stdin:pipe,stdout:pipe,kill:()=>pipe.destroy(),on:()=>{}}
 },[0,0,0])
 t.after(()=>local.close())
 const endpoints=await local.open()
 assert.equal(endpoints.length,3)
 for(const {address,port} of endpoints){
  assert.equal(address,'127.0.0.1')
  const s=createConnection({host:address,port})
  await once(s,'connect')
  s.write('hello')
  assert.equal(String((await once(s,'data'))[0]),'hello')
  s.destroy()
 }
 assert.deepEqual(seen,['192.168.56.53:53','192.168.56.53:445','127.0.0.1:8846'])
 assert.equal(local.active(),true)
 local.close()
 assert.equal(local.active(),false)
})
test('Readiness alone never proves that services work',async()=>{
 const result=await inspectCompany(inventory(['final-01','net-01','pbx-01']),async m=>{
  if(m.id==='final-01')return 'nginx\nphp\nmaria'
  if(m.id==='net-01')return 'dns\nsmb'
  throw Error('unavailable')
 },async()=>{throw Error('PBX failed')})
 assert.deepEqual(result['net-01'],['dns','smb'])
 assert.deepEqual(result['final-01'],['nginx','php','maria'])
 assert.equal(result['pbx-01'],null)
 assert.equal(result['monitor-01'],undefined)
})

test('The workstation makes only explicit, fixed requests and reports actual HTTP errors',async()=>{
 const {probePages}=await import('../lab/pilot/company.mjs')
 const calls=[]
 const request=async url=>{
  calls.push(url)
  if(url.includes('48045'))throw Error('offline')
  return url.includes('48047')?302:200
 }
 const result=await probePages(inventory(ids),false,request)
 assert.deepEqual(result,{'final-01':200,'monitor-01':302,'pbx-01':0})
 assert.deepEqual(calls,['https://127.0.0.1:48449/','http://127.0.0.1:48045/','http://127.0.0.1:48047/zabbix/'])
 assert.deepEqual(await probePages(inventory(['net-01']),true,request),{'net-01':200})
 assert.equal(calls.at(-1),'http://127.0.0.1:48446/')
})
test('Partially opened workstation is rolled back on a port conflict',async t=>{
 const {createServer}=await import('node:net')
 const other=createServer().listen(0,'127.0.0.1')
 t.after(()=>other.close())
 await once(other,'listening')
 const local=workstation(undefined,[0,other.address().port,0])
 t.after(()=>local.close())
 await assert.rejects(local.open(),/уже занят/)
 assert.equal(local.active(),false)
})
