const ico=(k,size=18)=>`<svg class="lc-icon" aria-hidden="true" style="width:${size}px;height:${size}px" viewBox="0 0 24 24"><use href="#lc-${k}"/></svg>`
const b=(act,label,cl='',attrs='')=>`<button type="button" class="cursor-interaction ${cl}" data-do="${act}" ${attrs}>${label}</button>`
const roleIcons={'linux-01':'term','web-01':'web','net-01':'network','client-01':'person','db-01':'sql','db-server':'sql','monitor-01':'pulse','mysql-01':'archive','access-01':'shield','guard-01':'secure','volume-01':'layers','disk-01':'drive','rescue-01':'reset','raid-01':'drive','mail-01':'mail','app-server':'code','blog-01':'globe','voice-01':'phone','pbx-01':'phone','final-01':'web'}
const root=$('main'),route=JSON.parse($('#route').textContent)
const places=[...new Map(route.map(item=>[item.ch,item.chapter])).values()]
const previous=ico('right').replace('lc-icon','lc-icon backwards')
const stateLabels={absent:'Нужно создать',unfinished:'Создание прервано',unavailable:'Нет связи',poweroff:'Выключена',aborted:'Прервана',saved:'Сохранена',paused:'Пауза',running:'Загрузка',starting:'Запускается',stopping:'Выключается'}
const activeStates=['running','starting','paused','stopping','saving','restoring','snapshotting','teleporting']
let project=false
let data,current,n=startLesson,selected='',ch,all=false,page=0,panel='',shots=[],restoring,shop,serial,feedback='',error='',busy=false,timer,fetching=false,retry=false
const vm=id=>data.vms.find(m=>m.id===id)
const active=id=>vm(id)?.ready===true
const ready=id=>!['absent','unfinished','unavailable'].includes(vm(id)?.state)
const running=()=>data.vms.filter(m=>activeStates.includes(m.state))
const items=()=>[...new Set([...current.ids,...running().map(m=>m.id),...data.vms.filter(m=>ready(m.id)).map(m=>m.id)])]
const taskFor=id=>current.ids.includes(id)?current:data.lessons.find(t=>t.ids.includes(id))
const label=m=>m.ready?'Работает':m.state==='running'&&m.os==='install'?'Установка / SSH':stateLabels[m.state]||'Переход'
const dot=m=>`<span class="state ${m.ready?'live':m.state==='poweroff'?'off':'new'}"><i></i>${label(m)}</span>`
const control=(key,text,cl='',disabled=false)=>b(key,text,cl,disabled||!!data.busy||busy||!data.version||error?'disabled':'')
function lesson(num,companyMode=false){
 n=num;detail=''
 current=data.lessons.find(l=>l.n===n)||{n,title:n===1?'Куда я подключился?':'Папка для сайта',ids:[]}
 project=!!(companyMode&&current.projectIds&&data.project)
 if(project)current={...current,ids:current.projectIds}
 ch=route[n-1].ch
 selected=current.ids[0]||''
 panel='';page=0;all=false;shop=null;feedback=''
}
function hero(){
 if(project)return projectHeader()
 return `<section class="viewpoint"><div class="htext">
 <label class="picker over">${ico('mount',20)} Linux / Глава ${pad(ch)} ${ico('down',16)}
 <select aria-label="Глава Linux" id="chapter">${places.map((p,i)=>`<option value="${i+1}" ${ch===i+1?'selected':''}>${i+1} · ${esc(p)}</option>`).join('')}</select></label>
 <h2>${esc(places[ch-1])}</h2>
 <label class="picker">Урок ${pad(n)} · ${esc(current.title)} ${ico('down',16)}
 <select id="task" aria-label="Урок Linux">${route.filter(r=>r.ch===ch).map(r=>`<option value="${r.n}" ${r.n===n?'selected':''}>${pad(r.n)} · ${esc(data.lessons.find(l=>l.n===r.n)?.title||(r.n===1?'Куда я подключился?':'Папка для сайта'))}</option>`).join('')}</select></label>
 <div class="hero-bottom">${b('lesson','<i class="aslan"></i> К уроку с Асланом '+ico('right',16),'ghost')}
 ${current.projectIds?b('project','4 сервера DAYMAYR '+ico('right',16),'accent'):''}
</div></div></section>`
}
function machines(){
 const inventory=items()
 if(!all&&!current.ids.includes(selected))selected=current.ids[0]||''
 if(!inventory.includes(selected)&&all)selected=inventory[0]||''
 page=Math.max(0,Math.min(page,Math.ceil(inventory.length/3)-1))
 const visible=all?inventory.slice(page*3,page*3+3):current.ids
 if(all&&!visible.includes(selected)){selected=visible[0]||'';panel=''}
 return `<section class="inventory">
 <div class="line inv-heading"><h2>${project?'Серверы':'Виртуальные машины'}</h2>
 ${inventory.length?`<div class="seg">${b('subset',project?'Проект':'Для урока',!all?'chosen':'','aria-pressed="'+(!all)+'"')+b('all','Все · '+inventory.length,all?'chosen':'','aria-pressed="'+all+'"')}</div>`:''}</div>
 ${visible.map(id=>{
 const m=vm(id)
 const service=project&&data.project.servers.find(s=>s.id===id)
 return b('machine:'+id,`<i class="badge">${ico(roleIcons[id]||'server',21)}</i><span class="machine-caption"><b>${m.id}</b><small>${esc(service?.role||m.title)}</small>${service?serviceReport(id):''}</span>${dot(m)}${ico('right',16)}`,'machine '+(id===selected?'selected':''),'aria-pressed="'+(id===selected)+'"')
 }).join('')}
 ${!visible.length?'<p class="first-note">Уроки 1 и 2 проходят в тренажёре. В уроке 3 создадим первую виртуальную машину.</p>':''}
 ${all&&inventory.length>3?`<div class="pagination">${b('page:-1',previous,'','aria-label="Предыдущие машины" '+(!page?'disabled':''))} ${page+1} / ${Math.ceil(inventory.length/3)} ${b('page:1',ico('right'),'','aria-label="Следующие машины" '+((page+1)*3>=inventory.length?'disabled':''))}</div>`:''}
 ${project&&!all&&data.project.report?'<p class="service-time">Проверка служб · '+new Date(data.project.report.time).toLocaleTimeString('ru-RU')+' · без зачёта</p>':''}
 ${project&&!all?workstationInfo():''}
 ${!all&&n===49&&!project?shopInfo(shop||{ready:active('final-01')},''):''}
 </section>`
}
function inspector(){
 const m=vm(selected)
 if(m&&!data.version&&data.setup)return `<aside class="inspector start"><div class="first-art">${ico('vm',58)}</div><h2>Подготовь лабораторию</h2><p role="status">${esc(data.setup)}</p>${b('lesson',ico('term')+'Вернуться в урок','accent')}</aside>`
 if(!m)return `<aside class="inspector start first-sim">${diagram()}<h2>Начни в тренажёре</h2><p>Попробуй первые команды прямо в уроке. Подключать VirtualBox пока не нужно.</p>${b('lesson',ico('term')+'Открыть тренажёр','accent')+b('first','К первой машине '+ico('right'),'plain')}</aside>`
 if(panel)return actionPanel(m)
 const on=m.state==='running',fresh=m.state==='absent',unfinished=m.state==='unfinished',install=m.os==='install'
 const canStart=['absent','unfinished','poweroff','saved','aborted'].includes(m.state)
 const need=!!data.project?.blocked[m.id]
 const server=project&&data.project.servers.find(s=>s.id===selected)
 const opening=on?(m.ready?control('open',ico('term',20)+'Открыть терминал','accent'):control('manager','Открыть VirtualBox','accent')):
 canStart?control('start',ico(fresh?'add':'play',19)+(fresh?'Создать и запустить':unfinished?'Продолжить создание':'Запустить'),'accent'):
 control('manager','Открыть VirtualBox','accent')
 return `<aside class="inspector">${server?projectDiagram():diagram()}<div class="body">
 <div class="line vm-name"><h2>${m.id}</h2>${dot(m)}</div>
 <div class="subtitle">${esc(server?.role||m.title)}${m.area?' · '+(m.area.startsWith('demo-')?'Пример без зачёта':'Своя попытка')+' № '+esc(m.area.split('-')[1]):''}</div>
 <div class="specs"><div><small>Система</small><b>${m.os==='ubuntu'?'Ubuntu 24.04':'Debian 12'}</b></div><div><small>Память</small><b>${m.ram} ГиБ</b></div><div><small>Диск</small><b>${m.size} ГиБ</b></div></div>
 ${m.disks.length?`<p class="extra">Учебные диски · ${m.disks.map(v=>v/1024+' ГиБ').join(' + ')}</p>`:''}
 <div class="line ip"><span>${ico('network',17)}${fresh?'Будущий IP':'IP-адрес'}</span><code>${m.ip}</code></div>
 <div class="operations">${opening}
 <div class="secondary">${on?control('stop',ico('stop',15)+'Выключить')+control('restart',ico('reset',15)+'Перезапуск','',!m.ready):''}
 ${ready(selected)?control('snaps',ico('layers',16)+'Снимки'):''}</div>
 ${on&&m.ready&&(!data.platform||data.platform==='darwin')?control('terminal','Открыть в Терминале Mac ↗','native'):''}
 ${(fresh||unfinished)&&!need?`<span class="create-note">Машина будет создана на твоём компьютере.</span>`:''}
 ${on&&!m.ready?`<span class="create-note">${install?'Установи Debian в окне VirtualBox. Инструкция есть в задании.':'Ожидаю подключения SSH…'}</span>`:''}</div>
 ${server?'<p class="project-guide">'+esc(server.guide)+'</p>':''}</div></aside>`
}
function actionPanel(m){
 let title,text='',controls=''
 if(panel==='project-stop'){
  title='Выключить серверы проекта?'
  text='Сохрани работу. Сеансы SSH и подключения к сервисам закроются. Диски останутся на компьютере.'
  controls=control('project-stop-confirm','Выключить серверы','accent')
 }else if(panel==='limit'){
  title='Запуск '+m.id
  text=data.project.blocked[m.id]||'Обнови лабораторию.'
  if(running().length===2)text+=' Выбери, какую машину выключить перед запуском '+m.id+'.'
  for(const t of data.lessons)if(t.temporary&&data.checks?.[t.n]&&vm(t.ids[0])?.state==='running')text+=' '+t.ids[0]+'. '+t.temporary
  controls=running().filter(v=>v.state==='running'&&running().length===2).map(v=>control('swap:'+v.id,'Выключить '+v.id+' и запустить '+m.id,'outline')).join('')||control('manager','Открыть VirtualBox','outline')
 }else if(panel==='snaps'){
  title='Снимки '+m.id
  text=m.state==='poweroff'?'Снимок сохраняет диски и настройки на твоём компьютере.':'Чтобы сделать снимок или восстановить его, сначала штатно выключи ВМ.'
  controls=m.state==='poweroff'?control('snapshot',ico('add')+'Сделать снимок','accent'):m.state==='running'?control('stop','Выключить машину','outline'):''
  controls+=`<div class="snaplist">${shots===null?'Читаю список снимков…':shots.length?shots.map(s=>control('restore:'+s.uuid,ico('layers')+'<span>'+s.name.slice(8,18)+' · '+s.name.slice(19,27).replaceAll('-',':')+' UTC</span><em>Вернуть</em>','item',m.state!=='poweroff')).join(''):'Снимков лаборатории пока нет.'}</div>`
 }else{
  const restore=panel==='restore'
  title=(restore?'Вернуть снимок ':panel==='stop'?'Выключить ':'Перезапустить ')+m.id+'?'
  text=restore?'Все изменения дисков после снимка '+restoring.name+' будут потеряны. Сохрани нужные файлы отдельно.':'Сначала сохрани работу. Сеансы SSH закроются. Файлы останутся на диске.'
  const tmp=data.lessons.find(t=>t.temporary&&t.ids[0]===m.id&&(t.n===n||data.checks?.[t.n]))
  if(tmp&&!restore)text='Сначала сохрани работу. Сеансы SSH закроются. '+tmp.temporary
  controls=control('confirm',restore?'Восстановить':panel==='stop'?'Выключить':'Перезапустить','accent')
 }
 return `<aside class="inspector state-panel"><div class="line">${b('cancel',previous+' '+m.id,'plain')}${dot(m)}</div>
 <div class="state-inner"><i class="bigicon">${ico(panel==='snaps'||panel==='restore'?'layers':'server',32)}</i>
 <h2>${title}</h2><p>${text}</p>${controls}${b('cancel','Назад','plain')}</div></aside>`
}
let rendered=''
function draw(){
 const message=error||data?.busy?.message||feedback
 const banner=message?`<div role="status" class="notice">${esc(message)} ${b(error?'retry':'dismiss',error?'Повторить':'×','',data?.busy?'disabled':'aria-label="Закрыть сообщение"')}</div>`:''
 if(!data){if(error)root.innerHTML=banner;return}
 const html=`<div class="heading"><h1>Моя лаборатория</h1><div class="capacity">
 <span>${ico('vm',19)} ${data.version?'VirtualBox · локально':'VirtualBox не найден'}</span><b>ВМ в работе · ${running().length} · ${running().reduce((sum,m)=>sum+m.ram,0)} ГиБ</b></div></div>
 ${banner}<div class="desk"><div class="left">${hero()}${machines()}</div>${inspector()}</div>`
 if(rendered===html)return
 const focus=document.activeElement,act=focus?.dataset.do
 rendered=html
 root.innerHTML=html
 if(act)Array.from(root.querySelectorAll('button')).find(v=>v.dataset.do===act)?.focus({preventScroll:true})
 if(focus?.id)document.getElementById(focus.id)?.focus({preventScroll:true})
 $('.announce').textContent=message||places[ch-1]+' · Урок '+n+(selected?' · '+selected+' · '+label(vm(selected)):'')
}
async function poll(){
 if(fetching){retry=true;return}
 clearTimeout(timer);fetching=true
 try{
  const fresh=await request('state')
  data=fresh;error=''
  if(!current)lesson(n,location.hash==='#daymayr')
  if(serial&&!data.busy&&data.notice?.serial>serial){serial=null;feedback='Лаборатория обновлена.'}
  if(data.notice?.serial===serial&&serial&&!data.busy){
   feedback=data.notice.text
   serial=null
   if(data.notice.action==='snapshot'&&data.notice.ok&&panel==='snaps')await readShots()
  }
  if(n===49&&!project){
   shop=active('final-01')?await request('services').catch(()=>null):null
  }
  draw()
 }catch(e){error=e.message;draw()}
 finally{
  fetching=false
  timer=setTimeout(poll,retry?20:data?.busy||serial?900:4000);retry=false
 }
}
async function submit(action,more={}){
 if(!selected||busy||data.busy||error)return
 const id=selected,t=taskFor(id)
 busy=true
 if(action!=='snapshot')panel=''
 feedback='Отправляю запрос…';draw()
 try{
  const group=action.startsWith('project-')||action.endsWith('-host')
  const input={action,n:group?49:t.n,...(group||action==='manager'?{}:{id}),...more}
  serial=(await request('action',input)).serial
 }catch(e){feedback=e.message}
 finally{busy=false;await poll()}
}
async function readShots(){
 const id=selected
 shots=null;draw()
 try{
  const response=await request('snapshots',{id})
  if(id===selected)shots=response
 }catch(e){feedback=e.message;shots=[]}
 draw()
}
root.addEventListener('change',e=>{
 if(e.target.id==='chapter')lesson(route.find(r=>r.ch===Number(e.target.value)).n)
 else if(e.target.id==='task')lesson(Number(e.target.value))
 draw();poll()
})
root.addEventListener('click',e=>{
 const button=e.target.closest('button[data-do]')
 if(!button||button.disabled)return
 const [action,arg]=button.dataset.do.split(':')
 if(action==='node'){
  const same=arg===detail
  detail=same?'':arg
  if(vm(arg)&&current.ids.includes(arg))selected=arg
  draw();return
 }
 detail=''
 if(action==='retry')return poll()
 if(action==='single'||action==='project')lesson(49,action==='project')
 if(action==='project-stop')panel=action
 if(action==='project-stop-confirm')return submit('project-stop')
 if(['project-start','project-check','project-pages','connect-host','disconnect-host'].includes(action))return submit(action)
 if(action==='lesson')return channel(action,{n})
 if(action==='open')return channel('terminal',{n:taskFor(selected).n,id:selected})
 if(action==='first')lesson(3)
 if(action==='dismiss')feedback=''
 if(action==='all'||action==='subset'){
  all=action==='all';page=0;panel='';selected=current.ids[0]||(all?items()[0]:'')
 }
 if(action==='machine'){selected=arg;panel=''}
 if(action==='page'){page+=Number(arg);selected=items()[page*3];panel=''}
 if(action==='cancel')panel=''
 if(action==='start'){
  if(data.project?.blocked[selected])panel='limit'
  else return submit('start')
 }
 if(action==='swap')return submit('start',{replace:arg})
 if(['manager','terminal','snapshot'].includes(action))return submit(action)
 if(['stop','restart'].includes(action))panel=action
 if(action==='snaps'){panel='snaps';return readShots()}
 if(action==='restore'){restoring=shots.find(s=>s.uuid===arg);if(restoring)panel='restore'}
 if(action==='confirm')return submit(panel,panel==='restore'?{uuid:restoring.uuid}:{})
 draw()
 if(matchMedia('(max-width:710px)').matches&&action==='machine')$('.inspector').scrollIntoView()
})
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(panel){panel='';draw()}else channel('close')
 }
})
new ResizeObserver(()=>channel('height',{height:Math.ceil(root.getBoundingClientRect().height)})).observe(root)
window.addEventListener('message',()=>channel('height',{height:Math.ceil(root.getBoundingClientRect().height)}))
poll()
