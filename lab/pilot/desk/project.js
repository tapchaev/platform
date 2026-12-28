// UI for the four project servers. "Computer" is the actual host, never a VM.
function projectHeader(){
 const {servers,launch}=data.project
 const on=servers.filter(s=>vm(s.id).state==='running').length
 const live=servers.filter(s=>active(s.id)).length
 const creating=servers.some(s=>['absent','unfinished'].includes(vm(s.id).state))
 const memory=servers.reduce((n,s)=>n+vm(s.id).ram,0)
 const demo=servers.filter(s=>vm(s.id).area?.startsWith('demo-')).map(s=>s.id)
 return `<section class="project-head">
  ${b('single',previous+' Урок 49 · Магазин','plain')}
  <h2>Инфраструктура DAYMAYR</h2>
  <p>Четыре сервера · ${memory} ГиБ ОЗУ · по SSH доступны ${live} из 4</p>
  <div class="project-tools">
  ${on<4?control('project-start',ico('play',16)+(creating?'Создать и запустить':'Запустить все 4'),'outline',!!launch.reason):''}
  ${control('project-check',ico('pulse',17)+'Проверить службы',on===4?'accent':'outline',!live)}
  ${on?control('project-stop','Выключить '+on,'plain'):''}</div>
  ${creating?'<p>Лаборатория создаст недостающие ВМ. Службы ты настроишь сам по заданиям курса.</p>':''}
  ${launch.reason&&on<4?`<p role="status">${esc(launch.reason)} ${b('all','Все машины →','plain')}</p>`:''}
  ${demo.length?`<p>Открыт пример на ${demo.join(', ')}. Для своего проекта вернись к своей попытке в соответствующем уроке.</p>`:''}
 </section>`
}
function projectDiagram(){
 const {servers}=data.project
 return `<section class="topo project-map" aria-label="Схема DAYMAYR">
 <div class="host-caption"><i class="machine-art client"></i><b>Твой компьютер</b></div>
 <svg viewBox="0 0 400 36" preserveAspectRatio="none" aria-hidden="true">
 <path d="M200 0V15M50 35V15H350V35M150 15V35M250 15V35" fill="none" stroke="#74749d" stroke-width="1.5"/></svg>
 <div class="nodes">${servers.map(({id,role})=>b('node:'+id,
 `<i class="machine-art host"></i><span>${id}</span>`,'server-node'+(active(id)&&!error?' online':''),
 `aria-label="${role} · ${label(vm(id))}" aria-pressed="${id===selected}"`)).join('')}</div>
 </section>`
}
function serviceReport(id){
 const report=data.project.report
 if(!report)return ''
 const passed=report.results[id]
 if(!passed)return passed===null?'<small>Проверка недоступна</small>':'<small>Без проверки</small>'
 const checks=Object.entries(data.project.servers.find(s=>s.id===id).checks)
 return `<small class="service-list">${checks.map(([key,label])=>`<span class="${passed.includes(key)?'good':'bad'}">${passed.includes(key)?'✓':'×'} ${esc(label)}</span>`).join('')}</small>`
}
function workstationInfo(){
 const {servers,workstation:connected,pages}=data.project
 const response=id=>{
  const code=pages?.results[id]
  if(code===undefined)return ''
  return '<small>'+(code?'HTTP '+code:'Нет ответа')+'</small>'
 }
 const enabled=servers.filter(s=>active(s.id)&&(s.id!=='net-01'||connected))
 const enabledNet=active('net-01')
 return `<section class="project-access">
 <h2>С твоего компьютера</h2>
 ${enabled.length?`<div class="endpoint-list">${enabled.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.link)} ↗${response(s.id)}</a>`).join('')}</div>`:'<p>Здесь появятся ссылки на запущенные серверы.</p>'}
 ${enabled.length?control('project-pages','Проверить веб-страницы','outline'):''}
 ${enabled.length?'<p>'+(pages?'Ответы на '+new Date(pages.time).toLocaleTimeString('ru-RU')+'. ':'')+(active('final-01')?'Каждая проверка добавляет одно посещение магазина.':'')+'</p>':''}
 <p>${connected?'Для почты, DNS и Samba открыты локальные порты. Системные настройки DNS не меняются.':enabledNet?'Открой локальные порты для почты, DNS и Samba.':'Для почты, DNS и Samba запусти net-01. Отдельная ВМ для клиента не нужна.'}</p>
 ${connected?control('disconnect-host','Отключить порты net-01','outline'):control('connect-host',ico('network')+'Подключить net-01','outline',!enabledNet)}
 ${connected?`<div class="host-commands">
 <p>В терминале своего компьютера проверь DNS через dig. Ожидается 192.168.56.49.</p>
 <code>dig +tcp +short @127.0.0.1 -p 48053 daymayr.test</code>
 <p>Общая папка Samba${data.platform==='darwin'?' · Finder → ⌘K':data.platform==='win32'?' · smbclient в WSL':' · smbclient'}</p>
 <code>${data.platform==='darwin'?'smb://127.0.0.1:48445/public':'smbclient -p 48445 //127.0.0.1/public -U manager'}</code></div>`:''}
 </section>`
}
