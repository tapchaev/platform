// The interview is a conversation: Aslan asks, a tap is the answer, the next question follows at once.
function createInterview(React,{rich,mix},{topicOf,lesson,lessonName}){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  const praise=['Да.','Так и есть.','Согласен.']
  const quoted=text=>/^`[^`]+`$/.test(text)?rich(text):h(React.Fragment,null,'«',rich(text),'»')
  const Aslan=({children})=>div('iv-msg',h('i',{className:'iv-face',role:'img','aria-label':'Аслан'}),div('iv-text',children))
  function Reply({card,text,at}){
    const right=card.options[0]
    if(text===right)return h('p',null,praise[at%praise.length]+' ',rich(card.why))
    return h('p',null,text===null?'Хорошо, что говоришь прямо. ':'Нет. ','Правильный ответ: ',quoted(right),'. ',rich(card.why))
  }
  // What went well and what to repeat, by topic. One question never proves the whole topic.
  function Summary({deck,given}){
    const missed=deck.filter((card,i)=>given[i]!==card.options[0])
    const repeat=[...new Map(missed.map(card=>[card.lesson,card])).values()]
    const names=[...new Set(deck.map(card=>topicOf(card.lesson)))],bad=new Set(missed.map(card=>topicOf(card.lesson)))
    const good=names.filter(t=>!bad.has(t))
    return div('iv-sum',
      good.length>0&&div('',h('h3',{'data-is':'yes'},'Получилось'),h('p',null,good.map(t=>t.name).join(', '))),
      bad.size>0&&div('',h('h3',{'data-is':'no'},'Подтянуть'),h('ul',null,...names.filter(t=>bad.has(t)).map(t=>h('li',{key:t.id},t.name,
        ...repeat.filter(card=>topicOf(card.lesson)===t).map(card=>h('a',{key:card.lesson,href:lesson(card)},lessonName(card))))))))
  }
  return function Interview({deck,intro,save,onStep,more}){
    const [options]=React.useState(()=>deck.map(card=>mix(card.options)))
    const [given,give]=React.useState([])
    const heading=React.useRef(null),mine=React.useRef(null)
    React.useLayoutEffect(()=>{
      onStep(given.length)
      if(!given.length)return
      heading.current.focus({preventScroll:true})
      mine.current.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})
    },[given])
    function answer(text){
      const card=deck[given.length]
      save(card,text===card.options[0])
      give(given.concat(text))
    }
    const last=given.length,right=deck.filter((card,i)=>given[i]===card.options[0]).length
    const ask=i=>h(React.Fragment,null,
      h('h2',{ref:i===last?heading:null,tabIndex:-1},rich(deck[i].question)),
      i===last&&div('iv-options',...options[i].map(text=>h('button',{key:text,type:'button',onClick:()=>answer(text)},h('span',null,rich(text)))),
        h('button',{type:'button',className:'iv-dunno',onClick:()=>answer(null)},'Не знаю')))
    const end=()=>h(React.Fragment,null,
      h('h2',{ref:heading,tabIndex:-1},right<deck.length?'Верно '+right+' из '+deck.length:deck.length>1?'Все ответы верные':'Теперь верно'),
      h(Summary,{deck,given}),
      div('iv-act',h('a',{className:'tr-go',href:'#/profile'},'Вернуться в «Мой прогресс»'),more(deck)))
    // A held Enter answers once, it must not press the option that has just appeared.
    return h('div',{className:'iv-sheet',role:'log','data-question':deck[last]?.id,onKeyDown:e=>{if(e.repeat&&e.key==='Enter')e.preventDefault()}},
      h(Aslan,null,h('p',null,intro),ask(0)),
      ...given.map((text,i)=>h(React.Fragment,{key:deck[i].id},
        h('div',{className:'iv-msg iv-me',ref:i===last-1?mine:null},h('i',{'aria-hidden':true}),
          h('p',{'data-is':text===deck[i].options[0]?'yes':text===null?undefined:'no'},h('span',{className:'qz-sr'},'Твой ответ: '),text===null?'Не знаю':rich(text))),
        h(Aslan,null,h(Reply,{card:deck[i],text,at:i}),i+1<deck.length?ask(i+1):end()))))
  }
}
