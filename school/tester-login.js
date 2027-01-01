// The shared invitation only issues a pending key. No account or session exists
// until its owner confirms they saved it. The key stays in this screen only.
function TesterLogin({React,policy,doc,guest,done,student,signIn=false}){
  const h=React.createElement
  const [step,go]=React.useState(signIn?'login':'prepare'),[draft,issue]=React.useState(null)
  const [consent,agree]=React.useState(''),[remember,keep]=React.useState(false),[saved,save]=React.useState(false)
  const [error,warn]=React.useState(null),[busy,wait]=React.useState(false),[left,count]=React.useState(0)
  const [copyNote,notify]=React.useState(''),[known,found]=React.useState(false)
  const head=React.useRef(null),field=React.useRef(null),box=React.useRef(null),alert=React.useRef(null)
  const focus=React.useRef(null),current=React.useRef(null)
  const creating=step==='create',login=step==='login'
  const ready=!!(policy?.version&&policy.digest&&policy.text)
  const agreed=ready&&consent===policy.digest
  const format=/^CO-(?:[A-F0-9]{5}-){7}[A-F0-9]{5}$/
  const remaining=until=>Math.max(0,Math.ceil((until-Date.now())/1000))
  function problem(message,target=alert,reload=false){
    focus.current=target
    warn({message,target,reload})
  }
  function change(next,message){
    issue(null);save(false);agree('');notify('');go(next)
    if(message)problem(message)
    else{warn(null);focus.current=head}
  }
  function expired(){
    change('prepare','Десять минут истекли. Получи новый ключ. Если уже отправлял подтверждение, сначала попробуй войти по сохранённому ключу.')
  }
  React.useEffect(()=>()=>{current.current?.abort();current.current=null},[])
  React.useEffect(()=>{
    if(!draft||busy||error?.reload)return
    function tick(){
      const seconds=remaining(draft.until)
      if(!seconds&&!current.current)return expired()
      count(seconds)
    }
    tick()
    const timer=setInterval(tick,1000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[draft,busy,error?.reload])
  React.useLayoutEffect(()=>{
    const el=focus.current?.current
    focus.current=null
    if(!el)return
    el.focus({preventScroll:true})
    if(creating&&el===head.current)el.closest('.tester-panel').scrollIntoView({block:'start',behavior:'instant'})
    else el.scrollIntoView({block:'center',behavior:'instant'})
  },[step,error,busy])
  React.useEffect(()=>{
    const viewport=window.visualViewport
    const reveal=()=>{
      if(document.activeElement===field.current&&viewport.height<480)
        field.current?.scrollIntoView({block:'center',behavior:'instant'})
    }
    viewport?.addEventListener('resize',reveal)
    return ()=>viewport?.removeEventListener('resize',reveal)
  },[])

  async function copyKey(){
    const el=field.current
    try{
      await navigator.clipboard.writeText(el.value)
      if(el===field.current)notify('Ключ скопирован. Сохрани его в менеджере паролей.')
    }catch{
      if(el!==field.current)return
      el.focus()
      el.select()
      notify('Не получилось скопировать. Скопируй ключ вручную из поля выше.')
    }
  }
  async function submit(e){
    e.preventDefault()
    if(current.current||busy||!ready||error?.reload)return
    if(creating&&!remaining(draft.until))return expired()
    if(creating&&!agreed)return change('prepare','Условия изменились. Прочитай их ещё раз перед регистрацией.')
    const raw=field.current.value.trim()
    const value=creating?draft.key:login?raw.replace(/\s+/g,'').toUpperCase():raw
    if(login&&!format.test(value))return problem('Вставь личный ключ целиком, включая CO- и все дефисы.',field)
    if(!value)return problem('Введи промокод от команды курса.',field)
    if(!agreed)return problem('Подтверди согласие на обработку данных.',box)
    if(creating&&!saved)return problem('Сначала сохрани личный ключ и поставь галочку.',box)

    const job=new AbortController(),started=Date.now()
    current.current=job
    wait(true);warn(null)
    const active=()=>current.current===job
    const options={credentials:'same-origin',cache:'no-store',redirect:'error'}
    const signal=ms=>AbortSignal.any([job.signal,AbortSignal.timeout(ms)])
    async function session(){
      try{
        const res=await fetch('/api/me',{...options,signal:signal(5000)})
        if(res.ok)return await res.json()
      }catch{}
    }
    try{
      const response=await fetch('/api/tester/'+step,{...options,method:'POST',
        headers:{'Content-Type':'application/json'},signal:signal(12000),
        body:JSON.stringify({[step==='prepare'?'promo':'key']:value,consent:policy.version,digest:policy.digest,remember})})
      const result=await response.json().catch(()=>null)
      if(!active())return
      if(!response.ok){
        const code=response.status
        if(code===403&&result?.error==='consent'){
          agree('')
          return problem('Условия входа изменились. Обнови страницу и прочитай их ещё раз.',alert,true)
        }
        if(code===409&&result?.error==='profile')
          return problem('В этом браузере уже открыт профиль. Обнови страницу и проверь, что он твой.',alert,true)
        if(code===429)return problem('Слишком много попыток. Подожди десять минут.')
        if(code===409&&!login){
          found(true)
          return change('login','Новых мест нет. Если профиль уже создан, войди по личному ключу.')
        }
        if(code===403&&result?.error==='tester'){
          if(creating)return change('login','Этот ключ уже использован или срок регистрации истёк. Попробуй войти по сохранённому ключу.')
          return problem(login?'Проверь личный ключ. Если он верный, уточни у команды, открыт ли доступ.':
            'Промокод не подошёл. Сверь его с приглашением.',field)
        }
        throw Error()
      }
      if(step==='prepare'){
        if(typeof result?.key!=='string'||!format.test(result.key))throw Error()
        // The server starts its ten-minute window during the request.
        const until=started+600000
        if(!remaining(until))return expired()
        issue({key:result.key,until});count(remaining(until));go('create')
        focus.current=head
        return
      }
      if(result?.ok!==true)throw Error()
      // A committed profile uses a seat even if the browser refused the cookie.
      const me=await session()
      if(!active())return
      if(me?.in===true&&me.profile){
        if(me.tester===true||!student&&!me.registration&&me.tester===undefined)return done()
        return problem('В браузере открыт другой профиль. Обнови страницу и проверь его перед продолжением.',alert,true)
      }
      found(true)
      change('login',me?.in===false?
        'Профиль уже создан, но вход не сохранился. Разреши этому сайту сохранять файлы cookie и войди по личному ключу.':
        'Профиль уже создан. Проверь соединение и обнови страницу. Если вход не сохранился, войди по личному ключу.')
    }catch{
      if(!active())return
      if(step==='prepare')return problem('Не удалось получить ключ. Проверь соединение и введи промокод ещё раз.')
      // A lost response can follow a committed registration. Never replay a
      // write or ask for a second invitation before checking the session.
      const me=await session()
      if(!active())return
      if(me?.in===true)
        return problem('В этом браузере открыт профиль. Обнови страницу и проверь его перед переносом прогресса.',alert,true)
      if(creating)return problem('Ответ не пришёл. Проверь соединение и подтверди этот же ключ ещё раз. Если профиль уже создан, войди по сохранённому ключу.')
      problem('Не удалось проверить вход. Проверь соединение и попробуй войти ещё раз.')
    }finally{
      if(active()){current.current=null;wait(false)}
    }
  }
  const invalid=target=>error?.target===target?{'aria-invalid':true,'aria-describedby':'tester-error'}:{}
  const submitLabel=creating?'Создать профиль и открыть курс':login?'Войти':'Получить личный ключ'
  const prompt=creating?'Сохрани ключ для входа':login?'Вернуться к занятиям':'Создай свой профиль'
  const keyId=login?'tester-login-key':'tester-promo'
  const quiet=(label,action)=>h('button',{type:'button',className:'tr-quiet',disabled:busy,onClick:action},label)
  const reload=()=>quiet('Обновить страницу',()=>location.reload())
  const message=target=>error?.target===target&&h('p',{id:'tester-error',ref:alert,tabIndex:-1,role:'alert'},error.message)
  const enter=h(React.Fragment,null,
    !login&&h('p',null,'Введи промокод. Почта не нужна.'),
    h('label',{htmlFor:keyId},login?'Личный ключ':'Промокод'),
    h('input',{id:keyId,ref:field,type:'password',readOnly:busy,required:true,dir:'auto',maxLength:128,
      autoComplete:login?'current-password':'off',autoCapitalize:'none',spellCheck:false,
      onChange:()=>warn(null),...invalid(field)}),
    message(field),
    h('label',{className:'ac-agree'},
      h('input',{id:'tester-consent',type:'checkbox',required:true,ref:box,checked:agreed,disabled:busy,
        onChange:e=>{agree(e.target.checked?policy.digest:'');warn(null)},...invalid(box)}),
      h('span',null,policy?.text)),
    message(box),
    h('p',{className:'ac-small tester-policy'},doc('consent','Условия обработки данных')),
    h('label',{className:'ac-agree'},
      h('input',{id:'tester-remember',type:'checkbox',checked:remember,disabled:busy,onChange:e=>keep(e.target.checked)}),
      h('span',null,'Запомнить вход на 90 дней (по желанию)')))
  const confirm=creating&&h(React.Fragment,null,
    h('p',null,'Без ключа после выхода восстановить профиль не получится.'),
    h('label',{htmlFor:'tester-key'},'Личный ключ'),
    h('textarea',{id:'tester-key',ref:field,rows:3,readOnly:true,spellCheck:false,dir:'ltr',translate:'no',
      value:draft.key,autoComplete:'off','aria-describedby':'tester-save-hint'}),
    quiet('Скопировать ключ',copyKey),
    h('p',{id:'tester-save-hint',className:'ac-small',role:'status'},
      copyNote||'Сохрани ключ в менеджере паролей.',' Не передавай его другим тестерам.'),
    h('p',{className:'ac-small'},'На регистрацию есть 10 минут. Осталось ',
      h('b',{role:'timer'},Math.floor(left/60)+':'+String(left%60).padStart(2,'0')),'. Место закрепится после подтверждения.'),
    h('label',{className:'ac-agree'},
      h('input',{id:'tester-saved',ref:box,type:'checkbox',checked:saved,required:true,disabled:busy,
        onChange:e=>{save(e.target.checked);warn(null)},...invalid(box)}),
      h('span',null,'Я сохранил личный ключ')),
    message(box))
  return h('section',{className:'ac-page ac-entry tester-login'},
    h('h1',null,'Тестирование курса'),
    h('p',null,'67 занятий по приглашению. Без оплаты.'),
    h('div',{className:'tester-panel'},
      h('small',null,creating?'Личный ключ · показан один раз':login?'Linux и сети':'Linux и сети · пять мест'),
      h('h2',{ref:head,tabIndex:-1},prompt),
      !ready?policy===undefined?h('p',{role:'status'},'Загружаем условия входа…'):
        h(React.Fragment,null,h('p',{role:'alert'},'Не удалось загрузить условия. Обнови страницу или продолжай без входа.'),reload()):
      error?.reload?h(React.Fragment,null,message(alert),reload()):
      h('form',{key:step,noValidate:true,method:'post',autoComplete:'off',onSubmit:submit},
        message(alert),
        !known&&(!creating||error?.target===alert)&&quiet(login?'Создать профиль по промокоду':'Войти по личному ключу',()=>change(login?'prepare':'login')),
        creating?confirm:enter,
        h('button',{type:'submit',className:'tr-go',disabled:busy},busy?'Подожди…':submitLabel),
        creating&&quiet('Отменить регистрацию',()=>change('prepare')))),
    h('p',{className:'ac-small ac-links'},doc('privacy','Политика обработки данных'),
      student&&h('a',{href:student},'Обычный вход и регистрация'),
      h('a',{href:guest},'Продолжить без входа')))
}
