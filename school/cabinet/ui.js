// The Cabinet: what to do first, the map of skills and the last thought.
function createCabinet(React,path,topicMap,{plural,Thought}){
  const h=React.createElement,{chapters,order,number}=path
  const div=(className,...children)=>h('div',{className},...children)
  const link=(href,className,...children)=>h('a',{href,className},...children)
  const label={know:'Знаешь',weak:'Стоит подтянуть',here:'Ты здесь',passed:'Пройдено',ahead:'Впереди'}
  const legend=[['know','знаешь'],['weak','подтянуть'],['passed','пройдено'],['here','ты здесь'],['ahead','впереди']]
  const amount=n=>n+' '+plural(n,'вопрос','вопроса','вопросов')
  const talk=t=>'#/review'+(t?'?topic='+t.id:'')
  const lessonLink=id=>h('a',{href:'#/lesson/'+id},'Урок '+number(id)+'. '+courseTitles[id])

  function Steps({next,choices,topics,unlocked,exam}){
    const list=[]
    if(next){
      const begun=lessonStarted(next,choices)
      list.push(['#/lesson/'+next,'Урок '+number(next)+'. '+courseTitles[next],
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
    return h('section',{className:'cb-map','aria-label':'Карта тем'},
      div('cb-paint',...topics.map(t=>h('button',{key:t.id,type:'button',className:'cb-point'+(t.left?' left':''),'data-topic':t.id,'data-is':t.is,
        'aria-pressed':t===chosen,'aria-label':t.name+': '+label[t.is].toLowerCase(),
        style:{left:t.x/6.75+'%',top:t.y/12+'%'},onClick:()=>choose(t.id)},h('i',null),h('span',null,t.name))),
        h('h2',null,'Дорога из города')),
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
  // A closed row of the page. The file with the progress reloads it and must show the answer.
  function Fold({name,open,children}){
    const [initial]=React.useState(!!open)
    return h('details',{className:'co-notes cb-fold',open:initial||undefined},h('summary',null,name),children)
  }
  function Meter({name,value,max,href}){
    return h('li',null,link(href,'',name),h('b',null,value+' из '+max),h('progress',{value,max,'aria-label':name}))
  }
  function Results({done}){
    return h(Fold,{name:'Результаты'},h('ul',{className:'tr-results'},
      h(Meter,{name:'Уроки Linux',value:done.size,max:order.length,href:'#/courses'}),
      h(Meter,{name:'Сети руками',value:netUI.count(),max:netUI.total,href:'#/net'}),
      h(Meter,{name:'Заявки Амины',value:chapters.filter(c=>c.ticket&&path.solved(c.ticket)).length,max:6,href:'#linux-lab'}),
      ...courseLab.groups.map(g=>h(Meter,{key:g.kind,name:(g.kind==='project'?'Этапы проекта':g.title)+' на сервере',value:g.tasks.filter(t=>courseLab.credited(t.id)).length,max:g.tasks.length,href:courseLab.url(g.kind)}))))
  }
  function Cabinet({children}){
    shopUI.useRefresh()
    courseLab.useReceipt()
    reviewUI.useRefresh()
    const [picked,choose]=React.useState(null)
    const {name}=viewSettings.values(),done=path.completedLessons(),{choices}=Ea(e0)
    const next=path.nextId(),own=path.mine(),plan=reviewUI.plan()
    const all=topicMap.read(done,next,plan),topics=all.filter(t=>t.x)
    const chosen=topics.find(t=>t.id===picked)||topics.find(t=>t.is==='weak')||topics.find(t=>t.is==='here')||topics.at(-1)
    const rest=chapters.filter(c=>c.ids.every(id=>done.has(id))).at(-1)
    const count=own.dev?'Маршрут разработчика: '+own.text+'. Всего уроков Linux '+done.size+' из '+order.length:
      !done.size?'Linux: '+order.length+' уроков':done.size===order.length?'Linux: все '+order.length+' уроков пройдены':'Linux: '+done.size+' из '+order.length+' уроков'
    return h(React.Fragment,null,
      div('cb-room',
        div('cb-who',h('h1',null,name||'Личный кабинет'),h('p',null,[count,netUI.count()&&'Сети: '+netUI.count()+' из '+netUI.total].filter(Boolean).join('. '))),
        h(Steps,{next,choices,topics:all,unlocked:plan.unlocked.length,exam:next?null:reviewUI.exam()}),
        h(Map,{topics,chosen,choose}),
        h(Topic,{topic:chosen,done})),
      rest&&div('cb-rest',h(Thought,{c:rest})),
      div('cb-more',h(Results,{done}),children))
  }
  return {Cabinet,Fold}
}
