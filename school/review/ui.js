// Interview questions: a few at the end of a lesson, a longer round from the cabinet.
function createReviewUI(React,path,history,cards,book,lpic,firstExamLesson){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  const quiz=createQuiz(React),{Round,Again}=quiz
  const LpicSession=createLpicUI(React,path,quiz,lpic,firstExamLesson)
  // Networking questions name their lesson 'net-3', application ones 'app-3', Linux ones use a numeric ID.
  const lesson=({lesson:id})=>typeof id==='string'?'#/'+id.replace('-','/'):'#/lesson/'+id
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
      const names=['storage','cyborg:review-rate','focus']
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
  function Entry(){
    useRefresh()
    const {unlocked,missed}=book.plan(learned())
    return h('section',{className:'qz-entry'},h('h2',null,'Подготовка к собеседованию'),
      unlocked.length?h(React.Fragment,null,
        h('p',null,'По пройденным урокам '+amount(unlocked.length)+'. '+(missed.length?'Начнём с тех, где была ошибка: '+missed.length+'.':'За один заход не больше десяти.')),
        h('a',{className:'tr-calm',href:'#/review'},'Начать')):
        h('p',null,'Первые вопросы появятся после урока 1.'))
  }
  function GraduateEntry(){
    useRefresh()
    if(!path.start().finished)return null
    const items=lpic.available(history(),path.order)
    if(!items.some(q=>q.graduateOnly))return null
    const seen=items.filter(q=>q.record).length
    const correct=items.filter(q=>q.record?.ok).length
    const missed=seen-correct
    return div('lp-progress',h('a',{className:'lp-entry',href:'#/review?mode=lpic1'},
      div('lp-entry-copy',h('strong',null,'Вопросы по темам LPIC-1'),
        h('small',null,seen?'Пройдено '+seen+' из '+items.length+', верно '+correct:items.length+' вопросов по темам экзамена')),
      h('span',null,seen===items.length?'Повторить':seen?'Продолжить':'Начать')),
      missed>0&&h('a',{className:'tr-quiet',href:'#/review?mode=lpic1&retry=1'},'Повторить ошибки: '+missed))
  }
  function Practice(){
    const [deck]=React.useState(()=>book.practice(learned()))
    if(!deck.length)return div('qz-end',h('h2',null,'Вопросы появятся после урока 1'),
      h('p',null,'Каждый пройденный урок добавляет свои. Здесь они соберутся вместе.'),
      div('qz-act',h('a',{className:'tr-go',href:path.start().href},path.start().continue?'Продолжить курс':'К первому уроку')))
    return h(Round,{deck,save,label:card=>'Из '+place(card),
      link:card=>h('a',{className:'tr-quiet',href:lesson(card)},'Открыть урок'),
      end:({missed,again,start,asked})=>h(React.Fragment,null,
        h('p',null,missed.length?'В следующий раз начнём с тех, где была ошибка.':'На собеседовании ответишь так же.'),
        div('qz-act',h('button',{type:'button',className:'tr-go',onClick:()=>start(book.practice(learned(),asked.map(c=>c.id)))},'Ещё вопросы'),
          h(Again,{missed,again})))})
  }
  function Page(){
    const refresh=useRefresh()
    const params=new URLSearchParams(yn().search),exam=lpic.available(history(),path.order)
    const full=params.get('mode')==='lpic1',graduate=exam.some(q=>q.graduateOnly)
    return h('section',{className:'qz-page'},
      h('a',{className:'co-back',href:'#/profile'},'← Кабинет'),
      div('co-heading',h('h1',null,'Подготовка к собеседованию')),
      // The exam has nothing to ask yet: the tab appears together with its first question.
      (exam.length>0||full)&&div('co-tabs',
        h('a',{href:'#/review','aria-current':full?undefined:'page'},'Вопросы из уроков'),
        h('a',{href:'#/review?mode=lpic1','aria-current':full?'page':undefined},'LPIC-1',exam.length>0&&h('small',null,' '+exam.length))),
      full?h(LpicSession,{items:exam,refresh,graduate,exam:params.get('exam'),retryOnly:params.get('retry')==='1'}):h(Practice),
      !full&&!book.saved()&&h('p',{role:'alert'},'Браузер не даёт сохранять ответы. Они проживут до перезагрузки страницы.'))
  }
  return {Page,Entry,GraduateEntry,AtFinish}
}
