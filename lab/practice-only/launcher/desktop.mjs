import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'

// The private pipe takes two words only. No path, script, update or VM
// command comes from the window. An active disk operation always wins.
export function checkExit(usage){
  let confirmed
  return async confirm=>{
    const state=await usage()
    if(state.busy){confirmed=null;return 'busy'}
    const snapshot=JSON.stringify(state)
    if(confirm&&snapshot===confirmed)return 'close'
    if(!state.unknown&&!state.sessions&&!state.phones&&!state.running.length)return 'close'
    confirmed=snapshot
    return 'confirm'
  }
}
export async function desktop(usage,input,send){
  const leave=checkExit(usage)
  for await(const command of createInterface({input})){
    if(command!=='quit'&&command!=='confirm')continue
    const status=await leave(command==='confirm')
    if(status==='close')return
    send({status})
  }
  while((await usage()).busy)await delay(1000)
}
export function terminal(usage){
  const leave=checkExit(usage)
  return new Promise(resolve=>{
    let last=0,checking=false
    async function quit(){
      if(checking)return
      checking=true
      try{
        const status=await leave(last>0&&Date.now()-last<15000)
        last=status==='confirm'?Date.now():0
        if(status==='busy')console.log('Идёт работа с диском. Дождись её завершения и повтори выход.')
        if(status==='confirm')console.log('Состояние машин неизвестно или ещё есть открытые сеансы. Закрой терминал и выключи учебные машины. Чтобы выйти, оставив машины как есть, повтори Ctrl+C в течение 15 секунд.')
        if(status==='close'){
          process.off('SIGINT',quit)
          process.off('SIGTERM',quit)
          resolve()
        }
      }catch{console.error('Не удалось проверить состояние. Повтори попытку.')}
      finally{checking=false}
    }
    process.on('SIGINT',quit)
    process.on('SIGTERM',quit)
  })
}
