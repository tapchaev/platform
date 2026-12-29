// The dashboard reads existing dialogue history and VM receipts. No separate progress store.
function createPracticePlan(React,path,work,{credited,last,href,useReceipt,local}){
  const {createElement:h,Fragment,useRef}=React
  const {chapters,pad,chapterOf}=path
  const meta={
    train:{title:'Тренировки',name:'Тренировка с Асланом',label:'Тренировка',action:'К тренировке',success:'Тренировка пройдена',
      what:'Аслан ведёт по шагам, команды перед глазами. Так руки запоминают новое.',proof:'Засчитывается, когда пройден разбор урока или сошлась проверка на сервере.',
      note:'Тренируйся с Асланом прямо в уроке. Если разбор уже пройден, отдельно сдавать эту работу не нужно.'},
    exam:{title:'Зачёты',name:'Самостоятельный зачёт',label:'Зачёт',action:'Открыть зачёт',success:'Зачёт сдан',
      what:'Есть задача и условия, шагов нет. Как решить, выбираешь ты.',proof:'Засчитывается, когда на твоём сервере выполнены все условия.',
      note:'Выполни задание на своей ВМ и нажми «Проверить работу». После попытки можно разобрать ошибки с Асланом и попробовать снова.'},
    project:{title:'Проект',name:'Этап проекта DAYMAYR',label:'Этап проекта',action:'К проекту',success:'Этап пройден',
      what:'Настраиваешь настоящую службу магазина: сайт, почту, телефонию, мониторинг.',proof:'Засчитывается, когда служба на твоём сервере работает как нужно.',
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
  const machine=id=>labInventory.machines.find(m=>m.id===id)
  const system=vm=>vm.os==='ubuntu'?'Ubuntu':'Debian'
  const mac=/^Mac/.test(globalThis.navigator?.platform)
  // Where a typed command goes. The same picture stands on the bench and in the laboratory.
  function Route({ids,live=false}){
    return h('ol',{className:'ssh-route','data-live':live,'aria-label':'Путь команды до сервера'},
      h('li',null,h('i',{className:'lp-pc','aria-hidden':true}),h('b',null,'Терминал в уроке'),h('span',null,'здесь ты печатаешь')),
      h('li',{className:'ssh-wire'},h('b',null,'SSH'),h('span',null,'защищённый канал')),
      h('li',null,h('i',{className:'lp-host','aria-hidden':true}),...ids.map(id=>h('b',{key:id},h('code',null,id))),h('span',null,ids.length>1?'здесь команды выполняются':'здесь команда выполняется')))
  }
  // Nothing is hidden behind the button: this is the command it runs for the student.
  function Ssh({ids,open=false}){
    const vm=machine(ids[0])
    if(!vm)return null
    const key='~/.cyborg-obarg/pilot/vbox/seed/'+vm.id+'/key'
    return h('details',{className:'ssh-how',open},h('summary',null,'Как ты попадаешь на '+vm.id),
      h('p',null,'Сервер обычно стоит далеко: в дата-центре или в другом городе. Инженер не подходит к нему, а заходит по сети через SSH. Команда уходит на сервер, выполняется там, а назад приходит только ответ.'),
      h('p',null,'Здесь всё так же, только сервер работает внутри твоего компьютера. Терминал в уроке набирает за тебя вот эту команду:'),
      h('pre',{className:'ssh-line',tabIndex:0},h('span',null,'ssh'),' ',h('span',null,'-p '+vm.port),' ',h('span',null,'-i '+key),' ',h('span',null,'student'),h('span',null,'@127.0.0.1')),
      h('dl',null,
        ...[['ssh','открыть защищённый канал до другого компьютера'],['-p '+vm.port,'через какой порт войти. У каждой твоей машины он свой'],['-i …/key','твой ключ вместо пароля. Его создала DAYMAYR Lab, он остаётся на твоём компьютере'],
          ['student','под каким именем войти'],['@127.0.0.1','куда идти. Это адрес твоего компьютера, порт '+vm.port+' ведёт внутрь '+vm.id]]
          .flatMap(([word,text])=>[h('dt',{key:word},h('code',null,word)),h('dd',{key:word+'-'},text)])),
      h('p',null,h('b',null,'Зачем терминал прямо в уроке. '),'Чтобы задание и сервер были рядом, а адрес и ключ не приходилось искать. На работе ты набираешь эту команду сам.'),
      h('p',null,h('b',null,'Проверь, что это правда. '),'Запусти '+vm.id+', открой обычный терминал '+(mac?'на своём Mac':'на своём компьютере')+' и вставь команду. Набери ',h('code',null,'hostname'),': сервер ответит ',h('code',null,vm.id),'. Чтобы выйти, набери ',h('code',null,'exit'),'.'),
      vm.os==='install'&&h('p',null,'Пока Linux не установлен, входить по SSH некуда. Систему ставишь в окне VirtualBox, а SSH заработает после установки.'),
      ids.length>1&&h('p',null,'В этом уроке машин две: ',ids.join(' и '),'. Переключатель над терминалом меняет сервер, на который уходят команды. Перед важной командой посмотри на имя в приглашении, например ',h('code',null,'student@'+ids[1]),'.'))
  }
  function Diagram({task,manage}){
    return box('lp-rig',h(Route,{ids:task.ids}),
      box('lp-between',h('span',null,...task.ids.flatMap((id,i)=>{const vm=machine(id);return [i?', ':'',id+': '+system(vm)+', '+vm.ram+' ГиБ памяти']})),
        h('button',{type:'button',className:'lp-link',onClick:manage},'Управление',icon('right',14))))
  }
  // The site cannot tell whether Lab is installed, so it shows the command and what is inside it.
  const site='https://cyberobarg.ru/install',command='curl -fsSL '+site+' | sh'
  const platform=globalThis.navigator?.platform||'',phone=/iPhone|iPad|Android/.test(globalThis.navigator?.userAgent||'')
  const canInstall=!phone&&!/^Win/.test(platform)
  function Install(){
    if(!canInstall)return h('div',{className:'lab-get'},h('p',null,phone?
      'Серверу нужен компьютер. Открой этот урок на своём Mac, там будет команда установки. Разборы и самопроверки проходи прямо здесь.':
      'Для Windows установка одной командой ещё не готова. Разборы и самопроверки проходи в браузере: практика останется в списке.'))
    return h('div',{className:'lab-get'},
      h('p',null,mac?'Нажми ⌘ и пробел, набери «Терминал» и открой его. Вставь команду и нажми Enter:':'Открой терминал, вставь команду и нажми Enter:'),
      h(bx,{value:command}),
      h('details',null,h('summary',null,'Что делает эта команда'),
        h('dl',null,...[['curl',' скачивает маленький скрипт с нашего сайта'],['|','передаёт его следующей программе, не сохраняя на диск'],['sh','выполняет скрипт: он скачивает DAYMAYR Lab, сверяет контрольную сумму и кладёт программу на место']]
          .flatMap(([word,text])=>[h('dt',{key:word},h('code',null,word)),h('dd',{key:word+'-'},text)])),
        h('p',null,'Инженер не запускает чужую команду вслепую: сначала смотрит, что внутри. ',h('a',{href:site,target:'_blank',rel:'noopener noreferrer'},'Прочитать скрипт'),'.'),
        h('p',null,'Lab бесплатная и для установки пароль не просит. Пароль понадобится один раз, когда Lab предложит поставить VirtualBox: в нём работают серверы.'),
        h('p',null,'Удалить программу можно так же, серверы и файлы останутся:'),h(bx,{value:'curl -fsSL '+site+' | sh -s -- --uninstall'})))
  }
  // The two places where a lesson happens, and what each of them counts for.
  function Places(){
    const count=kind=>groups.find(g=>g.kind===kind).tasks.length
    return h('section',{className:'lab-places','aria-label':'Где проходит учёба'},
      h('div',null,h('b',null,'В браузере'),
        h('p',null,'Разбор с Асланом и самопроверка. Сервера здесь нет: тренажёр знает только ответ на одно задание. Ставить ничего не нужно.'),
        h('small',null,'Есть в каждом уроке. Этого хватает, чтобы пройти урок и идти дальше.')),
      h('div',null,h('b',null,'На своём сервере'),
        h('p',null,'Настоящий Linux внутри твоего компьютера. Создаёшь файлы, настраиваешь службы, ошибаешься и чинишь.'),
        h('small',null,'Начинается с урока 3. '+count('exam')+' зачётов и '+count('project')+' этапов проекта сдаются только здесь.')),
      h('p',null,h('b',null,'Когда заняться сервером, решаешь ты. '),'Уроки открыты и без него, а несданное останется в списке. Но запомнить команду и починить сервер — разные умения, и второе появляется только тут.'))
  }
  // What the three kinds of practice are and where each result comes from.
  function Kinds({current,chapter}){
    return h('section',{className:'lp-kinds','aria-label':'Виды практики'},...groups.map(g=>
      h('a',{key:g.kind,href:url(g.kind,chapter),'aria-current':g===current?'page':undefined},
        h('b',null,g.title==='Проект'?'Этапы проекта':g.title),h('span',null,meta[g.kind].what),h('small',null,meta[g.kind].proof),
        h('em',null,'Готово '+count(g.tasks)))))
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
    return h('div',{className:'lp-overview',ref:top,tabIndex:-1},
      heading('Моя лаборатория',h('p',null,'Здесь твои учебные серверы: настоящий Linux, который работает внутри твоего компьютера. На них можно ошибаться. Сам компьютер это не затронет, а сервер вернёшь из снимка.')),
      !filter&&h(Places),
      !filter&&h(Fragment,null,
        box('lp-between lp-pick',
          h('label',null,icon('ridge',20),h('span',null,'Глава '+pad(c.id)+' · '+c.title),icon('down',15),
            h('select',{'aria-label':'Глава Linux',value:c.id,onChange:e=>{location.hash=url(null,e.target.value)}},
              ...chapters.map(x=>h('option',{key:x.id,value:x.id},'Глава '+pad(x.id)+' · '+x.title)))),
          single&&h('small',null,list.length===2?'Одна ВМ на оба задания':'Одна ВМ на всю главу')),
        h(Feature,{task:active,manage:()=>{chooseTask(true);move(desk)},complete:list.every(t=>finished(t.id)),chapter:c.id})),
      !filter&&h(Ssh,{ids:active.ids}),
      !filter&&!local&&h('section',{className:'lab-door'},h('div',null,h('h2',null,'Поставь DAYMAYR Lab'),h('p',null,'Это программа, которая включает твои серверы, открывает терминал и проверяет работу. Она показывает тот же курс, только с кнопками запуска. Ставится один раз.')),h(Install)),
      !filter&&box('lp-proof',h('h2',null,'Три вида практики'),h('p',null,'Программа не читает твои команды и не сверяет их с ответом. Она заходит на сервер и смотрит, что получилось: какие файлы лежат, какие права стоят, отвечает ли служба. Поэтому решить можно по-своему.')),
      h(Kinds,{current:filter,chapter:c.id}),
      filter?h(Fragment,null,link(url(null,c.id),'← Моя лаборатория','co-back'),h('h2',null,filter.kind==='project'?'Все этапы проекта':'Все '+filter.title.toLowerCase())):h('h2',null,'Практика главы «'+c.title+'»'),
      filter&&box('lp-between lp-explain',h('p',null,filter.note),h('strong',null,count(rows))),
      h('div',{className:'lp-list'},...rows.map(t=>h(Line,{key:t.id,task:t,focus:!filter&&active===t,filter}))),
      box('lp-between lp-foot',
        filter?link(url(null,c.id),'← Вернуться к главе '+pad(c.id)):
        c.id===1?link('#/courses/1','Уроки 01 и 02 проходят в тренажёре без ВМ.'):link(url(null,c.id-1),'← Глава '+(c.id-1)),
        link('#/courses?tab=plan','Все главы'),
        !filter&&chapters[c.id]?link(url(null,c.id+1),'Глава '+(c.id+1)+' →'):link('#/courses?tab=work','Поиск по заданиям →')),
      !filter&&controls)
  }
  return {Header,Plan,Overview,Route,Ssh,Install,machine,system,Infrastructure,Line,groups,info,kind,finished,summary,ordinal,url,total}
}
