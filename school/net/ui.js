// Course page, lesson and its small terminal. «Сети руками» and «Своё приложение» share it;
// `course` holds what differs: address, names, the way on after the last lesson, homework.
function createNetUI(React,{lessons,place,...lab},{run,begin,advance,seat,explain,layers},book,course){
  const {labStart,labStop,shopSetup,shopRoads}=lab
  const h=React.createElement,scenes=createNetScenes(React),titled=id=>'Урок '+place(id)+'. '+lessons[place(id)-1].title
  const div=(className,...children)=>h('div',{className},...children)
  const rich=text=>text.split('`').map((part,i)=>i%2?h('code',{key:i},part):part)
  const text=(className,value)=>value.split('\n\n').map((part,i)=>h('p',{key:i,className},rich(part)))
  // A command is explained word by word. It opens by itself while its words are new.
  const fresh=new Set(),met=new Set()
  for(const l of lessons)for(const s of l.steps)for(const b of s.do||[])for(const [word] of explain(b.cmd))
    if(!met.has(word)){met.add(word);fresh.add(b)}
  const hours=Math.round(lessons.reduce((sum,l)=>sum+l.minutes,0)/60)
  const who=(lesson,at)=>lesson.scheme?.nodes.find(n=>n.ns===at)?.name||(at?{kassa:'Касса',site:'Сервер сайта'}[at]||at:course.machine)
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
  function Scheme({lesson,done,trip}){
    const {nodes,links,note}=lesson.scheme,box0=React.useRef(null)
    React.useEffect(()=>{if(trip&&box0.current)scenes.fly(box0.current,trip.split('#')[0])},[trip])
    const hub=nodes.find(n=>n.y&&n.kind==='switch')
    const box=n=>{
      const here=done>=(n.at||0),ip=n.ip&&done>=n.ip[0]
      return h('div',{key:n.id,'data-node':n.id,className:'nt-node'+(n.kind?' '+n.kind:''),'data-here':here},
        h('b',null,here?n.name:'…'),here&&h('small',null,n.ns),
        ip&&here&&h('code',null,n.ip[1]),
        note&&note[1]===n.id&&done>=note[0]&&h('em',null,note[2]))
    }
    const wire=(l,i)=>{
      const bad=l.bad?.some((from,i)=>i%2===0&&done>=from&&done<l.bad[i+1])
      return h('i',{key:'w'+i,className:'nt-wire','data-state':done<l.at?'none':bad?'bad':done>=l.ok?'ok':'dry'})
    }
    const name=n=>n.name+(done>=(n.at||0)?'':' ещё не создан')
    return h('div',{ref:box0,className:'nt-scheme'+(hub?' star':''),'data-empty':!nodes.some(n=>done>=(n.at||0)),role:'img','aria-label':'Схема: '+nodes.map(name).join(', ')},
      hub?h(React.Fragment,null,box(hub),div('nt-row',...links.map(wire)),div('nt-row',...nodes.filter(n=>n!==hub).map(box))):
        nodes.flatMap((n,i)=>i?[wire(links[i-1],i),box(n)]:[box(n)]))
  }
  function Terminal({log,submit,done,field,seat,name,wanted,next}){
    const [value,set]=React.useState(''),view=React.useRef(null)
    const past=React.useRef([]),at=React.useRef(0)
    // The newest answer is read from its first line, even when it is taller than the window.
    React.useLayoutEffect(()=>{
      const box=view.current,last=box?.lastElementChild
      if(!box)return
      box.scrollTop=box.scrollHeight
      const above=last.getBoundingClientRect().top-box.getBoundingClientRect().top
      if(log.length&&above<0)box.scrollTop+=above-12
    },[log])
    function recall(delta){
      const to=Math.min(past.current.length,Math.max(0,at.current+delta))
      at.current=to
      set(past.current[to]||'')
    }
    function send(e){
      e.preventDefault()
      const line=value.trim()
      field.current?.setCustomValidity(line?'':'Строка пустая. Набери команду и нажми Enter.')
      if(!line)return field.current?.reportValidity()
      if(past.current.at(-1)!==line)past.current.push(line)
      at.current=past.current.length
      set('')
      submit(line)
    }
    return div('nt-term',
      h('div',{className:'nt-bar'},h('b',null,name(seat)),h('span',null,'тренажёр в браузере')),
      h('div',{className:'nt-log',ref:view,role:'log','aria-label':'Ответы терминала',tabIndex:0},
        !log.length&&h('p',{className:'nt-idle'},'Здесь появятся команды, которые ты наберёшь, и ответы сервера.'),
        log.map((e,i)=>h('div',{key:i},h('div',{className:'nt-cmd'},h('span',null,name(e.at)+' # '),e.cmd),
          e.out&&h('pre',{className:e.slip?'slip':e.note?'note':''},e.out)))),
      next||(done?h('p',{className:'nt-rest'},'Сейчас прочитай Аслана и ответь ему.'):h('form',{onSubmit:send,'data-ask':true},
        h('label',{htmlFor:'net-command'},wanted?h(React.Fragment,null,'Набери ',h('code',null,wanted)):'Вспомни команду и набери её'),
        h('span',{className:'nt-at','aria-hidden':true},name(seat)+' #'),
        h('input',{id:'net-command',ref:field,value,onChange:e=>{e.target.setCustomValidity('');set(e.target.value)},'aria-label':'Команда. Ты здесь: '+name(seat),
          autoComplete:'off',autoCapitalize:'off',autoCorrect:'off',spellCheck:false,maxLength:240,
          onKeyDown:e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();recall(e.key==='ArrowUp'?-1:1)}}}),
        h('button',{type:'button',className:'nt-back',disabled:!log.length,onClick:()=>{recall(-1);field.current?.focus()},'aria-label':'Вернуть прошлую команду'},'↑'),
        h('button',{type:'submit'},'Выполнить'))))
  }
  function Code({children}){
    return h('pre',{className:'nt-code',tabIndex:0},children)
  }
  function Book({rows,plain}){
    return h('dl',{className:'nt-book'},rows.map(([cmd,text])=>h('div',{key:cmd},h('dt',null,plain?h('b',null,cmd):h('code',null,cmd.replaceAll('`',''))),h('dd',null,rich(text)))))
  }
  function Homework({lesson}){
    const {task,setup,show,own,files,first,then,run,mine,sample}=lesson.home
    const prepare=setup==='shop'?shopSetup+(lesson.id>3?'\n'+shopRoads:''):setup
    if(lesson.plain)return h('section',{className:'nt-home plain'},h('h3',null,'Попробуй в жизни'),h('p',null,rich(task)),h('p',null,h('b',null,'Что должно получиться. '),rich(show)))
    if(files)return h('details',{className:'nt-home'},
      h('summary',null,'Повторить на настоящем сервере'),
      h('p',null,'Это необязательно. Вернись сюда, когда захочешь попробовать без подсказок.'),
      h('p',null,rich(task)),
      first&&h(React.Fragment,null,h('p',null,'Сначала подготовь место:'),h(Code,null,first)),
      h('p',null,'Каждый файл открывай командой ',h('code',null,'sudo nano'),' и его полным именем. Вставь текст. Сохранить: Ctrl+O и Enter. Выйти: Ctrl+X.'),
      ...files.map(([name,body])=>h(React.Fragment,{key:name},h('p',null,h('code',null,name)),h(Code,null,body))),
      h('p',null,rich(then)),h(Code,null,run),
      h('p',null,h('b',null,'Что должно получиться. '),rich(show)),
      h('p',null,h('b',null,'Дальше. '),rich(mine)),sample&&h(Code,null,sample))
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
    const last=lesson===lessons.at(-1),count=book.count(),next=book.next()
    const title=React.useRef(null)
    const onward=next?h('a',{className:'tr-go',href:course.root+'/'+next},titled(next)):h('a',{className:'tr-go',href:course.beyond[0]},course.beyond[1])
    React.useEffect(()=>{title.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})},[])
    return div('nt-done',
      h('p',{className:'nt-where'},'Урок '+place(lesson.id)+' пройден'),
      h('h1',{ref:title,tabIndex:-1},last&&count===lessons.length?course.top:'Готово. Что изменилось'),
      h('p',{className:'nt-free'},rich(lesson.free)),
      h('ul',{className:'tr-works'},lesson.can.map(t=>h('li',{key:t},t))),
      div('tr-act',
        onward,
        h('a',{className:'tr-quiet',href:course.list},'Все уроки'),
        h('button',{className:'tr-quiet',type:'button',onClick:again},'Пройти ещё раз')),
      h(reviewUI.AtFinish,{id:course.key+'-'+lesson.id,next:onward}),
      h('h2',null,lesson.plain?'Коротко о главном':'Памятка на случай поломки'),h(Book,{rows:lesson.book,plain:!lesson.steps.some(s=>s.do)}),
      h(Homework,{lesson}))
  }
  function Lesson({lesson}){
    const [s,set]=React.useState(()=>begin(book.read().steps[lesson.id]||0))
    const [hint,show]=React.useState(false),[wrong,miss]=React.useState(null),[over,end]=React.useState(false),[kept,keep]=React.useState(true)
    const field=React.useRef(null),go=React.useRef(null),head=React.useRef(null),after=React.useRef(null)
    const step=lesson.steps[s.step],total=lesson.steps.length
    React.useEffect(()=>{
      if(!s.won||!go.current)return
      go.current.focus({preventScroll:true})
      // On a phone the letters fly under the answer: show the answer and the scene together.
      const told=!step.play&&!step.do&&(step.talk||lesson.stage)&&!roomy()&&after.current
      ;(told||go.current).scrollIntoView({block:told?'start':'nearest',behavior:'instant'})
    },[s.won])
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
    // A step with a scene is answered in the right pane, so its outcome stands there too.
    const Play=step.play&&scenes.plays[step.play],staged=!!(Play||step.talk||lesson.stage),wide=staged&&!step.do
    const win=()=>set(state=>({...state,won:true}))
    const last=step.do&&s.done.length?step.do[s.done.at(-1)]:null
    const trip=last?.trip?last.trip+'#'+s.step+'.'+s.done.length:s.won&&step.trip?step.trip+'#'+s.step:''
    // After a command the way on stands where the command was typed, otherwise under the answer.
    const onward=s.won&&h('button',{type:'button',className:'tr-go',ref:go,onClick:forward},s.step+1===total?'Завершить урок':'Дальше')
    return h(React.Fragment,null,
      div('nt-head',
        h('div',{className:'nt-place'},h('a',{className:'co-back',href:course.list},'← '+course.name),h('span',null,'Урок '+place(lesson.id)+' из '+lessons.length+' · '+lesson.minutes+' мин')),
        h('h1',{className:'nt-title'},lesson.title),
        !!lesson.layer.length&&!lesson.osi&&h(Layers,{ids:lesson.layer})),
      div('nt-desk'+(typed?'':' nt-calm'),
        h('section',{className:'nt-task','aria-label':'Задание'},
          div('nt-progress',h('b',null,'Шаг '+(s.step+1)+' из '+total),
            h('span',{className:'reader-road',role:'progressbar','aria-label':'Пройдено шагов','aria-valuemin':0,'aria-valuemax':total,'aria-valuenow':s.step+Number(s.won)},
              lesson.steps.map((_,i)=>h('i',{key:i,'data-state':i<s.step||i===s.step&&s.won?'done':i===s.step?'now':''})))),
          h('h2',{ref:head,tabIndex:-1},step.title),
          s.step===0&&h('p',{className:'nt-request'},'Амина: «'+lesson.request+'»'),
          text('nt-say',step.say),
          step.terms&&h('dl',{className:'nt-terms','aria-label':'Новые слова'},step.terms.map(([term,means])=>h('div',{key:term},h('dt',null,rich(term)),h('dd',null,rich(means))))),
          step.do&&step.recall&&!hint&&h('ol',{className:'nt-dots','aria-label':'Выполнено команд: '+s.done.length+' из '+step.do.length},step.do.map((b,i)=>h('li',{key:i,'data-done':s.done.includes(i)}))),
          sample&&h('ol',{className:'nt-samples'},step.do.map((b,i)=>h('li',{key:i,'data-done':s.done.includes(i),'data-now':i===now},h('code',null,b.cmd),i===now&&h(Words,{key:b.cmd,beat:b})))),
          step.recall&&!hint&&!s.won&&h('button',{type:'button',className:'tr-quiet',onClick:()=>show(true)},'Показать команды'),
          step.ask&&h('p',{className:'nt-ask'},rich(step.ask)),
          step.pick&&h('div',{className:'nt-pick',role:'group','aria-label':'Варианты ответа'},step.pick.map((text,i)=>h('button',{key:i,type:'button',disabled:s.won,
            'data-right':s.won&&i===step.right,'data-wrong':wrong===i,onClick:()=>{if(i===step.right){miss(null);set({...s,won:true})}else miss(i)}},text))),
          wrong!=null&&!s.won&&h('p',{className:'nt-miss',role:'status'},rich(step.no)),
          s.won&&!Play&&h('div',{className:'nt-after',role:'status',ref:after},h('p',null,rich(step.after))),
          !(typed&&step.do)&&!wide&&onward,
          !kept&&h('p',{className:'nt-miss',role:'alert'},'Браузер не сохранил шаг. После перезагрузки урок начнётся раньше.')),
        h('div',{className:'nt-side'+(wide?' staged':'')},
          !Play&&(lesson.osi?h(Ladder,{lesson,step:s.step}):lesson.scheme&&h(Scheme,{lesson,done:s.step+Number(s.won),trip})),
          wide&&h('div',{className:'ns-stage',key:'stage'+s.step},
            Play?h(Play,{data:step.with||{},way:lesson.way,won:s.won,win}):step.talk?h(scenes.Talk,{...step.talk,on:s.won}):h(scenes.Journey,{way:lesson.way,n:s.step+Number(s.won)})),
          wide&&s.won&&h('div',{className:'nt-next','data-told':!!Play},Play&&h('p',{role:'status'},rich(step.after)),onward),
          typed&&!wide&&h(Terminal,{log:s.log,submit,done:s.won||!step.do,field,seat:seat(lesson,s),name,wanted:sample&&step.do[now]?.cmd,next:step.do&&onward&&div('nt-next',onward)}))),
      typed&&h('p',{className:'nt-honest'},'Тренажёр знает команды урока. Ответы записаны на настоящем Linux.'))
  }
  function Rows({b=book.read(),next=book.next(b)}){
    return h('ol',{className:'nt-list'},lessons.map(l=>{
      const done=!!b.done[l.id],here=l.id===next
      return h('li',{key:l.id,className:done?'done':here?'here':''},
        h('a',{href:course.root+'/'+l.id},h('i',{'aria-hidden':true},done?'✓':place(l.id)),
          h('span',null,h('b',null,l.title),h('small',null,l.goal)),
          h('em',null,done?'Пройден':b.steps[l.id]?'Шаг '+(b.steps[l.id]+1)+' из '+l.steps.length:l.minutes+' мин')))
    }))
  }
  function Course(){
    const b=book.read(),next=book.next(b),count=Object.keys(b.done).length,started=count||Object.keys(b.steps).length
    return h(React.Fragment,null,h(strictUI.Top,{at:'net',scene:'var(--ridge-bridge)',name:'Сети руками',text:'Увидишь, как летят пакеты, соберёшь сеть своими руками, починишь поломку и проследишь весь путь от Enter до сайта.',
        href:next?'#/net/'+next:'#networks',go:next?(started?'Продолжить урок ':'Начать урок ')+place(next):'Поломки сети',
        note:count?'Пройдено '+count+' из '+lessons.length:lessons.length+' уроков, около '+hours+' часов'}),
      h('p',{className:'tr-lead nt-need'},'Знать сети и Linux заранее не нужно. Каждая команда разобрана по словам, а новые слова объяснены там, где встретились.'),
      h(Rows,{b,next}),
      div('tr-more nt-more',
        h('a',{href:'#networks'},h('b',null,'Поломки сети'),h('span',null,'Шесть сбоев магазина. Причину ищешь без подсказки, какая команда нужна.')),
        h('a',{href:'#/courses'},h('b',null,'Курс Linux'),h('span',null,'49 уроков, от первой команды до работающего магазина.'))))
  }
  function Page(){
    const id=Number($x().id),lesson=lessons.find(l=>l.id===id)
    return h(strictUI.Frame,{section:course.section},lesson?h(Lesson,{key:lesson.id,lesson}):h(course.List||Course))
  }
  // Two chapters of the Linux course lean on this one. Say so where they begin.
  const before={4:[[1,2,3],'Дальше в курсе появятся адреса и порты. Если эти слова пока чужие, сначала пройди три коротких урока о сетях, это 36 минут в браузере.'],
    6:[[4,5,6,12,13,7,8,9,14,10,11,15],'Дальше серверы разговаривают друг с другом. Легче будет, если сначала собрать такую сеть руками в курсе «Сети».']}
  function Before({chapter}){
    const need=before[chapter]
    if(!need)return null
    const passed=book.read().done,left=need[0].filter(id=>!passed[id])
    if(!left.length)return null
    return div('nt-before',h('p',null,need[1]),h('a',{href:'#/net/'+left[0]},'Сети, урок '+place(left[0])+': '+lessons[place(left[0])-1].title))
  }
  return {Page,Before,learned:()=>Object.keys(book.read().done).map(id=>({id:course.key+'-'+id})),count:book.count,passed:id=>!!book.read().done[id],total:book.total,key:book.key,Rows,next:book.next,minutes:lessons.reduce((sum,l)=>sum+l.minutes,0)}
}
