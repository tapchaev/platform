// Guard the test runner itself. This module never executes VBoxManage.
// One browser/device run per host account. Earlier audit snapshots predate
// the interlock. Always run these tools from a checkout with the interlock.
import {hostSnapshot} from '../../lab/pilot/host-memory.mjs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {unlinkSync,writeFileSync,lstatSync,readFileSync} from 'node:fs'

export function allowAudit(h){
 if(h.platform!=='darwin')return
 if(h.pressure!==1||h.guests!==0||!(h.swap<h.total/2)||!(h.load<h.cpus*2)||!(h.available>=2**30))
  throw Error('Проверку остановили до следующего шага. Сверь доступную память, подкачку, нагрузку и запущенные ВМ. См. lab/pilot/HOST-SAFETY.md.')
}

let stamp=0
export async function auditCheckpoint(browser){
 if(browser&&!browser.isConnected())throw Error('Связь с тестовым браузером потеряна. Обход остановлен.')
 if(process.platform!=='darwin'||Date.now()-stamp<5000)return
 allowAudit(await hostSnapshot())
 stamp=Date.now()
}

export async function beginAudit(){
 await auditCheckpoint()
 if(process.platform!=='darwin')return
 const lock=join(tmpdir(),'cyborg-audit-'+process.getuid()+'.pid')
 const owner=String(process.pid)+'\n'
 try{writeFileSync(lock,owner,{flag:'wx',mode:0o600})}
 catch(error){
  if(error.code!=='EEXIST')throw error
  throw Error('Есть файл блокировки '+lock+'. Проверь, не запущена ли другая проверка. Не прерывай чужой тест.')
 }
 const inode=lstatSync(lock).ino
 process.on('exit',()=>{
  try{
   if(lstatSync(lock).ino===inode&&readFileSync(lock,'utf8')===owner)unlinkSync(lock)
  }catch{}
 })
}
