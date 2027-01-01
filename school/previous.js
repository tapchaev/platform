// Preserve indentation and the literal line breaks in code samples. Only
// a block with long lines needs a keyboard stop and an optional wrap switch.
function PastExample({React,value,name}){
  const h=React.createElement,ref=React.useRef(null)
  const [wide,setWide]=React.useState(false),[wrap,setWrap]=React.useState(false)
  React.useLayoutEffect(()=>{
    const pre=ref.current
    if(wrap)return
    function measure(){
      if(pre.clientWidth)setWide(pre.scrollWidth>pre.clientWidth+1)
    }
    const observer=new ResizeObserver(measure)
    observer.observe(pre)
    measure()
    return ()=>observer.disconnect()
  },[value,wrap])
  const scroll=wide&&!wrap
  // Keep the user's original newlines as text. Visual continuations have
  // no line number and share the source line's indentation.
  function sourceLine(line,i){
    const indent=line.match(/^[ \t]*/)[0]
    const parts=line.slice(indent.length).split(/(?<=[(,/])/)
    return [i?'\n':'',h('span',{className:'cb-code-row',key:i},
      h('span',{className:'cb-code-indent'},indent),
      h('span',{className:'cb-code-text'},...parts.flatMap((part,j)=>j?[h('wbr',{key:j}),part]:[part])))]
  }
  function pan(event){
    if(event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return
    event.preventDefault()
    const pre=event.currentTarget
    pre.scrollLeft+=(event.key==='ArrowRight'?1:-1)*Math.round(pre.clientWidth/3)
  }
  return h('div',null,
    wide&&h('label',{className:'cb-wrap'},
      h('input',{type:'checkbox',checked:wrap,onChange:e=>setWrap(e.target.checked),
        'aria-label':'Переносить строки · '+name}),'Переносить строки'),
    h('pre',{ref,className:wrap?'cb-lines':'cb-literal',
      ...(scroll?{role:'region',tabIndex:0,onKeyDown:pan,'aria-keyshortcuts':'ArrowLeft ArrowRight',
        'aria-label':name+'. Прокрутка стрелками влево и вправо'}:{})},wrap?value.split('\n').flatMap(sourceLine):value))
}

// Profile-bound reading view. It never writes to the training record, evaluates
// an example, or treats a local completion as a permission to fetch a lesson.
function PreviousLessons({React,account}){
  const h=React.createElement
  const tracks={linux:'Linux',net:'Сети',app:'Своё приложение'}
  const profile=account.profile()
  const [route,go]=React.useState(null),[data,set]=React.useState(null)
  const [step,select]=React.useState(0),[attempt,retry]=React.useReducer(n=>n+1,0)
  const heading=React.useRef(null),last=React.useRef(null),back=React.useRef(null)
  function show(next){
    set(null)
    select(0)
    go(next)
  }
  React.useEffect(()=>{
    if(route===null||!profile)return
    const path='/api/past'+route
    const abort=new AbortController()
    const active=()=>!abort.signal.aborted&&profile===account.profile()
    let loading=false,again=false,shown=false,interval
    async function read(){
      if(!active()||document.hidden)return
      if(loading){again=true;return}
      loading=true
      try{
        const response=await fetch(path,{method:shown?'HEAD':'GET',headers:{'X-Profile':profile},
          credentials:'same-origin',cache:'no-store',redirect:'error',
          signal:AbortSignal.any([abort.signal,AbortSignal.timeout(7000)])})
        if(!response.ok)throw Error('Access unavailable')
        if(!shown){
          const value=await response.json()
          if(!active())return
          set(value)
          if(route){
            shown=true
            interval=setInterval(read,10000)
          }
        }
      }catch{
        if(active()){
          clearInterval(interval)
          set(false)
        }
      }finally{
        loading=false
        if(again){again=false;read()}
      }
    }
    function hide(){
      if(!document.hidden)return read()
      if(route){abort.abort();show('')}
    }
    read()
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('focus',read)
    return ()=>{
      clearInterval(interval)
      abort.abort()
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('focus',read)
    }
  },[route,profile,attempt])
  React.useLayoutEffect(()=>{
    const target=data?.steps?heading.current:data?.items&&last.current&&back.current
    if(!target)return
    if(data.items)last.current=null
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'center',behavior:'instant'})
  },[data,step])
  const inline=(s,key)=>h('code',{key},...s.slice(1,-1).split(/(?<=\/)/)
    .flatMap((part,i)=>i?[h('wbr',{key:i}),part]:[part]))
  const text=line=>h('p',null,...line.split(/(`[^`\n]+`)/).map((s,i)=>i%2?inline(s,i):s))
  const button=(name,action,attrs={})=>h('button',{type:'button',className:'tr-quiet',onClick:action,...attrs},name)
  const name=l=>tracks[l.track]+' · Урок '+l.number
  const path=l=>'/'+l.track+'/'+l.id
  function inside(){
    if(!data)return data===null?h('p',{role:'status'},'Проверяю доступ…'):h(React.Fragment,null,
      h('p',{role:'alert'},'Не удалось подтвердить доступ. Проверь соединение и профиль.'),
      button('Проверить ещё раз',()=>{set(null);retry()}),
      route&&button('К пройденным урокам',()=>show('')))
    if(data.items)return h(React.Fragment,null,
      data.items.length?h('ol',null,...data.items.map(l=>h('li',{key:path(l)},
        button(name(l)+' · '+l.title,()=>{last.current=path(l);show(path(l))},
          {ref:last.current===path(l)?back:undefined})))):
        h('p',{role:'status'},'Подтверждённых уроков пока нет.'),
      h('p',{className:'cb-past-note'},'Здесь можно повторить уроки, которые ты прошёл, пока весь курс был бесплатным. Файл прогресса возвращает отметки. Для доступа к материалам нужна отдельная проверка.'))
    const item=data.steps[step],count=data.steps.length
    const example=(value,name)=>data.track==='net'?h('pre',{className:'cb-explanation'},value):
      h(PastExample,{React,value,name})
    return h('article',{'data-track':data.track},
      button('К пройденным урокам',()=>show('')),
      h('h3',null,name(data)+' · '+data.title),
      h('p',{className:'cb-past-note'},'Повторение. Твой результат не изменится.'),
      h('select',{'aria-label':'Шаг урока',value:step,onChange:e=>select(Number(e.target.value))},
        ...data.steps.map((s,i)=>h('option',{key:i,value:i},(i+1)+' из '+count+' · '+s.title))),
      h('h4',{tabIndex:-1,ref:heading},item.title),
      text(item.text),
      h('div',{key:step},
        item.hint&&h('details',null,h('summary',null,'Подсказка'),text(item.hint)),
        h('details',null,h('summary',null,'Показать разбор'),
          example(item.answer,'ответ'),item.output&&h('div',null,h('b',null,'Результат'),example(item.output,'результат')))),
      step===count-1&&data.summary&&text(data.summary),
      h('div',{className:'cb-past-steps'},
        step>0&&button('Предыдущий шаг',()=>select(step-1)),
        step<count-1?button('Следующий шаг',()=>select(step+1),{className:'tr-calm'}):
          button('Завершить повторение',()=>show(''),{className:'tr-calm'})))
  }
  if(!profile||account.trial?.()==='shared')return null
  return h('details',{className:'cb-line cb-past',onToggle:e=>{
    if(e.currentTarget===e.target)show(e.currentTarget.open?'':null)
  }},
    h('summary',null,h('p',null,h('b',null,'Уроки из прежней версии')),h('span',{className:'cb-act'},'Открыть')),
    route!==null&&h('div',{className:'cb-in'},inside()))
}
