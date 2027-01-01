// The course shell: one trail, four sections, one main action per screen.
// It uses the same route IDs, receipts and study schedule as the course.
function chapterOutcome(c,number,freedom){
  const missing=c.ids.filter(id=>!walkthroughDone(id))
  if(!missing.length)return freedom[c.id-1]
  const checked=c.ids.every(id=>Wn.history?.some(h=>h.id===id))?
    (c.ids.length===1?'Самопроверка сдана.':'Самопроверки главы сданы.'):
    (c.ids.length===1?'Урок зачтён.':'Уроки главы зачтены.')
  const next=missing.length===1?'Разбор урока '+number(missing[0])+' можно пройти отдельно.':
    'Остались разборы уроков '+missing.map(number).join(', ')+'.'
  return checked+' '+next
}
function createStrictUI(React,path,freedom,thoughts,{sections,brandMark,developer,freeTasks,lessonGoals}){
  const h=React.createElement,{chapters,order,number,pad,format,chapterOf}=path
  const guest=path.pilot?.free
  const div=(className,...children)=>h('div',{className},...children)
  const a=(href,className,...children)=>h('a',{href,className},...children)
  const section=id=>sections.find(s=>s[0]===id)[3]
  const paths={
    down:'m6 9 6 6 6-6',
    home:'M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z',
    book:section('home'),ridge:section('courses'),server:section('lab'),folder:section('project'),
    exam:'m12 3 10 5-10 5L2 8zM6 10v6q6 5 12 0v-6m4-2v7',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    right:'m9 6 6 6-6 6',go:'M4 12h16m-7-7 7 7-7 7',up:'M5 19 18 6M6 6h12v12',
    play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
    done:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
    next:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
    tree:'M12 21v-9m0 4 4-3m-4 1-3-2M7 21h10M12 3a4 4 0 0 1 4 3 4 4 0 0 1 1 7.500H7A4 4 0 0 1 8 6a4 4 0 0 1 4-3Z'
  }
  const icon=(name,size=18)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[name]}))
  const brand=h('svg',{width:34,height:34,viewBox:'0 0 32 32','aria-hidden':true,dangerouslySetInnerHTML:{__html:brandMark}})
  const title=(id,fallback)=>courseTitles[id]||fallback
  const plural=(n,one,few,many)=>({one,few})[new Intl.PluralRules('ru').select(n)]||many
  const scene=id=>'var(--ridge-'+(id===1?'trailhead':id===2?'bridge':'chapter-'+id)+')'
  const outcome=c=>chapterOutcome(c,number,freedom)
  const catalog=createCatalog(React,path,icon,{plural,scene,outcome,Thought,developer,freeTasks})
  const {Cabinet,Row}=createCabinet(React,path,topicMap,{plural,Thought,freeTasks})
  const Finish=createFinish(React,path,{plural,scene,outcome,thoughts,title})
  // Networks are the second course. The name form and the interview practice belong to the cabinet.
  const parent={register:'profile',review:'profile',net:'courses'}

  // Signed in: the way to the Cabinet and the way out are both here, on every page.
  function Me({name,count,state,here}){
    const box=React.useRef(null),close=()=>{box.current.open=false}
    React.useEffect(()=>{
      const away=e=>{if(!box.current.contains(e.target))close()}
      document.addEventListener('pointerdown',away)
      return ()=>document.removeEventListener('pointerdown',away)
    },[])
    return h('details',{className:'tr-menu',ref:box,onKeyDown:e=>{if(e.key==='Escape'){close();box.current.firstChild.focus()}}},
      h('summary',{className:'tr-me','aria-label':(name||'Аккаунт')+', '+count+' уроков. Меню','data-here':here==='profile'||undefined},
        h('span',{className:'tr-ava','aria-hidden':true,'data-initial':Array.from(name||'Я')[0].toUpperCase()}),
        h('span',{className:'tr-who'},h('b',null,name||'Аккаунт'),' ',h('small',null,count))),
      div('tr-drop',h('p',null,state.now==='limited'?'Сохранение в аккаунт недоступно':state.now==='in'?'Прогресс сохранён в аккаунте':'Нет связи, прогресс ждёт в браузере'),
        h('a',{href:'#/profile',onClick:close},'Мой прогресс'),
        accountUI.checkout&&state.now!=='limited'&&h('a',{href:'/#/order',onClick:close},'Мой заказ'),
        h('a',{href:'#/profile?leave=1',onClick:close},'Выйти')))
  }
  function Header({section='home',over}){
    reviewUI.useRefresh()
    const tabs=React.useRef(null)
    React.useLayoutEffect(()=>{
      const bar=tabs.current
      if(!bar||typeof ResizeObserver==='undefined')return
      // At larger text sizes the fixed tabs may take two rows.
      const size=new ResizeObserver(()=>bar.parentElement?.style.setProperty('--tab-room',bar.offsetHeight+'px'))
      size.observe(bar)
      return ()=>size.disconnect()
    },[])
    const {name}=viewSettings.values()
    const here=parent[section]||section,count='Linux · '+path.mine().text
    const state=accountUI.use(false),inside=['in','late','limited'].includes(state.now)
    const links=(mobile)=>sections.map(([id,href,text,glyph])=>h('a',{key:id,href,'aria-current':here===id?'page':undefined},
      mobile&&h('svg',{width:21,height:21,viewBox:'0 0 24 24','aria-hidden':true},h('path',{d:glyph})),h('span',null,text)))
    return h(React.Fragment,null,
      h('header',{className:'tr-head'+(over?' tr-over':'')},
        h('a',{href:'#start',className:'tr-logo','aria-label':'CyberObarg, на главную'},brand,h('span',null,'CyberObarg')),
        h('nav',{className:'tr-nav','aria-label':'Разделы курса'},...links(false)),
        accountUI.on&&state.now!=='ask'&&!inside&&h('a',{href:accountUI.testers?'#/account?login=1':'#/account',className:'tr-in','aria-current':section==='account'?'page':undefined},'Войти'),
        inside?h(Me,{name,count,state,here}):h('a',{href:'#/profile',className:'tr-me','aria-label':(name||'Мой прогресс')+', '+count+' уроков'+(name?'. Мой прогресс':''),'aria-current':here==='profile'?'page':undefined},
          h('span',{className:'tr-ava','aria-hidden':true,'data-initial':Array.from(name||'Я')[0].toUpperCase()}),
          h('span',{className:'tr-who'},h('b',null,name||'Мой прогресс'),' ',h('small',null,count)))),
      h('nav',{className:'tr-tabs',ref:tabs,'aria-label':'Разделы'},...links(true)))
  }
  function Skip(){
    return h('button',{className:'co-skip',type:'button',onClick:()=>document.querySelector('#root .ed-body')?.focus()},'К содержанию')
  }
  function Frame({section,wide,children}){
    return h('section',{className:'sp ed-home co-frame co-'+section+(wide?' tr-wide':'')},
      h(Skip),h(Header,{section}),h(LabNews),
      h('div',{className:'ed-body',tabIndex:-1},div('ed-content',children)))
  }

  /* Учиться. One place, one next step. */
  function Walker(){
    return h('span',{className:'tr-man','aria-hidden':true})
  }
  // On the shorter road the map shows the nearest stops of that road.
  function near(id){
    const at=Math.min(Math.max(path.dev.indexOf(id)-1,0),path.dev.length-5)
    return path.dev.slice(at,at+5).map(id=>({id}))
  }
  function Stops({lessons,c,heroId,done,extra}){
    return h('section',{className:'tr-steps','aria-label':path.mine().dev?'Ближайшие уроки':'Уроки главы'},
      h('ol',{className:'tr-stops'},...lessons.map(({id})=>{
        const here=id===heroId&&!extra
        return h('li',{key:id,className:here?'here':done(id)?'done':''},here&&h(Walker),
          a('#/lesson/'+id,'',title(id)),
          h('small',null,here?'Ты здесь':done(id)?('Пройден'):format(path.talk[id])))
      }),
      c.ticket&&!path.mine().dev&&h('li',{key:'ticket',className:path.solved(c.ticket)?'done':''},
        a('#linux-lab/'+c.ticket,'','Заявка Амины'),h('small',null,guest?'По приглашению':path.solved(c.ticket)?'Решена':'Сбой чинишь в браузере'))))
  }
  // A quiet moment between chapters: what was gained, seen from the next slope.
  function Freed({c,done}){
    const past=chapters[c.id-2]
    if(!past||!past.ids.every(done)||c.ids.some(done))return null
    return h(Thought,{c:past,gain:true})
  }
  // The painting of the passed place and one thought about the craft.
  function Thought({c,gain}){
    if(!c.ids.every(walkthroughDone))return gain?h('p',{className:'tr-gain'},outcome(c)):null
    const [name,words]=thoughts[c.id-1]
    return h('section',{className:'tr-thought',style:{'--scene':scene(c.id)},'aria-label':'Мысль на привале'},
      div('',h('small',null,'Глава «'+c.title+'» позади'),h('h2',null,name),h('p',null,words),
        gain&&h('p',{className:'tr-gain'},outcome(c))))
  }
  const goal=id=>lessonGoals[id]
  function Home({lessons,c,heroId,choices,done,n,extra}){
    const id=heroId,started=!extra&&lessonStarted(id,choices)
    const aim=extra?extra.note:goal(id)
    const left=lessons.filter(l=>!done(l.id)).length,own=path.mine(),dev=own.dev&&!own.finished&&!extra
    return h('section',{className:'sp ed-home tr-learn'},
      h(Skip),h(Header,{over:true}),
      h('div',{className:'ed-body',tabIndex:-1},
        h('section',{className:'tr-hero',style:{'--scene':scene(c.id)}},
          h('p',{className:'tr-where'},extra?extra.tag:dev?h(React.Fragment,null,'Linux для разработчика, пройдено '+own.text+'. ',a('#/dev','','Весь маршрут'),' ',a('#/level','','Сменить')):'Глава '+c.id+'. '+c.title),
          h('h1',null,extra?extra.title:title(id)),
          h('p',{className:'tr-goal'},aim),
          div('tr-act',a(extra?extra.href:'#/lesson/'+id,'tr-go',extra?extra.cta:lessonCall(id,choices)),
            !extra&&h('span',null,format(path.talk[id])+', прямо в браузере'+(path.talk[id]>=60?'. Можно с привалами, место сохранится':''))),
          guest&&extra?.net&&a('/#/order?next=/lesson/'+order[4],'tr-quiet tr-level','Войти к уроку 5 по Linux'),
          !!extra?.server&&a('#/courses?kind=left','tr-quiet tr-level','Осталось сделать на сервере: '+extra.server+' '+plural(extra.server,'задание','задания','заданий')),
          n===0&&!extra&&!started&&!dev&&a('#/level','tr-quiet tr-level','Терминал уже знаком? Выбери свой уровень'),
          n===0&&!extra&&started&&id!==1&&!dev&&a('#/lesson/1','tr-quiet tr-level','Начать с самого начала, с урока 1')),
        h(LabNews),
        extra?.app?h(appUI.Rows):h(Stops,{lessons:dev?near(id):lessons,c,heroId:id,done,extra}),
        !dev&&!extra?.app&&h(Freed,{c,done}),
        !extra&&!dev&&h('section',{className:'tr-why'},h('i',{className:'co-cover','aria-hidden':true}),
          div('',h('p',null,'Глава «'+c.title+'». Амина просит:'),h('q',null,c.request),
            left>0&&h('p',null,'Ответишь ей через '+left+' '+plural(left,'урок','урока','уроков')+'.'),
            n>0&&viewSettings.needsName()&&a('#/register?next=%2F','tr-quiet','Подскажи, как к тебе обращаться'))),
        !dev&&!extra?.app&&h(FreeModule,{done}),
        h('section',{className:'tr-more'},
          a('#/net','',h('b',null,'Второй курс: сети руками'),h('span',null,guest?'Первые три урока открыты без входа.':netUI.total+' уроков с нуля. Видишь, как летят пакеты, собираешь сеть и чинишь её.')),
          a('#linux-lab','',h('b',null,'Заявки Амины'),h('span',null,guest?'Шесть сбоев магазина доступны по приглашению.':'Шесть сбоев магазина. Причину находишь и чинишь прямо в браузере.')),
          dev?a('#/courses','',h('b',null,'Полный курс Linux'),h('span',null,'49 уроков по порядку, если захочешь глубже: диски, почта, мониторинг.')):
            a('#/dev','',h('b',null,'Linux для разработчика'),h('span',null,guest?'Маршрут из '+path.dev.length+' уроков по приглашению.':'Уже пишешь код? Короткий маршрут из '+path.dev.length+' уроков: от прав на файлы до запуска сайта.'))),
        h(reviewUI.GraduateEntry)))
  }

  // What a beginner gets before anything else, on one line until it is finished.
  function FreeModule({done}){
    const ids=chapters[0].ids,n=ids.filter(done).length+[1,2,3].filter(netUI.passed).length
    if(n===ids.length+3)return null
    return h('section',{className:'tr-free','aria-labelledby':'free-module'},
      div('',h('h2',{id:'free-module'},'Бесплатный модуль'),h('p',null,'Глава 1 и ',a('#/net','','три урока о сетях'),', около двух часов. Пройдено '+n+' из '+(ids.length+3)+'.')),
      div('',h('h3',null,'Четыре задания на пять минут'),h('p',null,...freeTasks.map(([id,name])=>a('#'+id,'',name)))))
  }
  function Courses({at}){
    return h('nav',{className:'tr-switch','aria-label':'Какой курс'},
      ...[['linux','#/courses','С нуля',path.completedLessons().size+' из '+order.length],['dev','#/dev','Я пишу код',path.dev.filter(id=>path.completedLessons().has(id)).length+' из '+path.dev.length],['net','#/net','Сети',netUI.count()+' из '+netUI.total]].map(([id,href,name,count])=>
        h('a',{key:id,href,'aria-current':at===id?'page':undefined},h('b',null,name),h('span',null,count))))
  }

  // The three courses open alike: the place, one phrase, one button.
  function Top({at,scene,name,text,href,go,onClick,note}){
    return h(React.Fragment,null,h(Courses,{at}),
      div('tr-chapter tr-top',h('i',{style:{backgroundImage:scene},'aria-hidden':true}),
        div('',h('h1',null,name),h('p',null,text),div('tr-act',h('a',{className:'tr-go',href,onClick},go),h('span',null,note)))))
  }
  /* An old link or a typo in the address. */
  function Missing(){
    return h(Frame,{section:'missing'},div('co-heading',h('h1',null,'Такой страницы нет')),
      h('p',{className:'tr-lead'},'Ссылка устарела, или в адресе опечатка. С твоим прогрессом всё в порядке.'),
      div('tr-act',a('#/','tr-go','Учиться дальше'),a('#/courses','tr-calm','Весь курс')))
  }
  /* Откуда начать, если опыт уже есть. */
  function Level(){
    const go=id=>e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;path.setPlace(id)}
    function pick(id,name,text){
      const closed=guest&&courseLab.closed(id)
      return h('a',{key:id,href:closed?'/#/order?next=/lesson/'+id:'#/',onClick:closed?undefined:go(id)},
        h('small',null,'Урок '+number(id)+(closed?' · По приглашению':'')),h('b',null,name),h('span',null,text))
    }
    return h(Frame,{section:'home'},div('co-heading',h('h1',null,'Откуда начнём?')),
      h('p',{className:'tr-lead'},guest?'Без входа доступны первые 4 урока Linux и 3 урока по сетям.':'Выбери, что ближе. Все уроки открыты, поэтому вернуться назад можно в любой момент.'),
      div('tr-pick',
        pick(1,'Терминал вижу впервые','Начнём с одной команды, это 18 минут.'),
        pick(order[3],'Знаю cd, ls и mkdir','Соберёшь каталог магазина. Если не получится, рядом урок 3 с объяснениями.'),
        h('a',{key:'dev',href:'#/dev'},h('small',null,'Маршрут из '+path.dev.length+' уроков'+(guest?' · По приглашению':'')),h('b',null,'Пишу код, сервер не настраивал'),h('span',null,'Права, пакеты, Nginx, журналы, SSH, копии. В конце свой сайт на своём сервере. Нужны только cd, ls и mkdir.')),
        pick(order[12],'Есть опыт настройки серверов','Глава «'+chapters[3].title+'»: пакеты, службы и Nginx.')))
  }

  const Tempo=()=>h(studioUI.Pace,{done:id=>path.completedLessons().has(id)})
  function LessonLinks(){
    const id=Number($x().id),c=chapterOf(id)
    if(!c)return null
    return h(React.Fragment,null,id===c.ids[0]&&h(netUI.Before,{chapter:c.id}),h(studioUI.More,{key:id,id}),h('nav',{className:'ed-links','aria-label':'Материалы урока'},
      a('#/courses/'+c.id,'',icon('book'),'Уроки главы')))
  }
  return {Home,Level,Missing,Cabinet,Row,Tempo,Courses,Top,LessonLinks,title,goal,Frame,icon,plural,scene,Thought,Finish,...catalog}
}
