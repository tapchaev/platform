// The Cabinet: what to do first, the map of skills and the last thought.
function createCabinet(React,path,topicMap,{plural,Thought,freeTasks}){
  const h=React.createElement,{chapters,order,number}=path
  const div=(className,...children)=>h('div',{className},...children)
  const link=(href,className,...children)=>h('a',{href,className},...children)
  const label={know:'Знаешь',weak:'Стоит подтянуть',here:'Ты здесь',passed:'Пройдено',ahead:'Впереди'}
  const legend=[['know','знаешь'],['weak','подтянуть'],['passed','пройдено'],['here','ты здесь'],['ahead','впереди']]
  const amount=n=>n+' '+plural(n,'вопрос','вопроса','вопросов')
  const talk=t=>'#/review'+(t?'?topic='+t.id:'')
  const lessonLink=id=>h('a',{href:'#/lesson/'+id},'Урок '+number(id)+'. '+courseTitles[id])

  function Steps({next,choices,topics,unlocked,exam}){
    const list=[],app=path.appAfter()
    if(app)list.push([app.href,'Своё приложение · Урок '+app.app+' из 3',app.begun?'Продолжить, место сохранено':'После Linux для разработчика'])
    else if(next){
      const begun=lessonStarted(next,choices)
      list.push(['#/lesson/'+next,'Урок '+path.label(next)+'. '+courseTitles[next],
        begun?'Продолжить, место сохранено':order[0]===next?'Начни отсюда, знать ничего не нужно':'Глава «'+path.chapterOf(next).title+'»'])
    }
    if(unlocked)list.push([talk(),'Собеседование с Асланом',unlocked<5?amount(unlocked)+' по пройденному':'Пять вопросов по пройденным темам'])
    const weak=topics.filter(t=>t.missed.length).sort((a,b)=>b.missed.length-a.missed.length)
    for(const t of weak.slice(0,exam?1:2))list.push([talk(t),'Повторить: '+t.name.toLowerCase(),amount(t.missed.length)+', где была ошибка'])
    if(exam)list.push(['#/review?mode=lpic1','Вопросы LPIC-1',exam.seen?'Пройдено '+exam.seen+' из '+exam.total+', верно '+exam.right:exam.total+' вопросов по темам экзамена'])
    return h('section',{className:'cb-steps','aria-label':'С чего начать'},
      ...list.slice(0,3).map(([href,name,note],i)=>h('a',{key:href,href,className:'cb-step'+(i?'':' first')},
        h('span',null,h('strong',null,name),h('small',null,note)))),
      !unlocked&&h('p',null,'После первого урока здесь появится собеседование с Асланом.'))
  }
  function Map({topics,chosen,choose}){
    const [whole,show]=React.useState(false),view=React.useRef(null)
    // On a phone the painting is taller than the screen: open it at the student's place.
    React.useLayoutEffect(()=>{
      const box=view.current
      box.scrollTop=whole?0:chosen.y/1200*box.scrollHeight-box.clientHeight*.62
    },[whole])
    return h('section',{className:'cb-map'+(whole?' whole':''),'aria-label':'Карта тем'},
      h('div',{className:'cb-view',ref:view},div('cb-paint',...topics.map(t=>h('button',{key:t.id,type:'button',className:'cb-point'+(t.left?' left':''),'data-topic':t.id,'data-is':t.is,
        'aria-pressed':t===chosen,'aria-label':t.name+': '+label[t.is].toLowerCase(),
        style:{left:t.x/6.75+'%',top:t.y/12+'%'},onClick:()=>choose(t.id)},h('i',null),h('span',null,t.name))),
        h('h2',null,'Дорога из города'))),
      h('button',{type:'button',className:'tr-quiet cb-whole','aria-expanded':whole,onClick:()=>show(!whole)},whole?'Свернуть карту':'Вся дорога до вершины'),
      h('ul',{className:'cb-key','aria-hidden':true},...legend.filter(([is])=>topics.some(t=>t.is===is)).map(([is,text])=>h('li',{key:is,'data-is':is},text))))
  }
  function Topic({topic:t,done}){
    const box=React.useRef(null),shown=React.useRef(t.id)
    // On a phone the text is below the painting: bring it into view after a tap.
    React.useEffect(()=>{
      if(shown.current===t.id)return
      shown.current=t.id
      box.current.scrollIntoView({block:'nearest',behavior:calm()})
    },[t.id])
    const lessons=t.ids.map(number),range=lessons.length===1?'Урок '+lessons[0]+' пройден':'Уроки '+lessons[0]+'–'+lessons.at(-1)+' пройдены'
    const list=t.is==='here'||t.is==='ahead'
    return h('section',{className:'cb-topic',ref:box,'aria-live':'polite'},
      h('h2',null,t.name),h('p',{className:'cb-is','data-is':t.is},label[t.is]),
      t.is==='know'&&h('p',null,range+', на '+(t.cards.length>1?'все '+amount(t.cards.length):'вопрос')+' есть верный ответ.'),
      t.is==='passed'&&h('p',null,range+'. Вопросов без ответа: '+t.fresh.length+' из '+t.cards.length+'.'),
      t.missed.length>0&&h(React.Fragment,null,h('p',null,t.is==='weak'?(t.ids.every(id=>done.has(id))?range+'. ':'')+'Здесь была ошибка:':'Здесь уже была ошибка:'),
        h('ul',{className:'cb-missed'},...t.missed.map(c=>h('li',{key:c.id},h('span',null,reviewUI.rich(c.question)),lessonLink(c.lesson))))),
      list&&h('ol',{className:'cb-lessons',start:lessons[0]},...t.ids.map(id=>h('li',{key:id,'data-done':done.has(id)||undefined},
        h('a',{href:'#/lesson/'+id},courseTitles[id]),done.has(id)&&h('small',null,'пройден')))),
      t.cards.length>0&&link(talk(t),'tr-quiet',t.missed.length?'Ответить ещё раз':t.fresh.length?'Ответить на вопросы':'Проверить себя ещё раз'))
  }
  const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'
  // One row of the settings: the name, how it is now, what can be done.
  function Row({name,value,act,open,children}){
    const [initial]=React.useState(!!open)
    return h('details',{className:'cb-line',open:initial||undefined},
      h('summary',null,h('p',null,h('b',null,name),value&&h('span',null,value)),h('span',{className:'cb-act'},act)),div('cb-in',children))
  }
  function Meter({name,value,max,href}){
    return h('li',null,link(href,'',name),h('b',null,value+' из '+max),h('progress',{value,max,'aria-label':name}))
  }
  // The free start until the student goes further, then everything there is.
  function Course({done}){
    const free=chapters[0].ids,nets=[1,2,3].filter(netUI.passed).length,started=free.filter(id=>done.has(id)).length
    const whole=courseLab.preview||done.size>started||netUI.count()>nets||appUI.count()>0||started+nets===free.length+3
    // Keep one shortcut per kind in course order. The meter links to the entire list.
    const pending=[]
    for(const id of whole?order:free){
      if(!done.has(id)||!courseLab.supports(id)||courseLab.finished(id))continue
      if(!pending.some(other=>courseLab.kind(other)===courseLab.kind(id)))pending.push(id)
    }
    const served=ids=>[ids.filter(courseLab.supports).filter(courseLab.finished).length,ids.filter(courseLab.supports).length]
    const rows=whole?[['Уроки Linux',done.size,order.length,'#/courses'],['Работы на сервере',courseLab.served(),order.filter(courseLab.supports).length,'#/courses?kind=left'],
        ['Сети руками',netUI.count(),netUI.total,'#/net'],['Своё приложение',appUI.count(),appUI.total,'#/dev'],
        ['Заявки Амины',chapters.filter(c=>c.ticket&&path.solved(c.ticket)).length,chapters.filter(c=>c.ticket).length,'#linux-lab']]:
      [['Уроки',started+nets,free.length+3,'#/courses'],['Работы на сервере',...served(free),'#/courses?kind=left']]
    return h('section',{className:'cb-course','aria-labelledby':'cb-course'},h('h2',{id:'cb-course'},whole?'Весь курс':'Бесплатный модуль'),
      !whole&&h('p',null,'4 урока Linux и 3 урока по сетям'),
      whole&&h('p',null,'В программе 67 занятий. Заявки Амины помогают повторить пройденное и считаются отдельно.'),
      h('ul',{className:'cb-two'},...rows.filter(([, , ,href])=>!courseLab.preview||href!=='#/courses?kind=left').map(([name,value,max,href])=>h(Meter,{key:name,name,value,max,href}))),
      courseLab.preview&&h('p',null,h('a',{className:'tr-quiet',href:'#/lab'},'Задания на сервере'),' · Только просмотр'),
      ...pending.map(id=>h('a',{key:id,className:'cb-step',href:courseLab.href(id)},
        h('span',null,h('strong',null,courseLab.preview?'Посмотреть задание':pendingWorkLabel(id)),h('small',null,'Урок '+number(id)+'. '+courseTitles[id]+(courseLab.preview?'':' · Открыть на сервере'))))),
      h('h2',null,'Задания на пять минут'),
      h('p',{className:'cb-tasks'},...freeTasks.map(([id,name])=>link('#'+id,'',name))))
  }
  function Progress({done,next}){
    const [picked,choose]=React.useState(null)
    const {choices}=Ea(e0),plan=reviewUI.plan()
    const all=topicMap.read(done,next,plan),topics=all.filter(t=>t.x)
    const chosen=topics.find(t=>t.id===picked)||topics.find(t=>t.is==='weak')||topics.find(t=>t.is==='here')||topics.at(-1)
    return h(React.Fragment,null,
      h(Steps,{next,choices,topics:all,unlocked:plan.unlocked.length,exam:next?null:reviewUI.exam()}),
      h(Course,{done}),
      h(Map,{topics,chosen,choose}),
      h(Topic,{topic:chosen,done}))
  }
  function Cabinet({children}){
    // The map can load after sign-in. Read the same account snapshot as
    // the menu even when the storage event predates our passive effects.
    accountUI.use(false)
    shopUI.useRefresh()
    courseLab.useReceipt()
    reviewUI.useRefresh()
    const {name}=viewSettings.values(),done=path.completedLessons()
    const next=path.nextId(),own=path.mine()
    const rest=chapters.filter(c=>c.ids.every(id=>done.has(id))).at(-1)
    return h(React.Fragment,null,
      div('cb-room',
        div('cb-who',h('h1',null,name||'Мой прогресс'),h(accountUI.Status),own.dev&&h('p',null,'Маршрут разработчика: '+own.text)),
        h(Cabinet.Progress,{done,next})),
      rest&&div('cb-rest',h(Thought,{c:rest})),
      children)
  }
  // Only the learning map needs the question bank. Keep the account, logout
  // confirmation and export mounted even while that download is pending.
  Cabinet.Progress=Progress
  return {Cabinet,Row}
}
