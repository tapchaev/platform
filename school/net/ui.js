// «Сети руками»: course page, lesson and its small terminal.
function createNetUI(React,{lessons,labStart,labStop,shopSetup,shopRoads},{run,begin,advance,seat,explain,layers},book){
  const h=React.createElement
  const div=(className,...children)=>h('div',{className},...children)
  const rich=text=>text.split('`').map((part,i)=>i%2?h('code',{key:i},part):part)
  const text=(className,value)=>value.split('\n\n').map((part,i)=>h('p',{key:i,className},rich(part)))
  // A command is explained word by word. It opens by itself while its words are new.
  const fresh=new Set(),met=new Set()
  for(const l of lessons)for(const s of l.steps)for(const b of s.do||[])for(const [word] of explain(b.cmd))
    if(!met.has(word)){met.add(word);fresh.add(b)}
  const hours=Math.round(lessons.reduce((sum,l)=>sum+l.minutes,0)/60)
  const who=(lesson,at)=>lesson.scheme?.nodes.find(n=>n.ns===at)?.name||(at?{kassa:'Касса',site:'Сервер сайта'}[at]||at:'Главная машина')
  const roomy=()=>matchMedia('(hover:hover) and (min-width:761px)').matches

  // The OSI model as a ladder: the bottom rung is the wire.
  function Ladder({lesson,step}){
    const now=lesson.osi[step],top=Math.max(...lesson.osi.slice(0,step+1).flat())
    return h('ol',{className:'nt-osi','aria-label':'Семь слоёв, снизу вверх',reversed:true},layers.map(([name,job],i)=>({name,job,n:i+1})).reverse().map(({name,job,n})=>
      h('li',{key:n,'data-state':now.includes(n)?'now':n<=top?'met':''},h('b',null,n),n<=top?h('span',null,h('strong',null,name),h('small',null,job)):h('span',null,h('small',null,'скоро узнаешь')))))
  }
  function Layers({ids}){
    return h('div',{className:'nt-layers',role:'img','aria-label':'Слои OSI в этом уроке: '+ids.map(n=>n+', '+layers[n-1][0].toLowerCase()).join('; ')},
      h('span',null,ids.length===1?'Слой '+ids[0]+': '+layers[ids[0]-1][1]:'Слои '+ids.join(', ')),
      h('i',null,layers.map((_,i)=>h('u',{key:i,'data-on':ids.includes(i+1)},i+1))))
  }
  function Words({beat}){
    return h('details',{className:'nt-words',open:fresh.has(beat)},h('summary',null,'Что значит каждое слово'),
      h('dl',null,explain(beat.cmd).map(([word,means],i)=>h('div',{key:i},h('dt',null,h('code',null,word)),h('dd',null,rich(means))))))
  }
  function Scheme({lesson,done}){
    const {nodes,links,note}=lesson.scheme
    const hub=nodes.find(n=>n.y&&n.kind==='switch')
    const box=n=>{
      const here=done>=(n.at||0),ip=n.ip&&done>=n.ip[0]
      return h('div',{key:n.id,className:'nt-node'+(n.kind?' '+n.kind:''),'data-here':here},
        h('b',null,here?n.name:'…'),here&&h('small',null,n.ns),
        ip&&here&&h('code',null,n.ip[1]),
        note&&note[1]===n.id&&done>=note[0]&&h('em',null,note[2]))
    }
    const wire=(l,i)=>{
      const bad=l.bad&&done>=l.bad[0]&&done<l.bad[1]
      return h('i',{key:'w'+i,className:'nt-wire','data-state':done<l.at?'none':bad?'bad':done>=l.ok?'ok':'dry'})
    }
    const name=n=>n.name+(done>=(n.at||0)?'':' ещё не создан')
    return h('div',{className:'nt-scheme'+(hub?' star':''),role:'img','aria-label':'Схема сети: '+nodes.map(name).join(', ')},
      hub?h(React.Fragment,null,box(hub),div('nt-row',...links.map(wire)),div('nt-row',...nodes.filter(n=>n!==hub).map(box))):
        nodes.flatMap((n,i)=>i?[wire(links[i-1],i),box(n)]:[box(n)]))
  }
  function Terminal({log,submit,done,field,seat,name}){
    const [value,set]=React.useState(''),view=React.useRef(null)
    const past=React.useRef([]),at=React.useRef(0)
    React.useLayoutEffect(()=>{if(view.current)view.current.scrollTop=view.current.scrollHeight},[log])
    function recall(delta){
      const to=Math.min(past.current.length,Math.max(0,at.current+delta))
      at.current=to
      set(past.current[to]||'')
    }
    function send(e){
      e.preventDefault()
      const line=value.trim()
      if(!line)return
      if(past.current.at(-1)!==line)past.current.push(line)
      at.current=past.current.length
      set('')
      submit(line)
    }
    return div('nt-term',
      h('div',{className:'nt-log',ref:view,role:'log','aria-label':'Ответы терминала',tabIndex:0},
        !log.length&&h('p',{className:'nt-idle'},'Здесь появятся ответы на твои команды.'),
        log.map((e,i)=>h('div',{key:i},h('div',{className:'nt-cmd'},h('span',null,name(e.at)+' # '),e.cmd),
          e.out&&h('pre',{className:e.slip?'slip':e.note?'note':''},e.out)))),
      h('form',{onSubmit:send},
        h('label',{htmlFor:'net-command'},h('small',null,'Ты здесь:'),' '+name(seat)+' #'),
        h('input',{id:'net-command',ref:field,value,disabled:done,onChange:e=>set(e.target.value),'aria-label':'Команда',placeholder:done?'':'набери команду',
          autoComplete:'off',autoCapitalize:'off',autoCorrect:'off',spellCheck:false,maxLength:240,
          onKeyDown:e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();recall(e.key==='ArrowUp'?-1:1)}}}),
        h('button',{type:'button',className:'nt-back',disabled:done,onClick:()=>{recall(-1);field.current?.focus()},'aria-label':'Вернуть прошлую команду'},'↑'),
        h('button',{type:'submit',disabled:done},'Выполнить')))
  }
  function Code({children}){
    return h('pre',{className:'nt-code',tabIndex:0},children)
  }
  function Book({rows,plain}){
    return h('dl',{className:'nt-book'},rows.map(([cmd,text])=>h('div',{key:cmd},h('dt',null,plain?h('b',null,cmd):h('code',null,cmd.replaceAll('`',''))),h('dd',null,rich(text)))))
  }
  function Homework({lesson}){
    const {task,setup,show,own}=lesson.home
    const prepare=setup==='shop'?shopSetup+(lesson.id>3?'\n'+shopRoads:''):setup
    if(lesson.plain)return h('section',{className:'nt-home plain'},h('h3',null,'Попробуй в жизни'),h('p',null,rich(task)),h('p',null,h('b',null,'Что должно получиться. '),rich(show)))
    return h('details',{className:'nt-home'},
      h('summary',null,'Повторить у себя, с настоящим ядром Linux'),
      h('p',null,'Это необязательно. Вернись сюда, когда захочешь попробовать без подсказок. Понадобится бесплатная программа Docker Desktop.'),
      h('p',null,rich(task)),
      !own&&h(React.Fragment,null,h('p',null,'Открой учебную сеть в Docker. Она живёт отдельно и не касается твоих устройств.'),h(Code,null,labStart)),
      own?h(Code,null,setup):prepare&&h(React.Fragment,null,h('p',null,'Подготовь узлы, как в уроке:'),h(Code,null,prepare)),
      !own&&h('p',null,'В уроке терминал сам пересаживал тебя за нужный узел. Дома это делает начало команды: ',h('code',null,'ip netns exec kassa ip -br addr'),' выполнит её на кассе.'),
      h('p',null,h('b',null,'Что должно получиться. '),rich(show)),
      own?h('p',null,'Когда закончишь, набери ',h('code',null,'exit'),'. Контейнер удалится сам.'):
        h(React.Fragment,null,h('p',null,'Когда закончишь, выйди командой ',h('code',null,'exit'),' и убери контейнер:'),h(Code,null,labStop)))
  }
  function Finish({lesson,again}){
    const last=lesson.id===lessons.length,count=book.count(),next=book.next()
    const title=React.useRef(null)
    React.useEffect(()=>{title.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})},[])
    return div('nt-done',
      h('p',{className:'nt-where'},'Урок '+lesson.id+' пройден'),
      h('h1',{ref:title,tabIndex:-1},last&&count===lessons.length?'Ты собираешь сети и чинишь их':'Готово. Что изменилось'),
      h('p',{className:'nt-free'},lesson.free),
      h('ul',{className:'tr-works'},lesson.can.map(t=>h('li',{key:t},t))),
      div('tr-act',
        next?h('a',{className:'tr-go',href:'#/net/'+next},'Урок '+next+'. '+lessons[next-1].title):h('a',{className:'tr-go',href:'#networks'},'Проверь себя на заявках по сетям'),
        h('a',{className:'tr-quiet',href:'#/review?mode=net-'+lesson.id},'Повторить по карточкам'),
        h('a',{className:'tr-quiet',href:'#/net'},'Все уроки'),
        h('button',{className:'tr-quiet',type:'button',onClick:again},'Пройти ещё раз')),
      h('h2',null,lesson.plain?'Коротко о главном':'Памятка на случай поломки'),h(Book,{rows:lesson.book,plain:lesson.id<3}),
      h(Homework,{lesson}))
  }
  function Lesson({lesson}){
    const [s,set]=React.useState(()=>begin(book.read().steps[lesson.id]||0))
    const [hint,show]=React.useState(false),[wrong,miss]=React.useState(null),[over,end]=React.useState(false),[kept,keep]=React.useState(true)
    const field=React.useRef(null),go=React.useRef(null),head=React.useRef(null)
    const step=lesson.steps[s.step],total=lesson.steps.length
    React.useEffect(()=>{if(s.won)go.current?.focus({preventScroll:roomy()})},[s.won])
    if(over)return h(Finish,{lesson,again:()=>{set(begin());end(false);show(false);miss(null)}})
    function submit(line){set(state=>run(lesson,state,line))}
    function forward(){
      show(false);miss(null)
      if(s.step+1===total){keep(book.finish(lesson.id));end(true);return}
      keep(book.save(lesson.id,s.step+1))
      set({...advance(s),log:s.log})
      requestAnimationFrame(()=>{
        if(roomy()&&lesson.steps[s.step+1].do)field.current?.focus({preventScroll:true})
        else head.current?.focus({preventScroll:true})
        const top=head.current?.getBoundingClientRect().top
        if(top<70||top>innerHeight*.6)window.scrollBy({top:top-90,behavior:'instant'})
      })
    }
    const sample=step.do&&(!step.recall||hint),now=step.do?.findIndex((_,i)=>!s.done.includes(i))
    const typed=lesson.steps.some(t=>t.do),name=at=>who(lesson,at)
    return h(React.Fragment,null,
      h('a',{className:'co-back',href:'#/net'},'← Сети руками'),
      h('h1',{className:'nt-title'},lesson.title),
      !!lesson.layer.length&&!lesson.osi&&h(Layers,{ids:lesson.layer}),
      s.step===0&&h('p',{className:'tr-lead'},'Амина: «'+lesson.request+'»'),
      div('nt-progress',h('span',null,'Шаг '+(s.step+1)+' из '+total),h('progress',{value:s.step+Number(s.won),max:total,'aria-label':'Пройдено шагов'})),
      div('nt-desk',
        h('section',{className:'nt-task','aria-label':'Задание'},
          h('h2',{ref:head,tabIndex:-1},step.title),
          text('nt-say',step.say),
          step.terms&&h('dl',{className:'nt-terms','aria-label':'Новые слова'},step.terms.map(([term,means])=>h('div',{key:term},h('dt',null,rich(term)),h('dd',null,rich(means))))),
          step.do&&step.recall&&!hint&&h('ol',{className:'nt-dots','aria-label':'Выполнено команд: '+s.done.length+' из '+step.do.length},step.do.map((b,i)=>h('li',{key:i,'data-done':s.done.includes(i)}))),
          sample&&h('ol',{className:'nt-samples'},step.do.map((b,i)=>h('li',{key:i,'data-done':s.done.includes(i),'data-now':i===now},h('code',null,b.cmd),i===now&&h(Words,{key:b.cmd,beat:b})))),
          step.recall&&!hint&&!s.won&&h('button',{type:'button',className:'tr-quiet',onClick:()=>show(true)},'Показать команды'),
          step.ask&&h('p',{className:'nt-ask'},rich(step.ask)),
          step.pick&&h('div',{className:'nt-pick',role:'group','aria-label':'Варианты ответа'},step.pick.map((text,i)=>h('button',{key:i,type:'button',disabled:s.won,
            'data-right':s.won&&i===step.right,'data-wrong':wrong===i,onClick:()=>{if(i===step.right){miss(null);set({...s,won:true})}else miss(i)}},text))),
          wrong!=null&&!s.won&&h('p',{className:'nt-miss',role:'status'},rich(step.no)),
          s.won&&h('div',{className:'nt-after',role:'status'},h('p',null,rich(step.after))),
          s.won&&h('button',{type:'button',className:'tr-go',ref:go,onClick:forward},s.step+1===total?'Завершить урок':'Дальше'),
          !kept&&h('p',{className:'nt-miss',role:'alert'},'Браузер не сохранил шаг. После перезагрузки урок начнётся раньше.')),
        h('div',{className:'nt-side'},lesson.osi?h(Ladder,{lesson,step:s.step}):h(Scheme,{lesson,done:s.step+Number(s.won)}),
          typed&&h(Terminal,{log:s.log,submit,done:s.won||!step.do,field,seat:seat(lesson,s),name}),
          typed&&h('p',{className:'nt-honest'},'Это тренажёр. Он знает команды урока и показывает ответы, записанные на настоящем Linux.'))))
  }
  function Course(){
    const b=book.read(),next=book.next(b),count=Object.keys(b.done).length,started=count||Object.keys(b.steps).length
    return h(React.Fragment,null,h(strictUI.Courses,{at:'net'}),
      div('tr-chapter',h('i',{style:{backgroundImage:'var(--ridge-bridge)'},'aria-hidden':true}),
        div('',h('h1',null,'Сети руками'),
          h('p',null,'Начинаем с нуля: что такое сеть, адрес и порт, на примере обычной почты. Потом соберёшь свою сеть: провод, свитч, роутер, фаервол. В конце найдёшь и починишь настоящую поломку.'),
          div('tr-act',next?h('a',{className:'tr-go',href:'#/net/'+next},(started?'Продолжить урок ':'Начать урок ')+next):h('a',{className:'tr-go',href:'#networks'},'Заявки по сетям'),
            h('span',null,count?'Пройдено '+count+' из '+lessons.length:lessons.length+' уроков, около '+hours+' часов, всё в браузере')))),
      h('p',{className:'tr-lead nt-need'},'Знать сети и Linux заранее не нужно. Каждая команда разобрана по словам, а новые слова объяснены там, где встретились.'),
      h('ol',{className:'nt-list'},lessons.map(l=>{
        const done=!!b.done[l.id],here=l.id===next
        return h('li',{key:l.id,className:done?'done':here?'here':''},
          h('a',{href:'#/net/'+l.id},h('i',{'aria-hidden':true},done?'✓':l.id),
            h('span',null,h('b',null,l.title),h('small',null,l.goal)),
            h('em',null,done?'Пройден':b.steps[l.id]?'Шаг '+(b.steps[l.id]+1)+' из '+l.steps.length:l.minutes+' мин')))
      })),
      div('tr-more nt-more',
        h('a',{href:'#networks'},h('b',null,'Заявки по сетям'),h('span',null,'Шесть сбоев магазина. Причину ищешь без подсказки, какая команда нужна.')),
        h('a',{href:'#/courses'},h('b',null,'Курс Linux'),h('span',null,'49 уроков, от первой команды до работающего магазина.'))))
  }
  function Page(){
    const id=Number($x().id),lesson=lessons.find(l=>l.id===id)
    return h(strictUI.Frame,{section:'net'},lesson?h(Lesson,{key:lesson.id,lesson}):h(Course))
  }
  // Two chapters of the Linux course lean on this one. Say so where they begin.
  const before={4:[[1,2,3],'Дальше в курсе появятся адреса и порты. Если эти слова пока чужие, сначала пройди три коротких урока о сетях, это 36 минут в браузере.'],
    6:[[4,5,6,7,8,9,10,11],'Дальше серверы разговаривают друг с другом. Легче будет, если сначала собрать такую сеть руками в курсе «Сети».']}
  function Before({chapter}){
    const need=before[chapter]
    if(!need)return null
    const passed=book.read().done,left=need[0].filter(id=>!passed[id])
    if(!left.length)return null
    return div('nt-before',h('p',null,need[1]),h('a',{href:'#/net/'+left[0]},'Сети, урок '+left[0]+': '+lessons[left[0]-1].title))
  }
  return {Page,Before,learned:()=>Object.keys(book.read().done).map(id=>({id:'net-'+id})),count:book.count,total:book.total,key:book.key}
}
