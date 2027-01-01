// Course page, lesson and its small terminal. «Сети руками» and «Своё приложение» share it;
// `course` holds what differs: address, names, the way on after the last lesson, homework.
function createNetUI(React,{lessons,place,...lab},{run,begin,advance,seat,explain,layers},book,course){
  const {labStart,labStop,shopSetup}=lab
  const h=React.createElement,scenes=createNetScenes(React),titled=id=>'Урок '+place(id)+'. '+lessons[place(id)-1].title
  const div=(className,...children)=>h('div',{className},...children)
  const rich=text=>text.split('`').map((part,i)=>i%2?h('code',{key:i},part):part)
  const text=(className,value)=>value.split('\n\n').map((part,i)=>h('p',{key:i,className},rich(part)))
  const hours=Math.round(lessons.reduce((sum,l)=>sum+l.minutes,0)/60)
  const who=(lesson,at)=>lesson.scheme?.nodes.find(n=>n.ns===at)?.name||(at?{kassa:'Касса',site:'Сервер сайта'}[at]||at:course.machine)
  const roomy=()=>matchMedia('(hover:hover) and (min-width:761px)').matches
  const nextLesson=course.key==='app'?(b=book.read())=>lessons.find(l=>!b.done[l.id])?.id||0:book.next
  const pilot=typeof schoolPath!=='undefined'&&schoolPath.pilot
  function continuation(next){
    if(!pilot||next&&!lessons.find(l=>l.id===next)?.locked)return
    const step=schoolPath.pilotStep()
    if(step)return [step.href,step.cta]
    const id=schoolPath.nextId()
    return ['#/lesson/'+id,'Linux · Урок '+schoolPath.label(id)]
  }

  function Layers({ids}){
    return h('div',{className:'nt-layers',role:'img','aria-label':'Слои OSI в этом уроке: '+ids.map(n=>n+', '+layers[n-1][0].toLowerCase()).join('; ')},
      h('span',null,ids.length===1?'Слой '+ids[0]+': '+layers[ids[0]-1][1]:'Слои '+ids.join(', ')),
      h('i',null,layers.map((_,i)=>h('u',{key:i,'data-on':ids.includes(i+1)},i+1))))
  }
  function Scheme({scheme,done,trip}){
    const {nodes,links,note}=scheme,box0=React.useRef(null)
    React.useEffect(()=>{if(trip&&box0.current)scenes.fly(box0.current,trip.split('#')[0])},[trip])
    const hub=nodes.find(n=>n.y&&n.kind==='switch')
    const box=n=>{
      const here=done>=(n.at||0),ip=n.ip&&done>=n.ip[0]
      return h('div',{key:n.id,'data-node':n.id,className:'nt-node'+(n.kind?' '+n.kind:''),'data-here':here},
        h('b',null,here?n.name:'Узел скрыт'),here&&h('small',null,n.ns),
        ip&&here&&h('code',null,n.ip[1]),
        note&&note[1]===n.id&&done>=note[0]&&h('em',null,note[2]))
    }
    const wire=(l,i)=>{
      const bad=l.bad?.some((from,i)=>i%2===0&&done>=from&&done<l.bad[i+1])
      return h('i',{key:'w'+i,className:'nt-wire','data-state':done<l.at?'none':bad?'bad':done>=l.ok?'ok':'dry'})
    }
    const name=n=>done>=(n.at||0)?n.name+' '+n.ns:'Узел скрыт'
    return h('div',{ref:box0,className:'nt-scheme'+(hub?' star':''),'data-empty':!nodes.some(n=>done>=(n.at||0)),role:'img','aria-label':'Схема: '+nodes.map(name).join(', ')},
      hub?h(React.Fragment,null,box(hub),div('nt-row',...links.map(wire)),div('nt-row',...nodes.filter(n=>n!==hub).map(box))):
        nodes.flatMap((n,i)=>i?[wire(links[i-1],i),box(n)]:[box(n)]))
  }
  function Code({children}){
    return h('pre',{className:'nt-code',tabIndex:0},children)
  }
  function Book({rows,plain}){
    return h('dl',{className:'nt-book'},rows.map(([cmd,text])=>h('div',{key:cmd},h('dt',null,plain?h('b',null,cmd):h('code',null,cmd.replaceAll('`',''))),h('dd',null,rich(text)))))
  }
  function Homework({lesson}){
    const {task,setup,show,files,first,then,run,mine,sample}=lesson.home
    if(lesson.network)return h('details',{className:'nx-home'},
      h('summary',null,lesson.home.real?'Отдельно · практика на настоящем Linux':'Задача для повторения'),
      lesson.home.real&&h('p',null,labStart),
      h('p',null,rich(task)),
      setup==='shop'&&h(React.Fragment,null,h('p',null,'Подготовка узлов без шлюзов и пересылки'),h(Code,null,shopSetup)),
      lesson.home.real&&h('p',null,rich('В реальной среде узел выбирают явно. Например, `ip netns exec kassa ip -br addr` показывает интерфейсы кассы.')),
      h('p',null,h('b',null,'Проверка. '),rich(show)),lesson.home.real&&h('p',null,labStop))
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
  }
  function Finish({lesson,again}){
    const last=lesson===lessons.at(-1),count=book.count(),next=nextLesson()
    const title=React.useRef(null)
    const [main,other,tip]=finishLinks(lesson,next)
    const onward=h('a',{className:'tr-go',href:main[0]},main[1])
    React.useEffect(()=>{title.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})},[])
    return div('nt-done',
      h('p',{className:'nt-where'},'Урок '+place(lesson.id)+' пройден'),
      h('h1',{ref:title,tabIndex:-1},last&&count===lessons.length?course.top:lesson.network?lesson.title:'Готово. Что изменилось'),
      h('p',{className:'nt-free'},rich(lesson.free)),
      h('ul',{className:'tr-works'},lesson.can.map(t=>h('li',{key:t},t))),
      tip&&h('p',{className:'nt-tip'},rich(tip)),
      div('tr-act',
        onward,
        h('a',{className:'tr-quiet',href:other[0]},other[1]),
        h('button',{className:'tr-quiet',type:'button',onClick:again},'Пройти ещё раз')),
      h(reviewUI.AtFinish,{id:course.key+'-'+lesson.id,next:onward}),
      h('h2',null,lesson.plain?'Коротко о главном':'Памятка на случай поломки'),h(Book,{rows:lesson.book,plain:!lesson.steps.some(s=>s.do)}),
      h(Homework,{lesson}))
  }
  // This route uses the same face, controls, window and terminal as lessons
  // 3–4. Their Linux navigation and Lab launch use different lesson ids.
  function commandText(line){
    if(!/\s-/.test(line))return line
    const parts=line.split(/(\s+)/).map((word,i)=>/^-{1,2}[a-z][\w-]{0,16}$/i.test(word)?
      h('span',{key:i,className:'nx-flag'},word):word)
    // PlayTerminal renders these children, then uses the same value as
    // input.value on ArrowUp. Keep the exact original spelling and spaces.
    parts[Symbol.toPrimitive]=()=>line
    return parts
  }
  function NetGuide({lesson,s,step,phase,beat,task,go,forward,show,links,last}){
    const choice=beat&&step.anyOrder?.includes(step.do.indexOf(beat))&&step.anyOrder.every(i=>!s.done.includes(i))
    const hint=beat?beat.hint||'Сверь имя узла и порядок аргументов.':task?.hint
    const reveal=task&&(task.input?task.answer:task.options.find(([k])=>k===(task.answers?.[0]??task.answer))?.[1]||task.options[0]?.[1])
    const parts=show&&(beat.parts||explain(beat.cmd))
    const mood=s.error?'miss':s.won||s.actions.length?'ok':'wait'
    return h('div',{className:'sc-guide'},
      div('nx-title',
        h(PlayFace,{mood,word:s.error?'ещё':s.won?'да':''}),
        h('h1',null,lesson.title),
        h('div',{className:'sc-road',role:'progressbar','aria-label':'Пройдено шагов','aria-valuemin':0,'aria-valuemax':lesson.steps.length,'aria-valuenow':s.step+Number(s.won)},
          lesson.steps.map((_,i)=>h('i',{key:i,'data-is':i<s.step+Number(s.won)?'done':i===s.step?'now':''})))),
      h('div',{className:'nx-instruction','aria-live':'polite'},
        h('h2',{id:'net-heading',tabIndex:-1},step.title),
        last&&div('nx-previous',rich(last.text)),
        !s.won&&!s.step&&!s.actions.length&&h('p',{className:'nx-request'},lesson.request),
        s.won?h(React.Fragment,null,h('p',null,rich(step.after)),
          h('button',{type:'button',className:'sc-go',ref:go,onClick:forward},step.final?'Завершить урок':'Дальше')):
        h(React.Fragment,null,
          step.final&&h('p',{className:'sc-alone'},phase?.label||'Самостоятельная проверка'),
          h('p',null,rich(phase?.say||step.say)),
          beat&&s.note&&!s.error&&(!phase?.at||s.log.at(-1)?.at===phase.at)&&h('div',{className:'nx-note','data-bad':!!s.log.at(-1)?.bad},s.note),
          !choice&&beat?.task&&h('p',{className:'nx-task'},rich(beat.task)),
          s.hint>0&&hint&&hint!==s.error&&h('p',{className:'sc-alone'},rich(hint)),
          show&&h(PlayCommand,{input:'net-command'},commandText(beat.cmd)),
          parts&&h('dl',{className:'sc-parts'},parts.map(([word,why],i)=>h('div',{key:i},h('dt',null,h('code',null,word)),h('dd',null,rich(why))))),
          s.hint===2&&reveal&&h('p',{className:'sc-cmd'},h('code',null,reveal)),
          links)),
      lesson.ports&&h('details',{className:'sc-past'},h('summary',null,'Справочник портов'),h(Book,{rows:lesson.ports})),
      s.step>0&&h('details',{className:'sc-past',key:s.step},h('summary',null,'Прошлые шаги'),
        h('ol',null,lesson.steps.slice(0,s.step).map((t,i)=>h('li',{key:i},h('b',null,t.title+'. '),rich(t.after))))))
  }

  function NetworkLesson({lesson}){
    const [s,set]=React.useState(()=>book.restore(lesson)),[saved,save]=React.useState(true),[over,end]=React.useState(false)
    const [attempt,restart]=React.useState(0)
    const [last,result]=React.useState(null),go=React.useRef(null),field=React.useRef(null),desk=React.useRef(null)
    const step=lesson.steps[s.step],beat=netTraining.beat(step,s),at=seat(lesson,s)
    const task=step.play&&!beat&&!s.won?netTraining.task(lesson,s):null
    const number=place(lesson.id),title='Сети · урок '+number+' из '+lessons.length
    // The router's layout effect uses the stable URL id instead of the lesson number.
    React.useEffect(()=>{
      if(number!==lesson.id)document.title=course.name+'. Урок '+number+' — Linux'
    },[number,lesson.id])
    const target=()=>go.current||field.current||desk.current?.querySelector('#net-ack,button[data-move]')
    const focus=node=>{
      node?.focus({preventScroll:true})
      node?.scrollIntoView({block:'nearest',behavior:'instant'})
    }
    // Scroll the page by the minimum needed. The terminal scrolls its own
    // transcript. On short screens the active control takes priority.
    function reveal(from,to){
      const top=from.getBoundingClientRect().top-14
      const bottom=to.getBoundingClientRect().bottom+14-window.innerHeight
      const delta=Math.max(bottom,Math.min(0,top))
      if(Math.abs(delta)>=1)window.scrollBy({top:delta,behavior:'instant'})
    }
    const refocus=()=>requestAnimationFrame(()=>focus(target()))
    // Retain a live control when it is still available. If the last choice
    // disappeared, hand focus to its replacement or the new prompt.
    React.useLayoutEffect(()=>{
      if(over)return
      const next=target()
      if(!next)return
      const active=desk.current.getRootNode().activeElement
      const narrow=matchMedia('(max-width:900px)').matches
      const heading=desk.current.closest('.nx').querySelector('#net-heading')
      // Reusing the input after a node change can move it below the fold.
      // On entry show the field without forcing a touch keyboard to open.
      if(narrow&&(beat||s.won)){
        // Use spare space for the first five replies without hiding the next input.
        const term=lesson.id===3&&step.final&&beat&&s.done.length&&desk.current.querySelector('.sc-term')
        if(term){
          const room=window.innerHeight-28-(term.getBoundingClientRect().top-heading.getBoundingClientRect().top)
          if(room>term.clientHeight)term.style.maxHeight=room+'px'
        }
        if(s.won||s.actions.length||last||s.misses)next.focus({preventScroll:true})
        const note=s.won&&desk.current.querySelector('.nx-note')
        const fits=note&&note.getBoundingClientRect().bottom-heading.getBoundingClientRect().top<=window.innerHeight-28
        reveal(heading,fits?note:next)
        if(term)return ()=>{term.style.maxHeight=''}
        return
      }
      if(narrow&&s.step&&!s.actions.length&&!s.misses){
        focus(heading)
        if(step.play==='timing')reveal(heading,desk.current.querySelector('#net-prompt'))
        return
      }
      if(s.won||task?.input&&(s.misses||s.actions.length)||beat&&s.misses)focus(next)
      else if(!desk.current.contains(active)&&(roomy()||s.actions.length||last))
        focus(step.level||step.play==='ladder'?desk.current.querySelector('#net-prompt'):next)
      if(task&&narrow&&(s.actions.length||s.error)){
        const prompt=desk.current.querySelector('#net-prompt')
        const status=desk.current.querySelector(s.error?'.nx-error':'.nx-note')
        const current=desk.current.getRootNode().activeElement
        reveal(prompt,status||(desk.current.contains(current)?current:next))
      }
    },[s.step,s.actions.length,s.won,s.misses,s.log,over])
    function change(next,complete=false){
      const outcome=book.commit(lesson,next,complete)
      if(outcome.conflict){
        result(null)
        restart(n=>n+1)
        set(book.restore(lesson))
        save('conflict')
        return
      }
      save(outcome.saved)
      if(complete)end(true)
      else set(next)
    }
    function reset(){
      // Only a deliberate restart replaces the numeric field and the terminal
      // with its own history cursor and draft. A typo stays available on ↑.
      restart(n=>n+1)
      result(null)
      change(netTraining.reset(lesson,s))
    }
    function forward(){
      if(!s.won||step.final&&!step.check(s.net))return
      if(step.final)return change(s,true)
      result(null)
      change(netTraining.next(lesson,s))
    }
    function submit(line){
      if(!line.trim())return
      const next=run(lesson,s,line),following=lesson.steps[s.step+1]
      // The next command can share the same terminal. Stop before a fresh
      // recall screen so the learner can read the last measurement first.
      if(next.won&&following?.do&&!following.recall&&!following.setup&&!step.play){
        result({text:step.after,trip:next.trip})
        change(netTraining.next(lesson,next))
      }else{
        result(null)
        change(next)
      }
    }
    function move(id){
      const next=netTraining.move(lesson,s,id)
      if(next.won&&step.level&&step.level<7){
        result({text:next.note})
        change(netTraining.next(lesson,next))
      }else{result(null);change(next)}
    }
    const nav=h('nav',{className:'sc-nav','aria-label':'Навигация урока'},
      h('a',{href:course.list},'← '+course.name),h('span',null,title),h('span',{className:'nx-mode'},'Тренажёр · без запуска на сервере'))
    const warning=saved!==true&&h('p',{className:'nx-error',role:'alert'},saved==='conflict'?
      'В другой вкладке уже есть изменения. Открыли сохранённый шаг. Повтори последнее действие, если оно ещё нужно.':
      'Шаг не удалось сохранить. После перезагрузки проверь прогресс.')
    if(over)return h('section',{className:'sc nx nx-end'},nav,warning,h(Finish,{lesson,again:()=>{
      result(null);set(saved?book.restore(lesson):netTraining.start(lesson));end(false)
    }}))
    const prompt=at=>'student@'+(at||'main')+':~'
    // Narrow the transcript to the node under review without removing any
    // measurements from the saved attempt or changing the old step number.
    const phase=!s.won&&step.phases?.[s.actions.length]
    const transcript=task&&phase?.at?s.log.filter(entry=>entry.at===phase.at):s.log
    const notes=transcript.map(entry=>({...entry,at:prompt(entry.at),cmd:commandText(entry.cmd)}))
    if(step.typo&&!s.done.length&&!s.log.some(l=>l.cmd===step.typo))notes.splice(notes.length-s.log.filter(l=>l.slip).length,0,{at:'Аслан · '+prompt(at),cmd:commandText(step.typo),out:'bash: pong: command not found',bad:true})
    const state=last?{...s,trip:last.trip}:s
    const label=beat?who(lesson,at):step.final?'Самопроверка':lesson.id===2?'Уровни OSI':lesson.title
    const show=!!beat&&(!step.recall&&!step.typo||s.hint===2)
    const helper=(label,fn)=>h('button',{className:'sc-hint',type:'button',onClick:()=>{fn();refocus()}},label)
    const links=!s.won&&div('sc-links',
      !show&&s.hint<2&&helper(!s.hint?'Подсказка':beat?'Показать команду':'Показать действие',()=>change(netTraining.help(s))),
      !!(s.actions.length||s.error)&&helper('Вернуть шаг к началу',reset))
    // On the first question let Tab reach an answer before the optional hint.
    const firstChoice=!s.step&&task&&!step.do
    return h('section',{className:'sc nx','data-lesson':lesson.id,'data-step':s.step,'data-won':s.won,'data-actions':s.actions.length},nav,
      h('div',{className:'sc-play'},
        h(NetGuide,{lesson,s,step,phase,beat,task,go,forward,show,links:!firstChoice&&links,last}),
        h('div',{className:'sc-desk',key:attempt,ref:desk,'data-term':!!step.do},
          h(PlayWindow,{place:label===lesson.title?'DAYMAYR':'DAYMAYR · '+label,note:'Шаг '+(s.step+1)+' из '+lesson.steps.length,ok:s.won,bad:!!s.error},
            h(scenes.Board,{lesson,s:state,task,step,beat,at,move,layers,links:firstChoice&&links})),
          step.do&&h(PlayTerminal,{key:s.step,id:'net-command',field,prompt:prompt(at),log:notes,error:beat?s.error:'',busy:!beat,run:submit}),
          warning)))
  }
  // Отдельно от общей книги шагов: старые отметки и перенос прогресса
  // работают без закладки. Новая попытка не снимает зачёт за прошлую.
  const appKey=id=>book.key+'.resume.1.'+id
  function openApp(lesson,b){
    const id=lesson.id,step=b.steps[id]||0,completed=b.done?.[id]||0
    let draft
    try{draft=JSON.parse(localStorage.getItem(appKey(id)))}catch{}
    if(!draft||draft.completed!==completed||!Number.isInteger(draft.step)||!lesson.steps[draft.step]||
      (!completed&&draft.step!==step))return begin(step)
    const s=lesson.replay(begin(draft.step),draft.moves,run,draft.priorVisit)
    // Восстанавливаем результаты, не приписывая ученику написание команды из образца.
    return {...s,log:s.log.filter(row=>row.out).map(row=>({cmd:'',out:row.out}))}
  }
  function Lesson({lesson}){
    const id=lesson.id,key=appKey(id)
    const opened=React.useRef(null),readable=React.useRef(false)
    function current(){
      const b=book.read()
      let raw
      try{raw=localStorage.getItem(key)??null}catch{}
      return {b,raw,completed:b.done?.[id]||0,step:b.steps[id]||0}
    }
    function restore(snapshot){
      opened.current=snapshot
      return openApp(lesson,snapshot.b)
    }
    const [s,set]=React.useState(()=>restore(current()))
    const entry=React.useRef(s)
    const resumed=entry.current===s&&!!(s.step||s.moves?.length)
    // У двух вкладок бывают разные команды при том же числе действий.
    // Сверяем и старые закладки, в которых ещё не было номера версии.
    function changed(){
      const a=opened.current,b=current()
      // Если чтение запрещено, разрешаем локальную работу без перезаписи.
      readable.current=b.raw!==undefined
      if(!readable.current||a.completed===b.completed&&a.step===b.step&&(a.raw??null)===b.raw)return false
      clear()
      entry.current=restore(b)
      set(entry.current)
      keep('conflict')
      return true
    }
    function save(next,leavingStep=false){
      if(!readable.current)return false
      try{
        const {completed,raw}=opened.current,b=book.read()
        if((b.done?.[id]||0)!==completed||next.moves?.length>64||
          (!completed&&(b.steps[id]||0)!==next.step))return false
        let saved=null
        if(leavingStep&&!completed&&!next.priorVisit)localStorage.removeItem(key)
        else{
          // После явного сброса оставляем новую версию с пустой историей.
          let previous
          try{previous=JSON.parse(raw)?.version}catch{}
          const version=Number.isSafeInteger(previous)&&previous>0&&previous<Number.MAX_SAFE_INTEGER?previous+1:1
          saved=JSON.stringify({completed,version,step:next.step,moves:next.moves||[],priorVisit:next.priorVisit})
          localStorage.setItem(key,saved)
        }
        opened.current={completed,step:b.steps[id]||0,raw:saved}
        return true
      }catch{return false}
    }
    const [hint,show]=React.useState(0),[over,end]=React.useState(false),[kept,keep]=React.useState(true)
    const wrong=s.wrong??null
    const field=React.useRef(null),go=React.useRef(null),head=React.useRef(null),mistakes=React.useRef(0),desk=React.useRef(null)
    const history=React.useRef({back:0})
    const step=lesson.steps[s.step],total=lesson.steps.length
    const beat=lesson.action(s)
    const facts=s.done.map(i=>step.do[i].fact).filter(Boolean).join(' ')
    const parts=beat&&explain(beat.cmd),sample=beat&&(beat.show||hint>1)
    const last=step.do?.[s.done.at(-1)],trip=last?.trip?last.trip+'#'+s.step+'.'+s.done.length:''
    const Play=step.play&&scenes.plays[step.play]
    const nav=h('nav',{className:'sc-nav','aria-label':'Навигация урока'},
      h('a',{href:course.list},'← '+course.name),
      h('span',null,'Своё приложение · Урок '+place(lesson.id)+' из '+lessons.length),
      h('span',{className:'nx-mode'},'Тренажёр в браузере · '+lesson.minutes+' мин'))
    React.useLayoutEffect(()=>{
      if(over)return
      const node=s.won?go.current:field.current||head.current
      if(!node)return
      if(!roomy()){
        head.current?.scrollIntoView({block:'nearest',behavior:'instant'})
        if(field.current&&!s.won){
          const overflow=node.getBoundingClientRect().bottom+12-innerHeight
          if(overflow>0)window.scrollBy({top:overflow,behavior:'instant'})
          return
        }
      }
      node.focus({preventScroll:true})
      node.scrollIntoView({block:'nearest',behavior:'instant'})
    },[s.step,s.won,s.log,hint,over])
    React.useLayoutEffect(()=>{
      const out=s.log.at(-1)?.out
      if(!s.won||!out||!/(Main PID:|can't open file|^State\s+Recv-Q)/.test(out))return
      const term=desk.current?.querySelector('.sc-term'),status=term?.querySelector('.sc-line:last-child pre')
      if(status)term.scrollTop+=status.getBoundingClientRect().top-term.getBoundingClientRect().top-10
    },[s.won,s.log])
    function keepChoice(event){
      const group=event.currentTarget,button=event.target.closest('button')
      if(!button)return
      requestAnimationFrame(()=>{
        if(!button.isConnected)group.querySelector('.ns-choices button')?.focus({preventScroll:true})
        if(!roomy())group.querySelector('.ns-choices')?.scrollIntoView({block:'nearest',behavior:'instant'})
      })
    }
    // У root своё приглашение с #. В общем терминале строки с собственным
    // приглашением не входят в историю. Здесь доступны только видимые команды.
    function recall(event){
      if(event.target!==field.current||event.nativeEvent?.isComposing||!s.log.length)return
      const by=event.key==='ArrowUp'?1:event.key==='ArrowDown'?-1:0
      if(!by)return
      event.preventDefault()
      event.stopPropagation()
      const input=field.current,h=history.current,typed=s.log.filter(row=>row.cmd)
      if(!h.back)h.draft=input.value
      h.back=Math.max(0,Math.min(typed.length,h.back+by))
      input.value=h.back?typed.at(-h.back).cmd:h.draft
      input.setSelectionRange(input.value.length,input.value.length)
    }
    const clear=()=>{show(0);mistakes.current=0;history.current.back=0}
    function choose(index){
      if(changed())return
      const next=lesson.choose(s,index)
      if(next===s)return
      keep(save(next))
      set(next)
    }
    const reset=()=>{
      if(changed())return
      clear()
      const next=lesson.replay(begin(s.step),[],run,s.priorVisit)
      keep(save(next));set(next)
      if(field.current){field.current.value='';field.current.focus({preventScroll:true})}
    }
    function submit(line){
      history.current.back=0
      if(!line.trim()||changed())return
      const next=lesson.run(s,line,run)
      if(next.done.length!==s.done.length||lesson.action(next)?.cmd!==beat?.cmd)clear()
      else if(!step.independent&&next.log.at(-1)?.slip){
        mistakes.current++
        if(mistakes.current>=2)show(n=>Math.max(n,!step.recall&&mistakes.current>=4?2:1))
      }
      if(s.moves!==next.moves)keep(save(next))
      set(next)
    }
    function forward(){
      if(!s.won||changed())return
      clear()
      if(s.step+1===total){
        const ok=readable.current&&book.finish(id)
        if(ok){
          try{localStorage.removeItem(key)}catch{}
          opened.current=current()
        }
        keep(ok);end(true);return
      }
      const next={...lesson.advance(s,advance(s)),log:lesson.steps[s.step+1].recall?[]:s.log}
      keep(readable.current&&book.save(id,next.step)&&save(next,true))
      set(next)
    }
    const warn=kept!==true&&h('p',{className:'nx-error',role:'alert'},kept==='conflict'?
      'В другой вкладке уже есть изменения. Открыли сохранённый шаг. Повтори последнее действие, если оно ещё нужно.':
      'Шаг не сохранился. После перезагрузки проверь прогресс.')
    if(over)return h('section',{className:'sc nx nx-end'},nav,warn,h(Finish,{lesson,again:()=>{clear();set(begin());end(false)}}))
    const label=at=>at?at+' · root@linux-01:~# ':'root@linux-01:~# '
    const log=step.excerpt?[{cmd:'',at:'orders.conf',out:step.excerpt,ask:true}]:
      s.log.map(l=>({...l,at:l.cmd?label(l.at):'Из сохранённого шага',ask:true,bad:!!l.slip}))
    const control=(name,action)=>h('button',{type:'button',className:'sc-hint',onClick:action},name)
    const view=Play?h('div',{className:'ns-stage',key:s.step,onClick:step.play==='order'?keepChoice:undefined},h(Play,{data:step.with,s,choose})):
      h(PlayWindow,{place:'DAYMAYR · заказы',note:step.do?'Выполнено '+s.done.length+' из '+step.do.length:'Проверка',ok:s.won},
        lesson.scheme&&h(Scheme,{scheme:lesson.schemeAt(s),done:s.step+Number(s.won),trip}))
    const links=beat&&div('sc-links',
      !sample&&control(hint?'Показать команду':'Подсказка',()=>{show(hint+1);field.current?.focus({preventScroll:true})}),
      !!s.moves?.length&&control('Вернуть шаг к началу',reset))
    const details=(step.terms||step.do)&&h('details',{key:s.step,className:'sc-past'},h('summary',null,'Подробнее'),
      step.do&&text('sc-caption',step.say),step.terms?.map(([term,means])=>h('p',{key:term},h('b',null,term+' '),rich(means))))
    return h('section',{className:'sc nx nx-app','data-step':s.step,'data-won':s.won},nav,
      h('div',{className:'sc-play','data-input':!!beat},
        h('div',{className:'sc-guide'},
          h(PlayFace,{mood:s.won?'ok':wrong!==null||s.log.at(-1)?.slip?'miss':'wait',word:s.won?'да':''}),
          h('h1',null,lesson.title),
          h('div',{className:'sc-road',role:'img','aria-label':'Шаг '+(s.step+1)+' из '+total},
            lesson.steps.map((_,i)=>h('i',{key:i,'data-is':i<s.step+Number(s.won)?'done':i===s.step?'now':''}))),
          h('div',{'aria-live':'polite'},
            h('h2',{ref:head,tabIndex:-1},step.title),
            resumed&&h('div',{className:'nx-note'},'Продолжение · шаг '+(s.step+1)+' из '+total+
              (s.won?' · выполнен':s.done.length?' · выполнено '+s.done.length+' из '+step.do.length:'')+
              (last?.resume?' · '+last.resume:'')),
            s.won?h(React.Fragment,null,h('p',null,rich(step.after)),
              h('button',{type:'button',ref:go,className:'sc-go',onClick:forward},s.step+1===total?'Завершить урок':'Дальше')):
            beat?h(React.Fragment,null,
              h('p',null,rich(beat.goal)),
              facts&&!hint&&h('p',{className:'sc-alone'},facts),
              !sample&&hint===1&&h('p',{className:'sc-alone'},rich(beat.hint||(parts.length===1?'Вспомни действие. '+parts[0][1]:'Начни с `'+parts[0][0]+'`. '+parts[0][1]))),
              sample&&beat.cmd.length>25&&h('span',{className:'nx-one-line'},'Набери команду одной строкой'),
              sample&&h(PlayCommand,{input:'app-command'},beat.cmd),
              !sample&&links):
            h(React.Fragment,null,text('sc-caption',step.say),step.ask&&h('p',null,rich(step.ask)),
              step.pick&&h('div',{className:'sc-links',role:'group','aria-label':'Варианты ответа'},step.pick.map((label,i)=>
                h('button',{key:i,type:'button',className:'sc-hint','data-wrong':wrong===i,onClick:()=>choose(i)},label))),
              wrong!==null&&h('p',{role:'status'},rich(step.no)))),
          !beat&&details),
        h('div',{className:'sc-desk',ref:desk,'data-term':!!step.do,onKeyDownCapture:recall},
          !Play&&h(PlayTerminal,{key:s.step,id:'app-command',field,prompt:label(seat(lesson,s)),log,busy:!beat,run:submit}),
          warn,view),
        beat&&div('nx-reference',
          sample&&links,
          sample&&h('dl',{className:'sc-parts'},parts.map(([word,meaning],i)=>h('div',{key:i},h('dt',null,h('code',null,word)),h('dd',null,rich(meaning))))),
          details)))
  }
  function Rows({b=book.read(),next=nextLesson(b)}){
    return h('ol',{className:'nt-list'},lessons.map(l=>{
      const done=!!b.done[l.id],here=l.id===next
      const app=course.key==='app'&&openApp(l,b)
      const resume=app&&(app.step||app.moves?.length)?'Продолжить · шаг '+(app.step+1)+' из '+l.steps.length:''
      return h('li',{key:l.id,className:done?'done':here?'here':''},
        h('a',{href:course.root+'/'+l.id},h('i',{'aria-hidden':true},done?'✓':place(l.id)),
          h('span',null,h('b',null,l.title),h('small',null,l.goal)),
          h('em',null,resume||(done?'Пройден':b.steps[l.id]?'Шаг '+(b.steps[l.id]+1)+' из '+l.steps.length:l.minutes+' мин'))))
    }))
  }
  function Course(){
    const b=book.read(),next=book.next(b),count=Object.keys(b.done).length,started=count||Object.keys(b.steps).length
    const limited=lessons.some(l=>l.locked),locked=lessons.find(l=>l.id===next)?.locked
    const onward=continuation(next)
    const action=locked?'Доступ к уроку ':started?'Продолжить урок ':'Начать урок '
    const note=limited?'Первые 3 урока из 15 бесплатно':count?'Пройдено '+count+' из '+lessons.length:lessons.length+' уроков, около '+hours+' часов'
    return div('tr-path nx-course',
      h(strictUI.Top,{at:'net',scene:strictUI.scene(6),name:'Сети руками',
        text:'Проведи заказ от кассы DAYMAYR до сервера. Найди, где теряется связь.',
        href:onward?onward[0]:next?'#/net/'+next:'#networks',go:onward?onward[1]:next?action+place(next):'Поломки сети',note}),
      h(Rows,{b,next:onward?0:next}),
      div('tr-more nt-more',
        h('a',{href:'#networks'},h('b',null,'Поломки сети'),h('span',null,limited?'Шесть сбоев магазина входят в полный курс.':'Шесть сбоев магазина. Причину ищешь без подсказки, какая команда нужна.')),
        h('a',{href:'#/courses'},h('b',null,'Курс Linux'),h('span',null,'49 уроков, от первой команды до работающего магазина.'))))
  }
  function Page(){
    const id=Number($x().id),lesson=lessons.find(l=>l.id===id)
    if(lesson)return h(lesson.network?NetworkLesson:Lesson,{key:lesson.id,lesson})
    return h(strictUI.Frame,{section:course.section},h(course.List||Course))
  }
  // IDs are stable. In the network course 13 and 10 appear as lessons 8 and 13.
  const before={
    4:{title:'Первый веб-сервер',ids:[1,2,3],why:'Если адреса и порты пока незнакомы, можно пройти уроки 1–3 и вернуться к веб-серверу.'},
    6:{title:'Публикация сайта',ids:[13,10],why:'Перед DNS можно проверить порты в уроке 8 и найти сервер по имени в уроке 13. Сеть уже собрана.'},
    7:{title:'Защита и общее хранилище',ids:[8],why:'Перед настройкой UFW можно посмотреть, как отличить отказ в подключении от тайм-аута.'},
    15:{title:'Финальный проект',ids:[14],why:'Перед запуском сайта по HTTPS можно потренироваться проверять сертификат.'}
  }
  const shortLink=(chapter,id)=>course.root+'/'+id+'?linux='+chapter
  const linuxLink=(chapter,fromLinux)=>['#/courses/'+chapter,(fromLinux?'Вернуться к Linux':'По теме в Linux')+' · '+before[chapter].title]
  const allNet=[course.list,'Весь курс «Сети руками»']
  function tipFor(id,passed){
    if(id===13&&!passed[12])return 'TCP сам повторяет передачу при потере данных. В UDP это решает программа.'
    if(id===10&&!passed[8])return 'Чтобы проверить подключение, после `nc -v -w3` укажи имя сервера и порт. На ответ даётся три секунды.'
  }
  function finishLinks(lesson,next){
    const onward=continuation(next)
    const full=onward||(next?[course.root+'/'+next,titled(next)]:course.beyond)
    const list=[course.list,'Все уроки']
    if(pilot?.free||onward&&course.key==='app')return [full,list]
    if(course.key==='app'&&!next&&typeof schoolPath!=='undefined'&&schoolPath.completedLessons().has(49)){
      const done=schoolPath.completedLessons()
      const onward=done.size===schoolPath.order.length?['#/project','К магазину Амины']:
        schoolPath.dev.every(id=>done.has(id))?['#/courses','Полный курс Linux']:['#/dev','К маршруту разработчика']
      return [onward,[course.beyond[0],'Повторить запуск сайта по HTTPS']]
    }
    if(course.key!=='net')return [full,list]
    // Only a link from Linux changes the main action. Progress stays with book.next().
    const query=typeof location==='undefined'?'':location.hash.split('?')[1]
    const chapter=Number(new URLSearchParams(query).get('linux'))
    const route=before[chapter]
    const at=route?.ids.indexOf(lesson.id)
    if(at>=0){
      const {done}=book.read()
      const id=route.ids.slice(at+1).find(id=>!done[id])
      if(id)return [[shortLink(chapter,id),titled(id)],linuxLink(chapter,true),tipFor(id,done)]
      return [linuxLink(chapter,true),onward||(chapter===4&&place(next)>3?[full[0],'Сети по порядку · урок '+place(next)]:allNet)]
    }
    if(lesson.id===3)return [full,linuxLink(4,false)]
    if(lesson.id===6)return [full,['#/lesson/45','Диагностика сети в Linux']]
    if(lesson.id===10)return [full,linuxLink(6,false)]
    return [full,list]
  }
  function Before({chapter}){
    const route=before[chapter]
    if(course.key!=='net'||!route)return null
    const passed=book.read().done,left=route.ids.filter(id=>!passed[id])
    if(!left.length)return null
    const minutes=left.reduce((sum,id)=>sum+lessons[place(id)-1].minutes,0)
    const partial=left.length<route.ids.length,tip=tipFor(left[0],passed)
    const why=partial&&chapter===6?'Перед DNS можно потренироваться на готовой сети.':route.why
    return div('nt-before',
      h('p',null,h('b',null,partial?'Сети · осталось ':'Сети · ',minutes,' мин. '),why,tip&&rich(' '+tip)),
      div('nt-choices',h('a',{href:shortLink(chapter,left[0])},titled(left[0])),h('a',{href:allNet[0]},allNet[1])))
  }
  return {Page,Before,learned:()=>Object.keys(book.read().done).map(id=>({id:course.key+'-'+id})),count:book.count,passed:id=>!!book.read().done[id],total:book.total,key:book.key,Rows,next:nextLesson,minutes:lessons.reduce((sum,l)=>sum+l.minutes,0)}
}

// The fault simulator rebuilds #inspect on every observation. A composed
// click reaches its host after the shadow-root handler has rendered the new
// controls. Restore only the equivalent check, without handling Tab ourselves.
function retainNetworkCheck(event){
  const root=event.currentTarget.shadowRoot
  const old=event.composedPath().find(el=>el.dataset?.test)
  if(!old||!root||root.querySelector('dialog[open]'))return
  const next=Array.from(root.querySelectorAll('#inspect button[data-test]')).find(el=>el.dataset.test===old.dataset.test)
  if(next&&root.activeElement!==next)next.focus({preventScroll:true})
}
if(typeof document!=='undefined'){
  const bindNetworkChecks=()=>document.getElementById('school')?.shadowRoot?.getElementById('netlab')?.addEventListener('click',retainNetworkCheck)
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindNetworkChecks,{once:true})
  else bindNetworkChecks()
}
