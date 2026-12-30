import {setTimeout as delay} from 'node:timers/promises'

export const activeStates=new Set(['running','starting','paused','stopping','saving','restoring','snapshotting','teleporting'])
export const workspaceActions=['example','own','resume']
const changingVMs=new Set(['project-start','project-stop','create','boot','start','switch','key','prepare',
 'stop','halt','restart','snapshot','restore','verify-shop','verify-restart',...workspaceActions])

// A background poll must not compete with power or disk operations.
// Explicit refreshes at the start and end of the operation still run.
export const keepInventory=action=>changingVMs.has(action)

// Registered guests share one VBoxSVC. Avoid a CLI process per VM at once.
// getVM returns an 'unavailable' row for an unreadable guest. Preserve order.
export async function readInventory(machines,read){
 const rows=[]
 for(const m of machines)rows.push(await read(m))
 return rows
}

// A CLI crash or a lost service must not lead to a burst of automatic
// restarts of the shared VirtualBox service. No mutations are replayed.
export function serviceGate(now=Date.now){
 let retryAt=0
 const message='Нет связи со службой VirtualBox. Проверь состояние ВМ и память компьютера. Повторный опрос через минуту.'
 return async function guarded(op,call,stopping=false){
  const stopRead=stopping&&op==='showvminfo'
  if(!stopRead&&op!=='--version'&&op!=='controlvm'&&now()<retryAt)throw Error(message)
  try{return await call()}
  catch(error){
   if(error.signal||error.killed||/NS_ERROR_CONNECTION_REFUSED|NS_ERROR_CALL_FAILED|VERR_IPC|failed to create the VirtualBox object|VBoxSVC.*(?:not running|unavailable|terminated)|server threw an exception|RPC_S_SERVER_UNAVAILABLE|VBOX_E_IPRT_ERROR.*IPC/i.test(error.message)){
    retryAt=now()+60000
    throw Error(message,{cause:error})
   }
   throw error
  }
 }
}


// VBoxSVC can close a session between two successful showvminfo calls. Retry
// the read, never the action which caused the transition.
export async function readMachineInfo(read,pause=delay){
 for(let i=0;;i++){
  try{return await read()}
  catch(e){
   if(i>=3||!/E_ACCESSDENIED|object is not ready|VBOX_E_INVALID_OBJECT_STATE|VBOX_E_INVALID_SESSION_STATE|being unlocked|locked for a session/i.test(e.message))throw e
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
 15:'learning.service поднялась сама, страница на 8080 открывается.',
 36:'Раздел ext4 снова подключён к /var/log/apache2.',
 38:'Образ снова подключён к /data, файл order.txt читается.',
 39:'Оба диска в зеркале исправны, /srv/backup подключён.',
 49:'Домен, HTTPS и счётчик работают.'
}
export function newBoot(before,after){
 return Boolean(before&&after&&before!==after)
}
