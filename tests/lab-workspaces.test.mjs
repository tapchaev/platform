import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {lessons} from '../lab/pilot/lessons.mjs'
import {machines} from '../lab/pilot/machines.mjs'
import {vmName,sshArgs} from '../lab/pilot/vbox.mjs'
import {openWorkspaces} from '../lab/pilot/workspaces.mjs'

const lab=n=>lessons.find(l=>l.n===n)
async function setup(t,legacy=[]){
 const dir=await mkdtemp(path.join(os.tmpdir(),'course-work-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 for(const n of legacy)await writeFile(path.join(dir,'example-'+n),'ok')
 const local=structuredClone(machines)
 const open=()=>openWorkspaces(dir,lessons,local)
 const vm=id=>local.find(m=>m.id===id)
 return {dir,open,vm}
}
test('шесть примеров используют отдельные диски и ключи, в том числе после перезапуска',async t=>{
 const {open,vm}=await setup(t)
 for(const lesson of lessons.filter(l=>l.example)){
  const {n,ids}=lesson
  let ws=await open()
  const original=ids.map(id=>sshArgs(vm(id)))
  assert.deepEqual(ids.map(id=>vmName(vm(id))),ids)
  await ws.select(n,'example')
  assert.ok(ws.examples().includes(n))
  assert.ok(!ws.deployed(n))
  for(const [i,id] of ids.entries()){
   assert.equal(vmName(vm(id)),'demo-'+n+'-'+id)
   assert.notDeepEqual(sshArgs(vm(id)),original[i])
  }
  await ws.finish(n)
  ws=await open()
  assert.ok(ws.deployed(n))
  assert.ok(ws.examples().includes(n))
  await ws.select(n,'own')
  assert.ok(!ws.examples().includes(n))
  for(const id of ids)assert.equal(vmName(vm(id)),'own-'+n+'-'+id)
  await ws.select(n,'example')
  await ws.select(n,'resume')
  for(const id of ids)assert.equal(vmName(vm(id)),'own-'+n+'-'+id)
  await ws.select(n,'resume')
  assert.deepEqual(ids.map(id=>sshArgs(vm(id))),original)
 }
})
test('чужая демонстрация на общей машине помечается до возврата в свою среду',async t=>{
 const {open}=await setup(t)
 const ws=await open()
 await ws.select(20,'example')
 assert.ok(ws.examples().includes(25))
 assert.ok(ws.examples().includes(22))
 assert.ok(!ws.examples().includes(3))
 assert.equal(ws.current(22)[0].n,20)
 await ws.select(20,'resume')
 assert.ok(!ws.examples().includes(25))
 await assert.rejects(ws.select(33,'example'))
 await assert.rejects(ws.select(3,'../../home'))
})
test('старую пометку не стираем и не переносим в чистую попытку',async t=>{
 const {open,vm}=await setup(t,[14,25])
 const ws=await open()
 assert.deepEqual(ws.examples(),[14,25])
 await ws.select(14,'own')
 assert.deepEqual((await open()).examples(),[25])
 assert.equal(vmName(vm('web-01')),'own-14-web-01')
 await ws.select(14,'resume')
 assert.deepEqual(ws.examples(),[14,25])
 assert.equal(vmName(vm('web-01')),'web-01')
})
test('ошибка файла состояния не даёт переключиться на произвольное имя',async t=>{
 const {open,dir}=await setup(t)
 await writeFile(path.join(dir,'workspaces.json'),'{"active":{"linux-01":"../private"}}')
 await assert.rejects(open())
})
