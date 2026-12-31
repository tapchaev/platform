// Start the local course, or reuse the project's running preview without restarting it.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {serveCourse,index} from './web.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {vb} from './vbox.mjs'
import {host,openLocal,readyOnHost,bundled,diagnose,setupHint} from './platform.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {own,newer,latest,createUpdates,command as updateCommand} from './update.mjs'
import {probe,name as agentName} from './agent-health.mjs'

const address='http://127.0.0.1:58618'
const agent='http://127.0.0.1:58715'
const native=process.argv.includes('--desktop')
const external=async()=>await current(agent+'/health')===JSON.stringify({app:agentName})
let available=external
let fresh=()=>null
async function current(url){
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(4500),redirect:'error'})
  return res.ok?await res.text():''
 }catch{return ''}
}
async function course(){
 const edition=(await readFile(index,'utf8')).match(/<meta name="course-edition" content="([a-f0-9]{10})">/)?.[1]
 const preview=createServer(async(req,res)=>{
  // Readiness only. Checking the first lesson must never create, start or grade a VM.
  if(req.headers.host==='127.0.0.1:58618'&&req.method==='GET'&&req.url==='/lab-status'){
   const [health,diagnosis]=await Promise.all([available(),diagnose(vb)])
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'})
   res.end(JSON.stringify({agent:health,protocol:health?agentName:null,shell:own.version+'+'+own.build,virtualbox:diagnosis==='ready',diagnosis,setup:diagnosis==='virtualbox'?setupHint():undefined,mac:host.mac&&host.supported,supported:readyOnHost(),platform:host.platform,arch:host.arch,launcher:native?'DAYMAYR Lab.app':host.launcher,bundled}))
   return
  }
  // The page only tells about a new version. Nothing here can start an update.
  if(req.headers.host==='127.0.0.1:58618'&&req.method==='GET'&&req.url==='/lab-version'){
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'})
   res.end(JSON.stringify({version:own.version,build:own.build,edition,latest:fresh(),mac:native}))
   return
  }
  return serveCourse(req,res)
 })
 try{
  preview.listen(58618,'127.0.0.1')
  await once(preview,'listening')
  return true
 }catch(e){
  if(native||e.code!=='EADDRINUSE')throw e
  if(await current(address+'/')!==await readFile(index,'utf8'))throw Error('Порт 58618 занят другим сайтом. Курс не запущен.')
  return false
 }
}
async function server(){
 if(await external())return false
 // The agent belongs to this launcher. A closed console may terminate the
 // parent without an exit handler, especially on Windows.
 const proc=spawn(process.execPath,[fileURLToPath(new URL('server.mjs',import.meta.url)),'--course-child'],{stdio:['inherit','inherit','inherit','ipc']})
 process.on('exit',()=>{if(proc.exitCode===null)proc.kill()})
 const own=probe(proc)
 available=async()=>await own()||await external()
 const until=Date.now()+20000
 while(Date.now()<until){
  await delay(150)
  if(!proc.connected)break
  if(await own())return true
 }
 throw Error('Не удалось запустить лабораторию на порту 58715.')
}
try{
 const startedCourse=await course()
 if(native){
  // The menu app owns both listeners. A preview in another process stays untouched.
  const {labServer,usage}=await import('./server.mjs')
  if(!labServer.listening)await once(labServer,'listening')
  available=async()=>labServer.listening
  const {desktop}=await import('./desktop.mjs')
  const send=msg=>console.log(JSON.stringify(msg))
  const updates=createUpdates({send})
  fresh=()=>updates.latest
  if(bundled)updates.start()
  await desktop(()=>diagnose(vb,host,bundled),usage,process.stdin,send,undefined,updates)
  await updates.stop()
  process.exit(0)
 }else{
  if(startedCourse&&!process.argv.includes('--no-open')){
   const {offerInstallation}=await import('./virtualbox-setup.mjs')
   await offerInstallation()
  }
  const startedAgent=await server()
  console.log('Курс Linux и VirtualBox · '+address+'/#/courses')
  if(startedCourse||startedAgent)console.log('Оставь окно открытым. Перед выходом выключи учебные ВМ в лаборатории.')
  if(startedCourse&&bundled&&host.platform==='linux')latest('linux').then(next=>{
   if(!next||!newer(next.version,own.version))return
   fresh=()=>next.version
   console.log('Вышла Lab '+next.version+(next.notes[0]?': '+next.notes[0]:'')+'. Закрой это окно и обнови: '+updateCommand)
  }).catch(()=>{})
  if(!process.argv.includes('--no-open'))await openLocal('course').catch(e=>console.log(e.message))
 }
}catch(error){console.error(error.message);process.exit(error.code==='EADDRINUSE'?2:1)}
