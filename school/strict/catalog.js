// One name for one action: every button that opens a lesson says the same words.
function lessonStarted(id,choices){
  if(choices[id]||Wn.steps[id])return true
  try{return id<=2&&!!JSON.parse(localStorage.getItem('cyborg.linux.first.v1'))?.[id]?.commands?.length}catch{return false}
}
function lessonCall(id,choices){
  if(courseLab.closed?.(id))return 'Проверить доступ к уроку '+schoolPath.label(id)
  return (!schoolPath.completedLessons().has(id)&&lessonStarted(id,choices)?'Продолжить урок ':'Начать урок ')+schoolPath.label(id)
}
function pendingWorkLabel(id){
  return {train:'Тренировка ещё не пройдена',exam:'Зачёт ещё не сдан',project:'Этап проекта ещё не сдан'}[courseLab.kind(id)]
}
function createCatalog(React,path,icon,{plural,scene,outcome,Thought,developer,freeTasks}){
  const h=React.createElement,{chapters,order,talk,format,pad,number,talkTime:time,pilot}=path
  const guest=pilot?.free
  const div=(className,...children)=>h('div',{className},...children)
  const normalize=s=>s.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
  const lesson=id=>'#/lesson/'+id
  const chapter=id=>'#/courses/'+id
  // The time in the browser, and a quiet way to repeat the lesson on the student's server.
  function Row({item,done,choices,current,hit=false,marks=true,step,server=false}){
    const {id,title:name}=item,passed=done(id),info=courseLab.info(id),credit=pilot?undefined:!!info&&courseLab.credited(id)
    const pending=passed&&info&&!credit&&(pilot?'Задание Lab':pendingWorkLabel(id))
    // In a server list the title opens the work. The separate link still opens the dialogue.
    if(server&&info)return h('div',{className:'co-line','data-done':credit,'data-id':id},
      h('a',{className:hit?'sp-hit':'sp-row',href:courseLab.href(id),'data-pass':credit},
        h('span',{className:'co-number'},credit?'✓':number(id)),
        div('co-topic',h('strong',null,hit&&'Урок '+number(id)+'. ',name),
          h('small',null,pilot?info.label+' · Условия работы':credit?info.success:pending||info.label+' на сервере'))),
      h('a',{className:'tr-quiet co-talk',href:lesson(id),'aria-label':'Разбор урока '+number(id)},'Разбор'))
    const closed=courseLab.closed?.(id),begun=!passed&&lessonStarted(id,choices)
    return h('div',{className:'co-line','data-current':current,'data-done':passed,'data-id':id},
      h('a',{className:hit?'sp-hit':'sp-row',href:lesson(id),onClick:step?()=>path.setRoute('dev'):undefined,'aria-current':current?'step':undefined},
        h('span',{className:'co-number'},passed?'✓':step||number(id)),
        div('co-topic',h('strong',null,hit&&'Урок '+number(id)+'. ',name),
          closed&&h('small',{className:'ob-access'},'Входит в полный курс'),
          (current||begun||step)&&h('small',null,[current?'Ты здесь':begun?'Начат':'',step?(closed?'Linux, урок ':'В полном курсе урок ')+number(id):''].filter(Boolean).join('. ')))),
      pending?h('a',{className:'tr-quiet co-pending',href:courseLab.href(id),'data-pass':credit,
        'aria-label':pending+'. Урок '+number(id)+(pilot?'':', открыть на сервере')},pending):
      div('co-marks',h('span',null,passed?'Пройден':format(talk[id])),
        !marks?null:info?h('a',{href:courseLab.href(id),'data-pass':credit,'aria-label':'Сервер. Урок '+number(id)+'. '+info.label+(pilot?'':credit?', сдано':', ещё не сделано')},pilot?'Задание Lab':credit?'✓ сервер':'+ сервер'):h('i',{'aria-hidden':true})))
  }
  function Group({item,done,active}){
    const {id,ids,title:name}=item,n=ids.filter(done).length
    return h('div',{className:'sp-group'},
      h('a',{href:chapter(id),className:'sp-row','data-current':active===item},
        h('span',{className:'co-number'},pad(id)),
        div('co-topic',h('strong',null,'Глава ',id,'. ',name),h('small',null,'Уроки ',n,' из ',ids.length)),
        h('span',{className:'co-time'},format(time(ids))),icon('right',17)))
  }
  function Catalog({courses,done,choices,active,c,mode,tasks,heroId}){
    courseNavigation.useRoute()
    const params=courseNavigation.params(),kind=params.get('kind')
    const shown=courseLab.groups.find(g=>g.kind===kind),left=kind==='left',server=mode!=='chapter'&&(!!shown||left)
    const query=params.get('q')||''
    const searching=!!query.trim()
    const brief=!server&&params.get('view')==='chapters'
    const field=React.useRef(null)
    function set(value){courseNavigation.save('q',value)}
    // Above the return of a chapter: the course and a chapter share this component,
    // and React stops the whole page when the number of hooks changes between them.
    React.useLayoutEffect(()=>{
      // «Этапы проекта» and the other lists open on the list itself.
      if(server||searching||field.current?.matches?.(':focus')){
        const frame=requestAnimationFrame(()=>field.current?.closest('.co-tools')?.scrollIntoView({block:'start',behavior:'instant'}))
        return ()=>cancelAnimationFrame(frame)
      }
    },[server,kind,searching])
    const row=(item,hit=false)=>h(Row,{key:'lesson-'+item.id,item,choices,done,current:item.id===heroId&&!done(item.id),hit,server})
    const group=item=>h(Group,{key:'chapter-'+item.id,item,done,active})
    const step=pilot&&path.pilotStep()
    if(mode==='chapter'){
      const next=chapters[c.id],full=c.ids.every(done)
      return div('co-chapter',
        h('a',{href:courseNavigation.program(),className:'co-back'},'← Весь курс'),
        div('tr-chapter',h('i',{style:{backgroundImage:scene(c.id)},'aria-hidden':true}),div('',h('p',null,'Глава ',c.id),h('h1',null,c.title),h('p',null,full?outcome(c):c.request))),
        div('sp-list',...courses[c.id-1].lessons.map(item=>row(item))),
        c.ticket&&h('a',{href:'#linux-lab/'+c.ticket,className:'sp-case'},icon('folder'),div('co-topic',
          h('strong',null,'Заявка Амины. ',tasks[c.ticket-1]),h('small',null,courseLab.closed?.(5)?'Входит в полный курс':path.solved(c.ticket)?'Решена':'Сбой чинишь прямо в браузере')),icon('right')),
        h('details',{className:'co-notes'},h('summary',null,'Задача главы'),h('p',null,c.request),h('strong',null,'Как проверить результат'),h('p',null,c.result)),
        full&&!courseLab.closed?.(c.ids[0])&&h(Thought,{c}),
        full&&(step&&(guest||!next)?h('a',{className:'co-back',href:step.href},step.cta+' →'):
          next&&h('a',{className:'co-back',href:chapter(next.id)},'Дальше · '+next.title+' →')))
    }
    const wanted=id=>shown?courseLab.kind(id)===shown.kind:!left||courseLab.supports(id)&&(pilot||!courseLab.finished(id))
    const search=normalize(query)
    const match=search.match(/^(?:(глава|урок|№)\s*№?\s*)?0*(\d{1,2})$/)
    const all=courses.flatMap(course=>course.lessons).filter(l=>wanted(l.id))
    const groups=server?[]:chapters.filter(c=>!search||(match?match[1]!=='урок'&&match[1]!=='№'&&c.id===Number(match[2]):normalize(c.title).includes(search)))
    const exact=l=>normalize(l.title)===search?2:normalize(lessonAliases.get(l.id)||'')===search?1:0
    const hits=!search?[]:all.filter(l=>match?match[1]!=='глава'&&number(l.id)===Number(match[2]):
      courseLab.matches(l.id,search,[l.title,lessonAliases.get(l.id),l.id===26?'Управление пакетами':'',l.id===40?'Управление общими библиотеками.':'',l.command,ox[l.id].project,alsoIn[l.id]||''])).sort((a,b)=>exact(b)-exact(a))
    const places=server||!search||match?[]:elsewhere.filter(([,words])=>search.split(' ').every(word=>words.split(' ').some(w=>w.startsWith(word)||word.length>4&&w.length>4&&w.startsWith(word.slice(0,-1)))))
    const count=groups.length+hits.length+places.length
    function chooseKind(value){
      courseNavigation.save('kind',value)
      if(!server||!value)field.current?.focus({preventScroll:true})
    }
    const kindFilter=h('label',{className:'co-kind'},
      h('span',{className:server?'ed-sr':undefined},'Показать'),
      h('select',{value:shown?.kind||(left?'left':''),onChange:e=>chooseKind(e.target.value)},
        h('option',{value:''},'Все уроки'),
        ...courseLab.groups.map(g=>h('option',{key:g.kind,value:g.kind},(g.kind==='project'?'Этапы проекта':g.title)+' · '+g.tasks.length)),
        h('option',{value:'left'},pilot?'Все задания Lab':'Осталось на сервере')))
    const show=chapters.filter(x=>x.ids.some(wanted)),passed=order.filter(done).length,finished=passed===order.length
    const rows=list=>h('ol',{className:'ch-list'},...list.map(x=>h(Chapter,{key:(server?kind:'course')+'-'+x.id,x,here:active===x,done,choices,heroId,tasks,
      lessons:courses[x.id-1].lessons.filter(l=>wanted(l.id)),force:server})))
    // The first chapter, three lessons on networks and four short tasks are what a beginner starts with.
    const chapterList=show=>server?rows(show):h(React.Fragment,null,
      h('h2',{className:'ch-part free'},'Бесплатный модуль'),rows(show.slice(0,1)),h(Free),
      h('h2',{className:'ch-part'},courseLab.closed?.(order[4])?'Полный курс':'Дальше в курсе'),rows(show.slice(1)))
    // The shorter road has its own place. Here is the place in the whole course.
    if(path.mine().dev&&!finished){heroId=order.find(id=>!done(id));active=path.chapterOf(heroId)}
    return div('tr-path',
      searching?h(React.Fragment,null,h(strictUI.Courses,{at:'linux'}),h('h1',{className:'ed-sr'},'Поиск по курсу')):
        step&&(guest||finished)?h(strictUI.Top,{at:'linux',scene:scene(active.id),name:step.title,text:step.note,href:step.href,go:step.cta}):
        h(strictUI.Top,{at:'linux',scene:scene(active.id),name:finished?'Все '+order.length+' уроков позади':strictUI.title(heroId),
        text:finished?'Любой можно открыть снова.':'Урок '+number(heroId)+'. '+strictUI.goal(heroId),
        href:finished?'#/project':lesson(heroId),onClick:()=>path.setRoute('all'),go:finished?'К магазину Амины':lessonCall(heroId,choices),note:finished?'':format(talk[heroId])+' в браузере'}),
      div('co-results',
        div('co-tools',h('input',{type:'search',name:'q',autoComplete:'off',spellCheck:false,ref:field,
          'aria-label':'Найти урок или главу',placeholder:'Найти: chmod, урок 12',value:query,onChange:e=>set(e.target.value)}),
          !server&&!query&&h('button',{type:'button',className:'tr-quiet ch-toggle',onClick:e=>{
            courseNavigation.save('view',brief?'':'chapters')
            e.currentTarget.closest('.co-tools')?.scrollIntoView({block:'start',behavior:'instant'})
          }},brief?'Показать уроки':'Все '+chapters.length+' глав'),
          server&&kindFilter,
          query&&h('button',{type:'button',onClick:()=>{set('');field.current.focus()}},'Сбросить')),
        !search&&left&&all.length>0&&h('p',{className:'co-about'},h('b',null,'Работы на сервере. '),'Нажми на название, чтобы открыть работу.'),
        !search&&shown&&h('p',{className:'co-about'},shown.what,' ',shown.proof,' ',!pilot&&h('b',null,'Готово '+courseLab.total(shown.tasks)+' из '+shown.tasks.length+'.')),
        search&&h('p',{role:'status'},count?'Нашлось: '+count:server?'Ничего не нашлось с выбранным фильтром.':'Ничего не нашлось. Попробуй команду, например chmod, или «урок 17».'),
        search&&server&&!count&&h('button',{type:'button',className:'tr-quiet',onClick:()=>chooseKind('')},'Искать по всему курсу'),
        search?div('tr-hits',...places.map(([name,,href,text])=>h('a',{key:href,className:'sp-row',href},h('span',{className:'co-number','aria-hidden':true},icon('go',16)),div('co-topic',h('strong',null,name),h('small',null,text)))),
          ...hits.map(l=>row(l,true)),...groups.map(group)):
        brief?h(Overview,{active,done}):show.length?chapterList(show):h('p',{role:'status'},pilot?'Нет доступных заданий.':'На сервере сделано всё.'),
        !search&&h('details',{className:'co-notes tr-long',open:server||undefined},h('summary',null,'Сколько это займёт и что делать на сервере'),
          pilot?h('p',null,'На разборы Linux заложи около '+Math.round(path.talkTime(order)/60)+' ч. ',
            guest?'Без входа видны условия работ 3 и 4. Для проверки в Lab нужен профиль.':
              h(React.Fragment,null,'Работы выполняй в Lab. Статус проверки — в разделе ',h('a',{href:'#/profile'},'«Мой прогресс»'),'.')):
          h('p',null,courseLab.preview?'На этом стенде терминал имитирует Linux. В заданиях можно прочесть условия и критерии. Подключение к серверу и новая проверка выключены. ':
            server?'Ссылка «Разбор» ведёт в тренажёр. ':'Знак «+ сервер» ведёт к работе урока на настоящем Linux. Разбор объясняет, а руки учатся на сервере, поэтому лучше делать и то и другое. ',
            'На разборы заложи примерно '+Math.round(path.talkTime(order)/60)+' ч. С сетями и работой на сервере вместе выйдет около 90 часов.'),
          !server&&kindFilter)),
      courseNavigation.params().has('story')&&h(boutiqueStory.Open,{id:heroId,variant:'index'}))
  }
  // What developers type into the search, by lesson.
  function Overview({active,done}){
    return h('section',{className:'ch-overview','aria-label':'Оглавление Linux'},
      courseLab.closed?.(order[4])&&h('p',null,'Первая глава бесплатна. Главы 2–15 входят в полный курс.'),
      h('ol',{role:'list'},...chapters.map(c=>
        h('li',{key:c.id},h('a',{href:chapter(c.id),'aria-current':active===c?'step':undefined},
          h('span',null,h('span',{className:'ed-sr'},'Глава '),pad(c.id)),
          h('strong',null,c.topic),
          c.ids.every(done)?h('span',{'aria-label':'Глава пройдена',role:'img'},'✓'):icon('right',16))))))
  }
  // Public topic keywords remain searchable when the lesson itself is locked.
  const alsoIn={29:'chmod права доступа к файлу файлам папке каталогу',36:'deploy деплой git',48:'journalctl',44:'journalctl 502 service',13:'journalctl',24:'502 504 ошибка nginx',49:'502 https tls деплой deploy',12:'service unit служба демон',6:'mysql база данных php',17:'502 ошибка 500 логи'}
  /* Linux для разработчика: a road of its own, with its own count. */
  function Dev({courses}){
    const chosen=path.mine(),done=path.completedLessons(),n=path.dev.filter(id=>done.has(id)).length,all=n===path.dev.length,own=appUI.next()
    const at=path.dev.find(id=>!done.has(id)),here=chosen.dev&&!all?path.nextId():at
    const items=new Map(courses.flatMap(c=>c.lessons).map(l=>[l.id,l])),{choices}=Ea(courses)
    return h(strictUI.Frame,{section:'courses'},div('tr-path tr-dev',
      h(strictUI.Top,{at:'dev',scene:scene(4),name:'Linux для разработчика',text:courseLab.closed?.(here)?'В этом маршруте '+path.dev.length+' уроков о том, как развернуть приложение и разобраться со сбоями.':'Ты пишешь код, а сервер настраивает кто-то другой. Здесь '+path.dev.length+' уроков о том, как самому развернуть приложение и разобраться со сбоями.',
        href:!all?lesson(here):own?'#/app/'+own:'#/courses',onClick:()=>path.setRoute(all&&!own?'all':'dev'),go:!all?courseLab.closed?.(here)?'Проверить доступ':(lessonStarted(here,choices)?'Продолжить урок ':'Начать урок ')+(path.dev.indexOf(here)+1):own?'Запустить своё приложение':'Открыть полный курс',
        note:n?'Пройдено '+n+' из '+path.dev.length:path.dev.length+' уроков, '+format(time(path.dev))+' в браузере'}),
        h('ul',{className:'dv-facts'},
          h('li',null,h('b',null,'Для начала нужны '),h('code',null,'cd'),', ',h('code',null,'ls'),', ',h('code',null,'mkdir'),'. ',h('a',{href:lesson(2)},'Урок 2 курса «С нуля»')),
          h('li',null,h('b',null,'В полном разборе '),'проверишь, что сайт на PHP отвечает по HTTPS и продолжает работать после учебной перезагрузки сервера.'),
          h('li',null,h('b',null,'После '+path.dev.length+' уроков '),'перейдёшь к запуску своего приложения на сервере. На это отведено ещё три занятия.')),
      h('ol',{className:'dv-parts'},...developer.map(part=>h('li',{key:part.title},h('h2',null,part.title),
        div('tr-inside',...part.ids.map(id=>h(Row,{key:id,step:path.dev.indexOf(id)+1,item:items.get(id),choices,done:x=>done.has(x),current:!all&&id===here})))))),
      h('section',{className:'dv-own'},h('h2',null,'Своё приложение на сервере'),
        h('p',null,'Одна маленькая программа проходит весь путь: служба, которая поднимается сама, ключи отдельно от кода, Nginx впереди. Пример на Python, но с Node или Go делают так же. Сайты на PHP запускают иначе, о них уроки выше.'),
        h(appUI.Rows)),
      chosen.dev&&!all&&h('p',{className:'dv-back'},'Хочешь пройти всё по порядку? ',h('a',{className:'tr-quiet',href:'#/',onClick:()=>path.setRoute('all')},'Вернуться к полному курсу'))))
  }
  // What a student may look for here although it is not a lesson: name, words, address, text.
  const trial=typeof checkoutUI!=='undefined'
  const full=text=>trial&&courseLab.closed?.(29)?'Полный курс · '+text:text
  const elsewhere=[
    ['Сети руками','сети сеть сетевой роутер свитч фаервол osi провод','#/net','Второй курс, с нуля и прямо в браузере'],
    ['Linux для разработчика','разработчик разработчика код программист python пайтон javascript приложение деплой deploy devops','#/dev','Короткий маршрут из '+path.dev.length+' уроков'],
    ['Своё приложение на сервере','приложение systemd служба service unit секрет секреты env environment переменные окружения python node nginx proxy_pass прокси 502 деплой','#/dev',full('Три урока про службу, секреты и Nginx')],
    ['Собеседование с Асланом','подготовка собеседование собес интервью вопросы карточки повторение работа','#/review','Вопросы по пройденным урокам'],
    ['Вопросы LPIC-1','lpic lpic-1 lpi лпик сертификат экзамен вопросы','#/review?mode=lpic1',full('Вопросы по темам экзамена')],
    ['Заявки Амины','заявки заявка амина амины сбой сбои поломка инцидент','#linux-lab',full('Шесть сбоев магазина чинишь в браузере')],
    ['Мой сервер','мой сервер лаборатория виртуальная машина вм virtualbox lab daymayr','#/lab',pilot?'Задания и критерии проверки в Lab':trial?'Критерии и условия работ. Проверка на сервере здесь недоступна.':'Настоящий Linux внутри твоего компьютера'],
    ['Магазин DAYMAYR','магазин витрина проект boutique','#/project',full('Что уже работает благодаря тебе')],
    ...trial&&checkoutUI.testers?[['Войти','вход аккаунт регистрация профиль сохранение прогресса','#/account?login=1','Продолжить на другом устройстве'],
      ['Доступ к курсу','полный курс промокод тестирование личный ключ приглашение','#/order','Профиль участника тестирования']]:
    trial?[['Заказ и доступ','предзаказ предзапись заказ покупка купить оплачивать оплатить оплата платеж цена стоимость карта картой сбп sberpay t-pay юмани alfa pay возврат деньги вернуть доступ','#/order','Учебная оплата, статус заказа и возврата']]:[]
  ]
  // Three lessons on networks and the four tasks that open without an account.
  function Free(){
    const n=[1,2,3].filter(netUI.passed).length
    return h('ol',{className:'ch-list'},
      h('li',{className:'ch-row'},h('a',{href:'#/net'},h('span',{className:'ch-n'}),h('span',{className:'ch-name'},h('strong',null,'Как заказ доходит от кассы до сервера'),h('small',null,'Сети, уроки 1–3')),h('span',{className:'ch-t'},n?n+' из 3':'3 урока'))),
      h('li',{className:'ch-row ch-four'},h('span',{className:'ch-n'}),h('div',null,h('strong',null,'Четыре задания на пять минут'),h('p',null,...freeTasks.map(([id,name])=>h('a',{key:id,href:'#'+id},name))))))
  }
  function Chapter({x,here,done,choices,heroId,tasks,lessons,force}){
    const [shown,toggle]=React.useState(force||here)
    const n=force?pilot?0:lessons.filter(l=>courseLab.credited(l.id)).length:x.ids.filter(done).length
    const passed=n===(force?lessons.length:x.ids.length),waits=!force&&passed&&x.ticket&&!path.solved(x.ticket)
    const serverCount=n?'Готово '+n+' из '+lessons.length:lessons.length+' '+plural(lessons.length,'работа','работы','работ')
    const work=x.ids.filter(courseLab.supports).map(number),several=work.length>2&&work.at(-1)-work[0]===work.length-1
    return h('li',{className:'ch-row','data-is':passed?'done':here?'here':undefined},
      h('button',{type:'button','aria-expanded':shown,onClick:()=>toggle(!shown)},
        h('span',{className:'ch-n'},passed?'✓':x.id),
        h('span',{className:'ch-name'},h('strong',{role:'heading','aria-level':force?2:3},x.topic),h('small',null,x.title,waits&&h('em',null,'. Амина ждёт: заявка не решена'))),
        h('span',{className:'ch-t'},force?serverCount:passed?'Пройдена':n?n+' из '+x.ids.length:x.ids.length+' '+plural(x.ids.length,'урок','урока','уроков')+', '+format(time(x.ids)))),
      shown&&div('ch-in',
        !force&&h('p',{className:'ch-ask'},'Амина: «'+x.request+'»'),
        !force&&h(netUI.Before,{chapter:x.id}),
        ...lessons.map(item=>h(Row,{key:item.id,item,choices,done,current:item.id===heroId&&!done(item.id),marks:false,server:force})),
        x.ticket&&!force&&h('a',{href:'#linux-lab/'+x.ticket,className:'sp-case'},h('span',{className:'co-number'},path.solved(x.ticket)?'✓':'!'),div('co-topic',
          h('strong',null,'Заявка Амины. ',tasks[x.ticket-1]),h('small',null,courseLab.closed?.(5)?'Входит в полный курс':path.solved(x.ticket)?'Решена':'Сбой чинишь прямо в браузере, свой сервер не нужен')),icon('right')),
        !force&&h('p',{className:'ch-work'},work.length>0&&(work.length===1?'В уроке '+work[0]:'В уроках '+(several?work[0]+'–'+work.at(-1):work.join(', ').replace(/, (\d+)$/,' и $1')))+' есть работа на своём сервере. ',
          h('a',{href:chapter(x.id)},'Вся глава и её проверка'))))
  }
  function Project({store,tasks,heroId,solved}){
    const stages=courseLab.groups.find(g=>g.kind==='project').tasks
    // After the last lesson the shop still needs its open requests, not lesson four again.
    const waiting=tasks.map((_,i)=>i+1).sort((a,b)=>path.forTicket(a).id-path.forTicket(b).id).find(n=>!path.solved(n))
    const final=stages.at(-1),current=path.chapterOf(heroId),ready=store.steps.filter(s=>s.ready)
    const early=store.done(2)?'Папка для фотографий коллекции готова.':store.done(1)?'Сервер с фотографиями на связи.':''
    return div('co-project',
      div('co-heading',h('h1',null,'Магазин Амины'),h('p',null,pilot?'Витрина открывается за уроки Linux и решения заявок. Заявки не входят в итог курса.':'Это учебная витрина. Её части открываются за уроки и за решения заявок Амины. Для финала нужны и последний урок, и шестая заявка.')),
      div('tr-shop',
        div('',h('a',{className:'tr-face',href:'#/shop','data-shut':!store.started},h('span',{className:'co-cover','aria-hidden':true}),
            h('b',null,store.started?'Открыть витрину':'Витрина ещё закрыта. Заглянуть'),h('small',null,'Открыто ',store.count,' из ',store.steps.length,' частей')),
          h('a',{className:'tr-launch',href:courseLab.href(final.id)},h('b',null,'Запуск магазина'),h('span',null,'Последний урок: ',final.count,' ',plural(final.count,'проверка','проверки','проверок'),' сайта, HTTPS, базы и счётчика посещений. Можно посмотреть заранее.')),
          h(boutiqueStory.Open,{id:heroId,variant:'index'})),
        div('',h('section',{className:'tr-ask'},...(path.nextId()?[h('h2',{key:'t'},'Амина просит'),h('q',{key:'q'},current.request),h('a',{key:'a',className:'tr-go',href:lesson(heroId)},lessonCall(heroId,Ea(e0).choices))]:
            waiting?[h('h2',{key:'t'},pilot?'Уроки Linux пройдены, заявки ждут':'Уроки пройдены, заявки ждут'),h('p',{key:'q'},'Амина оставила ',tasks.length-solved,' ',plural(tasks.length-solved,'заявку','заявки','заявок'),'. Начни с этой: «',tasks[waiting-1],'»'),h('a',{key:'a',className:'tr-go',href:'#linux-lab/'+waiting},'Открыть заявку')]:
            [h('h2',{key:'t'},'Магазин открыт полностью'),h('p',{key:'q'},pilot?'Все уроки Linux пройдены, все заявки решены.':'Все уроки пройдены, все заявки решены.'),h('a',{key:'a',className:'tr-go',href:'#/shop'},'Открыть витрину')])),
          h('h2',null,'Уже работает'),
          h('ul',{className:'tr-works'},...(ready.length?ready.map(s=>h('li',{key:s.id},s.effect)):early?[h('li',{key:0},early)]:[h('li',{key:0,className:'soon'},'Пока ничего. Первое появится после урока 1.')])))),
      div('co-heading',h('h2',null,'Заявки Амины'),h('small',null,'Решено ',solved,' из ',tasks.length)),
      h('p',null,'Сбои магазина в браузере. Найди причину и проверь, что покупатель снова видит витрину.'),
      div('tr-inside',...tasks.map((text,i)=>({text,n:i+1,c:path.forTicket(i+1)})).sort((a,b)=>a.c.id-b.c.id).map(({text,n,c})=>h('a',{key:n,className:'sp-row',href:'#linux-lab/'+n},h('span',{className:'co-number'},path.solved(n)?'✓':c.id),
        div('co-topic',h('strong',null,text),h('small',null,path.solved(n)?'Решена':'После главы '+c.id+', «'+c.title+'»')),icon('right')))),
      h('p',{className:'tr-stages'},'Магазин можно поднять и по-настоящему, на своих серверах. ',h('a',{className:'tr-quiet',href:courseLab.url('project')},pilot?'Этапы проекта в Lab':'Этапы проекта: сделано '+courseLab.total(stages)+' из '+stages.length)),
      h('details',{className:'co-notes'},h('summary',null,'Серверы магазина'),h(courseLab.Infrastructure)))
  }
  return {Catalog,Project,Dev}
}
