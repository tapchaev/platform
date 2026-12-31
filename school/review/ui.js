// Interview questions: a few at the end of a lesson, a conversation from the cabinet.
function createReviewUI(React,path,history,topicMap,book,lpic,firstExamLesson){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  const quiz=createQuiz(React),{Round,Again}=quiz
  const LpicSession=createLpicUI(React,path,quiz,lpic,firstExamLesson)
  // Networking questions name their lesson 'net-3', application ones 'app-3', Linux ones use a numeric ID.
  const lesson=({lesson:id})=>typeof id==='string'?'#/'+id.replace('-','/'):'#/lesson/'+id
  const lessonName=id=>typeof id==='string'?'Урок '+id.split('-')[1]+(id.startsWith('net')?' о сетях':' о своём приложении'):'Урок '+path.number(id)+'. '+courseTitles[id]
  const Interview=createInterview(React,quiz,{topicOf:topicMap.of,lesson:id=>lesson({lesson:id}),lessonName})
  const place=card=>card.net?'урока '+card.net+' о сетях':card.app?'урока '+card.app+' о своём приложении':'урока '+path.number(card.lesson)
  const learned=()=>history().concat(netUI.learned(),appUI.learned())
  const amount=n=>n+' '+strictUI.plural(n,'вопрос','вопроса','вопросов')
  function save(card,ok){
    book.rate(card,ok)
    // A storage event only reaches other tabs.
    window.dispatchEvent(new Event('cyborg:review-rate'))
  }
  function useRefresh(){
    const [,update]=React.useReducer(n=>n+1,0)
    React.useEffect(()=>{
      const names=['storage','cyborg:review-rate','cyborg:display','focus']
      const refresh=e=>{if(!e.key||e.key.startsWith(book.prefix)||e.key.startsWith(lpic.prefix)||['cyborg.linux.path.v1','cyborg.linux.display.v1',netUI.key,appUI.key].includes(e.key))update()}
      for(const name of names)window.addEventListener(name,refresh)
      return ()=>{for(const name of names)window.removeEventListener(name,refresh)}
    },[])
    return update
  }
  /* The end of a lesson: its own questions and one from the past. Nothing to ask, nothing on screen. */
  function AtFinish({id,next}){
    const [deck]=React.useState(()=>book.after(id,learned()))
    if(!deck.length)return null
    return h('section',{className:'qz','aria-label':'Вопросы с собеседования'},
      h(Round,{deck,save,calm:true,label:card=>card.lesson===id?'Спросят на собеседовании':'Повторим из '+place(card),
        end:({missed,again})=>h(React.Fragment,null,
          h('p',null,!missed.length?'На собеседовании ответишь так же.':next?(missed.length>1?'Вопросы с ошибкой вернутся':'Вопрос с ошибкой вернётся')+' в конце следующих уроков.':'Вопросы с ошибкой ждут в Кабинете.'),
          div('qz-act',next||h('a',{className:'tr-go',href:'#/review'},'Ещё вопросы'),h(Again,{missed,again})))}))
  }
  // The whole bank opens after the course.
  function exam(){
    const items=lpic.available(history(),path.order)
    return items.some(q=>q.graduateOnly)?{total:items.length,seen:items.filter(q=>q.record).length,right:items.filter(q=>q.record?.ok).length}:null
  }
  function GraduateEntry(){
    useRefresh()
    if(!path.start().finished)return null
    const result=exam()
    if(!result)return null
    const {total,seen,right}=result,missed=seen-right
    return div('lp-progress',h('a',{className:'lp-entry',href:'#/review?mode=lpic1'},
      div('lp-entry-copy',h('strong',null,'Вопросы по темам LPIC-1'),
        h('small',null,seen?'Пройдено '+seen+' из '+total+', верно '+right:total+' вопросов по темам экзамена')),
      h('span',null,seen===total?'Повторить':seen?'Продолжить':'Начать')),
      missed>0&&h('a',{className:'tr-quiet',href:'#/review?mode=lpic1&retry=1'},'Повторить ошибки: '+missed))
  }
  /* The conversation with Aslan. A topic from the map narrows it, a miss there comes back alone. */
  function deal(topic,asked){
    const mine=topic?learned().filter(({id})=>topicMap.of(id)===topic):learned(),{missed}=book.plan(mine)
    return topic&&missed.length&&!asked.length?missed.slice(0,5):book.practice(mine,asked)
  }
  function Talk({topic,exam}){
    const [round,open]=React.useState(()=>({run:0,deck:deal(topic,[])})),[at,step]=React.useState(0)
    const {deck,run}=round
    // An empty interview can acquire its first question from another tab.
    // Once a question is on the screen, keep its answers stable.
    React.useEffect(()=>{
      if(deck.length)return
      const available=deal(topic,[])
      if(available.length)open({run,deck:available})
    })
    const back=h('a',{className:'iv-back',href:'#/profile'},'← Кабинет')
    if(!deck.length)return h(React.Fragment,null,back,div('co-heading',h('h1',null,'Собеседование с Асланом')),
      div('qz-end',h('h2',null,'Вопросы появятся после урока 1'),
        h('p',null,'Каждый пройденный урок добавляет свои. Аслан спросит о том, что ты уже знаешь.'),
        div('qz-act',h('a',{className:'tr-go',href:path.start().href},path.start().continue?'Продолжить курс':'К первому уроку'))))
    const repeat=!run&&topic&&deck.every(c=>c.record?.stage===0)
    return h('div',{className:'iv',style:{'--scene':strictUI.scene(path.chapterOf(path.nextId()||path.order.at(-1)).id)}},
      div('iv-top',back,at<deck.length&&h('span',null,'Вопрос '+(at+1)+' из '+deck.length)),
      h('h1',null,topic?topic.name:'Собеседование'),
      h(Interview,{key:run,deck,save,onStep:step,
        intro:repeat?'Вернёмся к тому, где была ошибка.':run?'Продолжим.':'Представь, что это настоящий разговор о работе. Не знаешь ответа, так и скажи, разберём.',
        more:deck=>h(React.Fragment,null,
          h('button',{type:'button',className:'tr-quiet',onClick:()=>{open({run:run+1,deck:deal(topic,deck.map(c=>c.id))});window.scrollTo(0,0)}},'Ещё вопросы'),
          exam>0&&h('a',{className:'tr-quiet',href:'#/review?mode=lpic1'},'Вопросы LPIC-1'))}))
  }
  function Page(){
    const refresh=useRefresh()
    const params=new URLSearchParams(yn().search),exam=lpic.available(history(),path.order)
    const full=params.get('mode')==='lpic1',graduate=exam.some(q=>q.graduateOnly),topic=topicMap.find(params.get('topic'))
    return h('section',{className:'qz-page'},
      full?h(React.Fragment,null,h('a',{className:'co-back',href:'#/profile'},'← Кабинет'),div('co-heading',h('h1',null,'Вопросы LPIC-1')),
        h(LpicSession,{items:exam,refresh,graduate,exam:params.get('exam'),retryOnly:params.get('retry')==='1'})):
        h(Talk,{key:topic?.id||'all',topic,exam:exam.length}),
      !full&&!book.saved()&&h('p',{role:'alert'},'Браузер не даёт сохранять ответы. Они проживут до перезагрузки страницы.'))
  }
  return {Page,rich:quiz.rich,GraduateEntry,AtFinish,useRefresh,exam,plan:()=>book.plan(learned())}
}
