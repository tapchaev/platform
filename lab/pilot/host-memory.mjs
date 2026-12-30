// Local launch interlock. No guest is stopped here. Host telemetry stays in
// this process and is sampled again immediately before each startvm call.
import os from 'node:os'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {activeStates} from './lifecycle.mjs'
const exec=promisify(execFile)
const GiB=2**30
const pbxWarning='На этом Mac запускай FreePBX отдельно. Внутри pbx-01 работает ещё одна система. Сохрани работу и выключи остальные ВМ.'
export const separatePBX=(platform,total,group)=>
 platform==='darwin'&&total<=16*GiB&&group.length>1&&group.some(v=>v.id==='pbx-01')?pbxWarning:''
const unknown='Не удалось оценить запас памяти. Запуск приостановлен. Проверь нагрузку на компьютер и повтори попытку.'
const invalid='Не удалось подтвердить состояние всех ВМ. Проверь VirtualBox и обнови лабораторию.'
const valid=n=>Number.isFinite(n)&&n>=0
const gib=n=>(Math.floor(n*10/GiB)/10).toLocaleString('ru-RU')

export function macMetrics(sys,stats){
 const bytes=Number(stats.match(/page size of (\d+) bytes/i)?.[1])
 const pages=key=>Number(stats.match(new RegExp('^'+key+':\\s+(\\d+)\\.?\\s*$','m'))?.[1])
 const free=pages('Pages free'),inactive=pages('Pages inactive')
 // File-backed and inactive pages overlap but are not the same set, so the
 // smaller one is the cache macOS can drop at once. The rest of the inactive
 // pages belong to programs: compression frees about half of them.
 // Measured on a 16 GB Mac: 2.5 GB of random data fitted with no swap and
 // normal pressure while half of the cache alone promised 1.7 GB.
 const cache=Math.min(inactive,pages('File-backed pages'))
 const usage=sys.match(/\bused\s*=\s*(\d+(?:\.\d+)?)\s*([BKMGTP])(?:i?B)?\b/i)
 const pressure=Number(sys.match(/^([124])\s*$/m)?.[1])
 const swap=usage?Number(usage[1])*1024**'BKMGTP'.indexOf(usage[2].toUpperCase()):NaN
 // Swap in use means these reserves are already spent. Then trust only half of the cache.
 const spare=swap<GiB?cache+(inactive-cache)/2:cache/2
 const available=(free+Math.floor(spare))*bytes
 if(!pressure||![4096,16384].includes(bytes)||!valid(swap)||!valid(available))throw Error(unknown)
 return {available,pressure,swap}
}
async function run(path,...args){
 const {stdout}=await exec(path,args,{timeout:3000,maxBuffer:16384,env:{LC_ALL:'C'},windowsHide:true})
 return stdout
}
export async function hostSnapshot(platform=process.platform,read=run){
 const common={platform,total:os.totalmem(),load:os.loadavg()[0],cpus:os.availableParallelism()}
 if(platform!=='darwin')return {...common,available:os.freemem()}
 try{
  const sys=await read('/usr/sbin/sysctl','-n','vm.swapusage','kern.memorystatus_vm_pressure_level')
  const stats=await read('/usr/bin/vm_stat')
  // An unrelated machine can be invisible in this agent's registry.
  // Count VirtualBox workers without reading their arguments or VM names.
  let guests=0
  try{
   const output=await read('/usr/bin/pgrep','-x','VBoxHeadless|VirtualBoxVM|VBoxSDL')
   if(!/^(?:\d+\s*)+$/.test(output))throw Error(unknown)
   guests=output.trim().split(/\s+/).length
  }catch(error){if(error.code!==1)throw error}
  return {...common,...macMetrics(sys,stats),guests}
 }catch(cause){throw Error(unknown,{cause})}
}

// releasing is only for a preflight before an explicitly requested switch.
// No released memory is credited during the final, post-shutdown check.
export async function requireBudget(vms,ids,releasing=[],measure=hostSnapshot){
 const active=vms.filter(v=>activeStates.has(v.state))
 const newVMs=vms.filter(v=>ids.includes(v.id)&&v.state!=='running')
 if(ids.some(id=>!vms.some(v=>v.id===id)))throw Error(invalid)
 if(!newVMs.length&&!releasing.length)return
 if(vms.some(v=>v.state==='unavailable'))throw Error(invalid)
 const current=await measure()
 const {total,available,pressure,load,cpus,swap,guests,platform}=current
 if(!valid(total)||!total||!valid(available)||available>total)throw Error(unknown)
 const group=vms.filter(v=>ids.includes(v.id)||activeStates.has(v.state)&&!releasing.includes(v.id))
 const ram=rows=>rows.reduce((s,v)=>s+v.ram*GiB,0)
 if(group.some(v=>!valid(v.ram)||!v.ram))throw Error(invalid)
 // The emulated system uses the guest's RAM. Do not charge a second
 // whole VM, but require headroom before using that reserved memory.
 const overhead=GiB/2
 const nested=ids.includes('pbx-01')&&releasing.includes('pbx-01')
 const required=ram(newVMs)+newVMs.length*overhead+(nested?2*GiB:GiB/2)
 // The panel draws these three numbers next to the words.
 const short=text=>Object.assign(Error(text),{memory:{total:total/GiB,available:available/GiB,required:required/GiB}})
 if(platform==='darwin'){
  if(![1,2,4].includes(pressure)||!valid(swap)||!valid(load)||!valid(cpus)||!cpus||!Number.isInteger(guests)||guests<0)throw Error(unknown)
  if(pressure!==1)throw short('Сейчас Mac не хватает памяти. Сохрани работу, закрой тяжёлые программы и повтори запуск, когда нагрузка снизится.')
  if(swap>=total/2)throw short('Память Mac переполнена: '+gib(swap)+' ГиБ ушло в подкачку на диск. Закрой тяжёлые программы или перезагрузи Mac и попробуй снова.')
  if(load>=2*cpus)throw Error('Mac сейчас перегружен. Подожди снижения нагрузки и повтори запуск.')
  if(guests>active.length)throw Error('На Mac работает другая ВМ VirtualBox за пределами лаборатории. Сначала сохрани её работу и заверши сеанс.')
  const warning=separatePBX(platform,total,group)
  if(warning)throw Error(warning)
 }
 // Include an allowance for each worker and leave space for the desktop even
 // when the original plan contains just one or two machines.
 if(ram(group)+group.length*overhead+Math.min(4*GiB,total/4)>total)
  throw Error('Не хватает памяти для системы и запрошенных ВМ. Запускай серверы по очереди или используй компьютер с большим объёмом ОЗУ.')
 const leaving=active.filter(v=>releasing.includes(v.id)&&!ids.includes(v.id))
 if(available<GiB/2||available+ram(leaving)<required)
  throw short('Для запуска с запасом нужно '+gib(required)+' ГиБ, сейчас доступно примерно '+gib(available)+' ГиБ. Сохрани работу и освободи память.')
}
