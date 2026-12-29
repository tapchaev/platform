import test from 'node:test'
import assert from 'node:assert/strict'
import {byID} from '../lab/pilot/machines.mjs'
import {snapshotEntries,checkpoint,sshTarget,services,validSize,activeStates} from '../lab/pilot/desk.mjs'

const uuid='00000000-0000-4000-8000-000000000001'
const tree='SnapshotName="DAYMAYR-2026-12-27T13-01-21-013Z"\nSnapshotUUID="'+uuid+'"\nSnapshotName-1="personal"\nSnapshotUUID-1="00000000-0000-4000-8000-000000000002"\nCurrentSnapshotUUID="'+uuid+'"'
test('only course snapshots with a matching UUID on this machine can be restored',async()=>{
 assert.deepEqual(snapshotEntries(tree),[{name:'DAYMAYR-2026-12-27T13-01-21-013Z',uuid}])
 const calls=[]
 const run=async(...args)=>{calls.push(args);return tree}
 const vm={state:'poweroff',rec:{uuid:'test'}}
 await assert.rejects(checkpoint({...vm,state:'running'},'restore',uuid,run))
 assert.equal(calls.length,0)
 await assert.rejects(checkpoint(vm,'restore',uuid.replace(/1$/,'2'),run))
 assert.equal(calls.length,1)
 await checkpoint(vm,'restore',uuid,run)
 assert.deepEqual(calls.at(-1),['snapshot','test','restore',uuid])
 await checkpoint(vm,'snapshot',null,run)
 assert.match(calls.at(-1)[3],/^DAYMAYR-/)
 assert.equal(activeStates.has('paused'),true)
})
test('SSH sessions are limited to the lesson machines and fixed local destinations',()=>{
 assert.equal(sshTarget(1,'linux-01'),undefined)
 assert.equal(sshTarget(20,'linux-01'),undefined)
 assert.equal(sshTarget(20,'net-01'),byID('net-01'))
 assert.equal(sshTarget(20,'client-01'),byID('client-01'))
 assert.equal(sshTarget(3,'student@127.0.0.1'),undefined)
 assert.ok(validSize({cols:92,rows:24}))
 assert.ok(!validSize({cols:1e6,rows:25}))
 assert.ok(!validSize({cols:80,rows:'25'}))
})
test('service signals come from the guest without a synthetic HTTP visit',async()=>{
 const state=await services(byID('final-01'),async (m,cmd)=>{
   assert.equal(m.id,'final-01')
   assert.doesNotMatch(cmd,/curl|wget|start|stop/)
   return 'inactive\nactive\nfailed'
 })
 assert.deepEqual(state,{nginx:false,php:true,maria:false})
 assert.equal(await services(byID('linux-01'),()=>assert.fail()),null)
 assert.equal(await services(byID('final-01'),async()=>{throw Error('offline')}),null)
})
test('HTTPS probe reports a real status and verifies the collection separately',async()=>{
 const {probeShop}=await import('../lab/pilot/desk.mjs')
 assert.deepEqual(await probeShop(async()=>'local\n<h1>DAYMAYR Boutique</h1>Осенняя коллекция\n200'),{code:200,collection:true,domain:true})
 assert.deepEqual(await probeShop(async()=>'local\n<h1>Welcome</h1>\n200'),{code:200,collection:false,domain:true})
 assert.deepEqual(await probeShop(async()=>'local\n<h1>DAYMAYR Boutique</h1>Осенняя коллекция\n503'),{code:503,collection:false,domain:true})
 assert.deepEqual(await probeShop(async()=>{throw Error('offline')}),{code:0,collection:false,domain:null})
})

test('проверка HTTPS в терминале отличает ответ Nginx от рабочего имени магазина',async()=>{
 const {probeShop}=await import('../lab/pilot/desk.mjs')
 const {execFileSync}=await import('node:child_process')
 for(const [address,domain] of [['127.0.0.1',true],['',false],['192.0.2.89',false]]){
   const check=await probeShop(async (m,cmd)=>{
     assert.equal(m.id,'final-01')
     const stub=`getent(){ echo '${address}'; }
curl(){
 case "$*" in
   *"--resolve daymayr.test:443:127.0.0.1"*) test "${domain}" = false || exit 3 ;;
   *"-4"*) test "${domain}" = true || exit 4 ;;
   *) exit 5 ;;
 esac
 printf '<h1>DAYMAYR Boutique</h1>Осенняя коллекция\\n200'
}
`
     return execFileSync('/bin/bash',['-s'],{input:stub+cmd,encoding:'utf8'}).trim()
   })
   assert.deepEqual(check,{code:200,collection:true,domain})
 }
})

test('the first snapshot shows an empty list without hiding real VBox errors',async()=>{
 const vm={state:'poweroff',rec:{uuid}}
 const fail=(message,code=1)=>async()=>{throw Object.assign(Error(message),{code})}
 const empty='This machine does not have any snapshots'
 assert.deepEqual(await checkpoint(vm,'list',null,fail(empty)),[])
 await assert.rejects(checkpoint(vm,'restore',uuid,fail(empty)),/не найден/)
 await assert.rejects(checkpoint(vm,'list',null,fail('machine unavailable')),/unavailable/)
 await assert.rejects(checkpoint(vm,'list',null,fail(empty,2)),/snapshots/)
})
