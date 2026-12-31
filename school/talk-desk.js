// The right side of a lesson while the talk goes on: one terminal with everything
// the student has typed and what the server answered. Taken from the dialogue itself.
function talkCode(text){
  const fenced=[...text.matchAll(/^```\w*\n([\s\S]*?)^```/gm)].map(m=>m[1].trim())
  if(fenced.length)return fenced
  const parts=(sourceBlocks(text)||[]).filter(p=>p.code!==undefined).map(p=>p.code.trim())
  if(parts.length)return parts
  return text.split(/\n\n+/).slice(1).map(p=>p.trim()).filter(p=>/^[a-z.~/$][^А-Яа-яё]*$/i.test(p))
}
// The folder after a command, so that the prompt teaches where the student is.
function talkPlace(at,command){
  for(const part of command.split(/&&|;|\n/)){
    const [name,to='~']=part.trim().split(/\s+/)
    if(/^(?:ssh|exit)$/.test(name)||/^\s*(?:sudo\s+-i|sudo\s+su|su\s+-)/.test(part))at='~'
    if(name!=='cd'||to==='-')continue
    const path=to.replace(/["']/g,'')
    if(/^~/.test(path)){at=path.replace(/(.)\/+$/,'$1');continue}
    const steps=path[0]==='/'?[]:(at[0]==='~'?'/home/student'+at.slice(1):at).split('/').filter(Boolean)
    for(const step of path.split('/')){
      if(step==='..')steps.pop()
      else if(step&&step!=='.')steps.push(step)
    }
    at=('/'+steps.join('/')).replace(/^\/home\/student(?=\/|$)/,'~')
  }
  return at
}
const talkHome=path=>path.replace(/^\/home\/[\w.]+(?=\/|$)/,'~')
// The folder printed by pwd in the talk itself, or nothing.
const talkPwd=turn=>{const path=turn?.text.match(/Вывод:\s*`?(\/[^\s`]*)/)?.[1];return path&&talkHome(path)}
// Turns up to `end`. The command of an open question is not shown before it is typed.
const talkLines=(turns,end,open)=>talkWalk(turns,end,open).out
const talkPrompt=(turns,end,open)=>talkWalk(turns,end,open).at
function talkWalk(turns,end,open){
  const out=[],commands=turn=>turn.type||(turn.role==='teacher'?talkCode(turn.text):[])
  // Some talks begin inside a project: the first pwd before any cd tells where.
  const first=turns.findIndex(turn=>commands(turn).some(cmd=>/^(?:pwd$|cd\b)/.test(cmd)))
  let at=commands(turns[first]||{}).includes('pwd')&&talkPwd(turns[first+1])||'~',i=0
  const run=cmd=>{if(cmd==='pwd')at=talkPwd(turns[i+1])||at;out.push({cmd,at});at=talkPlace(at,cmd)}
  for(;i<end;i++){
    const turn=turns[i],next=turns[i+1]
    if(turn.role==='teacher'){
      if(turn.type){
        if(!open||i<end-1)turn.type.forEach(run)
      }else if(next?.role==='student'&&i<end-1){
        // cd prints nothing, yet everything after it happens in another folder.
        const code=talkCode(turn.text)
        if(/Вывод:/.test(next.text)||code.length&&code.every(cmd=>/^cd\s\S+$/.test(cmd)))code.forEach(run)
      }
    }else{
      const answer=turn.text.split('\n\nОтвет: ')[0].match(/Вывод:\s*([\s\S]+)/)?.[1].replace(/`/g,'').trimEnd()
      // An answer without its command would puzzle more than help.
      if(answer&&out.length&&out.at(-1).cmd)out.push({text:answer})
    }
  }
  if(open&&turns[end-1]?.type?.[0]==='pwd')at=talkPwd(turns[end])||at
  return {out,at}
}
// The answers now on the right are not printed a second time in the talk.
const deskAnswers={now:new Set(),heard:new Set(),
  put(lines){
    const next=new Set(lines.filter(l=>l.text).map(l=>l.text.trim()))
    if(next.size===this.now.size&&[...next].every(t=>this.now.has(t)))return
    this.now=next
    for(const tell of this.heard)tell()
  }}
function useDeskAnswer(text){
  const now=P.useSyncExternalStore(tell=>{deskAnswers.heard.add(tell);return ()=>deskAnswers.heard.delete(tell)},()=>deskAnswers.now)
  const [output,said]=text.split('\n\nОтвет: '),parts=output.match(/^([\s\S]*?)Вывод:\s*([\s\S]+)/)
  return parts&&now.has(parts[2].replace(/`/g,'').trim())?{lead:parts[1].trim(),said}:null
}
const wideScreen=matchMedia('(min-width:851px)')
function useWideScreen(){
  return P.useSyncExternalStore(notify=>{
    wideScreen.addEventListener('change',notify)
    return ()=>wideScreen.removeEventListener('change',notify)
  },()=>wideScreen.matches)
}
function TalkDesk({lines,ask,typing,over,skip,whole}){
  const h=P.createElement,log=P.useRef(null)
  P.useLayoutEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[lines.length,!!ask])
  P.useLayoutEffect(()=>{deskAnswers.put(whole?[]:lines)},[lines,whole])
  P.useEffect(()=>()=>deskAnswers.put([]),[])
  // A click anywhere in the terminal puts the cursor on its line, a selection stays.
  const focus=()=>{if(!String(getSelection()))log.current.querySelector('input')?.focus({preventScroll:true})}
  return h('section',{className:'workbench talk-desk','aria-label':'Терминал разбора'},
    h('div',{className:'editorHead'},h('b',null,'student@daymayr',h('i',null,'тренажёр в браузере')),
      skip&&h('button',{type:'button',className:'td-skip',title:'Знаю тему, начать самопроверку сейчас',onClick:skip},'Сразу к самопроверке')),
    h('div',{className:'td-log',ref:log,tabIndex:ask?-1:0,role:'log','aria-label':'Команды разбора',onClick:focus},
      lines.map((line,i)=>line.cmd?h('pre',{key:i,className:'td-cmd','data-at':line.at},line.cmd):h('pre',{key:i,className:'td-out'},line.text)),
      ask||!lines.length&&h('p',null,'Здесь ты будешь набирать команды, а сервер отвечать.')),
    h('div',{className:'td-line'},h('p',null,typing?'Аслан отвечает…':over?'Разбор окончен.':ask?'Набери команду Аслана и нажми Enter.':'Прочитай Аслана и ответь ему слева.')))
}
// The line of the terminal itself: every command of the talk is typed here.
function TermLine({commands,done,at:place}){
  const h=P.createElement,field=P.useRef(null)
  const [at,next]=P.useState(0),[line,edit]=P.useState(''),[hint,say]=P.useState('')
  // A phone would cover the message with its keyboard, so it waits for a tap.
  P.useEffect(()=>{if(matchMedia('(hover:hover)').matches)field.current?.focus({preventScroll:true})},[at])
  const where=n=>commands.slice(0,n).reduce(talkPlace,place)
  const enter=e=>{
    e.preventDefault()
    if(!line.trim())return say('Строка пустая. Набери команду из сообщения Аслана.')
    if(!sameCommand(line,commands[at]))return say(commandHint(line,commands[at]))
    if(at+1===commands.length)return done()
    next(at+1);edit('');say('')
  }
  return h('form',{className:'td-form',onSubmit:enter},
    commands.slice(0,at).map((cmd,i)=>h('pre',{key:i,className:'td-cmd','data-at':where(i)},cmd)),
    h('div',null,h('label',{htmlFor:'td-in'},where(at)+' $'),
      h('input',{id:'td-in',ref:field,value:line,autoComplete:'off',autoCapitalize:'off',autoCorrect:'off',spellCheck:false,maxLength:200,enterKeyHint:'go',
        'aria-label':'Команда для сервера','aria-describedby':'td-hint',placeholder:'набери команду',onChange:e=>{edit(e.target.value);say('')}}),
      h('button',{type:'submit','aria-label':'Выполнить'},'↵')),
    h('p',{id:'td-hint',role:'status'},hint||commands.length>1&&'Команда '+(at+1)+' из '+commands.length))
}
// The place of the reply under the talk while the terminal waits for a command.
function TalkWait(){
  const h=P.createElement
  return h('p',{className:'td-wait'},'Твой ход: набери команду в терминале справа')
}
