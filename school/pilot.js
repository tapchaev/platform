// Chapter one uses a single lesson frame and the original dialogue bookmarks.
function PilotTop({id,title}){
  const h=P.createElement
  return h(P.Fragment,null,
    h('nav',{className:'fl-nav'},h(courseNavigation.Back),h('span',null,'Глава '+schoolPath.chapterOf(id).id+' · Урок '+schoolPath.number(id)+' из '+schoolPath.order.length+'  ·  '+schoolPath.format(schoolPath.minutes[id])),h(ascentUI.Open,{id}),h(courseLab.Launch,{id})),
    h('div',{className:'fl-top'},h(boutiqueStory.Heading,{id,title,intro:true})))
}
function PilotSteps({names,step,unlocked=step,go,guide}){
  const h=P.createElement
  const list=h('ol',{className:'fl-steps'},names.map((name,i)=>h('li',{key:name,'aria-current':step===i?'step':undefined,'data-done':unlocked>i},
    h('span',null,unlocked>i?'✓':i+1),go&&i<=unlocked&&i!==step?h('button',{onClick:()=>go(i)},name):name)))
  return h(P.Fragment,null,list,h('details',{className:'fl-outline',key:step},
    h('summary',null,guide?'Шаги и помощь':'Все шаги урока'),guide&&h('p',null,guide),list))
}
const pilotParts={
  3:[[0,'Заявка DAYMAYR'],[10,'Папка проекта'],[21,'Вложенные папки'],[35,'Перенос или копия?'],[47,'Код и логотип'],[58,'Заметки для команды'],[67,'Резервная копия'],[73,'Проверка структуры']],
  4:[[0,'Витрина магазина'],[10,'Папка дизайнера'],[23,'Создание каталогов'],[31,'Куда что положить'],[39,'Перенос файлов'],[51,'Проверка папок'],[61,'Значок для сайта'],[75,'Проверка копии'],[82,'Итоговая структура']]
}
function pilotChoices(id,end){
  return 'n'.repeat(ox[id].dialogue.slice(0,end).filter((t,i,all)=>t.role==='student'&&all[i-1]?.role!=='student').length)
}
function pilotReady(id){
  return Wn.choices[id]===pilotChoices(id)||Wn.history.some(entry=>entry.id===id)
}
// A section boundary changes the topic, never the history above it.
function pilotThrough(dialogue,from,until,role){
  while(from<until&&dialogue[from].role===role)from++
  return from
}
// In three explanations the export puts a command's name on a line of its
// own. Inline those terms so the renderer doesn't offer to run a bare cd/mv.
function pilotText(turn){
  const text=vx(turn.text)
  return turn.role==='teacher'?text.replace(/\n\n(cd|mkdir|mv)\n\n/g,' `$1`. '):text
}
function PilotChat({id,dialogue,parts,step,unlocked,seen,show,go,names,fast,setFast}){
  const h=P.createElement,log=P.useRef(null),panel=P.useRef(null)
  const [big,expand]=P.useState(false)
  const end=parts[step+1]?.[0]??dialogue.length
  const stop=fast?end:pilotThrough(dialogue,parts[step][0],end,'teacher')
  const count=Math.max(seen,stop)
  const history=useChatHistory(log,count)
  const limit=history.typing?history.cut:count
  const to=pilotThrough(dialogue,count,end,'student')
  const reply=dialogue.slice(count,to).map(t=>vx(t.text)).join('\n')
  const output=reply.startsWith('Вывод:\n')
  const mark=P.useRef(seen&&seen<dialogue.length?step:null)
  const previous=P.useRef(step),wasFast=P.useRef(fast)
  P.useLayoutEffect(()=>{
    if(count>seen)show(count)
    if(!history.typing&&(previous.current!==step||mark.current===null||fast&&!wasFast.current)){
      history.section(log.current.querySelector('[data-part="'+step+'"]'))
      mark.current=step
    }
    previous.current=step
    wasFast.current=fast
  },[step,count,fast])
  P.useEffect(()=>{
    const sync=()=>expand(document.fullscreenElement===panel.current)
    const close=e=>{if(e.key==='Escape')expand(false)}
    document.addEventListener('fullscreenchange',sync)
    window.addEventListener('keydown',close)
    return ()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',close)}
  },[])
  async function fullscreen(){
    if(big){
      if(document.fullscreenElement===panel.current)await document.exitFullscreen()
      expand(false)
    }else{
      try{await panel.current.requestFullscreen()}catch{expand(true)}
    }
  }
  function advance(){
    if(history.typing)return
    if(count>=end){
      if(!fast&&step===unlocked&&step+1<parts.length)history.send(end)
      go(step+1)
      return
    }
    if(to===end && step+1<parts.length){
      if(history.send(to))go(step+1)
    }else{
      const next=pilotThrough(dialogue,to,end,'teacher')
      if(to===next||history.send(to))show(next)
    }
  }
  const jump=step? h('button',{type:'button',className:'pilot-back',disabled:history.typing,onClick:()=>go(step-1)},'← Назад'):
    h('a',{href:'#/lesson/'+(id-1),className:'fl-tip'},'← Урок '+(id-1))
  const fullName=big?'Свернуть чат':'Развернуть чат'
  return h('section',{className:'fl-desk pilot-read'+(big?' chat-expanded':''),ref:panel,'aria-label':'Диалог с Асланом'},
    h('div',{className:'fl-bar pilot-chat-bar'},
      h('b',null,'Чат с Асланом'),
      h('div',{className:'pilot-chat-tools'},
        h(ChatJump,{history}),
        h('button',{className:'pilot-mode',type:'button',disabled:history.typing,'aria-pressed':fast,
          title:fast?'Обмениваться репликами':'Сразу прочитать все сообщения шага',
          onClick:()=>{history.stop();setFast(!fast)}},
          fast?'По репликам':'Весь шаг'),
        h('button',{type:'button',className:'chat-expand',title:fullName,'aria-label':fullName,'aria-pressed':big,onClick:fullscreen},
          h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,'aria-hidden':true},
            h('path',{d:big?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6'}))))),
    h('div',{className:'pilot-thread'+(fast?' chat-transcript':''),ref:log,role:'log',tabIndex:0,'aria-label':'История диалога'},
      dialogue.slice(0,limit).map((t,i)=>{
        const section=parts.findIndex(([index])=>index===i)
        return h(P.Fragment,{key:i},
          section===-1?null:h('div',{className:'pilot-divider','data-part':section},(section+1)+' · '+names[section]),
          h('div',{className:'pilot-turn '+t.role,'data-line':i},
            h('b',null,t.role==='teacher'?'Аслан':viewSettings.label()),
            h('div',null,h(t.role==='teacher'?studioUI.Talk:studioUI.Reply,{text:pilotText(t),lead:t.lead}))))
      })),
    history.typing?h(ChatTyping):reply?
      h('div',{className:'pilot-composer'+(output?' with-output':'')},
        output&&h('pre',{className:'pilot-output',tabIndex:0,'aria-label':'Твой вывод перед отправкой'},reply),
        h('button',{className:'pilot-send',type:'button',onClick:advance},
          h('span',null,output?'Отправить вывод':reply),h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,'aria-hidden':true},
            h('path',{d:'M4 12h16m-7-7 7 7-7 7',strokeLinecap:'round',strokeLinejoin:'round'})))) :
      h('div',{className:'fl-foot'},jump,
        h('button',{type:'button',className:'fl-main pilot-next',onClick:advance},'Дальше · '+names[step+1]+' →')))
}


// The five milestones describe the route. XP and server credit are independent.
function FirstRoute({inReview,passed}){
  const h=P.createElement,receipt=courseLab.useReceipt(3)
  const [setup,show]=P.useState(()=>location.hash.endsWith('?setup=1'))
  const [status,set]=P.useState('checking')
  const [setupHelp,setSetupHelp]=P.useState('')
  const [retry,again]=P.useReducer(n=>n+1,0)
  const isEarned=courseLab.credited(3)
  const primary=passed?isEarned?5:receipt&&!receipt.example?3:2:inReview?1:0
  P.useEffect(()=>{
    if(!setup)return
    if(!courseLab.local){set('remote');return}
    const stop=new AbortController()
    set('checking')
    const timer=setTimeout(()=>stop.abort(),6500)
    let live=true
    fetch('/lab-status',{signal:stop.signal,cache:'no-store'}).then(r=>r.json()).then(s=>{
      if(live)setSetupHelp(s.setup||'')
      if(live)set(s.diagnosis&&s.diagnosis!=='ready'?s.diagnosis:!(s.supported??s.mac)?'unsupported':!s.virtualbox?'virtualbox':!s.agent?'agent':'ready')
    }).catch(()=>{if(live)set('agent')}).finally(()=>clearTimeout(timer))
    return ()=>{live=false;stop.abort();clearTimeout(timer)}
  },[setup,retry])
  const text={
    checking:'Проверяю связь с лабораторией на твоём компьютере…',
    remote:'Разбор и самопроверка идут прямо здесь, в браузере. Для тренировки на настоящем сервере поставь DAYMAYR Lab. Можно сейчас, можно после разбора.',
    unsupported:'Эта сборка не подходит для твоего компьютера. '+courseLab.requirements,
    package:'В папке нет программы для подготовки ВМ. Распакуй архив курса целиком и запусти из него.',
    version:'Версия VirtualBox отличается от проверенной. Понадобится VirtualBox 7.2.',
    service:'VirtualBox установлен, но список машин не открылся. Открой VirtualBox, проверь сообщение об ошибке и повтори проверку.',
    driver:'В Linux пока не загрузился драйвер VirtualBox. Заверши установку VirtualBox для своего ядра и повтори проверку.',
    virtualbox:setupHelp||'Открой DAYMAYR Lab и заверши установку VirtualBox. Потом проверь связь ещё раз.',
    agent:'Лаборатория пока не отвечает. '+courseLab.howToLaunch,
    ready:'VirtualBox на связи. Выбери вверху «Тренировка · на твоём сервере», чтобы открыть задание и терминал.'
  }[status]
  const hide=()=>{
    show(false)
    if(location.hash.endsWith('?setup=1'))window.history.replaceState(window.history.state,'','#/lesson/3')
    requestAnimationFrame(()=>{
      const desk=document.querySelector('.pilot .fl-grid')
      const target=desk?.querySelector('.pilot-thread,.codeArea textarea,.fl-actions .fl-main')
      target?.focus({preventScroll:true})
      desk?.querySelector('.pilot-read,.pilot-test,.pilot-result')?.scrollIntoView({block:'nearest'})
    })
  }
  return h('section',{className:'first-route'+(setup?' showing':''),'aria-label':'Как пройти урок 3'},
    h('ol',null,['Разбор с Асланом','Команда по памяти','Запуск ВМ','Задание','Проверка'].map((name,i)=>{
      const complete=i<2?i<primary:isEarned
      return h('li',{key:name,'data-done':complete,'aria-current':primary===i?'step':undefined},
        h('span',{'aria-hidden':true},complete?'✓':i+1),name)
    })),
    setup?h('div',{className:'first-setup'},
      h('strong',null,'Первая тренировка на ВМ'),
      h('div',{role:'status'},h('span',null,text)),
      status==='remote'&&h(courseLab.Install),
      (status==='remote'||status==='unsupported')&&h('p',null,'Прогресс хранится в этом браузере и сам на другое устройство не переносится.'),
      h('p',null,'Начни с разбора и самопроверки в симуляторе. Чтобы попробовать команды на linux-01, выбери вверху «Тренировка · на твоём сервере». Отдельно сдавать тренировку после разбора не нужно. Для первого запуска нужен интернет.'),
      h('div',{className:'first-buttons'},
        (['agent','virtualbox','version','service','driver','package'].includes(status))&&h('button',{className:'fl-tip',type:'button',onClick:again},'Проверить связь'),
        h('button',{className:'fl-main',type:'button',onClick:hide},passed?'Вернуться к уроку →':inReview?'К самопроверке →':'К разбору с Асланом →'))):
      h('button',{className:'fl-tip',type:'button',onClick:()=>show(true)},h('span',{className:'first-long'},'Как запустить ВМ?'),h('span',{className:'first-mini'},'Как запустить ВМ?')))
}

function Pilot({id,done}){
  const h=P.createElement, [action]=ri()
  const {dialogue,brief,project}=ox[id],parts=pilotParts[id],last=parts.length
  const [unlocked,unlock]=P.useState(()=>{
    if(pilotReady(id))return last
    const saved=Cv(dialogue,Wn.choices[id]||'').index
    return parts.findLastIndex(([start])=>start<=saved)
  })
  const [step,move]=P.useState(unlocked)
  const [fast,setFast]=P.useState(false)
  const [seen,show]=P.useState(()=>unlocked===last?dialogue.length:Cv(dialogue,Wn.choices[id]||'').index+1)
  const [input,edit]=P.useState('')
  const [log,write]=P.useState('')
  const [correct,pass]=P.useState(false)
  const [busy,wait]=P.useState(false)
  const [xp,award]=P.useState(null)
  const top=P.useRef(null)
  const recall=step===last,finished=xp!==null
  courseLab.useReceipt(id)
  const needsPractice=!courseLab.credited(id)
  // Fit the chat and its reply to the space left by the lesson route and toolbar.
  P.useLayoutEffect(()=>{
    if(id!==3||recall||finished)return
    const page=top.current,desk=page.querySelector('.pilot-read')
    if(!desk)return
    const fit=()=>{
      if(desk.closest('body[data-school]')||desk.matches(':fullscreen,.chat-expanded'))return
      const topEdge=desk.getBoundingClientRect().top+window.scrollY
      page.style.setProperty('--first-offset',Math.ceil(topEdge+10)+'px')
    }
    const observer=new ResizeObserver(fit)
    for(const node of page.querySelectorAll('.first-route,.fl-nav,.fl-top,.fl-instruction'))observer.observe(node)
    fit()
    window.addEventListener('resize',fit)
    return ()=>{observer.disconnect();window.removeEventListener('resize',fit)}
  },[id,recall,finished])
  const names=parts.map(x=>x[1]).concat('Самопроверка')
  P.useEffect(()=>{
    const cursor=parts[unlocked]?.[0]??dialogue.length
    const reached=unlocked===last?dialogue.length:Math.max(cursor,Math.min(seen,(parts[unlocked+1]?.[0]??dialogue.length)-1))
    const choices=pilotChoices(id,reached)
    // Keep an older bookmark within a section until the learner moves on.
    const old=Wn.choices[id]||''
    action({url:'open',id,step:Math.min(cursor,dialogue.length-1),choices:old.length>choices.length&&old.length<=pilotChoices(id).length?old:choices})
  },[action,id,unlocked,seen])
  function go(i){
    if(busy||i>unlocked+1||i>last||i<0)return
    unlock(Math.max(i,unlocked));move(i)
    if(finished){write('');pass(false)}
    award(null)
    if(i<last&&step<last&&!finished)return
    requestAnimationFrame(()=>{top.current?.focus({preventScroll:true});window.scrollTo(0,0)})
  }
  // Replay only the presentation. Keep the unlocked self-check, grade and saved bookmark.
  function replayChat(){
    setFast(false)
    show(0)
    go(0)
  }
  function change(value){edit(value);pass(false);write('')}
  async function submit(complete){
    if(busy||!recall||complete&&!correct)return
    wait(true)
    try{
      const data=await action({url:complete?'complete':'run',id,command:input}).unwrap()
      if(complete){
        award(data.xp);edit('');pass(false);write('')
        requestAnimationFrame(()=>window.scrollTo(0,0))
      }else{write(data.output);pass(true)}
    }catch(e){write(e.data?.error||'Не получилось проверить. Попробуй ещё раз.');pass(false)}
    finally{wait(false)}
  }
  const link=(href,text,className='fl-tip')=>h('a',{href,className},text)
  const button=(label,onClick,className='fl-main')=>h('button',{type:'button',onClick,className,disabled:busy},label)
  const review=()=>h(PilotChat,{id,dialogue,parts,step,unlocked,seen,show,go,names,fast,setFast})
  const test=()=>h('div',{className:'fl-desk workbench recall pilot-test'},
    h('div',{className:'fl-bar'},h('b',null,'student@daymayr'),h('span',null,'тренажёр в браузере')),
    h(recallUI.Prompt,{id,input,update:change}),
    h('div',{className:'codeArea'},h('label',{htmlFor:'pilot-input'},'$'),
      h('textarea',{id:'pilot-input',value:input,rows:1,readOnly:busy,autoComplete:'off',spellCheck:false,autoCapitalize:'off',
        'aria-label':'Команда Linux','aria-describedby':'recall-task',placeholder:'введи команду и нажми Enter',maxLength:8192,
        onChange:e=>change(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();if(!e.repeat&&!correct)submit(false)}}}),
      !correct&&button('Проверить ↵',()=>submit(false),'fl-main execute')),
    h(recallUI.Feedback,{id,passed:correct,log}),
    correct&&button('Завершить разбор →',()=>submit(true),'fl-main full'))
  const reward=()=>h('div',{className:'fl-desk sp-reward pilot-result'},
    h('div',{className:'fl-label'},xp?'✓ Разбор пройден':'✓ Разбор уже пройден'),
    h('h2',null,xp?'Разбор пройден!':'Разбор повторён!'),
    h('p',null,recallTasks[id].success),
    h(ascentUI.Open,{id,variant:'reward'}),
    needsPractice&&h('p',null,courseLab.info(id).note),
    h('div',{className:'fl-actions'},
      needsPractice&&h('a',{href:'#/lesson/'+id+'?practice=1',className:'fl-main',onClick:e=>{
        if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
        e.preventDefault()
        studioUI.showPractice(id)
      }},courseLab.info(id).action+' →'),
      id===3?link('#/lesson/4','Дальше · Урок 4 →',needsPractice?'fl-tip':'fl-main'):link('#/courses/1','К итогам главы →',needsPractice?'fl-tip':'fl-main'),
      !needsPractice&&link('#/lesson/'+id+'?practice=1','✓ '+courseLab.info(id).success),
      id===4&&link('#linux-lab/1','Заявка № 1 · Пропала обложка коллекции →'),
      button('Повторить разбор',replayChat,'fl-tip'),h(reviewUI.LessonLink,{id})),h(shopUI.Result,{id}))
  const guide=fast?'Весь шаг перед тобой. Пролистай вверх, если хочешь перечитать прошлые сообщения.':'Чтобы ответить Аслану, нажми на свою реплику внизу. Историю можно листать вверх.'
  return h(P.Fragment,null,h('section',{className:'fl pilot'+(!finished&&!recall?' in-chat':''),ref:top,tabIndex:-1},
    h(PilotTop,{id,title:e0[0].lessons[id-1].title,step:finished||done(id)?last+1:unlocked,count:last+1}),
    id===3&&h(FirstRoute,{inReview:recall,passed:finished||done(id)}),
    h('div',{className:'fl-grid'},
      h('div',{className:'fl-instruction'},
        h('div',{className:'fl-label'},finished?'Результат':id===3?(recall?'Самопроверка':'Разбор · шаг '+(step+1)+' из '+last):(done(id)?'Повтор · ':'')+'Шаг '+(step+1)+' из '+(last+1)),
        h('h2',null,finished?(needsPractice?courseLab.info(id).name:courseLab.info(id).success):names[step]),
        h('p',null,finished?(schoolPath.saved()?'Результат сохранён в этом браузере.':'Результат доступен до перезагрузки.'):recall?'Теперь твоя очередь. Введи команду по памяти. Подсказки можно открыть в любой момент.':guide),
        recall&&!finished&&button('← К переписке',()=>go(last-1),'fl-tip'),
        recall&&!finished&&button('Пройти диалог заново',replayChat,'fl-tip'),
        h(PilotSteps,{names,step:finished?last+1:step,unlocked:finished||done(id)?last+1:unlocked,go,guide:finished||recall?null:guide})),
      finished?reward():recall?test():review())))
}
