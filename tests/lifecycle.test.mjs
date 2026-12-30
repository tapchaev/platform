import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readMachineInfo,waitForState,newBoot} from '../lab/pilot/lifecycle.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {checkResult} from '../lab/pilot/grading.mjs'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

test('P03 · при закрытии сессии повторяется только чтение состояния',async()=>{
 const events=[]
 let n=0
 const pause=async t=>events.push(t)
 const inspect=()=>readMachineInfo(()=>{
   if(++n<3)throw Error('The object is not ready (E_ACCESSDENIED)')
   return {state:'poweroff'}
 },pause)
 await waitForState({id:'mail-01'},'down',{inspect,pause})
 assert.deepEqual(events,[2400,250,500])
 let reads=0
 await assert.rejects(readMachineInfo(()=>{reads++;throw Error('E_ACCESSDENIED')},pause),/E_ACCESSDENIED/)
 assert.equal(reads,4)
 await assert.rejects(readMachineInfo(()=>{reads++;throw Error('bad uuid')},pause),/bad uuid/)
 assert.equal(reads,5)
})
test('P03 · при превышении времени видно состояние и имя ВМ',async()=>{
 let time=0
 await assert.rejects(waitForState({id:'mail-01'},'down',{
  inspect:async()=>({state:'stopping'}),now:()=>time,pause:async ms=>{time+=ms}
 }),/mail-01.*stopping.*VirtualBox/)
 await assert.rejects(waitForState({id:'mail-01'},'down',{inspect:async()=>{throw Error('bad read')},pause:async()=>{}}),/прочитать состояние mail-01/)
})
test('T13 · повторная проверка не заменяет баллы и требует смены загрузки',()=>{
 assert.deepEqual(lessons.filter(l=>l.restartCheck).map(l=>[l.n,Object.keys(l.checks).length]),[[15,4],[36,4],[38,4],[39,5],[49,10]])
 assert.equal(newBoot('x','y'),true)
 for(const args of [['x','x'],['','x'],['x',null]])assert.equal(newBoot(...args),false)
})
test('T20 · 15 секунд и 15s проходят, 60s, пропуск или другой интервал дают пояснение',async()=>{
 const lesson=lessons.find(x=>x.n===47)
 const probe=readFileSync(new URL('../lab/pilot/scripts/check47-monitor.sh',import.meta.url),'utf8')
 for(const d of ['15','15s','60s','1m','15m','','15s;60s/1-7,00:00-24:00']){
  const out=execFileSync('/bin/bash',['--noprofile','--norc'],{encoding:'utf8',env:{...process.env,D:d},input:`
systemctl(){ :; }
timeout(){ echo 1; }
sudo(){ case "$*" in
 *"FROM hosts h"*) echo 401 ;;
 *"FROM hosts_templates"*) echo 'Linux by Zabbix agent' ;;
 *"itemid,delay"*"mariadbd"*) printf '78\\t%s\\n' "$D" ;;
 *"FROM history_uint"*) echo 3 ;;
 *"FROM triggers"*) echo '{8}=0 8' ;;
 esac; }
`+probe})
  const result=await checkResult(lesson,async vm=>vm.id==='monitor-01'?out:'maria\nagent')
  const good=d==='15'||d==='15s'
  assert.equal(result.passed.length,good?9:8,d)
  assert.equal(result.passed.includes('item'),good,d)
  if(!good)assert.match(result.details.item,/15 секунд/)
 }
})
