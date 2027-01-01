// React adapter for the exported course. No shell is attached to the browser.
function createStudio(React,path){
  const h=React.createElement, {chapters,order,minutes,number,pad,time,format}=path
  const cls=className=>({className})
  const box=(name,...children)=>h('div',cls(name),...children)
  const link=(href,text,className='',key=href)=>h('a',{href,className,key},text)
  const small=text=>h('small',null,text)
  const title=(level,text)=>h('h'+level,null,text)
  const chip=text=>box('sp-tag',text)
  const route=id=>'#/courses/'+id
  const lesson=id=>'#/lesson/'+id
  const ticket=id=>'#linux-lab/'+id
  const tasks=['Пропала обложка коллекции','Товар виден только фотографу','Витрина не отвечает','Загрузка коллекции прервалась','Опубликован прошлый сезон','Ночь перед стартом продаж']
  function Lab(){
    return h('details',cls('sp-vm'),h('summary',null,'Что нужно компьютеру и как запустить'),
      h('p',null,courseLab.requirements),
      h('p',null,courseLab.howToLaunch+' При первом создании сервера нужен интернет.'),
      h('p',null,'Машины появятся в VirtualBox в группе DAYMAYR-Linux. После работы их можно выключить на этой странице. Файлы останутся на дисках машин.'))
  }
  function MailLab(){
    return box('sp sp-topic mail-lab',
      h('details',null,h('summary',null,'Отдельный стенд для установки почты'),
        h('p',null,'Для аудита используй mail-01 в практике урока. Здесь можно дополнительно установить почту с Асланом на отдельной Ubuntu 24.04 для Mac с Apple Silicon. При первом запуске нужен интернет.'),
        h('a',{className:'sp-text',href:'data:application/zip;base64,MAIL_BUNDLE_BASE64',download:'daymayr-mail.zip'},'Скачать лабораторию для Mac · ZIP ↓'),
        h('ol',null,
          h('li',null,'Распакуй архив. В папке lab запусти «Открыть почту.command». Если у тебя уже есть папка проекта, открой этот файл из неё.'),
          h('li',null,'В терминале mail-lab пройди с Асланом ручную установку. Для домашки открой mail-01 в практике урока. Оба отчёта сохрани на mail-01.'),
          h('li',null,'Когда в терминале увидишь HTTP 200, открой Roundcube на этом Mac. Адрес 192.0.2.46 относится только к симулятору DNS.'),
          h('li',null,'Выйди из почты и запусти «Остановить почту.command». В следующий раз достаточно открыть ту же Ubuntu.')),
        h('a',{className:'sp-text',href:'http://127.0.0.1:18046/',target:'_blank',rel:'noopener noreferrer',
          title:'После ручной установки на своём Mac'},'Открыть Roundcube после установки ↗')))
  }
  function Pace({done}){
    const key='cyborg.linux.pace.v1'
    const [mode,pick]=React.useState(()=>{
      try{const x=JSON.parse(localStorage.getItem(key))
        if([60,90,100,120].includes(x?.daily)&&[5,6,7].includes(x?.days))return x
      }catch{}
      return {daily:120,days:6}
    })
    const {daily,days}=mode
    // The plan has total lesson minutes, not separate theory/lab estimates.
    // Keep the full budget until both parts are finished; never guess a split.
    const pilot=courseLab.pilot
    const pending=pilot?[]:practices.filter(id=>!courseLab.finished(id))
    const left=time(order.filter(id=>!done(id)||pending.includes(id)))+
      (pilot?0:chapters.filter(c=>c.ticket&&!path.solved(c.ticket)).length*25)
    const tasks=pilot?'Оставшиеся уроки Linux':'Разборы, работы на сервере и заявки'
    const complete=pilot?'Уроки Linux в браузере пройдены.':'Уроки, работы на серверах и заявки пройдены.'
    const weekly=daily*days
    function choice(label,key,values){
      return h('label',null,small(label),h('select',{value:mode[key],onChange:e=>{
        const state={...mode,[key]:Number(e.target.value)}
        pick(state)
        try{localStorage.setItem('cyborg.linux.pace.v1',JSON.stringify(state))}catch{}
      }},...values.map(n=>h('option',{key:n,value:n},key==='daily'?format(n):n))))
    }
    return h(strictUI.Row,{name:'Темп',value:format(daily)+' в день, '+days+' '+strictUI.plural(days,'день','дня','дней')+' в неделю',act:'Изменить'},
      box('sp-line',choice('На занятие','daily',[60,90,100,120]),choice('Дней в неделю','days',[5,6,7])),
      h('p',{'aria-live':'polite'},left?tasks+' займут ещё '+format(left)+'. При твоём темпе это около '+Math.ceil(left/weekly)+' нед.':complete),
      h('p',null,pilot?'Время рассчитано по целым урокам Linux. Сети, приложение, заявки и работы на ВМ в оценку не входят.':'Это с запасом: целые уроки, заявки по 25 минут и повторы.'),
      pending.includes(9)&&small('Отдельно оставь время на установку FreePBX в уроке 45. На тестовом Mac она заняла 2 ч 32 мин.'))
  }
  const practices=order.filter(courseLab.supports)
  function Board({courses,mode}){
    const params=$x(), {choices}=Ea(courses)
    shopUI.useRefresh()
    courseLab.useReceipt()
    const completed=path.completedLessons(),done=id=>completed.has(id),n=completed.size
    const all=courses.flatMap(c=>c.lessons)
    const id=path.nextId(),next=all.find(item=>item.id===id)
    const store=shopUI.current()
    const remaining=practices.filter(i=>!courseLab.finished(i))
    const pending=chapters.find(x=>x.ticket&&!path.solved(x.ticket))?.ticket
    const active=next?path.chapterOf(next.id):path.pilot?.free?chapters[0]:chapters.at(-1)
    const c=mode==='chapter'?chapters[Number(params.id)-1]:active
    // After the last lesson: what can be done in the browser comes first, the server stays a choice.
    const part=mode==='home'&&path.pilot&&path.pilotStep()
    const app=mode==='home'&&!path.pilot&&path.appAfter()
    const extra=part?{...part,tag:path.pilot.free?'Без входа':part.profile?'Мой прогресс':'Linux · '+path.mine().text}:
      app?{app:app.app,title:'Своё приложение на сервере',note:'В трёх уроках запустишь службу на Python, вынесешь настройки в отдельный файл и подключишь Nginx.',
      href:app.href,cta:(app.begun?'Продолжить урок ':'Начать урок ')+app.app+' из 3',tag:'Linux для разработчика · '+path.mine().text}:
      mode==='home'&&!next&&{...pending?
      {title:'Ты на вершине',note:'Все 49 уроков позади, теперь путь выбираешь ты. А у Амины осталась заявка: «'+tasks[pending-1]+'». Разберёшься?',href:ticket(pending),cta:'Открыть заявку'}:
      netUI.count()<netUI.total?
      {title:'Ты на вершине',note:'Курс Linux позади, теперь путь выбираешь ты. Рядом второй курс: собираешь сеть из проводов, свитча и роутера и видишь, как компьютеры находят друг друга.',href:'#/net',cta:'Открыть курс по сетям'}:
      {title:'Магазин работает',note:'Все уроки и заявки Амины позади. Загляни на витрину DAYMAYR.',href:'#/shop',cta:'Открыть магазин'},
      tag:'Курс Linux пройден: '+n+' из '+order.length,server:remaining.length}

    if(!c||!courses[c.id-1])return h(ch,{})
    const lessons=courses[c.id-1].lessons
    const solved=chapters.filter(x=>x.ticket&&path.solved(x.ticket)).length
    const resume=lessons.find(l=>l.id===next?.id)||lessons.find(l=>!done(l.id))
    const heroId=next?.id??remaining[0]??order.at(-1)
    if(mode==='home')return h(strictUI.Home,{lessons,c,heroId,choices,done,n,extra})
    if(mode==='project')return h(strictUI.Frame,{section:'project'},h(strictUI.Project,{store,tasks,heroId,solved}))
    return h(strictUI.Frame,{section:'courses'},h(strictUI.Catalog,{courses,done,choices,active,c,mode,tasks,heroId}))
  }
  // The export uses an explicit end marker. A blank line inside
  // a PHP file or heredoc must not split a copyable block.
  function SourceText({text}){
    const parts=sourceBlocks(text)
    if(!parts)return h(jv,{text})
    return h('div',cls('sp-source'),parts.map((part,key)=>part.code!==undefined?
      h(bx,{key,value:part.code}):h(jv,{key,text:part.prose})))
  }
  function Brief({text}){
    const sections=text.split(/^BASH\r?\n((?:(?!^BASH$)[\s\S])*?)\r?\n📋[ \t]*$/gm)
    return h('div',cls('sp-brief'),sections.map((s,i)=>i%2?
      h(bx,{key:i,value:s}):s.trim()?h(SourceText,{key:i,text:s}):null))
  }
  function Talk({lead,text}){
    // Branch spacing is significant. Keep example output out of the copy controls.
    const tree=text.match(/^([^\n]*Вывод:)\n(\.\n├── [\s\S]*?\n\d+ directories, \d+ files?)$/)
    if(tree)return h('div',cls('rich'),tree[1],h('pre',{className:'talk-tree',tabIndex:0,'aria-label':'Вывод tree'},tree[2]))
    // Files that only prepare the student's own server stay folded: nobody reads them on a first pass.
    const [say,kit]=text.split('\n\nЗаготовка для своего сервера.\n\n')
    if(kit)return h(React.Fragment,null,h(SourceText,{text:say}),
      h('details',cls('mentor-brief talk-kit'),h('summary',null,'Заготовка для своего сервера'),h(SourceText,{text:kit})))
    if(!lead)return h(SourceText,{text:text.startsWith('Саид, ')?viewSettings.address(text):text})
    return h(React.Fragment,null,h(jv,{text:viewSettings.address(lead)}),
      h('details',cls('mentor-brief'),h('summary',null,'Что нужно сделать'),h(SourceText,{text})))
  }
  // The student pastes terminal output into a reply. Show it as a terminal, not as speech.
  function Reply({text}){
    const desk=useDeskAnswer(text)
    if(desk)return h('div',cls('rich'),h('div',cls('reply-aside'),(desk.lead?desk.lead+' ':'')+'Ответ сервера справа.'),desk.said&&h('div',null,BE(desk.said)))
    // New dialogues keep the pasted output and the words after it in one reply.
    const [output,said]=text.split('\n\nОтвет: ')
    if(said)return h('div',cls('rich'),h('pre',{className:'reply-out',tabIndex:0,'aria-label':'Вывод терминала'},output.replace(/^Вывод:\n/,'')),h('div',null,BE(said)))
    const at=text.indexOf('\n')
    const lead=/^Вывод: /.test(text)&&at>0?'Вывод:':text.slice(0,at)
    if(at<0||!/[:.]$/.test(lead)||lead.length>90||/`|заявк|задани/i.test(lead)||/^[^\n]*Вывод:\n\.\n├/.test(text))return h(Talk,{text})
    return h('div',cls('rich'),h('div',null,lead),
      h('pre',{className:'reply-out',tabIndex:0,'aria-label':'Вывод терминала'},text.slice(lead.length).trim()))
  }
  function related(id){
    if(id===27)return link(lesson(38)+'?practice=1','Связанная практика · пакеты и обновления →','sp-text')
    if(id===38)return link(lesson(32)+'?practice=1','К практике по разметке диска →','sp-text')
  }

  function showPractice(id){
    location.hash=lesson(id)+'?practice=1'
  }
  function HomeworkIntro({work}){
    const say=(name,text,role)=>h('div',cls('hw-line '+role),h('b',null,name),h('p',null,BE(text)))
    return h('details',{className:'hw-dialogue'},h('summary',null,(work.from||'Амина')==='Амина'?'О чём просит Амина':'Что просят сделать'),
      say(work.from||'Амина',work.request,'client'),say(viewSettings.label(),work.question,'learner'),say('Аслан',work.answer,'mentor'))
  }
  // Only render the original command and its copy control on request.
  function HomeworkQuestion({task,range}){
    const [stage,setStage]=React.useState(0)
    const panel=React.useId(),root=React.useRef(null)
    React.useEffect(()=>{
      if(!stage)return
      root.current.scrollIntoView({block:'nearest',inline:'nearest'})
    },[stage])
    function close(e){
      if(stage&&e.key==='Escape'){
        root.current.querySelector('[aria-expanded="true"]').focus()
        setStage(0)
      }
    }
    const toggle=(level,label)=>h('button',{type:'button',
      'aria-controls':panel,'aria-expanded':stage===level,
      onClick:()=>setStage(stage===level?0:level)},label)
    return h('div',{ref:root,className:'hw-question',role:'group','aria-labelledby':panel+'-ask',onKeyDown:close},
      task.client&&h('p',null,h('b',cls('hw-client'),'Амина '),BE(task.client)),
      h('p',{id:panel+'-ask'},h('b',null,'Аслан '),BE(task.ask)),
      h('div',cls('hw-actions'),toggle(1,'Намекни'),toggle(2,'Ещё подсказка'),
        toggle(3,stage===3?'Скрыть решение':'Покажи решение')),
      h('div',{className:'hw-response',id:panel,'aria-live':'polite','aria-atomic':true},
        stage===3?task.solution.map(ref=>h(bx,{key:ref,value:range(ref)})):
        stage?h('p',null,BE(stage===1?task.hint:task.more)):null))
  }
  function StepGuide({steps,step,onChange}){
    const button=(label,to,className)=>h('button',{type:'button',className,onClick:()=>onChange(to)},label)
    return h('div',{className:'hw-guide','data-step':step===null?undefined:step+1,role:'group','aria-label':'Помощь Аслана'},
      step===null?button('По шагам с Асланом',0):h(React.Fragment,null,
        h('span',{'aria-live':'polite'},step===steps?'Проверь себя':'Шаг '+(step+1)+' из '+steps),
        step<steps&&button(step===steps-1?'Сделано, осталась проверка':'Сделано, к шагу '+(step+2),step+1,'hw-on'),
        step>0&&button('Назад',step-1,'hw-back'),
        button('Все шаги',null,'hw-all')))
  }
  function OutputSample({text}){
    const ref=React.useRef(null)
    React.useLayoutEffect(()=>{
      const sample=ref.current
      const update=()=>{
        // Only overflowing samples should add a stop to keyboard navigation.
        if(sample.scrollWidth>sample.clientWidth||sample.scrollHeight>sample.clientHeight)sample.tabIndex=0
        else sample.removeAttribute('tabindex')
      }
      update()
      if(typeof ResizeObserver==='undefined')return
      const resize=new ResizeObserver(update)
      resize.observe(sample)
      return ()=>resize.disconnect()
    },[text])
    return h('pre',{className:'hw-sample',ref},text)
  }
  function Preparation({id}){
    const {homework:work,brief}=ox[id]
    return h(LabHomework,{id,source:courseLab.instructions(id,OE(brief)),work,prepare:true})
  }
  function LabHomework({id,source,work,stepIndex,prepare}){
    const lines=source.split('\n')
    const range=ref=>Array.isArray(ref)?lines.slice(ref[0],ref[1]+1).join('\n'):lines[ref].trim()
    function part(value){
      if(typeof value==='string')return h('p',null,BE(value))
      if(value.ask)return h(HomeworkQuestion,{task:value,range})
      if(value.code)return h(bx,{value:value.code})
      if(value.sample||value.lines)return h(OutputSample,{text:value.sample||range(value.lines)})
      const code=h(bx,{value:range(value)})
      return lines[(Array.isArray(value)?value[0]:value)-1]==='BASH'?code:box('sp-source',code)
    }
    const step=([heading,...parts],i)=>h(React.Fragment,{key:i},
      h('h4',null,h('span',null,i+1),heading),...parts.map(part))
    if(prepare){
      const setup=id===36?work.steps.slice(0,1):work.steps.slice(2,4)
      return h('details',cls('sp-brief hw hw-work hw-preparation'),
        h('summary',null,id===36?'Перед поиском — подготовить сервер':'Как подготовить ключ для входа'),
        h('p',null,BE(id===36?'Здесь нужны программы, которые мы научимся устанавливать в уроке 13. Подготовь их по образцу. Поиск и отчёт сделай сам.':'Сначала сделай снимок выключенной `guard-01` и подготовь учётную запись `secadmin`. Оставь вход `student` открытым. Пример ниже нужен только для настройки ключа.')),
        ...setup.map(([heading,...parts])=>h(React.Fragment,{key:heading},h('h4',null,heading),...parts.map(part))))
    }
    return box('hw hw-lab',
      h(HomeworkIntro,{work}),
      h(courseLab.Practice,{id},box('hw-home',h('span',null,BE(work.where)))),
      box('hw-columns',
        stepIndex!==work.steps.length&&h('section',cls('sp-brief hw-work'),
          title(3,work.heading||'Что сделать на сервере'),
          work.tools&&h('p',cls('hw-tools'),BE(work.tools)),work.steps.map((item,i)=>stepIndex===null||stepIndex===i?step(item,i):null),
          id===16&&link('#/lesson/4?blog=1','Вспомнить, как собрать архив · урок 4 ↗','hw-return')),
        (stepIndex===null||stepIndex===work.steps.length)&&h('aside',cls('hw-result'),title(3,'Как себя проверить'),
          ...work.checks.map(text=>h('p',null,BE(text))),
          work.finish&&h('div',cls('hw-dialogue hw-finish'),...work.finish.map(([role,text])=>h('div',cls('hw-line '+role),h('b',null,role==='mentor'?'Аслан':viewSettings.label()),h('p',null,BE(text))))))),
      h('p',cls('hw-credit'),'Когда закончишь, нажми «Проверить работу».'))
  }
  function Homework({id,source,work,stepIndex}){
    if(work.checks)return h(LabHomework,{id,source,work,stepIndex})
    const {steps,project,tools,tree,check,extra}=work
    const code=Array.from(source.matchAll(/^bash\n(.+(?:\n.+)*)/gm),match=>match[1])
    const snippet=(value,key)=>h(bx,{key,value})
    function step({title,text,moves,blocks,hint},index){
      const samples=blocks?.map(i=>snippet(code[i],i))
      return h('li',{key:index},
        h('h4',null,title),h('p',null,BE(text)),
        moves&&h('ul',cls('hw-moves'),moves.map(([files,dir])=>h('li',{key:dir},
          h('code',null,files),h('span',null,'→ ',h('code',null,dir))))),
        hint?h('details',cls('hw-hint'),h('summary',null,hint),samples):samples)
    }
    const home=box('hw-home',
      h('span',null,'Логин ',h('code',null,'student'),' · ',h('code',null,'~'),' = ',h('code',null,'/home/student')),
      h('span',null,id===11?'Проект под d.ivanov':'Папка проекта',' · ',h('code',null,project)))
    return h('div',cls('sp-brief hw'),
      h(HomeworkIntro,{work}),
      h(courseLab.Practice,{id},home),
      box('hw-columns',
        stepIndex!==steps.length&&h('section',cls('hw-work'),
          title(3,id===4?'Для проверки каталога':'Что сделать в терминале'),
          (id!==3||stepIndex===null)&&h('p',cls('hw-tools'),BE(tools)),
          h('ol',{className:'hw-steps',style:{counterReset:'workStep '+(stepIndex||0)}},steps.map((item,i)=>stepIndex===null||stepIndex===i?step(item,i):null))),
        (stepIndex===null||stepIndex===work.steps.length)&&h('aside',cls('hw-result'),
          title(3,'Как себя проверить'),
          h('p',null,BE(check)),
          h('pre',{role:'region','aria-label':'Папки и файлы после работы',tabIndex:0},tree))),
      id===4&&h(CatalogPreview),
      extra&&h(Archive,{work}),
      h('p',cls('hw-credit'),id===11?
        'Результат проверки появится здесь.':
        'Разбор с Асланом и работа на сервере учитываются отдельно.'))
  }
  function Archive({work}){
    const {extra,archive}=work
    const blog=courseNavigation.params().get('blog')==='1'
    return h('details',{className:'hw-extra',open:blog||undefined},
      h('summary',null,extra.title,h('small',null,'Не входит в 5 проверок каталога')),
      h('p',null,BE(extra.text)),h('p',null,BE(extra.html)),h(bx,{value:archive[0]}),
      h('p',null,extra.check),h(bx,{value:archive[1]}),
      blog&&link('#/lesson/16?practice=1','Вернуться к заданию 43 →','hw-return'))
  }
  // Beside a live terminal the work goes one step at a time. On the site it is a sheet to read.
  function Practice({id,onStep}){
    const {homework:work,brief}=ox[id],count=work?.steps?.length||0
    const live=courseLab.local&&count>0
    const key='cyborg.linux.practice.step.v1.'+id
    const [stepIndex,setStep]=React.useState(()=>{
      if(!live)return null
      try{
        const saved=JSON.parse(sessionStorage.getItem(key))
        // The position after the last task is «Проверь себя».
        if(Number.isInteger(saved)&&saved>=0&&saved<=count)return saved
      }catch{}
      return 0
    })
    function go(step){
      if(live)try{
        if(step===null||step===0)sessionStorage.removeItem(key)
        else sessionStorage.setItem(key,String(step))
      }catch{}
      setStep(step)
    }
    const first=React.useRef(true)
    const panel=React.useRef(null)
    React.useLayoutEffect(()=>{
      onStep?.(stepIndex!==null&&stepIndex<count)
      if(first.current){first.current=false;return}
      if(stepIndex===null)return
      const brief=panel.current?.closest('.vm-brief')
      if(brief)brief.scrollTop=panel.current.getBoundingClientRect().top-brief.getBoundingClientRect().top+brief.scrollTop-10
    },[stepIndex])
    const source=courseLab.instructions(id,OE(brief))
    return h('div',{ref:panel,className:'sp sp-practice','data-lesson':id},
      stepIndex===null&&count>0&&h(StepGuide,{key:'guide',steps:count,step:stepIndex,onChange:go}),
      work?h(Homework,{key:'work',id,source,work,stepIndex}):h(React.Fragment,{key:'work'},
        h(courseLab.Practice,{id}),h(Brief,{text:source})),
      stepIndex!==null&&h(StepGuide,{key:'guide',steps:count,step:stepIndex,onChange:go}),
      id===30&&h(MailLab),
      id===20&&h('p',null,'Проверь, открывается ли нужная страница.'),
      id===29&&h('p',null,'Проверь доступ от имени другого пользователя.'),
      related(id),
      id===21&&box('sp-extra',chip('Самопроверка  /  10–15 мин'),h('p',null,'Восстанови фото одного товара из копии в отдельную папку, открой её и проверь, что оригиналы не изменились.')))
  }
  function LessonHeader({id}){
    return h(P.Fragment,null,box('sp sp-rail',h(courseNavigation.Back),small(path.place(id)),h(courseLab.Launch,{id})),h(Far,{id}))
  }
  // A lesson from the middle of the course, opened by someone who is not there yet.
  function Far({id}){
    const next=path.nextId(),{choices}=Ea(e0)
    if(!next||next===id||path.completedLessons().has(id)||lessonStarted(id,choices)||path.order.indexOf(id)-path.order.indexOf(next)<4||path.mine().dev&&path.dev.includes(id))return null
    return h('p',{className:'sp-far'},'Здесь пригодятся команды из прошлых уроков. ',h('a',{href:lesson(next)},(next===path.order[0]?'Начни с урока ':'Твоё место сейчас — урок ')+path.label(next)))
  }
  // Every lesson ends the same way: one button for the next step, the other way on is quiet.
  function Next({id,skip,quiet,className='tr-go'}){
    const part=path.pilot&&path.pilotStep()
    if(part)return link(part.href,part.cta,className)
    const app=!path.pilot&&path.appAfter(id)
    if(app)return link(app.href,'Своё приложение · Урок '+app.app+' из 3',className)
    const next=path.after(id)
    return link(next?lesson(next):'#/project',!next?'К магазину Амины':(path.label(next)<path.label(id)?'К пропущенному уроку ':skip?'Пропустить, к уроку ':quiet?'Дальше, к уроку ':'Дальше · Урок ')+path.label(next),className)
  }
  function OnServer({id}){
    courseLab.useReceipt(id)
    const info=courseLab.info(id)
    if(!info)return null
    if(courseLab.credited(id))return h('p',cls('sp-server'),link(lesson(id)+'?practice=1','✓ '+info.success,'tr-quiet'))
    return h('p',cls('sp-server'),link(lesson(id)+'?practice=1',info.offer,'tr-quiet'),h('span',null,info.why))
  }
  // An already finished lesson opened again must still show the way on.
  function Done({id}){
    return box('sp-done',h('span',null,'✓ Урок пройден'),h(Next,{id}))
  }
  // The exported dialogue on another subject stays at hand for repetition.
  function More({id}){
    const [open,set]=React.useState(false),{more}=ox[id]||{}
    if(!more)return null
    return h('details',{className:'sp-more',onToggle:e=>set(e.currentTarget.open)},
      h('summary',null,h('b',null,more.title),h('span',null,more.about)),
      open&&box('thread chat-transcript sp-more-talk',...more.turns.map((turn,key)=>h(LE,{key,turn}))))
  }
  function Ticket({c}){
    return c.ticket&&!path.solved(c.ticket)?link(ticket(c.ticket),'Заявка Амины: '+tasks[c.ticket-1].toLowerCase()):null
  }
  function CatalogPreview(){
    const {files,dirs}=shopModel
    const [state,set]=React.useState(shopUI.readLayout)
    const [tip,hint]=React.useState(false)
    function save(s){set(s);shopUI.saveLayout(s)}
    const count=shopModel.matches(state)
    const ready=count===files.length&&state.copy
    return box('sp-preview',
      box('sp-line',title(3,'Макет каталога'),small(count+' / 8 файлов')),
      h('p',null,'Здесь можно примерить обложку. Выбери папки для восьми файлов и сделай копию первого снимка. Макет работает в браузере, файлы на Ubuntu останутся как есть.'),
      box('sp-files',...files.map((f,i)=>h('label',{key:f},f,
        h('select',{value:state[f]||'',onChange:e=>save({...state,[f]:e.target.value,...(i===2?{copy:false}:{})})},
          ...['','css','js','images','catalog'].map(v=>h('option',{key:v,value:v},v||'Папка…'))),
        h('span',null,!state[f]?'':state[f]===dirs[i]?'✓':'×')))),
      box('sp-line',h('button',{type:'button',disabled:state['photo1.jpg']!=='images'||state.copy,onClick:()=>save({...state,copy:true})},state.copy?'✓ catalog/preview.jpg':'Скопировать photo1.jpg как preview.jpg'),
      h('button',{type:'button',onClick:()=>hint(!tip)},tip?'Скрыть':'Подсказка'),
      h('button',{type:'button',onClick:()=>save({})},'Сбросить')),
      tip&&h('p',null,'Стили — в css, скрипт — в js, снимки — в images. Страницы и копия обложки — в catalog.'),
      ready&&link('#/shop','Открыть собранную витрину →','sp-text'),
      ready&&box('sp-photo',small('DAYMAYR   /   BOUTIQUE'),title(2,'Новая коллекция'),h('span',null,'✓ Амина видит обложку')))
  }
  return {Far,Next,OnServer,Done,Ticket,related,More,Board,Pace,Lab,Practice,Preparation,Archive,LessonHeader,Brief,Talk,Reply,showPractice}
}
