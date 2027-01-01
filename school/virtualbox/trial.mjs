// The trial shares search and receipt validation with the regular course.
// Select complete, read-only sections before serializing any JavaScript.
export function trialLab(file,free,testers=false){
  const ui=file('school/virtualbox/ui.js')
  function at(marker){
    const i=ui.indexOf(marker)
    if(i<0||ui.lastIndexOf(marker)!==i)throw Error('Trial Lab: missing or repeated '+marker)
    return i
  }
  function section(start,end){
    const a=at(start),b=at(end)
    if(a>=b)throw Error('Trial Lab: misplaced '+start)
    return ui.slice(a,b)
  }
  const common=[
    'const limited='+Boolean(free),
    'const pilot='+Boolean(testers),
    section('  const byID=id=>','  const requirements='),
    // In the tester edition the account server owns VM results. Legacy receipts
    // are for the unlinked trial only, even when both share one browser.
    testers?"const changed='daymayr:vm-report',useReceipt=()=>null,passedAt=()=>0,credited=()=>false":[
      section('  const key=id=>','  function saveCredit('),
      section('  function useReceipt(','  const plan=createPracticePlan(')
    ].join('\n'),
    section('  const practiceMode=params=>','  // A direct visit')
  ].join('\n')
  if(/\b(?:fetch|XMLHttpRequest|WebSocket|postMessage|setItem|removeItem|clear|carryUI|location)\b|https?:|iframe/i.test(common))
    throw Error('Trial Lab: unexpected effect in shared code')
  return createCourseLab.toString().replace('/* read-only helpers */',()=>common)
}

