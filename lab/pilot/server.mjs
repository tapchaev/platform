import {checkpoint,probeShop,services,terminalRequest,sessionCount,sessionNames,endSessions,isUUID,activeStates} from './desk.mjs'
import {company,projectIds,plan,workstation,inspectCompany,probePages} from './company.mjs'
import {frameName,serveDesk} from './desk/assets.mjs'
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {host as desktop,openLocal,readyOnHost,setupHint} from './platform.mjs'
import {randomBytes} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {mountInstallerKey,root,dir,version,inspect,bootID,ready,create,start,stop,duringStop,terminal,machines,byID} from './vbox.mjs'
import {lessons} from './lessons.mjs'
import {connectVoice,disconnectVoice,voiceConnected} from './voice.mjs'
import {prepare,ensureTools,preserveLessonName} from './prepare.mjs'
import {checkResult,example} from './grading.mjs'
import {openWorkspaces} from './workspaces.mjs'
import {waitForState,newBoot,workspaceActions,keepInventory,readInventory} from './lifecycle.mjs'
import {requireBudget,separatePBX} from './host-memory.mjs'
import {responder,name as agentName} from './agent-health.mjs'

// An independently launched agent has no owner. Only follow the dedicated
// IPC pipe of the launcher that created this instance. Never power off VMs.
if(process.channel&&process.argv.includes('--course-child')){
 process.once('disconnect',()=>process.exit(0))
}

const workspaces=await openWorkspaces(dir,lessons,machines)

