import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {installVirtualBox} from './virtualbox-setup.mjs'

// One private pipe between the signed-in user's app and its own local server.
// No URLs, shell input, VM operations or credentials cross this boundary.
export async function desktop(diagnose,usage,input=process.stdin,send=msg=>console.log(JSON.stringify(msg)),install=installVirtualBox,updates=null){
 const lines=createInterface({input})
 let confirmed,pending,cancel
 for await(const command of lines){
  // Lab itself downloads beside any other work and never holds up the course.
  if(command==='update'){updates?.update();continue}
  if(command==='check-update'){updates?.check(true);continue}
  if(command==='cancel-update'){updates?.cancel();continue}
  if(pending){
   if(command==='cancel-download')cancel?.abort()
   if(['quit','confirm','leave','leave-now'].includes(command))send({status:'busy'})
   continue
  }
  if(command==='install-virtualbox'){
   confirmed=null
   const state=await diagnose()
   if(state!=='virtualbox'){send({status:state});continue}
   cancel=new AbortController()
   const progress=(message,cancellable=true)=>{
    if(!cancellable)cancel=null
    send({status:'installing',message,cancellable})
   }
   progress('Подключаюсь к Oracle…')
   pending=install(progress,cancel.signal).then(status=>send({status})).catch(async error=>{
    const status=await diagnose()
    send({status,message:status==='ready'?'':error.name==='AbortError'?'Загрузка отменена. Её можно начать заново.':error.message})
   }).finally(()=>{pending=null;cancel=null})
  }else if(command==='status'){
   send({status:await diagnose()})
  }else if(command==='leave'||command==='leave-now'){
   // A restart of Lab: servers keep running, only an open terminal is worth a question.
   const state=await usage()
   if(state.busy)send({status:'busy'})
   else if(command==='leave'&&(state.sessions||state.phones))send({update:'ask',terminals:state.terminals,phones:state.phones})
   else return
  }else if(command==='quit'||command==='confirm'){
   const state=await usage()
   const fingerprint=JSON.stringify(state)
   if(state.busy){confirmed=null;send({status:'busy'});continue}
   if(command==='confirm'&&fingerprint===confirmed)return
   if(!state.unknown&&!state.sessions&&!state.phones&&!state.running.length)return
   confirmed=fingerprint
   send({status:'confirm',...state})
  }
 }
 cancel?.abort()
 await pending
 // If the app disappears during creation, let the disk operation finish.
 while((await usage()).busy)await delay(1000)
}
