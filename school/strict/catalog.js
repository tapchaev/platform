// One name for one action: every button that opens a lesson says the same words.
function lessonStarted(id,choices){
  if(choices[id]||Wn.steps[id])return true
  try{return id<=2&&!!JSON.parse(localStorage.getItem('cyborg.linux.first.v1'))?.[id]?.commands?.length}catch{return false}
}
function lessonCall(id,choices){
  return (!schoolPath.completedLessons().has(id)&&lessonStarted(id,choices)?'Продолжить урок ':'Начать урок ')+schoolPath.number(id)
}
function createCatalog(React,path,icon,{plural,scene,freedom,Thought,developer}){
  const h=React.createElement,{chapters,order,talk,format,pad,number,talkTime:time}=path
  const div=(className,...children)=>h('div',{className},...children)
  const normalize=s=>s.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
  const lesson=id=>'#/lesson/'+id
  const chapter=id=>'#/courses/'+id
  // The time in the browser, and a quiet way to repeat the lesson on the student's server.
  function Row({item,done,choices,current,hit=false}){
    const {id,title:name}=item,passed=done(id),info=courseLab.info(id),credit=!!info&&courseLab.credited(id)
    const begun=!passed&&lessonStarted(id,choices)
    return h('div',{className:'co-line','data-current':current,'data-done':passed,'data-id':id},
      h('a',{className:hit?'sp-hit':'sp-row',href:lesson(id),'aria-current':current?'step':undefined},
        h('span',{className:'co-number'},passed?'✓':number(id)),
        div('co-topic',h('strong',null,hit&&'Урок '+number(id)+'. ',name),(current||begun)&&h('small',null,current?'Ты здесь':'Начат'))),
      div('co-marks',h('span',null,passed?'Пройден':format(talk[id])),
        info?h('a',{href:courseLab.href(id),'data-pass':credit,'aria-label':'Урок '+number(id)+' на сервере: '+info.label.toLowerCase()+(credit?', сдано':', ещё не сделано')},credit?'✓ сервер':'+ сервер'):h('i',{'aria-hidden':true})))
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
    const {search:locationQuery}=yn()
    courseNavigation.useRoute()
    const params=courseNavigation.params()
    const [query,filter]=React.useState(()=>courseNavigation.params().get('q')||'')
    React.useEffect(()=>filter(courseNavigation.params().get('q')||''),[locationQuery,mode])
    const field=React.useRef(null)
    function set(value){filter(value);courseNavigation.save('q',value)}
    // Above the return of a chapter: the course and a chapter share this component,
    // and React stops the whole page when the number of hooks changes between them.
    React.useLayoutEffect(()=>{
      // «Этапы проекта» and the other lists open on the list itself.
      if(mode!=='chapter'&&params.get('kind'))requestAnimationFrame(()=>document.querySelector('.co-store .co-tools')?.scrollIntoView({block:'start'}))
    },[mode])
    const row=(item,hit=false)=>h(Row,{key:'lesson-'+item.id,item,choices,done,current:item.id===heroId&&!done(item.id),hit})
    const group=item=>h(Group,{key:'chapter-'+item.id,item,done,active})
    if(mode==='chapter'){
      const next=chapters[c.id],full=c.ids.every(done)
      return div('co-chapter',
        h('a',{href:courseNavigation.program(),className:'co-back'},'← Весь курс'),
        div('tr-chapter',h('i',{style:{backgroundImage:scene(c.id)},'aria-hidden':true}),div('',h('p',null,'Глава ',c.id),h('h1',null,c.title),h('p',null,full?freedom[c.id-1]:c.request))),
        div('sp-list',...courses[c.id-1].lessons.map(item=>row(item))),
        c.ticket&&h('a',{href:'#linux-lab/'+c.ticket,className:'sp-case'},icon('folder'),div('co-topic',
          h('strong',null,'Заявка Амины. ',tasks[c.ticket-1]),h('small',null,path.solved(c.ticket)?'Решена':'Сбой чинишь прямо в браузере')),icon('right')),
        h('details',{className:'co-notes'},h('summary',null,'Задача главы'),h('p',null,c.request),h('strong',null,'Как проверить результат'),h('p',null,c.result)),
        full&&h(Thought,{c}),
        full&&next&&h('a',{className:'co-back',href:chapter(next.id)},'Дальше · '+next.title+' →'))
    }
    const shown=courseLab.groups.find(g=>g.kind===params.get('kind')),left=params.get('kind')==='left'
    const wanted=id=>shown?courseLab.kind(id)===shown.kind:!left||courseLab.supports(id)&&!courseLab.finished(id)
    const search=normalize(query)
    const match=search.match(/^(?:(глава|урок|№)\s*№?\s*)?0*(\d{1,2})$/)
    const all=courses.flatMap(course=>course.lessons).filter(l=>wanted(l.id))
    const groups=shown||left?[]:chapters.filter(c=>!search||(match?match[1]!=='урок'&&match[1]!=='№'&&c.id===Number(match[2]):normalize(c.title).includes(search)))
    const exact=l=>normalize(l.title)===search?2:normalize(lessonAliases.get(l.id)||'')===search?1:0
    const hits=!search?[]:all.filter(l=>match?match[1]!=='глава'&&number(l.id)===Number(match[2]):
      courseLab.matches(l.id,search,[l.title,lessonAliases.get(l.id),l.id===26?'Управление пакетами':'',l.id===40?'Управление общими библиотеками.':'',l.command,ox[l.id].project,alsoIn[l.id]||''])).sort((a,b)=>exact(b)-exact(a))
    const places=!search||match?[]:elsewhere.filter(([,words])=>search.split(' ').every(word=>words.split(' ').some(w=>w.startsWith(word)||word.length>4&&w.length>4&&w.startsWith(word.slice(0,-1)))))
    const count=groups.length+hits.length+places.length
    const show=chapters.filter(x=>x.ids.some(wanted)),passed=order.filter(done).length,finished=passed===order.length
    // The shorter road has its own place. Here is the place in the whole course.
    if(path.mine().dev&&!finished){heroId=order.find(id=>!done(id));active=path.chapterOf(heroId)}
    return div('tr-path',
      h(strictUI.Top,{at:'linux',scene:scene(active.id),name:'Linux с нуля',text:finished?'Все '+order.length+' уроков позади. Любой можно открыть снова.':passed?'Сейчас глава '+active.id+', «'+active.title+'».':'От первой команды до магазина, который работает на твоём сервере.',
        href:finished?'#/project':lesson(heroId),onClick:()=>path.setRoute('all'),go:finished?'К магазину Амины':lessonCall(heroId,choices),
        note:finished?'':passed?'Разобрано '+passed+' из '+order.length+', на сервере '+courseLab.served()+' из '+order.filter(courseLab.supports).length:order.length+' уроков, '+chapters.length+' глав'}),
      div('co-tools',h('input',{type:'search',name:'q',autoComplete:'off',spellCheck:false,ref:field,
        'aria-label':'Найти урок или главу',placeholder:'Найти: chmod, диск, урок 12',value:query,onChange:e=>set(e.target.value)}),
        query&&h('button',{type:'button',onClick:()=>{set('');field.current.focus()}},'Сбросить')),
      shown&&h('p',{className:'co-about'},shown.what,' ',shown.proof,' ',h('b',null,'Готово '+courseLab.total(shown.tasks)+' из '+shown.tasks.length+'.')),
      !search&&h('details',{className:'co-notes tr-long',open:!!shown||left||undefined},h('summary',null,'Сколько это займёт и что делать на сервере'),
        h('p',null,'Знак «+ сервер» ведёт к работе урока на настоящем Linux. Разбор объясняет, а руки учатся на сервере, поэтому лучше делать и то и другое. Разборы займут около '+Math.round(path.talkTime(order)/60)+' часов, вместе с работой на сервере выйдет около '+Math.round(path.time(order)/60)+' часов.'),
        h('label',{className:'co-kind'},h('span',null,'Показать'),h('select',{value:shown?.kind||(left?'left':''),onChange:e=>courseNavigation.save('kind',e.target.value)},
          h('option',{value:''},'все уроки'),...courseLab.groups.map(g=>h('option',{key:g.kind,value:g.kind},(g.kind==='project'?'этапы проекта':g.title.toLowerCase())+' на сервере, '+g.tasks.length)),
          h('option',{value:'left'},'что осталось на сервере')))),
      search&&h('p',{role:'status'},count?'Нашлось: '+count:'Ничего не нашлось. Попробуй команду, например chmod, или «урок 17».'),
      search?div('tr-hits',...places.map(([name,,href,text])=>h('a',{key:href,className:'sp-row',href},h('span',{className:'co-number','aria-hidden':true},icon('go',16)),div('co-topic',h('strong',null,name),h('small',null,text)))),
        ...hits.map(l=>row(l,true)),...groups.map(group)):
      show.length?h('ol',{className:'tr-way'},...show.map(x=>h(Chapter,{key:x.id,x,here:active===x,done,choices,heroId,tasks,
        lessons:courses[x.id-1].lessons.filter(l=>wanted(l.id)),force:!!shown||left}))):h('p',{role:'status'},'На сервере сделано всё.'),
      courseNavigation.params().has('story')&&h(boutiqueStory.Open,{id:heroId,variant:'index'}))
  }
  // What developers type into the search, by lesson.
  const alsoIn={36:'deploy деплой git',48:'journalctl',44:'journalctl 502 service',13:'journalctl',24:'502 504 ошибка nginx',49:'502 https tls деплой deploy',12:'service unit служба демон',6:'mysql база данных php',17:'502 ошибка 500 логи'}
  /* Linux для разработчика: a road of its own, with its own count. */
  function Dev({courses}){
    const chosen=path.mine(),done=path.completedLessons(),n=path.dev.filter(id=>done.has(id)).length,all=n===path.dev.length,own=appUI.next()
    const at=path.dev.find(id=>!done.has(id)),here=chosen.dev&&!all?path.nextId():at
    const items=new Map(courses.flatMap(c=>c.lessons).map(l=>[l.id,l])),{choices}=Ea(courses)
    return h(strictUI.Frame,{section:'courses'},div('tr-path tr-dev',
      h(strictUI.Top,{at:'dev',scene:scene(4),name:'Linux для разработчика',text:'Ты пишешь код, а сервер настраивает кто-то другой. Здесь '+path.dev.length+' уроков, чтобы справляться без чужой помощи.',
        href:!all?lesson(here):own?'#/app/'+own:'#/courses',onClick:()=>path.setRoute(all&&!own?'all':'dev'),go:!all?lessonCall(here,choices):own?'Запустить своё приложение':'Открыть полный курс',
        note:n?'Пройдено '+n+' из '+path.dev.length:path.dev.length+' уроков, '+format(time(path.dev))+' в браузере'}),
        h('ul',{className:'dv-facts'},
          h('li',null,h('b',null,'Нужны только '),h('code',null,'cd'),', ',h('code',null,'ls'),', ',h('code',null,'mkdir'),'. Не знаешь их? ',h('a',{href:lesson(3)},'Они в уроке 3')),
          h('li',null,h('b',null,'В конце '),'сайт отвечает по HTTPS и поднимается после перезагрузки. Сайт здесь на PHP.'),
          h('li',null,h('b',null,'После них '),'три урока о том, как запустить на сервере собственное приложение.')),
      h('ol',{className:'dv-parts'},...developer.map(part=>h('li',{key:part.title},h('h2',null,part.title),
        div('tr-inside',...part.ids.map(id=>h(Row,{key:id,item:items.get(id),choices,done:x=>done.has(x),current:!all&&id===here})))))),
      h('section',{className:'dv-own'},h('h2',null,'Своё приложение на сервере'),
        h('p',null,'Одна маленькая программа проходит весь путь: служба, которая поднимается сама, ключи отдельно от кода, Nginx впереди. Пример на Python, но с Node или Go делают так же. Сайты на PHP запускают иначе, о них уроки выше.'),
        h(appUI.Rows)),
      chosen.dev&&!all&&h('p',{className:'dv-back'},'Хочешь пройти всё по порядку? ',h('a',{className:'tr-quiet',href:'#/',onClick:()=>path.setRoute('all')},'Вернуться к полному курсу'))))
  }
  // What a student may look for here although it is not a lesson: name, words, address, text.
  const elsewhere=[
    ['Сети руками','сети сеть сетевой роутер свитч фаервол osi провод','#/net','Второй курс, с нуля и прямо в браузере'],
    ['Linux для разработчика','разработчик разработчика код программист python пайтон javascript приложение деплой deploy devops','#/dev','Короткий маршрут из '+path.dev.length+' уроков'],
    ['Своё приложение на сервере','приложение systemd служба service unit секрет секреты env environment переменные окружения python node nginx proxy_pass прокси 502 деплой','#/dev','Три урока: служба, секреты, Nginx впереди'],
    ['Собеседование с Асланом','подготовка собеседование собес интервью вопросы карточки повторение работа','#/review','Вопросы по пройденным урокам'],
    ['Вопросы LPIC-1','lpic lpic-1 lpi лпик сертификат экзамен вопросы','#/review?mode=lpic1','Вопросы по темам экзамена'],
    ['Заявки Амины','заявки заявка амина амины сбой сбои поломка инцидент','#linux-lab','Шесть сбоев магазина чинишь в браузере'],
    ['Мой сервер','мой сервер лаборатория виртуальная машина вм virtualbox lab daymayr','#/lab','Настоящий Linux внутри твоего компьютера'],
    ['Магазин','магазин витрина проект boutique','#/project','Что уже работает благодаря тебе']
  ]
  function Chapter({x,here,done,choices,heroId,tasks,lessons,force}){
    const [open,toggle]=React.useState(here)
    const passed=x.ids.every(done),waits=passed&&x.ticket&&!path.solved(x.ticket),shown=force||open
    // Passed places are lit. The rest lie in the night until the lamp reaches them.
    const shine=e=>{const box=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--x',e.clientX-box.left+'px');e.currentTarget.style.setProperty('--y',e.clientY-box.top+'px')}
    return h('li',{className:'tr-ch'+(here?' here':'')+(passed?' done':''),style:{'--scene':scene(x.id)}},
      h('button',{type:'button','aria-expanded':shown,onClick:()=>toggle(!open),onPointerMove:passed||here?undefined:shine},
        h('span',{className:'tr-view','aria-hidden':true}),!passed&&!here&&h('span',{className:'tr-lamp','aria-hidden':true}),
        h('i',{'aria-hidden':true},passed?'✓':x.id),
        h('span',{className:'tr-title'},here&&h('small',{className:'tr-spot'},'Ты здесь'),h('strong',{role:'heading','aria-level':2},x.title),h('small',null,passed?freedom[x.id-1]:x.result),
          waits&&h('em',null,'Амина ждёт: заявка этой главы не решена')),
        h('span',{className:'tr-time'},x.ids.length,' ',plural(x.ids.length,'урок','урока','уроков'),', ',format(time(x.ids)))),
      shown&&div('tr-inside',
        !force&&h(netUI.Before,{chapter:x.id}),
        ...lessons.map(item=>h(Row,{key:item.id,item,choices,done,current:item.id===heroId&&!done(item.id)})),
        x.ticket&&!force&&h('a',{href:'#linux-lab/'+x.ticket,className:'sp-case'},h('span',{className:'co-number'},path.solved(x.ticket)?'✓':'!'),div('co-topic',
          h('strong',null,'Заявка Амины. ',tasks[x.ticket-1]),h('small',null,path.solved(x.ticket)?'Решена':'Сбой чинишь прямо в браузере, свой сервер не нужен')),icon('right')),
        !force&&h('a',{className:'co-back',href:chapter(x.id)},'Задача главы и как проверить результат')))
  }
  function Project({store,tasks,heroId,solved}){
    const stages=courseLab.groups.find(g=>g.kind==='project').tasks
    // After the last lesson the shop still needs its open requests, not lesson four again.
    const waiting=tasks.map((_,i)=>i+1).sort((a,b)=>path.forTicket(a).id-path.forTicket(b).id).find(n=>!path.solved(n))
    const final=stages.at(-1),current=path.chapterOf(heroId),ready=store.steps.filter(s=>s.ready)
    const early=store.done(2)?'Папка для фотографий коллекции готова.':store.done(1)?'Сервер с фотографиями на связи.':''
    return div('co-project',
      div('co-heading',h('h1',null,'Магазин Амины'),h('p',null,'Здесь видно, что уже работает благодаря тебе. Часть магазина открывается, когда пройдена глава и решена её заявка.')),
      div('tr-shop',
        div('',h('a',{className:'tr-face',href:'#/shop','data-shut':!store.started},h('span',{className:'co-cover','aria-hidden':true}),
            h('b',null,store.started?'Открыть витрину':'Витрина ещё закрыта. Заглянуть'),h('small',null,'Открыто ',store.count,' из ',store.steps.length,' частей')),
          h('a',{className:'tr-launch',href:courseLab.href(final.id)},h('b',null,'Запуск магазина'),h('span',null,'Последний урок: ',final.count,' ',plural(final.count,'проверка','проверки','проверок'),' сайта, HTTPS, базы и счётчика посещений. Можно посмотреть заранее.')),
          h(boutiqueStory.Open,{id:heroId,variant:'index'})),
        div('',h('section',{className:'tr-ask'},...(path.nextId()?[h('h2',{key:'t'},'Амина просит'),h('q',{key:'q'},current.request),h('a',{key:'a',className:'tr-go',href:lesson(heroId)},lessonCall(heroId,Ea(e0).choices))]:
            waiting?[h('h2',{key:'t'},'Уроки пройдены, заявки ждут'),h('p',{key:'q'},'Амина оставила ',tasks.length-solved,' ',plural(tasks.length-solved,'заявку','заявки','заявок'),'. Начни с этой: «',tasks[waiting-1],'»'),h('a',{key:'a',className:'tr-go',href:'#linux-lab/'+waiting},'Открыть заявку')]:
            [h('h2',{key:'t'},'Магазин открыт полностью'),h('p',{key:'q'},'Все уроки пройдены, все заявки решены.'),h('a',{key:'a',className:'tr-go',href:'#/shop'},'Открыть витрину')])),
          h('h2',null,'Уже работает'),
          h('ul',{className:'tr-works'},...(ready.length?ready.map(s=>h('li',{key:s.id},s.effect)):early?[h('li',{key:0},early)]:[h('li',{key:0,className:'soon'},'Пока ничего. Первое появится после урока 1.')])))),
      div('co-heading',h('h2',null,'Заявки Амины'),h('small',null,'Решено ',solved,' из ',tasks.length)),
      h('p',null,'Сбои магазина в браузере. Найди причину и проверь, что покупатель снова видит витрину.'),
      div('tr-inside',...tasks.map((text,i)=>({text,n:i+1,c:path.forTicket(i+1)})).sort((a,b)=>a.c.id-b.c.id).map(({text,n,c})=>h('a',{key:n,className:'sp-row',href:'#linux-lab/'+n},h('span',{className:'co-number'},path.solved(n)?'✓':c.id),
        div('co-topic',h('strong',null,text),h('small',null,path.solved(n)?'Решена':'После главы '+c.id+', «'+c.title+'»')),icon('right')))),
      h('p',{className:'tr-stages'},'Магазин можно поднять и по-настоящему, на своих серверах. ',h('a',{className:'tr-quiet',href:courseLab.url('project')},'Этапы проекта: сделано ',courseLab.total(stages),' из ',stages.length)),
      h('details',{className:'co-notes'},h('summary',null,'Серверы магазина'),h(courseLab.Infrastructure)))
  }
  return {Catalog,Project,Dev}
}
