// The long dialogues are the same in both modes. Reading a transcript
// never calls the bookmark or grade actions.
function useLessonReader(source,path,log,change,id){
  const {turns,pick}=useGuesses(id,source)
  const stops=readerStages[schoolPath.number(id)]
  const key='cyborg.linux.guide.v1.'+id
  // Only the transcript bookmark is stored here. Entering this view must
  // never send answers to the course, advance the chat, or create a grade.
  const [stage,setStage]=P.useState(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(key))
      if(Number.isInteger(saved)&&stops[saved])return saved
    }catch{}
    return null
  })
  const [mode,setMode]=P.useState(stage===null?'chat':'guide')
  const guide=mode==='guide',whole=mode!=='chat'
  const history=useChatHistory(log,path,whole)
  const current=P.useMemo(()=>Cv(turns,path),[turns,path])
  // Put the teacher's question and the learner's reply in the same section.
  // Compute boundaries on the complete conversation once, then reveal a prefix.
  const full=P.useMemo(()=>Cv(turns,'n'.repeat(turns.length)),[turns])
  const content=whole?full:current
  const marks=P.useMemo(()=>{
    const map=new Map()
    const starts=new Map(stops.map(([start],i)=>[start,i]))
    map.set(0,0)
    let reply=0,firstTeacher=0
    full.messages.forEach((message,index)=>{
      if(message.role!=='student')return
      reply++
      if(starts.has(reply))map.set(firstTeacher,starts.get(reply))
      firstTeacher=index+1
    })
    return map
  },[full,stops])
  // The stage the student has reached, and whether its first question is still open.
  const reached=[...marks].findLast(([index])=>index<current.messages.length)||[0,0]
  const place=reached[1],rest=!!place&&!current.messages.slice(reached[0]).some(m=>m.role==='student')
  const next=guide?[...marks.keys()][stage+1]:undefined
  P.useLayoutEffect(()=>{
    if(guide)history.section(log.current?.querySelector('[data-stage="'+stage+'"]'))
    else if(whole)log.current?.scrollTo({top:0,behavior:'instant'})
  },[stage,mode,log])
  const percent=current.reply?Math.min(99,Math.round((current.index+1)*100/turns.length)):100
  P.useLayoutEffect(()=>{
    // Both sides of the lesson should fit on a laptop, even with a long title.
    // Opening the independent practice should not collapse the lesson below it.
    const desk=log.current?.closest('.studyDesk')
    if(!desk)return
    const fit=()=>{
      if(desk.matches('.expanded,:fullscreen')||!desk.getClientRects().length)return
      const sheet=desk.parentElement.querySelector('.sp-practice')
      const extra=sheet?.open?Math.max(0,sheet.offsetHeight-sheet.querySelector('summary').offsetHeight-24):0
      const top=Math.max(0,Math.ceil(desk.getBoundingClientRect().top+window.scrollY-extra))
      desk.style.setProperty('--reading-top',(top+14)+'px')
    }
    fit()
    const resize=typeof ResizeObserver==='function'?new ResizeObserver(fit):null
    for(const node of document.querySelectorAll('#root>header,#lesson-banner,.sp-rail,.sp-far,.sp-topic,.sp-practice,.between.heading'))resize?.observe(node)
    window.addEventListener('resize',fit)
    return ()=>{window.removeEventListener('resize',fit);resize?.disconnect()}
  },[log])
  function navigate(to){
    if(!whole)history.remember()
    if(to==='chat')setStage(null)
    setMode(to)
    try{
      if(to==='guide')return
      if(to==='chat')localStorage.removeItem(key)
    }catch{}
  }
  function visit(index){
    if(!stops[index])return
    setStage(index)
    try{localStorage.setItem(key,JSON.stringify(index))}catch{}
    navigate('guide')
  }
  function toggle(){navigate(mode==='all'?'chat':'all')}
  function stages(){
    if(guide)navigate('chat')
    else visit(stage??place)
  }
  function send(){
    if(!whole&&current.reply&&history.send(current.messages.length+1))change(path+'n')
  }
  function focusInput(){
    const desk=log.current?.closest('.studyDesk')
    requestAnimationFrame(()=>{
      const input=desk?.querySelector('textarea')
      input?.focus({preventScroll:true})
      input?.scrollIntoView({block:'nearest'})
    })
  }
  // The main commands are typed by hand; a second look at the same place never asks again.
  const [typed,setTyped]=P.useState(null)
  const asks=!whole&&!history.typing&&current.reply&&typed!==path?turns[current.index]:null
  function entered(){
    if(/Вывод:/.test(current.reply))return send()
    setTyped(path)
    focusReply(()=>log.current?.parentElement)
  }
  const guess=!whole&&!history.typing&&current.reply&&!asks?.type?turns[current.index+1]?.guess:null
  const messages=history.typing?current.messages.slice(0,history.cut):next!==undefined?content.messages.slice(0,next):content.messages
  const commands=P.useMemo(()=>talkLines(turns,turns.length).length>0,[turns])
  // While Aslan is typing, his next message must not be given away by the terminal.
  const seen=history.typing?turns.findIndex((_,i)=>turns.slice(0,i+1).filter(t=>t.role==='student').length===path.length)+1||current.index:current.reply?current.index+1:turns.length
  const lines=P.useMemo(()=>talkLines(turns,seen,!!asks?.type),[turns,seen,!!asks?.type])
  return {guess,pick:option=>{pick(current.index+1,option);send()},commands,lines,at:talkPrompt(turns,seen,!!asks?.type),asks:asks?.type?asks:null,entered,done:!current.reply&&!history.typing,whole,guide,stage,place,rest,stops,marks,visit,stages,step:Math.min(current.index+1,turns.length),total:turns.length,percent,toggle,focusInput,history,send,reply:content.reply,messages}
}
// Inline filenames should look the same before and after sending. Keep raw terminal output literal.
function readerAnswer(text){
  if(text.includes('\n\nОтвет: '))return P.createElement(studioUI.Reply,{text})
  return !text.includes('\n')&&text.includes('`')?BE(text):text
}
function ReaderControl({reader,restart}){
  const h=P.createElement,menu=P.useRef(null)
  const {guide,whole,stops,reply}=reader,at=guide?reader.stage:reader.place,over=!whole&&!reply
  P.useEffect(()=>{
    const away=e=>{if(menu.current?.open&&!menu.current.contains(e.target))menu.current.open=false}
    const esc=e=>{if(e.key==='Escape'&&menu.current?.open){menu.current.open=false;menu.current.firstChild.focus()}}
    document.addEventListener('pointerdown',away);document.addEventListener('keydown',esc)
    return ()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('keydown',esc)}
  },[])
  const pick=run=>()=>{menu.current.open=false;run()}
  return h('div',{className:'reader-control'},
    h('div',{className:'reader-place'},
      h('b',null,whole&&!guide?'Весь разбор':over?'Разбор пройден':stops[at][1]),
      h('small',null,whole&&!guide?'Твоё место сохранено':'Этап '+(at+1)+' из '+stops.length),
      h('span',{className:'reader-road','aria-hidden':true},stops.map((_,i)=>h('i',{key:i,'data-state':over||i<reader.place?'done':i===reader.place?'now':''})))),
    h(ChatJump,{history:reader.history}),
    whole&&h('button',{type:'button',className:'reader-return',onClick:guide?reader.stages:reader.toggle},'К своему месту'),
    h('details',{className:'reader-menu',ref:menu},
      h('summary',{'aria-label':'Ещё о разборе',title:'Ещё'},h('i'),h('i'),h('i')),
      h('div',null,
        !guide&&h('button',{type:'button',className:'reader-guide',disabled:reader.history.typing,onClick:pick(reader.stages)},'Перейти к этапу'),
        (!whole||guide)&&h('button',{type:'button',className:'reader-toggle',onClick:pick(reader.toggle)},'Прочитать целиком'),
        h('span',{onClick:()=>{menu.current.open=false}},restart))))
}
// Until the talk is over, its place is taken by the road of the lesson.
function ReaderGate({reader,id,start}){
  const h=P.createElement
  return h('section',{className:'workbench reader-gate','aria-label':'Дорога урока'},
    h('div',{className:'editorHead'},h('b',null,'Дорога урока'),
      h('button',{type:'button',className:'td-skip',title:'Знаю тему, начать самопроверку сейчас',onClick:start},'Сразу к самопроверке')),
    h('ol',null,...reader.stops.map(([,text],i)=>h('li',{key:i,'data-state':i<reader.place?'done':i===reader.place?'now':'','aria-current':i===reader.place?'step':undefined},text)),
      h('li',{key:'check','data-state':'check'},h('b',null,'Самопроверка'),
        h('span',null,(recallFirst.tasks[id]?'Два коротких задания':'Одно короткое задание')+' без подсказок Аслана. Откроется после разбора.'))))
}
// Every stage is a safe place to stop: the bookmark is already stored.
function ReaderStop({reader,stage}){
  const h=P.createElement
  return h('div',{className:'reader-stop','data-stage':stage},h('b',null,reader.stops[stage][1]),
    reader.rest&&!reader.whole&&stage===reader.place&&h('small',null,'Привал. Этап «'+reader.stops[stage-1][1]+'» позади, место сохранено. Можно сделать перерыв.'))
}
function ReaderStages({reader,openCode}){
  const h=P.createElement,{stage,stops,visit}=reader
  const next=stops[stage+1]
  return h('div',{className:'reader-stages'},
    h('select',{'aria-label':'Этап разбора',value:stage,onChange:e=>visit(Number(e.target.value))},
      ...stops.map(([,text],i)=>h('option',{key:i,value:i},(i+1)+'. '+text))),
    h('button',{type:'button',onClick:next?()=>visit(stage+1):()=>{openCode(true);reader.focusInput()},
      'aria-label':next?'Дальше, '+next[1]:'К самопроверке',title:next?.[1]},next?'Дальше →':'К самопроверке →'))

}
function EndDialogue({reader,openCode,id,exitFull}){
  const h=P.createElement
  async function homework(){
    if(exitFull)await exitFull()
    requestAnimationFrame(()=>studioUI.showPractice(id))
  }
  return h('div',{className:'finalProject'},
    h('b',null,'Твоя очередь'),
    h('p',null,'Введи команду в симуляторе. Если захочешь свериться, открой подсказку.'),
    h('button',{type:'button',className:'reader-try',onClick:()=>{openCode(true);reader.focusInput()}},'К самопроверке →'),
    h('button',{type:'button',className:'reader-homework',onClick:homework},courseLab.info(id).action+' →'))
}