const host='127.0.0.1',port=58715,origin='http://'+host+':'+port
const nonce=randomBytes(32).toString('hex')
const local=workstation()
let report,pages
function capacity(ids,rows=inventory){
 const total=os.totalmem()
 const result=plan(rows,ids,total/2**30)
 result.reason ||= separatePBX(desktop.platform,total,rows.filter(v=>ids.includes(v.id)||activeStates.has(v.state)))
 return result
}
async function requireSpace(ids,releasing=[]){
 const retained=inventory.filter(v=>!releasing.includes(v.id)||ids.includes(v.id))
 const {reason}=capacity(ids,retained)
 if(reason)throw Error(reason)
 await requireBudget(inventory,ids,releasing)
}
async function startOne(vm){
 await start(vm,inventory)
 // The next machine in a batch must count this one, including during boot.
 inventory=inventory.map(v=>v.id===vm.id?{...v,state:'running'}:v)
}
function projectState(vms){
 const single=m=>capacity([m.id],vms).reason
 const launch=capacity(projectIds,vms)
 return {
  servers:company,workstation:local.active(),report:report&&{time:report.time,results:report.results},
  pages:pages&&{time:pages.time,results:pages.results},
  launch,
  blocked:Object.fromEntries(vms.map(m=>[m.id,single(m)]).filter(([,reason])=>reason)),
  // Offer a switch only when stopping other running guests can help.
  switchLessons:lessons.filter(({ids})=>{
   const retained=vms.filter(v=>v.state!=='running'||ids.includes(v.id))
   return retained.length<vms.length&&capacity(ids,vms).reason&&!capacity(ids,retained).reason
  }).map(l=>l.n)
 }
}
const checks=new Map(),connection=new Map()
let busy=null,notice=null,pending,inventory,updated=0,serial=0
let lib
async function getVM(m){
 try{
 const {state,info}=await inspect(m)
 const stamp=info?.match(/^VMStateChangeTime="(.*)"/m)?.[1]||''
 const last=connection.get(m.id)
 let epoch=''
 if(state==='running'){
  if(last?.stamp===stamp&&Date.now()-last.time<(last.epoch?8500:1700))epoch=last.epoch
  else{
   epoch=await bootID(m)
   connection.set(m.id,{time:Date.now(),stamp,epoch})
  }
 }else connection.delete(m.id)
 const memory=Number(info?.match(/^memory="?(\d+)"?$/m)?.[1])
 return {...m,ram:memory>0?memory/1024:m.ram,state,epoch,ready:Boolean(epoch)}
 }catch{
  const old=inventory?.find(v=>v.id===m.id)
  return {...m,state:'unavailable',ready:false,mayStop:old?.state==='running'||!!old?.mayStop}
 }
}
async function status(force=false){
 // Polling showvminfo takes a shared session lock. Do not race disk attachment.
 if(!force&&inventory&&(Date.now()-updated<6000||keepInventory(busy?.action)))return inventory
 if(!pending)pending=(async()=>{
   try{lib=await version()}catch{lib=''}
   inventory=lib?await readInventory(machines,getVM):machines.map(m=>({...m,state:'unavailable'}))
   if(!get('net-01').ready)local.close()
   if(report&&report.boot!==projectBoot())report=undefined
   if(pages&&(pages.boot!==projectBoot()||pages.connected!==local.active()))pages=undefined
   for(const l of lessons){
    const c=checks.get(l.n)
    if(c&&(l.ids.some(id=>['absent','poweroff','aborted'].includes(get(id).state))||
       (l.ids.every(id=>get(id).ready)&&c.boot!==epoch(l))))checks.delete(l.n)
   }
   updated=Date.now()
   return inventory
 })().finally(()=>pending=null)
 return pending
}
function projectBoot(){return epoch({ids:projectIds})}
function epoch(l){return inventory.filter(m=>l.ids.includes(m.id)).map(m=>m.state+':'+m.epoch).join(';')}
const get=id=>inventory.find(m=>m.id===id)
const progress=msg=>{if(busy)busy.message=msg}
const waitFor=(m,mode)=>waitForState(m,mode,{inspect,ready})
async function grade(l,waitForZabbix=false,afterRestart=false){
 const initial=epoch(l)
 const until=Date.now()+80000
 while(true){
  progress('Проверяю задание · урок '+l.no)
  const {passed,installing,details,badPhotos}=await checkResult(l)
  if(l.n===47&&waitForZabbix&&passed.includes('item')&&!passed.includes('fresh')&&passed.includes('maria')&&Date.now()<until){
   progress('Жду новую метрику от агента Zabbix')
   await delay(6000);continue
  }
  const verified=Boolean(l.restartCheck&&afterRestart&&passed.length===Object.keys(l.checks).length&&
    get(l.ids[0]).epoch&&await bootID(byID(l.ids[0]))===get(l.ids[0]).epoch)
  checks.set(l.n,{passed,installing,details,badPhotos,verified,time:Date.now(),boot:initial})
  return
 }
}
async function powerDown(vm){
 // The ordinary power button must still work when SSH is unavailable.
 // A requested shop verification, by contrast, always requires a live guest.
 if(vm.id==='net-01')local.close()
 if(get(vm.id).ready)await preserveLessonName(vm)
 await stop(vm);await waitFor(vm,'down')
 endSessions(vm.id)
 connection.delete(vm.id)
}
// A partial inventory must never be reported as a successful shutdown.
// Try all known running guests, without touching unrelated VirtualBox VMs.
async function shutDownGroup(ids){
 const uncertain=[]
 for(const id of ids){
  const state=get(id).state
  if(state==='running'){
   progress('Выключаю '+id)
   try{await powerDown(byID(id))}
   catch{uncertain.push(id)}
  }else if(activeStates.has(state)||state==='unavailable')uncertain.push(id)
 }
 if(uncertain.length)throw Error('Не удалось подтвердить выключение ВМ. Проверь в VirtualBox: '+uncertain.slice(0,5).join(', ')+(uncertain.length>5?'…':'.'))
}
async function switchWorkspace(action,l){
 const batch=l.ids.map(byID)
 await requireSpace(l.ids,l.ids)
 if(batch.some(vm=>!['absent','poweroff','aborted','running','unfinished'].includes(get(vm.id).state)))throw Error('Заверши работу машин этого урока, затем попробуй ещё раз.')
 if(action==='resume'&&!workspaces.current(l.n).some(s=>s.n===l.n))throw Error('Режим уже изменился. Обнови лабораторию.')
 for(const vm of batch){
  if(get(vm.id).state==='running'){
   progress('Сохраняю рабочую машину · выключаю '+vm.id)
   await powerDown(vm)
  }else{
   endSessions(vm.id)
   connection.delete(vm.id)
  }
 }
 for(const task of lessons)if(task.ids.some(id=>l.ids.includes(id)))checks.delete(task.n)
 // Persist the mode before creating or mutating the isolated disk. On failure
 // even a partially configured demo can never turn into an independent result.
 await workspaces.select(l.n,action)
 await status(true)
 await requireSpace(l.ids)
 for(const vm of batch){
  await create(vm,progress)
  progress('Запускаю '+vm.id)
  await startOne(vm);await waitFor(vm,'up')
  await ensureTools(vm,progress)
 }
 connection.clear()
 await status(true)
 if(action==='example'&&!workspaces.deployed(l.n)){
  await example(l,progress)
  await workspaces.finish(l.n)
 }
 if(!l.manual||action==='example')await grade(l,true)
}
async function execute(action,l,m,body){
 await status(true)
 if(!lib)throw Error(setupHint())
 const batch=l.ids.map(byID)
 if(action==='connect-host'){
  if(!get('net-01').ready)throw Error('Сначала запусти net-01 и дождись готовности SSH.')
  return local.open()
 }
 if(action==='disconnect-host')return local.close()
 if(action==='project-pages'){
  const boot=projectBoot(),connected=local.active()
  const results=await probePages(inventory,connected)
  if(!Object.keys(results).length)throw Error('Сначала запусти серверы и подключи нужные порты.')
  pages={boot,connected,results,time:Date.now()}
  return
 }
 if(action==='project-check'){
  if(!projectIds.some(id=>get(id).ready))throw Error('Сначала запусти хотя бы один сервер DAYMAYR.')
  const boot=projectBoot()
  const results=await inspectCompany(inventory)
  report={boot,results,time:Date.now()}
  return
 }
 if(action==='project-stop')return shutDownGroup(projectIds)
 if(workspaceActions.includes(action))return switchWorkspace(action,l)
 if(action==='snapshot'||action==='restore'){
   await checkpoint(await inspect(m),action,body.uuid)
   if(action==='restore'){
    connection.delete(m.id)
    for(const t of lessons)if(t.ids.includes(m.id))checks.delete(t.n)
   }
   return
 }
 if(action==='verify-shop'||action==='verify-restart'){
   const vm=batch[0]
   const before=await bootID(vm)
   const result=checks.get(l.n)
   if(!before||before!==get(vm.id).epoch||result?.boot!==epoch(l)||result.passed.length!==Object.keys(l.checks).length)
    throw Error('Сначала пройди проверку на запущенной машине.')
   await requireSpace([vm.id],[vm.id])
   progress('Перезапускаю '+vm.id+'. Как только сервер поднимется, снова проверю работу.')
   await powerDown(vm)
   checks.delete(l.n)
   await startOne(vm);await waitFor(vm,'up')
   connection.delete(vm.id);await status(true)
   if(!newBoot(before,get(vm.id).epoch))throw Error('Не удалось подтвердить перезапуск '+vm.id+'. Проверь машину в лаборатории.')
   return grade(l,false,true)
 }
 if(action==='restart'){
   await requireSpace([m.id],[m.id])
   if(get(m.id).state!=='running')throw Error('Машина не запущена.')
   progress('Выключаю '+m.id)
   await powerDown(m)
   await status(true)
 }
 if(body.replace){
   const old=byID(body.replace)
   if(!old||get(old.id).state!=='running'||!['absent','unfinished','poweroff','aborted','saved'].includes(get(m.id).state)||inventory.filter(v=>activeStates.has(v.state)).length!==2)throw Error('Состояние машин изменилось. Обнови лабораторию.')
   if(!capacity([m.id]).reason)throw Error('Машину можно запустить без замены. Обнови лабораторию.')
   await requireSpace([m.id],[old.id])
   progress('Выключаю '+old.id);await powerDown(old)
   await status(true)
 }
 if(action==='key'){await mountInstallerKey();return}
 if(action==='phones'){
   if(voiceConnected())disconnectVoice()
   else await connectVoice()
   return
 }
 if(action==='manager'){await openLocal('manager');return}
 if(action==='terminal'){await terminal(m);return}
 if(action==='halt')return shutDownGroup(machines.map(vm=>vm.id))
 if(action==='stop'){
   progress('Завершаю работу '+m.id)
   await duringStop(m,()=>powerDown(m))
   return
 }
 if(action==='create'){await requireSpace([m.id]);await create(m,progress);return}
 if(action==='switch'){
  const others=machines.filter(vm=>!l.ids.includes(vm.id)&&get(vm.id).state==='running')
  await requireSpace(l.ids,others.map(vm=>vm.id))
  for(const vm of others){
   progress('Выключаю '+vm.id)
   await powerDown(vm)
  }
  await status(true)
 }
 if(['start','restart','boot','switch','project-start'].includes(action)){
  const group=action==='project-start'?projectIds.map(byID):['start','restart'].includes(action)?[m]:batch
  await requireSpace(group.map(v=>v.id))
  const blocked=group.find(v=>!['absent','unfinished','poweroff','aborted','running','saved'].includes(get(v.id).state))
  if(blocked)throw Error('Проверь состояние '+blocked.id+' в VirtualBox.')

  for(const vm of group){
   const state=get(vm.id).state
   if(action==='project-start'&&get(vm.id).ready)continue
   if(state==='absent'||state==='unfinished')await create(vm,progress)
   progress('Запускаю '+vm.id+' в VirtualBox')
   await startOne(vm)
   if(vm.os==='install')continue
   if(!get(vm.id).ready){
    progress('Загружается Linux · '+vm.id)
    await waitFor(vm,'up')
   }
   await ensureTools(vm,progress)
  }
  connection.clear();await status(true)
  if(l.manual||!batch.every(v=>get(v.id).ready))return
 }else if(!batch.every(v=>get(v.id).ready))throw Error('Дождись готовности всех машин урока.')
 if(action==='prepare'&&l.n===45)await requireSpace(l.ids,l.ids)
 const verified=checks.get(l.n)?.verified===true&&checks.get(l.n).boot===epoch(l)
 checks.delete(l.n)
 if(action==='prepare'){
  await prepare(l,progress,()=>requireSpace(l.ids,l.ids))
  if(l.n===45)return
 }
 await grade(l,action!=='check',verified)
}
const actions=['terminal','stop','start','create','boot','halt','check','example','manager','switch','prepare','phones','key','restart','snapshot','restore','verify-shop','verify-restart','own','resume','project-start','project-stop','project-check','connect-host','disconnect-host','project-pages']
const messages=['Подключаю терминал','Выключаю сервер','Запускаю сервер','Создаю сервер','Подготавливаю урок','Завершаю работу','Проверяю задание','Настраиваю пример','Открываю VirtualBox','Переключаю урок','Готовлю окружение','Настраиваю порты телефонов','Подключаю диск с ключом','Перезапускаю ВМ','Делаю снимок','Восстанавливаю снимок','Проверяю магазин после перезапуска','Проверяю диски после перезапуска','Готовлю отдельную попытку','Возвращаю твою машину','Запускаю серверы DAYMAYR','Останавливаю серверы DAYMAYR','Проверяю службы DAYMAYR','Подключаю компьютер','Закрываю подключение','Проверяю веб-страницы с твоего компьютера']
export const ownMessage=text=>/^(?:[A-Za-z]+ )?[А-ЯЁа-яё]/u.test(text)&&text.length<280
// The Mac app discards stderr. Keep the last causes on this computer, next to the machines.
const errorLog=path.join(dir,'errors.log')
async function keepError(action,n,e){
 try{
  const line=[new Date().toISOString(),action,n,e.code||'',String(e.message).replace(/\s+/g,' ').slice(0,1500)].join(' ')+'\n'
  const old=await fs.readFile(errorLog,'utf8').catch(()=>'')
  await fs.writeFile(errorLog,(old+line).slice(-60000),{mode:0o600})
 }catch{}
}
function launch(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['action','id','n','uuid','replace'].includes(k)))return 400
 const {n,action,id}=body
 const idx=actions.indexOf(action),l=lessons.find(x=>x.n===n),m=byID(id)
 if((action==='restore'?!isUUID(body.uuid):body.uuid!==undefined)||
  (body.replace!==undefined&&(action!=='start'||!byID(body.replace)||body.replace===id)))return 400
 if(!l||idx<0||(['terminal','stop','start','create','restart','snapshot','restore'].includes(action)? !m||!(l.projectIds||l.ids).includes(id):id!==undefined))return 400
 if((action.startsWith('project-')||action.endsWith('-host'))&&!l.projectIds)return 400
 if((action==='key'&&n!==42)||(action==='phones'&&n!==44)||(workspaceActions.includes(action)&&!l.example)||(action==='prepare'&&!l.prepare))return 400
 if(action==='verify-shop'&&n!==49||action==='verify-restart'&&(!l.restartCheck||n===49))return 400
 if(busy)return 409
 busy={n,action,id,serial:++serial,message:messages[idx]};notice=null
 execute(action,l,m,body).then(()=>{
  notice={n,ok:true,serial,action,text:({'project-pages':'Ответы веб-серверов показаны рядом со ссылками.','project-start':'Серверы запущены. Настрой службы и проверь их отдельно.','project-stop':'Работающие серверы DAYMAYR выключены.','project-check':'Проверка служб завершена.','connect-host':'Локальные порты открыты на твоём компьютере.','disconnect-host':'Локальные порты закрыты.','verify-restart':'Перезапуск завершён. Посмотри результаты повторной проверки.','verify-shop':'Повторная проверка магазина завершена.',snapshot:'Снимок создан.',restore:'Снимок восстановлен. Машина выключена.',restart:'Машина перезапущена.',key:'Диск с ключом подключён. Выполни команду в консоли Debian.',phones:voiceConnected()?'Порты телефонов подключены. Теперь можно зарегистрировать 101 и 102.':'Порты телефонов отключены.',manager:'Окно VirtualBox открыто.',prepare:n===48?'На web-01 подключён репозиторий Zabbix. Теперь можно установить агент.':n===47?'Сервер Zabbix готов. Настрой агент, узел и триггер.':n===45?'Debian запускается внутри pbx-01. Через несколько минут нажми «Проверить» для проверки SSH.':'Учебный образ подготовлен.',switch:'Машины урока запущены.',terminal:'Терминал открыт на Mac.',stop:'Машина выключена.',halt:'Учебные машины выключены.',create:'Машина создана в VirtualBox.',check:'Проверка завершена.',example:'Открыт учебный пример. Его проверка не идёт в зачёт.',own:'Можно работать самостоятельно. Это отдельная попытка.',resume:'Предыдущая машина снова доступна.',boot:'Машины урока запущены.',start:'Машина запущена.'})[action]}
 }).catch(e=>{
  // Our own messages may open with a name: «Mac сейчас перегружен». Raw tool output never does.
  const msg=ownMessage(e.message)?e.message:'Сервер не ответил так, как ожидалось. Попробуй ещё раз. Если не поможет, закрой DAYMAYR Lab и открой её снова.'
  notice={n,ok:false,serial,action,text:msg,...(e.memory?{memory:e.memory}:{})}
  console.error(new Date().toISOString(),action,n,e.code||'failed',msg)
  keepError(action,n,e)
 }).finally(async()=>{updated=0;try{await status(true)}finally{busy=null}})
 return 202
}
const files=new Map([['/',['view.html','text/html']],['/styles.css',['styles.css','text/css']],['/app.js',['app.js','application/javascript']]])
// Only the lesson-specific, read-only view of the parent communication channel
// can be framed. The API remains same-origin with the agent.
const courseOrigins=['http://127.0.0.1:58618','http://localhost:58618']
// Only the desktop owner can ask for this over its private pipe, never over HTTP.
export async function usage(){
 const vms=busy?[]:await status(true)
 return {busy:!!busy,sessions:sessionCount(),terminals:sessionNames(),phones:voiceConnected(),unknown:vms.some(v=>v.state==='unavailable'),
  running:vms.filter(vm=>activeStates.has(vm.state)).map(vm=>vm.id)}
}
const server=http.createServer(async(req,res)=>{
 const frame=req.method==='GET'?frameName(req.url):null
 const embed=!!frame||req.method==='GET'&&lessons.some(l=>req.url==='/embed/'+l.n)
 const send=(status,body,type='application/json')=>{
  const parents=embed?courseOrigins.join(' '):"'none'"
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'self' "+(frame?"'unsafe-inline'":'')+"; script-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors "+parents+"; base-uri 'none'; form-action 'none'",...embed?{}:{'X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin'},'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
  res.end(Buffer.isBuffer(body)||typeof body==='string'?body:JSON.stringify(body))
 }
 try{
  if(req.headers.host!==host+':'+port)return send(403,{})
  if(req.method==='GET'&&await serveDesk(req.url,frame,send,nonce,courseOrigins))return
  if(req.method==='GET'&&(embed||files.has(req.url))){
   const [file,mime]=files.get(embed?'/':req.url)
   const output=(await fs.readFile(root+'/'+file,'utf8')).replace('@@NONCE@@',nonce)
   return send(200,embed?output.replace('<body>','<body class="embedded" data-parents="'+courseOrigins.join(' ')+'">'):output,mime)
  }
  if(req.url==='/health'&&req.method==='GET')return send(200,{app:agentName})
  if(req.headers['x-daymayr']!==nonce||req.headers['sec-fetch-site']!=='same-origin')return send(403,{})
  if(req.method==='GET'&&req.url==='/api/usage')return send(200,{sessions:sessionCount(),busy:!!busy,phones:voiceConnected()})
  if(req.method==='GET'&&req.url==='/api/services'){
   await status()
   const vm=get('final-01')
   return send(200,{ready:vm.ready,services:vm.ready?await services(byID(vm.id)):null})
  }
  if(req.method==='POST'&&(req.url.startsWith('/api/ssh/')||req.url==='/api/snapshots'||req.url==='/api/shop')){
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{})
   let input=''
   req.setEncoding('utf8')
   for await (const chunk of req){input+=chunk;if(input.length>65536)return send(413,{})}
   let body;try{body=JSON.parse(input)}catch{return send(400,{})}
   if(req.url==='/api/shop'){
    if(body?.n!==49)return send(400,{})
    if(busy)return send(409,{})
    return send(200,await probeShop())
   }
   if(req.url==='/api/snapshots'){
    const m=byID(body?.id)
    if(!m)return send(400,{})
    if(busy)return send(409,{})
    return send(200,await checkpoint(await inspect(m),'list'))
   }
   if(req.url==='/api/ssh/open'&&workspaceActions.includes(busy?.action))return send(409,{})
   return await terminalRequest(req.url.slice('/api/ssh/'.length),body,res,send)
  }
  if(req.method==='GET'&&req.url==='/api/state'){
   const vms=await status()
   const examples=workspaces.examples()
   return send(200,{vms,lessons,project:projectState(vms),examples,workspaces:workspaces.summary(),busy,notice,phones:voiceConnected(),version:lib,setup:lib?undefined:setupHint(),arch:os.arch(),platform:desktop.platform,supported:readyOnHost(),ram:Math.round(os.totalmem()/2**30),checks:Object.fromEntries(lessons.filter(l=>checks.get(l.n)?.boot===epoch(l)&&l.ids.every(id=>get(id).ready)).map(l=>[l.n,checks.get(l.n)]))})
  }
  if(req.method==='POST'&&req.url==='/api/action'){
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{})
   let input=''
   for await (const chunk of req){input+=chunk;if(input.length>500)return send(413,{})}
   let body;try{body=JSON.parse(input)}catch{return send(400,{})}
   return send(launch(body),{serial})
  }
  send(404,{})
 }catch{if(!res.headersSent)send(500,{})}
})
server.on('close',local.close)
server.requestTimeout=12000
server.headersTimeout=8000
if(process.channel&&process.argv.includes('--course-child'))responder(process,server)
export {server as labServer}
server.listen(port,host,()=>{if(!process.argv.includes('--desktop'))console.log(origin)})
