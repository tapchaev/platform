import {stages} from './reader-stages.mjs'

// Adapt only the presentation of the exported React lesson. Each replacement
// must match once, so a changed source export fails the build explicitly.
export function addReader(change,file){
  change('function zE({lesson:o','const readerStages='+JSON.stringify(stages)+';\n'+file('school/chat.js')+'\n'+file('school/reader.js')+'\nfunction zE({lesson:o')
  change('const{messages:k,reply:E}=Cv(l,c),H=P.useRef(null),','const H=P.useRef(null),')
  change('P.useLayoutEffect(()=>{const B=H.current,re=B.querySelector(".turn.learner:last-of-type")??B.lastElementChild;B.scrollTop=c?Math.min(B.scrollHeight-B.clientHeight,Math.max(0,re.offsetTop-90)):0},[c,j]);',
    'const reader=useLessonReader(l,c,H,i,o.id),{messages:k,reply:E}=reader;')
  change('p.jsx("b",{children:"Диалог с учителем"})','p.jsx(ReaderControl,{reader})')
  change('disabled:h||!c,onClick:()=>C(!R)','title:"Начать разбор заново",className:"reader-first","aria-expanded":!!R,"aria-label":"Сначала, начать разбор заново",disabled:reader.whole||reader.history.typing||h||!c,onClick:()=>C(!R)')
  change('R&&p.jsxs("div",{className:"restart"','R&&!reader.whole&&p.jsxs("div",{className:"restart"')
  change('!E&&p.jsxs("div",{className:"finalProject",children:[p.jsxs("b",{children:["Самостоятельное задание · ",u]}),p.jsx(studioUI.Brief,{text:OE(d)})]})',
    '!E&&!reader.history.typing&&p.jsx(EndDialogue,{reader,project:u,brief:d,openCode:w,id:o.id,exitFull:J?V:null})')
  change('E&&p.jsx("div",{className:"responses",children:',
    'reader.guide?p.jsx(ReaderStages,{reader,openCode:w}):null,reader.history.typing?p.jsx(ChatTyping,{}):!reader.whole&&E&&p.jsx("div",{className:"responses"+(E.length>120||E.includes("\\n")?" long-answer":""),children:')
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
  change('children:"Редактор · Bash"','children:["student@daymayr",p.jsx("i",{children:"тренажёр в браузере"},"where")]')
  change('children:"Отдельное упражнение · симулятор"','children:o.id===6||o.id===25?"Самопроверка · под student используй sudo, под root — без него":[28,29,7,19,40,32,33,14,31,26,18,38].includes(o.id)?"Самопроверка · симулятор Linux":"Самопроверка · точное совпадение"')
  change('children:"💡 Помоги"','children:"Подсказка"')
  change('children:"Что не так?"','title:"При ошибке покажем правильную команду",children:"Сравнить с ответом"')
  change('className:"screenToggle","aria-pressed":J','className:"screenToggle","aria-label":J?"Свернуть":"Полный экран","aria-pressed":J')
  change('onClick:()=>w(!j),children:j?', 'onClick:()=>{w(!j);if(!j)reader.focusInput()},children:j?')
  change('children:"Разбор"','children:"Покажи решение"')
  change('U?p.jsx(j0,{}):p.jsx(yv,{})," Запустить"','U?p.jsx(j0,{}):p.jsx(yv,{})," Проверить"')
  change('Команда совпадает. Нажми «Запустить».','Команда совпадает. Нажми «Проверить».')
  change('children:"Завершить урок ✓"','children:"Завершить разбор ✓"')
  change('children:w?"Урок пройден!":"Урок повторён!"','children:w?"Разбор пройден!":"Разбор повторён!"')
  change('className:"primary",to:W&&v.lessons.includes(W)?','className:courseLab.credited(l)?"primary":"sp-text",to:W&&v.lessons.includes(W)?')
  change('children:u(l)?"Повторение":"+100 XP"','children:u(l)?"Разбор пройден":null')
  change('W=v.lessons.find(X=>X.id!==l&&!u(X.id))??(d?.id!==l?d:c.find(X=>X.id!==l&&!u(X.id)))',
    'W=v.lessons.slice(v.lessons.indexOf(f)+1).find(X=>!u(X.id))??v.lessons.find(X=>X.id!==l&&!u(X.id))')
  change('W&&v.lessons.includes(W)?"Следующий урок":"К итогам главы"',
    'W?(schoolPath.number(W.id)<schoolPath.number(l)?"К пропущенному уроку ":"Следующий урок · ")+schoolPath.number(W.id):"К итогам главы"')
}
