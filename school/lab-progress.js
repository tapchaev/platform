// The server owns the station, last submitted attempt and separate earned
// credit. Never use a local receipt or send the browser's progress here.
function LabProgress({React,account}){
  const h=React.createElement,profile=account.profile()
  const [expanded,expand]=React.useState(false),[view,set]=React.useState(null)
  const [busy,wait]=React.useState(''),[issue,warn]=React.useState(''),[note,say]=React.useState('')
  const panel=React.useRef(null),field=React.useRef(null),heading=React.useRef(null)
  const current=React.useRef(null),focus=React.useRef(null)
  const data=view?.owner===profile?view.data:null,station=data?.station
  const allowed=()=>profile&&account.profile()===profile&&account.trial?.()!=='shared'
  function stop(){
    current.current?.abort.abort()
    current.current=null
  }
  async function send(action='',body,quiet=false){
    if(!allowed()||!panel.current?.open||document.hidden)return
    if(current.current){
      if(!action||current.current.action)return
      stop()
    }
    const job={action,abort:new AbortController()}
    current.current=job
    const here=()=>current.current===job&&panel.current?.open&&allowed()
    if(!quiet){wait(action||'read');warn('');say('')}
    try{
      const response=await fetch('/api/lab'+(action?'/'+action:''),{
        method:action?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
        headers:{'X-Profile':profile,...(action?{'Content-Type':'application/json'}:{})},
        body:JSON.stringify(body),signal:AbortSignal.any([job.abort.signal,AbortSignal.timeout(10000)])})
      const result=await response.json().catch(()=>null)
      if(!here())return
      if(!response.ok){
        const code=response.status
        if(action==='pair'&&result?.error==='lab'&&(code===400||code===409)){
          warn('Проверь код и обнови статус. Если привязки нет, получи новый код в Lab.')
          focus.current=field
          return
        }
        set(null)
        if(code===401||code===403||code===409&&result?.error!=='lab')
          return warn('Профиль изменился или вход истёк. Войди в свой аккаунт снова.')
        if(code===429)return warn('Слишком много попыток. Подожди десять минут и обнови статус.')
        if(code===409)return warn('Привязка изменилась. Обнови статус перед следующим действием.')
        throw Error()
      }
      const s=result?.station
      if(!result?.outcome?.browser||!result.outcome.practice||!Array.isArray(result.works)||
         s===undefined||
         s&&(!['confirm','active'].includes(s.state)||!s.pair||s.profile!==profile.slice(0,5)))throw Error()
      if(action)focus.current=heading
      set({owner:profile,data:result})
      warn('')
      if(quiet)say('')
      else say(action==='unlink'?'Привязка удалена. Полученные зачёты сохранены.':
        action==='pair'?'Сверь метку профиля на компьютере.':'Статус обновлён.')
    }catch{
      if(here()){
        set(null)
        warn('Не удалось проверить привязку. Проверь соединение и обнови статус.')
      }
    }finally{
      if(current.current===job){current.current=null;wait('')}
    }
  }
  React.useEffect(()=>{
    if(!expanded||!allowed())return
    const refresh=()=>send('',undefined,true)
    send()
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      stop()
      window.removeEventListener('focus',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[expanded,profile])
  React.useEffect(()=>{
    if(!expanded||station?.state!=='confirm')return
    const timer=setTimeout(()=>send('',undefined,true),5000)
    return ()=>clearTimeout(timer)
  },[expanded,view])
  React.useLayoutEffect(()=>{
    const target=focus.current?.current
    focus.current=null
    if(target){
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'center',behavior:'instant'})
    }
  },[view,issue])
  if(!allowed())return null
  const p=text=>h('p',null,text)
  const button=(name,action,style='tr-quiet')=>h('button',{type:'button',className:style,onClick:e=>{if(!busy)action(e)},'aria-disabled':!!busy},name)
  function pair(e){
    e.preventDefault()
    if(busy)return
    const code=field.current.value.replace(/[\s-]/g,'')
    if(!/^[a-hj-np-z2-9]{8}$/i.test(code)){
      warn('Введи восемь символов из Lab. Подойдут латинские буквы, кроме I и O, и цифры от 2 до 9.')
      field.current.focus()
      return
    }
    send('pair',{code:code.toUpperCase()})
  }
  function link(){
    const pending=station?.state==='confirm'
    return h('div',{className:'cb-lab-link'},
      h('h3',{ref:heading,tabIndex:-1,'aria-live':'polite'},!station?'Связать Lab с аккаунтом':pending?'Подтверди в Lab':'Lab привязана к профилю'),
      !station?h(React.Fragment,null,
        p('В DAYMAYR Lab нажми «Аккаунт Lab», затем «Получить код». Введи сюда восемь символов. Мы увидим номер работы и выполненные пункты. Команды, пароли и файлы останутся на компьютере.'),
        h('form',{onSubmit:pair,noValidate:true},
          h('label',{htmlFor:'cb-lab-code'},'Код из Lab'),
          h('input',{id:'cb-lab-code',ref:field,autoComplete:'off',autoCapitalize:'characters',spellCheck:false,
            type:'text',required:true,readOnly:!!busy,maxLength:20,'aria-invalid':!!issue,
            'aria-describedby':issue?'cb-lab-help cb-lab-error':'cb-lab-help',onChange:()=>warn('')}),
          h('p',{id:'cb-lab-help'},'Код действует 10 минут. Никому его не отправляй.'),
          h('button',{type:'submit',className:'tr-go','aria-disabled':!!busy},busy==='pair'?'Связываю…':'Связать с моим профилем'))):
        h(React.Fragment,null,
          h('p',null,'Метка твоего профиля ',h('strong',{translate:'no',dir:'ltr'},station.profile)),
          pending?p('В Lab нажми «Проверить привязку». Сверь пять символов с меткой выше, включая заглавные и строчные буквы. Если они совпадают, нажми «Да, связать». Если отличаются, отмени привязку. Старые попытки не перенесутся.'):
            p('Если после перезапуска Lab просит новый код, отвяжи прежнюю Lab здесь и свяжи заново.'),
          h('details',{key:station.pair},
            h('summary',null,pending?'Отменить привязку':'Отвязать Lab'),
            p('Новые попытки с этого компьютера не поступят в профиль. Прежние зачёты сохранятся.'),
            h('div',{className:'cb-lab-actions'},
              button('Подтвердить отвязку',()=>send('unlink',{pair:station.pair}),'tr-calm tr-erase'),
              button('Отмена',e=>{
                const box=e.currentTarget.closest('details')
                box.open=false
                box.querySelector('summary').focus()
              })))))
  }
  function outcome(){
    const {browser,practice,complete}=data.outcome
    const row=(name,n)=>h('div',{className:'cb-lab-row'},h('b',null,name),h('strong',null,n.done+' из '+n.total))
    const last=browser.complete&&practice.total-practice.done===1&&schoolPath.order.indexOf(practice.next)+1
    const waiting=last&&data.works.some(work=>work.id===practice.next&&work.status==='review')
    return h(React.Fragment,null,h('h3',null,'Итог курса'),
      row('Уроки в браузере',browser),row('Зачтено на ВМ',practice),
      p(complete?'Курс завершён. Все занятия пройдены, работы на виртуальных машинах подтверждены.':
        waiting?'Работа № '+last+' ждёт проверки. Повторять её не нужно. После подтверждения курс будет завершён.':
        last?'Осталась работа № '+last+'. Выполни её на виртуальной машине и дождись подтверждения.':
        'Пройди все уроки в браузере и выполни работы на настоящей виртуальной машине. Каждую работу засчитает проверяющий.'))
  }
  function works(){
    const byId=new Map(data.works.map(work=>[work.id,work]))
    const labels={review:'Ждёт подтверждения',partial:'Нужно исправить',confirmed:'Зачтено',outdated:'Проверку обновили. Пройди её ещё раз'}
    return h('details',{className:'cb-lab-works'},
      h('summary',null,'Все работы на ВМ · '+data.outcome.practice.total),
      p('Если работа ждёт подтверждения, повторять её не нужно. Новая попытка не отменяет прежний зачёт.'),
      h('ol',{role:'list'},...schoolPath.order.slice(2).map((id,i)=>{
        const work=byId.get(id)
        return h('li',{key:id},
          h('b',null,'№ '+(i+3)+' · '+courseTitles[id]),
          h('span',{'data-credit':!!work?.credited},
            !work?'Нет попыток':(work.credited&&work.status!=='confirmed'?'Зачтено ранее. Новая попытка. ':'')+
              (labels[work.status]||'Проверь статус')+' · '+work.passed+' из '+work.total))
      })))
  }
  return h('details',{ref:panel,className:'cb-line cb-lab',onToggle:e=>{
    if(e.currentTarget!==e.target)return
    if(!e.currentTarget.open){stop();set(null);wait('');warn('');say('')}
    expand(e.currentTarget.open)
  }},
    h('summary',null,h('p',null,h('b',null,'Практика на сервере')),h('span',{className:'cb-act'},'Открыть')),
    expanded&&h('div',{className:'cb-in'},
      data&&outcome(),data&&link(),
      issue&&h('p',{id:'cb-lab-error',role:'alert'},issue),
      h('p',{role:'status'},busy==='read'?'Проверяю статус…':note),
      button('Обновить статус',()=>send()),
      data&&works()))
}
