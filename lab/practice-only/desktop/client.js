// One local selector and a strictly bounded host for the pilot's existing frames.
function openPractice({site,agent,web,protocol,tasks,version,build}){
  const $=id=>document.getElementById(id)
  const origin='http://127.0.0.1:'+agent
  const local=location.origin==='http://127.0.0.1:'+web
  const rows=[...document.querySelectorAll('li[data-work]')]
  const chapters=[...document.querySelectorAll('.chapter')]
  const byWork=n=>tasks.find(t=>t.n===n)
  const letters=value=>value.trim().toLowerCase().replaceAll('ё','е')
  let selected,source,attempt=0,timer,panel,cabinet,terminal,activeResult
  const account=practiceAccount($,site,local,byWork)
  function report(message){$('message').textContent=message}
  const issues={
    'LAB-SERVICE':'Совместимая служба Lab не запущена. Открой эту версию приложения.',
    'LAB-VBOX':'Нужен подготовленный стенд с VirtualBox. Задание доступно по ссылке на сайт.',
    'LAB-ARCH':'Проверь компьютер. Для этой проверки нужны Windows x64 или Linux x64 на Intel или AMD либо Mac с чипом Apple. Задание можно прочитать на сайте.',
    'LAB-FILES':'Не удалось проверить комплект Lab. Распакуй его полностью в локальную папку и запусти снова.',
    'LAB-INSTALL':'Открой VirtualBox. Если программа не установлена, обратись к ведущему за помощью с установкой.',
    'LAB-RELEASE':'Проверь номер версии VirtualBox в окне «О программе». Для проверки нужна программа версии 7.2.x.',
    'LAB-DAEMON':'Служба VirtualBox не отвечает. Открой программу под своим обычным пользователем и повтори подключение.',
    'LAB-DRIVER':'В Linux недоступен драйвер VirtualBox. Попроси ведущего проверить установку.',
    'LAB-APP':'Не удалось связаться с приложением. Открой DAYMAYR Lab и повтори попытку.',
    'LAB-TIMEOUT':'Стенд не отвечает. Проверь, что приложение открыто.'
  }
  const diagnosis=new Map([
    ['unsupported','LAB-ARCH'],['package','LAB-FILES'],['virtualbox','LAB-INSTALL'],
    ['version','LAB-RELEASE'],['service','LAB-DAEMON'],['driver','LAB-DRIVER']
  ])
  let issue
  function clearSupport(){
    issue=null
    $('support').hidden=true
    $('support').open=false
    $('summary').textContent=$('copy-state').textContent=''
  }
  // Compose from a closed list and the bundled labels, never from a service
  // response, browser diagnostics, the terminal, saved results or the DOM.
  function summaryText(){
    if(!selected||!Object.hasOwn(issues,issue)||!$('support').open)return ''
    return 'Код · '+issue+'\nDAYMAYR Lab · '+version+'\nСборка · '+build+'\nУрок · №'+selected.no
  }
  $('support').ontoggle=()=>{
    $('summary').textContent=summaryText()
    $('copy-state').textContent=''
  }
  $('copy').onclick=async()=>{
    const text=summaryText(),id=attempt
    if(!text)return
    $('summary').textContent=text
    const current=()=>id===attempt&&text===summaryText()
    try{
      await navigator.clipboard.writeText(text)
      if(current())$('copy-state').textContent='Сводка скопирована.'
    }catch{
      if(!current())return
      const selection=window.getSelection(),range=document.createRange()
      range.selectNodeContents($('summary'))
      selection.removeAllRanges()
      selection.addRange(range)
      $('copy-state').textContent='Браузер заблокировал копирование. Скопируй выделенный текст через меню браузера.'
    }
  }
  function showResult(){
    const r=activeResult,link=$('criteria')
    link.hidden=!r?.failed.length
    if(link.hidden)link.removeAttribute('href')
    else link.href=$('lesson').href
    if(!r){$('result').textContent='';return}
    const lines=['Последняя проверка в Lab · '+r.passed+' из '+r.total+' · '+
      new Date(r.time).toLocaleString('ru-RU')+(r.verified?' · подтверждено после перезапуска':r.afterRestart?' · после перезапуска':'')]
    if(selected.restartCheck&&r.passed===r.total&&!r.verified){
      lines.push('Эта попытка без подтверждения после перезапуска.')
    }
    if(r.previous){
      const p=r.previous
      const label=p.verified?'Ранее подтверждено после перезапуска':
        selected.restartCheck?'Ранее выполнено без перезапуска':'Ранее выполнено'
      lines.push(label+' · '+p.passed+' из '+p.total+' · '+new Date(p.time).toLocaleString('ru-RU'))
    }
    if(r.failed.length){
      const points=r.failed.map(k=>String(selected.keys.indexOf(k)+1))
      const list=new Intl.ListFormat('ru-RU').format(points)
      lines.push('В разделе «Критерии проверки» '+(points.length===1?'остался пункт ':'остались пункты ')+list+'.')
    }
    if(r.temporary)lines.push('Браузер не сохранил результат. Он виден до закрытия работы.')
    else source.querySelector('.score').textContent=r.passed+' / '+r.total
    $('result').textContent=lines.join('\n')
  }
  function filter(){
    const search=letters($('query').value)
    const num=search.match(/^(?:урок\s*)?(?:№\s*)?0*(\d{1,2})$/)
    let count=0
    for(const row of rows){
      const t=byWork(Number(row.dataset.work))
      const terms=letters([row.querySelector('.title').textContent,row.closest('.chapter').querySelector('h2').textContent,...t.ids].join(' '))
      row.hidden=num?t.no!==Number(num[1]):!search.split(/\s+/).every(word=>terms.includes(word))
      if(!row.hidden)count++
    }
    for(const c of chapters)c.hidden=!c.querySelector('li:not([hidden])')
    $('none').hidden=!!count
    $('matches').textContent=search?'Найдено '+count+' из 47':'47 работ'
  }
  function closeTerminal(){
    terminal?.remove()
    terminal=null
    $('disconnect').hidden=true
  }
  function closeCabinet(){
    cabinet?.remove()
    cabinet=null
    $('servers').setAttribute('aria-expanded','false')
  }
  function reset(){
    account.leave()
    attempt++
    clearSupport()
    activeResult=null
    showResult()
    $('lesson').removeAttribute('href')
    clearTimeout(timer)
    panel?.remove()
    panel=null
    closeCabinet()
    closeTerminal()
    $('local').hidden=$('connect').disabled=$('targets').hidden=false
    $('servers').hidden=true
    $('connect').textContent='Подключить стенд'
    report('')
  }
  function choose(row){
    reset()
    selected=byWork(Number(row.dataset.work))
    source=row
    $('lesson').href=row.querySelector('a').href+(site==='tester'?'':'?lab=1')
    $('work-title').textContent=row.querySelector('.title').textContent
    $('targets').textContent=(selected.ids.length===1?'Сервер':'Серверы')+' · '+selected.ids.join(' · ')+'   /   Проверок · '+selected.keys.length
    $('number').textContent='Урок №'+selected.no
    $('catalog').hidden=true
    $('workspace').hidden=false
    $('work-title').focus()
    activeResult=readResult(selected)
    showResult()
    if(!local){
      $('connect').disabled=true
      report('Чтобы подключить стенд, открой страницу из локального приложения DAYMAYR Lab.')
    }
  }
  for(const row of rows){
    const t=byWork(Number(row.dataset.work)),saved=readResult(t)
    if(saved)row.querySelector('.score').textContent=saved.passed+' / '+saved.total
    row.querySelector('button').onclick=()=>choose(row)
  }
  $('query').oninput=filter
  $('clear').onclick=()=>{$('query').value='';filter();$('query').focus()}
  $('back').onclick=()=>{
    if(terminal&&!confirm('Закрыть терминал и вернуться к списку? Сервер продолжит работать.'))return
    reset()
    selected=null
    $('workspace').hidden=true
    $('catalog').hidden=false
    source.querySelector('button').focus()
  }
  function frame(mode,title,hash=''){
    const element=document.createElement('iframe'),n=selected.n
    const embed=mode==='embed'
    element.title=title+' · Урок №'+selected.no
    element.referrerPolicy='no-referrer'
    element.height=embed?'230':'590'
    element.src=origin+'/'+mode+'/'+n+hash
    element.onload=()=>element.contentWindow?.postMessage({type:embed?'daymayr.lab.open':'daymayr.desk.open',n},origin)
    $(embed?'panel':mode).replaceChildren(element)
    return element
  }
  function unavailable(code){
    clearTimeout(timer)
    clearSupport()
    issue=code
    if(panel)panel.hidden=true
    report(issues[code])
    $('support').hidden=false
    $('connect').disabled=false
    $('local').hidden=false
    $('connect').textContent='Подключиться снова'
  }
  function watchdog(id,ms){
    clearTimeout(timer)
    timer=setTimeout(()=>{if(id===attempt)unavailable('LAB-TIMEOUT')},ms)
  }
  $('connect').onclick=async()=>{
    if(!selected||!local||$('connect').disabled)return
    const id=++attempt
    // Drop a timed-out frame before retry so late messages cannot reopen it.
    panel?.remove()
    panel=null
    clearSupport()
    $('connect').disabled=true
    clearTimeout(timer)
    report('Проверяю подключение к Lab…')
    // The host check and two VirtualBox queries can take 5 + 10 + 10 seconds.
    const slow=setTimeout(()=>{
      if(id===attempt)report('Проверяю подключение к Lab. Это может занять до 30 секунд.')
    },3000)
    try{
      const response=await fetch('/lab-status',{signal:AbortSignal.timeout(30000),redirect:'error',cache:'no-store'})
      if(!response.ok)throw Error()
      const state=await response.json()
      if(id!==attempt)return
      if(state.agent!==true||state.protocol!==protocol)return unavailable('LAB-SERVICE')
      if(state.virtualbox!==true)return unavailable(diagnosis.get(state.diagnosis)||'LAB-VBOX')
      panel=frame('embed','Управление практикой','#lesson')
      watchdog(id,9000)
    }catch(error){
      if(id===attempt)unavailable(error.name==='TimeoutError'?'LAB-TIMEOUT':'LAB-APP')
    }finally{clearTimeout(slow)}
  }
  function openConsole(id){
    if(!(selected.projectIds||selected.ids).includes(id))return
    if(!terminal)terminal=frame('console','Терминал SSH','#'+id)
    else if(terminal.src.split('#')[1]!==id)terminal.src=origin+'/console/'+selected.n+'#'+id
    $('disconnect').hidden=false
    terminal.focus()
  }
  $('disconnect').onclick=()=>{
    if(!confirm('Сеанс SSH закроется. Сервер продолжит работать. Закрыть терминал?'))return
    closeTerminal()
    panel?.focus()
  }
  $('servers').onclick=()=>{
    if(cabinet)return closeCabinet()
    cabinet=frame('cabinet','Управление серверами',selected.n===49?'#daymayr':'')
    $('servers').setAttribute('aria-expanded','true')
    cabinet.focus()
  }
  function fit(frame,h){
    if(Number.isFinite(h))frame.height=String(Math.min(2400,Math.max(150,Math.ceil(h)+2)))
  }
  window.addEventListener('message',e=>{
    if(!selected)return
    const msg=frameMessage(e,panel,origin,'daymayr.lab.v1',selected.n)
    if(msg){
      if(msg.event==='height')fit(panel,msg.height)
      if(msg.event==='terminal')openConsole(msg.id)
      if(msg.event==='state'){
        panel.hidden=false
        if(issue)clearSupport()
        watchdog(attempt,16000)
        $('local').hidden=$('targets').hidden=true
        $('servers').hidden=false
        report('')
        if(msg.result){
          const saved=storeResult(selected,msg.result,undefined,activeResult)
          if(saved&&(!activeResult||saved.time>activeResult.time)){
            activeResult=saved
            showResult()
            account.result(selected,saved)
          }
        }
      }
      return
    }
    const desk=frameMessage(e,cabinet,origin,'daymayr.desk.v1')
    if(desk){
      if(desk.action==='height')fit(cabinet,desk.height)
      if(desk.action==='close'){closeCabinet();$('servers').focus()}
      if(desk.action==='terminal'){
        if((selected.projectIds||selected.ids).includes(desk.id))openConsole(desk.id)
        else report('Выбери работу с этим сервером в списке практики.')
      }
      return
    }
    const ssh=frameMessage(e,terminal,origin,'daymayr.desk.v1')
    if(ssh?.action==='link')terminal.contentWindow.postMessage({type:'daymayr.desk.focus',n:selected.n},origin)
    if(ssh?.action==='left'){closeTerminal();panel?.focus()}
  })
}

