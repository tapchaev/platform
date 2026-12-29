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
  return h('section',{className:'workbench talk-desk','aria-label':'Терминал разбора','data-ask':!!ask},
    h('div',{className:'editorHead'},h('b',null,'student@daymayr',h('i',null,'тренажёр в браузере')),
      skip&&h('button',{type:'button',className:'td-skip',title:'Знаю тему, начать самопроверку сейчас',onClick:skip},'Сразу к самопроверке')),
    h('div',{className:'td-log',ref:log,tabIndex:0,role:'log','aria-label':'Команды разбора'},
      lines.length?lines.map((line,i)=>line.cmd?h('pre',{key:i,className:'td-cmd','data-at':line.at},line.cmd):h('pre',{key:i,className:'td-out'},line.text)):
        h('p',null,'Здесь появятся команды, которые ты наберёшь, и ответы сервера.')),
    h('div',{className:'td-line'},ask||h('p',null,typing?'Аслан отвечает…':over?'Разбор окончен.':'Сейчас прочитай Аслана и ответь ему слева.')))
}
// The place of the reply under the talk while the terminal waits for a command.
function TalkWait({gap}){
  const h=P.createElement
  return h('p',null,gap?'Какая команда здесь нужна? Набери её справа':'Набери эту команду в терминале справа',
    h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M4 12h16m-7-7 7 7-7 7'})))
}
