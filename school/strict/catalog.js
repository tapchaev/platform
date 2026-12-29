function createCatalog(React,path,icon,{plural,scene,freedom,Thought}){
  const h=React.createElement,{chapters,order,talk,format,pad,number,talkTime:time}=path
  // For people who write code: rights, packages, web, logs, access, backups, launch.
  const devRoute=[10,13,14,15,16,17,18,20,21,22,23,24,26,27,28,29,33,49].map(n=>order[n-1])
  const div=(className,...children)=>h('div',{className},...children)
  const normalize=s=>s.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
  const lesson=id=>'#/lesson/'+id
  const chapter=id=>'#/courses/'+id
  function started(id,choices){
    if(choices[id]||Wn.steps[id])return true
    try{return id<=2&&!!JSON.parse(localStorage.getItem('cyborg.linux.first.v1'))?.[id]?.commands?.length}catch{return false}
  }
  // Two marks per lesson: the talk in the browser and the optional work on the student's server.
  const inBrowser=id=>Wn.history.some(entry=>entry.id===id)
  function Row({item,done,choices,current,hit=false}){
    const {id,title:name}=item,passed=done(id),info=courseLab.info(id),credit=!!info&&courseLab.credited(id)
    const talk=inBrowser(id),begun=!passed&&started(id,choices)
    return h('div',{className:'co-line','data-current':current,'data-done':passed,'data-id':id},
      h('a',{className:hit?'sp-hit':'sp-row',href:lesson(id),'aria-current':current?'step':undefined},
        h('span',{className:'co-number'},passed?'✓':number(id)),
        div('co-topic',h('strong',null,hit&&'Урок '+number(id)+'. ',name),h('small',null,(current?'Ты здесь. ':begun?'Начат. ':'')+format(talk[id])))),
      div('co-marks',
        h('a',{href:lesson(id),'data-pass':talk,'aria-label':'Урок '+number(id)+', разбор в браузере'+(talk?', пройдено':', не пройдено')},
          h('i',{'aria-hidden':true}),'Разбор в браузере'),
        !info?h('span',{'aria-hidden':true}):h('a',{href:courseLab.href(id),'data-pass':credit,'aria-label':'Урок '+number(id)+' на сервере: '+info.label.toLowerCase()+(credit?', сдано':', по желанию')},
          h('i',{'aria-hidden':true}),info.label+' на сервере')))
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
    const shown=courseLab.groups.find(g=>g.kind===params.get('kind')),left=params.get('kind')==='left',dev=params.get('kind')==='dev'
    const wanted=id=>dev?devRoute.includes(id):shown?courseLab.kind(id)===shown.kind:!left||courseLab.supports(id)&&!courseLab.finished(id)
    const search=normalize(query)
    const match=search.match(/^(?:(глава|урок|№)\s*№?\s*)?0*(\d{1,2})$/)
    const all=courses.flatMap(course=>course.lessons).filter(l=>wanted(l.id))
    const groups=shown||left||dev?[]:chapters.filter(c=>!search||(match?match[1]!=='урок'&&match[1]!=='№'&&c.id===Number(match[2]):normalize(c.title).includes(search)))
    const exact=l=>normalize(l.title)===search?2:normalize(lessonAliases.get(l.id)||'')===search?1:0
    const hits=!search?[]:all.filter(l=>match?match[1]!=='глава'&&number(l.id)===Number(match[2]):
      courseLab.matches(l.id,search,[l.title,lessonAliases.get(l.id),l.id===26?'Управление пакетами':'',l.id===40?'Управление общими библиотеками.':'',l.command,ox[l.id].project])).sort((a,b)=>exact(b)-exact(a))
    const places=!search||match?[]:elsewhere.filter(([,words])=>search.split(' ').every(word=>words.split(' ').some(w=>w.startsWith(word)||word.length>4&&w.length>4&&w.startsWith(word.slice(0,-1)))))
    const count=groups.length+hits.length+places.length
    const show=chapters.filter(x=>x.ids.some(wanted))
    return div('tr-path',
      div('co-heading',h('h1',null,'Курс')),h(strictUI.Courses,{at:'linux'}),
      h('p',{className:'tr-lead'},chapters.length,' глав, ',order.length,' уроков. Иди по порядку или открой любой: твоё место не потеряется.'),
      h('p',{className:'co-legend'},h('b',null,'В браузере'),' проходит сам урок, этого хватает, чтобы идти дальше. Время у уроков указано за эту часть. ',h('b',null,'На сервере'),' повторяешь его на настоящем Linux, если хочешь. Со всеми работами на сервере курс занимает около '+Math.round(path.time(order)/60)+' часов.'),
      div('co-tools',h('input',{type:'search',name:'q',autoComplete:'off',spellCheck:false,ref:field,
        'aria-label':'Найти урок или главу',placeholder:'Найти: chmod, диск, урок 12',value:query,onChange:e=>set(e.target.value)}),
        query&&h('button',{type:'button',onClick:()=>{set('');field.current.focus()}},'Сбросить'),
        h('label',{className:'co-kind'},h('span',null,'Показать'),h('select',{value:shown?.kind||(left?'left':dev?'dev':''),onChange:e=>courseNavigation.save('kind',e.target.value)},
          h('option',{value:''},'все уроки'),h('option',{value:'dev'},'маршрут для тех, кто пишет код, '+devRoute.length),...courseLab.groups.map(g=>h('option',{key:g.kind,value:g.kind},(g.kind==='project'?'этапы проекта':g.title.toLowerCase())+' на сервере, '+g.tasks.length)),
          h('option',{value:'left'},'что осталось на сервере')))),
      shown&&h('p',{className:'co-about'},shown.what,' ',shown.proof,' ',h('b',null,'Готово '+courseLab.total(shown.tasks)+' из '+shown.tasks.length+'.')),
      dev&&h('p',{className:'co-about'},'Короткий путь для тех, кто уже пишет код: от прав на файлы до запуска сайта. Остальные уроки никуда не делись, вернись к ним, когда понадобятся. ',h('b',null,'Пройдено '+devRoute.filter(done).length+' из '+devRoute.length+'.')),
      search&&h('p',{role:'status'},count?'Нашлось: '+count:'Ничего не нашлось. Попробуй команду, например chmod, или «урок 17».'),
      search?div('tr-hits',...places.map(([name,,href,text])=>h('a',{key:href,className:'sp-row',href},h('span',{className:'co-number','aria-hidden':true},icon('go',16)),div('co-topic',h('strong',null,name),h('small',null,text)))),
        ...hits.map(l=>row(l,true)),...groups.map(group)):
      show.length?h('ol',{className:'tr-way'},...show.map(x=>h(Chapter,{key:x.id,x,here:active===x,done,choices,heroId,tasks,
        lessons:courses[x.id-1].lessons.filter(l=>wanted(l.id)),force:!!shown||left||dev}))):h('p',{role:'status'},'На сервере сделано всё.'),
      courseNavigation.params().has('story')&&h(boutiqueStory.Open,{id:heroId,variant:'index'}))
  }
  // What a student may look for here although it is not a lesson: name, words, address, text.
  const elsewhere=[
    ['Сети руками','сети сеть сетевой роутер свитч фаервол osi провод','#/net','Второй курс, с нуля и прямо в браузере'],
    ['Карточки LPIC-1','lpic lpic-1 lpi лпик сертификат экзамен вопросы карточки повторение','#/review?mode=lpic1','Вопросы по темам экзамена'],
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
    const final=stages.at(-1),current=path.chapterOf(heroId),ready=store.steps.filter(s=>s.ready)
    const early=store.done(2)?'Папка для фотографий коллекции готова.':store.done(1)?'Сервер с фотографиями на связи.':''
    return div('co-project',
      div('co-heading',h('h1',null,'Магазин Амины'),h('p',null,'Здесь видно, что уже работает благодаря тебе. Часть магазина открывается, когда пройдена глава и решена её заявка.')),
      div('tr-shop',
        div('',h('a',{className:'tr-face',href:'#/shop','data-shut':!store.started},h('span',{className:'co-cover','aria-hidden':true}),
            h('b',null,store.started?'Открыть витрину':'Витрина ещё закрыта. Заглянуть'),h('small',null,'Открыто ',store.count,' из ',store.steps.length,' частей')),
          h('a',{className:'tr-launch',href:courseLab.href(final.id)},h('b',null,'Запуск магазина'),h('span',null,'Последний урок: ',final.count,' ',plural(final.count,'проверка','проверки','проверок'),' сайта, HTTPS, базы и счётчика посещений. Можно посмотреть заранее.')),
          h(boutiqueStory.Open,{id:heroId,variant:'index'})),
        div('',h('section',{className:'tr-ask'},h('h2',null,'Амина просит'),h('q',null,current.request),h('a',{className:'tr-go',href:lesson(heroId)},'К уроку ',number(heroId))),
          h('h2',null,'Уже работает'),
          h('ul',{className:'tr-works'},...(ready.length?ready.map(s=>h('li',{key:s.id},s.effect)):early?[h('li',{key:0},early)]:[h('li',{key:0,className:'soon'},'Пока ничего. Первое появится после урока 1.')])))),
      div('co-heading',h('h2',null,'Заявки Амины'),h('small',null,'Решено ',solved,' из ',tasks.length)),
      h('p',null,'Сбои магазина в браузере. Найди причину и проверь, что покупатель снова видит витрину.'),
      div('tr-inside',...tasks.map((text,i)=>({text,n:i+1,c:path.forTicket(i+1)})).sort((a,b)=>a.c.id-b.c.id).map(({text,n,c})=>h('a',{key:n,className:'sp-row',href:'#linux-lab/'+n},h('span',{className:'co-number'},path.solved(n)?'✓':c.id),
        div('co-topic',h('strong',null,text),h('small',null,path.solved(n)?'Решена':'После главы '+c.id+', «'+c.title+'»')),icon('right')))),
      h('p',{className:'tr-stages'},'Магазин можно поднять и по-настоящему, на своих серверах. ',h('a',{className:'tr-quiet',href:courseLab.url('project')},'Этапы проекта: сделано ',courseLab.total(stages),' из ',stages.length)),
      h('details',{className:'co-notes'},h('summary',null,'Серверы магазина'),h(courseLab.Infrastructure)))
  }
  return {Catalog,Project,started,devRoute}
}
