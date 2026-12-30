// Chapter one uses a single lesson frame and the original dialogue bookmarks.
function PilotTop({id,title}){
  const h=P.createElement
  return h(P.Fragment,null,
    h('nav',{className:'fl-nav'},h(courseNavigation.Back),h('span',null,schoolPath.place(id)),h(courseLab.Launch,{id})),
    h('div',{className:'fl-top'},h(boutiqueStory.Heading,{id,title,intro:true})))
}
function PilotSteps({names,step,unlocked=step,go,guide}){
  const h=P.createElement
  const list=h('ol',{className:'fl-steps'},names.map((name,i)=>h('li',{key:name,'aria-current':step===i?'step':undefined,'data-done':unlocked>i},
    h('span',null,unlocked>i?'✓':i+1),go&&i<=unlocked&&i!==step?h('button',{onClick:()=>go(i)},name):name)))
  return h(P.Fragment,null,list,h('details',{className:'fl-outline',key:step},
    h('summary',null,guide?'Шаги и помощь':'Все шаги урока'),guide&&h('p',null,guide),list))
}
// Stages count the student's replies, the chat of these two lessons counts turns.
function pilotParts(id,turns){
  return readerStages[id].map(([reply,name])=>{
    let at=0
    for(let left=reply-1;left>0;at++)if(turns[at].role==='student')left--
    return [at,name]
  })
}
function pilotChoices(id,end){
  return 'n'.repeat(ox[id].dialogue.slice(0,end).filter((t,i,all)=>t.role==='student'&&all[i-1]?.role!=='student').length)
}
function pilotReady(id){
  return Wn.choices[id]===pilotChoices(id)||Wn.history.some(entry=>entry.id===id)
}
// A section boundary changes the topic, never the history above it.
function pilotThrough(dialogue,from,until,role){
  while(from<until&&dialogue[from].role===role)from++
  return from
}
// In three explanations the export puts a command's name on a line of its
// own. Inline those terms so the renderer doesn't offer to run a bare cd/mv.
function pilotText(turn){
  const text=vx(turn.text)
  return turn.role==='teacher'?text.replace(/\n\n(cd|mkdir|mv)\n\n/g,' `$1`. '):text
}
// The learner types the command that Aslan has just shown. Spaces, quotes and
// a slash after a folder do not matter, the order of new folders does not either.
function sameCommand(typed,wanted){
  const words=line=>{
    const [cmd,...rest]=line.trim().replace(/[“”«»„"]/g,"'").split(/\s+/)
    const args=rest.map(x=>cmd==='cp'&&/^-(?:R|a|-recursive)$/.test(x)?'-r':x.length>1?x.replace(/\/$/,''):x)
    return [cmd,...(cmd==='mkdir'?args.sort():args)].join(' ')
  }
  return words(typed)===words(wanted)
}
function commandHint(typed,wanted){
  const text=typed.trim(),as=wanted.match(/^sudo (?:-u \S+ )?/)?.[0]||'',bare=wanted.slice(as.length),cmd=bare.split(' ')[0]
  if(/^(?:\$|~|[^\s]+@[^\s]+[$#])\s/.test(text))return 'Приглашение терминала вводить не нужно, только саму команду.'
  if(/^[а-яё]/i.test(text))return 'Похоже, включена русская раскладка. Команды пишут латиницей.'
  if(text.toLowerCase()===wanted.toLowerCase())return 'Почти. Linux различает большие и маленькие буквы.'
  if(text.replace(/\s/g,'')===wanted.replace(/\s/g,''))return 'Почти. Проверь пробелы: они отделяют команду от имён.'
  if(bare!==wanted&&sameCommand(text,bare))return as==='sudo '?'Команда верная, но прав не хватит. Начни строку с sudo.':'Команда верная, но выполнить её надо от другого имени. Начни строку с '+as.trim()+'.'
  if(text.replace(/^sudo\s+(?:-u\s+\S+\s+)?/,'').split(/\s/)[0]===cmd)return 'Начало верное. Сверь остальное с командой Аслана.'
  return 'Здесь нужна команда '+cmd+'. Она в последнем сообщении Аслана.'
}
// A question the learner answers before Aslan explains. A wrong guess costs nothing,
// it only changes his next words. The bookmark stays a count of replies; on another
// device the talk simply reads with the right answer.
const guessKey='cyborg.linux.guess.v1'
function guessTold(turns,picked){
  const at=i=>turns[i].guess[picked[i]]?picked[i]:turns[i].right
  return turns.map((turn,i)=>{
    if(turn.guess)return {...turn,text:turn.guess[at(i)][0]}
    const asked=turns[i-1]
    return asked?.guess?{...turn,text:asked.guess[at(i-1)][1]+turn.text.slice(asked.guess[asked.right][1].length)}:turn
  })
}
function useGuesses(id,source){
  const read=()=>{try{return JSON.parse(localStorage.getItem(guessKey))||{}}catch{return {}}}
  const [picked,setPicked]=P.useState(()=>read()[id]||{})
  const turns=P.useMemo(()=>guessTold(source,picked),[source,picked])
  const pick=(turn,option)=>{
    const now={...picked,[turn]:option}
    setPicked(now)
    try{localStorage.setItem(guessKey,JSON.stringify({...read(),[id]:now}))}catch{}
  }
  return {turns,pick}
}
function GuessReply({options,pick}){
  const h=P.createElement
  return h('div',{className:'guess',role:'group',tabIndex:-1,'aria-label':'Твоё предположение'},
    h('b',null,'Как думаешь? Ошибиться здесь полезно'),
    options.map(([text],n)=>h('button',{key:n,type:'button',onClick:()=>pick(n)},h('span',null,BE(text)))))
}
function CommandLine({commands,gap,done,at:place}){
  const h=P.createElement,field=P.useRef(null)
  const [at,next]=P.useState(0),[line,edit]=P.useState(''),[hint,say]=P.useState(''),[told,tell]=P.useState(!gap)
  // A phone would cover the message with its keyboard, so it waits for a tap.
  P.useEffect(()=>{if(matchMedia('(hover:hover)').matches)field.current?.focus({preventScroll:true})},[at])
  const enter=e=>{
    e.preventDefault()
    if(!line.trim())return say(told?'Набери команду из сообщения Аслана и нажми Enter.':gap.hint)
    if(![commands[at],...gap?.also||[]].some(wanted=>sameCommand(line,wanted)))return say(told||/[а-яё]/i.test(line[0])?commandHint(line,commands[at]):'Пока не то. '+gap.hint)
    if(at+1===commands.length)return done()
    next(at+1);edit('');say('')
  }
  return h('form',{className:'pilot-type',onSubmit:enter},
    h('label',{htmlFor:'pilot-type'},gap?'Пропущенный шаг. Какая команда нужна?':commands.length>1?'Введи команду '+(at+1)+' из '+commands.length:'Введи эту команду'),
    // On a small screen the message itself may be out of sight.
    told&&h('code',{className:'pilot-wanted'},commands[at]),
    h('div',null,h('span',{'aria-hidden':true},place?commands.slice(0,at).reduce(talkPlace,place)+' $':'$'),
      h('input',{id:'pilot-type',ref:field,value:line,autoComplete:'off',autoCapitalize:'off',autoCorrect:'off',spellCheck:false,maxLength:200,
        placeholder:'введи команду и нажми Enter',onChange:e=>{edit(e.target.value);say('')}}),
      h('button',{type:'submit'},'Enter ↵')),
    h('p',{role:'status'},hint),
    told?h('button',{type:'button',className:'pilot-skip',onClick:done},'Дальше без ввода'):
      h('button',{type:'button',className:'pilot-skip',onClick:()=>{tell(true);say(gap.hint+' Вот она: '+commands[at])}},'Показать команду'))
}
function PilotChat({id,dialogue,pick,parts,step,unlocked,seen,show,go,names,fast,setFast}){
  const h=P.createElement,log=P.useRef(null),panel=P.useRef(null)
  const [big,expand]=P.useState(false)
  const end=parts[step+1]?.[0]??dialogue.length
  const stop=fast?end:pilotThrough(dialogue,parts[step][0],end,'teacher')
  const count=Math.max(seen,stop)
  const history=useChatHistory(log,count)
  const limit=history.typing?history.cut:count
  // On a wide screen the commands go to the terminal on the right, as in every other lesson.
  const aside=useWideScreen()&&!big&&!fast
  const to=pilotThrough(dialogue,count,end,'student')
  const reply=dialogue.slice(count,to).map(t=>vx(t.text)).join('\n')
  const output=reply.startsWith('Вывод:\n'),guess=!fast&&dialogue[count]?.guess
  // The question typed for this very message; stepping back never asks again.
  const [typed,setTyped]=P.useState(-1)
  const asks=!fast&&typed!==count&&dialogue[count-1]?.type,gap=dialogue[count-1]?.gap
  const mark=P.useRef(seen&&seen<dialogue.length?step:null)
  const previous=P.useRef(step),wasFast=P.useRef(fast)
  P.useLayoutEffect(()=>{
    if(count>seen)show(count)
    if(!history.typing&&(previous.current!==step||mark.current===null||fast&&!wasFast.current)){
      history.section(log.current.querySelector('[data-part="'+step+'"]'))
      mark.current=step
    }
    previous.current=step
    wasFast.current=fast
  },[step,count,fast])
  P.useEffect(()=>{
    const sync=()=>expand(document.fullscreenElement===panel.current)
    const close=e=>{if(e.key==='Escape')expand(false)}
    document.addEventListener('fullscreenchange',sync)
    window.addEventListener('keydown',close)
    return ()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',close)}
  },[])
  async function fullscreen(){
    if(big){
      if(document.fullscreenElement===panel.current)await document.exitFullscreen()
      expand(false)
    }else{
      try{await panel.current.requestFullscreen()}catch{expand(true)}
    }
  }
  function advance(){
    if(history.typing)return
    if(count>=end){
      if(!fast&&step===unlocked&&step+1<parts.length)history.send(end)
      go(step+1)
      return
    }
    if(to===end && step+1<parts.length){
      if(history.send(to))go(step+1)
    }else{
      const next=pilotThrough(dialogue,to,end,'teacher')
      if(to===next||history.send(to))show(next)
    }
  }
  const jump=step? h('button',{type:'button',className:'pilot-back',disabled:history.typing,onClick:()=>go(step-1)},'← Назад'):
    h('a',{href:'#/lesson/'+(id-1),className:'fl-tip'},'← Урок '+(id-1))
  const fullName=big?'Свернуть чат':'Развернуть чат'
  const answered=()=>{if(/Вывод:/.test(reply))advance();else{setTyped(count);focusReply(()=>panel.current)}}
  const asking=!history.typing&&!!reply&&!!asks
  const lines=P.useMemo(()=>talkLines(dialogue,limit,asking),[dialogue,limit,asking])
  const line=asking&&h(CommandLine,{key:count,commands:asks,gap,done:answered,at:aside&&talkPrompt(dialogue,limit,asking)})
  const menu=P.useRef(null)
  return h(P.Fragment,null,h('section',{className:'fl-desk pilot-read'+(big?' chat-expanded':''),ref:panel,'aria-label':'Диалог с Асланом'},
    h('div',{className:'fl-bar pilot-chat-bar'},
      h('div',{className:'reader-place'},h('b',null,names[step]),h('small',null,'Этап '+(step+1)+' из '+parts.length),
        h('span',{className:'reader-road','aria-hidden':true},parts.map((_,i)=>h('i',{key:i,'data-state':i<unlocked&&i!==step?'done':i===step?'now':''})))),
      h('div',{className:'pilot-chat-tools'},
        h(ChatJump,{history}),
        h('details',{className:'reader-menu',ref:menu},h('summary',{'aria-label':'Все шаги урока',title:'Все шаги урока'},h('i'),h('i'),h('i')),
          h('div',null,...names.map((name,i)=>h('button',{key:name,type:'button',disabled:i>unlocked||history.typing,'aria-current':i===step?'step':undefined,onClick:()=>{menu.current.open=false;go(i)}},(i<unlocked?'✓ ':'')+name)),
            h('button',{type:'button',className:'pilot-mode',disabled:history.typing,'aria-pressed':fast,onClick:()=>{menu.current.open=false;history.stop();setFast(!fast)}},fast?'Вернуться к репликам':'Прочитать шаг целиком'))),
        h('button',{type:'button',className:'chat-expand',title:fullName,'aria-label':fullName,'aria-pressed':big,onClick:fullscreen},
          h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,'aria-hidden':true},
            h('path',{d:big?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6'}))))),
    h('div',{className:'pilot-thread'+(fast?' chat-transcript':''),ref:log,role:'log',tabIndex:0,'aria-label':'История диалога'},
      dialogue.slice(0,limit).map((t,i)=>{
        const section=parts.findIndex(([index])=>index===i)
        return h(P.Fragment,{key:i},
          section===-1?null:h('div',{className:'pilot-divider','data-part':section},names[section]),
          h('div',{className:'pilot-turn '+t.role,'data-line':i},
            h('b',null,t.role==='teacher'?'Аслан':viewSettings.label()),
            h('div',null,h(t.role==='teacher'?studioUI.Talk:studioUI.Reply,{text:pilotText(t),lead:t.lead}))))
      })),
    history.typing?h(ChatTyping):line?(aside?h('div',{className:'pilot-composer td-wait'},h(TalkWait,{gap})):
      h('div',{className:'pilot-composer pilot-command'},line)):guess?
      h('div',{className:'pilot-composer'},h(GuessReply,{key:count,options:guess,pick:n=>{pick(count,n);advance()}})):reply?
      h('div',{className:'pilot-composer'+(output?' with-output':'')},
        output&&h('pre',{className:'pilot-output',tabIndex:0,'aria-label':'Твой вывод перед отправкой'},reply),
        h('button',{className:'pilot-send',type:'button',onClick:advance},
          h('span',null,output?'Отправить вывод':reply),h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,'aria-hidden':true},
            h('path',{d:'M4 12h16m-7-7 7 7-7 7',strokeLinecap:'round',strokeLinejoin:'round'})))) :
      h('div',{className:'fl-foot'},jump,
        h('button',{type:'button',className:'fl-main pilot-next',onClick:advance},'Дальше: '+names[step+1]))),
    aside&&h(TalkDesk,{lines,whole:fast,ask:line,typing:history.typing}))
}

function Pilot({id,done}){
  const h=P.createElement, [action]=ri()
  const title=e0[0].lessons[id-1].title,{turns:dialogue,pick}=useGuesses(id,ox[id].dialogue),parts=P.useMemo(()=>pilotParts(id,dialogue),[id]),last=parts.length
  const [unlocked,unlock]=P.useState(()=>{
    if(pilotReady(id))return last
    const saved=Cv(dialogue,Wn.choices[id]||'').index
    return parts.findLastIndex(([start])=>start<=saved)
  })
  const [step,move]=P.useState(unlocked)
  const [fast,setFast]=P.useState(false)
  const [seen,show]=P.useState(()=>unlocked===last?dialogue.length:Cv(dialogue,Wn.choices[id]||'').index+1)
  const [input,edit]=P.useState('')
  const [log,write]=P.useState('')
  const [correct,pass]=P.useState(false)
  const [busy,wait]=P.useState(false)
  // A finished lesson opens on its result, so the way on is always in sight.
  const [xp,award]=P.useState(()=>done(id)&&pilotReady(id)?1:null)
  const [again]=P.useState(()=>done(id))
  const top=P.useRef(null)
  const recall=step===last,finished=xp!==null,wide=useWideScreen()
  // Fit the chat and its reply to the space left by the lesson route and toolbar.
  P.useLayoutEffect(()=>{
    if(recall||finished)return
    const page=top.current,desk=page.querySelector('.pilot-read')
    if(!desk)return
    const fit=()=>{
      if(desk.closest('body[data-school]')||desk.matches(':fullscreen,.chat-expanded'))return
      const topEdge=desk.getBoundingClientRect().top+window.scrollY
      page.style.setProperty('--first-offset',Math.ceil(topEdge+10)+'px')
    }
    const observer=new ResizeObserver(fit)
    for(const node of page.querySelectorAll('.fl-nav,.fl-top,.fl-instruction'))observer.observe(node)
    fit()
    window.addEventListener('resize',fit)
    return ()=>{observer.disconnect();window.removeEventListener('resize',fit)}
  },[id,recall,finished])
  const names=parts.map(x=>x[1]).concat('Самопроверка')
  P.useEffect(()=>{
    const cursor=parts[unlocked]?.[0]??dialogue.length
    const reached=unlocked===last?dialogue.length:Math.max(cursor,Math.min(seen,(parts[unlocked+1]?.[0]??dialogue.length)-1))
    const choices=pilotChoices(id,reached)
    // Keep an older bookmark within a section until the learner moves on.
    const old=Wn.choices[id]||''
    action({url:'open',id,step:Math.min(cursor,dialogue.length-1),choices:old.length>choices.length&&old.length<=pilotChoices(id).length?old:choices})
  },[action,id,unlocked,seen])
  function go(i){
    if(busy||i>unlocked+1||i>last||i<0)return
    unlock(Math.max(i,unlocked));move(i)
    if(finished){write('');pass(false)}
    award(null)
    if(i<last&&step<last&&!finished)return
    requestAnimationFrame(()=>{top.current?.focus({preventScroll:true});window.scrollTo(0,0)})
  }
  // Replay only the presentation. Keep the unlocked self-check, grade and saved bookmark.
  function replayChat(){
    setFast(false)
    show(0)
    go(0)
  }
  function change(value){edit(value);pass(false);write('')}
  async function submit(complete){
    if(busy||!recall||complete&&!correct)return
    wait(true)
    try{
      const data=await action({url:complete?'complete':'run',id,command:input}).unwrap()
      if(complete){
        award(data.xp);edit('');pass(false);write('')
      }else if(data.first){write(recallFirst.mark+data.output);edit('')}
      else{write(data.output);pass(true)}
    }catch(e){write(e.data?.error||'Не получилось проверить. Попробуй ещё раз.');pass(false)}
    finally{wait(false)}
  }
  const link=(href,text,className='fl-tip')=>h('a',{href,className},text)
  const button=(label,onClick,className='fl-main')=>h('button',{type:'button',onClick,className,disabled:busy},label)
  const review=()=>h(PilotChat,{id,dialogue,pick,parts,step,unlocked,seen,show,go,names,fast,setFast})
  const test=()=>h('div',{className:'fl-desk workbench recall pilot-test'},
    h('div',{className:'fl-bar'},h('b',null,'student@daymayr'),h('span',null,'тренажёр в браузере')),
    h(recallUI.Prompt,{id,input,update:change}),
    h('div',{className:'codeArea'},h('label',{htmlFor:'pilot-input'},'$'),
      h('textarea',{id:'pilot-input',value:input,rows:1,readOnly:busy,autoComplete:'off',spellCheck:false,autoCapitalize:'off',
        'aria-label':'Команда Linux','aria-describedby':'recall-task',placeholder:'введи команду и нажми Enter',maxLength:8192,
        onChange:e=>change(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();if(!e.repeat&&!correct)submit(false)}}}),
      !correct&&button('Проверить ↵',()=>submit(false),'fl-main execute')),
    h(recallUI.Feedback,{id,passed:correct,log}),
    correct&&button('Завершить разбор →',()=>submit(true),'fl-main full'))
  const guide=fast?'Весь шаг перед тобой. Пролистай вверх, если хочешь перечитать прошлые сообщения.':'Команды набирай в строке под сообщением. Чтобы ответить Аслану, нажми на свою реплику внизу. Историю можно листать вверх.'
  if(finished)return h(P.Fragment,null,h(studioUI.LessonHeader,{id}),h(strictUI.Finish,{id,repeated:xp===0,again:replayChat}))
  return h(P.Fragment,null,h('section',{className:'fl pilot'+(recall?'':' in-chat')+(wide&&!recall&&!fast?' pilot-wide':''),ref:top,tabIndex:-1},
    h(PilotTop,{id,title,step:done(id)?last+1:unlocked,count:last+1}),
    h('div',{className:'fl-grid'},
      h('div',{className:'fl-instruction'},
        h('div',{className:'fl-label'},(again?'Повтор · ':'')+'Шаг '+(step+1)+' из '+(last+1)),
        h('h2',null,names[step]),
        h('p',null,recall?'Теперь твоя очередь. Введи команду по памяти. Подсказки можно открыть в любой момент.':guide),
        recall&&button('← К переписке',()=>go(last-1),'fl-tip'),
        recall&&button('Пройти диалог заново',replayChat,'fl-tip'),
        h(PilotSteps,{names,step,unlocked:done(id)?last+1:unlocked,go,guide:recall?null:guide})),
      recall?test():review())))
}
