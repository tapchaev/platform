// Same-origin pilot frame. The parent can open the selected work, never send an action.
function connectPracticePanel(){
  const $=selector=>document.querySelector(selector)
  const n=Number(location.pathname.split('/').pop())
  const host=document.body.dataset.parents
  const headers={'Content-Type':'application/json','X-Daymayr':$('meta[name=link]').content}
  const pendingKey='daymayr.practice.pending.v1.'+n
  const message=(event,fields={})=>parent.postMessage({type:'daymayr.lab.v1',event,n,...fields},host)
  let live=false,timer,reading=false,sending=false,data,task,pending,ready=false,notice='',online=false
  try{pending=JSON.parse(sessionStorage.getItem(pendingKey))}catch{}
  function remember(value){
    pending=value
    try{
      if(value)sessionStorage.setItem(pendingKey,JSON.stringify(value))
      else sessionStorage.removeItem(pendingKey)
    }catch{}
  }
  async function request(path,body){
    const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers,
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)})
    if(res.status===403)throw Error('Сеанс завершён. Открой практику заново.')
    if(!res.ok)throw Error(res.status===409?'Дождись завершения текущего действия.':'Не удалось обновить состояние стенда.')
    return res.json()
  }
  const action=name=>$('[data-action="'+name+'"]')
  function height(){
    if(live)message('height',{height:$('dialog').open?Math.max(350,$('main').offsetHeight):$('main').offsetHeight})
  }
  function draw(){
    const servers=task.ids.map(id=>data.vms.find(m=>m.id===id))
    ready=online&&servers.every(m=>m?.ready)
    const installing=servers.some(m=>m?.os==='install'&&m.state==='running'&&!m.ready)
    const switching=!ready&&!!data.project?.switchLessons.includes(n)
    const waiting=!!data.busy||sending
    const report=data.checks?.[n]
    const full=report&&!report.installing&&report.passed.length===task.keys.length
    const prompt=ready?'Серверы доступны. Открой терминал и выполни задание с сайта.':
      installing?'Заверши установку в окне VirtualBox по инструкции на сайте.':
      switching?'Для этой работы нужно освободить память. Сохрани изменения на других серверах.':
      'Используй только выделенный учебный стенд. При первом запуске может потребоваться загрузка диска.'
    $('#machines').textContent=task.ids.join(' · ')
    $('#status').textContent=online?data.busy?.message||notice||prompt:'Связь прервалась. Повторяю подключение…'
    $('#controls').hidden=false
    action('boot').hidden=ready||switching||installing
    action('boot').textContent=servers.every(m=>m?.state==='running')?'Дождаться загрузки':servers.length===1?'Включить сервер':'Включить серверы'
    action('switch').hidden=!switching
    action('key').hidden=!installing||n!==42
    action('manager').hidden=!installing
    action('prepare').hidden=!task.prepare||!ready
    action('phones').hidden=n!==44||!ready&&!data.phones
    action('phones').textContent=data.phones?'Отключить телефоны':'Подключить телефоны'
    $('#terminal').hidden=action('check').hidden=!ready
    const verify=n===49?'verify-shop':'verify-restart'
    const confirmed=report?.verified===true&&data.notice?.ok&&data.notice.n===n&&data.notice.action===verify
    $('#restart').hidden=!ready||!task.restartCheck||!full||confirmed
    $('#restart').dataset.action=verify
    $('#service').hidden=!ready||!task.url||!!report?.installing
    if(task.url)$('#service').href=task.url
    for(const button of document.querySelectorAll('#controls button'))button.disabled=waiting||!online||!data.version
    if(!data.version)$('#status').textContent='Для этой работы нужен подготовленный стенд с VirtualBox.'
    height()
  }
  async function poll(){
    if(reading||sending)return
    clearTimeout(timer)
    reading=true
    try{
      data=await request('state')
      const row=data.lessons.find(t=>t.n===n)
      if(!row)throw Error('Работа не найдена в установленной версии Lab.')
      task={...row,keys:Object.keys(row.checks)}
      online=true
      if(data.notice?.n===n)notice=data.notice.text
      draw()
      let result=null
      if(pending&&!data.busy&&data.notice?.serial>=pending.serial){
        result=receiptFor(task,{pending,notice:data.notice,result:data.checks?.[n],ready})
        remember(null)
      }
      message('state',{result,ready})
    }catch(error){
      online=false
      if(task)draw()
      $('#status').textContent=error.message||'Нет связи со стендом.'
    }finally{
      reading=false
      timer=setTimeout(poll,data?.busy||pending?1000:4500)
    }
  }
  const prompts={
    switch:'Сохрани работу. Lab выключит другие учебные серверы и запустит выбранные. Временные файлы могут исчезнуть.',
    prepare:'Подготовка изменит окружение учебной машины. Сохрани работу перед продолжением.',
    phones:'Подключение телефонов использует локальные порты. При отключении текущий разговор завершится.',
    key:'Подключить учебный диск с ключом к установочной машине?',
    restart:'Сохрани работу. Сеанс SSH закроется. После перезапуска Lab повторит проверку.'
  }
  function confirmChange(text,label){
    const modal=$('dialog')
    $('#question').textContent=text
    $('#accept').textContent=label
    modal.returnValue='cancel'
    modal.showModal()
    height()
    return new Promise(resolve=>{modal.onclose=()=>{height();resolve(modal.returnValue==='ok')}})
  }
  $('#controls').addEventListener('click',async e=>{
    const button=e.target.closest('button')
    if(!button||button.hidden||button.disabled||sending||!task||!online||data.busy)return
    if(button.id==='terminal'){
      if(ready)message('terminal',{id:task.ids[0]})
      return
    }
    const action=button.dataset.action
    const question=prompts[button.id==='restart'?'restart':action]
    if(question&&!await confirmChange(question,button.textContent))return
    if(!action||!online||data.busy||button.disabled||button.hidden)return
    sending=true
    draw()
    try{
      const at=Date.now()
      const {serial}=await request('action',{n,action})
      if(['check','verify-restart','verify-shop'].includes(action)&&Number.isSafeInteger(serial)&&serial>0){
        remember({serial,at,action})
      }
    }catch(error){notice=error.message}
    finally{sending=false;draw();poll()}
  })
  window.addEventListener('message',e=>{
    if(live||parent===window||e.source!==parent||e.origin!==host||
        e.data?.type!=='daymayr.lab.open'||e.data.n!==n)return
    live=true
    new ResizeObserver(height).observe($('main'))
    poll()
  })
}
connectPracticePanel()
