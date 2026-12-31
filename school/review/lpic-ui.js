// LPIC-1 has its own bank and records. The question on screen is the common one.
function createLpicUI(React,path,{Round,Again},practice,firstLesson){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  const exams=['101','102']
  const numberOf=q=>Number(q.id.split('.')[1])
  const byExam=(items,exam)=>items.filter(q=>q.id.startsWith(exam+'.')).sort((a,b)=>numberOf(a)-numberOf(b))
  const deal=pool=>practice.round(pool).map(ready)
  // The common block expects the right answer first and shuffles by itself.
  const ready=q=>({...q,bare:true,options:q.options&&[q.answer,...q.options.filter(text=>text!==q.answer)]})
  function Locked(){
    return div('qz-end',h('h2',null,'Первый вопрос откроет урок '+path.number(firstLesson)),
      h('p',null,'Новые вопросы откроются по мере изучения тем. Это тренировка по части тем экзаменов 101-500 и 102-500. Чтобы сдать их, нужна отдельная подготовка.'),
      div('qz-act',h('a',{className:'tr-go',href:path.start().href},path.start().continue?'Продолжить курс':'К первому уроку')))
  }
  function Filters({exam,items,pick}){
    const tab=(code,label)=>h('a',{key:code,'data-exam':code,'aria-current':code===exam?'page':undefined,href:'#/review?mode=lpic1'+(code?'&exam='+code:'')},label)
    return div('lp-tools',
      h('nav',{className:'lp-filters','aria-label':'Пробные экзамены LPIC-1'},tab('','Все вопросы'),...exams.map(code=>tab(code,code+'-500'))),
      h('select',{id:'lp-jump','aria-label':'Выбрать вопрос по номеру',value:'',onChange:e=>pick(items.find(q=>q.id===e.target.value))},
        h('option',{value:'',disabled:true},'К вопросу…'),
        ...(exam?[exam]:exams).map(code=>h('optgroup',{key:code,label:code+'-500'},
          ...byExam(items,code).map(q=>h('option',{key:q.id,value:q.id},'№ '+numberOf(q)+(q.record?q.record.ok?', верно':', ошибка':'')))))))
  }
  function Training({items,refresh,graduate,exam,retryOnly}){
    const errors=items.filter(q=>q.record?.ok===false),seen=items.filter(q=>q.record).length
    const [round,open]=React.useState(()=>({run:0,deck:deal(retryOnly&&errors.length?errors:items)}))
    const show=deck=>open({run:round.run+1,deck})
    // The records change with every answer, the round in progress reads them only at its end.
    const fresh=React.useRef(items)
    fresh.current=items
    function save(q,ok){
      practice.save(q,ok)
      refresh()
    }
    return h(React.Fragment,null,
      graduate&&h(Filters,{exam,items,pick:q=>show([ready(q)])}),
      h(Round,{key:round.run,resumed:round.run>0,deck:round.deck,save,
        label:q=>graduate?'Экзамен '+q.id.split('.')[0]+'-500, вопрос '+numberOf(q):'LPIC-1, урок '+path.number(q.lesson),
        link:q=>q.lesson&&h('a',{className:'tr-quiet',href:'#/lesson/'+q.lesson},'Открыть урок '+path.number(q.lesson)),
        end:({missed,again})=>h(React.Fragment,null,
          h('p',null,'Пройдено '+seen+' из '+items.length+(errors.length?', с ошибкой '+errors.length:'')+'.'),
          div('qz-act',h('button',{type:'button',className:'tr-go',onClick:()=>show(deal(fresh.current))},'Ещё вопросы'),
            missed.length?h(Again,{missed,again}):errors.length>0&&h('button',{type:'button',className:'tr-quiet',onClick:()=>show(deal(errors))},'Повторить ошибки')))}),
      !practice.saved()&&h('p',{role:'alert'},'Браузер не даёт сохранять ответы. Они проживут до перезагрузки страницы.'))
  }
  return function LpicSession(props){
    if(!props.items.length)return h(Locked)
    const exam=props.graduate&&exams.includes(props.exam)?props.exam:''
    const items=props.graduate?(exam?[exam]:exams).flatMap(code=>byExam(props.items,code)):props.items
    return h(Training,{...props,key:(props.graduate?'full-'+exam:'course')+(props.retryOnly?'-errors':''),exam,items})
  }
}
