// The dashboard reads existing dialogue history and VM receipts. No separate progress store.
function createPracticePlan(React,path,work,{credited,last,href,useReceipt,local}){
  const {createElement:h,Fragment,useRef}=React
  const {chapters,pad,chapterOf}=path
  const meta={
    train:{title:'Тренировки',name:'Тренировка с Асланом',label:'Тренировка на ВМ',action:'К тренировке',success:'Тренировка пройдена',
      note:'Тренируйся с Асланом прямо в уроке. Если разбор уже пройден, отдельно сдавать эту работу не нужно.'},
    exam:{title:'Зачёты',name:'Самостоятельный зачёт',label:'Зачёт на ВМ',action:'Открыть зачёт',success:'Зачёт сдан',
      note:'Выполни задание на своей ВМ и нажми «Проверить работу». После попытки можно разобрать ошибки с Асланом и попробовать снова.'},
    project:{title:'Проект',name:'Этап проекта DAYMAYR',label:'Этап проекта',action:'К проекту',success:'Этап пройден',
      note:'Все этапы входят в один проект DAYMAYR. В каждом проверяется результат работы на виртуальной машине.'}
  }
  const groups=Object.entries(meta).map(([kind,props])=>({kind,...props,tasks:work.filter(t=>t.kind===kind)}))
  const byID=new Map(work.map(t=>[t.id,t]))
  const info=id=>meta[byID.get(id)?.kind]
  const kind=id=>byID.get(id)?.kind
  const finished=id=>credited(id)||(kind(id)==='train'&&Wn.history.some(entry=>entry.id===id))
  const total=list=>list.filter(t=>finished(t.id)).length
  const count=(list)=>total(list)+' из '+list.length
  const url=(filter,chapter)=>'#/lab'+(chapter?'?chapter='+chapter+(filter?'&kind='+filter:''):filter?'?kind='+filter:'')
  const link=(target,text,cls='lp-link')=>h('a',{href:target,className:cls},text)
  const box=(className,...children)=>h('div',{className},...children)
  const icon=(name,size=17)=>strictUI.icon(name,size)
  const forChapter=c=>c.ids.map(id=>byID.get(id)).filter(Boolean)
  const heading=(title,aside)=>box('co-heading',h('h1',null,title),aside)
  function summary(c){
    return groups.flatMap(group=>{
      const list=group.tasks.filter(t=>c.ids.includes(t.id))
      return list.length?[' · '+group.title+' '+count(list)]:[]
    }).join('')
  }
  function ordinal(task){
    const group=groups.find(g=>g.kind===task.kind)
    return group.tasks.indexOf(task)+1+' из '+group.tasks.length
  }
  function Header({section}){
    useReceipt()
    const exams=groups.find(g=>g.kind==='exam').tasks
    return box('ed-top lp-top',
      box('ed-path',icon('book'),link('#/','Linux',''),icon('right',13),h('b',null,section)),
      h('a',{className:'ed-progress',href:url('exam')},count(exams)+' зачётов',
        h('span',{'aria-hidden':true},...exams.map(t=>h('i',{key:t.id,className:credited(t.id)?'done':''})))))
  }
  function Plan(){
    const current=chapterOf(path.nextId()??path.order.at(-1))||chapters[0]
    return h('section',{className:'lp-plan'},
      heading('Практика по главам',link('#/lab','Моя лаборатория →')),
      box('lp-between',h('p',null,'Выбери номер урока, чтобы открыть задание и критерии проверки.'),link('#/courses?tab=work','Поиск по заданиям')),
      h('table',{'aria-label':'Распределение практики по главам Linux'},
        h('thead',null,h('tr',null,h('th',{scope:'col'},'Глава'),...groups.map(g=>h('th',{scope:'col',key:g.kind},link(url(g.kind),g.title+' · '+g.tasks.length),h('span',{className:'lp-cell-name'},g.title+' · '+g.tasks.length))))),
        h('tbody',null,...chapters.map(c=>h('tr',{key:c.id,'data-current':current===c},
          h('th',{scope:'row'},h('a',{href:url(null,c.id)},h('span',null,pad(c.id)),c.title)),
          ...groups.map(g=>{
            const tasks=forChapter(c).filter(t=>t.kind===g.kind)
            return h('td',{key:g.kind,'data-kind':g.kind,'data-empty':!tasks.length},
              h('span',{className:'lp-cell-name','aria-hidden':true},g.title),
              h('div',null,tasks.length?tasks.map(t=>{
                const done=finished(t.id),label='Урок '+pad(t.n)+' · '+t.title+' · '+g.name+(done?' · '+g.success:'')
                return h('a',{href:href(t),key:t.id,title:label,'aria-label':label,'data-done':done},pad(t.n))
              }):'—'))
          }))))),
      box('lp-between lp-foot',link('#/courses','← Программа Linux'),
        box('lp-inline','В тренажёре',link('#/lesson/1','Урок 01'),link('#/lesson/2','Урок 02'))))
  }
  function Diagram({task,manage}){
    return box('lp-rig',
      box('lp-scheme',
        h('div',null,h('i',{className:'lp-pc'}),'Терминал'),
        h('div',null,h('i',{className:'lp-host'}),h('code',null,...task.ids.map(id=>h('span',{key:id},id))))),
      box('lp-between',h('span',null,local?'DAYMAYR Lab':task.ids.length===1?'Локальная ВМ':'Две локальные ВМ'),
        h('button',{type:'button',className:'lp-link',onClick:manage},'Управление',icon('right',14))))
  }
  function Feature({task,manage,complete,chapter}){
    const {id,n}=task,m=info(id),done=finished(id),r=last(id)
    return h('section',{className:'lp-feature','aria-label':'Задание главы'},
      box('lp-focus',box('lp-label',icon(task.kind==='exam'?'exam':task.kind==='project'?'folder':'book'),m.name+' · Урок '+pad(n)),
        h('h2',null,task.title),h('p',null,task.goal),
        box('lp-inline',
          complete?h('a',{className:'lp-primary',href:chapters[chapter] ? url(null,chapter+1):'#/project'},
            chapters[chapter]?'К главе '+(chapter+1):'К моему проекту',icon('go')):
            h('a',{className:'lp-primary',href:href(task)},r&&!r.example?'Продолжить':m.action,icon('go')),
          done?link(href(task),'✓ '+m.success,'lp-link lp-good'):
          id===4?link(href(task)+'&sample=1','Пример проверки'):link('#/lesson/'+id,'Разбор с Асланом'))),
      h(Diagram,{task,manage}))
  }
  function Infrastructure(){
    const {company}=labInventory
    return h('section',{className:'lp-company'},
      h('h2',null,'Инфраструктура · ',company.length,' сервера'),
      ...company.map(({id,role,services})=>h('div',{key:id,className:'lp-server'},
        h('i',{'aria-hidden':true}),
        h('strong',null,role),h('code',null,id),h('small',null,services.join(' · ')))),
      h('p',null,'В уроке 46 почта работает на mail-01. В итоговой сети почта, DNS и Samba находятся на одном сервере net-01.'),
      link('#/lab?project=daymayr','Управление серверами →'))
  }
  function MachineInfo({ids}){
    return box('lp-machines',...ids.map(id=>{
      const vm=labInventory.machines.find(m=>m.id===id)
      return h('div',{key:id},h('code',null,id),h('strong',null,vm.title),h('small',null,
        vm.os==='ubuntu'?'Ubuntu':'Debian',' · ',vm.ram,' ГиБ ОЗУ · Диск ',vm.size,' ГиБ · ',vm.ip))
    }))
  }
  function Line({task,focus,filter,checks}){
    const {id,n,ids,kind}=task,m=info(id),r=last(id),done=finished(id)
    const suffix=({one:'проверка',few:'проверки',many:'проверок'})[new Intl.PluralRules('ru').select(task.count)]
    const status=done?m.success:r&&!r.example?r.passed+' из '+r.total+' · Продолжить':
      checks?task.count+' '+suffix:kind==='exam'?'Можно сдавать':m.action
    return h('a',{href:href(task),className:'lp-line','data-kind':kind,'data-done':done,'aria-current':focus?'step':undefined},
      h('span',{className:'lp-number'},pad(n)),
      box('lp-topic',h('strong',null,task.title),h('small',null,filter?'Глава '+pad(chapterOf(id).id):m.name,' · ',ids.join(' + '))),
      box('lp-state',done&&icon('done',15),status),icon('right',15))
  }
  function Overview({params,DeskFrame,navigate}){
    useReceipt()
    const top=useRef(null),desk=useRef(null)
    const [requested,chooseTask]=React.useState(false)
    const c=chapters.find(c=>c.id===Number(params.get('chapter')))||chapterOf(path.nextId()??path.order.at(-1))||chapters[0]
    const filter=groups.find(g=>g.kind===params.get('kind'))
    const list=forChapter(c)
    const active=list.find(t=>t.id===path.nextId()&&!finished(t.id))||list.find(t=>!finished(t.id))||list.at(-1)
    const rows=filter?filter.tasks:list
    const single=list.length>1&&list.every(t=>t.ids.length===1&&t.ids[0]===active.ids[0])
    function move(ref){ref.current.focus({preventScroll:true});ref.current.scrollIntoView({block:'start'})}
    const project=params.get('project')==='daymayr'
    const intro=!requested&&!params.has('chapter')&&[1,2].includes(path.nextId())
    const taskNumber=project?49:intro?path.nextId():active.n
    const controls=h('section',{className:'lp-controls',ref:desk,tabIndex:-1,'aria-label':'Управление ВМ'},
      box('lp-between',h('h2',null,'Управление ВМ'),!project&&h('button',{type:'button',className:'lp-link',onClick:()=>move(top)},'К заданиям ↑')),
      !local&&h(MachineInfo,{ids:project?work.at(-1).projectIds:active.ids}),
      h(DeskFrame,{key:taskNumber,taskNumber,machine:project?'daymayr':null,onAction:navigate}),h(studioUI.Lab))
    if(project)return h(Fragment,null,heading('Серверы DAYMAYR',link(url('project'),'Все этапы проекта →')),controls)
    const nav=(group)=>h('a',{key:group?.kind||'chapter',href:url(group?.kind,c.id),'aria-current':group===filter?'page':undefined},
      group?group.title:'В главе',group&&h('span',null,group.tasks.length))
    return h('div',{className:'lp-overview',ref:top,tabIndex:-1},
      heading('Моя лаборатория',link('#/courses?tab=plan','Все '+chapters.length+' глав →')),
      !filter&&h(Fragment,null,
        box('lp-between lp-pick',
          h('label',null,icon('ridge',20),h('span',null,'Глава '+pad(c.id)+' · '+c.title),icon('down',15),
            h('select',{'aria-label':'Глава Linux',value:c.id,onChange:e=>{location.hash=url(null,e.target.value)}},
              ...chapters.map(x=>h('option',{key:x.id,value:x.id},'Глава '+pad(x.id)+' · '+x.title)))),
          single&&h('small',null,list.length===2?'Одна ВМ на оба задания':'Одна ВМ на всю главу')),
        h(Feature,{task:active,manage:()=>{chooseTask(true);move(desk)},complete:list.every(t=>finished(t.id)),chapter:c.id})),
      h('nav',{className:'lp-tabs','aria-label':'Форматы практики'},nav(),...groups.map(nav)),
      filter&&box('lp-between lp-explain',h('p',null,filter.note),h('strong',null,count(rows))),
      h('div',{className:'lp-list'},...rows.map(t=>h(Line,{key:t.id,task:t,focus:!filter&&active===t,filter}))),
      box('lp-between lp-foot',
        filter?link(url(null,c.id),'← Вернуться к главе '+pad(c.id)):
        c.id===1?link('#/courses/1','Уроки 01 и 02 проходят в тренажёре без ВМ.'):link(url(null,c.id-1),'← Глава '+(c.id-1)),
        !filter&&chapters[c.id]?link(url(null,c.id+1),'Глава '+(c.id+1)+' →'):link('#/courses?tab=work','Поиск по заданиям →')),
      !filter&&controls)
  }
  return {Header,Plan,Overview,Infrastructure,Line,groups,info,kind,finished,summary,ordinal,url,total}
}
