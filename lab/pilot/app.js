'use strict'
const $=sel=>document.querySelector(sel)
const key=$('meta[name=link]').content
const paths={
play:'M6 4l13 8L6 20z',stop:'M6 6h12v12H6z',power:'M12 2v9M6 5a9 9 0 1 0 12 0',shell:'M4 5l7 7-7 7m9-1h7',check:'M4 12l5 5L20 6',
pass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',fail:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v7m0 4h.01',pending:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
mac:'M4 4h16v13H4zM1 20h22M8 9l2 2-2 2m4 0h3',
vm:'M3 7l9-5 9 5-9 5zM3 7v10l9 5 9-5V7m-9 5v10M3 12l9 5 9-5',
plus:'M4 12h16M12 4v16',link:'M5 19 19 5M6 5h13v13',
net:'M9 2h6v6H9zM3 16h6v6H3zM15 16h6v6h-6zM12 8v4M6 16v-4h12v4',refresh:'M4 8a9 9 0 1 1 0 8M3 3v6h6'
}
const svg=(kind,w=17)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w>28?1.18:1.75}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[kind]}"/></svg>`
const html=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=n=>String(n).padStart(2,'0')
const autoChecks=new Set()
let data,localError='',sending=false,last='',timer,reading=false,online=false
const embedded=document.body.classList.contains('embedded')
const inLesson=embedded&&location.hash==='#lesson'
if(inLesson)document.body.classList.add('in-lesson')
const lockedLesson=embedded?Number(location.pathname.split('/').pop()):null
function current(){return data.lessons.find(l=>l.n===(lockedLesson||Number(location.hash.slice(1))))||data.lessons[0]}
let courseOrigin,fromTerminal=false,lessonPassed=false,lessonAction=null,independent=false
// The agent also checks at boot and on reconnect. Pair only the learner's button
// with its own accepted request and the corresponding completed agent action.
const pendingKey='daymayr.lab.pending.'+lockedLesson
let submitted
if(embedded)try{submitted=JSON.parse(sessionStorage.getItem(pendingKey));lessonAction=submitted?.serial??null}catch{}
function rememberCheck(value){
 submitted=value
 try{
  if(value)sessionStorage.setItem(pendingKey,JSON.stringify(value))
  else sessionStorage.removeItem(pendingKey)
 }catch{}
}
// In a lesson the panel has two views. «room» is the dark back room of the shop while
// the server is off or starting. «desk» is the strip with the check button under the task.
let view='',entered=0,outside=false,asked='',brief={}
const calm=matchMedia('(prefers-reduced-motion:reduce)')
const tell=(event,more)=>{if(courseOrigin)parent.postMessage({type:'daymayr.lab.v1',event,n:lockedLesson,...more},courseOrigin)}
function setView(next){
 if(view!==next){view=next;document.body.classList.toggle('in-room',next==='room')}
 tell('view',{view})
 if(view==='desk'&&!fromTerminal&&current().ids.every(id=>get(id).ready)){
  // The command line is the reason to be here, so it opens without another button.
  fromTerminal=true
  tell('terminal',{id:current().ids[0]})
 }
}
function sizeLesson(){
 if(!inLesson||!courseOrigin)return
 const height=$('#modal').open?380:view==='room'?($('.say')?.offsetHeight||0)+80:$('#lab').getBoundingClientRect().height
 if(!height)return
 parent.postMessage({type:'daymayr.lab.v1',event:'height',n:lockedLesson,height},courseOrigin)
}
if(inLesson)new ResizeObserver(sizeLesson).observe($('#lab'))
function notifyCourse(event='state'){
 if(!courseOrigin||event==='state'&&(!data||!online))return
 // Keep sending heartbeats while the grader runs, without forwarding unfinished results.
 const waiting=sending||submitted&&data.busy?.serial===submitted.serial
 const task=current(),report=waiting?null:data.checks[lockedLesson]
 const result=report?{total:Object.keys(task.checks).length,passed:report.passed.length,time:report.time,...(report.verified?{verified:true}:{}),example:data.examples.includes(lockedLesson)}:null
 const notice=data.notice
 if(event==='state'&&!waiting&&submitted&&notice?.serial>=submitted.serial){
  if(notice.serial===submitted.serial&&notice.action===(submitted.action||'check')&&notice.n===lockedLesson&&notice.ok===true&&
     result&&report.time>=submitted.at&&!result.example&&report.installing===false&&task.ids.every(id=>get(id).ready)){
   // A successful restart request may still expose a broken setup. Only
   // a confirmed full result can award credit, but a failed criterion needs feedback too.
   const reboot=task.restartCheck&&(lockedLesson===49?notice.action==='verify-shop':notice.action==='verify-restart')
   if(notice.action==='check'||reboot&&(report.verified===true||result.passed<result.total)){
    result.failed=Object.keys(task.checks).filter(k=>!report.passed.includes(k))
   }
  }
  rememberCheck(null)
 }
 // A grade from boot, another profile or an old attempt is informative only.
 // Never grant the direct route from an unsolicited state update.
 const receipt=!inLesson||result?.example||Array.isArray(result?.failed)?result:null
 parent.postMessage({type:'daymayr.lab.v1',event,n:lockedLesson,result:receipt},courseOrigin)
}
if(embedded){
 window.addEventListener('message',e=>{
  if(e.source!==parent||!document.body.dataset.parents.split(' ').includes(e.origin))return
  if(inLesson&&e.data?.type==='daymayr.lab.left'&&e.data.n===lockedLesson&&view==='desk'&&data){
   outside=true;last='';draw()
   // The page needs to know where the bar is now, to close the window into it.
   setTimeout(()=>tell('bar',{bar:barPlace()}),130)
   return
  }
  if(e.data?.type!=='daymayr.lab.open'||e.data.n!==lockedLesson)return
  courseOrigin=e.origin
  fromTerminal=e.data.fromTerminal===true
  lessonPassed=e.data.finished===true
  independent=e.data.independent===true
  document.body.classList.toggle('quiet',inLesson&&e.data.quiet===true)
  if(inLesson){
   const {title,from,request,task,time}=e.data.brief||{}
   brief=Object.fromEntries(Object.entries({title,from,request,task,time}).filter(([,v])=>typeof v==='string'&&v).map(([k,v])=>[k,v.slice(0,700)]))
   document.body.classList.toggle('light',e.data.theme==='light')
   last=''
   if(view)setView(view)
  }
  if(independent&&$('.criteria'))$('.criteria').open=false
  if(data)draw()
  sizeLesson()
  notifyCourse()
 })
 window.addEventListener('keydown',e=>{
  if(!inLesson&&e.key==='Escape'&&!$('#modal').open&&data){e.preventDefault();notifyCourse('close')}
 })
}
const get=id=>data.vms.find(m=>m.id===id)
const complete=l=>!data.examples.includes(l.n)&&data.checks[l.n]?.passed.length===Object.keys(l.checks).length
const running=()=>data.vms.filter(m=>['running','starting','paused','stopping','saving','restoring'].includes(m.state))
function btn(action,text,icon,id='',cls='',disabled=false){
 return `<button class="${cls}" data-action="${action}" data-id="${id}" ${disabled||data.supported===false||!data.version||!online||sending||data.busy?'disabled':''} ${!text?'aria-label="Выключить '+id+'" title="Выключить '+id+'"':''}>${svg(icon)}${text}</button>`
}
// The estimate includes running machines from other lessons if they stay on.
// Static sizing is only guidance. The local agent checks current host memory.
function memoryNote(all,active,limit){
 const lesson=all.reduce((total,m)=>total+m.ram,0)
 const other=limit?0:active.reduce((total,m)=>total+(all.includes(m)?0:m.ram),0)
 const host=Number(data.ram)
 if(!Number.isFinite(lesson)||!lesson)return ''
 const sum=lesson+other
 const used=other?' С уже запущенной ВМ получится '+sum+' ГиБ.':''
 const more=Number.isFinite(host)&&host>0&&host-sum<4
 const advice=!more?'':other&&host-lesson>=2?' Сохрани файлы и выключи ненужную ВМ, чтобы освободить память.':
  host<=sum?' Для виртуальных машин и системы вместе памяти не хватает. Лучше открыть практику на более мощном компьютере.':
  host-sum<2?' Для системы и браузера почти не останется памяти. Лучше открыть практику на более мощном компьютере.':
  ' Системе и браузеру тоже нужна память. Закрой тяжёлые приложения перед запуском.'
 return '<p class="vm-memory'+(more?' tight':'')+'"><b>'+all.length+' ВМ · '+lesson+' ГиБ ОЗУ</b>'+
  (host>0?'. На компьютере '+host+' ГиБ.':'.')+used+advice+'</p>'
}
function machine(m){
 const {id,state,ip,title,ram,ready}=m
 const on=state==='running'
 const missing=['absent','unfinished'].includes(state)
 const label=ready?'Готова':({absent:'Не создана',running:m.os==='install'?'Установка / SSH':'Загрузка',poweroff:'Выключена',saved:'Сохранена',paused:'Пауза',aborted:'Прервана',unavailable:'Нет связи',unfinished:'Не готова'})[state]||'Переход'
 return `<div class="vm"><div class="rack">${svg('vm',40)}<div><h3>${id}</h3><small>${title}</small></div><div class="chip ${ready?'good':on?'warn':''}"><i class="dot"></i>${label}</div></div>
 <div class="ip"><code>${ip}</code><small>${m.os==='ubuntu'?'Ubuntu 24.04':'Debian 12'} · ${ram} ГиБ ОЗУ · ${[m.size,...m.disks.map(s=>s/1024)].join(' + ')} ГиБ VDI</small></div>
 <div class="row">${on?(embedded&&(lockedLesson!==3||data.examples.includes(3)||complete(current()))?btn('console','SSH в уроке','shell',id,lockedLesson===3?'':'primary',!ready):'')+(data.platform==='darwin'||!data.platform?btn('terminal',embedded?'На Mac':'Терминал','shell',id,'',!ready):embedded?'':btn('standalone','Открыть терминал','shell',id,'',!ready))+btn('stop','','power',id,'stop'):m.mayStop?btn('stop','Выключить','power',id,'stop'):missing?btn('create',state==='unfinished'?'Продолжить создание':'Создать ВМ','plus',id):btn('start','Запустить','play',id,'',!['poweroff','saved','aborted'].includes(state)||!!data.project?.blocked[id])}</div></div>`
}
const solutions={
 3:'Сначала подготовь место для дампа и настроек. В db/backup будет database_dump.sql, в scripts — init.sh. Файл config.prod нужен в двух местах, в config и в её копии logs/config.',
 4:'Разложи стили в css, скрипт в js, три снимка в images, а страницы в catalog. Для обложки скопируй images/photo1.jpg в catalog/preview.jpg. У дизайнера останется оригинал.',
 14:'Установи Nginx и htop. Проверь синтаксис до запуска, включи автозапуск и открой стандартную страницу на своём компьютере. Так ты проверишь и саму службу, и проброс порта.',
 20:'На net-01 свяжи имена с адресами в прямой зоне и адреса с именами в обратной. Проверь конфиг и перечитай зоны. С client-01 запроси записи у 192.168.56.53. Для обратной проверки начни с адреса.',
 25:'Сначала сверь права папок на net-01, затем разрешения Samba. В public пишет только менеджер. Проверь, что дизайнер может писать в design, а в public получает отказ. Тогда понятно, что сработало именно ограничение доступа.',
 47:'На db-01 должны работать MariaDB и агент. На monitor-01 свяжи узел с адресом агента. Когда появится свежее число процессов mariadbd, проверь условие триггера. Ноль означает, что процесс базы пропал.'
}
function workspacePanel(l,prev){
 const ws=data.workspaces||{active:[],prepared:[],attempts:[]}
 const active=ws.active.filter(a=>data.lessons.find(t=>t.n===a.n)?.ids.some(id=>l.ids.includes(id)))
 const demo=data.examples.includes(l.n)
 const result=active.map(a=>{
  const {no}=data.lessons.find(t=>t.n===a.n)
  const label=a.kind==='demo'?'Пример № '+no+' · проверка без зачёта':'Самостоятельная попытка № '+no
  const back=a.kind==='demo'?'Вернуться к своей работе':'Вернуться на исходную ВМ'
  return `<div class="workspace-note"><b>${label}</b>${btn('resume',back,'refresh',String(a.n))}</div>`
 }).join('')
 if(!l.example)return result
 const shown=active.some(a=>a.kind==='demo'&&a.n===l.n)
 const mine=active.some(a=>a.kind==='own'&&a.n===l.n)
 const exists=ws.prepared.includes(l.n)
 const solution=`<details class="solution" ${prev?'open':''}><summary>Посмотреть решение</summary>
 <p>${html(solutions[l.n])}</p>
 <p>Пока ты читаешь, в лаборатории ничего не меняется.</p>
 ${shown&&exists?'':btn('example',exists?'Открыть пример':shown?'Повторить развёртывание':'Развернуть пример','play')}</details>`
 const legacy=demo&&!active.length?'<p>На исходной машине уже запускали пример. Для зачёта открой отдельную попытку. Твои файлы и снимки останутся на месте.</p>':''
 const own=!mine&&(demo||ws.attempts.includes(l.n))?btn('own',ws.attempts.includes(l.n)?'Продолжить свою попытку':'Попробовать самому','shell','','primary'):''
 return `<div class="workspace">${result}${legacy}${solution}${own}</div>`
}
const roomPicture='<div class="view" aria-hidden="true">'+window.cyberObarg.draw({mood:'sleep',laptop:true})+'</div><div class="say"></div>'
// While a server wakes up, his laptop is open and the screen runs. The server sets the pace:
// these typical lines of a Linux start only fill the wait and never hold the door closed.
const bootLines=({os,ram})=>['[    0.000000] Booting Linux on physical CPU 0x0','[    0.000000] Linux version '+(os==='ubuntu'?'6.8.0-generic (Ubuntu 24.04 LTS)':'6.1.0 (Debian 12)'),'[    0.214071] Memory: '+ram*1048576+'K available','[    0.391120] smp: Brought up 1 node','[    0.803344] NET: Registered PF_INET protocol family','[    1.120558] sd 0:0:0:0: [sda] Attached SCSI disk','[    1.377015] EXT4-fs (sda1): mounted filesystem','[    1.902881] systemd[1]: Detected virtualization oracle.','[    1.954210] systemd[1]: Hostname set to <@>.','[  OK  ] Mounted boot.mount - /boot.','[  OK  ] Started systemd-journald.service - Journal Service.','[  OK  ] Started cron.service - Regular background processing.','[  OK  ] Reached target network.target - Network.','[  OK  ] Started systemd-resolved.service - Name Resolution.','[  OK  ] Started rsyslog.service - System Logging Service.','[  OK  ] Started ssh.service - OpenBSD Secure Shell server.','[  OK  ] Reached target multi-user.target - Multi-User System.','@ login:']
const bootWords=['ядро','память','диск','сеть','службы','ssh']
const film={run:0,stage:0}
const nap=ms=>new Promise(done=>setTimeout(done,ms))
const barPlace=()=>{const {x,y,width,height}=$('.room .pz-bar rect')?.getBoundingClientRect()||{};return {x,y,width,height}}
const hero=(mood,word)=>window.cyberObarg.say($('.room .pz'),mood,word)
function logLine(markup){
 const log=$('.room .log'),row=document.createElement('div')
 row.innerHTML=markup
 log?.append(row)
 if(log){log.scrollTop=log.scrollHeight;log.classList.toggle('full',log.scrollTop>0)}
 return row
}
async function typeCommand(command,ms,run){
 const row=logLine('')
 for(let i=calm.matches?command.length:1;i<=command.length;i++){
  if(run!==film.run)return
  row.innerHTML='<i>$</i> <b>'+html(command.slice(0,i))+'</b>'
  hero('run',command.slice(Math.max(0,i-9),i))
  await nap(ms)
 }
}
function filmText(title,text){
 const say=$('.say')
 if(!say.querySelector('.log'))say.innerHTML='<h1></h1><p class="what"></p><div class="log" aria-hidden="true"></div><p class="plain" role="status"></p><p class="plain first"></p>'
 for(const [place,value] of [['h1',title],['.what',text]])if(say.querySelector(place).textContent!==value)say.querySelector(place).textContent=value
}
async function playBoot(ids,vm){
 const run=++film.run,over=()=>run!==film.run
 film.stage=0;window.cyberObarg.lid($('.room .pz'),'work')
 for(const id of ids){await typeCommand('VBoxManage startvm '+id,26,run);if(over())return}
 while(film.stage<1){await nap(150);if(over())return}
 const lines=bootLines(vm)
 for(const [i,line] of lines.entries()){
  if(i===lines.length-1)while(film.stage<2){await nap(150);if(over())return}
  logLine(html(line.replace('@',ids[0])).replace('[  OK  ]','[<i>  OK  </i>]'))
  if(i%3===0)hero('run',bootWords[i/3])
  // Slower and slower: a long start still has lines left to show.
  for(let ms=260*1.2**i;ms>0&&film.stage<2;ms-=100){await nap(Math.min(100,ms));if(over())return}
  if(film.stage>1){await nap(18);if(over())return}
 }
 await walkIn(ids[0],run)
}
async function walkIn(id,run=++film.run){
 filmText('Дверь открыта','ssh это вход. Твой ключ подходит к замку сервера.')
 for(const p of document.querySelectorAll('.say .plain'))p.textContent=''
 await typeCommand('ssh student@'+id,24,run)
 await nap(calm.matches?0:160)
 if(run!==film.run)return
 tell('enter',{bar:barPlace()})
 // The page zooms through the bar meanwhile. The terminal opens behind the curtain.
 await nap(calm.matches?0:1050)
 if(run!==film.run)return
 entered=2;last='';draw()
}
const gb=v=>(Math.floor(v*10)/10).toLocaleString('ru-RU')
function drawRoom(l,all,{error,memory,limit,extra}){
 const many=all.length>1,names=l.ids.join(' и ')
 const action=data.busy?.action||(sending?asked:''),off=['stop','halt'].includes(action),boot=!off&&(!!data.busy||sending)
 let mood='off',text
 if(off)text='<h1>Выключаю</h1><p role="status">'+html(data.busy?.message||'')+'</p>'
 else if(boot)mood='boot'
 else if(outside&&!error){
  mood='out'
  const alone=running().every(m=>all.includes(m))
  text='<h1>Ты снаружи</h1><p>'+(many?'Серверы остались':'Сервер остался')+' работать и '+(many?'ждут. Зайти снова или выключить их':'ждёт. Зайти снова или выключить его')+', решаешь ты.</p>'+
   '<div class="act"><button class="primary" data-action="inside" data-id="">Войти снова</button>'+(many&&!alone?'':btn(many?'halt':'stop','Выключить '+(many?'серверы':'сервер'),'power',many?'':all[0].id,'calm'))+'</div>'
 }else if(error&&memory){
  const lack=memory.available<memory.required
  text='<h1>'+(many?'Серверам':'Серверу')+' не хватило памяти</h1><p>Ничего не сломалось, файлы на месте. На этом компьютере сейчас занята почти вся память, и я не стал включать '+(many?'серверы':'сервер')+', чтобы он не завис.</p>'+
   (lack?'<div class="mem"><meter min="0" max="'+memory.total+'" value="'+(memory.total-memory.available)+'"></meter><p><span>Свободно '+gb(memory.available)+' ГБ из '+gb(memory.total)+'</span><b>Нужно '+gb(memory.required)+' ГБ</b></p></div>':'')+
   '<ol><li>Закрой тяжёлые программы: браузер с десятками вкладок, Docker, игры.</li><li>Не помогло? Перезагрузи компьютер, это освободит память.</li></ol>'+
   '<div class="act">'+btn('boot','Попробовать ещё раз','play','','primary')+'</div>'
 }else if(error){
  text='<h1>'+(many?'Серверы не включились':'Сервер не включился')+'</h1><p role="alert">'+html(error)+'</p>'+
   (online&&data.version&&data.supported!==false?'<div class="act">'+btn('boot','Попробовать ещё раз','play','','primary')+'</div>':'')
 }else{
  const waiting=all.every(m=>m.state==='running')
  text='<h1>'+html(brief.title||l.title)+'</h1>'+
   (brief.request?'<div>'+(brief.from?'<p class="from">'+html(brief.from)+'</p>':'')+'<q>'+html(brief.request)+'</q></div>':'<p>'+html(brief.task||l.goal)+'</p>')+
   '<p class="plain">'+(limit?'Сейчас включены серверы другого урока. Чтобы хватило памяти, я сначала выключу их.':
    many?'Работать будем на двух серверах с Linux: '+html(names)+'. Команды, которые ты там введёшь, не тронут твой компьютер.':
    'Работать будем на отдельном сервере с Linux. Команды, которые ты там введёшь, не тронут твой компьютер.')+(brief.time?' '+html(brief.time):'')+'</p>'+
   '<div class="act">'+(limit?btn('switch','Переключить '+(many?'серверы':'сервер'),'play','','primary'):
    btn('boot',waiting?'Дождаться загрузки':many?'Включить серверы':'Включить сервер','play','','primary'))+'</div>'+extra
 }
 let room=$('.room')
 if(!room){
  $('#lab').innerHTML='<section class="room"></section>'
  room=$('.room');room.innerHTML=roomPicture
 }
 const before=room.dataset.mood,svg=room.querySelector('.pz')
 room.dataset.mood=mood
 if(mood==='boot'){
  const message=data.busy?.message||'',linux=/^(?:Загружается|Проверяю)/.test(message)
  filmText(linux?'Linux загружается':many?'Бужу серверы':'Бужу '+l.ids[0],linux?'Примерно такие строки пишет сервер, пока находит память, диск и сеть и запускает службы.':many?'Это отдельные компьютеры внутри твоего. Сейчас они включаются.':'Это отдельный компьютер внутри твоего. Сейчас он включается.')
  $('.say .plain').textContent=message
  $('.say .first').textContent=all.some(m=>['absent','unfinished'].includes(m.state))?'В первый раз это занимает несколько минут: готовится диск. Потом будет быстрее.':''
  if(before!=='boot')playBoot(l.ids,all[0])
  film.stage=linux?1:0;room.dataset.face=''
  return
 }
 film.run++
 const face=mood==='out'?['ok','снаружи']:error?['miss',memory?'мало ГБ':'не встал']:['sleep','']
 if(room.dataset.face!==face.join())window.cyberObarg.say(svg,...face)
 room.dataset.face=face.join()
 if(mood!=='out')window.cyberObarg.lid(svg,'closed')
 else if(before!=='out'){
  window.cyberObarg.lid(svg,'open')
  setTimeout(()=>{if(room.dataset.mood==='out')window.cyberObarg.lid(svg,'closed')},calm.matches?0:1300)
 }
 $('.say').innerHTML=text
}
function draw(){
 if(!data)return
 const l=current(),all=l.ids.map(get),active=running(),connected=online&&all.every(m=>m.ready)
 const state=JSON.stringify([data,l.n,online,sending,localError,fromTerminal,lessonPassed,independent])
 if(state===last)return
 last=state
 const prev=$('details')?.open&&$('#lab').dataset.n===String(l.n)
 const focus=document.activeElement?.dataset
 const restore=focus?.action?[focus.action,focus.id]:null
 const reportVisible=!inLesson||lessonAction!==null&&data.notice?.serial===lessonAction&&
   ['check','verify-restart','verify-shop'].includes(data.notice.action)&&data.notice.ok
 const c=reportVisible?data.checks[l.n]:null,total=Object.keys(l.checks).length,done=c?.passed.length||0
 const limit=!connected&&!!data.project?.switchLessons.includes(l.n)
 const recent=!inLesson||(lessonAction!==null&&data.notice?.serial===lessonAction)
 const msg=recent&&data.notice?.n===l.n?data.notice:null
 const error=localError||(!online?'Локальная программа отключена. Снова открой курс на компьютере.':data.supported===false?'Распакуй сборку курса для своего компьютера и открой её снова.':!data.version?data.setup||'Нет подключения к VirtualBox.':msg&&!msg.ok?msg.text:'')
 const installing=l.n===42&&all[0].state==='running'&&!connected
 const idle=installing?'Дождись загрузки Debian в VirtualBox. При первом входе подключи ключ курса по инструкции в задании.':limit?'Чтобы освободить память, при переключении выключатся ВМ другого урока.':connected?'Можно открыть терминал и выполнить задание.':l.n===42?'Запусти урок для установки Debian в отдельном окне VirtualBox.':'При первом запуске VirtualBox создаст машины этого урока. Дождись готовности системы.'
 const hint=data.busy?.message||error||(installing&&msg?.action==='key'?msg.text:limit||installing?idle:msg?.text)||idle
 $('#status').innerHTML=`<i class="dot ${online&&data.version?'good':''}"></i>${online&&data.version?'VirtualBox '+html(data.version.split('r')[0])+' · '+data.arch:'Нет связи'}`
 const filter=$('#search').value.toLowerCase().trim().replaceAll('ё','е')
 const number=filter.match(/^(?:урок\s*|№\s*)?0*(\d{1,2})$/)
 const visible=data.lessons.filter(t=>{
  if(number)return t.no===Number(number[1])
  const text=[t.title,t.tag,t.topics,...t.ids].join(' ').toLowerCase().replaceAll('ё','е')
  return filter.split(/\s+/).every(word=>text.includes(word))
 })
 if(!embedded)$('#route').innerHTML=visible.map(t=>`<a class="lesson ${t===l?'on':''}" href="#${t.n}" ${t===l?'aria-current="page"':''}><i>${num(t.no)}</i>${html(t.title)}${complete(t)?svg('check'):''}</a>`).join('')||'<p>Попробуй номер урока или тему, например SSH, PHP, сети или tree.</p>'
 const usage=active.reduce((a,m)=>a+m.ram,0)
 $('#fleet').innerHTML=`<div class="minor">Мой компьютер · ${data.ram} ГиБ</div><div class="bar">${Array.from({length:16},(_,i)=>'<b class="'+(i<Math.ceil(usage/data.ram*16)?'filled':'')+'"></b>').join('')}</div>
 <small>В работе ${active.length} ВМ · ${usage} ГиБ ОЗУ</small>
 ${active.map(m=>`<div class="cell"><span class="row"><i class="dot ${m.ready?'good':''}"></i>${m.id}</span><small>${m.ram} ГиБ</small></div>`).join('')}
 ${btn('manager','Открыть VirtualBox','link','','manager')}${btn('halt','Остановить все','power','','',!active.length)}`
 const sample=data.examples.includes(l.n)
 const first=embedded&&l.n===3&&!inLesson
 const special=`${installing?btn('key','Подключить диск с ключом','plus'):''}
 ${l.n===44?btn('phones',data.phones?'Отключить телефоны':'Подключить телефоны','net','','',!connected&&!data.phones):''}
 ${l.prepare?btn('prepare','Подготовить задачу','plus','','',!connected):''}
 ${l.installer?'<p><a class="doc" href="'+html(l.installer)+'" target="_blank" rel="noopener noreferrer">Установщик FreePBX 17 ↗</a></p>':''}`
 const instructions=`<ol>${l.steps.map(s=>'<li>'+html(s)+'</li>').join('')}</ol>
 <p>${l.n===25?'Команда на client-01':l.n===47?'Пароль Admin на monitor-01':l.n===37?'Только для отключённого образа':l.n===45?'Войти в Debian из pbx-01':'В терминале ВМ'}</p><code>${html(l.command)}</code>
 ${l.diagnostic?'<p>'+html(l.diagnostic.note)+'</p><code>'+html(l.diagnostic.command)+'</code>':''}`
 const items=`${Object.entries(l.checks).map(([k,t])=>{const cls=!c?'pending':c.passed.includes(k)?'pass':c.installing?'pending':'fail';return `<div class="check ${cls}">${svg(cls)}<span>${html(t)}${c?.details?.[k]?'<br>'+html(c.details[k]):''}</span></div>`}).join('')}`
 const reboot=`${l.restartCheck&&c&&done===total?(c.verified?'<p class="verified" role="status">✓ Проверено после перезапуска. '+html(l.restartCheck)+'</p>':'<p>Сейчас всё работает. Чтобы убедиться, что настройки переживут перезапуск, сохрани работу в терминале и запусти ещё одну проверку.</p>'+btn(l.n===49?'verify-shop':'verify-restart','Перезапустить и проверить','refresh','','primary',!connected)):''}`
 const site=`${l.url&&connected&&!c?.installing?`<a class="button" rel="noopener noreferrer" target="_blank" href="${l.url}">${l.site}${svg('link')}</a>`:''}`
 let lead
 if(installing)lead=btn('manager','Открыть VirtualBox','link','','primary')
 else if(!connected)lead=limit?btn('switch','Переключить урок','play','','primary'):
    btn('boot',all.every(m=>m.state==='running')?'Дождаться загрузки':first?'Запустить сервер':'Запустить урок','play','','primary')
 else if(!first||sample)lead=btn('check',sample?'Проверить пример':'Проверить задание','check','','primary')
 else{
  // Terminal activity is private. The learner explicitly opens the check.
  const next=complete(l)
  const primary=next?btn('next',lessonPassed?'Перейти дальше →':'Вернуться к уроку','check','','primary'):
    fromTerminal?btn('check','Проверить работу','check','','primary'):btn('console','Открыть терминал','shell',l.ids[0],'primary')
  const other=next?btn('check','Проверить снова','refresh'):fromTerminal?btn('console','К терминалу','shell',l.ids[0]):btn('check','Проверить работу','check')
  lead='<div class="first-lab-actions">'+primary+other+'</div>'
 }
 let body
 if(inLesson){
  const wasOpen=selector=>$(selector)?.open?'open':''
  const tools=workspacePanel(l,$('.solution')?.open)
  const more=tools?'<details class="examples" '+(!$('.examples')&&sample?'open':wasOpen('.examples'))+'><summary>Готовый пример</summary>'+tools+'</details>':''
  // A short loss of connection must not take the terminal away.
  const hold=view==='desk'&&(!online||all.every(m=>m.state==='running'))
  outside=outside&&all.every(m=>m.state==='running')
  if(outside||!connected&&!installing&&!hold){
   entered=0
   const focused=document.activeElement?.dataset?.action
   drawRoom(l,all,{error,memory:msg&&!msg.ok&&!localError&&online?msg.memory:null,limit,extra:(sample?'<p class="warn">Сейчас открыт готовый пример, зачёта за него нет.</p>':'')+special+more})
   $('#lab').dataset.n=l.n
   if(focused)$('.say button[data-action="'+focused+'"]:not(:disabled)')?.focus({preventScroll:true})
   setView('room');sizeLesson()
   return
  }
  if(view==='room'&&entered===1)return
  if(view==='room'&&$('.room')?.dataset.mood==='boot'&&!entered){
   // The door is open: the last lines, then the way in.
   entered=1
   $('.room').dataset.mood='enter'
   film.stage=2
   return
  }
  const showCriteria=$('.criteria')?wasOpen('.criteria'):''
  setView('desk')
  const check=btn('check',sample?'Проверить пример':document.body.classList.contains('quiet')?'Проверить сейчас':c&&!c.installing&&done<total?'Проверить ещё раз':'Проверить работу','check','','primary',!connected)
  const controls=installing?lead:(fromTerminal||!connected?'':btn('console','Открыть терминал','shell',l.ids[0]))+check
  const showNotice=error||data.busy||!connected||msg&&!reportVisible&&!['boot','start','create','switch'].includes(msg.action)
  const report=c?(c.installing?'Установка продолжается':(sample?'Пример, без зачёта':'Проверено')+': '+done+' из '+total):'Что проверяется: '+total
  // Independent work has its own brief with the same list. Keep the installation
  // instructions available until the student can reach install-01 via SSH.
  const reference=independent&&!sample&&l.n!==42?'':instructions
  body=`<div class="intro"><div class="lesson-buttons">${controls}${special}${site}</div></div>
   ${sample?'<p class="warn">Это готовый пример, зачёта за него нет.</p>':''}
   ${showNotice?'<div class="hint '+(error?'warn':'')+'">'+html(!connected&&!installing&&!error&&!data.busy?'Связь с сервером прервалась, жду её.':hint)+'</div>':''}
   ${reboot}<div class="lesson-info">
   ${independent&&!sample?'':`<details class="criteria" ${showCriteria}><summary>${html(report)}</summary>${items}</details>`}
   ${reference||more?`<details class="extra" ${wasOpen('.extra')||(sample?'open':'')}><summary>Ещё</summary>${reference?`<details class="reference" ${wasOpen('.reference')}><summary>Справка о сервере</summary>${reference}</details>`:''}${more}</details>`:''}</div>`
 }else body=`<div class="intro row split"><div><div class="eyebrow">Урок ${num(l.no)} · ${html(l.tag)}</div><h1>${html(l.title)}</h1><p>${html(l.goal)}</p>${!connected&&!installing?memoryNote(all,active,limit):''}${l.scope?'<p><b>Где работаешь</b> · '+html(l.scope[0])+'</p><p><b>Что проверяем</b> · '+html(l.scope[1])+'</p>':''}</div>
 ${lead}</div>
 <section class="network"><div class="row split"><div class="minor">${svg('net')}Сеть лаборатории</div><small>${l.n===43?'10.10.10.0':'192.168.56.0'}/24</small></div>
 <div class="conn">${svg('mac',26)}Мой компьютер · VirtualBox</div><div class="wire ${all.length===2?'two':''}"></div>
 <div class="cards ${all.length===1?'single':''}">${all.map(machine).join('')}</div>
 <div class="flow">${html(l.flow)}</div></section>
 <div class="hint ${error?'warn':data.busy?'working':''}">${data.busy?'<i class="spinner"></i>':svg(error?'fail':msg?.ok?'pass':'pending')}${html(hint)}</div>
 <div class="panes"><section class="panel"><div class="row split"><h2>Задание</h2>${sample?'<span class="chip">Пример · без зачёта</span>':''}</div>
 ${special} ${instructions} ${workspacePanel(l,prev)}
 </section>
 <section class="panel"><div class="row split"><h2>Проверка результата</h2><span class="count">${c?done:'—'} / ${total}</span></div>
 <p>${c?(c.installing?'При последней проверке FreePBX ещё устанавливался. Дождись завершения в Debian и нажми «Проверить снова»':done===total?(sample?'Пример работает · без самостоятельного зачёта':'Все проверки пройдены'):first&&!done&&!fromTerminal?'Здесь увидишь, что уже получилось':'Есть что исправить')+' · '+new Date(c.time).toLocaleTimeString('ru-RU'):connected?'Готово к проверке.':'Сначала запусти машины урока.'}</p>
 ${items} ${reboot} <div class="foot">${btn('check',c?'Проверить снова':'Проверить','refresh','','',!connected)}${site}</div>
 </section></div>
 <p class="bottom">DAYMAYR Boutique · VirtualBox · Состояние проверяется заново после перезапуска ВМ. Последний результат сохранён в курсе отдельно от зачёта.</p>`
 $('#lab').innerHTML=body
 $('#lab').dataset.n=l.n
 if(inLesson)sizeLesson()
 const nav=$('#route'),tab=$('.lesson.on')
 if(tab&&nav.scrollHeight>nav.clientHeight&&(tab.offsetTop<nav.scrollTop||tab.offsetTop+tab.offsetHeight>nav.scrollTop+nav.clientHeight))nav.scrollTop=tab.offsetTop-nav.clientHeight/2
 if(nav.scrollWidth>nav.clientWidth&&tab)nav.scrollLeft=tab.offsetLeft-nav.offsetLeft-9
 $('#live').textContent=hint
 if(restore)Array.from(document.querySelectorAll('button[data-action]')).find(e=>e.dataset.action===restore[0]&&e.dataset.id===restore[1])?.focus({preventScroll:true})
}
async function request(path,params={}){
 const r=await fetch('/api/'+path,{...params,headers:{'Content-Type':'application/json','X-Daymayr':key},signal:AbortSignal.timeout(18000)})
 if(r.status===403){location.reload();throw Error('Сеанс обновлён')}
 if(!r.ok)throw Error(r.status===409?'Дождись завершения текущей операции.':'Не удалось выполнить запрос.')
 return r.json()
}
async function poll(){
 if(reading)return
 reading=true;clearTimeout(timer)
 try{
  data=await request('state');online=true;draw();notifyCourse()
  const l=current(),id=l.n+'-'+l.ids.map(i=>get(i).epoch).join('-')
  if(!inLesson&&!l.manual&&!data.busy&&!sending&&!data.checks[l.n]&&!autoChecks.has(id)&&l.ids.every(i=>get(i).ready)){
   autoChecks.add(id)
   await request('action',{method:'POST',body:JSON.stringify({n:l.n,action:'check'})}).catch(()=>{})
   data=await request('state');draw();notifyCourse()
  }
 }
 catch{online=false;if(data)draw();else $('#status').textContent='Нет связи. Открой локальную сборку курса.'}
 finally{reading=false;timer=setTimeout(poll,data?.busy?1000:4500)}
}
function confirmAction(action,vmId){
 const modal=$('#modal')
 const phones=action==='phones',isDemo=action==='example',switching=action==='switch',preparing=action==='prepare'
 $('#modalTitle').textContent=phones?(data.phones?'Отключить телефоны?':'Подключить телефоны?'):preparing?'Подготовить задачу?':switching?'Переключить урок?':isDemo?'Развернуть готовый пример?':'Выключить учебные машины?'
 $('#modalBody').textContent=phones?(data.phones?'Связь с обоими софтфонами прервётся.':'Для софтфонов на этом компьютере откроются локальные UDP-порты 5070 и 16000–16011. Пакеты передаются в voice-01 по SSH до отключения или остановки ВМ.'):preparing?(current().n===48?'На web-01 будет подключён репозиторий Zabbix для ARM64. Установи и настрой агент самостоятельно.':current().n===47?'На monitor-01 установятся сервер Zabbix и MariaDB. На db-01 добавится репозиторий для ARM64. Настройка агента, узла и триггера останется тебе.':current().n===45?'В pbx-01 будут установлены пакеты QEMU и запущена Debian 12 amd64. Нужен интернет. Установку FreePBX выполни внутри Debian самостоятельно.':'Внутри rescue-01 появится учебный образ на 96 МиБ. Системные разделы и настройки загрузки останутся без изменений.'):switching?'Сначала сохрани работу. Выключу '+running().filter(m=>!current().ids.includes(m.id)).map(m=>m.id).join(', ')+' и запущу машины выбранного урока.':'Сохрани работу в терминале. Система штатно завершит работу, файлы и настройки останутся на дисках.'
 if(isDemo||action==='own'||action==='resume'){
  const returning=action==='resume'
  const used=data.workspaces?.attempts.includes(current().n)
  $('#modalTitle').textContent=isDemo?'Открыть готовый пример?':returning?'Вернуться к своей машине?':used?'Продолжить свою попытку?':'Начать самостоятельную попытку?'
  const before=isDemo?'Сейчас развернём готовое решение. Можешь посмотреть, как всё устроено, и поковыряться внутри. Твой предыдущий результат сохранится. Проверка примера не идёт в зачёт.':returning?'Открою предыдущую машину с твоими файлами.':used?'Открою твою отдельную попытку с сохранёнными файлами.':'Запущу отдельную чистую машину без готового решения. Прежняя работа сохранится.'
  $('#modalBody').textContent=before+' Сохрани изменения в терминале. При переключении машины этой работы выключатся, SSH закроется.'+(!returning?' Для первого запуска понадобятся место на диске и интернет.':'')
 }
 if(action==='verify-restart'){
  const l=current()
  $('#modalTitle').textContent='Перезапустить '+l.ids[0]+' и проверить работу?'
  $('#modalBody').textContent='Сохрани файлы. Сеанс SSH закроется. После загрузки снова проверим '+({15:'запуск службы и страницу на порту 8080',36:'подключение раздела с логами',38:'подключение образа и чтение файла',39:'состояние зеркала и подключение диска'})[l.n]+'. Прежний зачёт сохранится.'
 }
 if(action==='verify-shop'){
  $('#modalTitle').textContent='Перезапустить final-01 и проверить магазин?'
  $('#modalBody').textContent='Сохрани файлы в терминале. Сеанс SSH закроется. На старых стендах лаборатория сохранит твою локальную запись daymayr.test в шаблоне cloud-init. Когда сервер поднимется, мы снова проверим имя, сайт и два визита.'
 }
 if(['example','own','resume'].includes(action)){
  const target=action==='resume'?data.lessons.find(t=>t.n===Number(vmId)):current()
  const notes=data.lessons.filter(t=>t.temporary&&target?.ids.includes(t.ids[0])&&get(t.ids[0])?.state==='running'&&(t.n===current().n||data.checks?.[t.n]))
  if(notes.length)$('#modalBody').textContent+=' '+notes.map(t=>t.temporary).join(' ')
 }
 if(['stop','halt','switch'].includes(action)){
  const affected=new Set(running().filter(v=>action==='halt'||(action==='switch'?!current().ids.includes(v.id):v.id===vmId)).map(v=>v.id))
  const notes=data.lessons.filter(t=>t.temporary&&affected.has(t.ids[0])&&(t.n===current().n||data.checks?.[t.n]))
  if(notes.length)$('#modalBody').textContent='Сохрани работу. Сеанс SSH закроется. Выключу '+[...affected].join(', ')+'. '+notes.map(t=>t.temporary).join(' ')+(switching?' После выключения запущу машины выбранного урока.':'')
 }
 modal.returnValue='cancel'
 modal.showModal()
 sizeLesson()
 return new Promise(resolve=>{modal.onclose=()=>{sizeLesson();resolve(modal.returnValue==='ok')}})
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]')
 if(!b||b.disabled||sending||data.busy)return
 const {action}=b.dataset,n=action==='resume'?Number(b.dataset.id):current().n,id=action==='resume'?'':b.dataset.id
 if(action==='next'){
  if(embedded&&courseOrigin&&lockedLesson===3&&complete(current()))notifyCourse('next')
  return
 }
 if(action==='inside'){
  const id=current().ids[0]
  outside=false;entered=1
  $('.room').dataset.mood='enter'
  $('.say').innerHTML=''
  window.cyberObarg.lid($('.room .pz'),'work',true)
  walkIn(id)
  return
 }
 if(action==='standalone'&&!embedded&&current().ids.includes(id)&&get(id).ready){
  window.open('/console/'+n+'#'+id,'_blank','noopener')
  return
 }
 if(action==='console'){
  if(embedded&&courseOrigin&&current().ids.includes(id)&&get(id).ready){
   parent.postMessage({type:'daymayr.lab.v1',event:'terminal',n,id},courseOrigin)
   if(inLesson){
    fromTerminal=true
    for(const detail of document.querySelectorAll('.lesson-info>details'))detail.open=false
    draw()
   }
  }
  return
 }
 if(['halt','stop','example','switch','prepare','phones','verify-shop','verify-restart','own','resume'].includes(action)&&!await confirmAction(action,id))return
 if(action==='halt'&&b.closest('#fleet')===null&&running().length===0)return
 localError='';sending=true;asked=action;draw()
 try{
  const at=Date.now()
  const {serial}=await request('action',{method:'POST',body:JSON.stringify({n,action,...(id?{id}:{})})})
  if(inLesson)lessonAction=serial
  if(embedded&&['check','verify-restart','verify-shop'].includes(action)&&Number.isSafeInteger(serial)&&serial>0)rememberCheck({serial,at,action})
 }
 catch(e){localError=e.message}
 finally{sending=false;await poll();draw()}
})
$('#search').addEventListener('input',()=>{last='';draw()})
window.addEventListener('hashchange',()=>{localError='';draw();scrollTo(0,0)})
poll()
