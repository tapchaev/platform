// Local VirtualBox practice. Course IDs and work numbers `n` are stable, `no` is the place in the course.
function createCourseLab(React,path,work,labCards){
  const {createElement:h,useState,useLayoutEffect,useRef,Fragment}=React
  const host='http://127.0.0.1:58715'
  const course='http://127.0.0.1:58618'
  const supportedOrigin=[course,'http://localhost:58618'].includes(location.origin)
  const byID=id=>work.find(task=>task.id===id)
  const href=task=>'#/lesson/'+task.id+'?lab=1'
  const normalized=s=>s.trim().toLowerCase().replaceAll('ё','е')
  function match(t,query,extra=[]){
    const value=normalized(query)
    const numeric=value.match(/^(?:урок\s*)?(?:№\s*)?0*(\d{1,2})$/)
    if(numeric)return t?.no===Number(numeric[1])
    const text=normalized([t?.title,t?.workTitle,t?.topics,...t?.ids||[],...extra].join(' '))
    return value.split(/\s+/).every(word=>text.includes(word))
  }
  const requirements='Для практики нужен VirtualBox 7.2, его предложит поставить DAYMAYR Lab. Основная версия для Mac с Apple Silicon, для Linux на Intel/AMD есть пробная. Версия для Windows ещё готовится.'
  const howToLaunch=/^Mac/.test(globalThis.navigator?.platform)
    ? 'Открой DAYMAYR Lab в папке «Программы». Если увидишь «Установить VirtualBox», нажми и подтверди установку в macOS. Если установка прервалась, в окне Lab нажми «Повторить установку».'
    : 'Запусти ~/.local/bin/daymayr-lab, а если Lab распакована из архива — ./start.sh или Start.cmd. Если она предложит установить VirtualBox, нажми Enter. Оставь окно запуска открытым.'
  const key=id=>'cyborg.linux.vbox.last.v1.'+id
  const memory=new Map()
  const creditKey=id=>'cyborg.linux.vbox.earned.v1.'+id
  const earned=new Map()
  const changed='daymayr:vm-report'
  function valid(r,task){
    if(!task||!r||!Number.isInteger(r.passed)||r.passed<0||r.passed>task.count||r.total!==task.count||
       !Number.isSafeInteger(r.time)||r.time<=0||r.time>=8640000000000000||typeof r.example!=='boolean')return false
    if(r.failed===undefined)return true
    const keys=labCards.find(card=>card.lesson===task.id)?.checks
    return Array.isArray(r.failed)&&r.failed.length===r.total-r.passed&&new Set(r.failed).size===r.failed.length&&
      r.failed.every(k=>typeof k==='string'&&Object.hasOwn(keys||{},k))
  }
  // Three published rubrics gained one check. An earlier independent pass
  // remains earned, but does not prove the additional check.
  function previous(id,r){
    const task=byID(id)
    return task&&(id===21&&task.count===6||id===35&&task.count===5||id===49&&task.count===10)&&r?.total===task.count-1&&
      r.passed===r.total&&r.example===false&&(r.failed===undefined||Array.isArray(r.failed)&&!r.failed.length)&&Number.isSafeInteger(r.time)&&r.time>0&&r.time<8640000000000000
  }
  function earlier(id){
    for(const k of [creditKey(id),key(id)])try{
      const r=JSON.parse(localStorage.getItem(k))
      if(independent(id,r))return null
      if(previous(id,r))return r
    }catch{}
  }
  function last(id){
    const task=byID(id)
    if(!task)return null
    let r=memory.get(id)
    try{
      const saved=JSON.parse(localStorage.getItem(key(id)))
      if(valid(saved,task)&&(!r||saved.time>r.time))r=saved
    }catch{}
    return valid(r,task)?r:null
  }
  function independent(id,r){
    return !!valid(r,byID(id))&&!r.example&&r.passed===r.total
  }
  // Keep the most recent attempt for feedback, and a separate independent pass.
  // A full pre-upgrade receipt is just as valid, including before its first demo.
  function passedAt(id){
    if(!byID(id))return 0
    const receipt=last(id)
    let pass=earned.get(id)
    if(!pass)try{pass=JSON.parse(localStorage.getItem(creditKey(id)))}catch{}
    return independent(id,pass)?pass.time:independent(id,receipt)?receipt.time:earlier(id)?.time||0
  }
  const credited=id=>!!passedAt(id)
  function saveCredit(id,r){
    if(!independent(id,r))return
    let prior=earned.get(id)
    if(!prior)try{prior=JSON.parse(localStorage.getItem(creditKey(id)))}catch{}
    if(independent(id,prior)&&prior.time<=r.time)return
    earned.set(id,r)
    try{localStorage.setItem(creditKey(id),JSON.stringify(r))}catch{}
  }
  function record(id,task,r){
    if(!valid(r,task))return
    const prior=last(id)
    // A second tab may have received the score first.
    if(prior?.time>=r.time)return
    const old=earlier(id)
    if(old&&!independent(id,prior)&&!independent(id,r)&&!independent(id,earned.get(id))){
      try{localStorage.setItem(creditKey(id),JSON.stringify(old))}catch{}
    }
    const receipt={passed:r.passed,total:r.total,time:r.time,example:r.example,...(r.verified===true&&r.passed===r.total&&[15,36,38,39,49].includes(task.n)?{verified:true}:{})}
    const checks=labCards.find(card=>card.lesson===id)?.checks
    if(!r.example&&Array.isArray(r.failed)){
      const failed=Object.keys(checks||{}).filter(key=>r.failed.includes(key))
      if(failed.length===r.total-r.passed)receipt.failed=failed
      if(id===4&&receipt.failed?.includes('photos')&&Array.isArray(r.badPhotos)){
        const bad=[1,2,3].filter(n=>r.badPhotos.includes(n))
        if(bad.length)receipt.badPhotos=bad
      }
    }
    saveCredit(id,independent(id,receipt)?receipt:prior)
    // Retain only the names of checks to revisit in this assignment. Keep the
    // earned receipt unchanged and never send server mistakes to the interview.
    const review=Object.keys(checks||{}).filter(k=>receipt.failed?.includes(k)||
      (!prior?.example&&prior?.failed?.includes(k))||Array.isArray(prior?.review)&&prior.review.includes(k))
    const current=review.length?{...receipt,review}:receipt
    memory.set(id,current)
    try{localStorage.setItem(key(id),JSON.stringify(current))}catch{}
    window.dispatchEvent(new Event(changed))
    return current
  }
  function useReceipt(id){
    const [,update]=useState(0)
    useLayoutEffect(()=>{
      const draw=()=>update(v=>v+1)
      window.addEventListener(changed,draw)
      window.addEventListener('storage',draw)
      return ()=>{window.removeEventListener(changed,draw);window.removeEventListener('storage',draw)}
    },[])
    return id?last(id):null
  }
  const plan=createPracticePlan(React,path,work,{credited,last,href,useReceipt,local:supportedOrigin})
  const {Exam,Example}=createIndependentExam(React)
  const score=r=>r.passed+' из '+r.total
  // Frames live at the agent origin. Only navigation and display events cross
  // this boundary. Terminal input and the agent nonce never reach the course.
  // Lab tells what exactly is missing: VirtualBox, its version, a driver or the agent itself.
  function Health(){
    const [text,tell]=useState('Проверяю, что мешает…')
    useLayoutEffect(()=>{
      const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),6500)
      let live=true
      const say={
        unsupported:'Эта сборка не подходит для твоего компьютера. '+requirements,
        package:'В папке нет программы для подготовки серверов. Распакуй архив курса целиком и запусти из него.',
        version:'Версия VirtualBox отличается от проверенной. Понадобится VirtualBox 7.2.',
        service:'VirtualBox установлен, но список машин не открылся. Открой VirtualBox и посмотри, какую ошибку он показывает.',
        driver:'В Linux пока не загрузился драйвер VirtualBox. Заверши установку VirtualBox для своего ядра.',
        agent:'Программа с серверами закрыта или ещё запускается. '+howToLaunch
      }
      fetch('/lab-status',{signal:stop.signal,cache:'no-store'}).then(r=>r.json()).then(s=>{
        const state=s.diagnosis&&s.diagnosis!=='ready'?s.diagnosis:!(s.supported??s.mac)?'unsupported':!s.virtualbox?'virtualbox':'agent'
        if(live)tell(state==='virtualbox'?s.setup||'Открой DAYMAYR Lab и заверши установку VirtualBox.':say[state]||say.agent)
      }).catch(()=>{if(live)tell(say.agent)}).finally(()=>clearTimeout(timer))
      return ()=>{live=false;stop.abort();clearTimeout(timer)}
    },[])
    return h('p',{role:'status'},text)
  }
  function DeskFrame({taskNumber,mode='cabinet',machine,onAction}){
    const ref=useRef(null),handler=useRef(onAction)
    handler.current=onAction
    const [height,resize]=useState(610),[attempt,retry]=useState(0),[offline,fail]=useState(false)
    useLayoutEffect(()=>{
      if(!supportedOrigin)return
      const timer=setTimeout(()=>fail(true),9000)
      function receive(e){
        if(!ref.current||e.origin!==host||e.source!==ref.current.contentWindow||e.data?.type!=='daymayr.desk.v1')return
        const msg=e.data
        if(msg.action==='ready'){clearTimeout(timer);fail(false);return}
        if(msg.action==='height'&&Number.isFinite(msg.height)&&mode==='cabinet'){
          resize(Math.min(2200,Math.max(260,Math.ceil(msg.height)+2)))
          return
        }
        handler.current(msg)
      }
      window.addEventListener('message',receive)
      return ()=>{clearTimeout(timer);window.removeEventListener('message',receive)}
    },[attempt,taskNumber,mode])
    if(offline)return h('div',{className:'srv-card'},h('h2',null,'Сервер пока не отвечает'),h(Health),
      h('div',{className:'srv-act'},h('button',{type:'button',className:'tr-go',onClick:()=>{fail(false);retry(v=>v+1)}},'Подключиться снова')))
    return h('iframe',{ref,key:attempt,className:'vm-'+mode,title:mode==='cabinet'?'Управление виртуальными машинами':'Терминал SSH · Урок '+(work.find(t=>t.n===taskNumber)?.no??taskNumber),
      style:mode==='cabinet'?{height}:undefined,src:host+'/'+mode+'/'+taskNumber+(machine?'#'+machine:''),
      referrerPolicy:'no-referrer',onLoad:()=>ref.current?.contentWindow?.postMessage({type:'daymayr.desk.open',n:taskNumber},host)})
  }
  let pendingConsole=null
  function LabRoute(){
    const [params]=I_()
    function navigate(msg){
      const task=work.find(t=>t.n===msg.n),target=task?.id??path.order[msg.n-1]
      if(!target||!Number.isInteger(msg.n))return
      if(msg.action==='terminal'&&(task?.projectIds||task?.ids)?.includes(msg.id)){
        pendingConsole={id:target,machine:msg.id}
        location.hash=href(task)
      }else if(msg.action==='lesson')location.hash='/lesson/'+target
      else if(msg.action==='practice'&&task)location.hash=href(task)
    }
    return h(plan.Overview,{params,DeskFrame,navigate})
  }
  // Before the servers answer, the bench shows how it is wired and what to do next.
  function Bench({state,id,ids,kind,href:target,again}){
    const elsewhere=state==='elsewhere',vm=plan.machine(ids[0]),names=ids.join(' и ')
    const skip=h(studioUI.Next,{id,skip:true,className:'tr-quiet'})
    const heading=carryUI.hasLab()?names+(ids.length>1?' ждут в Lab':' ждёт в Lab'):'Как открыть '+names
    const what=ids.length>1?'VirtualBox запускает две виртуальные машины. У каждой свой Linux и свои файлы.':
      'VirtualBox запускает внутри твоего компьютера отдельный сервер с Linux. Это виртуальная машина. У неё свой диск и свои файлы.'
    // One thing to do on every screen. The rest is closed until asked.
    const room=(mood,word,...body)=>h('div',{className:'vm-help',role:state==='loading'?'status':undefined},
      h('div',{className:'bench-room','data-first':id===3&&elsewhere},h(Sleeper,{mood,word}),h('div',{className:'bench-body'},...body)))
    if(state==='loading')return room('run','ищу',h('h2',null,'Ищу сервер на этом компьютере'),h('p',null,'Обычно это занимает пару секунд.'))
    if(elsewhere&&!plan.canInstall)return room('sleep','',h('h2',null,'Это задание подождёт'),h(plan.Install),
      h('div',{className:'bench-act'},h(studioUI.Next,{id,className:'vm-entry'})))
    if(!elsewhere)return room('miss','где ты?',h('h2',null,'Сервер пока не отвечает'),h(Health),
      h('div',{className:'bench-act'},h('button',{type:'button',className:'vm-entry',onClick:again},'Подключиться снова'),skip))
    return room('sleep','',
      h('h2',null,id===3?'Твой первый сервер с Linux':heading),
      h('p',null,what),
      !carryUI.hasLab()&&h('p',null,h('b',null,'Один раз '),'установи DAYMAYR Lab. При первом запуске она поможет установить VirtualBox.'),
      h('p',null,h('b',null,'Затем '),'вернись в эту вкладку и нажми «Открыть в Lab». В уроке выбери '+'«'+(ids.length>1?'Включить серверы':'Включить сервер')+'». '+(id===3?'В терминале урока набери hostname. Ответ linux-01 означает, что ты на учебном сервере.':'Дальше команды вводи в терминале урока на '+names+'.')),
      h(plan.Install,{ids,to:target}),
      h('p',{className:'bench-note'},kind==='train'?'Lab проверит результат на сервере. ':(kind==='exam'?'Зачёт сдаётся':'Этап проекта сдаётся')+' на сервере: Lab проверит то, что ты на нём настроишь. ',skip),
      h('details',{className:'ssh-how'},h('summary',null,'Что будет дальше'),
        h('p',null,howToLaunch,' В первый раз Lab загрузит диск с Linux, это около 600 МБ.'),
        id===3&&h('p',null,'У этого сервера свой диск. Файлы из тренажёра на него не переносятся. Когда закончишь, нажми «Выключить» над терминалом и подтверди. Файлы на диске останутся.'),
        h('p',null,requirements),
        h('p',null,'Памяти под '+(ids.length>1?'эти серверы':'этот сервер')+': '+ids.reduce((n,id)=>n+plan.machine(id).ram,0)+' ГиБ. '+plan.system(vm)+' скачается сам. Результаты проверок хранятся в курсе, который открывает Lab.')),
      h(plan.Ssh,{ids}))
  }
  function Sleeper({mood,word}){
    const ref=useRef(null)
    useLayoutEffect(()=>{
      ref.current.innerHTML=window.cyberObarg.draw({mood})
      window.cyberObarg.say(ref.current.firstChild,mood,word)
    },[mood,word])
    return h('div',{className:'bench-who','aria-hidden':true,ref})
  }
  const practiceMode=params=>['lab','practice','blog'].some(key=>params.get(key)==='1')
  // A direct visit from the profile keeps the way back to the same Lab session.
  const Visited=React.createContext(false)
  function Launch({id,stage='finish'}){
    const [params,update]=I_()
    const active=practiceMode(params),visited=React.useContext(Visited)
    // The last answer may save the result before the learner opens the summary.
    const [returning]=useState(()=>path.completedLessons().has(id))
    const receipt=useReceipt(id)
    function choose(vm){
      if(vm===active)return
      const next=new URLSearchParams(params)
      for(const key of ['practice','lab','blog','setup','sample'])next.delete(key)
      if(vm)next.set('practice','1')
      update(next,{replace:true,preventScrollReset:true})
    }
    if(!byID(id))return null
    // First pass: explain the order. The finish has its own action for Lab.
    if(!active&&!visited&&!receipt&&!credited(id)){
      if(stage==='finish')return null
      if(!returning)return h('div',{className:'vm-stages'},
        h('span',null,h('small',null,stage==='checked'?'Готово':'Сейчас'),stage==='lesson'?'Разбор в тренажёре':'Самопроверка в тренажёре'),
        h('i',{'aria-hidden':true},'→'),
        h('span',null,h('small',null,stage==='lesson'?'После самопроверки':'Дальше'),'Задание на сервере в Lab'))
    }
    return h('div',{className:'vm-modes',role:'group','aria-label':'Режим урока'},
      h('button',{className:'vm-train',type:'button','aria-pressed':!active,onClick:()=>choose(false)},
        stage==='finish'?'1. Итоги':stage==='lesson'?'1. Разбор':'1. Самопроверка',h('small',null,stage==='finish'?'тренажёра':'в тренажёре')),
      h('button',{className:'vm-entry',type:'button','aria-pressed':active,title:plan.info(id).name,onClick:()=>choose(true)},(credited(id)?'✓ ':'2. ')+plan.info(id).label,h('small',null,'на сервере в Lab')))
  }
  // The reader and the trusted SSH frame stay mounted when the learner switches modes.
  function Workspace({id,children}){
    const [params]=I_()
    const active=practiceMode(params)
    const sample=id===4&&params.get('sample')==='1'
    const [visited,visit]=useState(active&&!sample)
    const room=useRef(null)
    const blog=params.get('blog')==='1'
    useLayoutEffect(()=>{
      if(!active)return
      if(!sample)visit(true)
      const frame=requestAnimationFrame(()=>{
        // The learner may already be following the return link. Moving focus
        // between keydown and Enter would toggle the summary instead.
        if(room.current?.contains(document.activeElement))return
        const extra=blog&&room.current?.querySelector('.hw-extra')
        if(extra){
          extra.open=true
          extra.querySelector('summary')?.focus({preventScroll:true})
          extra.scrollIntoView({block:'start'})
        }else{
          const modes=document.querySelector('#root .vm-modes')
          if(document.activeElement===document.body)
            modes?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
          modes?.scrollIntoView({block:'nearest'})
        }
      })
      return ()=>cancelAnimationFrame(frame)
    },[id,active,blog,sample])
    const showRoom=byID(id)&&(visited||active)
    return h(Visited.Provider,{value:visited},children,showRoom&&h('section',{ref:room,className:'vm-room',hidden:!active,'data-sample':sample,'aria-label':'Практика на сервере'},
      h('h1',{className:'ed-sr'},'Урок '+byID(id).no+'. '+(sample?'Пример проверки':plan.info(id).label+' на сервере')),
      (visited||!sample)&&h(Session,{key:id,task:byID(id),id}),sample&&h(Example)))
  }
  function Session({id,task}){
    const receipt=useReceipt(id)
    const [machine,openConsole]=useState(()=>pendingConsole?.id===id?pendingConsole.machine:null)
    useLayoutEffect(()=>{pendingConsole=null},[])
    const issue=!receipt?.example&&receipt?.failed?.[0]
    const [height,resize]=useState(160)
    const format=plan.info(id),exam=task.kind==='exam'
    const passed=credited(id)
    const former=passed&&earlier(id)&&!independent(id,receipt)&&!independent(id,earned.get(id))
    const card=labCards.find(card=>card.lesson===id)
    const topic=card?.topics.find(t=>t.keys.includes(issue))
    const frame=useRef(null),passage=useRef(null),session=useRef(null)
    const [state,set]=useState(supportedOrigin?'loading':'elsewhere')
    const [attempt,retry]=useState(0)
    // «room»: the server is off or starting, the panel fills the place. «desk»: the task and the terminal.
    const [view,setView]=useState(''),[visit,again]=useState(0),[won,celebrate]=useState(false)
    const work=ox[id].homework,title=id===4?'Обложка для Амины':work?.title||task.workTitle||task.title
    // Every request keeps its own customer. Amina owns the shop, the others come to her for help.
    const client=work?.from||'Амина',from=client==='Амина'?'Амина, магазин DAYMAYR':client
    const request=work?.request?.replaceAll('`','')
    // On a middle step the way forward is «Дальше», so the check button steps back.
    const [middle,setMiddle]=useState(false),sheet=useRef(null)
    // The header counts the browser part only. The server takes longer, so say it before the start.
    const server=path.minutes[id]-path.talk[id],hours=Math.round(server/30)/2
    const time=server>0?'Займёт около '+(server<80?Math.round(server/15)*15+' минут':hours===1?'часа':String(hours).replace('.',',')+(hours%1?' часа':' часов'))+'. Можно прерваться и вернуться.':''
    function hello(){
      frame.current?.contentWindow?.postMessage({type:'daymayr.lab.open',n:task.n,fromTerminal:!!machine,finished:path.completedLessons().has(id),independent:exam,
        theme:document.documentElement.dataset.theme==='dark'?'dark':'light',
        brief:{title,task:task.goal,time,...(request?{from,request}:{})},quiet:middle&&!issue},host)
    }
    useLayoutEffect(()=>{
      if(!supportedOrigin)return
      const watch=new MutationObserver(hello)
      watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
      return ()=>watch.disconnect()
    })
    useLayoutEffect(()=>{if(supportedOrigin)hello()},[middle,issue])
    useLayoutEffect(()=>()=>passage.current?.drop(),[])
    const toRoom=type=>frame.current?.contentWindow?.postMessage({type:'daymayr.lab.'+type,n:task.n},host)
    const door=()=>passage.current||=createPassage({
      inside:()=>toRoom('inside'),outside:()=>toRoom('left'),halt:()=>toRoom('halt'),
      home:()=>frame.current?.focus({preventScroll:true}),
      // After the way in the keyboard belongs to the terminal.
      arrive(){
        const desk=session.current?.querySelector('.vm-console')
        desk?.focus({preventScroll:true})
        desk?.contentWindow?.postMessage({type:'daymayr.desk.focus',n:task.n},host)
      }
    })
    // «exit» in the terminal leads outside: the server stays on, the student decides what to do with it.
    function atDoor(msg){
      if(msg.action==='link')door().linked()
      else if(msg.action==='left'&&view==='desk')door().leave(frame.current,task.ids)
    }
    useLayoutEffect(()=>{if(issue&&sheet.current)sheet.current.scrollTop=0},[issue,receipt?.time])
    useLayoutEffect(()=>{
      if(!supportedOrigin)return
      let timer
      const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>set('offline'),14500)}
      function receive(e){
        if(!frame.current||e.origin!==host||e.source!==frame.current.contentWindow)return
        const msg=e.data
        if(msg?.type!=='daymayr.lab.v1'||msg.n!==task.n)return
        if(msg.event==='terminal'&&(task.projectIds||task.ids).includes(msg.id)){openConsole(msg.id);return}
        if(msg.event==='height'&&Number.isFinite(msg.height)){
          resize(Math.max(66,Math.min(1600,Math.ceil(msg.height)+2)))
          return
        }
        if(msg.event==='view'&&['room','desk'].includes(msg.view)){
          // After a restart the old SSH session is gone, so the terminal starts afresh.
          if(msg.view==='room')door().preload()
          setView(old=>{if(old==='room'&&msg.view==='desk')again(v=>v+1);return msg.view})
          return
        }
        if(['wake','again'].includes(msg.event)){door()[msg.event](frame.current,{...msg,ids:task.ids});return}
        if(msg.event==='boot'){door().boot({stage:Number(msg.stage),text:typeof msg.text==='string'?msg.text.slice(0,240):''});return}
        if(msg.event==='out'){door().mayHalt(msg.halt===true);return}
        if(msg.event!=='state')return
        wait()
        set('ready')
        const r=msg.result
        const saved=record(id,task,r)
        if(saved)celebrate(independent(id,saved)?saved.time:0)
      }
      window.addEventListener('message',receive)
      timer=setTimeout(()=>set('offline'),7500)
      return ()=>{clearTimeout(timer);window.removeEventListener('message',receive)}
    },[attempt,id])
    const elsewhere=state==='elsewhere'
    const check=issue&&card?.checks[issue]
    const success=passed&&independent(id,receipt),left=receipt?receipt.total-receipt.passed:1
    // A training ends quietly, inside its own card. Tests and stages open the shop.
    const quietly=success&&won===receipt.time&&task.kind==='train'
    const revisit=success&&Array.isArray(receipt.review)?card?.topics.filter(t=>t.keys.some(k=>receipt.review.includes(k))):[]
    const desk=h('div',{ref:session,className:'vm-session','data-view':state==='ready'?view:'','data-terminal':!!machine,'data-middle':middle&&!issue&&!quietly,'data-done':quietly},
      h('div',{className:'vm-mentor'},
        !exam&&h('header',null,h('i',{'aria-hidden':true}),h('strong',null,'Аслан ведёт по шагам'),h('span',null,task.kind==='train'?'Тренировка ':'Этап проекта ',plan.ordinal(task))),
        h('div',{ref:sheet,className:'vm-brief',tabIndex:0,role:'region','aria-label':'Условия задания'},
          h('h2',null,title),
          (!middle||receipt||view!=='desk')&&h(Thing,{id,checks:card?.checks,receipt,ids:task.ids}),
          revisit?.length>0&&h('details',{className:'vm-recap'},h('summary',null,'Вспомнить, что исправил'),
            ...revisit.map(t=>h('details',{key:t.keys[0]},h('summary',null,t.question),h('p',null,t.answer)))),
          // What went wrong stands above the task, where the eyes already are.
          check&&!success&&h('div',{className:'vm-correction',role:'status'},
            h('strong',null,left>1?'Осталось '+left+'. Начни с этого: «'+check+'»':'Осталось одно: «'+check+'»'),
            topic?.clue&&h('p',null,topic.clue),
            topic&&h('details',{key:issue},h('summary',null,topic.clue?'Как сравнить файлы':'Подсказка'),h('p',null,topic.question),h('p',null,topic.answer))),
          quietly&&h('div',{className:'vm-ok',role:'status'},h('strong',null,'Всё на месте'),
            h('ul',null,...Object.entries(card?.checks||{}).map(([key,text])=>h('li',{key},text))),
            h('button',{type:'button',className:'lp-brief-link',onClick:()=>celebrate(false)},'Вернуться к заданию')),
          // A step-by-step task keeps its request one press away, a test shows it at once.
          exam&&request&&h('p',{className:'lp-request'},request),
          exam&&id!==4&&request&&h('p',{className:'lp-from'},from),
          id!==4&&h('p',{className:'vm-goal'},task.goal),
          task.projectIds&&h('p',null,h('a',{className:'vm-project-link',href:'#/lab?project=daymayr'},'Открыть серверы магазина')),
          exam?h(Exam,{task,card,receipt,passed,local:supportedOrigin}):h(studioUI.Practice,{id,onStep:setMiddle}))),
      h('div',{className:'vm-bench'+(machine?' with-ssh':'')},
        h('div',{className:'vm-controls'},
        supportedOrigin&&h('iframe',{ref:frame,key:attempt,src:host+'/embed/'+task.n+'#lesson',style:{height},title:'VirtualBox · '+task.title,
          referrerPolicy:'no-referrer',className:state==='ready'?'vm-loaded':'vm-wait','aria-hidden':state!=='ready',
          onLoad:hello}),
        state!=='ready'&&h(Bench,{state,id,ids:task.ids,kind:task.kind,href:href(task),again:()=>{set('loading');retry(v=>v+1)}})),
        h('div',{className:'vm-result',role:'status'},
          former&&h('span',null,'Сдано по прежним условиям. Отдельно проверь ',id===21?'восстановление данных.':id===35?'копию data.conf.bak.':'доступ к секрету.'),
          success&&!receipt.example&&[15,36,38,39,49].includes(task.n)&&h('span',null,receipt.verified?'Проверено после перезапуска.':'Сейчас работает. После перезапуска ещё не проверяли.'),
          receipt&&(success||!exam&&state!=='ready')&&h('span',null,receipt.example?'Пример · без зачёта':success?'✓ '+format.success:passed?'Результат сохранён · последняя попытка':'Последняя проверка',' · ',score(receipt)),
          (passed||state==='ready')&&h(studioUI.Next,{id,skip:!passed,className:passed?'vm-next':'vm-skip'}),
          passed&&carry.inLab&&h('a',carry.link('#/lesson/'+id),'Показать и на сайте ↗')),
        state==='ready'&&!machine&&h('div',{className:'bench-way'},h(plan.Route,{ids:task.ids,live:true}),h(plan.Ssh,{ids:task.ids})),
        machine&&h(DeskFrame,{key:visit,mode:'console',taskNumber:task.n,machine,onAction:atDoor})),
      success&&won===receipt.time&&state==='ready'&&task.kind!=='train'&&h(Shop,{id,title,format,ordinal:plan.ordinal(task),back:()=>celebrate(false)}))
    // Expanded support must not take rows away from the task or SSH terminal.
    return h(Fragment,null,desk,h(plan.Help,{no:task.no,state,receipt}))
  }
  // The end of a task on the server: the shop opens. The server keeps running behind it.
  function Shop({id,title,format,ordinal,back}){
    const ref=useRef(null)
    useLayoutEffect(()=>ref.current?.focus({preventScroll:true}),[])
    return h('section',{className:'vm-shop',role:'status'},h('div',null,
      h('h2',{ref,tabIndex:-1},id===4?'Обложка в витрине':'Сделано'),
      h('p',null,id===4?'У Амины своя копия снимка, а оригинал остался у дизайнера. Проверка подтвердила, что файлы на сервере лежат по местам.':
        '«'+title+'». Lab зашла на сервер и проверила: все условия выполнены.'),
      h('p',{className:'vm-shop-note'},format.success,'. ',format.label,' ',ordinal,'.'),
      h('div',{className:'vm-shop-act'},h(studioUI.Next,{id,className:'vm-shop-next'}),
        h('button',{type:'button',onClick:back},'Вернуться на сервер'))))
  }
  function Practice({id,children}){
    const task=byID(id)
    const tip={
      20:'На стенде DNS находится по адресу 192.168.56.53. Записи для этой сети указаны в задании.',
      21:'При настройке WordPress укажи адрес сайта http://127.0.0.1:48021 на своём компьютере.',
      24:'Сохрани доступ для student по ключу. Сначала разреши 2222, проверь вход и только затем закрой 22.',
      35:'Работай только с дополнительным диском на 5 ГиБ. Его имя может отличаться от примера.',
      37:'Используй образ 37.img из панели. Не меняй системный раздел и режим загрузки.',
      38:'Ошибку нужно исправить в учебной копии fstab. Порядок действий указан в задании.',
      39:'Для RAID выделены два пустых диска по 2 ГиБ. Проверь их имена в lsblk.',
      42:'Установка Debian выполняется в окне VirtualBox. Инструкция по подключению ключа находится внутри панели.',
      44:'Порты для двух софтфонов на твоём компьютере и диапазон RTP указаны в задании.',
      45:'Для FreePBX на Apple Silicon нужна Debian 12 amd64 внутри pbx-01. Оставь время на установку отдельно. На нашем M4 она заняла 2 ч 32 мин.',
      47:'Сервер Zabbix — 192.168.56.30, резервная БД — 192.168.56.40. Используй терминалы машин и кнопку «Открыть Zabbix».',
      48:'Используй сервер из урока 47. Установи агент на web-01 с адресом 192.168.56.10.',
      49:'Кнопка проверки создаёт два тестовых посещения. Для HTTPS используется учебный сертификат.'
    }[task.n]
    if(!(children||task.scope||tip||task.temporary))return null
    return h('div',{className:'vm-inline'},
      children,
      task.scope&&h('div',{className:'vm-addresses vm-scope'},
        h('p',null,h('strong',null,'Где работаешь'),task.scope[0]),
        h('p',null,h('strong',null,'Что проверит лаборатория'),task.scope[1])),
      tip&&h('small',{className:'vm-addresses'},tip),
      task.temporary&&h('small',{className:'vm-addresses vm-temporary'},task.temporary))
  }
  // Keep the original exports intact. Adapt only the practical brief shown in this course.
  function instructions(id,source){
    const n=byID(id)?.n
    const guide=byID(id)?.guide
    if(guide)return ['## Практика в VirtualBox',guide.goal,
      ...guide.steps.map((s,i)=>(i+1)+'. '+s),'Команда для терминала сервера',
      'BASH\n'+guide.command+'\n📋'].join('\n\n')
    if(n===5)return source.replace('sudo useradd -m d.ivanov','id d.ivanov || sudo useradd -m -s /bin/bash d.ivanov\nsudo -iu d.ivanov')+'\n\nПосле проверки дерева вернись к student командой exit.'
    if(n===7)return source.replace(/^Предполагается, что на сервере.*$/m,'Для записи от имени testuser используй sudo -u testuser tee и tee -a с полным путём к файлу.')
      .replace('1. Найди исполняемый','Сначала подготовь зависимости на linux-01.\n\nBASH\nid testuser || sudo useradd -m testuser\nsudo apt update && sudo apt install -y iputils-ping plocate nginx\n📋\n1. Найди исполняемый')
    if(n===8)return source.replace('Ты уже подключен к серверу как root через SSH.','Открой терминал linux-01 под student и выполни sudo -i.')
      .replace(/^7\. Вход как junior:.*$/m,'7. Из сеанса student выполни su - junior и введи учебный пароль junior. Вход по SSH на стенде работает по ключу.')
      .replace(/^10\. Попытка входа как root:.*$/m,'10. Из сеанса student выполни sudo passwd -S root. Проверь, что статус L указывает на заблокированный пароль root.')
    if(n===12)return source.replace('sudo groupadd developers','getent group developers || sudo groupadd developers')
    if(n===20)return source.replaceAll('\\"','"').replaceAll('reload bind9','reload named').replaceAll('bind9utils','bind9-utils').replaceAll('192.168.5.10','192.168.56.53').replaceAll('192.168.5.20','192.168.56.10')
      .replaceAll('192.168.5.21','192.168.56.21').replaceAll('192.168.5.0/24','192.168.56.0/24')
      .replaceAll('db.192.168.5','db.192.168.56').replaceAll('5.168.192.in-addr','56.168.192.in-addr')
      .replace(/20(\s+IN\s+PTR\s+portal)/g,'10$1').replace(/^13\. На клиентской машине.*$/m,'13. На client-01 установи dnsutils. Для проверки запрашивай записи непосредственно у сервера 192.168.56.53.')
      .replace(/^14\. Проверь работу DNS:.*$/m,'14. Выполни dig @192.168.56.53 portal.game.test и dig @192.168.56.53 game1.game.test +tcp.')
    if(n===21)return source.replaceAll('192.168.1.100','192.168.56.21').replace('HTTP · 18080','http://127.0.0.1:48021')
    if(n===24)return source.replace(/^Эта работа для отдельной учебной.*$/m,'Работай только на guard-01. До изменений сделай снимок выключенной ВМ в VirtualBox. Порты 22 и 2222 уже предусмотрены лабораторией. Держи открытым сеанс student, сохрани его ключ. Второй терминал открой на client-01.')
      .replaceAll('АДРЕС_СЕРВЕРА','192.168.56.24').replaceAll(/на своём компьютере/gi,'на client-01').replace('со своего компьютера','с client-01').replace('в панели стенда и в UFW','в UFW')
    if(n===25)return source.replace('1. Создай папки:', 'На net-01 сначала установи Samba и подготовь пользователей.\n\nBASH\nsudo apt update && sudo apt install -y samba\ngetent group designers || sudo groupadd designers\nid accountant || sudo useradd -m accountant\n📋\n1. Создай папки:')
      .replace('sudo systemctl status smbd.', 'sudo systemctl status smbd.\n\n7. На client-01 установи smbclient и введи три учебных пароля в терминале клиента с помощью команды из панели. Нажми «Проверить».')
    if(n===30)return source.replace('-mtime +30 -delete 2>/dev/null','-mtime +30 -print 2>/dev/null\nsleep 600').replace("'.log.'","'*.log.*'")
    if(n===31)return source.replace('Заверши тестовый процесс','Сначала нажми «Проверить» в задании. Затем заверши тестовый процесс')
    if(n===44)return source
      .replace(/^Тебе понадобятся учебная Ubuntu.*$/m,'Для практики нужны voice-01 и два софтфона на своём компьютере. «Подключить телефоны» в практике урока откроет порты только на этом компьютере. Звонки проходят внутри учебной АТС.')
      .replace('На сервере найди адрес интерфейса в сети телефонов. Пропусти 127.0.0.1.','На voice-01 проверь сетевые интерфейсы.')
      .replace('Вместо IP_АТС подставь IPv4 сервера в учебной сети.','Адреса для связи с твоим компьютером уже указаны.')
      .replace('bind=IP_АТС:5070','bind=0.0.0.0:5070\nexternal_signaling_address=127.0.0.1\nexternal_media_address=127.0.0.1')
      .replaceAll('direct_media=no','direct_media=no\nrewrite_contact=yes\nforce_rport=yes\nrtp_symmetric=yes')
      .replace('После добавления транспорта','В существующей секции [general] файла /etc/asterisk/rtp.conf на voice-01 замени два значения. Вторую секцию [general] создавать не нужно.\n\nINI\nrtpstart=16000\nrtpend=16011\n📋\n\nПосле добавления транспорта')
      .replace('sudo asterisk -rx "pjsip show transports"', 'sudo asterisk -rx "rtp show settings"\nsudo asterisk -rx "pjsip show transports"')
      .replace(/^На обоих телефонах.*На кассе логин/m,'В практике урока нажми «Подключить телефоны». В обоих клиентах на своём компьютере выбери SIP, UDP и сервер 127.0.0.1:5070. Локальные порты клиентов должны различаться. Оставь порты 5070 и 16000–16011 свободными для лаборатории. На кассе логин')
    if(n===46)return source.replace(/Открой «Открыть почту.command» из папки lab\.[^\n]*/,'Запусти mail-01 в практике урока. Выполняй команды аудита в терминале этой ВМ. Для повторной проверки сохрани оба отчёта.')
    if(n===47)return source.replace(/^1\. Подключись по SSH к Zabbix.*$/m,'1. Запусти урок и нажми «Подготовить задачу» для установки сервера на monitor-01 и подключения репозитория на db-01.')
      .replace(/^2\. Подключись по SSH к резервному.*$/m,'2. На db-01 установи MariaDB и проверь, что она работает.')
      .replace('следуя инструкциям из урока (wget, dpkg, apt update, apt install zabbix-agent)','после подключения репозитория (sudo apt install zabbix-agent)')
      .replaceAll('http://192.168.10.5/zabbix','http://127.0.0.1:48047/zabbix').replaceAll('192.168.10.5','192.168.56.30').replaceAll('203.0.113.20','192.168.56.40').replaceAll('mysqld','mariadbd')
    if(n===48)return source.replace('Подготовка окружения:', 'В практике урока нажми «Подготовить задачу». На web-01 установи агент командой sudo apt install zabbix-agent. Настрой Server=192.168.56.30, ServerActive=192.168.56.30 и Hostname=web-01. После добавления UserParameter перезапусти агент.')
      .replace('sudo chmod 666 /var/log/video_converter_errors.log','sudo chown root:zabbix /var/log/video_converter_errors.log\nsudo chmod 640 /var/log/video_converter_errors.log')
    if(n===49)return source.replace('7. Создай базу данных и пользователя для приложения:', '7. Создай базу и пользователя приложения. Замени пример пароля в SQL и PHP одним и тем же собственным учебным паролем.').replace('## Часть 6. Добавление записи в /etc/hosts и тестирование','## Часть 6. Проверка сайта\n\nРедактируй /etc/hosts внутри final-01. Открой магазин из панели в браузере на своём компьютере и проверь учебный сертификат.')
    return source
  }
  return {...plan,served:()=>work.filter(t=>credited(t.id)).length,LabRoute,Launch,Workspace,Practice,passedAt,requirements,howToLaunch,instructions,matches:(id,q,extra)=>match(byID(id),q,[...extra,plan.info(id)?.name,plan.info(id)?.title]),credited,changed,useReceipt,local:supportedOrigin,goal:id=>byID(id)?.goal,targets:id=>byID(id)?.ids||[],title:id=>byID(id)?.title,href:id=>href(byID(id)),supports:id=>!!byID(id),caption(id){
    const r=last(id)
    return r?'  ·  VirtualBox '+(r.example?'(пример) ':'')+r.passed+'/'+r.total:byID(id)?'  ·  VirtualBox':''
  }}
}
