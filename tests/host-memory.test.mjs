import {test} from 'node:test'
import assert from 'node:assert/strict'
import {macMetrics,hostSnapshot,requireBudget} from '../lab/pilot/host-memory.mjs'
import {readInventory,keepInventory,serviceGate} from '../lab/pilot/lifecycle.mjs'
const GiB=2**30
const mac={platform:'darwin',total:16*GiB,available:10*GiB,swap:0,pressure:1,guests:0,cpus:10,load:1}
const vm=(id,state='poweroff',ram=2)=>({id,ram,state})
const one=vm('linux-01'), two=vm('client-01'), pbx=vm('pbx-01','poweroff',5)
const budget=(machines,ids,extra={},releasing=[])=>requireBudget(machines,ids,releasing,async()=>({...mac,...extra}))
const sys='total = 45056.00M  used = 44740.31M  free = 315.69M  (encrypted)\n1\n'
const stat=`Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                 65536.
Pages inactive:                            262144.
Pages purgeable:                            16384.
File-backed pages:                         180224.
Pages wired down:                           81920.`

test('macOS · оценки в байтах учитывают размер страницы и не суммируют кеш дважды',()=>{
 const actual=macMetrics(sys,stat)
 assert.equal(actual.pressure,1)
 assert.equal(actual.swap,44740.31*2**20)
 assert.equal(actual.available,2.375*GiB)
 assert.equal(macMetrics(sys.replace('44740.31M','4.5G'),stat.replace('16384 bytes','4096 bytes')).swap,4.5*GiB)
 assert.equal(macMetrics(sys,stat.replace('16384 bytes','4096 bytes')).available,2.375*GiB/4)
 assert.throws(()=>macMetrics(sys,''))
 assert.throws(()=>macMetrics('used = 1.00M\n1\n',stat.replace(/Pages inactive.*\n/,'')))
 assert.throws(()=>macMetrics('unknown',stat))
})
test('macOS · спокойный Mac с большим кэшем запускает сервер, тот же Mac с подкачкой ждёт',async()=>{
 // Снято на Mac владельца, где Lab отказала при нормальном давлении и пустой подкачке.
 const busy=`Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                  6500.
Pages inactive:                            340000.
File-backed pages:                         209000.`
 const calm=macMetrics('total = 0.00M  used = 0.00M  free = 0.00M  (encrypted)\n1\n',busy)
 assert.ok(calm.available>4*GiB&&calm.available<4.5*GiB)
 await budget([one],[one.id],calm)
 await assert.rejects(budget([one,two],[one.id,two.id],calm),/доступно/)
 await assert.rejects(budget([one],[one.id],{...calm,pressure:2}),/не хватает памяти/)
 const swapped=macMetrics('total = 4096.00M  used = 2048.00M  free = 2048.00M  (encrypted)\n1\n',busy)
 assert.ok(swapped.available<1.8*GiB)
 await assert.rejects(budget([one],[one.id],swapped),/доступно/)
})
test('macOS · опрос только при необходимости, сбой измерений не разрешает запуск',async()=>{
 const sample=await hostSnapshot('darwin',async(path,...args)=>{
  if(path==='/usr/sbin/sysctl')return sys
  if(path==='/usr/bin/vm_stat')return stat
  if(path==='/usr/bin/pgrep'){assert.ok(args.includes('-x'));throw Object.assign(Error(),{code:1})}
  assert.fail('Unexpected tool')
 })
 assert.equal(sample.guests,0)
 await assert.rejects(hostSnapshot('darwin',async()=>{throw Error('tool error')}),/оценить/)
 await assert.rejects(budget([one],[one.id],{available:NaN}),/оценить/)
})
test('воспроизведение инцидента · блокируется даже первая ВМ, включая загрузку сохранённой',async()=>{
 for(const state of ['absent','unfinished','poweroff','aborted','saved']){
  const item=vm('linux-01',state)
  await assert.rejects(budget([item],[item.id],macMetrics(sys,stat)),/подкачк/)
  for(const pressure of [2,4])await assert.rejects(budget([item],[item.id],{pressure}),/не хватает памяти/)
  await assert.rejects(budget([item],[item.id],{available:2.4*GiB}),/доступно/)
  await assert.rejects(budget([item],[item.id],{load:30}),/перегружен/)
 }
})
test('проект и отдельный запуск · FreePBX на Mac 16 ГиБ не делит хост с другой ВМ',async()=>{
 await budget([pbx],[pbx.id])
 await assert.rejects(budget([one,pbx],[one.id,pbx.id]),/отдельно/)
 await assert.rejects(budget([vm('pbx-01','running',5),one],[one.id],{guests:1}),/отдельно/)
 await assert.rejects(budget([one],[one.id],{guests:1}),/другая/)
 await budget([one,pbx],[one.id,pbx.id],{total:32*GiB,available:20*GiB})
})
test('Zabbix и пары · для всей группы место нужно до старта, занятое повторно не учитывается',async()=>{
 const pair=[vm('monitor-01','poweroff',3),vm('db-01')]
 const ids=pair.map(x=>x.id)
 await budget(pair,ids)
 await assert.rejects(budget(pair,ids,{available:5*GiB}),/доступно/)
 await budget([{...pair[0],state:'running'},pair[1]],ids,{guests:1,available:3.75*GiB})
 await assert.rejects(budget([vm('a','paused',6),vm('b','saved',8)],['b']),/для системы/)
 await assert.rejects(budget([one,vm('b','unavailable')],[one.id]),/состояние/)
})
test('проверяем замену до остановки, не полагаемся на освобождение при реальном старте',async()=>{
 const old=vm('old','running',2), newer=vm('new','poweroff',3)
 await budget([old,newer],['new'],{guests:1,available:3*GiB},['old'])
 await assert.rejects(budget([old,newer],['new'],{guests:1,available:3*GiB,pressure:2},['old']),/не хватает памяти/)
 await assert.rejects(budget([newer],['new'],{available:3*GiB}),/доступно/)
})
test('истощённый хост вне macOS тоже не запускает ВМ, уже включённая не просит память повторно',async()=>{
 for(const platform of ['linux','win32']){
  await assert.rejects(budget([one],[one.id],{platform,available:GiB}),/доступно/)
  await budget([one,two],[one.id,two.id],{platform,total:8*GiB,available:6*GiB})
 }
 await requireBudget([vm('a','running')],['a'],[],()=>assert.fail('read'))
})
test('опрос ВМ сериализован и приостановлен на время выключения',async()=>{
 const rows=Array.from({length:22},(_,i)=>vm(String(i)))
 let inflight=0
 const result=await readInventory(rows,async v=>{
  assert.equal(++inflight,1)
  await Promise.resolve()
  inflight--
  return v
 })
 assert.deepEqual(result,rows)
 for(const op of ['stop','halt','switch','own','resume','example','project-stop','verify-shop','restart','prepare'])assert.equal(keepInventory(op),true,op)
})
test('после потери службы не опрашиваем весь парк и не повторяем запись',async()=>{
 let time=0,attempts=0
 const gate=serviceGate(()=>time)
 const fail=async()=>{attempts++;throw Object.assign(Error('service'),{signal:'SIGSEGV'})}
 await assert.rejects(gate('startvm',fail),/служб/)
 for(let i=0;i<22;i++)await assert.rejects(gate('showvminfo',fail),/служб/)
 assert.equal(attempts,1)
 assert.equal(await gate('showvminfo',async()=>'stopping',true),'stopping')
 await assert.rejects(gate('startvm',fail,true),/служб/)
 await assert.rejects(gate('showvminfo',fail),/служб/)
 assert.equal(attempts,1)
 time=61000
 await assert.rejects(gate('showvminfo',async()=>{throw Error('VBOX_E_OBJECT_NOT_FOUND')}),/OBJECT_NOT_FOUND/)
 assert.equal(await gate('showvminfo',async()=>'ready'),'ready')
})
