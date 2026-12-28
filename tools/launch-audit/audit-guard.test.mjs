// No browser, VBoxManage, system setting, or resource load.
import test from 'node:test'
import assert from 'node:assert/strict'
import {allowAudit,auditCheckpoint} from './audit-guard.mjs'
const gib=2**30
const idle={platform:'darwin',guests:0,pressure:1,total:16*gib,available:4*gib,swap:gib,load:2,cpus:10}

test('обход не совмещается с гостями, высокой подкачкой и давлением памяти',()=>{
 assert.doesNotThrow(()=>allowAudit(idle))
 for(const change of [{guests:1},{pressure:2},{pressure:4},{swap:8*gib},{load:20},{available:0},{available:NaN},{swap:undefined}]){
  assert.throws(()=>allowAudit({...idle,...change}),/остановили/)
 }
})

test('потеря браузера прерывает обход до следующей кнопки',async()=>{
 await assert.rejects(auditCheckpoint({isConnected:()=>false}),/браузером/)
})
