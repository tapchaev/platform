function createCatalog(React,path,icon,{plural,scene,place,freedom,Thought,title}){
  const h=React.createElement,{chapters,order,minutes,format,pad,number,time}=path
  const div=(className,...children)=>h('div',{className},...children)
  const normalize=s=>s.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
  const lesson=id=>'#/lesson/'+id
  const chapter=id=>'#/courses/'+id
  function started(id,choices){
    if(choices[id]||Wn.steps[id])return true
    try{return id<=2&&!!JSON.parse(localStorage.getItem('cyborg.linux.first.v1'))?.[id]?.commands?.length}catch{return false}
  }
  function Row({item,done,choices,current,hit=false}){
    const {id,title:name}=item,passed=done(id),hasVM=courseLab.supports(id),credit=hasVM&&courseLab.credited(id)
    const practice=courseLab.info(id),complete=hasVM&&courseLab.finished(id)
    const label=complete?practice.success:practice?.action
    const state=current?'Ты здесь':credit&&!Wn.history.some(entry=>entry.id===id)?'Сдано на сервере':
      passed?(hasVM&&!complete?'Разбор пройден, осталась практика':'Пройден'):started(id,choices)?'Начат':format(minutes[id])+(hasVM?', нужен свой сервер для практики':', прямо в браузере')
    return h('div',{className:'co-line','data-current':current,'data-done':passed,'data-id':id},
      h('a',{className:hit?'sp-hit':'sp-row',href:lesson(id),'aria-current':current?'step':undefined},
        h('span',{className:'co-number'},passed?'✓':number(id)),
        div('co-topic',h('strong',null,hit&&'Урок '+number(id)+'. ',name),h('small',null,state))),
      hasVM&&(passed||hit)&&h('a',{className:'co-status',href:courseLab.href(id),'data-pass':credit,'data-complete':complete,
        'aria-label':'Урок '+number(id)+'. '+label+'. '+courseLab.targets(id).join(' и ')},
        h('span',null,complete?'✓ '+label:label)))
  }
  function Group({item,done,active}){
    const {id,ids,title:name}=item,n=ids.filter(done).length
    return h('div',{className:'sp-group'},
      h('a',{href:chapter(id),className:'sp-row','data-current':active===item},
        h('span',{className:'co-number'},pad(id)),
        div('co-topic',h('strong',null,'Глава ',id,'. ',name),h('small',null,'Уроки ',n,' из ',ids.length,courseLab.summary(item))),
        h('span',{className:'co-time'},format(time(ids))),icon('right',17)))
  }
  function Catalog({courses,done,choices,active,c,mode,tasks,heroId}){
    const {search:locationQuery}=yn()
    const params=courseNavigation.params()
    const [query,filter]=React.useState(()=>courseNavigation.params().get('q')||'')
    React.useEffect(()=>filter(courseNavigation.params().get('q')||''),[locationQuery,mode])
    const field=React.useRef(null)
    function set(value){filter(value);courseNavigation.save('q',value)}
    const suggested=mode==='chapter'?c.ids.find(id=>!done(id)):heroId
    const row=(item,hit=false)=>h(Row,{key:'lesson-'+item.id,item,choices,done,current:item.id===suggested&&!done(item.id),hit})
    const group=item=>h(Group,{key:'chapter-'+item.id,item,done,active})
    if(mode==='chapter'){
      const next=chapters[c.id],full=c.ids.every(done)
      return div('co-chapter',
        h('a',{href:courseNavigation.program(),className:'co-back'},'← Весь путь'),
        div('tr-chapter',h('i',{style:{backgroundImage:scene(c.id)},'aria-hidden':true}),div('',h('p',null,'Глава ',c.id,'. ',place(c).place),h('h1',null,c.title),h('p',null,full?freedom[c.id-1]:c.request),h(ascentUI.Open,{chapter:c}))),
        div('sp-list',...courses[c.id-1].lessons.map(item=>row(item))),
        c.ticket&&h('a',{href:'#linux-lab/'+c.ticket,className:'sp-case'},icon('folder'),div('co-topic',
          h('strong',null,'Заявка Амины. ',tasks[c.ticket-1]),h('small',null,path.solved(c.ticket)?'Решена':'Сбой чинишь прямо в браузере')),icon('right')),
        h('details',{className:'co-notes'},h('summary',null,'Задача главы'),h('p',null,c.request),h('strong',null,'Как проверить результат'),h('p',null,c.result)),
        full&&h(Thought,{c}),
        full&&next&&h('a',{className:'co-back',href:chapter(next.id)},'Дальше · '+next.title+' →'))
    }
    if(courseNavigation.params().get('tab')==='plan')return h(courseLab.Plan)
    if(courseNavigation.params().get('tab')==='work')return h(courseLab.Directory)
    const search=normalize(query)
    const match=search.match(/^(?:(глава|урок|№)\s*№?\s*)?0*(\d{1,2})$/)
    const all=courses.flatMap(course=>course.lessons)
    const groups=chapters.filter(c=>!search||(match?match[1]!=='урок'&&match[1]!=='№'&&c.id===Number(match[2]):normalize(c.title).includes(search)))
    const exact=l=>normalize(l.title)===search?2:normalize(lessonAliases.get(l.id)||'')===search?1:0
    const hits=!search?[]:all.filter(l=>match?match[1]!=='глава'&&number(l.id)===Number(match[2]):
      courseLab.matches(l.id,search,[l.title,lessonAliases.get(l.id),l.id===26?'Управление пакетами':'',l.id===40?'Управление общими библиотеками.':'',l.command,ox[l.id].project])).sort((a,b)=>exact(b)-exact(a))
    const count=groups.length+hits.length
    // A finished talk without its practice is a debt the student can come back to.
    const owes=id=>done(id)&&courseLab.supports(id)&&!courseLab.finished(id)
    const debts=order.filter(owes).length,onlyDebts=debts>0&&params.get('tab')==='debt'
    return div('tr-path',
      div('co-heading',h('h1',null,'Весь путь'),h('p',null,chapters.length,' глав, ',order.length,' уроков. Иди по порядку или открой любой урок: твоё место не потеряется.')),
      div('co-tools',h('input',{type:'search',name:'q',autoComplete:'off',spellCheck:false,ref:field,
        'aria-label':'Найти урок или главу',placeholder:'Найти: chmod, диск, урок 12',value:query,onChange:e=>set(e.target.value)}),
        query&&h('button',{type:'button',onClick:()=>{set('');field.current.focus()}},'Сбросить'),
        debts>0&&h('label',null,h('input',{type:'checkbox',checked:onlyDebts,onChange:e=>{location.hash=e.target.checked?'#/courses?tab=debt':'#/courses'}}),'Только несданная практика'),
        h('a',{href:'#/courses?tab=plan'},'Вся практика по главам')),
      search&&h('p',{role:'status'},count?'Нашлось: '+count:'Ничего не нашлось. Попробуй команду, например chmod, или «урок 17».'),
      search?div('tr-hits',...hits.map(l=>row(l,true)),...groups.map(group)):
      h('ol',{className:'tr-way'},...chapters.filter(x=>!onlyDebts||x.ids.some(owes)).map(x=>h(Chapter,{key:x.id,x,here:active===x,done,choices,heroId,tasks,
        lessons:courses[x.id-1].lessons.filter(l=>!onlyDebts||owes(l.id)),owes,force:onlyDebts}))),
      courseNavigation.params().has('story')&&h(boutiqueStory.Open,{id:heroId,variant:'index'}))
  }
  function Chapter({x,here,done,choices,heroId,tasks,lessons,owes,force}){
    const [open,toggle]=React.useState(here)
    const passed=x.ids.every(done),debt=x.ids.filter(owes).length,shown=force||open
    // Passed places are lit. The rest lie in the night until the lamp reaches them.
    const shine=e=>{const box=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--x',e.clientX-box.left+'px');e.currentTarget.style.setProperty('--y',e.clientY-box.top+'px')}
    return h('li',{className:'tr-ch'+(here?' here':'')+(passed?' done':''),style:{'--scene':scene(x.id)}},
      h('button',{type:'button','aria-expanded':shown,onClick:()=>toggle(!open),onPointerMove:passed||here?undefined:shine},
        h('span',{className:'tr-view','aria-hidden':true}),!passed&&!here&&h('span',{className:'tr-lamp','aria-hidden':true}),
        h('i',{'aria-hidden':true},passed?'✓':x.id),
        h('span',{className:'tr-title'},here&&h('small',{className:'tr-spot'},'Ты здесь. ',place(x).place),h('strong',{role:'heading','aria-level':2},x.title),h('small',null,passed?freedom[x.id-1]:x.result),
          debt>0&&h('em',null,'Осталась практика: ',debt)),
        h('span',{className:'tr-time'},x.ids.length,' ',plural(x.ids.length,'урок','урока','уроков'),', ',format(time(x.ids)))),
      shown&&div('tr-inside',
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
      div('co-heading',h('h1',null,'Магазин Амины'),h('p',null,'Здесь видно, что уже работает благодаря тебе.')),
      div('tr-shop',
        div('',h('a',{className:'tr-face',href:'#/shop','data-shut':!store.started},h('span',{className:'co-cover','aria-hidden':true}),
            h('b',null,store.started?'Открыть витрину':'Витрина ещё закрыта. Заглянуть'),h('small',null,store.count,' из ',store.steps.length,' глав готово')),
          h('a',{className:'tr-launch',href:courseLab.href(final.id)},h('b',null,'Запуск магазина'),h('span',null,'Последний урок: ',final.count,' ',plural(final.count,'проверка','проверки','проверок'),' сайта, HTTPS, базы и счётчика посещений. Можно посмотреть заранее.')),
          h(boutiqueStory.Open,{id:heroId,variant:'index'})),
        div('',h('section',{className:'tr-ask'},h('h2',null,'Амина просит'),h('q',null,current.request),h('a',{className:'tr-go',href:lesson(heroId)},'К уроку ',number(heroId))),
          h('h2',null,'Уже работает'),
          h('ul',{className:'tr-works'},...(ready.length?ready.map(s=>h('li',{key:s.id},s.effect)):early?[h('li',{key:0},early)]:[h('li',{key:0,className:'soon'},'Пока ничего. Первое появится после урока 1.')])))),
      div('co-heading',h('h2',null,'Заявки Амины'),h('small',null,'Решено ',solved,' из ',tasks.length)),
      h('p',null,'Сбои магазина в браузере. Найди причину и проверь, что покупатель снова видит витрину.'),
      div('tr-inside',...tasks.map((text,i)=>h('a',{key:i,className:'sp-row',href:'#linux-lab/'+(i+1)},h('span',{className:'co-number'},path.solved(i+1)?'✓':i+1),
        div('co-topic',h('strong',null,text),h('small',null,path.solved(i+1)?'Решена':'Глава '+path.forTicket(i+1).id+', «'+path.forTicket(i+1).title+'»')),icon('right')))),
      div('co-heading',h('h2',null,'Этапы проекта на серверах'),h('a',{className:'lp-link',href:'#/lab?kind=project'},'Сдано ',courseLab.total(stages),' из ',stages.length)),
      div('lp-stages',...stages.map(task=>h(courseLab.Line,{key:task.id,task,filter:true,checks:true}))),
      h('details',{className:'co-notes'},h('summary',null,'Серверы магазина'),h(courseLab.Infrastructure)))
  }
  return {Catalog,Project,Row,started}
}
