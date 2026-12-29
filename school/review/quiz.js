// One question, four answers, one of them right. A tap is the answer.
// The end of a lesson and LPIC-1 share this block. The interview has its own.
function createQuiz(React){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  // A short word like -rw-r----- must not break at its dashes.
  const rich=text=>text.split('`').map((part,i)=>i%2?h('code',{key:i,style:/^\S{1,16}$/.test(part)?{whiteSpace:'nowrap'}:undefined},part):part)
  function mix(list){
    const all=list.slice()
    for(let i=all.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1)),kept=all[i]
      all[i]=all[j]
      all[j]=kept
    }
    return all
  }
  // LPIC-1 keeps bare commands without backticks. Russian text stays a sentence.
  const show=(item,text)=>!item.bare?rich(text):/[а-яё]/i.test(text)?text:h('code',null,text)
  function Question({item,label,at,total,calm,first,save,next,link}){
    const [options]=React.useState(()=>item.options&&mix(item.options))
    const [draft,write]=React.useState(''),[chosen,choose]=React.useState(null)
    const heading=React.useRef(null),onward=React.useRef(null)
    const right=item.fill?item.fill[0]:item.options[0]
    const ok=item.fill?item.fill.includes(chosen):chosen===right
    // The first question of a round never takes the focus from the page around it.
    React.useLayoutEffect(()=>{if(!first)heading.current.focus({preventScroll:true})},[])
    React.useLayoutEffect(()=>{
      if(chosen===null)return
      onward.current.focus({preventScroll:true})
      onward.current.scrollIntoView({block:'nearest'})
    },[chosen])
    function answer(value){
      if(chosen!==null||!value)return
      choose(value)
      save(item,item.fill?item.fill.includes(value):value===right)
    }
    // A held Enter answers once, it must not press the button that has just appeared.
    return h('div',{className:'qz-card','data-question':item.id,onKeyDown:e=>{if(e.repeat&&e.key==='Enter')e.preventDefault()}},
      div('qz-line',h('span',null,label),h('span',null,(at+1)+' из '+total)),
      h('h2',{ref:heading,tabIndex:-1},item.bare?item.question:rich(item.question)),
      item.fill?h('form',{className:'qz-form',onSubmit:e=>{e.preventDefault();answer(draft.trim())}},
        h('label',{htmlFor:'qz-answer'},item.prompt.includes('___')?h(React.Fragment,null,'Впиши пропущенную часть команды ',h('code',null,item.prompt)):item.prompt),
        h('input',{id:'qz-answer',value:draft,onChange:e=>write(e.target.value),disabled:chosen!==null,maxLength:100,
          autoComplete:'off',spellCheck:false,autoCorrect:'off',autoCapitalize:'off'}),
        chosen===null&&h('button',{type:'submit',className:'qz-calm',disabled:!draft.trim()},'Проверить')):
      h('ul',{className:'qz-options'},...options.map(text=>h('li',{key:text},
        h('button',{type:'button',disabled:chosen!==null,onClick:()=>answer(text),
          'data-is':chosen===null?undefined:text===right?'yes':text===chosen?'no':undefined},
          h('span',null,show(item,text)),chosen!==null&&(text===right?h('b',null,'Верно'):text===chosen&&h('b',null,'Твой ответ')))))),
      h('div',{role:'status'},chosen!==null&&h('p',{className:'qz-why'},
        h('span',{className:item.fill?'':'qz-sr'},ok?'Верно. ':'Правильный ответ: ',!ok&&show(item,right),!ok&&'. '),item.bare?item.why:rich(item.why))),
      chosen!==null&&div('qz-act',
        h('button',{type:'button',ref:onward,className:calm?'qz-calm':'tr-go',onClick:()=>next(ok)},at+1<total?'Следующий вопрос':'Готово'),
        !ok&&link?.(item)))
  }
  // A round is frozen when it opens: answers change the queue, not the questions on screen.
  function Round({deck,label,save,calm,link,end,resumed}){
    const [round,set]=React.useState({deck,answers:[],run:0})
    const {answers,run}=round,item=round.deck[answers.length]
    const over=React.useRef(null)
    React.useLayoutEffect(()=>{
      if(item)return
      over.current.focus({preventScroll:true})
      over.current.scrollIntoView({block:'nearest'})
    },[!item])
    if(item)return h(Question,{key:run+'-'+item.id,item,label:label(item),at:answers.length,total:round.deck.length,calm,link,
      first:!resumed&&!run&&!answers.length,save:run&&round.again?()=>{}:save,next:ok=>set({...round,answers:answers.concat(ok)})})
    const missed=round.deck.filter((_,i)=>!answers[i]),right=round.deck.length-missed.length
    // Answers given a second after the explanation prove nothing, so they are not saved.
    const again=()=>set({deck:missed,answers:[],run:run+1,again:true})
    const start=deck=>set({deck,answers:[],run:run+1})
    return div('qz-end',h('h2',{ref:over,tabIndex:-1},'Верно '+right+' из '+round.deck.length),
      end({missed,again,start,asked:round.deck}))
  }
  const Again=({missed,again})=>missed.length>0&&h('button',{type:'button',className:'tr-quiet',onClick:again},missed.length>1?'Разобрать ошибки сейчас':'Разобрать ошибку сейчас')
  return {Round,Again,rich,mix}
}
