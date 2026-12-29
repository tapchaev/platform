// The right side of a lesson while the talk goes on: one terminal with everything
// the student has typed and what the server answered. Taken from the dialogue itself.
function talkCode(text){
  const fenced=[...text.matchAll(/^```\w*\n([\s\S]*?)^```/gm)].map(m=>m[1].trim())
  if(fenced.length)return fenced
  const parts=(sourceBlocks(text)||[]).filter(p=>p.code!==undefined).map(p=>p.code.trim())
  if(parts.length)return parts
  return text.split(/\n\n+/).slice(1).map(p=>p.trim()).filter(p=>/^[a-z.~/$][^А-Яа-яё]*$/i.test(p))
}
// Turns up to `end`. The command of an open question is not shown before it is typed.
function talkLines(turns,end,open){
  const out=[]
  for(let i=0;i<end;i++){
    const turn=turns[i],next=turns[i+1]
    if(turn.role==='teacher'){
      if(turn.type){
        if(!open||i<end-1)out.push(...turn.type.map(cmd=>({cmd})))
      }else if(next?.role==='student'&&/Вывод:/.test(next.text)&&i<end-1)out.push(...talkCode(turn.text).map(cmd=>({cmd})))
    }else{
      const answer=turn.text.split('\n\nОтвет: ')[0].match(/Вывод:\s*([\s\S]+)/)?.[1].replace(/`/g,'').trimEnd()
      // An answer without its command would puzzle more than help.
      if(answer&&out.length&&out.at(-1).cmd)out.push({text:answer})
    }
  }
  return out
}
const wideScreen=matchMedia('(min-width:851px)')
function useWideScreen(){
  return P.useSyncExternalStore(notify=>{
    wideScreen.addEventListener('change',notify)
    return ()=>wideScreen.removeEventListener('change',notify)
  },()=>wideScreen.matches)
}
function TalkDesk({lines,ask,typing,over,skip}){
  const h=P.createElement,log=P.useRef(null)
  P.useLayoutEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[lines.length,!!ask])
  return h('section',{className:'workbench talk-desk','aria-label':'Терминал разбора','data-ask':!!ask},
    h('div',{className:'editorHead'},h('b',null,'student@daymayr',h('i',null,'тренажёр в браузере')),
      skip&&h('button',{type:'button',className:'td-skip',title:'Знаю тему, начать самопроверку сейчас',onClick:skip},'Сразу к самопроверке')),
    h('div',{className:'td-log',ref:log,tabIndex:0,role:'log','aria-label':'Команды разбора'},
      lines.length?lines.map((line,i)=>line.cmd?h('pre',{key:i,className:'td-cmd'},line.cmd):h('pre',{key:i,className:'td-out'},line.text)):
        h('p',null,'Здесь появятся команды, которые ты наберёшь, и ответы сервера.')),
    h('div',{className:'td-line'},ask||h('p',null,typing?'Аслан отвечает…':over?'Разбор окончен.':'Сейчас прочитай Аслана и ответь ему слева.')))
}
// The place of the reply under the talk while the terminal waits for a command.
function TalkWait({gap}){
  const h=P.createElement
  return h('p',null,gap?'Какая команда здесь нужна? Набери её справа':'Набери эту команду в терминале справа',
    h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M4 12h16m-7-7 7 7-7 7'})))
}
