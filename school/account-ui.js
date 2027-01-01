// Sign-in, the state of saving and the way out. Without accounts the Cabinet keeps its file.
function createAccountUI(React,account,owner,amount){
  const h=React.createElement,on=owner.accounts&&!!account
  const div=(className,...children)=>h('div',{className},...children)
  const demoMode=!!owner.demoMail&&location.hostname==='127.0.0.1'
  const registration=()=>owner.testers&&account?account.registration():null
  const tester=()=>!!(owner.testers&&account?.tester())
  const openLesson=next=>/^\/(?:lesson\/[1-4]|net\/[1-3])$/.test(next)
  function Identity(){
    if(tester()&&account.profile())return h('p',{className:'ob-identity'},'Профиль тестирования · '+account.profile().slice(0,5))
    const type=demoMode&&account?.trial?.()
    if(!type)return null
    const label=type==='shared'?'Общий пробный Яндекс ID':'Профиль по почте · '+account.profile().slice(0,6)
    return h('p',{className:'ob-identity'},label)
  }
  function continuation(){
    const next=new URLSearchParams(location.hash.split('?')[1]).get('next')
    if((owner.checkout||owner.testers)&&/^\/order\?next=(?:[a-z0-9-]|%2F|%3F|%3D){1,64}$/.test(next||''))return next
    return /^\/(?:[a-z]+(?:\/\d{1,2})?)?$/.test(next||'')?next:'/profile'
  }
  function returnTo(page,mode=''){
    const next=continuation()
    const query=next==='/profile'?'':'?next='+(next.includes('?')?encodeURIComponent(next):next)
    return '#/'+page+query+(mode?(query?'&':'?')+mode:'')
  }
  const returned=on&&location.hash.match(/[?&]account=(in|expired|cancelled|failed|busy|consent|changed)$/)
  // The answer of the sign-in is shown once. A reload must not repeat it.
  const returnKey='cyborg.account.return.v1'
  if(returned){
    let dest=location.hash.slice(0,returned.index)
    // The short-lived login cookie may already be gone. Only this tab
    // remembers the lesson, and only an internal lesson route is accepted.
    try{
      const lesson=sessionStorage.getItem(returnKey)
      sessionStorage.removeItem(returnKey)
      if(returned[1]==='expired'&&dest==='#/profile'&&/^\/lesson\/\d{1,2}$/.test(lesson))dest='#'+lesson
    }catch{}
    history.replaceState(history.state,'',dest)
  }
  const arrival=returned?.[1]==='in'&&location.hash.match(/^#\/lesson\/(\d{1,2})$/)
  let awaitingLesson=arrival&&!schoolPath.completedLessons().has(Number(arrival[1]))
  if(awaitingLesson)window.addEventListener('input',()=>{awaitingLesson=false},{once:true})
  const said={in:'Ты в аккаунте. Прогресс сохраняется сам.',expired:owner.testers?'Время входа истекло. Начни ещё раз.':'Вход занял больше десяти минут. Начни его ещё раз.',cancelled:'Вход отменён. Прогресс в этом браузере на месте.',
    consent:'Текст согласия изменился. Прочитай его ещё раз перед входом.',
    changed:'Ты уже вошёл в другой вкладке. Оставили открытым тот профиль.',
    failed:'Яндекс не ответил. Попробуй ещё раз через минуту, прогресс на месте.',busy:'Слишком много попыток входа. Подожди десять минут.'}
  function use(wanted){
    React.useEffect(()=>{if(on)account.open(wanted)},[])
    return React.useSyncExternalStore(on?account.listen:()=>()=>{},on?account.get:()=>none)
  }
  const none={now:'off'}
  const limitedText=state=>state.progressUnavailable?
    'Вход выполнен, но не удалось загрузить прогресс аккаунта. Результаты гостя остались в браузере. Проверь связь и обнови страницу «Мой прогресс». На общем компьютере обязательно выйди.':
    'Вход выполнен, но прогресс не сохраняется в аккаунте. Разреши хранение данных или освободи место и обнови страницу. На общем компьютере обязательно выйди.'
  const when=time=>new Date(time).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})
  // On every page: the first exchange, a short note after signing in, and the question about two people.
  function Door(){
    const state=use(!!returned),dialog=React.useRef(null)
    // The exported lesson router reads its own cached "me" query. Refresh
    // that local view after sync so a completed lesson opens at its result.
    const {refetch}=Hr.useMeQuery()
    React.useLayoutEffect(()=>{if(state.now==='in')refetch()},[state.now,state.changed,refetch])
    // An already mounted lesson chooses its starting screen only once.
    // Reopen it once after login, unless the learner has started typing.
    React.useEffect(()=>{
      if(!awaitingLesson||state.now!=='in')return
      awaitingLesson=false
      if(location.hash===arrival[0]&&schoolPath.completedLessons().has(Number(arrival[1])))location.reload()
    },[state.now])
    const [note,tell]=React.useState(returned?returned[1]:'')
    const [failedExit,fail]=React.useState(false)
    const asked=state.now==='ask'
    React.useEffect(()=>{if(asked&&!dialog.current.open)dialog.current.showModal()},[asked])
    React.useEffect(()=>{
      if(!note||note!=='in')return
      const timer=setTimeout(()=>tell(''),7000)
      return ()=>clearTimeout(timer)
    },[note])
    const shown=note&&!asked&&(note!=='in'||['in','late'].includes(state.now))
    return h(React.Fragment,null,
      asked&&h('dialog',{ref:dialog,className:'carry','aria-labelledby':'account-ask',onCancel:e=>e.preventDefault()},
        h('h2',{id:'account-ask'},'Перенести прогресс из браузера?'),
        h('dl',null,h('dt',null,'В аккаунте'+(state.names.account?', '+state.names.account:'')),h('dd',null,amount(state.account)),
          h('dt',null,'Здесь'+(state.names.here?', '+state.names.here:'')),h('dd',null,amount(state.here))),
        h('p',null,'Переноси только свои результаты. Если пропустить перенос, гостевой прогресс вернётся после выхода. Местные черновики останутся в этом браузере у гостя.'),
        state.updated&&h('p',{role:'alert'},'В другой вкладке изменился прогресс. Проверь новые данные перед переносом.'),
        state.full&&h('p',{role:'alert'},'Не хватает места для отдельной копии. Освободи место в браузере и повтори выбор.'),
        div('tr-move-act',h('button',{type:'button',className:'tr-go',onClick:()=>account.settle(true)},'Перенести в аккаунт'),
          h('button',{type:'button',className:'tr-calm',onClick:()=>account.settle(false)},'Не переносить'),
          state.full&&h('button',{type:'button',className:'tr-quiet',onClick:async()=>fail(!await account.leave())},'Выйти из аккаунта')),
        failedExit&&h('p',{role:'alert'},'Выйти не удалось. Проверь связь и повтори попытку.')),
      shown&&h('p',{className:owner.checkout&&note==='in'?'ac-announcement':'carry-note',role:'status'},said[note],note!=='in'&&h('button',{type:'button',className:'tr-quiet',onClick:()=>tell('')},'Понятно')))
  }
  // One quiet line under the result of a lesson.
  function Saved(){
    const state=use(true),here=schoolPath.saved()
    if(state.now==='limited')return limitedText(state)
    if(state.now==='in')return account.saved()?'Результат сохранён в аккаунте.':'Результат пока в браузере. Сохраняем в аккаунте.'
    if(state.now==='late')return 'Результат пока в браузере. Повторим сохранение автоматически.'
    if(!here)return 'Браузер не даёт сохранить результат. Он пропадёт, когда закроешь страницу.'
    if(state.now==='out')return h(React.Fragment,null,'Результат сохранён в этом браузере. ',h('a',{href:'#/account?next='+location.hash.slice(1).split('?')[0]},'Войти, чтобы продолжить на любом устройстве'))
    // Safari drops a site's data after a week of browsing without a visit to it.
    if(/^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent))return h(React.Fragment,null,'Результат сохранён в этом браузере. Safari может стереть его, если не заходить неделю. ',h('a',{href:'#/profile'},'Сохранить файл прогресса'))
    return 'Результат сохранён в этом браузере.'
  }
  // A slow profile can show Status before the cabinet arrives. Keep the
  // same exit in flight while one instance replaces the other on this route.
  const exitStep=React.createContext(null)
  function ProfileScope({children}){
    const value=React.useState('')
    return h(exitStep.Provider,{value},children)
  }
  // The first line of the Cabinet: where the progress is, and the way in or out.
  function Status(){
    const state=use(true),local=React.useState(''),[step,go]=React.useContext(exitStep)||local
    const focus=React.useRef(null),previous=React.useRef('')
    React.useLayoutEffect(()=>{
      if(step==='ask'||step==='stuck'||!step&&previous.current)focus.current?.focus({preventScroll:true})
      previous.current=step
    },[step])
    const limited=state.now==='limited',inside=limited||['in','late'].includes(state.now),{search}=yn()
    // «Выйти» of the header leads here, where the same question is asked.
    React.useEffect(()=>{if(/[?&]leave=1\b/.test(search)&&!step)go('ask')},[search])
    const stay=()=>{go('');if(search)location.replace('#/profile')}
    const text=limited?limitedText(state):state.full?'Недостаточно места в браузере. Освободи место и обнови страницу.':
      state.now==='in'&&!account.saved()?'Прогресс пока в браузере. Сохраняем в аккаунте':
      state.now==='in'?'Прогресс сохранён в аккаунте'+(state.changed?', '+when(state.changed):''):
      state.now==='late'?'Прогресс пока в браузере. Повторим сохранение автоматически':
      !schoolPath.saved()||!viewSettings.stored()?'Браузер не даёт сохранить прогресс. Он пропадёт, когда закроешь страницу':
      state.lost?'Вход закончился. Войди снова, чтобы продолжить':'Прогресс только в этом браузере'
    async function leave(anyway,everywhere=false){
      go('leaving')
      if(!await account.leave(anyway,everywhere))go('stuck')
    }
    const exit=inside&&h('button',{type:'button',ref:focus,className:'tr-calm',onClick:()=>go('ask')},'Выйти')
    const order=owner.testers?tester()&&inside&&!limited&&location.pathname==='/'&&h('a',{className:'tr-quiet ob-account-link',href:'/full/#/courses'},'Открыть полный курс'):
      owner.checkout&&!limited&&h('a',{className:'tr-quiet ob-account-link',href:'/#/order'},inside?'Мой заказ':'Условия покупки')
    // A failed logout can follow a successful save. Only offer to discard
    // progress if the current copy differs from the last acknowledged one.
    const stuck=step==='stuck',lose=stuck&&!limited&&!account.saved()
    const prompt=!stuck?'Выйти из аккаунта?':lose?'Последние шаги ещё не в аккаунте.':'Не удалось выйти.'
    const detail=lose?'Проверь связь. Выход требует ответа сервера. Если выйти без сохранения, последние шаги пропадут.':
      stuck?'Проверь связь и повтори выход.':limited?'Эти шаги в аккаунт не переносились.':'Прогресс останется в аккаунте.'
    return h(React.Fragment,null,
      inside&&h(Identity),
      h('p',{className:'ac-state','data-now':state.now,role:'status'},text),

      state.now==='out'&&h('a',{className:'tr-calm',href:'#/account'},'Войти и сохранить'),
      !step&&(inside&&order?div('ob-account-actions',order,exit):exit||order),
      inside&&!!step&&h('div',{className:'tr-found',role:'group','aria-label':'Выход'},
        h('p',null,h('b',null,prompt)),h('p',null,detail),
        tester()&&h('p',null,'Проверь, что личный ключ сохранён. Без него снова войти не получится.'),
        div('tr-move-act',h('button',{type:'button',ref:focus,className:'tr-quiet',disabled:step==='leaving',onClick:stay},'Остаться'),
          h('button',{type:'button',className:'tr-calm'+(lose?' tr-erase':''),disabled:step==='leaving',onClick:()=>leave(lose)},lose?'Выйти и потерять':step==='leaving'?(limited?'Выхожу…':'Сохраняю…'):'Выйти'),
          h('button',{type:'button',className:'tr-calm',disabled:step==='leaving',onClick:()=>leave(lose,true)},'Выйти на всех устройствах'))))
  }
  function Export(){
    const [busy,wait]=React.useState(false),[note,say]=React.useState('')
    async function save(){
      if(busy)return
      const owner=account.profile()
      wait(true);say('')
      try{
        if(account.get().now==='late'&&!await account.exchange())throw Error('offline')
        const text=await account.exportProgress()
        if(!text||!owner||account.profile()!==owner)throw Error('profile')
        downloadProgress(text)
        say('Проверь загрузки браузера. Файл можно открыть в гостевом режиме на другом устройстве.')
      }catch{say('Не удалось получить копию. Проверь соединение и убедись, что открыт твой профиль.')}
      finally{wait(false)}
    }
    return h(strictUI.Row,{name:'Прогресс в аккаунте',act:'Получить копию'},
      h('p',null,'Файл содержит имя и учебные результаты. Сохрани его на своём устройстве.',
        tester()?' В него не входят личный ключ и зачёты Lab.':!owner.testers&&' Заказ и файлы сервера в него не входят.'),
      div('tr-move-act',h('button',{type:'button',className:'tr-calm','aria-disabled':busy,onClick:save},busy?'Готовим копию…':'Сохранить в файл')),
      h('p',{role:'status',className:'tr-move-note'},note))
  }
  // The last row of the settings. Without an account it is the file and erasing.
  function Settings({children}){
    const state=use(true),[busy,wait]=React.useState(false),[failed,fail]=React.useState('')
    if(!['in','late'].includes(state.now))return children
    async function remove(){
      wait(true);fail('')
      let reason
      if(!await account.forget(value=>{reason=value})){
        wait(false)
        fail(reason==='order'?
          (demoMode?'Есть учебный заказ. Самостоятельное удаление недоступно. Тестовые данные исчезнут при остановке стенда.':'В профиле есть заказ. Для удаления аккаунта обратись в поддержку.'):
          'Удаление не подтверждено. Проверь связь и войди снова.')
      }
    }
    const invited=tester(),email=owner.testers?!invited&&registration()?.email:owner.emailLogin
    return h(React.Fragment,null,email&&state.now==='in'&&h(LinkEmail,{key:account.profile()}),h(Export),
      owner.checkout&&state.now==='in'&&h(PreviousLessons,{React,account,key:account.profile()}),
      (owner.checkout||invited)&&state.now==='in'&&account.trial?.()!=='shared'&&
        h(LabProgress,{React,account,key:'lab-'+account.profile()}),
      h(strictUI.Row,{name:'Аккаунт',act:'Удалить'},
      h('p',null,h('b',null,'Удалить аккаунт и прогресс?')),
      h('p',null,(invited?'Личный ключ перестанет работать, результаты и зачёты Lab удалятся. Новое место в группе автоматически не выдаётся.':owner.testers?'Сохранённые в аккаунте результаты удалятся.':demoMode?'Если есть хотя бы один учебный заказ, даже отменённый, профиль останется до остановки стенда. Удалить можно только профиль без заказов.':'Если есть заказ, для удаления напиши в поддержку.')+' Удалённый аккаунт восстановить нельзя. Если ты не перенёс гостевой прогресс, после удаления он вернётся в браузер.'),
      div('tr-move-act',h('button',{type:'button',className:'tr-calm tr-erase',disabled:busy,onClick:remove},'Удалить')),
      failed&&h('p',{role:'alert'},failed)))
  }
  function usePolicy(student=false){
    const [policy,setPolicy]=React.useState(undefined)
    React.useEffect(()=>{
      if(!on)return
      let active=true
      fetch(student?'/api/consent?student=1':'/api/consent',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject())
        .then(value=>{if(active)setPolicy(value?.version&&value?.digest&&value?.text?value:false)}).catch(()=>{if(active)setPolicy(false)})
      return ()=>{active=false}
    },[student])
    return policy
  }
  function LinkEmail(){
    const policy=usePolicy(!!registration()),[me,setMe]=React.useState(),[agreed,agree]=React.useState(false),box=React.useRef(null)
    React.useEffect(()=>{
      let active=true
      fetch('/api/me',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(user=>{
        const local=JSON.parse(localStorage.getItem('cyborg.account.v1')||'null')
        if(active)setMe(user.in&&user.profile&&local?.profile===user.profile&&
          (!owner.testers||user.tester===false&&user.registration?.email)?user:false)
      }).catch(()=>{if(active)setMe(false)})
      return ()=>{active=false}
    },[])
    return h(strictUI.Row,{name:'Вход по почте',act:me?.emailLinked?'Проверить':'Привязать'},
      me?.emailLinked?h('p',{role:'status'},'Почта привязана. Для входа с другого устройства запроси код на ту же почту.'):
      me===false||policy===false?h('p',{role:'alert'},'Обнови страницу и проверь, что ты в своём аккаунте.'):
      !me||!policy?h('p',{role:'status'},'Проверяем профиль…'):
      h(React.Fragment,null,
        h('p',null,owner.testers?'Привяжи почту в течение 15 минут после входа. Прогресс останется в этом же аккаунте.':'Добавь второй способ входа в этот аккаунт. Прогресс и заказы останутся на месте.'),
        h('p',null,policy.text),
        h('label',{className:'cb-check'},h('input',{type:'checkbox',className:'ac-mail-consent',ref:box,required:true,checked:agreed,onChange:e=>agree(e.target.checked)}),'Даю согласие на обработку данных'),
        h(MailForm,{profile:me.profile,policy,allowed:()=>{if(!agreed)box.current.focus();return agreed},
          done:()=>setMe({...me,emailLinked:true})})))
  }
  function MailForm({profile,policy,allowed,remember=false,lock,done}){
    const link=!!profile,demo=demoMode&&!owner.separateInbox
    const yandex=registration()?.yandex??true
    const [email,address]=React.useState(''),[code,digits]=React.useState(''),[sent,issue]=React.useState(null)
    const [busy,wait]=React.useState(false),[error,warn]=React.useState(''),[left,count]=React.useState(0)
    const field=React.useRef(null),until=React.useRef(0),pending=React.useRef(null)
    // A reply from the previous form must not navigate away from a key,
    // a different profile or a lesson opened while verification was pending.
    React.useEffect(()=>()=>pending.current?.abort(),[])
    // On a short screen the keyboard may open a moment after focus. Keep
    // the field and the code above it together when the viewport shrinks.
    React.useEffect(()=>{
      if(typeof window==='undefined')return
      const viewport=window.visualViewport||window
      const reveal=()=>{
        const el=document.activeElement
        if((el?.id==='ac-email'||el?.id==='ac-code')&&(viewport.height||window.innerHeight)<480)
          el.scrollIntoView({block:'center',behavior:'instant'})
      }
      viewport.addEventListener('resize',reveal)
      return ()=>viewport.removeEventListener('resize',reveal)
    },[])
    React.useEffect(()=>{
      if(!left)return
      const timer=setTimeout(()=>count(Math.max(0,Math.ceil((until.current-Date.now())/1000))),1000)
      return ()=>clearTimeout(timer)
    },[left])
    React.useEffect(()=>{
      if(!sent||busy||!field.current)return
      field.current.focus({preventScroll:true})
      if(!owner.testers||!field.current.getBoundingClientRect){
        field.current.scrollIntoView({block:'center'})
        return
      }
      const {top,bottom}=field.current.getBoundingClientRect()
      const visible=Math.min(window.visualViewport?.height||innerHeight,document.querySelector('#root .tr-tabs')?.getBoundingClientRect().top||innerHeight)
      if(top<100||bottom+76>visible)field.current.scrollIntoView({block:'center'})
    },[sent,busy])
    function showEntry(event){
      const email=event.currentTarget
      requestAnimationFrame(()=>{
        if(document.activeElement!==email)return
        const submit=email.form?.querySelector('button[type=submit]')
        const tabs=document.querySelector('#root .tr-tabs')?.getBoundingClientRect()
        const visible=Math.min(window.visualViewport?.height||innerHeight,tabs?.top||innerHeight)
        if(submit&&submit.getBoundingClientRect().bottom+10>visible)
          email.scrollIntoView({block:'center',behavior:'instant'})
      })
    }
    function uncertain(){
      // A lost response can follow a successful, single-use verification.
      if(link)return warn('Обнови страницу и проверь привязку в «Моём прогрессе». Если почта не привязана, через минуту запроси новый код.')
      return warn('Обнови страницу и проверь, вошёл ли ты в аккаунт. Если вход не выполнен, через минуту запроси новый код.')
    }
    async function submit(verify){
      if(busy||pending.current)return
      if(!allowed()){warn(link?'Сначала подтверди согласие на обработку данных.':'');return}
      const destination=email.trim()
      if(demoMode&&!/^[^@\s]+@example\.test$/i.test(destination))return warn('На стенде укажи адрес вида learner@example.test.')
      const request=new AbortController()
      pending.current=request
      wait(true);warn('');lock?.(true)
      let keep=!!sent
      try{
        const r=await fetch('/api/email/'+(verify?'verify':'start'),{method:'POST',cache:'no-store',
          headers:{'Content-Type':'application/json',...(link?{'X-Profile':profile}:{})},
          body:JSON.stringify(verify?{code}:{email:destination,consent:policy.version,digest:policy.digest,remember,link}),
          signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])})
        if(request.signal.aborted)return
        if(!r.ok){
          if(verify)digits('')
          if(verify&&r.status>=500)return uncertain()
          return warn(({400:verify?'Код неверный или устарел. Проверь шесть цифр или запроси новый код.':'Проверь адрес почты.',
            403:link?'Войди заново и подтверди привязку в течение 15 минут.':'Обнови страницу и подтверди согласие ещё раз.',404:'Вход по почте сейчас недоступен. Попробуй позже.',409:link?'Этот адрес или профиль уже связан с другой учётной записью. Войди прежним способом и проверь «Мой прогресс».':'В этом браузере уже есть открытый профиль. Обнови страницу и проверь «Мой прогресс».',
            429:'Слишком много попыток. Подожди и попробуй позже.',503:'Вход по почте временно недоступен.'})[r.status]||'Проверь соединение и попробуй ещё раз.')
        }
        const data=await r.json()
        if(request.signal.aborted)return
        if(!data.ok||verify&&data.linked!==link)throw Error('response')
        if(verify){done();return}
        keep=true;until.current=Date.now()+60000;count(60);digits('')
        issue({destination,demoCode:demo&&/^\d{6}$/.test(data.demoCode)?data.demoCode:''})
      }catch{
        if(request.signal.aborted)return
        if(verify)uncertain();else warn('Не удалось получить ответ. Проверь связь и повтори попытку через минуту.')
      }finally{
        pending.current=null
        if(!request.signal.aborted){wait(false);lock?.(keep)}
      }
    }
    return h('form',{className:'ac-mail',onSubmit:e=>{e.preventDefault();submit(!!sent)}},
      !sent&&h('label',{htmlFor:'ac-email'},link||owner.testers?'Электронная почта':demo?'Почта для входа по коду':'Вход по коду из письма'),
      !sent&&h('input',{id:'ac-email',type:'email',autoComplete:'email',autoCapitalize:'none',spellCheck:false,required:true,onFocus:showEntry,
        maxLength:254,value:email,placeholder:demo?'learner@example.test':undefined,readOnly:busy,onChange:e=>{address(e.target.value);warn('')},'aria-describedby':link||!yandex?'ac-help':'ac-help ac-link-info'}),
      !sent&&!owner.testers&&h('p',{id:'ac-help'},owner.separateInbox?'Используй адрес на example.test. Код придёт в отдельный тестовый ящик.':demo?'Придумай адрес на example.test. Код появится здесь, письмо не уйдёт.':
        'Пришлём одноразовый код. В базе аккаунтов хранится только отпечаток адреса.'),
      sent&&h('p',{role:'status',id:'ac-sent'},demo?'Тестовый код ':'Код отправлен на '+sent.destination+'. ',
        sent.demoCode&&h('output',null,sent.demoCode),sent.demoCode?'. Действует 5 минут.':'Действует 5 минут.'),
      sent&&h('label',{htmlFor:'ac-code'},'Код из шести цифр'),
      sent&&h('input',{id:'ac-code',ref:field,autoComplete:'one-time-code',inputMode:'numeric',pattern:'[0-9]{6}',required:true,
        'aria-describedby':error?'ac-sent ac-mail-error':'ac-sent','aria-invalid':error?true:undefined,
        readOnly:busy,value:code,onChange:e=>{digits(e.target.value.replace(/\D/g,'').slice(0,6));warn('')}}),
      error&&h('p',{role:'alert',id:'ac-mail-error'},error),
      h('button',{className:'tr-calm',type:'submit',disabled:busy},busy?'Подожди…':sent?link?'Привязать почту':'Войти по коду':'Получить код'),
      !sent&&owner.testers&&h('p',{id:'ac-help'},'Код из письма действует 5 минут.'),
      !link&&!sent&&yandex&&h('p',{id:'ac-link-info'},demo?'Уже есть заказ? Войди прежним способом. Привязать почту можно в «Моём прогрессе».':'Уже учишься через Яндекс ID? Сначала привяжи почту в «Моём прогрессе», чтобы не создать второй профиль.'),
      sent&&h('button',{className:'tr-quiet',type:'button',disabled:busy||!!left,onClick:()=>submit(false)},left?'Повтор через '+left+' с':'Получить новый код'),
      sent&&h('button',{className:'tr-quiet',type:'button',disabled:busy,onClick:()=>{issue(null);lock?.(false);digits('');warn('');requestAnimationFrame(()=>document.getElementById('ac-email')?.focus())}},link||!yandex?'Изменить адрес':'Изменить способ входа'))
  }
  // Reading the policy must not consume an OTP attempt or clear a form.
  // No address, code or consent is persisted to keep this screen open.
  function Details({page,close}){
    const ref=React.useRef(null)
    React.useLayoutEffect(()=>{
      const dialog=ref.current
      dialog.showModal()
      return ()=>{if(dialog.open)dialog.close()}
    },[])
    return h('dialog',{className:'ac-law',ref,'aria-labelledby':'ac-document',onClose:close},
      h(page==='privacy'?Privacy:Consent,{dismiss:()=>ref.current.close()}))
  }
  function useAccess(){
    const state=use(true)
    const [checking,wait]=React.useState(on)
    React.useEffect(()=>{
      if(!on)return
      let active=true
      account.open(true).finally(()=>{if(active)wait(false)})
      return ()=>{active=false}
    },[])
    return checking&&state.now==='off'?null:state
  }
  // Determine the entry point after /me. Switching forms remounts Entry so a
  // student consent, typed code or in-flight policy can never follow a key.
  function SignIn(){
    const state=useAccess(),{pathname,search}=yn()
    if(!state||state.now==='ask')return h('section',{className:'ac-page'},
      h('p',{role:'status'},state?'Заверши перенос прогресса.':'Проверяем вход…'))
    const providers=registration(),next=continuation(),login=new URLSearchParams(search).get('login')
    const signIn=login==='key'||!providers&&login==='1'||pathname==='/account'&&next.split('?')[0]==='/order'
    const invited=owner.testers&&(!providers||pathname==='/order'||signIn)
    const inside=['in','late','limited'].includes(state.now)
    if(inside&&invited&&providers&&!tester())return h('section',{className:'ac-page'},
      h('h1',null,'Ты уже в аккаунте'),
      h('p',null,'Здесь доступны открытые занятия. Чтобы войти по приглашению или личному ключу, сначала выйди из текущего аккаунта в «Моём прогрессе».'),
      h('a',{className:'tr-go',href:'#/profile?leave=1'},'Перейти к выходу'),
      h('a',{className:'tr-quiet',href:'#/courses'},'К открытым занятиям'))
    if(state.now==='limited')return h('section',{className:'ac-page'},h('h1',null,'Вход с ограничениями'),
      h('p',{role:'alert'},limitedText(state)),h('a',{className:'tr-go',href:'#/profile'},'К профилю'))
    if(!on||state.now==='off'||inside)return h('section',{className:'ac-page'},h('h1',null,inside?'Ты уже в аккаунте':'Вход сейчас недоступен'),
      h('p',{className:'tr-lead'},inside?'Прогресс сохраняется сам.':'Прогресс в этом браузере на месте, учиться можно без входа.'),
      h('a',{className:'tr-go',href:inside&&tester()?'/full/#/courses':providers?'#/courses':'#/'},'Учиться'))
    const student=providers&&!invited
    const destination=student&&!openLesson(next)&&!['/courses','/net','/review'].includes(next)?'/profile':next
    return h(Entry,{key:invited?signIn?'key':'invite':'account',providers,invited,signIn,next:destination})
  }
  function Entry({providers,invited,signIn,next}){
    const student=!!providers&&!invited
    const policy=usePolicy(student),[agreed,agree]=React.useState(false),[miss,say]=React.useState(false),box=React.useRef(null)
    const [remember,setRemember]=React.useState(false),[challenge,lock]=React.useState(false)
    const [page,show]=React.useState('')
    const mode=invited&&providers?(signIn?'login=key':'tester=1'):''
    const doc=(name,caption)=>h('a',{href:returnTo(name,mode),'aria-haspopup':'dialog',onClick:e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.button!==0)return
      e.preventDefault()
      show(name)
    }},caption)
    const guest=owner.testers?(openLesson(next)?'#'+next:next.startsWith('/net')?'#/net':'#/courses'):
      /^\/(?:lesson|app|net)\/[1-9]\d?$/.test(next)?'#'+next:next.split('?')[0]==='/order'?'#/courses':'#/profile'
    const details=page&&h(Details,{page,close:()=>show('')})
    function consentNeeded(){
      say(true)
      box.current.focus({preventScroll:true})
      box.current.scrollIntoView({block:'center'})
    }
    function resume(to){
      history.replaceState(history.state,'','#'+to+(to.includes('?')?'&':'?')+'account=in')
      location.reload()
    }
    if(invited)return h(React.Fragment,null,
      h(TesterLogin,{React,policy,doc,guest,signIn,student:providers&&(openLesson(next)?returnTo('account'):'#/account'),done:()=>{
        if(location.hash.split('?')[0]==='#/order')return resume(location.hash.slice(1))
        if(next.split('?')[0]==='/order')return resume(next)
        location.replace('/full/#'+(next==='/profile'?'/courses':next)+'?account=in')
      }}),details)
    const email=providers?.email??owner.emailLogin,yandex=providers?.yandex??true
    const rememberChoice=h('label',{className:'ac-agree'},h('input',{type:'checkbox',name:'remember',value:'yes',checked:remember,disabled:challenge,onChange:e=>setRemember(e.target.checked)}),
      h('span',null,student?'Запомнить вход на 90 дней (по желанию)':demoMode?'Запомнить здесь до остановки стенда':'Запомнить вход на 90 дней с продлением. Без галочки вход действует до закрытия браузера, максимум 12 часов.'))
    return h('section',{className:'ac-page ac-entry'+(student?' ac-student':'')},
      h('h1',null,student||email?'Вход и регистрация':'Продолжай с любого устройства'),
      student?h(React.Fragment,null,
        h('p',{className:'ac-small'},'Первый вход создаёт аккаунт.'),
        h('p',{className:'ac-small ac-links'},h('a',{href:'#/order?login=key'+(openLesson(next)?'&next='+next:'')},'Вход для тестеров'))):
      demoMode?h('p',{className:'ac-small'},owner.separateInbox?'Проверка входа на тестовом профиле. ':'Яндекс ID откроет общий профиль. ',
        policy&&!challenge&&h('button',{type:'button',className:'tr-quiet ac-skip',onClick:()=>{
          const field=document.getElementById('ac-email')
          field?.focus({preventScroll:true})
          field?.scrollIntoView({block:'center'})
        }},'Свой профиль по почте')):
      h(React.Fragment,null,
        h('p',{className:'tr-lead'},'Войди один раз здесь и один раз на другом устройстве. Гостевой прогресс можно перенести по желанию.'),
        h('ul',{className:'tr-works'},h('li',null,'Сохраняем прогресс и имя, которым ты назовёшься в курсе'),h('li',null,'Не получаем от Яндекса почту, телефон и пароль'),h('li',null,'Аккаунт без заказов можно удалить в Кабинете. Если есть заказ, обратись в поддержку.'))),
      policy&&!student&&h('p',{className:'ac-policy'},policy.text),
      policy&&h('label',{className:'ac-agree'},h('input',{type:'checkbox',ref:box,required:true,checked:agreed,'aria-invalid':miss||undefined,'aria-describedby':miss?'ac-miss':undefined,onChange:e=>{agree(e.target.checked);say(false)}}),
        student?h('span',null,policy.text,' ',doc('consent','Условия')):h('span',null,'Мне есть 14 лет, и я даю ',doc('consent','согласие на обработку данных'))),
      miss&&h('p',{id:'ac-miss',role:'alert',className:'nt-miss'},'Чтобы войти, подтверди согласие на обработку данных.'),
      policy===false?h('p',{role:'alert'},'Не удалось загрузить согласие. Обнови страницу или продолжай без входа.'):
        policy===undefined?h('p',{role:'status'},'Загружаем условия входа…'):
        !yandex?rememberChoice:h('form',{method:'post',action:account.href(next),onSubmit:e=>{
          if(!agreed){e.preventDefault();consentNeeded();return}
          try{
            if(/^\/lesson\/\d{1,2}$/.test(next))sessionStorage.setItem(returnKey,next)
            else sessionStorage.removeItem(returnKey)
          }catch{}
        }},
          h('input',{type:'hidden',name:'consent',value:policy.version,disabled:!agreed}),
          h('input',{type:'hidden',name:'digest',value:policy.digest,disabled:!agreed}),
          rememberChoice,
          h('button',{className:'ac-yandex',type:'submit',disabled:challenge},h('i',{'aria-hidden':true},'Я'),'Войти с Яндекс ID')),
      email&&policy&&h(MailForm,{policy,remember,lock,allowed:()=>{
        if(!agreed)consentNeeded()
        return agreed
      },done:()=>resume(next)}),
      h('p',{className:'ac-small ac-links'},doc('privacy','Политика обработки данных'),h('a',{href:guest},'Продолжить без входа')),
      details)
  }
  const text=(...rows)=>rows.map((row,i)=>Array.isArray(row)?h('ul',{key:i},row.map(x=>h('li',{key:x},x))):row.startsWith('# ')?h('h2',{key:i},row.slice(2)):h('p',{key:i},row))
  const kept=[owner.emailLogin?'номер ученика по отпечатку идентификатора Яндекса или адреса почты':'номер ученика: необратимый отпечаток идентификатора, который Яндекс выдаёт только для этого сайта','имя, которое ты вводишь в курсе, если вводишь','прогресс: пройденные уроки, ответы на вопросы, результаты проверок и время этих событий','технические отметки входа: отпечаток сессии и срок её действия']
  if(owner.emailLogin)kept.push('отпечаток адреса, если ты выбрал вход по почте. Для отправки кода адрес передаётся почтовой службе. Сам адрес в базе аккаунтов не хранится')
  const deals=['если ты оформил заказ, его номер, состав курса, принятые условия, сумма и даты операций']
  const back=(dismiss,destination=returnTo('account'))=>dismiss?h('div',{className:'ac-law-head'},h('button',{className:'tr-quiet',type:'button',onClick:dismiss},'← Вход')):
    h('a',{className:'co-back',href:destination},'← Вход')
  const heading=(dismiss,title)=>h(dismiss?'h2':'h1',{id:'ac-document'},title)
  function TrialPolicy({title,dismiss}){
    const policy=usePolicy()
    return h('section',{className:'ac-page ac-text'},back(dismiss),heading(dismiss,title),
      title==='Согласие на обработку данных'&&(policy?h('p',null,policy.text):policy===false?
        h('p',{role:'alert'},'Не удалось загрузить согласие. Обнови страницу.'):h('p',{role:'status'},'Загружаем согласие…')),
      ...text(
      'Это локальный стенд. Используй вымышленное имя и адрес вида learner@example.test. Настоящие данные здесь не нужны.',
      owner.separateInbox?'Профили для проверки раздельные. Код поступает в отдельный тестовый ящик.':'У всех браузеров один общий пробный профиль Яндекс ID. Для другого профиля нужен отдельный вымышленный адрес. Код показываем на экране.',
      'Проверяем вход, сохранение уроков и заказ. Профили, согласия и заказы остаются в памяти сервера до его остановки. Прогресс и настройки в браузере могут сохраниться дольше.',
      'Писем и запросов в Яндекс или банк нет. Деньги не списываются.'))
  }
  const who=owner.name+', физическое лицо, адрес для обращений: '+owner.email
  function PilotPolicy({dismiss,title}){
    const state=useAccess(),{pathname,search}=yn(),params=new URLSearchParams(search)
    if(!state)return h('section',{className:'ac-page'},h('p',{role:'status'},'Загружаем условия…'))
    if(state.now==='off'||['in','late'].includes(state.now)&&!tester()&&!registration())
      return h('section',{className:'ac-page'},back(dismiss),h('p',{role:'alert'},'Не удалось получить условия. Обнови страницу.'))
    const key=params.get('login')==='key',order=continuation().split('?')[0]==='/order'
    if(!registration()||tester()||pathname==='/order'||order||key||!dismiss&&params.get('tester')==='1')
      return h(TesterPolicy,{dismiss,title,destination:registration()&&!order?returnTo('order',key?'login=key':''):returnTo('account')})
    return h(StudentPolicy,{dismiss,title})
  }
  function StudentPolicy({dismiss,title}){
    const policy=usePolicy(true),{email,yandex}=registration()
    return h('section',{className:'ac-page ac-text'},back(dismiss),heading(dismiss,title),
      policy?h('p',null,policy.text):h('p',{role:'status'},policy===false?'Не удалось получить условия. Обнови страницу.':'Загружаем условия…'),
      ...text(owner.name+' · cyberobarg.ru. Действует с '+owner.since+'. Связаться с нами можно по адресу '+owner.email+'.',
        '# Зачем нужен аккаунт',
        'Вход добровольный. Как гость ты можешь проходить открытые занятия в этом браузере. Перенос гостевого прогресса в аккаунт ты подтверждаешь отдельно.',
        'С твоего согласия сохраняем выбранное имя, настройки, ответы на задания, время и результаты занятий, чтобы ты мог продолжить на другом устройстве.',
        '# Как устроен вход',
        ...(email?['Для отправки одноразового кода передаём адрес почтовой службе. Код действует 5 минут. В базе аккаунтов хранится только отпечаток адреса.']:[]),
        ...(yandex?['Для входа через Яндекс ID нужно разрешить доступ к профилю. Вместе с идентификатором Яндекс может передать логин, имя, фамилию и пол. Эти данные мы не сохраняем. Для повторного входа храним отпечаток идентификатора. Пароль, почту, телефон, фото и дату рождения у Яндекса не запрашиваем. Временная запись для входа действует 10 минут.']:[]),
        'На сервере хранятся дата и версия согласия, отпечаток сеанса и срок его действия. Файл cookie сохраняет вход до закрытия браузера, максимум на 12 часов. Если выбрать «Запомнить вход», срок составит 90 дней с продлением.',
        '# Как управлять данными',
        'Аккаунт и прогресс хранятся до удаления или трёх лет без входа. Защищённые резервные копии хранятся до 14 дней.',
        'Скачать копию прогресса и удалить аккаунт можно в «Моём прогрессе». Чтобы отозвать согласие, удали аккаунт или напиши нам.'))
  }
  function TesterPolicy({dismiss,title,destination}){
    const policy=usePolicy()
    return h('section',{className:'ac-page ac-text'},back(dismiss,destination),heading(dismiss,title),
      policy?h('p',null,policy.text):h('p',{role:'status'},policy===false?'Не удалось получить условия. Обнови страницу.':'Загружаем условия…'),
      ...text(owner.name+' · cyberobarg.ru. Действует с '+owner.since+'. Связаться с нами можно по адресу '+owner.email+'.',
        '# Профиль тестирования',
        'Вход добровольный. Как гость ты можешь заниматься без регистрации. Твой прогресс хранится на этом устройстве, пока ты сам не решишь перенести его в профиль.',
        'Для входа нужен личный ключ. Его отпечаток, срок сеанса, дата и версия согласия хранятся на сервере. Для входа в том же браузере используется служебный cookie. Общий код не открывает твой профиль.',
        'Без отметки «Запомнить вход» сеанс длится до закрытия браузера, максимум 12 часов. С отметкой вход сохраняется на 90 дней и продлевается, пока ты занимаешься.',
        '# Что сохраняет курс',
        'В профиль попадают выбранное имя, если укажешь его, настройки, ответы на задания, время и результаты занятий. Выбери псевдоним. Не вводи настоящие пароли, данные других людей или рабочие секреты.',
        'После привязки Lab сохраняются сведения об установке, номере задания, выполненных пунктах и решении проверяющего. Можно отключить Lab в разделе «Мой прогресс».',
        '# Как управлять данными',
        'Профиль и прогресс хранятся до удаления или трёх лет без входа. Защищённые резервные копии хранятся до 14 дней. Экспорт и удаление профиля доступны в разделе «Мой прогресс». Чтобы отозвать согласие, удали профиль или напиши нам. Не присылай свой личный ключ.'))
  }
  function Privacy({dismiss}={}){
    if(owner.testers)return h(PilotPolicy,{title:'Политика обработки данных',dismiss})
    if(demoMode)return h(TrialPolicy,{title:'Политика обработки данных',dismiss})
    if(!on)return h('section',{className:'ac-page ac-text'},h('h1',null,'Что с твоими данными'),...text(
      'Аккаунтов на сайте пока нет. Имя и прогресс лежат только в твоём браузере, на сервер они не уходят.',
      'Счётчиков посещений и рекламы тоже нет.',
      'Прогресс можно сохранить в файл или стереть. И то и другое делается в Кабинете.','Вопросы о данных: '+owner.email),h('a',{className:'tr-go',href:'#/profile'},'Открыть Кабинет'))
    return h('section',{className:'ac-page ac-text'},back(dismiss),heading(dismiss,'Политика обработки данных'),...text(
      'Действует с '+owner.since+'. Оператор: '+who+'. Сайт: cyberobarg.ru.',
      '# Коротко','Без аккаунта сайт ничего о тебе не получает: имя и прогресс лежат в твоём браузере. С аккаунтом прогресс хранится ещё и на сервере, чтобы ты мог продолжить с другого устройства.',
      '# Что хранится в аккаунте',kept.concat(deals),'При входе заказ не создаётся.',
      '# Чего мы не храним','Почту, логин, телефон, фотографию и пароль Яндекса. Ключ, который Яндекс выдаёт при входе, используется один раз и не записывается. Адрес в сети (IP) нужен, чтобы остановить поток ложных входов: в аккаунт и в базу он не записывается. Номер карты сайт не видит.',
      '# Зачем и на каком основании','С твоего согласия сохраняем прогресс для продолжения учёбы на другом устройстве. Заказ нужен для исполнения договора, чтобы открыть курс, оформить возврат и учесть оплату. Рекламы и рассылок нет.',
      '# Оплата','Для оплаты платёжный сервис получает номер заказа, идентификаторы продукта и попытки оплаты, сумму, валюту и описание. Мы проверяем у сервиса состояние платежа и возврата. На сайте не нужно вводить данные банковской карты.',
      '# Где и сколько','Аккаунт без заказов можно удалить самостоятельно. После трёх лет без посещений такой аккаунт удаляется автоматически. Если есть хотя бы один заказ, даже отменённый, автоматическое удаление недоступно. Для удаления обратись в поддержку.',
      '# Файлы cookie','Временный вход действует до закрытия браузера, максимум 12 часов. Если выбрать «Запомнить вход», срок продлевается до 90 дней. Во время входа нужна ещё одна временная запись. Счётчиков посещений и рекламы нет.',
      '# Твои права','Узнать, что о тебе хранится, исправить это, отозвать согласие и удалить данные. Быстрее всего в «Моём прогрессе», строка «Аккаунт». Или напиши на '+owner.email+', ответ придёт в течение десяти рабочих дней. Жалобу можно подать в Роскомнадзор.'))
  }
  function Consent({dismiss}={}){
    if(owner.testers)return h(PilotPolicy,{title:'Согласие на обработку данных',dismiss})
    if(demoMode)return h(TrialPolicy,{title:'Согласие на обработку данных',dismiss})
    return h('section',{className:'ac-page ac-text'},back(dismiss),heading(dismiss,'Согласие на обработку данных'),...text(
      'Я свободно, своей волей и в своём интересе даю согласие оператору ('+who+') на обработку моих персональных данных на сайте cyberobarg.ru.',
      '# Какие данные',kept,'# Для чего','Завести аккаунт, хранить мой прогресс в обучении и показывать его на устройствах, где я вошёл.',
      '# Что с ними делают','Записывают, хранят, обновляют, читают, копируют в резерв и удаляют. Для входа через Яндекс ID используем сервис Яндекса.',
      '# Срок','Пока существует аккаунт. Согласие можно отозвать в любой момент: удалить аккаунт в «Моём прогрессе» или написать на '+owner.email+'. Если есть заказ, для удаления нужно обратиться в поддержку.'))
  }
  return {on,checkout:!!owner.checkout,testers:!!owner.testers,registration,tester,returned:!!returned,mail:owner.email,ProfileScope,Door,Identity,Saved,Status,Settings,SignIn,Privacy,Consent,use}
}
