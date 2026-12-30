import {stages as exported} from './reader-stages.mjs'
import {topics} from './topics/index.mjs'
import {chapters} from './path.mjs'

// Stages are keyed by the number of the lesson, dialogues by its export ID.
const order=chapters.flatMap(c=>c.ids)
const stages={...exported,...Object.fromEntries(Object.entries(topics).map(([id,t])=>[order.indexOf(Number(id))+1,t.stages]))}

// Adapt only the presentation of the exported React lesson. Each replacement
// must match once, so a changed source export fails the build explicitly.
export function addReader(change,file,changeBetween){
  change('function zE({lesson:o','const readerStages='+JSON.stringify(stages)+';\n'+file('school/chat.js')+'\n'+file('school/talk-desk.js')+'\n'+file('school/reader.js')+'\nfunction zE({lesson:o')
  change('const{messages:k,reply:E}=Cv(l,c),H=P.useRef(null),','const H=P.useRef(null),')
  change('P.useLayoutEffect(()=>{const B=H.current,re=B.querySelector(".turn.learner:last-of-type")??B.lastElementChild;B.scrollTop=c?Math.min(B.scrollHeight-B.clientHeight,Math.max(0,re.offsetTop-90)):0},[c,j]);',
    'const reader=useLessonReader(l,c,H,i,o.id),{messages:k,reply:E}=reader;'+
    // The self-check waits for the end of the talk: two command lines at once left a newcomer guessing where to type.
    'const[early,knows]=P.useState(!1),locked=!early&&!T&&!reader.done&&!schoolPath.completedLessons().has(o.id),openCheck=B=>{w(B),knows(!0)},wide=useWideScreen(),aside=locked&&wide&&reader.commands;')
  change('p.jsxs("section",{className:"workbench recall",','aside?p.jsx(TalkDesk,{lines:reader.lines,whole:reader.whole,typing:reader.history.typing,skip:()=>{openCheck(!0),reader.focusInput()},ask:reader.asks&&p.jsx(CommandLine,{at:reader.at,commands:reader.asks.type,gap:reader.asks.gap,done:reader.entered},c)}):locked?p.jsx(ReaderGate,{reader,id:o.id,start:()=>{openCheck(!0),reader.focusInput()}}):p.jsxs("section",{className:"workbench recall",')
  change('p.jsx("b",{children:"Диалог с учителем"})','p.jsx(ReaderControl,{reader})')
  change('disabled:h||!c,onClick:()=>C(!R)','title:"Начать разбор заново",className:"reader-first","aria-expanded":!!R,"aria-label":"Сначала, начать разбор заново",disabled:reader.whole||reader.history.typing||h||!c,onClick:()=>C(!R)')
  change('R&&p.jsxs("div",{className:"restart"','R&&!reader.whole&&p.jsxs("div",{className:"restart"')
  change('!E&&p.jsxs("div",{className:"finalProject",children:[p.jsxs("b",{children:["Самостоятельное задание · ",u]}),p.jsx(studioUI.Brief,{text:OE(d)})]})',
    '!E&&!reader.history.typing&&p.jsx(EndDialogue,{reader,project:u,brief:d,openCode:openCheck,id:o.id,exitFull:J?V:null})')
  change('E&&p.jsx("div",{className:"responses",children:',
    'reader.guide?p.jsx(ReaderStages,{reader,openCode:openCheck}):null,reader.history.typing?p.jsx(ChatTyping,{}):reader.asks&&aside?p.jsx("div",{className:"responses td-wait",children:p.jsx(TalkWait,{gap:reader.asks.gap})}):reader.asks?p.jsx("div",{className:"responses pilot-command",children:p.jsx(CommandLine,{commands:reader.asks.type,gap:reader.asks.gap,done:reader.entered},c)}):reader.guess?p.jsx("div",{className:"responses",children:p.jsx(GuessReply,{options:reader.guess,pick:reader.pick},c)}):!reader.whole&&E&&p.jsx("div",{className:"responses"+(E.length>120||E.includes("\\n")?" long-answer":""),children:')
  change('p.jsx("b",{children:viewSettings.label()}),p.jsxs("button",{disabled:h,onClick:()=>{C(!1),i(c+"n")},children:[p.jsx("span",{children:E})',
    'p.jsx("b",{children:reader.step===1?"Нажми, чтобы ответить Аслану":"Твой ответ"}),(E.length>120||E.includes("\\n"))&&p.jsx("div",{className:"response-copy",tabIndex:0,children:readerAnswer(E)},c),p.jsxs("button",{disabled:h,onClick:()=>{C(!1),reader.send()},children:[p.jsx("span",{children:E.length>120||E.includes("\\n")?"Дальше":readerAnswer(E)})')
  change('p.jsx(studioUI.Talk,{text:l.text,lead:l.lead})','p.jsx(c?studioUI.Reply:studioUI.Talk,{text:l.text,lead:l.lead})')
  change('k.map((B,re)=>p.jsx(LE,{turn:B},re))','k.map((B,re)=>p.jsxs(P.Fragment,{children:[reader.marks.has(re)&&p.jsx(ReaderStop,{reader,stage:reader.marks.get(re)}),p.jsx(LE,{turn:B})]},re))')
  change('className:"thread",ref:H','className:"thread"+(reader.whole?" chat-transcript":""),ref:H')
  // One menu instead of a row of tools. Scrolling back replaces the old step-back button.
  change('p.jsx(ReaderControl,{reader}),p.jsxs("div",{children:[p.jsx("button",{title:"Вернуться на шаг назад","aria-label":"Назад",disabled:h||!c,onClick:()=>i(c.slice(0,-1)),children:p.jsx(dE,{})}),p.jsxs("button"','p.jsx(ReaderControl,{reader,restart:p.jsxs("button"')
  change('" Сначала"]}),G]})]}),','" Начать заново"]})}),G]}),')
  change('onClick:()=>{i(""),C(!1)}','onClick:()=>{reader.history.stop();schoolPath.restart(o.id);i(""),C(!1);H.current?.focus({preventScroll:true})}')
  change('onClick:()=>C(!1),children:"Отмена"','autoFocus:true,onClick:()=>{C(!1);H.current?.closest(".chat")?.querySelector(".reader-menu summary")?.focus({preventScroll:true})},children:"Отмена"')
  change('j?"К диалогу":"Редактор и консоль"','j?"К разбору":"Самопроверка"')
  // The first half of a self-check clears the line and opens the second one.
  change('R("$ "+X+`\n`+V.output),j(X)','V.first?(E(""),R(recallFirst.mark+V.output)):(R("$ "+X+`\n`+V.output),j(X))')
  change('_(X.xp),window.scrollTo(0,0)','recallFirst.reset(l),_(X.xp),window.scrollTo(0,0)')
  change('children:"Редактор · Bash"','children:["student@daymayr",p.jsx("i",{children:"тренажёр в браузере"},"where")]')
  change('className:"screenToggle","aria-pressed":J','className:"screenToggle","aria-label":J?"Свернуть":"Полный экран","aria-pressed":J')
  change('onClick:()=>w(!j),children:j?', 'onClick:()=>{openCheck(!j);if(!j)reader.focusInput()},children:j?')
  change('U?p.jsx(j0,{}):p.jsx(yv,{})," Запустить"','U?p.jsx(j0,{}):p.jsx(yv,{})," Проверить"')
  change('children:"Завершить урок ✓"','children:"Закончить урок ✓"')
  // The exported reward (gift, points and the wolf) gives way to the common ending.
  changeBetween('return w!==void 0?p.jsxs(p.Fragment,{children:[J,','p.jsx(mi,{courses:o})]})]})',
    'return w!==void 0?p.jsxs(p.Fragment,{children:[J,p.jsx(strictUI.Finish,{id:l,repeated:!w,again:()=>{schoolPath.restart(l),D(""),j(""),R(""),_(void 0),window.scrollTo(0,0)}})]})')
  change('p.jsx("span",{className:"badge",children:u(l)?"Повторение":"+100 XP"})','u(l)?p.jsx(studioUI.Done,{id:l}):null')
}
