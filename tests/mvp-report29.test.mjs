// Only the read-only awk parser runs, with synthetic text over stdin.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const probe=readFileSync(new URL('../lab/pilot/scripts/check29.sh',import.meta.url),'utf8')
const parser=probe.match(/asroot awk '([^']+)' "\$report"/)[1]
const states='[OK] ssh — активен (active)\n[OK] cron — активен (active)'
const processes=['421 18.1 mysqld','602 6.0 php-fpm','605 4.5 php-fpm','167 1.2 systemd-journal','530 0.9 nginx']
function passes(services=states,lines=processes,heading='Топ-5 процессов по RAM'){
 const input=['--- Проверка дисков ---','[OK] / 20%','--- Проверка памяти ---','[OK] RAM 21%',
   '--- Загрузка CPU ---','Load average (1 мин): 0.4','--- Проверка сервисов ---',services,
   '--- '+heading+' ---',...lines,'ИТОГО: 2 предупреждения!'].join('\n')
 const result=spawnSync('awk',[parser],{input,encoding:'utf8',timeout:2000,env:{PATH:process.env.PATH,LC_ALL:'C'}})
 assert.equal(result.stderr,'')
 assert.ok([0,1].includes(result.status))
 return result.status===0
}

test('29 · в отчёте указаны состояния обеих служб, одного имени недостаточно',()=>{
 for(const missing of ['ssh: active','cron: active','ssh\ncron: active','ssh: active\ncron',
   'ssh: active\ncronjob: active','my-ssh: active\ncron: active','ssh cron','ssh ssh\ncron cron']){
   assert.equal(passes(missing),false,missing)
 }
 for(const valid of [states,'sshd.service: active\ncron.service: inactive',
   'cron: остановлен\nssh: работает','ssh=active cron=inactive',
   'ssh: active\n[ВНИМАНИЕ] cron — юнит не найден (not-found)',
   'ssh: active\n[ВНИМАНИЕ] cron — состояние failed'])
   assert.equal(passes(valid),true,valid)
})

test('29 · в топе пять разных PID, имена и доли RAM',()=>{
 assert.equal(passes(states,processes.slice(0,1)),false)
 const first=processes.slice(0,4)
 for(const missing of [processes[0],'0421 0.4 other','888 0.9','888 nginx','888 0.9 1',
   '888 101% nginx','888 NaN nginx','0 0.8 init','ИТОГО: 2 предупреждения!']){
   assert.equal(passes(states,[...first,missing]),false,missing)
 }
 assert.equal(passes(),true)
 assert.equal(passes(states,[...first,'888 0,1% CPU-worker'],'Топ-5 по памяти · PID %MEM COMMAND'),true)
 assert.equal(passes(states,[...first,'888 nginx 0%']),true)
 assert.equal(passes(states,[...first,'student 888 0.4 node test.js --name store --log info --workers 2']),true)
})

test('29 · формат ps aux из эталона и компактный порядок столбцов',()=>{
 const header='USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND'
 const rows=processes.map(line=>{
   const [id,mem,name]=line.split(' ')
   return 'root '+id+' 0.2 '+mem+' 25244 3584 ? Ss 10:00 0:01 /usr/bin/'+name+' --run'
 })
 assert.equal(passes(states,[header,...rows]),true)
 assert.equal(passes(states,rows),true)
 assert.equal(passes(states,['PID %CPU COMMAND',...processes]),false)
 assert.equal(passes(states,['USER PID %MEM COMMAND',...processes.map(line=>'root '+line)]),true)
 assert.equal(passes(states,[header,...rows.slice(0,4),rows[4].replace('0.9','-')]),false)
 assert.equal(passes(states,[header,...rows.slice(0,4),rows[4].split(' /usr/bin/')[0]]),false)
 const byName=processes.map(row=>row.replace(/^(\d+) (\S+) (.+)$/,'$1 $3 $2'))
 for(const cols of ['PID NAME %MEM','PID COMMAND %MEM','PID Имя RAM%'])
   assert.equal(passes(states,[cols,...byName]),true,cols)
})
