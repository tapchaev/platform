// Sign-in, the state of saving and the way out. Without accounts the Cabinet keeps its file.
function createAccountUI(React,account,owner,amount){
  const h=React.createElement,on=owner.accounts&&!!account
  const div=(className,...children)=>h('div',{className},...children)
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
      if(!await account.forget()){wait(false);fail('Удаление не подтверждено. Проверь связь и войди снова. Если есть заказ, обратись в поддержку.')}
    }
    return h(strictUI.Row,{name:'Аккаунт',act:'Удалить'},
      h('p',null,h('b',null,'Удалить аккаунт и всё, что в нём сохранено?')),
      h('p',null,'Вернуть его будет нельзя. Если ты не перенёс гостевой прогресс, после удаления он вернётся в браузер.'),
      div('tr-move-act',h('button',{type:'button',className:'tr-calm tr-erase',disabled:busy,onClick:remove},'Удалить')),
      failed&&h('p',{role:'alert'},failed))
  }
  // A page of its own: one decision, and the consent is a separate act.
  function SignIn(){
    const state=use(true),[agreed,agree]=React.useState(false),[miss,say]=React.useState(false),box=React.useRef(null)
    const [policy,setPolicy]=React.useState(undefined)
    React.useEffect(()=>{
      if(!on)return
      let active=true
      fetch('/api/consent',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject())
        .then(value=>{if(active)setPolicy(value?.digest?value:false)}).catch(()=>{if(active)setPolicy(false)})
      return ()=>{active=false}
    },[])
    const next=new URLSearchParams(location.hash.split('?')[1]).get('next')||'/profile'
    const inside=['in','late'].includes(state.now)
    if(!on||state.now==='off'||inside)return h('section',{className:'ac-page'},h('h1',null,inside?'Ты уже в аккаунте':'Вход сейчас недоступен'),
      h('p',{className:'tr-lead'},inside?'Прогресс сохраняется сам.':'Прогресс в этом браузере на месте, учиться можно без входа.'),h('a',{className:'tr-go',href:'#/'},'Учиться'))
    return h('section',{className:'ac-page'},
      h('h1',null,'Продолжай с любого устройства'),
      h('p',{className:'tr-lead'},'Войди один раз здесь и один раз на другом устройстве. Гостевой прогресс можно перенести по желанию.'),
      h('ul',{className:'tr-works'},h('li',null,'Сохраняем прогресс и имя, которым ты назовёшься в курсе'),h('li',null,'Не получаем от Яндекса почту, телефон и пароль'),h('li',null,'Аккаунт без заказов можно удалить в Кабинете. Если есть заказ, обратись в поддержку.')),
      policy&&h('p',null,policy.text),
      h('label',{className:'ac-agree'},h('input',{type:'checkbox',ref:box,checked:agreed,'aria-invalid':miss||undefined,'aria-describedby':miss?'ac-miss':undefined,onChange:e=>{agree(e.target.checked);say(false)}}),
        h('span',null,'Мне есть 14 лет, и я даю ',h('a',{href:'#/consent'},'согласие на обработку данных'))),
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
          h('label',{className:'ac-agree'},h('input',{type:'checkbox',name:'remember',value:'yes'}),
            h('span',null,'Запомнить вход на 90 дней с продлением. Без галочки вход действует до закрытия браузера, максимум 12 часов.')),
          h('button',{className:'ac-yandex',type:'submit'},h('i',{'aria-hidden':true},'Я'),'Войти с Яндекс ID')),
      h('p',{className:'ac-small'},h('a',{href:'#/privacy'},'Политика обработки данных'),' · ',h('a',{href:'#/profile'},'Продолжить без входа')))
  }
  const text=(...rows)=>rows.map((row,i)=>Array.isArray(row)?h('ul',{key:i},row.map(x=>h('li',{key:x},x))):row.startsWith('# ')?h('h2',{key:i},row.slice(2)):h('p',{key:i},row))
  const kept=['номер ученика: необратимый отпечаток идентификатора, который Яндекс выдаёт только для этого сайта','имя, которое ты вводишь в курсе, если вводишь','прогресс: пройденные уроки, ответы на вопросы, результаты проверок и время этих событий','технические отметки входа: отпечаток сессии и срок её действия']
  // Nothing of this exists before the student's own click, the documents name it in advance.
  const deals=['отметка «Занять цену» и её дата, если ты её поставишь','покупка, если ты купишь курс: номер заказа, сумма, даты оплаты и возврата']
  const back=h('a',{className:'co-back',href:'#/account'},'← Вход')
  const who=owner.name+', физическое лицо, адрес для обращений: '+owner.email
  function Privacy(){
    if(!on)return h('section',{className:'ac-page ac-text'},h('h1',null,'Что с твоими данными'),...text(
      'Аккаунтов на сайте пока нет. Имя и прогресс лежат только в твоём браузере, на сервер они не уходят.',
      'Счётчиков посещений и рекламы тоже нет.',
      'Прогресс можно сохранить в файл или стереть. И то и другое делается в Кабинете.','Вопросы о данных: '+owner.email),h('a',{className:'tr-go',href:'#/profile'},'Открыть Кабинет'))
    return h('section',{className:'ac-page ac-text'},back,h('h1',null,'Политика обработки данных'),...text(
      'Действует с '+owner.since+'. Оператор: '+who+'. Сайт: cyberobarg.ru.',
      '# Коротко','Без аккаунта сайт ничего о тебе не получает: имя и прогресс лежат в твоём браузере. С аккаунтом прогресс хранится ещё и на сервере, чтобы ты мог продолжить с другого устройства.',
      '# Что хранится в аккаунте',kept.concat(deals),'Последние две строки появятся, когда откроются предзапись и продажи, и только если ты сам нажмёшь кнопку.',
      '# Чего мы не храним','Почту, логин, телефон, фотографию и пароль Яндекса. Ключ, который Яндекс выдаёт при входе, используется один раз и не записывается. Адрес в сети (IP) нужен, чтобы остановить поток ложных входов: в аккаунт и в базу он не записывается. Номер карты сайт не видит.',
      '# Зачем и на каком основании','Прогресс храним, чтобы открывать его там, где ты вошёл, отметку «Занять цену» — чтобы продать курс по этой цене. Основание: твоё согласие. Запись о покупке нужна, чтобы открыть курс, вернуть деньги и отчитаться о продаже. Основание: договор с тобой и закон. Рекламы и рассылок нет.',
      '# Оплата','Платёж пройдёт на странице платёжного сервиса. Карту и почту для чека ты вводишь там, сервис отвечает за них сам. Мы передаём ему только номер заказа, сумму и название курса, а получаем ответ, что заказ оплачен. Если в ответе придёт почта для чека, мы её не записываем.',
      '# Где и сколько','На сервере в России, у хостинга Timeweb. Аккаунт хранится, пока ты его не удалишь. Если в него не входить три года, он удаляется. Запись о покупке остаётся и после удаления аккаунта, без имени и прогресса: пока действует доступ и ещё три года, это срок для споров по закону. В резервных копиях удалённые данные исчезают в течение 30 дней.',
      '# Файлы cookie','Одна запись нужна, чтобы ты оставался в аккаунте 90 дней, вторая живёт десять минут во время входа. Счётчиков посещений и рекламы нет.',
      '# Твои права','Узнать, что о тебе хранится, исправить это, отозвать согласие и удалить данные. Быстрее всего в «Моём прогрессе», строка «Аккаунт». Или напиши на '+owner.email+', ответ придёт в течение десяти рабочих дней. Жалобу можно подать в Роскомнадзор.'))
  }
  function Consent(){
    return h('section',{className:'ac-page ac-text'},back,h('h1',null,'Согласие на обработку данных'),...text(
      'Я свободно, своей волей и в своём интересе даю согласие оператору ('+who+') на обработку моих персональных данных на сайте cyberobarg.ru.',
      '# Какие данные',kept.concat(deals[0]),'# Для чего','Завести аккаунт, хранить мой прогресс в обучении и показывать его на устройствах, где я вошёл, запомнить за мной цену курса, если я об этом попрошу.',
      '# Что с ними делают','Записывают, хранят, обновляют, читают, копируют в резерв и удаляют. С помощью программ, без передачи другим людям. Хранятся данные на сервере хостинга Timeweb в России.',
      '# Срок','Пока существует аккаунт. Согласие можно отозвать в любой момент: удалить аккаунт в «Моём прогрессе» или написать на '+owner.email+'. После отзыва данные удаляются, в резервных копиях в течение 30 дней.'))
  }
  return {on,returned:!!returned,mail:owner.email,Door,Saved,Status,Settings,SignIn,Privacy,Consent,use}
}
