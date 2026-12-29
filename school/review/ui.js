function createReviewUI(React,path,history,cards,book,story,lpic,firstExamLesson){
  const LpicSession=createLpicUI(React,path,story,lpic,firstExamLesson)
  const h=React.createElement
  const cls=className=>({className})
  const div=(name,...children)=>h('div',cls(name),...children)
  const small=text=>h('small',null,text)
  const link=(href,text,className='sp-text')=>h('a',{href,className},text)
  const route=mode=>courseNavigation.review(mode)
  // Networking cards name their lesson 'net-3', application cards 'app-3', Linux cards use a numeric ID.
  const lesson=id=>typeof id==='string'?'#/'+id.replace('-','/'):'#/lesson/'+id
  const lessonName=card=>card.net?'Сети, урок '+card.net:card.app?'Своё приложение, урок '+card.app:'Урок '+path.number(card.lesson)
  const artwork=card=>card.art?{id:card.art}:card
  const sample=['cmd-1','case-12','cmd-38'].map(id=>cards.find(c=>c.id===id))
  const date=time=>new Date(time).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  const forms=new Intl.PluralRules('ru')
  function amount(n,one,few,many){
    return n+' '+({one,few}[forms.select(n)]||many)
  }
  const cardCount=n=>amount(n,'карточка','карточки','карточек')
  const icons={
    today:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M9 15l2 2 4-4',
    all:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    interview:'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 9h8m-8 4h5',
    lpic1:'m12 3 10 5-10 5L2 8zM6 10v6q6 5 12 0v-6m4-2v7',
    demo:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM10 8l6 4-6 4z',
    lesson:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
    down:'m6 9 6 6 6-6',check:'m5 12 4 4L19 6'
  }
  const icon=name=>h('svg',{'aria-hidden':true,width:20,height:20,viewBox:'0 0 24 24',fill:'none',
    stroke:'currentColor',strokeWidth:1.75,strokeLinecap:'round',strokeLinejoin:'round'},h('path',{d:icons[name]}))
  function todayOption({due,today,next}){
    if(today.length)return {id:'',title:'Повторить сегодня',count:cardCount(today.length)}
    if(due.length)return {id:'',title:'Сегодня',count:'Норма выполнена'}
    if(next&&new Date(next).toDateString()===new Date().toDateString()){
      const time=new Date(next).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
      return {id:'',title:'Повторить сегодня',count:'в '+time}
    }
    return {id:'',title:'Сегодня',count:'Всё повторено'}
  }
  function Modes({mode,options,onChoose}){
    const [open,setOpen]=React.useState(false)
    const root=React.useRef(null),trigger=React.useRef(null)
    const active=options.find(o=>o.id===mode)
    function close(){
      setOpen(false)
      trigger.current.focus({preventScroll:true})
    }
    React.useEffect(()=>{
      if(!open)return
      function dismiss(e){if(!root.current?.contains(e.target))setOpen(false)}
      document.addEventListener('pointerdown',dismiss)
      document.addEventListener('focusin',dismiss)
      return ()=>{
        document.removeEventListener('pointerdown',dismiss)
        document.removeEventListener('focusin',dismiss)
      }
    },[open])
    function keys(e){
      if(!open)return
      if(e.key==='Escape'){e.preventDefault();close();return}
      const links=Array.from(root.current.querySelectorAll('a'))
      const i=links.indexOf(e.target)
      const n=links.length
      const next={Home:0,End:n-1,ArrowDown:(i+1)%n,ArrowUp:i<=0?n-1:i-1}[e.key]
      if(Number.isInteger(next)){e.preventDefault();links[next].focus()}
    }
    function label(o,current=false){
      return h(React.Fragment,null,icon(o.lesson?'lesson':o.id||'today'),
        h('span',{className:'rv-mode-name'},o.title),
        h('span',{className:'rv-mode-count','aria-live':current?'polite':undefined},o.count))
    }
    if(options.length===1)return div('rv-demo-label',active.title+' · '+active.count)
    function row(o){
      return h('a',{key:o.id,href:route(o.id),'aria-current':o===active?'page':undefined,onClick:()=>{close();onChoose()}},
        label(o),o===active&&icon('check'))
    }
    const daily=options.filter(o=>!o.id||o.lesson)
    const free=options.filter(o=>o.id&&!o.lesson)
    return h('div',{ref:root,className:'rv-modes',role:'navigation','aria-label':'Режимы повторения',onKeyDown:keys},
      h('button',{ref:trigger,type:'button','aria-controls':'rv-choices','aria-expanded':open,onClick:()=>setOpen(!open)},
        label(active,true),icon('down')),
      h('div',{id:'rv-choices',className:'rv-choices',hidden:!open},
        ...daily.map(row),daily.length>0&&div('rv-mode-divider','Свободная тренировка'),...free.map(row)))
  }
  function useRefresh(next){
    const [revision,update]=React.useReducer(n=>n+1,0)
    React.useEffect(()=>{
      const refresh=e=>{if(!e.key||e.key.startsWith(book.prefix)||e.key.startsWith(lpic.prefix)||e.key==='cyborg.linux.path.v1'||e.key===netUI.key||e.key===appUI.key||e.key==='cyborg.linux.display.v1')update()}
      const timer=next&&setTimeout(update,Math.min(next-Date.now()+100,2147483647))
      window.addEventListener('storage',refresh)
      window.addEventListener('cyborg:review-rate',refresh)
      window.addEventListener('focus',refresh)
      return ()=>{
        clearTimeout(timer)
        window.removeEventListener('storage',refresh)
        window.removeEventListener('cyborg:review-rate',refresh)
        window.removeEventListener('focus',refresh)
      }
    },[next,revision])
    return update
  }
  const daily=5,dayKey='cyborg.linux.review-day.v1'
  let counted=null
  function ratedToday(){
    const day=new Date().toLocaleDateString('sv')
    try{counted=JSON.parse(localStorage.getItem(dayKey))||counted}catch{}
    return counted?.day===day&&Number.isInteger(counted.n)?counted.n:0
  }
  function countRated(){
    counted={day:new Date().toLocaleDateString('sv'),n:ratedToday()+1}
    try{localStorage.setItem(dayKey,JSON.stringify(counted))}catch{}
  }
  function usePlan(){
    const plan=book.plan(history().concat(netUI.learned(),appUI.learned()))
    // The front page opens without the course, so it reads when the nearest cards are due.
    const near=JSON.stringify({daily,times:plan.unlocked.map(c=>c.record?.due||0).sort((a,b)=>a-b).slice(0,daily)})
    React.useEffect(()=>{try{localStorage.setItem('cyborg.linux.cards.v1',near)}catch{}},[near])
    // Five a day is a habit, sixty at once is a wall. More is always a choice.
    return {...plan,today:plan.due.slice(0,Math.max(0,daily-ratedToday())),refresh:useRefresh(plan.next)}
  }
  function GraduateEntry(){
    useRefresh()
    if(!path.start().finished)return null
    const items=lpic.available(history(),path.order)
    if(!items.some(q=>q.graduateOnly))return null
    const seen=items.filter(q=>q.record).length
    const correct=items.filter(q=>q.record?.ok).length
    const missed=seen-correct
    const percent=seen?Math.floor(100*correct/seen):0
    return div('lp-progress',h('a',{className:'lp-entry',href:route('lpic1')},
      div('lp-emblem',icon('lpic1')),
      div('lp-entry-copy',h('strong',null,'Вопросы по темам LPIC-1'),
        small('Пройдено '+seen+' из '+items.length+' вопросов'),
        seen>0&&small('Верно с последней попытки — '+correct+' · На повтор — '+missed),
        seen>0&&small('Точность по пройденным вопросам — '+percent+'%')),
      h('span',null,(seen===items.length?'Повторить':seen?'Продолжить':'Начать')+' →')),
      missed>0&&link(route('lpic1')+'&retry=1','Повторить ошибки · '+missed+' →','lp-errors'))
  }
  function Entry(){
    const {today:due,due:all,unlocked,next}=usePlan()
    const hint=!unlocked.length?'Попробуй три карточки до первого урока.':due.length?
      'Повторить сегодня · '+cardCount(due.length):all.length?'На сегодня хватит, остальные подождут.':'Следующее повторение — '+date(next)
    return h('a',{className:'rv-entry',href:route()},
      story.cardImage(artwork(due[0]||unlocked[0]||sample[0])),
      div('',h('strong',null,'Карточки'),small(hint)),
      h('span',null,!unlocked.length?'Попробовать →':due.length?'Начать →':'Открыть →'))
  }
  function LessonLink({id}){
    return link(route(id),'Карточки урока','rv-link')
  }
  function Page(){
    const plan=usePlan()
    const {unlocked,due}=plan
    const params=new URLSearchParams(yn().search),requested=params.get('mode')
    const scope=unlocked.filter(c=>c.lesson===Number(requested)||c.lesson===requested||c.lab&&c.id===requested)
    const cases=unlocked.filter(c=>c.kind==='Собеседование')
    const exam=lpic.available(history(),path.order)
    const graduate=exam.some(q=>q.graduateOnly)
    const options=[]
    if(unlocked.length){
      options.push(todayOption(plan))
      if(scope.length)options.push({id:requested,lesson:true,title:(scope[0].id===requested?'Практика. ':'')+lessonName(scope[0]),count:cardCount(scope.length)})
      options.push({id:'all',title:'Все темы',count:cardCount(unlocked.length)})
      if(cases.length)options.push({id:'interview',title:'Собеседование',count:cases.length+' из '+amount(unlocked.length,'карточки','карточек','карточек')})
    }
    options.push({id:'demo',title:'Демо',count:'3 примера'})
    // A first lesson in another tab unlocks the real queue. Don't discard an
    // answer in the active sample round when the default mode changes.
    const [sampleDraft,holdSample]=React.useState(false)
    React.useEffect(()=>{if(requested)holdSample(false)},[requested])
    const mode=requested==='lpic1'||options.some(o=>o.id===requested)?requested:
      sampleDraft&&!requested?'demo':options[0].id
    const ready=scope.length?due.filter(c=>scope.includes(c)):due
    const queue=mode==='demo'?sample:mode==='interview'?cases:mode==='all'?unlocked:
      scope.length&&!ready.length?scope:ready.slice(0,scope.length?5:plan.today.length)
    const scheduled=!mode||!!(scope.length&&ready.length)
    const source=courseNavigation.fromLesson()
    const fullExam=graduate&&mode==='lpic1'
    return h('section',{...cls(fullExam?'sp rv lp-full':'sp rv'),
      onInput:e=>{if(mode==='demo'&&!requested&&e.target.id==='rv-input')holdSample(!!e.target.value)}},
      source&&link(lesson(source),'← Вернуться к уроку '+path.number(source),'co-back'),
      div('co-heading',h('h1',null,'Карточки')),
      div('co-tabs',
        h('a',{href:route(),'aria-current':mode!=='lpic1'?'page':undefined},'Карточки'),
        // The exam has nothing to ask yet: the tab appears together with its first question.
        (exam.length>0||mode==='lpic1')&&h('a',{href:route('lpic1'),'aria-current':mode==='lpic1'?'page':undefined},'LPIC-1',
          small(exam.length?' · '+exam.length:' · после урока '+path.number(firstExamLesson)))),
      mode!=='lpic1'&&options.length>1&&div('rv-heading',h(Modes,{mode,options,onChoose:()=>holdSample(false)})),
      mode==='lpic1'?h(LpicSession,{items:exam,refresh:plan.refresh,graduate,exam:params.get('exam'),retryOnly:graduate&&params.get('retry')==='1'}):h(Session,{key:mode,queue,scheduled,mode,plan,newQuestions:exam.some(q=>!q.record)}),
      mode!=='lpic1'&&!book.saved()&&h('p',{role:'alert'},'Хранилище недоступно. Расписание сохранится только до перезагрузки.'))
  }
  function Session({queue,scheduled,mode,plan,newQuestions}){
    // Freeze a round on entry. If another card becomes due, offer it on the next round.
    const [round,start]=React.useState({deck:queue,scheduled,results:[]})
    const {deck,results}=round
    const card=deck[results.length]
    const focus=React.useRef(null)
    React.useLayoutEffect(()=>{
      if(results.length||deck!==queue){
        focus.current?.focus({preventScroll:true})
        focus.current?.scrollIntoView({block:'nearest'})
      }
    },[round])
    function mark(grade){
      const accepted=!round.scheduled||book.rate(card,grade)
      if(round.scheduled&&accepted)countRated()
      start({...round,results:results.concat(accepted?grade:'other')})
      // A storage event only reaches other tabs. Update the sidebar in this tab too.
      window.dispatchEvent(new Event('cyborg:review-rate'))
    }
    const retry=deck.filter((_,i)=>['again','hard'].includes(results[i]))
    const reset=(items,scheduled=false)=>start({deck:items,scheduled,results:[]})
    const resume=path.start()
    const practice=deck.length===1&&deck[0].lab?deck[0]:null
    const more=plan.due.length>0&&mode!=='demo'
    const enough=more&&!plan.today.length
    const title=enough?'На сегодня хватит':results.length?'Раунд завершён':more?'Пора повторить':'Всё повторено'
    const summary=!card&&div('rv-summary',
      div('sp-tag','Карточки'),
      h('h2',{ref:focus,tabIndex:-1},title),
      results.length>0&&h('p',null,'Карточек пройдено — '+results.length+'. Помнишь уверенно — '+results.filter(x=>x==='good').length+'.'),
      results.includes('other')&&small('Часть ответов уже сохранена в другой вкладке. Расписание для них осталось прежним.'),
      mode==='demo'?h('p',null,'Это были примеры. После каждого урока в расписании появятся карточки по его теме.'):
        h('p',{role:'status'},enough?'Пять карточек в день хватает, чтобы не забывать. Ждут своей очереди: '+plan.due.length+'.':more?'Повторить сегодня — ещё '+cardCount(plan.today.length)+'.':plan.next?'Следующее повторение — '+date(plan.next)+'.':''),
      div('rv-actions',
        more&&(mode?link(route(),'К очереди →',enough?'sp-text':'sp-cta'):h('button',{className:enough?'sp-text':'sp-cta',onClick:()=>reset(plan.due.slice(0,5),true)},'Ещё раунд →')),
        practice?link(lesson(practice.lesson)+'?lab=1','К заданию →',more?'sp-text':'sp-cta'):
        link(resume.href,resume.finished?'К программе':resume.continue?'Продолжить курс →':'К первому уроку →',more&&!enough?'sp-text':'sp-cta'),
        retry.length>0&&h('button',{className:'sp-text',onClick:()=>reset(retry)},'Повторить сложные · '+retry.length),
        !more&&!retry.length&&(!deck.length?link(route('all'),'Свободная тренировка'):
          h('button',{className:'sp-text',onClick:()=>reset(deck)},mode==='demo'?'Пройти демо ещё раз':'Повторить раунд'))))
    return h(React.Fragment,null,
      h('article',cls('rv-sheet'),
        h(story.CardArt,{card:artwork(card||deck.at(-1)||plan.unlocked[0]||sample[0])}),
        card?h(Question,{key:card.id,card,focus,mark,scheduled:round.scheduled,index:results.length,total:deck.length}):summary),
      (card||mode!=='demo'&&newQuestions)&&div('rv-foot',
        card&&small(mode==='demo'?'Демо без записи в расписание.':round.scheduled?'Оцени себя после ответа. От оценки зависит дата повторения.':'Свободная тренировка. Расписание не изменится.'),
        card?.lab?link(lesson(card.lesson)+'?lab=1','К заданию '+path.number(card.lesson)+' →'):
        card?link(lesson(card.lesson),card.net?'Открыть урок '+card.net+' о сетях →':card.app?'Открыть урок '+card.app+' о своём приложении →':'Разобрать тему в уроке '+path.number(card.lesson)+' →'):
          link(route('lpic1'),'Попробовать LPIC-1 →')))
  }
  const alike=(a,b)=>{const plain=s=>s.trim().replace(/^\$\s*/,'').replace(/[“”«»"]/g,"'").replace(/\s+/g,' ');return plain(a)===plain(b)}
  function Question({card,focus,index,total,mark,scheduled}){
    const [shown,show]=React.useState(false)
    const [draft,write]=React.useState('')
    const answer=React.useRef(null)
    React.useLayoutEffect(()=>{
      if(shown){
        answer.current?.focus({preventScroll:true})
        answer.current?.parentElement.scrollIntoView({block:'nearest'})
      }
    },[shown])
    const grades=book.choices(card).filter(choice=>scheduled||choice.grade!=='hard')
    return div('rv-content',
      div('sp-line',div('sp-tag',card.net||card.app?lessonName(card):card.kind+' из урока '+path.number(card.lesson)),small('В раунде '+(index+1)+' из '+total)),
      h('progress',{value:index+1,max:total,'aria-label':'Номер карточки в раунде'}),
      h('h2',{id:'rv-question',tabIndex:-1,ref:focus},card.question),
      !shown?h('form',{onSubmit:e=>{e.preventDefault();show(true)}},
        h('label',{htmlFor:'rv-input'},'Ответь вслух или запиши свой вариант'),
        h('textarea',{id:'rv-input',value:draft,onChange:e=>write(e.target.value),maxLength:600,rows:3,
          autoComplete:'off',spellCheck:false,autoCorrect:'off',autoCapitalize:'off','aria-describedby':'rv-question',
          placeholder:card.kind==='Команда'||card.typed?'$  Команда по памяти':'Как ты это объяснишь?',
          onKeyDown:e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&!e.nativeEvent.isComposing){e.preventDefault();show(true)}}}),
        h('button',{type:'submit',className:'sp-cta'},'Сверить ответ →')):
        div('rv-reveal',
          draft.trim()&&div('rv-draft',small('Твой ответ'),h('pre',null,draft),(card.kind==='Команда'||card.typed)&&h('p',{className:'rv-same'},alike(draft,card.answer)?'✓ Совпадает с примером':'Отличается от примера. Сравни по буквам: иногда верны оба варианта.')),
          h('div',{ref:answer,tabIndex:-1,className:'rv-answer'},
            small('Пример ответа'),h(card.kind==='Команда'||card.typed||card.lab?'pre':'strong',null,card.answer),
            h('p',null,card.lab?'Проверка на сервере · '+card.why:card.why)),
          div('rv-grades',...grades.map(({grade,label,after})=>h('button',{type:'button',key:grade,'data-rating':grade,onClick:()=>mark(grade)},
            label,scheduled&&small(after))))))
  }
  return {Page,Entry,GraduateEntry,LessonLink,usePlan}
}
