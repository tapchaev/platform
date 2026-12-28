// The long dialogues are the same in both modes. Reading a transcript
// never calls the bookmark or grade actions.
function useLessonReader(turns,path,log,change,id){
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
  const content=P.useMemo(()=>whole?Cv(turns,'n'.repeat(turns.length)):current,[whole,turns,current])
  const marks=P.useMemo(()=>{
    const map=new Map()
    if(!guide)return map
    const starts=new Map(stops.map(([start],i)=>[start,i]))
    map.set(0,0)
    let reply=0,firstTeacher=0
    content.messages.forEach((message,index)=>{
      if(message.role!=='student')return
      reply++
      if(starts.has(reply))map.set(firstTeacher,starts.get(reply))
      firstTeacher=index+1
    })
    return map
  },[guide,content,stops])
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
    for(const node of document.querySelectorAll('#root>header,#lesson-banner,.sp-rail,.sp-topic,.sp-practice,.between.heading'))resize?.observe(node)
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
    else visit(stage??stops.findLastIndex(([start])=>start<=path.length))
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
  const messages=history.typing?current.messages.slice(0,history.cut):next!==undefined?content.messages.slice(0,next):content.messages
  return {whole,guide,stage,stops,marks,visit,stages,step:Math.min(current.index+1,turns.length),total:turns.length,percent,toggle,focusInput,history,send,reply:content.reply,messages}
}
// Inline filenames should look the same before and after sending. Keep raw terminal output literal.
function readerAnswer(text){
  return !text.includes('\n')&&text.includes('`')?BE(text):text
}
function ReaderControl({reader}){
  const h=P.createElement
  return h('div',{className:'reader-control'},
    h('b',{'data-progress':reader.whole?'Всё':reader.step+' / '+reader.total},
      reader.guide?'Этап '+(reader.stage+1)+' / '+reader.stops.length:reader.whole?'Весь диалог':'Разбор · шаг '+reader.step+' из '+reader.total),
    h('button',{type:'button',className:'reader-guide','aria-pressed':reader.guide,disabled:reader.history.typing,
      onClick:reader.stages,title:reader.guide?'К своей реплике':'Перейти к нужному месту в разборе'},
      reader.guide?'К чату':'По этапам'),
    h('button',{type:'button',className:'reader-toggle','aria-pressed':reader.whole&&!reader.guide,
      onClick:reader.toggle,title:reader.whole&&!reader.guide?'Вернуться к своей реплике':'Все реплики без изменения закладки'},
      reader.whole&&!reader.guide?'К чату':'Читать целиком'),h(ChatJump,{history:reader.history}))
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
