import test from 'node:test'
import assert from 'node:assert/strict'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workExample,workState} from '../school/workshops/engine.mjs'
import {first} from '../school/recall-first.mjs'
import {familiar} from '../school/recall-more.mjs'
import {changes,createChecker,practiceResponse} from '../school/recall.mjs'
const begin=createChecker(Object.fromEntries(Object.entries(first).map(([id,task])=>[1000+Number(id),task])))
const end=createChecker(changes)
const models={...workshops[9](),...workshops[10](),...workshops[11]()}
const run=(id,n,cmd,s=workState(models[id],n-1))=>workRun(models[id],n-1,s,cmd??models[id].steps[n-1].cmd)

test('№30 · доли CPU и памяти согласованы с возрастом процессов и одним объёмом ОЗУ',()=>{
  const seconds=t=>t.split(':').map(Number).reduce((a,b)=>a*60+b)
  for(const rows of [run(44,1).out,run(44,2).out,changes[44].output]){
    for(const row of rows.split('\n').slice(1)){
      const [,,cpu,mem,,rss,,,start,time]=row.trim().split(/\s+/)
      const elapsed=seconds('11:45:26')-seconds(start)*60
      assert.ok(Math.abs(100*seconds(time)/elapsed-Number(cpu))<.11,row)
      assert.ok(Math.abs(100*Number(rss)/2048000-Number(mem))<.11,row)
    }
  }
})

test('№31 · ранний запуск второй задачи допускает совместную сверку двух приоритетов',()=>{
  const launched=run(18,9,'nice -n 15 /opt/scripts/cleaner.sh &')
  const changed=run(18,9,'sudo renice -n -5 -p 3210',launched.state)
  const checked=run(18,10,'ps -p 3210,3260 -o pid,ni,args',changed.state)
  assert.ok(checked.passed&&checked.state.verified)
  assert.equal(checked.next,11)
  const wrong=run(18,4,'renice 15 3104')
  const inspect=run(18,4,'ps -p 3104 -o pid,ni,comm',wrong.state)
  assert.match(inspect.advice,/NI 15.*10/)
  const help=workExample(models[18],3,inspect.state)
  assert.ok(run(18,4,help.cmd,inspect.state).passed)
})

test('№37 · ранний осмотр носителя не пропускает диагностику перед ремонтом',()=>{
  let s=run(33,3,'findmnt -S /dev/sdb1').state
  s=run(33,3,'lsblk -f',s).state
  s=run(33,4,'sudo e2fsck -fn /dev/sdb1',s).state
  s=run(33,4,'findmnt -S /dev/sdb1',s).state
  const repair=run(33,5,'sudo e2fsck -p /dev/sdb1',s)
  assert.ok(!repair.state.clean)
  assert.match(repair.advice,/без исправлений|без записи/)
  const now=run(33,5,null,repair.state)
  assert.ok(now.passed)
  assert.ok(run(33,6,null,now.state).passed)
})

test('№32, 35–40 · совпадающие формы ключей не склеивают разные аргументы',()=>{
  for(const [id,line] of [[19,'sudo ionice -c2 -n 7 -p 42'],[22,'sudo mdadm -C /dev/md0 -l1 -n 2 /dev/vdb1 /dev/vdc1'],[25,'sudo lvcreate -ndata -L20G vg0']])
    assert.ok(begin(1000+id,line).ok,line)
  const fields=practiceResponse(32,'lsblk -o NAME,FSTYPE,UUID,MOUNTPOINTS',familiar[32].command,familiar[32].output)
  assert.match(fields,/vdb1\s+ext4\s+189d6f71/)
  assert.equal(end(34,'findmnt -no SOURCE /var/log/nginx').output,'/dev/sdb1')
  assert.ok(!end(33,'sudo e2fsck "-f -p" /dev/sdb1').ok)
  assert.ok(end(33,'sudo e2fsck -f -p /dev/sdb1').ok)
  assert.match(familiar[13].success,/по умолчанию/i)
  assert.match(familiar[25].output,/-wi-a-----/)
})

test('№40 и 41 · у двух образов разные владельцы при разном способе создания',()=>{
  for(const id of [25,46]){
    let s=run(id,3,'sudo fallocate -l 200M /tmp/disk1.img').state
    s=run(id,3,'fallocate -l 200M /tmp/disk2.img',s).state
    const list=run(id,4,'ls -l /tmp/disk1.img /tmp/disk2.img',JSON.parse(JSON.stringify(s)))
    assert.match(list.out,/root\s+root .*disk1.img/)
    assert.match(list.out,/student\s+student .*disk2.img/)
  }
  assert.match(models[46].steps[3].text,/первого/)
})

test('№31 · ранняя проверка списка не разрешает завершить обе текущие задачи',()=>{
  let s=workState(models[18],7)
  for(const cmd of ['ps -eo pid,ni,args && sudo renice -n -5 -p 3210','nice -n 15 /opt/scripts/cleaner.sh &','ps -eo pid,ni,args && kill 3210 3260'])s=run(18,8,cmd,s).state
  assert.ok(s.reportLive&&s.cleanLive)
  assert.ok(run(18,8,null,s).passed)
})

test('№37 · для образа повторяется тот же порядок диагностики и ремонта',()=>{
  const early=run(33,10,'sudo losetup -j /var/lib/daymayr/37.img && sudo e2fsck -fn /var/lib/daymayr/37.img')
  const repair=run(33,10,'sudo e2fsck -p /var/lib/daymayr/37.img',early.state)
  assert.ok(!repair.state.clean)
  let s=repair.state
  for(const n of [10,11,12]){
    const now=run(33,n,null,s)
    assert.ok(now.passed,n+' '+now.advice)
    s=now.state
  }
  assert.ok(s.clean)
})
