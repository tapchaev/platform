function createCatalog(React,path,icon){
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
    const {id,title}=item,passed=done(id),hasVM=courseLab.supports(id),credit=hasVM&&courseLab.credited(id)
    const state=credit&&!Wn.history.some(entry=>entry.id===id)?'Пройден на ВМ':passed?'Разбор пройден':started(id,choices)?'Разбор начат':'Не начат'
    return h('div',{className:'co-line','data-current':current,'data-id':id},
      h('a',{className:hit?'sp-hit':'sp-row',href:lesson(id),'aria-current':current?'step':undefined},
        h('span',{className:'co-number'},pad(number(id))),
        div('co-topic',h('strong',null,title),h('small',null,state,' · ',format(minutes[id]),' · ',hasVM?courseLab.targets(id).join(' + '):'Симулятор'))),
      hasVM?h('a',{className:'co-status',href:courseLab.href(id),'data-pass':credit,
        'aria-label':'Урок '+number(id)+' · '+(credit?'Практика зачтена':'Открыть практику')+' · '+courseLab.targets(id).join(' и ')},
        h('span',null,credit?'✓ Практика зачтена':passed?'Сдать практику':'Сразу к практике'),icon('right',15)):icon('right',15))
  }
  function Group({item,done,active}){
    const {id,ids,title}=item,n=ids.filter(done).length,labs=ids.filter(courseLab.supports)
    const passed=labs.filter(courseLab.credited).length
    return h('div',{className:'sp-group'},
      h('a',{href:chapter(id),className:'sp-row','data-current':active===item},
        h('span',{className:'co-number'},pad(id)),
        div('co-topic',h('strong',null,title),h('small',null,'Уроки ',n,' из ',ids.length,' · Практика ',passed,' из ',labs.length)),
        h('span',{className:'co-time'},format(time(ids))),icon('right',17)))
  }
  function Catalog({courses,done,choices,active,c,mode,tasks,heroId}){
    const {search:locationQuery}=yn()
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
        h('a',{href:courseNavigation.program(),className:'co-back'},'← Программа'),
        div('co-heading',h('h1',null,c.title),h('small',null,'Глава ',c.id,' из ',chapters.length)),
        div('sp-list',...courses[c.id-1].lessons.map(item=>row(item))),
        c.ticket&&h('a',{href:'#linux-lab/'+c.ticket,className:'sp-case'},icon('folder'),div('co-topic',
          h('strong',null,'Заявки Амины · ',tasks[c.ticket-1]),h('small',null,path.solved(c.ticket)?'Тренажёр · решено':'Тренажёр проекта · без зачёта на ВМ')),icon('right')),
        h('details',{className:'co-notes'},h('summary',null,'Задача главы'),h('p',null,c.request),h('strong',null,'Как проверить результат'),h('p',null,c.result)),
        full&&next&&h('a',{className:'co-back',href:chapter(next.id)},'Дальше · '+next.title+' →'))
    }
    if(courseNavigation.params().get('tab')==='work')return h(courseLab.Directory)
    const search=normalize(query)
    const match=search.match(/^(?:(глава|урок|№)\s*№?\s*)?0*(\d{1,2})$/)
    const all=courses.flatMap(course=>course.lessons)
    const groups=chapters.filter(c=>!search||(match?match[1]!=='урок'&&match[1]!=='№'&&c.id===Number(match[2]):normalize(c.title).includes(search)))
    const exact=l=>normalize(l.title)===search?2:normalize(lessonAliases.get(l.id)||'')===search?1:0
    const hits=!search?[]:all.filter(l=>match?match[1]!=='глава'&&number(l.id)===Number(match[2]):
      courseLab.matches(l.id,search,[l.title,lessonAliases.get(l.id),l.id===26?'Управление пакетами':'',l.id===40?'Управление общими библиотеками.':'',l.command,ox[l.id].project])).sort((a,b)=>exact(b)-exact(a))
    const count=groups.length+hits.length,remaining=order.filter(i=>courseLab.supports(i)&&!courseLab.credited(i)).length
    return div('sp-catalog',
      div('co-heading',h('h1',null,'Программа Linux'),h('small',null,chapters.length,' глав · ',order.length,' уроков')),
      div('co-tools',h('input',{type:'search',name:'q',autoComplete:'off',spellCheck:false,ref:field,
        'aria-label':'Найти урок или главу',placeholder:'Урок, глава, команда…',value:query,onChange:e=>set(e.target.value)}),
        query&&h('button',{type:'button',onClick:()=>{set('');field.current.focus()}},'Сбросить'),
        !query&&h('a',{href:'#/courses?tab=work'+(remaining?'&pending=1':'')},remaining?'Осталась практика · '+remaining:'Практика на ВМ')),
      search&&h('p',{role:'status'},count?'Совпадений · '+count:'Ничего не найдено. Попробуй «Глава 5», «17» или «SSH».'),
      ...hits.map(l=>row(l,true)),...groups.map(group),
      courseNavigation.params().has('story')&&h(boutiqueStory.Open,{id:heroId,variant:'index'}))
  }
  function Project({store,tasks,heroId,solved}){
    return div('co-project',
      div('co-heading',h('h1',null,'Мой проект'),h('small',null,store.count,' из ',store.steps.length,' этапов')),
      div('co-store',h('div',{className:'co-cover','aria-hidden':true}),div('co-topic',h('h2',null,'DAYMAYR Boutique'),
        div('co-tools',h('a',{href:'#/shop'},'Открыть витрину ↗'),h(boutiqueStory.Open,{id:heroId,variant:'index'})))),
      div('co-heading',h('h2',null,'Заявки Амины'),h('small',null,'Решено ',solved,' из ',tasks.length)),
      h('p',null,'Тренажёр для диагностики сбоев. Заявки учитываются отдельно от практики на ВМ.'),
      ...tasks.map((text,i)=>h('a',{key:i,className:'sp-row',href:'#linux-lab/'+(i+1)},h('span',{className:'co-number'},pad(i+1)),
        div('co-topic',h('strong',null,text),h('small',null,'Глава ',path.forTicket(i+1).id,' · ',path.solved(i+1)?'Решено':'Открыть заявку')),icon('right'))))
  }
  return {Catalog,Project,Row,started}
}
