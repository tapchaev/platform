// Local VirtualBox practice. Course IDs are stable, lesson numbers are display positions.
function createCourseLab(React,path,work,book){
  const {createElement:h,useState,useLayoutEffect,useRef,Fragment}=React
  const host='http://127.0.0.1:58715'
  const course='http://127.0.0.1:58618'
  const supportedOrigin=[course,'http://localhost:58618'].includes(location.origin)
  const byID=id=>work.find(task=>task.id===id)
  const href=task=>'#/lesson/'+task.id+'?lab=1'
  const normalized=s=>s.trim().toLowerCase().replaceAll('ё','е')
  function match(t,query,extra=[]){
    const value=normalized(query)
    const numeric=value.match(/^(?:урок\s*|№\s*)?0*(\d{1,2})$/)
    if(numeric)return t?.n===Number(numeric[1])
    const text=normalized([t?.title,t?.workTitle,t?.topics,...t?.ids||[],...extra].join(' '))
    return value.split(/\s+/).every(word=>text.includes(word))
  }
  const requirements='Для практики нужен VirtualBox 7.2, его предложит поставить DAYMAYR Lab. Основная версия для Mac с Apple Silicon, для Linux на Intel/AMD есть пробная. Версия для Windows ещё готовится.'
  const howToLaunch=/^Mac/.test(globalThis.navigator?.platform)
    ? 'Открой DAYMAYR Lab в папке «Программы». Если увидишь «Установить VirtualBox», нажми и подтверди установку в macOS. Затем нажми «Открыть курс».'
    : 'Запусти ~/.local/bin/daymayr-lab, а если Lab распакована из архива — ./start.sh или Start.cmd. Если она предложит установить VirtualBox, нажми Enter. Оставь окно запуска открытым.'
  const key=id=>'cyborg.linux.vbox.last.v1.'+id
  const memory=new Map()
  const creditKey=id=>'cyborg.linux.vbox.earned.v1.'+id
  const earned=new Map()
  const changed='daymayr:vm-report'
  const valid=(r,task)=>r&&Number.isInteger(r.passed)&&r.passed>=0&&r.passed<=task.count&&r.total===task.count&&Number.isSafeInteger(r.time)&&r.time>0&&r.time<8640000000000000&&typeof r.example==='boolean'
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
    return independent(id,pass)?pass.time:independent(id,receipt)?receipt.time:0
  }
  const credited=id=>!!passedAt(id)
  function saveCredit(id,r){
    if(!independent(id,r))return
    const prior=earned.get(id)
    if(prior&&prior.time<=r.time)return
    earned.set(id,r)
    try{localStorage.setItem(creditKey(id),JSON.stringify(r))}catch{}
  }
  function record(id,task,r){
    if(!valid(r,task))return
    const prior=last(id)
    if(prior?.time>r.time)return
    // A second tab may have received the score first, without the student's click.
    if(prior?.time===r.time){
      if(prior.passed!==r.passed||prior.example!==r.example||!book.fromLab(id,r))return
      window.dispatchEvent(new Event(changed))
      return true
    }
    const receipt={passed:r.passed,total:r.total,time:r.time,example:r.example,...(r.verified===true&&r.passed===r.total&&[36,38,39,49].includes(task.n)?{verified:true}:{})}
    if(task.kind==='exam'&&!r.example&&Array.isArray(r.failed)){
      const checks=labCards.find(card=>card.lesson===id)?.checks
      const failed=Object.keys(checks||{}).filter(key=>r.failed.includes(key))
      if(failed.length===r.total-r.passed)receipt.failed=failed
    }
    saveCredit(id,independent(id,receipt)?receipt:prior)
    memory.set(id,receipt)
    try{localStorage.setItem(key(id),JSON.stringify(receipt))}catch{}
    const added=book.fromLab(id,r)
    window.dispatchEvent(new Event(changed))
    return added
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
  const summary=r=>(r.example?'Пример':r.verified?'Проверено после перезапуска':'Проверка')+' · '+score(r)+' · '+new Date(r.time).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
  // Frames live at the agent origin. Only navigation and display events cross
  // this boundary. Terminal input and the agent nonce never reach the course.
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
    if(offline||!supportedOrigin)return h('div',{className:'vm-fallback'},
      h('strong',null,offline?'Нет связи с DAYMAYR Lab':'Серверами управляет DAYMAYR Lab на твоём компьютере'),
      h('p',null,offline?howToLaunch:'Сайт показывает задания, но включать серверы внутри твоего компьютера ему нельзя. Это делает DAYMAYR Lab: открывает тот же курс у тебя и рядом даёт кнопки запуска, терминал и проверку.'),
      !supportedOrigin&&h('p',null,'Прогресс перейдёт вместе с тобой: Lab спросит и добавит его к своему.'),
      supportedOrigin?h('button',{className:'vm-close',onClick:()=>{fail(false);retry(v=>v+1)}},'Подключиться снова'):
      h('a',carry.link(machine==='daymayr'?'#/lab?project=daymayr':plan.url(null,path.chapterOf(path.order[taskNumber-1]).id)),'Открыть в DAYMAYR Lab ↗'))
    return h('iframe',{ref,key:attempt,className:'vm-'+mode,title:mode==='cabinet'?'Управление виртуальными машинами':'Терминал SSH · Урок '+taskNumber,
      style:mode==='cabinet'?{height}:undefined,src:host+'/'+mode+'/'+taskNumber+(machine?'#'+machine:''),
      referrerPolicy:'no-referrer',onLoad:()=>ref.current?.contentWindow?.postMessage({type:'daymayr.desk.open',n:taskNumber},host)})
  }
  let pendingConsole=null
  function LabRoute(){
    const [params]=I_()
    function navigate(msg){
      const target=path.order[msg.n-1],task=byID(target)
      if(!target||!Number.isInteger(msg.n))return
      if(msg.action==='terminal'&&(task?.projectIds||task?.ids)?.includes(msg.id)){
        pendingConsole={id:target,machine:msg.id}
        location.hash=href(task)
      }else if(msg.action==='lesson')location.hash='/lesson/'+target
      else if(msg.action==='practice'&&task)location.hash=href(task)
    }
    return h(plan.Overview,{params,DeskFrame,navigate})
  }
  function Directory(){
    useReceipt()
    const params=courseNavigation.params()
    const [q,setQ]=useState(()=>params.get('q')||'')
    const [pending,setPending]=useState(()=>params.get('pending')==='1')
    const solved=plan.total(work)
    const visible=work.filter(t=>{
      return (!pending||!plan.finished(t.id))&&match(t,q,[lessonAliases.get(t.id),plan.info(t.id).name,plan.info(t.id).title])
    })
    return h(Fragment,null,
        h('a',{href:'#/courses?tab=plan',className:'co-back'},'← Практика по главам'),
        h('div',{className:'co-heading'},h('h1',null,'Поиск по заданиям'),h('small',null,'Пройдено ',solved,' из ',work.length)),
        h('p',null,'Тренировки входят в уроки. Зачёты и этапы проекта проверяются на твоей ВМ.'),
        h('div',{className:'co-tools'},h('input',{type:'search',name:'q',autoComplete:'off',value:q,placeholder:'Урок, тема или имя ВМ…','aria-label':'Поиск по заданиям',
          onChange:e=>{setQ(e.target.value);courseNavigation.save('q',e.target.value)}}),
          h('label',null,h('input',{type:'checkbox',checked:pending,onChange:()=>{setPending(!pending);courseNavigation.save('pending',!pending?'1':'')}}),'Только непройденные')),
        h('p',{role:'status'},visible.length?'Заданий · '+visible.length:pending&&solved===work.length?'Все задания пройдены.':'Совпадений нет. Измени запрос или фильтр.'),
        h('div',{className:'vm-catalog'},...visible.map(task=>{
          const key=task.id,r=last(key),credit=plan.finished(key),format=plan.info(key)
          return h('a',{href:href(task),key:task.n},
            h('i',null,'Урок ',path.pad(task.n)),h('div',null,h('strong',null,task.title),h('small',null,format.name,' · ',task.ids.join(' + ')),
              h('small',{className:credit?'vm-passed':''},credit?'✓ '+format.success:format.action),
              r&&h('small',null,summary(r))),h('b',null,'→'))
        })))
  }
  // Before the servers answer, the bench shows how it is wired and what to do next.
  function Bench({state,ids,kind,href:target,again}){
    const elsewhere=state==='elsewhere',vm=plan.machine(ids[0]),names=ids.join(' и ')
    const later=kind==='train'?'Не хочешь ставить сейчас — пройди разбор в браузере. Он засчитает и эту тренировку, а к серверу вернёшься, когда будешь готов.':
      (kind==='exam'?'Зачёт сдаётся':'Этап проекта сдаётся')+' только на сервере: проверяется то, что ты на нём настроишь. Если сейчас не время, иди дальше по урокам, он останется в списке.'
    return h('div',{className:'vm-help',role:'status'},
      h('div',{className:'bench-bar'},h('b',null,'student@'+ids[0]),h('span',null,state==='loading'?'проверяю связь':'твой сервер, пока не подключён')),
      h(plan.Route,{ids}),
      h('div',{className:'bench-body'},
        h('h2',null,state==='loading'?'Ищу лабораторию на этом компьютере':elsewhere?'Дальше ты работаешь на своём сервере':'DAYMAYR Lab не отвечает'),
        state==='loading'?h('p',null,'Обычно это занимает пару секунд.'):h(Fragment,null,
          h('p',null,elsewhere?'Разбор и самопроверка идут в браузере. А здесь настоящий Linux: '+plan.system(vm)+' на '+names+' работает внутри твоего компьютера, и включает его DAYMAYR Lab.':'Пока можно продолжить разбор с Асланом.'),
          elsewhere&&h('p',{className:'bench-later'},later),
          !elsewhere&&h('div',{className:'bench-act'},h('button',{type:'button',className:'vm-entry',onClick:again},'Подключиться снова')),
          h('ol',{className:'bench-steps'},
            elsewhere?h(Fragment,null,
              h('li',null,h('b',null,'Поставь DAYMAYR Lab, один раз'),h(plan.Install)),
              h('li',null,h('b',null,'Открой этот же урок в Lab'),h('span',null,howToLaunch),
                h('div',{className:'bench-act'},h('a',{className:'vm-entry',...carry.link(target)},'Открыть урок в DAYMAYR Lab'),
                  carry.partner&&h('p',null,'Прогресс перейдёт вместе с тобой. В первый раз Lab спросит разрешения.')))):
              h('li',null,h('b',null,'Открой DAYMAYR Lab'),h('span',null,howToLaunch)),
            h('li',null,h('b',null,'Запусти '+names),h('span',null,'Кнопка запуска появится на этом месте. Первый запуск скачает диск с Linux, это около 600 МБ.')),
            h('li',null,h('b',null,'Работай и проверяй'),h('span',null,'Терминал откроется здесь же. Когда закончишь, нажми «Проверить работу».'))))),
      h(plan.Ssh,{ids}),
      h('details',{className:'ssh-how'},h('summary',null,'Что нужно для практики'),h('p',null,requirements),h('p',null,'Памяти под '+(ids.length>1?'эти серверы':'этот сервер')+': '+ids.reduce((n,id)=>n+plan.machine(id).ram,0)+' ГиБ. Результаты проверок хранятся в курсе, который открывает Lab.')))
  }
  const practiceMode=params=>['lab','practice','blog'].some(key=>params.get(key)==='1')
  function Launch({id}){
    const [params,update]=I_()
    const active=practiceMode(params)
    useReceipt(id)
    function choose(vm){
      if(vm===active)return
      const next=new URLSearchParams(params)
      for(const key of ['practice','lab','blog','setup','sample'])next.delete(key)
      if(vm)next.set('practice','1')
      update(next,{replace:true,preventScrollReset:true})
    }
    if(!byID(id))return null
    return h('div',{className:'vm-modes',role:'group','aria-label':'Режим урока'},
      h('button',{className:'vm-train',type:'button','aria-pressed':!active,onClick:()=>choose(false)},'Разбор',h('small',null,'в браузере')),
      h('button',{className:'vm-entry',type:'button','aria-pressed':active,title:plan.info(id).name,onClick:()=>choose(true)},(credited(id)?'✓ ':'')+plan.info(id).label,h('small',null,'на твоём сервере')))
  }
  // The reader and the trusted SSH frame stay mounted when the learner switches modes.
  function Workspace({id}){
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
    },[active,blog,sample])
    if(!byID(id)||(!visited&&!active))return null
    return h('section',{ref:room,className:'vm-room',hidden:!active,'data-sample':sample,'aria-label':'Практика на ВМ'},
      (visited||!sample)&&h(Session,{key:id,task:byID(id),id}),sample&&h(Example))
  }
  function Session({id,task}){
    const receipt=useReceipt(id)
    const [machine,openConsole]=useState(()=>pendingConsole?.id===id?pendingConsole.machine:null)
    useLayoutEffect(()=>{pendingConsole=null},[])
    const [issued,feedback]=useState(null)
    const issue=receipt?.failed?.[0]||issued
    const [height,resize]=useState(160)
    const next=path.order[task.n],format=plan.info(id),exam=task.kind==='exam'
    const passed=credited(id),guided=Wn.history.some(entry=>entry.id===id)
    const card=labCards.find(card=>card.lesson===id)
    const topic=card?.topics.find(t=>t.keys.includes(issue))
    const frame=useRef(null)
    const [state,set]=useState(supportedOrigin?'loading':'elsewhere')
    const [attempt,retry]=useState(0)
    const [added,setAdded]=useState(false)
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
        if(msg.event!=='state')return
        wait()
        set('ready')
        const r=msg.result
        if(!valid(r,task)||last(id)?.time>r.time)return
        if(r.example)feedback(null)
        if(record(id,task,r))setAdded(true)
        if(!r.example&&Array.isArray(r.failed))feedback(r.failed[0]||null)
      }
      window.addEventListener('message',receive)
      timer=setTimeout(()=>set('offline'),7500)
      return ()=>{clearTimeout(timer);window.removeEventListener('message',receive)}
    },[attempt,id])
    const elsewhere=state==='elsewhere'
    const check=issue&&card?.checks[issue]
    const success=passed&&independent(id,receipt)
    return h(Fragment,null,
      h('div',{className:'vm-mentor'},
        h('header',null,h('i',{'aria-hidden':true}),h('strong',null,exam?'Решаешь сам':'Аслан ведёт по шагам'),h('span',null,task.kind==='train'?'Тренировка ':exam?'Зачёт ':'Этап проекта ',plan.ordinal(task))),
        h('div',{className:'vm-brief',tabIndex:0,role:'region','aria-label':'Условия задания'},
          h('h2',null,id===4?'Запрос Амины':ox[id].homework?.title||task.workTitle||task.title),
          id===4?h('p',{className:'lp-request'},ox[id].homework.request):h('p',null,task.goal),
          task.projectIds&&h('p',null,h('a',{className:'vm-project-link',href:'#/lab?project=daymayr'},'Открыть четыре сервера DAYMAYR →')),
          exam?h(Exam,{task,card,receipt,passed,local:supportedOrigin}):h(studioUI.Practice,{id}))),
      h('div',{className:'vm-bench'+(machine?' with-ssh':'')},
        h('div',{className:'vm-controls'},
        supportedOrigin&&h('iframe',{ref:frame,key:attempt,src:host+'/embed/'+task.n+'#lesson',style:{height},title:'VirtualBox · '+task.title,
          referrerPolicy:'no-referrer',className:state==='ready'?'vm-loaded':'vm-wait','aria-hidden':state!=='ready',
          onLoad:()=>frame.current?.contentWindow?.postMessage({type:'daymayr.lab.open',n:task.n,fromTerminal:!!machine,finished:path.completedLessons().has(id),independent:exam},host)}),
        state!=='ready'&&h(Bench,{state,ids:task.ids,kind:task.kind,href:href(task),again:()=>{set('loading');retry(v=>v+1)}})),
        h('div',{className:'vm-result',role:'status'},
          check&&!success&&h('div',{className:'vm-correction'},
            h('strong',null,'Аслан · Проверь пункт «'+check+'»'),
            topic&&h('details',null,h('summary',null,'Подсказка'),h('p',null,topic.question),h('p',null,topic.answer))),
          receipt&&h('span',null,receipt.example?'Пример · без зачёта':success?'✓ '+format.success:passed?'Результат сохранён · последняя попытка':'Последняя проверка',' · ',score(receipt)),
          passed&&h('a',{className:'vm-next',href:next?'#/lesson/'+next+(guided?'':'?practice=1'):'#/courses'},next?(guided?'К уроку ':'К практике урока ')+(task.n+1)+' →':'К программе →'),
          passed&&carry.inLab&&h('a',carry.link('#/lesson/'+id),'Отметить на сайте ↗'),
          exam&&receipt&&h('a',{href:plan.url(null,path.chapterOf(id).id)},'В лабораторию →'),
          (added||book.labDue(id))&&h('div',{className:'vm-review'},
            h('span',null,book.saved()?'Карточка на сегодня':'Карточка доступна до перезагрузки'),
            h('a',{href:courseNavigation.review('lab-'+id)},'Повторить тему →'))),
        state==='ready'&&!machine&&h('div',{className:'bench-way'},h(plan.Route,{ids:task.ids,live:true}),h(plan.Ssh,{ids:task.ids})),
        machine&&h(DeskFrame,{mode:'console',taskNumber:task.n,machine,onAction:()=>{}})))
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
      ...guide.steps.map((s,i)=>(i+1)+'. '+s),'Команда для работы в терминале ВМ',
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
    if(n===30)return source.replace('-mtime +30 -delete 2>/dev/null','-mtime +30 -print 2>/dev/null\nsleep 90')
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
  return {...plan,LabRoute,Directory,Launch,Workspace,Practice,passedAt,requirements,howToLaunch,instructions,matches:(id,q,extra)=>match(byID(id),q,extra),credited,changed,useReceipt,local:supportedOrigin,goal:id=>byID(id)?.goal,targets:id=>byID(id)?.ids||[],title:id=>byID(id)?.title,href:id=>href(byID(id)),supports:id=>!!byID(id),caption(id){
    const r=last(id)
    return r?'  ·  VirtualBox '+(r.example?'(пример) ':'')+r.passed+'/'+r.total:byID(id)?'  ·  VirtualBox':''
  }}
}
