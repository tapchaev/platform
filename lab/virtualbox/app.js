function renderLesson(w,phase){
 const n=w.n,first=n===3,last=n===49
 let plan=[w.start,w.link,w.check,w.end]
 if(n===47)plan=phase?['Создай monitor-01 с Zabbix, Apache и собственной MariaDB. Восстанови снимок nginx-ok на web-01 из урока 16 и установи агент.','Открой http://192.168.56.30/zabbix. Добавь web-01 с адресом 192.168.56.10. Разреши опрос агента с .30 по TCP 10050.','В панели Zabbix найди свежую метрику web-01. Отдельно открой сайт на .10 и проверь ответ HTTP.','Приостанови проверки веб-узла, выключи web-01 и оставь monitor-01 включённым. Перейди к резервной БД.']:['Продолжай с monitor-01 после разбора. Сохрани nginx-ok и выключи web-01. Создай db-01, установи MariaDB с тестовыми данными и агент Zabbix. Не останавливай собственную базу monitor-01.',...plan.slice(1)]
 const names=['Что подготовить','Как связать','Как проверить','После работы']
 const step=plan.map((s,i)=>`<div class="step"><i>${i+1}</i><div><h3>${names[i]}</h3><p>${s}</p>${i===1&&n===46?`<code>${tunnel}</code>`:''}</div></div>`).join('')
 return `<div class="context"><span class="eyebrow">Урок ${pad(n)} · Работа ${pad(n-2)} из 47</span><small>${w.chapter}</small><div class="move"><button class="btn sq" aria-label="Предыдущий урок" data-to="${n-1}" ${first?'disabled':''}>${icon('left')}</button><button class="btn sq" aria-label="Следующий урок" data-to="${n+1}" ${last?'disabled':''}>${icon('right')}</button></div></div>
 <h1>${w.title}</h1>
 ${n===47?`<div class="phase"><button data-to="47-web" aria-pressed="${phase}">1. Разбор · Веб-сервер</button><button data-to="47" aria-pressed="${!phase}">2. Практика · База данных</button></div>`:''}
 ${diagram(w,phase)}
 ${[3,14,20,25,47].includes(n)?'<div class="row split" style="margin-top:14px;flex-wrap:wrap"><a class="btn hot" target="_blank" rel="noopener" href="http://127.0.0.1:58715/#'+n+'">Открыть практику в VirtualBox ↗</a><small>Пилот на Mac · нужна запущенная локальная лаборатория</small></div>':''}
 <div class="manual row">${icon('eye',17)}${n===43?'Две готовые ВМ на учебном узле. Доступ выдаёт преподаватель.':n===45?'Схема для x86-64. На Apple Silicon нужен отдельный стенд FreePBX.':'Это план. Запуск и состояние машин смотри в VirtualBox на своём компьютере.'}</div>
 <section class="recall"><div class="eyebrow">${icon('spark',16)}Вспомни без подсказки</div><h2>${phase?'Как убедиться, что работает сайт, если Zabbix уже видит сервер?':w.question}</h2><details><summary>Сверить ответ</summary><p>${phase?'Открой сайт по HTTP и проверь код ответа и ожидаемое содержимое. Доступный агент подтверждает только связь с самим агентом.':answers[n-3]}</p></details></section>
 <section><div class="row split"><h2>План работы</h2>${n===3?'<a href="#start">Первый запуск ↗</a>':n>=35&&n<=41?'<a href="#network">Диски и сеть ↗</a>':n!==43?'<a href="#registry">Все машины ↗</a>':''}</div>
 ${n===3?'<p class="foot">Уроки 1 и 2 пройдены в тренажёре. Перед созданием первой машины настрой одну общую сеть Host-only и выбери ISO под свой процессор.</p>':''}
 <div class="steps">${step}</div><div class="finish">${phase?'<button class="btn hot" data-to="47">К резервной базе →</button>':`<button id="mark" aria-pressed="${done.has(n)}" class="btn ${done.has(n)?'is':''}">${icon('tick')}${done.has(n)?'Результат проверен':'Я проверил результат'}</button><button class="btn hot" data-to="${last?'registry':n+1===47?'47-web':n+1}">${last?'К списку машин':'Дальше · Урок '+pad(n+1)} ${icon('arrow',16)}</button>`}</div><p class="foot">Самопроверка · Отметки хранятся ${storage?'в этом браузере':'до закрытия страницы'}. Оценки и прогресс основного курса не меняются.</p></section>`
}
const panels=[['lesson','lab','Моя лаборатория'],['registry','rack','Машины'],['network','net','Сеть'],['start','book','Инструкция']]
const help=items=>items.map(([t,p,code])=>`<section class="info"><h2>${t}</h2><p>${p}</p>${code?`<code>${code}</code>`:''}</section>`).join('')
function reference(key){
 const title=key==='registry'?'Машины за весь курс':key==='network'?'Как связать машины':'Как начать практику'
 const body=key==='registry'?`<p>На x86-64 за курс понадобится 13 локальных ВМ. Одновременно включай одну или две. Золотым отмечен первый урок. Нажми номер, чтобы открыть задание.</p><div class="registry">${Object.values(vm).map(m=>card(m,null,'',true)).join('')}</div><div class="info"><h2>За пределами VirtualBox</h2><p>На уроке 43 открой отдельный узел Proxmox с двумя готовыми гостями. На Apple Silicon урок 45 также проходит на выделенном стенде.</p><a href="#43">Открыть Proxmox →</a><a href="#45">Открыть FreePBX →</a></div>`:key==='network'?help([...network,notes[1],notes[2],notes[3]]):help(guide)+`<h2>До запуска курса</h2>${help(notes)}<section class="info"><h2>Документация</h2>${sources.map(([s,u])=>`<a target="_blank" rel="noopener" href="${u}">${s} ↗</a>`).join('')}<a href="https://pubmed.ncbi.nlm.nih.gov/29733621/" rel="noopener" target="_blank">Pan и Rickard · Перенос знаний после самопроверки ↗</a></section>`
 return `<div class="row split listtitle"><span class="eyebrow">Linux · DAYMAYR Boutique</span><button class="btn" data-to="${lastRoute}">← Урок ${pad(selected)}</button></div><h1>${title}</h1>${body}<button class="btn hot" data-to="${lastRoute}">Вернуться к уроку ${pad(selected)}</button>`
}
let lastRoute='3'
function route(){
 const id=location.hash.slice(1),key=['start','registry','network'].includes(id)?id:'lesson',phase=id==='47-web'
 if(key==='lesson'){selected=phase?47:work.find(w=>w.n===Number(id))?.n||3;lastRoute=phase?id:String(selected)}
 const w=work[selected-3]
 $('#nav').innerHTML=panels.map(([k,ic,t])=>`<a class="tab" ${k===key?'aria-current="page"':''} href="#${k==='lesson'?lastRoute:k}">${icon(ic,17)}${t}</a>`).join('')
 $('#page').innerHTML=key==='lesson'?renderLesson(w,phase):reference(key)
 $('#mobile').innerHTML=`<option disabled value="">Выбрать урок</option>`+work.map(w=>`<option value="${w.n}">${pad(w.n)} · ${w.title}${done.has(w.n)?' ✓':''}</option>`).join('')
 $('#mobile').value=key==='lesson'?String(selected):''
 list(true);showStats()
 document.title=$('h1').textContent+' · Моя лаборатория'
 window.scrollTo(0,0)
}
$('#query').oninput=()=>list()
$('#mobile').onchange=e=>location.hash=e.target.value
document.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b||b.disabled)return
 if(b.dataset.to){
  if(b.closest('#rail'))$('#query').value=''
  if(location.hash==='#'+b.dataset.to)route();else location.hash=b.dataset.to
 }
 if(b.dataset.copy)try{await navigator.clipboard.writeText(b.dataset.copy);toast('IP скопирован')}catch{toast('Адрес '+b.dataset.copy)}
 if(b.id==='mark'){
  if(done.has(selected))done.delete(selected);else done.add(selected)
  try{localStorage.setItem(memkey,JSON.stringify([...done]))}catch{storage=false}
  b.classList.toggle('is',done.has(selected));b.setAttribute('aria-pressed',done.has(selected))
  b.innerHTML=icon('tick')+(done.has(selected)?'Результат проверен':'Я проверил результат')
  $('#mobile').selectedOptions[0].textContent=pad(selected)+' · '+work[selected-3].title+(done.has(selected)?' ✓':'')
  list();showStats();toast((done.has(selected)?'Отметка добавлена':'Отметка снята')+(storage?'':' · Только до закрытия страницы'))
 }
})
window.addEventListener('hashchange',route)
route()
