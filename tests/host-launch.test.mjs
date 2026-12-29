// Run the actual HTTP request handler, inventory and startvm adapter in
// memory. No listener, VBoxManage, SSH process or user's VM directory.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {syncBuiltinESMExports} from 'node:module'
import {promisify} from 'node:util'
import {Readable} from 'node:stream'
import {randomUUID} from 'node:crypto'
import {mkdtemp,writeFile,mkdir,rm,realpath} from 'node:fs/promises'
import path from 'node:path'
import child from 'node:child_process'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import http from 'node:http'
import os from 'node:os'
import timers from 'node:timers/promises'

test('локальный агент · ни одной команды управления до допуска, выключение работает при перегрузке',async t=>{
 const dir=await realpath(await mkdtemp(path.join(os.tmpdir(),'daymayr-budget-')))
 const mask=process.umask()
 t.after(async()=>{t.mock.restoreAll();syncBuiltinESMExports();process.umask(mask);await rm(dir,{recursive:true,force:true})})
 // Outside macOS an unbundled checkout has no system SSH fallback.
 // Advertise only the package helper, whose execution is intercepted below.
 const exists=fs.existsSync
 const helper=fileURLToPath(new URL('../lab/pilot/bin/lab-tool'+(process.platform==='win32'?'.exe':''),import.meta.url))
 if(process.platform!=='darwin')t.mock.method(fs,'existsSync',f=>f===helper||exists(f))
 const fake=(key,value)=>t.mock.method(os,key,()=>value)
 const root=path.join(dir,'.cyborg-obarg/pilot/vbox')
 const all=new Map(),history=[]
 const GiB=2**30
 let room=0,probes=0,dropAt=Infinity,failInfo=false,crash=false
 fake('homedir',dir);fake('totalmem',16*GiB);fake('loadavg',[0,0,0])
 function available(){return ++probes>=dropAt?0:room}
 t.mock.method(os,'freemem',available)
 t.mock.method(http.Server.prototype,'listen',function(){return this})
 t.mock.method(timers,'setTimeout',()=>Promise.resolve())
 t.mock.method(child,'spawn',()=>assert.fail('spawn'))
 t.mock.method(globalThis,'fetch',()=>assert.fail('network'))
 const machine=async(id,state='poweroff',memory=2048)=>{
  const uuid=randomUUID(),folder=path.join(root,'seed',id),config=path.join(root,'machines',id+'.vbox')
  await mkdir(folder,{recursive:true});await mkdir(path.dirname(config),{recursive:true})
  await writeFile(path.join(folder,'record.json'),JSON.stringify({uuid,ready:true}))
  await writeFile(config,'')
  const m={id,state,memory,uuid,config};all.set(uuid,m)
  return m
 }
 const linux=await machine('linux-01'), disk=await machine('disk-01'), final=await machine('final-01')
 const other=await machine('web-01'),pbx=await machine('pbx-01','poweroff',5120)
 const client=await machine('client-01'),net=await machine('net-01')
 const fakeExec=(program,args,opts,reply)=>({stdin:{on(){},end(input=''){
  const [op,uuid]=args,m=all.get(uuid)
  const ok=value=>queueMicrotask(()=>reply(null,value,''))
  if(op==='--version')return ok('7.2.24')
  if(op==='showvminfo'){
   assert(m)
   if(crash&&m===other)return queueMicrotask(()=>reply(Object.assign(Error('lost service'),{signal:'SIGSEGV'}),'','crash'))
   if(failInfo&&m===other)return queueMicrotask(()=>reply(Error('unknown'),'','cannot read'))
   return ok('UUID="'+uuid+'"\nCfgFile="'+m.config+'"\nVMState="'+m.state+'"\nmemory='+m.memory)
  }
  if(op==='startvm'){history.push('boot:'+m.id);m.state='running';return ok('')}
  if(/ssh(\.exe)?$/i.test(program)||program===helper){
   if(input.includes('/proc/sys/kernel/random/boot_id'))return ok('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
   if(input.startsWith('if test -f /etc/systemd/system/daymayr-pbx.service'))return ok('done')
   if(input.includes('systemctl enable --now daymayr-pbx')){history.push('nested');return ok('')}
   if(input.includes('systemctl poweroff')){
    history.push('shutdown');linux.state='poweroff';return ok('')
   }
   if(input.startsWith('if command -v tree'))return ok('ready')
   return ok('dirs\ndbdirs\ninit\ndump\ncopy\nlogs\nmount\ntype\npersist\nauto\nnginx\nmaria\nphp\ndb\nredirect\ncert\nshop\ncounter\nsecret\ndomain-ok')
  }
  history.push('unexpected:'+op)
  queueMicrotask(()=>reply(Error('unexpected program'),'','unexpected program'))
 }}})
 fakeExec[promisify.custom]=async path=>{
  if(path==='/usr/sbin/sysctl')return {stdout:'used = 0.00M\n1\n'}
  if(path==='/usr/bin/pgrep')throw Object.assign(Error(),{code:1})
  if(path==='/usr/bin/vm_stat')return {stdout:`(page size of 16384 bytes)
Pages free: ${available()/16384}.
Pages inactive: 0.
Pages purgeable: 0.
File-backed pages: 0.`}
  throw Error('unexpected command')
 }
 // A plain function, not a TestContext proxy, preserves promisify.custom.
 const original=child.execFile
 t.after(()=>{child.execFile=original;syncBuiltinESMExports()})
 child.execFile=fakeExec
 syncBuiltinESMExports()
 const {labServer,usage}=await import('../lab/pilot/server.mjs')
 assert.equal(labServer.listening,false)
 const handle=labServer.listeners('request')[0]
 const headers={host:'127.0.0.1:58715',origin:'http://127.0.0.1:58715','sec-fetch-site':'same-origin','content-type':'application/json'}
 const request=async(url,body)=>{
  const request=Object.assign(Readable.from(body?[JSON.stringify(body)]:[]),{method:body?'POST':'GET',headers,url})
  let result,status
  await handle(request,{writeHead(code){status=code},end(v){result=v}})
  assert.equal(status,body?202:200)
  return url==='/'?String(result):JSON.parse(result)
 }
 headers['x-daymayr']=(await request('/')).match(/name="link" content="([^"]+)"/)[1]
 if(process.platform==='darwin'){
  const state=await request('/api/state')
  assert.match(state.project.launch.reason,/отдельно/)
 }
 const run=async(action,n,id,extra={})=>{
  const {serial}=await request('/api/action',{action,n,id,...extra})
  const until=Date.now()+5000
  while(Date.now()<until){
   await new Promise(resolve=>setTimeout(resolve,5))
   const state=await request('/api/state')
   if(!state.busy){
    assert.equal(state.notice.serial,serial)
    return state
   }
  }
  assert.fail('agent did not finish '+action)
 }
 const denied=async(...args)=>{
  const state=await run(...args)
  assert.equal(state.notice.ok,false,args[0])
  assert.match(state.notice.text,/доступно|памяти|отдельно/,args[0]+': '+state.notice.text)
  assert.deepEqual(history,[])
  return state
 }
 const first=await denied('start',3,linux.id)
 assert.deepEqual(first.project.switchLessons,[])
 await denied('create',3,linux.id)
 for(const action of ['boot','example','own'])await denied(action,3)
 await denied('project-start',49)
 linux.state='running'
 await denied('restart',3,linux.id)
 other.state='running'
 await denied('start',36,disk.id,{replace:other.id})
 const busyPair=await denied('switch',36)
 assert.ok(busyPair.project.switchLessons.includes(36))
 assert.ok(!busyPair.project.switchLessons.includes(3))
 linux.state=other.state='poweroff'
 for(const [m,n,action]of [[disk,36,'verify-restart'],[final,49,'verify-shop']]){
  m.state='running'
  const state=await run('check',n)
  assert.equal(state.notice.ok,true)
  const rejected=await denied(action,n)
  assert.deepEqual(rejected.checks[n],state.checks[n])
  m.state='poweroff'
 }
 pbx.state='running'
 await denied('prepare',45)
 room=GiB
 await denied('prepare',45)
 room=12*GiB;probes=0;dropAt=2
 await denied('prepare',45)
 assert.equal(probes,2)
 dropAt=Infinity
 assert.equal((await run('prepare',45)).notice.ok,true)
 assert.deepEqual(history.splice(0),['nested'])
 pbx.state='poweroff'
 probes=0;room=12*GiB;dropAt=2
 await denied('start',3,linux.id)
 assert.equal(probes,2)
 dropAt=Infinity;probes=0
 const success=await run('start',3,linux.id)
 assert.equal(success.notice.ok,true,success.notice.text)
 assert.deepEqual(history.splice(0),['boot:linux-01'])
 room=0
 const stopped=await run('stop',3,linux.id)
 assert.equal(stopped.notice.ok,true,stopped.notice.text)
 assert.deepEqual(history.splice(0),['shutdown'])
 assert.equal(linux.state,'poweroff')
 room=12*GiB;probes=0;dropAt=3
 const pair=await run('boot',25)
 assert.equal(pair.notice.ok,false)
 assert.match(pair.notice.text,/доступно/)
 assert.deepEqual(history.splice(0),['boot:client-01'])
 assert.equal(client.state,'running');assert.equal(net.state,'poweroff')
 client.state='poweroff';dropAt=Infinity;failInfo=true
 assert.equal((await usage()).unknown,true)
 assert.equal((await run('halt',3)).notice.ok,false)
 assert.equal((await run('start',3,linux.id)).notice.ok,false)
 assert.deepEqual(history,[])
 failInfo=false;linux.state='running'
 assert.ok((await usage()).running.includes(linux.id))
 crash=true
 assert.equal((await usage()).unknown,true)
 assert.equal((await usage()).unknown,true)
 assert.ok((await request('/api/state')).vms.find(v=>v.id===linux.id).mayStop)
 assert.equal((await run('stop',3,linux.id)).notice.ok,true)
 assert.deepEqual(history.splice(0),['shutdown'])
 assert.equal(linux.state,'poweroff')
 assert.equal((await run('start',3,linux.id)).notice.ok,false)
 assert.deepEqual(history,[])
})
