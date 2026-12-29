// The course shell: one trail, five sections, one main action per screen.
// It uses the same route IDs, receipts and study schedule as the course.
function createStrictUI(React,path,freedom,thoughts,{sections,brandMark,developer}){
  const h=React.createElement,{chapters,order,number,pad,format,chapterOf}=path
  const div=(className,...children)=>h('div',{className},...children)
  const a=(href,className,...children)=>h('a',{href,className},...children)
  const section=id=>sections.find(s=>s[0]===id)[3]
  const paths={
    down:'m6 9 6 6 6-6',
    home:'M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z',
    book:section('home'),ridge:section('courses'),server:section('lab'),folder:section('project'),cards:section('review'),
    exam:'m12 3 10 5-10 5L2 8zM6 10v6q6 5 12 0v-6m4-2v7',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    right:'m9 6 6 6-6 6',go:'M4 12h16m-7-7 7 7-7 7',up:'M5 19 18 6M6 6h12v12',
    play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
    done:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
    next:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
    tree:'M12 21v-9m0 4 4-3m-4 1-3-2M7 21h10M12 3a4 4 0 0 1 4 3 4 4 0 0 1 1 7.500H7A4 4 0 0 1 8 6a4 4 0 0 1 4-3Z'
  }
  const icon=(name,size=18)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[name]}))
  const brand=h('svg',{width:28,height:28,viewBox:'0 0 32 32',fill:'currentColor','aria-hidden':true},h('path',{d:brandMark}))
  const title=(id,fallback)=>courseTitles[id]||fallback
  const plural=(n,one,few,many)=>({one,few})[new Intl.PluralRules('ru').select(n)]||many
  const scene=id=>'var(--ridge-'+(id===1?'trailhead':id===2?'bridge':'chapter-'+id)+')'
  const catalog=createCatalog(React,path,icon,{plural,scene,freedom,Thought,developer})
  const Finish=createFinish(React,path,{plural,scene,freedom,thoughts,title})
  // Networks are the second course. The name form belongs to the cabinet.
  const parent={register:'profile',net:'courses'}

  function ThemeButton(){
    const [dark,set]=React.useState(()=>viewSettings.theme()==='dark')
    return h('button',{type:'button',className:'tr-theme','aria-pressed':dark,onClick:()=>{viewSettings.theme(dark?'light':'dark');set(!dark)}},dark?'Включить светлую тему':'Включить тёмную тему')
  }
  function Header({section='home',over}){
    const {name}=viewSettings.values()
    const {today:due}=reviewUI.usePlan()
    const here=parent[section]||section,count=path.mine().text
    const links=(mobile)=>sections.map(([id,href,text,glyph])=>h('a',{key:id,href,'aria-current':here===id?'page':undefined},
      mobile&&h('svg',{width:21,height:21,viewBox:'0 0 24 24','aria-hidden':true},h('path',{d:glyph})),h('span',null,text),id==='review'&&due.length>0&&h('span',{className:'tr-due'},due.length,h('span',{className:'ed-sr'},' на сегодня'))))
    return h(React.Fragment,null,
      h('header',{className:'tr-head'+(over?' tr-over':'')},
        h('a',{href:'#map',className:'tr-logo','aria-label':'CyberObarg, дерево направлений',title:'Дерево направлений'},brand,h('span',null,'CyberObarg')),
        h('nav',{className:'tr-nav','aria-label':'Разделы курса'},...links(false)),
        h('a',{href:'#/profile',className:'tr-me','aria-label':'Личный кабинет, пройдено '+count,'aria-current':here==='profile'?'page':undefined},
          h('span',{className:'tr-ava','aria-hidden':true},Array.from(name||'Я')[0].toUpperCase()),
          h('span',{className:'tr-who'},h('b',null,name||'Кабинет'),h('small',null,count)))),
      h('nav',{className:'tr-tabs','aria-label':'Разделы'},...links(true)))
  }
  function Skip(){
    return h('button',{className:'co-skip',type:'button',onClick:()=>document.querySelector('#root .ed-body')?.focus()},'К содержанию')
  }
  function Frame({section,wide,children}){
    return h('section',{className:'sp ed-home co-frame co-'+section+(wide?' tr-wide':'')},
      h(Skip),h(Header,{section}),
      h('div',{className:'ed-body',tabIndex:-1},div('ed-content',children)))
  }

  /* Учиться. One place, one next step. */
  function Today(){
    const {today:due}=reviewUI.usePlan()
    if(!due.length)return null
    return a('#/review','tr-warm',icon('cards',18),'Повторить '+due.length+' '+plural(due.length,'карточку','карточки','карточек'))
  }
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
        a('#linux-lab/'+c.ticket,'','Заявка Амины'),h('small',null,path.solved(c.ticket)?'Решена':'Сбой чинишь в браузере'))))
  }
  // A quiet moment between chapters: what was gained, seen from the next slope.
  function Freed({c,done}){
    const past=chapters[c.id-2]
    if(!past||!past.ids.every(done)||c.ids.some(done))return null
    return h(Thought,{c:past,gain:true})
  }
  // The painting of the passed place and one thought about the craft.
  function Thought({c,gain}){
    const [name,words]=thoughts[c.id-1]
    return h('section',{className:'tr-thought',style:{'--scene':scene(c.id)},'aria-label':'Мысль на привале'},
      div('',h('small',null,'Глава «'+c.title+'» позади'),h('h2',null,name),h('p',null,words),
        gain&&h('p',{className:'tr-gain'},freedom[c.id-1])))
  }
  function Home({lessons,c,heroId,choices,done,n,extra}){
    const id=heroId,started=!extra&&lessonStarted(id,choices)
    const goal=extra?extra.note:id===1?'Узнаешь, что это за сервер, под каким именем тебя пустили и в какой ты папке.':id===2?'Подготовишь место для фотографий новой коллекции.':courseLab.goal(id)
    const left=lessons.filter(l=>!done(l.id)).length,own=path.mine(),dev=own.dev&&!own.finished&&!extra
    return h('section',{className:'sp ed-home tr-learn'},
      h(Skip),h(Header,{over:true}),
      h('div',{className:'ed-body',tabIndex:-1},
        h('section',{className:'tr-hero',style:{'--scene':scene(c.id)}},
          h('p',{className:'tr-where'},extra?extra.tag:dev?h(React.Fragment,null,'Linux для разработчика, пройдено '+own.text+'. ',a('#/dev','','Весь маршрут'),' ',a('#/level','','Сменить')):'Глава '+c.id+'. '+c.title),
          h('h1',null,extra?extra.title:title(id)),
          h('p',{className:'tr-goal'},goal),
          div('tr-act',a(extra?extra.href:'#/lesson/'+id,'tr-go',extra?extra.cta:lessonCall(id,choices)),
            !extra&&h('span',null,format(path.talk[id])+', прямо в браузере'+(path.talk[id]>=60?'. Можно с привалами, место сохранится':''))),
          h(Today),
          !!extra?.server&&a('#/courses?kind=left','tr-quiet tr-level','Повторить на своём сервере: '+extra.server+' '+plural(extra.server,'задание','задания','заданий')),
          n===0&&!extra&&!started&&!dev&&a('#/level','tr-quiet tr-level','Терминал уже знаком? Выбери свой уровень'),
          n===0&&!extra&&started&&id!==1&&!dev&&a('#/lesson/1','tr-quiet tr-level','Начать с самого начала, с урока 1')),
        h(Stops,{lessons:dev?near(id):lessons,c,heroId:id,done,extra}),
        !dev&&h(Freed,{c,done}),
        !extra&&!dev&&h('section',{className:'tr-why'},h('i',{className:'co-cover','aria-hidden':true}),
          div('',h('p',null,'Глава «'+c.title+'». Амина просит:'),h('q',null,c.request),
            left>0&&h('p',null,'Ответишь ей через '+left+' '+plural(left,'урок','урока','уроков')+'.'),
            n>0&&viewSettings.needsName()&&a('#/register?next=%2F','tr-quiet','Подскажи, как к тебе обращаться'))),
        h('section',{className:'tr-more'},
          a('#/net','',h('b',null,'Второй курс: сети руками'),h('span',null,netUI.total+' уроков с нуля. Видишь, как летят пакеты, собираешь сеть и чинишь её.')),
          a('#linux-lab','',h('b',null,'Заявки Амины'),h('span',null,'Шесть сбоев магазина. Причину находишь и чинишь прямо в браузере.')),
          dev?a('#/courses','',h('b',null,'Полный курс Linux'),h('span',null,'49 уроков по порядку, если захочешь глубже: диски, почта, мониторинг.')):
            a('#/dev','',h('b',null,'Linux для разработчика'),h('span',null,'Уже пишешь код? Короткий маршрут из '+path.dev.length+' уроков: от прав на файлы до запуска сайта.'))),
        h(reviewUI.GraduateEntry)))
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
    const pick=(id,name,text)=>h('a',{key:id,href:'#/',onClick:go(id)},h('small',null,'Урок '+number(id)),h('b',null,name),h('span',null,text))
    return h(Frame,{section:'home'},div('co-heading',h('h1',null,'Откуда начнём?')),
      h('p',{className:'tr-lead'},'Выбери, что ближе. Все уроки открыты, поэтому вернуться назад можно в любой момент.'),
      div('tr-pick',
        pick(1,'Терминал вижу впервые','Начнём с одной команды, это 18 минут.'),
        pick(order[3],'Знаю cd, ls и mkdir','Соберёшь каталог магазина. Если не получится, рядом урок 3 с объяснениями.'),
        h('a',{key:'dev',href:'#/dev'},h('small',null,'Маршрут из '+path.dev.length+' уроков'),h('b',null,'Пишу код, сервер не настраивал'),h('span',null,'Права, пакеты, Nginx, журналы, SSH, копии. В конце свой сайт на своём сервере. Нужны только cd, ls и mkdir.')),
        pick(order[12],'Есть опыт настройки серверов','Глава «'+chapters[3].title+'»: пакеты, службы и Nginx.')))
  }

  /* Кабинет: where you are, the road, results. Settings follow below. */
  function Meter({name,value,max,href}){
    return h('li',null,a(href,'',name),h('b',null,value+' из '+max),h('progress',{value,max,'aria-label':name}))
  }
  // Only the passed places are shown. The next one waits in the dark with its price.
  function Road(){
    const done=path.completedLessons(),passed=chapters.filter(c=>c.ids.every(id=>done.has(id)))
    const [at,look]=React.useState(null)
    const c=at||passed.at(-1),ahead=chapters.find(x=>!passed.includes(x)),left=ahead?ahead.ids.filter(id=>!done.has(id)).length:0
    return h('section',{className:'tr-road','aria-label':'Дорога'},
      h('h2',null,ahead?'Дорога из города':'Вершина. Дальше путь выбираешь ты'),
      h('ol',null,...passed.map(x=>h('li',{key:x.id},h('button',{type:'button','aria-pressed':c===x,onClick:()=>look(x),'aria-label':'Глава '+x.id+'. '+x.title,style:{backgroundImage:scene(x.id)}}))),
        ahead&&h('li',{key:'ahead',className:'tr-ahead'},h('i',{style:{backgroundImage:scene(ahead.id)},'aria-hidden':true}),
          h('span',null,(passed.length?'Следующая картина':'Первая картина')+' откроется через '+left+' '+plural(left,'урок','урока','уроков')+': глава «'+ahead.title+'»'))),
      c&&h('div',{className:'tr-now','aria-live':'polite'},h(Thought,{c,gain:true})))
  }
  function Cabinet({children}){
    shopUI.useRefresh()
    courseLab.useReceipt()
    const {name}=viewSettings.values(),done=path.completedLessons(),{choices}=Ea(e0)
    const next=path.nextId(),own=path.mine()
    return h(React.Fragment,null,
      div('tr-person',h('span',{className:'tr-ava','aria-hidden':true},Array.from(name||'Я')[0].toUpperCase()),
        div('',h('h1',null,name||'Личный кабинет'),h('p',null,[own.dev?'Маршрут разработчика: '+own.text+'. Всего уроков Linux '+done.size+' из '+order.length:'Linux: '+own.text,netUI.count()&&'Сети: '+netUI.count()+' из '+netUI.total].filter(Boolean).join('. '))),
        a(next?'#/lesson/'+next:'#/','tr-go',next?lessonCall(next,choices):'Что дальше')),
      h(Road),
      h('section',{className:'tr-done'},h('h2',null,'Результаты'),h('ul',{className:'tr-results'},
        h(Meter,{name:'Уроки Linux',value:done.size,max:order.length,href:'#/courses'}),
        h(Meter,{name:'Сети руками',value:netUI.count(),max:netUI.total,href:'#/net'})),
        h('details',{className:'co-notes'},h('summary',null,'Работа на сервере и заявки'),h('ul',{className:'tr-results'},
          h(Meter,{name:'Заявки Амины',value:chapters.filter(c=>c.ticket&&path.solved(c.ticket)).length,max:6,href:'#linux-lab'}),
          ...courseLab.groups.map(g=>h(Meter,{key:g.kind,name:(g.kind==='project'?'Этапы проекта':g.title)+' на сервере',value:g.tasks.filter(t=>courseLab.credited(t.id)).length,max:g.tasks.length,href:courseLab.url(g.kind)}))))),
      children)
  }
  const Tempo=()=>h(studioUI.Pace,{done:id=>path.completedLessons().has(id)})
  function LessonLinks(){
    const id=Number($x().id),c=chapterOf(id)
    if(!c)return null
    return h(React.Fragment,null,id===c.ids[0]&&h(netUI.Before,{chapter:c.id}),h(studioUI.More,{key:id,id}),h('nav',{className:'ed-links','aria-label':'Материалы урока'},
      courseLab.info(id)&&a(courseLab.href(id),'ed-train',icon('go'),courseLab.info(id).label+' на сервере'),
      a('#/courses/'+c.id,'',icon('book'),'Уроки главы'),a(courseNavigation.review(),'ed-review',icon('cards'),'Карточки')))
  }
  return {Home,Level,Missing,Cabinet,Tempo,ThemeButton,Courses,Top,LessonLinks,title,Frame,icon,plural,scene,Thought,Finish,...catalog}
}