// The local account view is separate from scores in this browser. The service
// reports the status of a submission. Saved receipts cannot establish it.
function practiceAccount($,site,local,byWork){
  if(!local)return {leave(){},result(){}}
  const toggle=$('link-toggle'),box=$('link-box'),main=$('link-main'),cancel=$('link-unlink')
  const delivery=$('delivery'),open=$('delivery-open'),title=$('link-title')
  toggle.hidden=$('link-tip').hidden=false
  let view=null,opener=toggle,working=false,asked=false,remove=false,timer,latest,readAgain=false
  const states={
    unknown:['Привязка Lab','Проверь, открыто ли приложение на этом компьютере.','Проверить снова'],
    off:['Связать Lab с аккаунтом','Для зачёта свяжи Lab до проверки работы. Сайт получит номер работы и выполненные пункты. Команды, пароли и файлы останутся на компьютере.','Получить код','start'],
    waiting:['Код для сайта','Введи код в разделе «Мой прогресс» на сайте. Вернись сюда и проверь привязку. Никому не отправляй код.','Проверить привязку','refresh'],
    confirm:['Это твой профиль?','Сверь пять символов с меткой на сайте. Если они отличаются, отмени привязку. Старые попытки с этого компьютера не перенесутся.','Да, связать','confirm'],
    active:['Lab связана с аккаунтом','Проверь работу на виртуальной машине. Сайт покажет попытку в «Моём прогрессе». При выходе отвяжи Lab. При следующем запуске понадобится новый код.','Обновить статус','refresh'],
    remove:['Отвязать Lab?','Новые результаты останутся на компьютере. Зачёты в этом профиле сохранятся.','Да, отвязать','unlink']
  }
  const outcomes={
    review:['Ждёт подтверждения','Сайт получил результат. Работа будет зачтена после проверки на настоящей виртуальной машине.'],
    partial:['Выполнена часть работы','Сайт получил неполную попытку. Доделай оставшиеся пункты и проверь работу ещё раз.'],
    confirmed:['Зачтено на сайте','Повторная попытка сохранит уже полученный зачёт.'],
    offline:['Отправка не подтверждена','Проверь «Мой прогресс» на сайте. Если попытки нет, восстанови связь и проверь работу заново.'],
    closed:['Результат в Lab','Проверь привязку и доступ к уроку на сайте. Для отправки понадобится новая проверка.'],
    restart:['Нужен перезапуск','После выполнения всех пунктов нажми «Перезапустить и проверить». Для зачёта нужна повторная проверка в привязанной Lab.'],
    local:['Проверка на компьютере','Статус отправки можно узнать в Lab. Подтверждённые работы и итог курса видны в «Моём прогрессе».']
  }
  function showDelivery(){
    delivery.hidden=!latest
    if(!latest)return
    const last=view?.last
    const status=latest.restart?'restart':last?.n===latest.n?last.status:'local'
    const [label,text]=outcomes[status]
    delivery.dataset.status=status
    $('delivery-title').textContent=label
    $('delivery-text').textContent=text
    open.textContent=status==='local'?'Проверить отправку':'Аккаунт Lab'
  }
  function draw(){
    const state=view?.state||'unknown'
    const [heading,description,label]=states[remove?'remove':state]
    const code=box.hidden?'':(view?.code||view?.profile||'')
    title.textContent=heading
    $('link-symbol').hidden=!code
    $('link-first').textContent=code.length===8?code.slice(0,4):code
    $('link-rest').textContent=code.length===8?code.slice(4):''
    $('link-instruction').textContent=description
    const until=$('link-expires')
    until.hidden=remove||state==='unknown'
    until.textContent=''
    if(!until.hidden){
      if(state==='off')until.textContent='При повторном подключении сначала отвяжи прежнюю Lab в «Моём прогрессе».'
      if(view?.expires){
        const date=new Date(view.expires).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',second:'2-digit'})
        until.textContent=(state==='active'?'Привязка действует до ':state==='waiting'?'Код действует 10 минут, до ':'Подтверди до ')+date+' по времени компьютера.'
      }
      until.hidden=!until.textContent
    }
    const recent=$('link-latest'),work=view?.last&&byWork(view.last.n)
    recent.hidden=remove||!work
    recent.textContent=recent.hidden?'':'Работа № '+work.no+' · '+outcomes[view.last.status][0]
    main.textContent=label
    cancel.hidden=!['waiting','confirm','active'].includes(state)
    cancel.textContent=remove?'Оставить привязку':state==='active'?'Отвязать Lab':'Отменить'
    toggle.dataset.linked=String(state==='active')
    $('link-tip').textContent=state==='active'?' Lab связана с аккаунтом. Итог смотри в «Моём прогрессе».':' Для зачёта открой «Аккаунт Lab» до проверки работы.'
    showDelivery()
  }
  function remember(next){
    clearTimeout(timer)
    view=next
    remove=false
    if(!view?.expires)return
    function expire(){
      const remaining=view.expires-Date.now()
      if(remaining>0){
        timer=setTimeout(expire,Math.min(remaining,2147483647))
        return
      }
      const expired=view.state==='active'?'Срок привязки истёк. Свяжи Lab заново.':'Срок кода истёк. Получи новый код.'
      remember({state:'off'})
      draw()
      $('link-alert').textContent=expired
    }
    expire()
  }
  // Accept display fields only. No raw error messages, profile records or
  // credentials from the server are rendered, copied or written to storage.
  async function request(action){
    // A relative URL and connect-src 'self' keep the request local. Use the
    // default fetch mode so POST carries Origin with a no-referrer document.
    const init={cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)}
    if(action)Object.assign(init,{method:'POST',headers:{'Content-Type':'application/json','X-Lab-Version':'1'},body:JSON.stringify({action})})
    // An old tab on the same local port must not control another edition.
    if(site==='tester')init.headers={...init.headers,'X-Lab-Edition':'tester'}
    const response=await fetch('/lab-account',init)
    const raw=await response.json()
    if(!raw||!['off','waiting','confirm','active'].includes(raw.state))throw Error()
    const next={state:raw.state}
    if(raw.expires!==undefined){
      if(!Number.isSafeInteger(raw.expires)||raw.expires<=0||raw.expires>=8640000000000000)throw Error()
      next.expires=raw.expires
    }
    if(raw.state==='waiting'){
      if(!next.expires||typeof raw.code!=='string'||!/^[A-Z2-9]{8}$/.test(raw.code))throw Error()
      next.code=raw.code
    }
    if(raw.state==='active'||raw.state==='confirm'){
      if(typeof raw.profile!=='string'||!/^[A-Za-z0-9_-]{5}$/.test(raw.profile))throw Error()
      next.profile=raw.profile
    }
    const last=raw.last
    if(Number.isSafeInteger(last?.n)&&['review','partial','confirmed','offline','closed'].includes(last.status)&&
       (raw.state==='active'||last.status==='closed'))next.last={n:last.n,status:last.status}
    return {next,status:response.status}
  }
  function message(status,action){
    if(status===401)return 'Срок привязки истёк. Получи новый код.'
    if(status===409)return 'Состояние изменилось. Проверь привязку ещё раз.'
    if(status===403)return 'Проверь доступ к курсу в «Моём прогрессе».'
    if(status!==200)return action==='unlink'&&view?.state==='off'?'Lab отключена на компьютере. Проверь привязку на сайте.':'Сайт недоступен. Проверь подключение и повтори попытку.'
    if(action==='unlink')return 'Lab отключена. Ранее полученные зачёты сохранятся.'
    if(action==='refresh'&&view?.state==='waiting')return 'Сайт ждёт код. Введи его в «Моём прогрессе».'
    if(action==='refresh'&&view?.state==='active')return 'Привязка действует.'
    return ''
  }
  async function update(action,silent=false){
    if(working){if(silent)readAgain=true;return}
    working=true
    const alert=$('link-alert')
    if(!silent)alert.textContent=action?'Обновляю привязку…':'Проверяю состояние Lab…'
    for(const button of [main,cancel])button.setAttribute('aria-disabled','true')
    try{
      // A second tab may have replaced the displayed code or profile. Confirm
      // or detach only the state the student had a chance to compare.
      let reply
      if(action==='confirm'||action==='unlink'){
        const current=await request()
        if(current.status!==200||['state','code','profile','expires'].some(k=>current.next[k]!==view?.[k]))
          reply={next:current.next,status:409}
      }
      reply||=await request(action)
      remember(reply.next)
      if(!silent&&view===reply.next)alert.textContent=message(reply.status,action)
    }catch{
      remember(null)
      alert.textContent='Служба Lab недоступна. Открой приложение и повтори попытку.'
    }finally{
      working=false
      for(const button of [main,cancel])button.removeAttribute('aria-disabled')
      const focus=!silent&&!box.hidden&&(box.contains(document.activeElement)||document.activeElement===opener)
      draw()
      if(focus)title.focus()
      if(readAgain){readAgain=false;update(undefined,true)}
    }
  }
  function reveal(from){
    asked=true
    opener=from
    box.hidden=false
    toggle.setAttribute('aria-expanded','true')
    draw()
    title.focus()
    return update()
  }
  function close(focus=true){
    box.hidden=true
    toggle.setAttribute('aria-expanded','false')
    remove=false
    $('link-first').textContent=$('link-rest').textContent=''
    if(focus)opener.focus()
  }
  toggle.onclick=()=>box.hidden?reveal(toggle):close()
  open.onclick=()=>reveal(open)
  $('link-close').onclick=()=>close()
  box.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close()}}
  main.onclick=()=>{if(!working)return update(states[remove?'remove':view?.state||'unknown'][3])}
  cancel.onclick=()=>{
    if(working)return
    if(view?.state!=='active')return update('unlink')
    remove=!remove
    $('link-alert').textContent=''
    draw()
    title.focus()
  }
  return {
    leave(){latest=null;showDelivery();close(false)},
    result(task,r){
      latest={n:task.n,restart:task.restartCheck&&!r.verified&&!r.afterRestart}
      if(view)delete view.last
      showDelivery()
      if(asked&&!latest.restart)return update(undefined,true)
    }
  }
}
