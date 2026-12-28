// Dashboard and lesson chrome use the same route IDs, receipts and study schedule as the course.
function createStrictUI(React,path){
  const h=React.createElement,{order,number,pad,minutes,format,chapterOf}=path
  const div=(className,...children)=>h('div',{className},...children)
  const a=(href,className,...children)=>h('a',{href,className},...children)
  const paths={
    ridge:'m2 19 7-14 5 9 2-4 6 9z M6 13l3-1 2 1 1-2',down:'m6 9 6 6 6-6',
    home:'M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z',
    book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
    server:'M4 3h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2V5q0-2 2-2z M4 14h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2v-3q0-2 2-2z M6 6.5h.3M6 17.5h.3',
    folder:'M2 7q0-3 2-3h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z',
    cards:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    exam:'m12 3 10 5-10 5L2 8zM6 10v6q6 5 12 0v-6m4-2v7',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    right:'m9 6 6 6-6 6',go:'M4 12h16m-7-7 7 7-7 7',up:'M5 19 18 6M6 6h12v12',
    play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
    done:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
    next:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
    tree:'M12 10v4m-8 3v-3h16v3M9 4h6v6H9zM1 17h6v5H1zM17 17h6v5h-6z'
  }
  const icon=(name,size=18)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[name]}))
  const brand=h('svg',{width:31,height:31,viewBox:'0 0 32 32',fill:'currentColor','aria-hidden':true},h('path',{d:'M1 15.9 9 2h15l4.3 7.4h-15l-3.8 6.5 3.8 6.7h15L24 30H9zM15.4 12.5h13l2.5 3.5-2.5 3.7h-13l-2-3.7z'}))
  const title=(id,fallback)=>courseTitles[id]||fallback
  const catalog=createCatalog(React,path,icon)
  function Sidebar({section='home'}){
    const {name}=viewSettings.values()
    const {due}=reviewUI.usePlan()
    const items=[['home','home','Обзор'],['courses','book','Программа'],['lab','server','Лаборатория'],['review','cards','Повторение'],['project','folder','Мой проект']]
    const dest=section==='home'?'':section
    const register='#/register?next='+encodeURIComponent('/'+dest)
    return h('aside',{className:'ed-side'},
      h('a',{href:'#map',className:'ed-brand','aria-label':'Cyborg Obarg, на главную'},brand,'Cyborg Obarg'),
      h('nav',{className:'sp-heading','aria-label':'Разделы курса'},
        ...items.map(([id,glyph,text])=>h('a',{key:id,href:id==='home'?'#/':'#/'+id,
          className:'ed-nav-'+id,'aria-current':section===id?'page':undefined},
          icon(glyph),h('span',null,text),id==='review'&&due.length>0&&h('span',{className:'ed-count'},due.length,h('span',{className:'ed-sr'},' на сегодня'))))),
      div('ed-base',a('#map','ed-tree',icon('tree'),'На главную'),
        h('a',{href:name||section==='register'||section==='profile'?'#/profile':register,className:'ed-profile',
          'aria-label':name?'Открыть профиль · '+name:section==='profile'||section==='register'?'Открыть профиль':'Указать имя',
          'aria-current':section==='profile'?'page':undefined},
          h('span',{className:'ed-avatar','aria-hidden':true},Array.from(name||'У')[0].toUpperCase()),
          div('',h('b',null,name||'Ученик'),h('small',null,name?'Профиль ученика':'Указать имя')),icon('right',14))))
  }
  function Skip(){
    return h('button',{className:'co-skip',type:'button',onClick:()=>document.querySelector('#root .ed-body')?.focus()},'К содержанию')
  }
  function Frame({section,children}){
    return h('section',{className:'sp ed-home co-frame co-'+section},
      h(Skip),h(Sidebar,{section}),
      h('div',{className:'ed-body',tabIndex:-1},
        ['lab','courses','profile','project'].includes(section)&&h(courseLab.Header,{section:({lab:'Лаборатория',courses:'Программа',profile:'Профиль',project:'Мой проект'})[section]}),
        div('ed-content',section==='profile'&&a('#/lab','co-back',icon('server'),'Моя лаборатория →'),children)))
  }
  function Rows({lessons,resume,done,choices,c}){
    return div('ed-table',
      div('ed-tabs',a('#/courses/'+c.id,'','Глава '+c.id+' · '+c.title,icon('right',15))),
      div('ed-lessons',...lessons.map(item=>h(catalog.Row,{key:item.id,item,choices,done,current:item===resume}))))
  }
  function Today(){
    const {due,next}=reviewUI.usePlan()
    if(!due.length)return next?a('#/review','co-today',icon('cards',16),'Следующее повторение · '+new Date(next).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})):null
    const word=({one:'карточка',few:'карточки',many:'карточек'})[new Intl.PluralRules('ru').select(due.length)]
    return a('#/review','co-today',icon('cards',16),'Повторить сегодня · '+due.length+' '+word)
  }
  function Home({lessons,c,heroId,resume,choices,done,n,extra,progress,pace}){
    const id=heroId
    const note=id===1?'Определи имя сервера, пользователя и рабочую папку в терминале Linux.':id===2?'Создай папку для каталога и проверь путь к ней.':courseLab.goal(id)
    const started=catalog.started(id,choices)
    return h('section',{className:'sp ed-home'},
      h(Skip),h(Sidebar,{}),
      h('div',{className:'ed-body',tabIndex:-1},
        div('ed-top',div('ed-path',icon('book',16),'Linux',icon('right',13),h('b',null,'Обзор')),
          a('#/courses','ed-progress',n+' из '+order.length+' уроков',
            h('span',{'aria-hidden':true},...order.map(i=>h('i',{key:i,className:done(i)?'done':i===id?'now':''}))))),
        div('ed-content',
          div('ed-intro',
            div('sp-hero',
              h('h1',null,extra?extra.title:title(id,resume.title)),
              extra?div('ed-meta',extra.tag):div('ed-meta',h('span',null,icon('book',15),'Урок '+number(id)),
                h('span',null,icon('clock',15),format(minutes[id])),h('span',null,h('i'),'Аслан')),
              h('p',null,extra?extra.note:note),
              a(extra?extra.href:'#/lesson/'+id,'sp-cta',extra?extra.cta.replace(' →',''):(started?'Продолжить урок ':'Начать урок ')+number(id),icon('go')),h(Today)),
            progress),
          h(Rows,{key:c.id,c,lessons,resume,done,choices}),
          h(reviewUI.GraduateEntry),
          div('ed-options',pace,a('#/courses?tab=plan','','Практика по главам',icon('right',14))))))
  }
  function LessonLinks(){
    const id=Number($x().id),c=chapterOf(id)
    if(!c)return null
    return h('nav',{className:'ed-links','aria-label':'Материалы урока'},
      a('#/courses/'+c.id,'',icon('book'),'Уроки главы'),a(courseNavigation.review(),'ed-review',icon('cards'),'Повторение'))
  }
  return {Home,LessonLinks,title,Frame,icon,...catalog}
}
