function createInvestigationLab(host,linux=false) {
  const stand=linux?createLinuxStand():createStudioStand()
  const {tickets,tools,devices,faults,fresh,check,tick,repair,hints}=stand
  const key=linux?'cyborg.linux.investigations.v1':'cyborg.network.investigations.v2'
  const doc=host.attachShadow({mode:'open'})
  const $=s=>doc.querySelector(s)
  // The net course has faults, the shop has Amina's tickets. Each keeps its own word.
  const word=linux?{one:'Заявка',many:'Заявки',of:'заявки',all:'Все заявки',next:'Следующая заявка →',other:'К другим заявкам',look:'Посмотреть заявки'}:
    {one:'Поломка',many:'Поломки',of:'поломки',all:'Все поломки',next:'Следующая поломка →',other:'К другим поломкам',look:'Посмотреть поломки'}
  const names=stand.names||{client:'Посетитель',dns:'DNS-сервер',old:'Старый сервер',new:'Новый сервер'}
  // Describe the reported symptom, never the hidden cause of a mixed ticket.
  const goals=linux?{
    name:'Покупатель должен видеть обложку коллекции вместо ошибки HTTP 404.',
    access:'Покупатель должен видеть фото рубашки без ошибки HTTP 403.',
    service:'После обновления цен каталог должен снова открываться у покупателей.',
    space:'Загрузка должна завершиться. На витрине должна появиться осенняя коллекция v2.',
    root:'По ссылке из письма должна открываться осенняя коллекция v2.',
    mixed:'К началу продаж сайт должен открываться и показывать осеннюю коллекцию v2.'
  }:{
    dns:'По старой ссылке должна открываться осенняя коллекция v2.',
    port:'Браузер должен подключиться к витрине и показать каталог v2.',
    hosts:'На ноутбуке Лейлы должна открываться та же коллекция v2, что и у коллег.',
    proxy:'Покупатель должен увидеть каталог v2 без ошибки 502.',
    cert:'Коллекция v2 должна открываться без предупреждений о безопасности соединения.',
    mixed:'К началу распродажи ссылка из рассылки должна вести на коллекцию v2.'
  }
  const devicesOf=id=>Object.keys(devices).find(k=>devices[k].includes(id))
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const num=i=>String(i+1).padStart(2,'0')
  let index=0, cases=tickets.map((_,i)=>fresh(i)), medals=tickets.map(()=>false)
  const savedCases=cases.map(c=>JSON.stringify(c))
  let selected='client', ready=false, path='',tag='',error='',draft={},extra,storageWarning=false
  function readSaved(){
    let raw
    try{raw=localStorage.getItem(key)}
    catch{storageWarning=true;return false}
    try{
      // Preserve progress and evidence from the original training site.
      const data=JSON.parse(raw,(_,value)=>typeof value==='string'
        ?value.replaceAll('/sites/portfolio','/sites/catalog').replaceAll('studio.test','daymayr.test')
          .replaceAll('ПОРТФОЛИО / V','DAYMAYR / V')
          .replaceAll('studio.conf','daymayr.conf').replaceAll('studio.crt','daymayr.crt').replaceAll('Ривьера в цвете','Осенняя коллекция')
        :value)
      if(!Array.isArray(data?.cases)||data.cases.length!==tickets.length)return
      return data
    }catch{}
  }
  // One damaged ticket must not erase the other five. Merge other tickets
  // when saving from a second tab, including credits already earned there.
  function valid(c){
    const event=e=>e&&typeof e.text==='string'&&typeof e.cmd==='string'&&(!e.id||Object.hasOwn(tools,e.id))
    return c&&Array.isArray(c.history)&&c.history.every(event)&&
      c.observed&&typeof c.observed==='object'&&Object.values(c.observed).every(event)&&
      Array.isArray(c.fixes)&&c.fixes.every(f=>f&&Object.hasOwn(faults,f.id)&&Array.isArray(f.proof)&&f.proof.every(event))&&
      Array.isArray(c.issues)&&c.issues.length&&c.issues.every(id=>Object.hasOwn(faults,id))&&
      (!c.view||['v1','v2','bad','refused','tls','offline','missing','denied'].includes(c.view.mode))
  }
  function merge(except){
    const data=readSaved()
    if(data===false)return 'unavailable'
    if(!data)return
    let conflict=false
    if(except===undefined&&Number.isInteger(data.index)&&tickets[data.index])index=data.index
    data.cases.forEach((s,i)=>{
      if(valid(s)){
        const snapshot=JSON.stringify(s)
        if(snapshot!==savedCases[i]){
          if(i===except)conflict=true
          cases[i]=s
          savedCases[i]=snapshot
        }
      }
      medals[i]=medals[i]||s?.done===true||data.medals?.[i]===true
    })
    if(conflict)return 'conflict'
  }
  merge()
  const firstCase=()=>linux&&index===0
  const active=()=>cases[index]
  function save(){
    const state=merge(index)
    if(state==='conflict'){
      error='В другой вкладке изменилось это расследование. Открыли сохранённый результат. Проверь журнал перед следующим действием.'
      draft={}
      return false
    }
    if(active().done)medals[index]=true
    if(linux)window.linuxPath.updateMedals(medals)
    if(state!=='unavailable')try{
      localStorage.setItem(key,JSON.stringify({index,cases,medals}))
      cases.forEach((c,i)=>{savedCases[i]=JSON.stringify(c)})
      storageWarning=false
    }catch{storageWarning=true}
    return true
  }
  function trace() {
    if(linux)return
    const group=$('#packets')
    group.replaceChildren()
    const ink={dns:'#7ecdff',old:'#fac27c',new:'#65edbf'}[path]||'#65edbf'
    $('.board').style.setProperty('--ink',ink)
    for (const id of ['old','new','dns']) $('#wire-'+id).classList.toggle('active',id===path)
    $('#tag').textContent=tag
    if (!path || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const line=$('#wire-'+path)
    const ns='http://www.w3.org/2000/svg'
    const dot=document.createElementNS(ns,'circle'),motion=document.createElementNS(ns,'animateMotion')
    dot.setAttribute('r','4')
    motion.setAttribute('path',line.getAttribute('d'))
    motion.setAttribute('dur','2.3s')
    motion.setAttribute('repeatCount','indefinite')
    motion.setAttribute('begin','indefinite')
    dot.append(motion)
    group.append(dot)
    motion.beginElement()
  }

  function inspect(){
    if(linux)return extra.inspect(selected)
    for(const el of doc.querySelectorAll('.device')){
      el.setAttribute('aria-pressed',String(selected===el.dataset.host))
      el.classList.toggle('aim',el.dataset.host===path)
    }
    const bar=$('#inspect')
    bar.innerHTML='<b>'+names[selected]+'</b>'+devices[selected].map(id=>
      '<button data-test="'+id+'" title="'+esc(tools[id][2])+'">'+tools[id][0]+'</button>').join('')
    $('form label').textContent=({client:'visitor',new:'web-02',dns:'dns',old:'web-01'})[selected]+':~$'
  }
  function showResult(){
    const last=active().history.at(-1),origin=last?.id&&devicesOf(last.id)
    const el=$('#signal')
    el.textContent=error||(last?last.text:linux?'Выбери проверку выше или набери команду в терминале.':'Выбери устройство на схеме и нажми на одну из проверок под ней.')
    el.classList.toggle('result',!!last&&!error)
    if(last&&!error){
      const source=document.createElement('small')
      source.textContent=origin?'Последняя проверка · '+names[origin]+' / '+toolTitle(last.id):last.cmd
      el.prepend(source)
    }
    for(const node of doc.querySelectorAll('#inspect button')){
      node.dataset.last=String(node.dataset.test===last?.id&&!error)
    }
    if(!linux){
      path=origin===selected&&!error?last.path||'':''
      tag=path?last.tag||'':''
      trace()
      for(const node of doc.querySelectorAll('.device'))node.classList.toggle('aim',node.dataset.host===path)
    }
  }
  function selectHost(id){
    selected=id
    error=''
    inspect()
    showResult()
  }
  function showLog(){
    const out=$('#output')
    out.replaceChildren()
    const rows=active().history.slice(-6).flatMap(e=>['$ '+e.cmd,e.text])
    if(!rows.length)rows.push(...(linux?['# Linux · тренажёр DAYMAYR','Выбери раздел и проверку или введи команду.','Впервые в терминале? Нажми «Я с нуля».']:['# Симулятор сети · daymayr.test','Выбери устройство на схеме или введи команду.']))
    if(error)rows.push(error)
    for(const text of rows){
      const row=document.createElement('div')
      row.textContent=text
      out.append(row)
    }
    out.scrollTop=out.scrollHeight
  }
  function preview(){
    if(linux)return extra.preview(active(),index)
    const v=active().view
    const initial=['v1','refused','v1','bad','tls','v1'][index]
    const mode=v?.mode||initial
    $('#source').textContent=v?(v.id==='client'?'Посетитель':'Напрямую'):'От клиента'
    $('.photo').className='photo '+(mode==='v1'?'':mode==='v2'?'fresh':'failed')
    const [title,label]={
      v1:['Монохром','DAYMAYR / V1'],v2:['Осенняя коллекция','DAYMAYR / V2'],
      bad:['502 Bad Gateway','ОШИБКА САЙТА'],refused:['Нет подключения','СОЕДИНЕНИЕ ОТКЛОНЕНО'],tls:['Соединение прервано','ОШИБКА TLS']
    }[mode]
    $('#collection').textContent=title
    $('#version').textContent=label
  }
  // Keep the result with its controls, including when a touch browser moves focus
  // without scrolling or the course tabs cover the bottom of the viewport.
  function focusWork(target){
    if(!target)return
    target.focus({preventScroll:true})
    if(matchMedia('(max-width:900px)').matches){
      const panel=$(target.id==='shell'?'.console':'#signal')
      requestAnimationFrame(()=>{
        if(doc.activeElement!==target)return
        // The standalone file has document scroll padding. A direct visit on
        // the web loads the course stylesheet later. Use the actual tab bar.
        const bottom=host.getRootNode().querySelector('.tr-tabs')?.getBoundingClientRect().top||innerHeight
        const gap=target.id==='shell'?32:84
        window.scrollBy({top:panel.getBoundingClientRect().bottom+gap-bottom,behavior:'instant'})
      })
    }else target.scrollIntoView({block:'nearest'})
  }
  function render(){
    const s=active(), [title,quote,author]=tickets[index]
    // On touch WebKit the tapped button may never receive keyboard focus.
    const opening=!linux&&$('main').dataset.untouched!==undefined&&s.tests===1
    const focusedTest=opening?'client':doc.activeElement?.dataset.test
    const starting=firstCase()&&s.started&&$('main').dataset.stage==='start'
    if(linux){
      $('.back').href='#/project'
      $('.back').lastChild.textContent='Магазин'
      $('.brand').href='#/'
    }
    $('h1').textContent=title
    $('.lead').textContent=author+' · '+window.studentDisplay.address(quote)
    $('#score').textContent=medals.filter(Boolean).length+' / '+tickets.length
    $('#hint').hidden=s.done
    $('#restart').style.marginLeft=s.done?'auto':''
    const n=Object.keys(s.observed).length
    const last=s.history.at(-1)
    if(linux)$('#intro').hidden=s.done||!!last?.id
    path=last?.path||''
    tag=last?.tag||''
    const changed=s.fixes.length>0
    const verify=changed&&!s.observed.client&&!s.done
    const status=s.done?'Решена':verify?'Проверка':n>=2?'Есть наблюдения':s.tests?'Диагностика':'Новая'
    const step=s.done?'Витрина восстановлена':verify?'Проверь сайт':n>=2?'Сверь наблюдения':'Найди причину'
    const expected=goals[tickets[index][3]]
    const goal=s.done?'Проверено с устройства посетителя. Сайт вернул HTTP 200 и осеннюю коллекцию v2.':
      verify?'Правка применена. Открой <b>daymayr.test</b>'+(linux?'':' по HTTPS')+' от лица посетителя. '+expected:
      expected+' '+(changed?'После правки нужны свежие проверки. ':'')+
      (n>=2?'Выбери причину и две проверки в её поддержку. Можешь продолжить поиск.':
       n?'Есть одно наблюдение. Для решения понадобится ещё одна проверка.':
       'Собери два наблюдения. После правки проверь сайт глазами посетителя.')
    $('#summary').innerHTML='<div class="row steps"><span>'+word.one+' № '+num(index)+'</span><small>'+status+'</small></div>'+
      '<h3>'+step+'</h3><p>'+goal+'</p>'
    $('#task').innerHTML='<div class="row tools"><button id="journal">Журнал <b>'+s.tests+'</b></button>'+
      (s.done?'<span>Правок · '+s.fixes.length+'</span>':linux?(last?.id?'<button id="interpret">Разобрать вывод</button>':''):'<button id="time" title="Перевести часы стенда">+60 с <span>↻</span></button>')+'</div>'+
      (s.done?'<button id="report" class="primary">Разбор решения</button><button id="next" class="tip">'+(medals.every(Boolean)?word.all:word.next)+'</button>':
      (verify?'<button class="primary" id="visit" data-test="client">Проверить у посетителя →</button>':'')+
      '<button class="'+(verify?'tip':'primary')+'" id="diagnose">Предложить решение</button>'+
      '<div class="note">'+(changed?'Правок · '+s.fixes.length+'　':'')+'Наблюдений · '+n+(n<2?' из 2':'')+'</div>')
    // A fault starts with one look through the visitor's eyes. The tools appear after it.
    const untouched=!linux&&!s.done&&!s.tests&&!changed
    $('main').toggleAttribute('data-untouched',untouched)
    for(const device of doc.querySelectorAll('.device'))device.disabled=untouched
    if(untouched){
      $('#summary').innerHTML='<div class="row steps"><span>'+word.one+' № '+num(index)+'</span><small>'+status+'</small></div>'+
        '<h3>Что видит посетитель?</h3><p>Тренажёр покажет проверки на схеме, терминал и журнал.</p>'
      $('#task').innerHTML='<button class="primary" id="visit" data-test="client">Открыть сайт</button>'
    }
    if(linux)$('#summary').insertAdjacentHTML('beforeend','<button id="concept" aria-haspopup="dialog">Пример по теме →</button>')
    if(storageWarning&&!firstCase())$('#task').insertAdjacentHTML('beforeend','<div class="note">Хранилище недоступно. Прогресс сохранится только до перезагрузки.</div>')
    preview()
    if(verify&&(!s.view||s.view.id==='client'||linux))$('#source').textContent='До исправления'
    inspect()
    showResult()
    showLog()
    if(linux)extra.firstCase(error)
    if(storageWarning&&firstCase())$('#task').insertAdjacentHTML('beforeend','<div class="note">Прогресс сохранится только до перезагрузки.</div>')
    const resume=$('#resume')
    resume.hidden=s.done||untouched||(firstCase()&&!s.started&&!s.history.length)
    if(!resume.hidden&&!resume.textContent&&host.isConnected&&document.readyState!=='complete'){
      // On a direct web reload the browser can restore its old scroll after
      // the route opens. Start at the task and its shortcut, like a file reload.
      window.addEventListener('pageshow',()=>requestAnimationFrame(()=>{
        if(!host.hidden&&!doc.activeElement)window.scrollTo({top:0,behavior:'instant'})
      }),{once:true})
    }
    const toShell=linux&&(firstCase()||!!last)
    resume.textContent=toShell?'К терминалу ↓':'К проверкам ↓'
    resume.onclick=()=>focusWork($(toShell?'#shell':'#inspect button'))
    if(starting)focusWork($('#shell'))
    // Both the first visit and subsequent observations replace the focused button.
    if(focusedTest&&!s.done&&!firstCase())focusWork($('#inspect [data-test="'+focusedTest+'"]'))
  }
  function open(title,html,mode){
    $('#dialogtitle').textContent=title
    $('#content').innerHTML=html
    const dialog=$('dialog')
    dialog.dataset.mode=mode
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=0
    $('#close').focus({preventScroll:true})
  }
  const action=(id,label)=>'<button class="primary" id="'+id+'">'+label+'</button>'
  function hint(){
    const [question,more]=hints(active())
    const detail=firstCase()?(active().fixes.length?'Нажми «Обновить сайт» и проверь версию обложки.':
      'В справочнике открой «Файлы». Сравни «Какой файл ищет сайт» и «Файлы в images». В Linux заглавные и строчные буквы в именах различаются.'):more
    open('Подсказка. '+word.one+' № '+num(index),
      '<p>'+esc(question)+'</p><details><summary>Показать ещё подсказку</summary><p>'+esc(detail)+'</p></details>'+
      action('back','Вернуться к проверкам'),'hint')
  }
  function list(){
    open(linux?'Заявки Амины':'Поломки сети',tickets.map(([title],i)=>
      '<button class="case" data-case="'+i+'" aria-current="'+(i===index)+'"><b>'+num(i)+'</b><span>'+title+'</span><small>'+
      (cases[i].done?'Решена':cases[i].tests?'В работе':medals[i]?'Повтор':'Открыть')+'</small></button>').join('')+
      '<p>'+word.many+' независимы. Можно переключаться в любой момент. В последней при повторе меняется сочетание сбоев.</p>','cases')
  }
  function switchTo(i){
    if(i!==index)merge(index)
    index=i
    selected='client';error='';draft={}
    $('#shell').value=''
    $('dialog').close()
    const dest=(linux?'#linux-lab/':'#networks/')+(index+1)
    if(location.hash!==dest)history.replaceState(history.state,'',dest)
    save();render()
    window.scrollTo(0,0)
  }
  function toolTitle(k){
    return linux&&k==='manifest'?'Какой файл ищет сайт':linux&&k==='images'?'Файлы в images':tools[k][0]
  }
  function evidence(e){
    const alias=!linux&&e.id&&e.cmd!==tools[e.id][1]
    return '<span class="fact"><strong>'+esc(e.id?names[devicesOf(e.id)]+' · '+toolTitle(e.id):e.cmd)+'</strong>'+
      (alias?'<code>'+esc(e.cmd)+'</code>':'')+'<code>'+esc(e.text)+'</code></span>'
  }
  function journal(){
    const s=active()
    open('Журнал проверок',s.history.length?
      '<p>Новые события сверху. После правки для следующего решения нужны свежие наблюдения.</p>'+
      s.history.slice().reverse().map(e=>'<div class="entry">'+evidence(e)+'</div>').join(''):
      '<p>Пока нет проверок. Используй схему или терминал. Результаты появятся здесь.</p>','history')
  }
  function manual(){
    open('Справочник стенда','<p>'+(linux?'Проверки имитируют работу на сервере daymayr. Команды cd images и cd .. переключают папки. Нажми на пример, чтобы вставить его в терминал.':'Проверки можно выполнять в любом порядке. Выбери устройство на схеме или используй команду. Все команды работают внутри симулятора.')+'</p>'+
      Object.entries(devices).map(([id,ids])=>'<h3>'+names[id]+'</h3>'+ids.map(k=>{
        const [,cmd,info]=tools[k],title=toolTitle(k)
        return '<button class="entry command" data-input="'+k+'"><span class="fact"><strong>'+title+'</strong>'+info+'<code>'+esc(linux?stand.command(active(),k):cmd)+'</code></span>↙</button>'
      }).join('')).join('')+(linux?'':'<p>Нажми на команду, чтобы вставить её в терминал. Кнопка «+60 с» переводит учебные часы на минуту.</p>'),'manual')
  }
  function report(){
    const s=active()
    open('Разбор '+word.of+' № '+num(index),'<p>Проверок · '+s.tests+'　 Предложений · '+s.attempts+'</p>'+
      s.fixes.map(f=>'<h3>'+faults[f.id].name+'</h3><p>'+faults[f.id].reason+'</p>'+f.proof.map(e=>'<div class="entry">'+evidence(e)+'</div>').join('')).join('')+
      '<p>Контрольная проверка · daymayr.test → HTTP 200 · версия 2.</p>'+(linux?'<a class="primary" href="#/courses/'+window.linuxPath.forTicket(index+1).id+'">К результатам главы →</a><a href="#/shop">Посмотреть магазин →</a>':'')+action('showlist',word.other),'report')
  }
  function changeOptions(){
    const item=faults[$('#reason').value]
    $('#change').innerHTML=item?'<label for="setting">'+item.field+'</label><select id="setting"><option value="">Выбери значение</option>'+item.values.map(value=>'<option>'+value+'</option>').join('')+'</select>':''
    if(item&&draft.reason===$('#reason').value)$('#setting').value=draft.setting||''
  }
  function diagnose(){
    const facts=Object.values(active().observed)
    if(facts.length<2){
      open('Предложить решение','<p>Собери два разных наблюдения для своей гипотезы. После изменения настроек прежние проверки остаются в журнале, но для нового решения нужны свежие данные.</p>'+action('back','К проверкам'),'short')
      return
    }
    if(firstCase())draft.picks=stand.coverPair(active())||[]
    open('Предложить решение','<label for="reason">Где причина сбоя?</label><select id="reason"><option value="">Выбери гипотезу</option>'+
      (linux?['access','root','service','name','space']:['proxy','hosts','cert','dns','port']).map(id=>'<option value="'+id+'">'+faults[id].name+'</option>').join('')+
      '</select><div id="change"></div><div class="row proof-title">Какие две проверки это подтверждают?<b id="counter"></b></div><div id="proof">'+
      facts.map(e=>'<label class="entry"><input type="checkbox" value="'+esc(e.id)+'" '+(draft.picks?.includes(e.id)?'checked':'')+'>'+evidence(e)+'</label>').join('')+
      '</div><div id="warning" role="alert"></div>'+action('apply','Проверить и применить')+'<button id="back" class="tip">Вернуться к проверкам</button>','decision')
    $('#reason').value=draft.reason||''
    changeOptions()
    updatePicks()
  }
  function updatePicks(){
    const boxes=[...doc.querySelectorAll('#proof input')]
    const picks=boxes.filter(b=>b.checked).map(b=>b.value)
    for(const box of boxes)box.disabled=picks.length>=2&&!box.checked
    $('#counter').textContent=picks.length+' / 2'
    draft={reason:$('#reason').value,setting:$('#setting')?.value,picks}
    $('#warning').textContent=''
  }
  function execute(id,typed){
    if(active().done)return report()
    error=''
    selected=devicesOf(id)
    check(active(),id,typed)
    const accepted=save()
    render()
    if(!accepted)return
    if(active().done&&!firstCase())report()
    if(firstCase()&&active().done)$('main').scrollIntoView({block:'start'})
  }
  function submit(){
    const warning=repair(active(),draft.reason,draft.setting,draft.picks)
    if(!save()){
      $('dialog').close()
      render()
      return
    }
    if(warning){
      $('#warning').textContent=warning
      $('#warning').scrollIntoView({block:'nearest'})
      return
    }
    draft={};error=''
    $('dialog').close()
    render()
    $(firstCase()?'#task':'#signal').scrollIntoView({block:'nearest'})
  }
  function terminal(e){
    e.preventDefault()
    const field=$('#shell')
    const typed=field.value
    const cmd=typed.trim().replace(/\s+/g,' ')
    if(!cmd)return
    field.value=''
    if(linux&&!['help','clear'].includes(cmd)){
      if(active().done)return report()
      if(firstCase()&&/^mv(?: |$)/.test(cmd)){
        error=stand.renameCover(active(),cmd)
        save();render()
        if(!error){field.blur();$('#task button')?.focus();$('#task').scrollIntoView({block:'nearest'})}
        else field.focus()
        return
      }
      const result=stand.resolve(active(),cmd)
      if(firstCase()&&result.error?.includes('Предложить решение'))result.error='Не узнал команду. Сверь её со справочником или открой форму исправления.'
      if(result.id)execute(result.id,cmd)
      else {error=result.error||'';save();render()}
    }
    else if(cmd==='help')manual()
    else if(cmd==='clear'){$('#output').replaceChildren();error=''}
    else{
      const id=Object.keys(tools).find(k=>tools[k][3].has(cmd))
      if(id)execute(id,typed)
      else{
        error='Команда «'+typed+'» недоступна на стенде. '+(cmd.endsWith('/')?'Проверь слеш в конце строки. ':'')+'Список команд — help.'
        render()
      }
    }
    if(!$('dialog').open)field.focus({preventScroll:true})
  }
  function init(){
    doc.append(host.querySelector('template').content)
    if(linux)extra=linuxExtras({$,open,active,action,esc,stand,currentIndex:()=>index})
    const close=()=>$('dialog').close()
    const handlers={
      begin:()=>{active().started=true;save();render();$('#shell').focus()},
      tickets:list,showlist:list,help:manual,hint,journal,diagnose,report,apply:submit,close,back:close,
      tour:()=>extra.tour(),intro:()=>extra.tour(),interpret:()=>extra.interpret(),concept:()=>extra.concept(),
      restart:()=>open('Начать расследование заново?','<p>Проверки и изменения этой '+word.of+' будут сброшены. Остальное и зачтённые результаты сохранятся.</p>'+action('confirm','Начать заново')+'<button id="back" class="tip">Отмена</button>','reset'),
      confirm:()=>{cases[index]=fresh(index,active());switchTo(index)},
      next:()=>{
        const next=tickets.map((_,i)=>(i+index+1)%tickets.length).find(i=>!medals[i])
        if(next===undefined)list()
        else switchTo(next)
      },
      time:()=>{
        tick(active())
        draft.picks=draft.picks?.filter(id=>id!=='cache')
        error=''
        save();render()
      }
    }
    doc.addEventListener('change',e=>{
      if(!e.target.closest('#content')||!$('#proof'))return
      if(e.target.id==='reason')changeOptions()
      updatePicks()
    })
    doc.addEventListener('click',e=>{
      const el=e.target.closest('button')
      if(!el)return
      const d=el.dataset
      if(d.quiz)extra.quiz(d.quiz)
      else if(d.host)selectHost(d.host)
      else if(d.case!=null)switchTo(Number(d.case))
      else if(d.test)execute(d.test)
      else if(d.input){
        selectHost(devicesOf(d.input))
        close()
        $('#shell').value=linux?stand.command(active(),d.input):tools[d.input][1]
        $('#shell').focus()
      }
      else if(Object.hasOwn(handlers,el.id))handlers[el.id]()
    })
    $('form').onsubmit=terminal
    ready=true
  }
  return {
    links:()=>tickets.map(([title],i)=>({title,done:medals[i],started:!!cases[i].tests})),
    label:()=>medals.every(Boolean)?word.look:cases.some(c=>c.tests)?'Продолжить расследование':'Открыть тренажёр',
    show(visible,ticket){
      host.hidden=!visible
      if(visible){
        if(!ready)init()
        if(tickets[ticket-1]&&index!==ticket-1)return switchTo(ticket-1)
        render()
      }else if(ready){
        $('dialog').close()
        if(!linux)$('#packets').replaceChildren()
      }
    }
  }
}
