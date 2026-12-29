// Separate LPIC rounds share the review page, course illustrations and return links.
function createLpicUI(React,path,story,practice,firstLesson){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  const button=(className,text,onClick)=>h('button',{className,type:'button',onClick},text)
  function resume(primary=false){
    const target=path.start()
    return h('a',{className:primary?'sp-cta':'sp-text',href:target.href},
      target.finished?'К программе':target.continue?'Продолжить курс →':'К первому уроку →')
  }
  function Locked(){
    return h('article',{className:'rv-sheet'},
      h(story.CardArt,{card:{id:'cmd-'+firstLesson}}),
      div('rv-summary',div('sp-tag','Вопросы по темам LPIC-1'),
        h('h2',null,'Первый вопрос откроется после прохождения урока '+path.number(firstLesson)),
        h('p',null,'Дальше вопросы будут появляться по мере прохождения курса. Это практика по части тем экзаменов 101-500 и 102-500. Чтобы сдать их, нужна отдельная подготовка.'),
        div('rv-actions',resume(true))))
  }
  const exams=['101','102']
  const numberOf=q=>Number(q.id.split('.')[1])
  const byExam=(items,exam)=>items.filter(q=>q.id.startsWith(exam+'.')).sort((a,b)=>numberOf(a)-numberOf(b))
  function Filters({exam,items,pick}){
    function tab(code,label){
      return h('a',{key:code,'data-exam':code,'aria-current':code===exam?'page':undefined,
        href:courseNavigation.review('lpic1')+(code?'&exam='+code:'')},label)
    }
    const seen=items.filter(q=>q.record).length
    return div('lp-tools',
      h('nav',{className:'lp-filters','aria-label':'Пробные экзамены LPIC-1'},
        tab('','Все вопросы'),...exams.map(code=>tab(code,code+'-500'))),
      div('lp-position',h('small',null,'Пройдено '+seen+' из '+items.length),
        h('select',{id:'lp-jump','aria-label':'Выбрать вопрос по номеру',value:'',
          onChange:e=>{
            const selected=items.find(q=>q.id===e.target.value)
            if(selected)pick(selected)
          }},
          h('option',{value:'',disabled:true},'К вопросу…'),
          ...(exam?[exam]:exams).map(code=>h('optgroup',{key:code,label:code+'-500'},
            ...byExam(items,code).map(q=>h('option',{key:q.id,value:q.id},
              '№ '+numberOf(q)+(q.record?(q.record.ok?' · Верно':' · Ошибка'):''))
          ))))))
  }
  function Question({item,index,count,save,next,graduate}){
    const [value,setValue]=React.useState('')
    const [result,setResult]=React.useState(null)
    const heading=React.useRef(null),feedback=React.useRef(null)
    React.useLayoutEffect(()=>{
      const target=result?feedback.current:heading.current
      target.focus({preventScroll:true})
      target.parentElement.scrollIntoView({block:'nearest'})
    },[result])
    function submit(event){
      event.preventDefault()
      if(result||!value.trim())return
      const ok=practice.check(item,value)
      setResult({ok,stored:save(item,ok)})
    }
    const input=item.fill?
      h(React.Fragment,null,
        h('label',{htmlFor:'lp-answer'},item.prompt.includes('___')?
          h(React.Fragment,null,'Введи пропущенную часть команды',h('code',null,item.prompt)):item.prompt),
        h('input',{id:'lp-answer',value,onChange:e=>setValue(e.target.value),
          autoComplete:'off',spellCheck:false,autoCorrect:'off',autoCapitalize:'off',
          'aria-describedby':'rv-question',maxLength:100,required:true})):
      h('fieldset',{className:'lp-options','aria-labelledby':'rv-question'},
        ...item.options.map(text=>h('label',{key:text},
          h('input',{type:'radio',name:'lp-choice',value:text,checked:text===value,
            onChange:()=>setValue(text),required:true}),h('code',null,text))))
    return h('div',{className:'rv-content lp-card','data-lpic':item.id},
      div('sp-line',div('sp-tag',graduate?item.id.split('.')[0]+'-500 / Вопрос '+numberOf(item):'LPIC-1 / Урок '+path.pad(path.number(item.lesson))),
        h('small',null,'В раунде '+(index+1)+' из '+count)),
      h('progress',{value:index+1,max:count,'aria-label':'Номер вопроса в раунде'}),
      h('h2',{id:'rv-question',ref:heading,tabIndex:-1},item.question),
      !result?h('form',{onSubmit:submit},input,
        h('button',{className:'sp-cta',disabled:!value.trim(),type:'submit'},'Проверить →')):
      h('div',{className:'rv-reveal lp-result','data-correct':result.ok},
        h('div',{className:'rv-answer',ref:feedback,tabIndex:-1,role:'status'},
          h('strong',null,result.ok?'Верно':'Пока неверно'),
          !result.ok&&h('small',null,'Твой ответ — ',h('code',null,value.trim())),
          !result.ok&&h('small',null,'Правильный ответ'),
          h('pre',null,item.fill?(result.ok?value.trim():item.fill[0]):item.answer)),
        h('details',{open:!result.ok},h('summary',null,'Почему так?'),h('p',null,item.why)),
        !result.stored&&h('small',null,'В другой вкладке уже сохранён более свежий ответ.'),
        button('sp-cta lp-next',index+1===count?'Завершить раунд →':'Дальше →',()=>next(result.ok))))
  }
  function Training({items,refresh,graduate,exam,retryOnly}){
    const begin=pool=>({deck:practice.round(pool),results:[],run:0})
    const [session,start]=React.useState(()=>{
      const retry=retryOnly&&items.filter(q=>q.record?.ok===false)
      return begin(retry?.length?retry:items)
    })
    const {deck,results}=session
    const item=deck[results.length]
    const end=React.useRef(null)
    const current=item||deck.at(-1)
    React.useLayoutEffect(()=>{
      if(!item){
        end.current.focus({preventScroll:true})
        end.current.parentElement.scrollIntoView({block:'nearest'})
      }
    },[item])
    function save(question,ok){
      const written=practice.save(question,ok)
      refresh()
      return written
    }
    const unseen=items.filter(q=>!q.record)
    const errors=items.filter(q=>q.record?.ok===false)
    const missed=items.filter(q=>results.some((ok,i)=>!ok&&deck[i].id===q.id))
    const retry=missed.length?missed:errors
    const more=unseen.length>0
    const offerRetry=item&&!results.length&&errors.length>0&&!deck.some(q=>errors.some(e=>e.id===q.id))
    const summary=!item&&div('rv-summary',
      div('sp-tag','LPIC-1 / Раунд завершён'),
      h('h2',{ref:end,tabIndex:-1},'Верно '+results.filter(Boolean).length+' из '+deck.length),
      h('p',null,'Пройдено вопросов — '+(items.length-unseen.length)+' из '+items.length+' доступных.'),
      div('rv-actions',
        retry.length>0&&button('sp-cta lp-retry','Повторить ошибки · '+Math.min(5,retry.length),()=>start(begin(retry))),
        button((retry.length?'sp-text':'sp-cta')+' lp-more',more?'Ещё вопросы →':'Новый раунд →',()=>start(begin(items))),
        resume()))
    return h(React.Fragment,null,
      graduate&&h(Filters,{exam,items,pick:q=>start({...begin([q]),run:session.run+1})}),
      h('article',{className:'rv-sheet'},
        h(story.CardArt,{card:{id:'cmd-'+(current.lesson||current.art)}}),
        item?h(Question,{key:item.id+'-'+session.run,item,save,graduate,index:results.length,count:deck.length,
          next:ok=>start({...session,results:results.concat(ok)})}):summary),
      div('rv-foot',
        offerRetry?button('sp-text lp-retry','Повторить ошибки · '+Math.min(5,errors.length),()=>start(begin(errors))):
          h('small',null,'Тренировка. На зачёт уроков не влияет.'),
        item?.lesson?h('a',{className:'sp-text',href:'#/lesson/'+item.lesson},'Разобрать тему в уроке '+path.number(item.lesson)+' →'):item&&h('small',null,item.topic)),
      graduate&&div('lp-return',h('a',{href:courseNavigation.review(),className:'sp-text'},'К карточкам Linux →')),
      !practice.saved()&&h('p',{role:'alert'},'Результаты LPIC-1 сохранятся только до перезагрузки.'))
  }
  return function LpicSession(props){
    if(!props.items.length)return h(Locked)
    const exam=props.graduate&&exams.includes(props.exam)?props.exam:''
    const items=props.graduate?(exam?[exam]:exams).flatMap(code=>byExam(props.items,code)):props.items
    return h(Training,{...props,key:props.graduate?'full-'+exam+(props.retryOnly?'-errors':''):'course',exam,items})
  }
}
