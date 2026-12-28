import {setTimeout as delay} from 'node:timers/promises'

// VBoxSVC can close a session between two successful showvminfo calls. Retry
// the read, never the action which caused the transition.
export async function readMachineInfo(read,pause=delay){
 for(let i=0;;i++){
  try{return await read()}
  catch(e){
   if(i>=3||!/E_ACCESSDENIED|object is not ready|VBOX_E_INVALID_OBJECT_STATE|being unlocked|locked for a session/i.test(e.message))throw e
   await pause(250*(i+1))
  }
 }
}

export async function waitForState(vm,mode,{inspect,ready,pause=delay,now=Date.now}){
 const up=mode==='up',until=now()+(up?210000:55000)
 let last='неизвестно'
 do{
  await pause(2400)
  let state
  try{({state}=await inspect(vm))}
  catch(cause){
   throw Error('Не удалось прочитать состояние '+vm.id+'. Последнее состояние — '+last+'. Сверь его в VirtualBox и обнови лабораторию.',{cause})
  }
  last=state
  if(up&&state==='running'&&await ready(vm))return
  if(!up&&['poweroff','aborted'].includes(state))return
 }while(now()<until)
 throw Error((up?'Загрузка':'Выключение')+' '+vm.id+' занимает дольше обычного. Последнее состояние — '+last+'. Проверь окно ВМ в VirtualBox.')
}

export const restartChecks={
 36:'Раздел ext4 снова подключён к /var/log/apache2.',
 38:'Образ снова подключён к /data, файл order.txt читается.',
 39:'Оба диска в зеркале исправны, /srv/backup подключён.',
 49:'Домен, HTTPS и счётчик работают.'
}
export function newBoot(before,after){
 return Boolean(before&&after&&before!==after)
}
