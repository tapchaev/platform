// Sign-in, the state of saving and the way out. Without accounts the Cabinet keeps its file.
function createAccountUI(React,account,owner,amount){
  const h=React.createElement,on=owner.accounts&&!!account
  const div=(className,...children)=>h('div',{className},...children)
  const demoMode=!!owner.demoMail&&location.hostname==='127.0.0.1'
  function continuation(){
    const next=new URLSearchParams(location.hash.split('?')[1]).get('next')
    return /^\/(?:[a-z]+(?:\/\d{1,2})?)?$/.test(next||'')?next:'/profile'
  }
  function returnTo(page){
    const next=continuation()
    return '#/'+page+(next==='/profile'?'':'?next='+next)
  }
  const returned=on&&location.hash.match(/[?&]account=(in|expired|cancelled|failed|busy|consent)$/)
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
  const said={in:'Ты в аккаунте. Прогресс сохраняется сам.',expired:'Вход занял больше десяти минут. Начни его ещё раз.',cancelled:'Вход отменён. Прогресс в этом браузере на месте.',
    consent:'Текст согласия изменился. Прочитай его ещё раз перед входом.',
    failed:'Яндекс не ответил. Попробуй ещё раз через минуту, прогресс на месте.',busy:'Слишком много попыток входа. Подожди десять минут.'}
  function use(wanted){
    React.useEffect(()=>{if(on)account.open(wanted)},[])
    return React.useSyncExternalStore(on?account.listen:()=>()=>{},on?account.get:()=>none)
  }
  const none={now:'off'}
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
          h('button',{type:'button',className:'tr-calm',onClick:()=>account.settle(false)},'Не переносить'))),
      shown&&h('p',{className:'carry-note',role:'status'},said[note],note!=='in'&&h('button',{type:'button',className:'tr-quiet',onClick:()=>tell('')},'Понятно')))
  }
  // One quiet line under the result of a lesson.
  function Saved(){
    const state=use(true),here=schoolPath.saved()
    if(state.now==='in')return account.saved()?'Результат сохранён в аккаунте.':'Результат пока в браузере. Сохраняем в аккаунте.'
    if(state.now==='late')return 'Результат пока в браузере. Повторим сохранение автоматически.'
    if(!here)return 'Браузер не даёт сохранить результат. Он пропадёт, когда закроешь страницу.'
    if(state.now==='out')return h(React.Fragment,null,'Результат сохранён в этом браузере. ',h('a',{href:'#/account?next='+location.hash.slice(1).split('?')[0]},'Войти, чтобы продолжить на любом устройстве'))
    // Safari drops a site's data after a week of browsing without a visit to it.
    if(/^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent))return h(React.Fragment,null,'Результат сохранён в этом браузере. Safari может стереть его, если не заходить неделю. ',h('a',{href:'#/profile'},'Сохранить файл прогресса'))
    return 'Результат сохранён в этом браузере.'
  }
  // The first line of the Cabinet: where the progress is, and the way in or out.
  function Status(){
    const state=use(true),[step,go]=React.useState('')
    const inside=['in','late'].includes(state.now),{search}=yn()
    // «Выйти» of the header leads here, where the same question is asked.
    React.useEffect(()=>{if(/[?&]leave=1\b/.test(search))go('ask')},[search])
    const stay=()=>{go('');if(search)location.replace('#/profile')}
    const text=state.full?'Недостаточно места в браузере. Освободи место и обнови страницу.':
      state.now==='in'&&!account.saved()?'Прогресс пока в браузере. Сохраняем в аккаунте':
      state.now==='in'?'Прогресс сохранён в аккаунте'+(state.changed?', '+when(state.changed):''):
      state.now==='late'?'Прогресс пока в браузере. Повторим сохранение автоматически':
      !schoolPath.saved()||!viewSettings.stored()?'Браузер не даёт сохранить прогресс. Он пропадёт, когда закроешь страницу':
      state.lost?'Вход закончился. Войди снова, чтобы продолжить':'Прогресс только в этом браузере'
    async function leave(anyway,everywhere=false){
      go('leaving')
      if(!await account.leave(anyway,everywhere))go('stuck')
    }
    return h(React.Fragment,null,
      h('p',{className:'ac-state','data-now':state.now,role:'status'},text),
      owner.checkout&&!step&&h('a',{className:'tr-calm',href:'/#/order'},inside?'Мой заказ':'Условия предзаказа'),
      state.now==='out'&&h('a',{className:'tr-calm',href:'#/account'},'Войти и сохранить'),
      inside&&!step&&h('button',{type:'button',className:'tr-calm',onClick:()=>go('ask')},'Выйти'),
      inside&&!!step&&h('div',{className:'tr-found',role:'group','aria-label':'Выход'},
        h('p',null,h('b',null,step==='stuck'?'Последние шаги ещё не в аккаунте.':'Выйти из аккаунта?')),
        h('p',null,step==='stuck'?'Проверь связь. Выход требует ответа сервера. Если выйти без сохранения, последние шаги пропадут.':'Прогресс останется в аккаунте. Из этого браузера уберём имя и уроки.'),
        div('tr-move-act',h('button',{type:'button',className:'tr-calm'+(step==='stuck'?' tr-erase':''),disabled:step==='leaving',onClick:()=>leave(step==='stuck')},step==='stuck'?'Выйти и потерять':step==='leaving'?'Сохраняю…':'Выйти'),
          h('button',{type:'button',className:'tr-calm',disabled:step==='leaving',onClick:()=>leave(step==='stuck',true)},'Выйти на всех устройствах'),
          h('button',{type:'button',className:'tr-quiet',disabled:step==='leaving',onClick:stay},'Остаться'))))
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
    return h(React.Fragment,null,owner.emailLogin&&state.now==='in'&&h(LinkEmail),h(strictUI.Row,{name:'Аккаунт',act:'Удалить'},
      h('p',null,h('b',null,'Удалить аккаунт и прогресс?')),
      h('p',null,'Если есть заказ, для удаления напиши в поддержку. Удалённый аккаунт восстановить нельзя. Если ты не перенёс гостевой прогресс, после удаления он вернётся в браузер.'),
      div('tr-move-act',h('button',{type:'button',className:'tr-calm tr-erase',disabled:busy,onClick:remove},'Удалить')),
      failed&&h('p',{role:'alert'},failed)))
  }
  function usePolicy(){
    const [policy,setPolicy]=React.useState(undefined)
    React.useEffect(()=>{
      if(!on)return
      let active=true
      fetch('/api/consent',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject())
        .then(value=>{if(active)setPolicy(value?.digest?value:false)}).catch(()=>{if(active)setPolicy(false)})
      return ()=>{active=false}
    },[])
    return policy
  }
  function LinkEmail(){
    const policy=usePolicy(),[me,setMe]=React.useState(),[agreed,agree]=React.useState(false),box=React.useRef(null)
    React.useEffect(()=>{
      let active=true
      fetch('/api/me',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(user=>{
        const local=JSON.parse(localStorage.getItem('cyborg.account.v1')||'null')
        if(active)setMe(user.in&&user.profile&&local?.profile===user.profile?user:false)
      }).catch(()=>{if(active)setMe(false)})
      return ()=>{active=false}
    },[])
    return h(strictUI.Row,{name:'Вход по почте',act:me?.emailLinked?'Проверить':'Привязать'},
      me?.emailLinked?h('p',{role:'status'},'Почта привязана. Для входа с другого устройства запроси код на ту же почту.'):
      me===false||policy===false?h('p',{role:'alert'},'Обнови страницу и проверь, что ты в своём аккаунте.'):
      !me||!policy?h('p',{role:'status'},'Проверяем профиль…'):
      h(React.Fragment,null,
        h('p',null,'Добавь второй способ входа в этот аккаунт. Прогресс и заказы останутся на месте.'),
        h('p',null,policy.text),
        h('label',{className:'cb-check'},h('input',{type:'checkbox',className:'ac-mail-consent',ref:box,checked:agreed,onChange:e=>agree(e.target.checked)}),'Даю согласие на обработку данных'),
        h(MailForm,{profile:me.profile,policy,allowed:()=>{if(!agreed)box.current.focus();return agreed},
          done:()=>setMe({...me,emailLinked:true})})))
  }
  function MailForm({profile,policy,allowed,remember=false,lock,done}){
    const link=!!profile,demo=demoMode
    const [email,address]=React.useState(''),[code,digits]=React.useState(''),[sent,issue]=React.useState(null)
    const [busy,wait]=React.useState(false),[error,warn]=React.useState(''),[left,count]=React.useState(0)
    const field=React.useRef(null),until=React.useRef(0)
    React.useEffect(()=>{
      if(!left)return
      const timer=setTimeout(()=>count(Math.max(0,Math.ceil((until.current-Date.now())/1000))),1000)
      return ()=>clearTimeout(timer)
    },[left])
    React.useEffect(()=>{if(sent)field.current.focus()},[sent])
    function uncertain(){
      // A lost response can follow a successful, single-use verification.
      if(link)return warn('Обнови страницу и проверь привязку в «Моём прогрессе». Если почта не привязана, через минуту запроси новый код.')
      return warn('Обнови страницу и проверь, вошёл ли ты в аккаунт. Если вход не выполнен, через минуту запроси новый код.')
    }
    async function submit(verify){
      if(busy)return
      if(!allowed()){warn(link?'Сначала подтверди согласие на обработку данных.':'');return}
      const destination=email.trim()
      if(demo&&!/^[^@\s]+@example\.test$/i.test(destination))return warn('На стенде укажи адрес вида learner@example.test.')
      wait(true);warn('');lock?.(true)
      let keep=!!sent
      try{
        const r=await fetch('/api/email/'+(verify?'verify':'start'),{method:'POST',cache:'no-store',
          headers:{'Content-Type':'application/json',...(link?{'X-Profile':profile}:{})},
          body:JSON.stringify(verify?{code}:{email:destination,consent:policy.version,digest:policy.digest,remember,link}),
          signal:AbortSignal.timeout(15000)})
        if(!r.ok){
          if(verify)digits('')
          if(verify&&r.status>=500)return uncertain()
          return warn(({400:verify?'Код неверный или устарел. Проверь шесть цифр или запроси новый код.':'Проверь адрес почты.',
            403:link?'Войди через Яндекс ID заново и подтверди привязку в течение 15 минут.':'Обнови страницу и подтверди согласие ещё раз.',404:'Вход по почте сейчас недоступен. Попробуй позже.',409:link?'Этот адрес или профиль уже связан с другой учётной записью. Войди прежним способом и проверь «Мой прогресс».':'В этом браузере уже есть открытый профиль. Обнови страницу и проверь «Мой прогресс».',
            429:'Слишком много попыток. Подожди и попробуй позже.',503:'Вход по почте временно недоступен.'})[r.status]||'Проверь соединение и попробуй ещё раз.')
        }
        const data=await r.json()
        if(!data.ok||verify&&data.linked!==link)throw Error('response')
        if(verify){done();return}
        keep=true;until.current=Date.now()+60000;count(60);digits('')
        issue({destination,demoCode:demo&&/^\d{6}$/.test(data.demoCode)?data.demoCode:''})
      }catch{if(verify)uncertain();else warn('Не удалось получить ответ. Проверь связь и повтори попытку через минуту.')}
      finally{wait(false);lock?.(keep)}
    }
    return h('form',{className:'ac-mail',onSubmit:e=>{e.preventDefault();submit(!!sent)}},
      !link&&!sent&&h('p',null,'Раньше входил через Яндекс ID? Войди так же и привяжи почту в «Моём прогрессе». Иначе для этого адреса появится отдельный профиль без твоих уроков и заказов.'),
      !sent&&h('label',{htmlFor:'ac-email'},link?'Электронная почта':'Или войди по почте'),
      !sent&&h('input',{id:'ac-email',type:'email',autoComplete:'email',autoCapitalize:'none',spellCheck:false,required:true,
        maxLength:254,value:email,readOnly:busy,onChange:e=>{address(e.target.value);warn('')},'aria-describedby':'ac-help'}),
      !sent&&h('p',{id:'ac-help'},demo?'Тестовый адрес — learner@example.test. Код появится здесь, письмо не уйдёт.':
        'Пришлём одноразовый код. В базе аккаунтов хранится только отпечаток адреса.'),
      sent&&h('p',{role:'status'},demo?'Проверка без отправки письма. ':'Код отправлен на '+sent.destination+'. ',
        sent.demoCode&&h('output',null,sent.demoCode),' Срок действия — 5 минут.'),
      sent&&h('label',{htmlFor:'ac-code'},'Код из шести цифр'),
      sent&&h('input',{id:'ac-code',ref:field,autoComplete:'one-time-code',inputMode:'numeric',pattern:'[0-9]{6}',required:true,
        readOnly:busy,value:code,onChange:e=>{digits(e.target.value.replace(/\D/g,'').slice(0,6));warn('')}}),
      error&&h('p',{role:'alert'},error),
      h('button',{className:'tr-calm',type:'submit',disabled:busy},busy?'Подожди…':sent?link?'Привязать почту':'Войти по коду':'Получить код'),
      sent&&h('button',{className:'tr-quiet',type:'button',disabled:busy||!!left,onClick:()=>submit(false)},left?'Повтор через '+left+' с':'Получить новый код'),
      sent&&h('button',{className:'tr-quiet',type:'button',disabled:busy,onClick:()=>{issue(null);lock?.(false);digits('');warn('');requestAnimationFrame(()=>document.getElementById('ac-email')?.focus())}},link?'Изменить адрес':'Изменить способ входа'))
  }
  // A page of its own: one decision, and the consent is a separate act.
  function SignIn(){
    const state=use(true),[agreed,agree]=React.useState(false),[miss,say]=React.useState(false),box=React.useRef(null)
    const policy=usePolicy(),[remember,setRemember]=React.useState(false),[challenge,lock]=React.useState(false)
    const next=continuation()
    const inside=['in','late'].includes(state.now)
    if(!on||state.now==='off'||inside)return h('section',{className:'ac-page'},h('h1',null,inside?'Ты уже в аккаунте':'Вход сейчас недоступен'),
      h('p',{className:'tr-lead'},inside?'Прогресс сохраняется сам.':'Прогресс в этом браузере на месте, учиться можно без входа.'),h('a',{className:'tr-go',href:'#/'},'Учиться'))
    return h('section',{className:'ac-page'},
      h('h1',null,'Продолжай с любого устройства'),
      h('p',{className:'tr-lead'},'Войди один раз здесь и один раз на другом устройстве. Гостевой прогресс можно перенести по желанию.'),
      demoMode?h('p',{className:'ac-small'},'Локальная проверка. У кнопки Яндекс ID один общий тестовый профиль для всех браузеров. Для отдельного профиля используй вымышленную почту.'):
      h('ul',{className:'tr-works'},h('li',null,'Сохраняем прогресс и имя, которым ты назовёшься в курсе'),h('li',null,'Не получаем от Яндекса почту, телефон и пароль'),h('li',null,'Аккаунт без заказов можно удалить в Кабинете. Если есть заказ, обратись в поддержку.')),
      policy&&h('p',null,policy.text),
      h('label',{className:'ac-agree'},h('input',{type:'checkbox',ref:box,checked:agreed,'aria-invalid':miss||undefined,'aria-describedby':miss?'ac-miss':undefined,onChange:e=>{agree(e.target.checked);say(false)}}),
        h('span',null,'Мне есть 14 лет, и я даю ',h('a',{href:returnTo('consent')},'согласие на обработку данных'))),
      miss&&h('p',{id:'ac-miss',role:'alert',className:'nt-miss'},'Сначала поставь галочку: без согласия аккаунт завести нельзя.'),
      policy===false?h('p',{role:'alert'},'Не удалось загрузить согласие. Обнови страницу или продолжай без входа.'):
        policy===undefined?h('p',{role:'status'},'Загружаем условия входа…'):
        h('form',{method:'post',action:account.href(next),onSubmit:e=>{
          if(!agreed){e.preventDefault();say(true);box.current.focus();return}
          try{
            if(/^\/lesson\/\d{1,2}$/.test(next))sessionStorage.setItem(returnKey,next)
            else sessionStorage.removeItem(returnKey)
          }catch{}
        }},
          h('input',{type:'hidden',name:'consent',value:policy.version}),
          h('input',{type:'hidden',name:'digest',value:policy.digest}),
          h('label',{className:'ac-agree'},h('input',{type:'checkbox',name:'remember',value:'yes',checked:remember,disabled:challenge,onChange:e=>setRemember(e.target.checked)}),
            h('span',null,'Запомнить вход на 90 дней с продлением. Без галочки вход действует до закрытия браузера, максимум 12 часов.')),
          h('button',{className:'ac-yandex',type:'submit',disabled:challenge},h('i',{'aria-hidden':true},'Я'),'Войти с Яндекс ID')),
      owner.emailLogin&&policy&&h(MailForm,{policy,remember,lock,allowed:()=>{
        if(!agreed){say(true);box.current.focus()}
        return agreed
      },done:()=>{
        history.replaceState(history.state,'','#'+next+'?account=in')
        location.reload()
      }}),
      h('p',{className:'ac-small'},h('a',{href:returnTo('privacy')},'Политика обработки данных'),' · ',h('a',{href:'#/profile'},'Продолжить без входа')))
  }
  const text=(...rows)=>rows.map((row,i)=>Array.isArray(row)?h('ul',{key:i},row.map(x=>h('li',{key:x},x))):row.startsWith('# ')?h('h2',{key:i},row.slice(2)):h('p',{key:i},row))
  const kept=[owner.emailLogin?'номер ученика по отпечатку идентификатора Яндекса или адреса почты':'номер ученика: необратимый отпечаток идентификатора, который Яндекс выдаёт только для этого сайта','имя, которое ты вводишь в курсе, если вводишь','прогресс: пройденные уроки, ответы на вопросы, результаты проверок и время этих событий','технические отметки входа: отпечаток сессии и срок её действия']
  if(owner.emailLogin)kept.push('отпечаток адреса, если ты выбрал вход по почте. Для отправки кода адрес передаётся почтовой службе. Сам адрес в базе аккаунтов не хранится')
  const deals=['отметка «Занять цену» и её дата, если ты её поставишь','покупка, если ты купишь курс: номер заказа, сумма, даты оплаты и возврата']
  const back=()=>h('a',{className:'co-back',href:returnTo('account')},'← Вход')
  function trialPolicy(title){
    return h('section',{className:'ac-page ac-text'},back(),h('h1',null,title),...text(
      'Это локальный стенд. Используй вымышленное имя и адрес вида learner@example.test. Настоящие данные здесь не нужны.',
      'У всех браузеров один общий пробный профиль Яндекс ID. Для другого профиля нужен отдельный вымышленный адрес. Код показываем на экране.',
      'Проверяем вход, сохранение уроков и заказ. Профили, согласия и заказы остаются в памяти сервера до его остановки. Прогресс и настройки в браузере могут сохраниться дольше.',
      'Писем и запросов в Яндекс или банк нет. Деньги не списываются.'))
  }
  const who=owner.name+', физическое лицо, адрес для обращений: '+owner.email
  function Privacy(){
    if(demoMode)return trialPolicy('Политика обработки данных')
    if(!on)return h('section',{className:'ac-page ac-text'},h('h1',null,'Что с твоими данными'),...text(
      'Аккаунтов на сайте пока нет. Имя и прогресс лежат только в твоём браузере, на сервер они не уходят.',
      'Счётчиков посещений и рекламы тоже нет.',
      'Прогресс можно сохранить в файл или стереть. И то и другое делается в Кабинете.','Вопросы о данных: '+owner.email),h('a',{className:'tr-go',href:'#/profile'},'Открыть Кабинет'))
    return h('section',{className:'ac-page ac-text'},back(),h('h1',null,'Политика обработки данных'),...text(
      'Действует с '+owner.since+'. Оператор: '+who+'. Сайт: cyberobarg.ru.',
      '# Коротко','Без аккаунта сайт ничего о тебе не получает: имя и прогресс лежат в твоём браузере. С аккаунтом прогресс хранится ещё и на сервере, чтобы ты мог продолжить с другого устройства.',
      '# Что хранится в аккаунте',kept.concat(deals),'Последние две строки появятся, когда откроются предзапись и продажи, и только если ты сам нажмёшь кнопку.',
      '# Чего мы не храним','Почту, логин, телефон, фотографию и пароль Яндекса. Ключ, который Яндекс выдаёт при входе, используется один раз и не записывается. Адрес в сети (IP) нужен, чтобы остановить поток ложных входов: в аккаунт и в базу он не записывается. Номер карты сайт не видит.',
      '# Зачем и на каком основании','Прогресс храним, чтобы открывать его там, где ты вошёл, отметку «Занять цену» — чтобы продать курс по этой цене. Основание: твоё согласие. Запись о покупке нужна, чтобы открыть курс, вернуть деньги и отчитаться о продаже. Основание: договор с тобой и закон. Рекламы и рассылок нет.',
      '# Оплата','Платёж пройдёт на странице платёжного сервиса. Карту и почту для чека ты вводишь там, сервис отвечает за них сам. Мы передаём ему только номер заказа, сумму и название курса, а получаем ответ, что заказ оплачен. Если в ответе придёт почта для чека, мы её не записываем.',
      '# Где и сколько','Аккаунт без заказов можно удалить самостоятельно. После трёх лет без посещений такой аккаунт удаляется автоматически. Если есть хотя бы один заказ, даже отменённый, автоматическое удаление недоступно. Для удаления обратись в поддержку.',
      '# Файлы cookie','Временный вход действует до закрытия браузера, максимум 12 часов. Если выбрать «Запомнить вход», срок продлевается до 90 дней. Во время входа нужна ещё одна временная запись. Счётчиков посещений и рекламы нет.',
      '# Твои права','Узнать, что о тебе хранится, исправить это, отозвать согласие и удалить данные. Быстрее всего в «Моём прогрессе», строка «Аккаунт». Или напиши на '+owner.email+', ответ придёт в течение десяти рабочих дней. Жалобу можно подать в Роскомнадзор.'))
  }
  function Consent(){
    if(demoMode)return trialPolicy('Согласие на обработку данных')
    return h('section',{className:'ac-page ac-text'},back(),h('h1',null,'Согласие на обработку данных'),...text(
      'Я свободно, своей волей и в своём интересе даю согласие оператору ('+who+') на обработку моих персональных данных на сайте cyberobarg.ru.',
      '# Какие данные',kept.concat(deals[0]),'# Для чего','Завести аккаунт, хранить мой прогресс в обучении и показывать его на устройствах, где я вошёл, запомнить за мной цену курса, если я об этом попрошу.',
      '# Что с ними делают','Записывают, хранят, обновляют, читают, копируют в резерв и удаляют. Для входа через Яндекс ID используем сервис Яндекса.',
      '# Срок','Пока существует аккаунт. Согласие можно отозвать в любой момент: удалить аккаунт в «Моём прогрессе» или написать на '+owner.email+'. Если есть заказ, для удаления нужно обратиться в поддержку.'))
  }
  return {on,checkout:!!owner.checkout,returned:!!returned,mail:owner.email,Door,Saved,Status,Settings,SignIn,Privacy,Consent,use}
}