function createCourseLab(React,path,work,labCards){
  const {createElement:h,useState,useLayoutEffect}=React
  /* read-only helpers */
  if(limited)work=work.filter(t=>t.id===3||t.id===4)
  const requirements='Терминал имитирует Linux в браузере.'
  const howToLaunch=!pilot?'Подключение к серверу и новая проверка недоступны.':
    limited?'Прочитай задание без входа. Для проверки на ВМ сначала войди в профиль по личному ключу или создай профиль по приглашению.':
    'Для проверки на ВМ свяжи Lab с аккаунтом в разделе «Мой прогресс».'
  const meta={
    train:{title:'Тренировки',name:'Тренировка с Асланом',label:'Тренировка',action:'К тренировке',success:'Тренировка пройдена',what:'Разбери задачу с Асланом и сверься с критериями.'},
    exam:{title:'Зачёты',name:'Самостоятельный зачёт',label:'Зачёт',action:'Задание зачёта',success:'Зачёт сдан',what:'Решение выбираешь сам. В задании перечислены условия зачёта.'},
    project:{title:'Проект',name:'Этап проекта DAYMAYR',label:'Этап проекта',action:'К проекту',success:'Этап пройден',what:'Узнай, как устроены службы магазина DAYMAYR.'}
  }
  const groups=Object.entries(meta).map(([kind,props])=>({kind,...props,tasks:work.filter(t=>t.kind===kind),
    offer:'Открыть задание',why:'Доступны условия и критерии.',proof:'Просмотр задания не даёт зачёт.'}))
  const kind=id=>byID(id)?.kind
  const info=id=>groups.find(g=>g.kind===kind(id))
  const total=list=>list.filter(t=>credited(t.id)).length
  const lesson=id=>'#/lesson/'+id
  const target=id=>byID(id)?href(byID(id)):lesson(id)
  const access=id=>'/#'+checkoutUI.route(target(id).slice(1))
  const url=kind=>'#/courses?kind='+kind
  const closed=id=>limited&&Number.isInteger(id)&&id>4&&path.order.includes(id)
  const locked=(id,asWork=true)=>h(checkoutUI.Locked,{section:'lesson',id,next:'/lesson/'+id+(asWork?'?lab=1':'')})
  const link=(href,text,className='tr-quiet')=>h('a',{href,className},text)
  // The web edition loads homework only when the corresponding lesson opens.
  const homework=id=>byID(id)&&typeof ox!=='undefined'&&ox[id]?.homework
  function duty(id){
    const task=byID(id)
    return task?{label:info(id).label,title:id===4?'Обложка для Амины':homework(id)?.title||task.workTitle||task.title,
      can:true,go:'Открыть задание'}:null
  }
  function Launch({id}){
    const [params]=I_()
    if(!byID(id)||practiceMode(params))return null
    return link(target(id),info(id).action)
  }
  // The dialog stays mounted and only the query changes. The router
  // otherwise leaves mobile readers at the old lesson's scroll position.
  function focusTask(heading){
    if(!heading)return
    heading.focus({preventScroll:true})
    window.scrollTo({top:0,behavior:'instant'})
  }
  function Workspace({id,children}){
    const [params]=I_()
    if(closed(id))return locked(id,practiceMode(params))
    if(!byID(id))return children
    // Keep the dialogue mounted when switching between it and the assignment.
    return h(React.Fragment,null,children,practiceMode(params)&&h('section',{className:'vm-room','aria-label':'Задание'},
      h(Practice,{id})))
  }
  function Practice({id,children}){
    const receipt=useReceipt(id)
    const task=byID(id)
    if(!task)return closed(id)?locked(id):null
    const card=labCards.find(c=>c.lesson===id),{request,inputs}=homework(id)||{}
    const hasData=inputs?.text.length||inputs?.samples.length
    const directions=task.conditions||task.guide?.steps||[]
    // The exported course caps every article at 54vh. Use normal page flow
    // here so mobile readers can scroll straight through the entire rubric.
    const gap='clamp(16px,2.5vw,32px)'
    return h('div',{className:'sp sp-practice sp-brief',style:{gridColumn:'1 / -1',padding:gap}},
      h('div',{style:{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:12}},
        h('div',null,h('small',null,'Урок '+task.no+' · '+info(id).label+(task.ids.length===1?' · '+task.ids[0]:'')),h('h1',{key:id,ref:focusTask,tabIndex:-1},duty(id).title)),
        link(lesson(id),'Вернуться к уроку '+task.no,'sp-cta')),
      h('small',{style:{marginBlock:gap}},requirements,' ',howToLaunch),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,24rem),1fr))',gap}},
        h('div',null,h('h2',null,'Цель задания'),h('p',null,task.goal),
          task.ids.length>1&&h('p',null,'Вверху терминала можно переключаться между ВМ. Нужны '+task.ids.join(' и ')+'.'),
          ...[...inputs?.before||[],...directions].map((line,i)=>h('p',{key:i},line.replace('нажми здесь','в Lab нажми'))),children,
          (hasData||request)&&h('details',{key:id,style:{overflowWrap:'anywhere'}},
            h('summary',{style:{cursor:'pointer',paddingBlock:12,minHeight:44}},hasData?inputs.title||'Что понадобится':'Заявка магазина'),
            ...inputs?.text.map((line,i)=>h('p',{key:'p'+i,style:{whiteSpace:'pre-wrap'}},line))||[],
            ...inputs?.samples.map((sample,i)=>h('pre',{key:'s'+i,style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.55,fontSize:15}},sample))||[],
            request&&h('p',null,request))),
        h('div',null,h('h2',null,'Критерии проверки'),
          h('ol',{style:{paddingInlineStart:'1.4em'}},...Object.entries(card?.checks||{}).map(([key,text])=>
            h('li',{key,style:{marginBlock:6}},text,!receipt?.example&&receipt?.failed?.includes(key)&&h('strong',null,' · Повтори этот пункт')))),
          h('h2',null,pilot?'Попытки и зачёты':'Прежние результаты'),
          !pilot&&h('p',null,credited(id)?info(id).success:kind(id)==='train'?'Результатов пока нет.':'Зачёта пока нет.'),
          !pilot&&receipt&&h('p',null,receipt.example?'Пример проверки · ':'Последняя попытка · ',receipt.passed+' из '+receipt.total),
          pilot&&limited?h('p',null,'Для отправки работы из Lab нужен профиль. ',link(access(id),'Войти или создать профиль')):
          pilot?h('p',null,'В Lab выбери работу №'+task.no+'. Отправленные попытки и зачёты смотри в разделе ',link('#/profile','«Мой прогресс»'),'.'):
            h('p',null,'Если у тебя есть практикум DAYMAYR, найди там «Урок №'+task.no+'». Результат проверки хранится отдельно от курса.'),
          link('#/lab','Мой сервер','sp-text'))))
  }
  function Infrastructure(){
    return h('p',null,howToLaunch,' ',link('#/lab','Мой сервер'))
  }
  function LabRoute(){
    const [params]=I_()
    useReceipt()
    const id=params.get('project')==='daymayr'?path.order.at(-1):Number(params.get('lesson'))
    if(closed(id))return locked(id)
    const task=byID(id)||byID(path.nextId())||work.find(t=>!credited(t.id))||work.at(-1)
    return h(React.Fragment,null,
      h('div',{className:'co-heading srv-head'},h('h1',null,'Мой сервер'),h('p',null,requirements)),
      h('section',{className:'srv-card srv-preview'},
        h('div',{className:'srv-current'},
          h('p',null,howToLaunch),
          task&&h('h2',null,'Урок '+task.no+'. '+task.title),
          task&&h('div',{className:'srv-act'},link(target(task.id),'Открыть задание','tr-go'),link(lesson(task.id),'К уроку'))),
        h('div',{className:'srv-kinds'},
          h('p',{id:'srv-view'},'Только просмотр'),
          h('ul',{className:'srv-list','aria-labelledby':'srv-view'},...groups.filter(g=>g.tasks.length).map(g=>{
            const count=total(g.tasks)
            return h('li',{key:g.kind},link(url(g.kind),g.title),
              count>0&&h('span',null,'Пройдено ранее · '+count+' из '+g.tasks.length))
          })))))
  }
  return {pilot,limited,access,LabRoute,Launch,Workspace,Practice,Infrastructure,groups,kind,info,duty,total,url,href:target,closed,
    useReceipt,changed,passedAt,credited,finished:credited,served:()=>total(work),supports:id=>!!byID(id),
    matches:(id,q,extra=[])=>match(byID(id),q,[...extra,info(id)?.name,info(id)?.title]),
    local:false,canInstall:false,requirements,howToLaunch,instructions:(id,source)=>source,
    Update:()=>null,labNews:()=>howToLaunch}
}
