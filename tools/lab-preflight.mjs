// Read-only estimate for a QA run on an idle host. Never opens a VirtualBox
// session, starts a guest, reads its disk, or sends host data over the network.
import {machines} from '../lab/pilot/machines.mjs'
import {hostSnapshot,requireBudget} from '../lab/pilot/host-memory.mjs'
import {plan} from '../lab/pilot/company.mjs'

const ids=process.argv.slice(2)
const gib=n=>Number((n/2**30).toFixed(2))
if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!machines.find(v=>v.id===id))){
 console.error('Укажи уникальные ID ВМ, например node tools/lab-preflight.mjs linux-01')
 process.exitCode=2
}else{
 try{
  const host=await hostSnapshot()
  const inventory=machines.map(v=>({...v,state:'poweroff'}))
  const {ram,reason}=plan(inventory,ids,host.total/2**30)
  const metrics={platform:host.platform,ramGiB:gib(host.total),availableEstimateGiB:gib(host.available),
   pressure:host.pressure,swapGiB:host.swap===undefined?undefined:gib(host.swap),
   load1:Number(host.load.toFixed(2)),cpus:host.cpus,virtualBoxWorkers:host.guests,plannedGiB:ram}
  console.log(JSON.stringify(metrics))
  if(reason)throw Error(reason)
  await requireBudget(inventory,ids,[],async()=>host)
  console.log('Расчёт по стандартным профилям пройден. ВМ не запускались. Lab проверит фактическое состояние перед запуском.')
 }catch(error){
  console.error('Стоп. '+error.message)
  process.exitCode=1
 }
}
