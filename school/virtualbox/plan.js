// «Мой сервер» and the practice marks read existing dialogue history and VM receipts.
// There is no separate progress store.
function createPracticePlan(React,path,work,{credited,last,href,useReceipt,local}){
  const {createElement:h,Fragment}=React
  const {chapterOf}=path
  const meta={
    train:{title:'Тренировки',name:'Тренировка с Асланом',label:'Тренировка',offer:'Сделать на своём сервере',why:'Те же команды, но на настоящем Linux внутри твоего компьютера.',action:'К тренировке',success:'Тренировка пройдена',
      what:'Аслан ведёт по шагам, команды перед глазами. Так руки запоминают новое.',proof:'Засчитывается, когда на твоём сервере сошлась проверка.',
      note:'Тренируйся с Асланом прямо в уроке. Разбор и работа на сервере считаются отдельно.'},
    exam:{title:'Зачёты',name:'Самостоятельный зачёт',label:'Зачёт',offer:'Сдать зачёт на своём сервере',why:'Задача без подсказок, сервер сам покажет, получилось ли.',action:'Открыть зачёт',success:'Зачёт сдан',
      what:'Есть задача и условия, шагов нет. Как решить, выбираешь ты.',proof:'Засчитывается, когда на твоём сервере выполнены все условия.',
      note:'Выполни задание на своём сервере и нажми «Проверить работу». После попытки можно разобрать ошибки с Асланом и попробовать снова.'},
    project:{title:'Проект',name:'Этап проекта DAYMAYR',label:'Этап проекта',offer:'Сделать на своём сервере',why:'Настраиваешь настоящую службу магазина и проверяешь, что она работает.',action:'К проекту',success:'Этап пройден',
      what:'Настраиваешь настоящую службу магазина: сайт, почту, телефонию, мониторинг.',proof:'Засчитывается, когда служба на твоём сервере работает как нужно.',
      note:'Все этапы входят в один проект DAYMAYR. В каждом проверяется результат на твоём сервере.'}
  }
  const groups=Object.entries(meta).map(([kind,props])=>({kind,...props,tasks:work.filter(t=>t.kind===kind)}))
  const byID=new Map(work.map(t=>[t.id,t]))
  const info=id=>meta[byID.get(id)?.kind]
  const kind=id=>byID.get(id)?.kind
  // The talk and the work on the server are two separate counts.
  const finished=credited
  const total=list=>list.filter(t=>finished(t.id)).length
  // What waits on the server after the talk, in the words of the finish.
  const phrase=server=>{
    const hours=Math.round(server/30)/2
    return server<53?Math.max(1,Math.round(server/15))*15+' минут':hours===1?'около часа':String(hours).replace('.',',')+(hours%1?' часа':' '+strictUI.plural(hours,'час','часа','часов'))
  }
  function duty(id){
    const task=byID.get(id),own=ox[id].homework,server=path.minutes[id]-path.talk[id]
    return {label:info(id).label,title:id===4?'Обложка для Амины':own?.title||task.workTitle||task.title,can:canInstall,phone,
      go:'Сделать на '+(task.ids.length>1?'двух серверах':task.ids[0])+(server>0?' · '+phrase(server):'')}
  }
  const url=kind=>'#/courses?kind='+kind
  const box=(className,...children)=>h('div',{className},...children)
  const icon=(name,size=17)=>strictUI.icon(name,size)
  function ordinal(task){
    const group=groups.find(g=>g.kind===task.kind)
    return group.tasks.indexOf(task)+1+' из '+group.tasks.length
  }
  const machine=id=>labInventory.machines.find(m=>m.id===id)
  const system=vm=>vm.os==='ubuntu'?'Ubuntu':'Debian'
  const mac=/^Mac/.test(globalThis.navigator?.platform)
  // Where a typed command goes. The same picture stands on the bench and in the laboratory.
  function Route({ids,live=false}){
    return h('ol',{className:'ssh-route','data-live':live,'aria-label':'Путь команды до сервера'},
      h('li',null,h('i',{className:'lp-pc','aria-hidden':true}),h('b',null,'Терминал в уроке'),h('span',null,'здесь ты печатаешь')),
      h('li',{className:'ssh-wire'},h('b',null,'SSH'),h('span',null,'защищённый канал')),
      h('li',null,h('i',{className:'lp-host','aria-hidden':true}),...ids.map(id=>h('b',{key:id},h('code',null,id),machine(id)&&h('small',null,machine(id).title))),h('span',null,ids.length>1?'здесь команды выполняются':'здесь команда выполняется')))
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
  // The site cannot tell whether Lab is installed, so it shows the command and what is inside it.
  const site='https://cyberobarg.ru/install',command='curl -fsSL '+site+' | sh'
  const platform=globalThis.navigator?.platform||'',phone=/iPhone|iPad|Android/.test(globalThis.navigator?.userAgent||'')
  const canInstall=!phone&&!/^Win/.test(platform)
  function Install({ids=['linux-01'],to}){
    if(!canInstall)return h('div',{className:'lab-get'},h('p',null,phone?
      'С телефона сервер не запустить, ему нужен компьютер с macOS или Linux. Уроки это не задерживает: они идут прямо здесь.':
      'Для Windows программа с серверами ещё готовится. Уроки это не задерживает: они идут в браузере, а практика останется в курсе.'))
    const known=carryUI.hasLab(),enter=className=>h(carryUI.Enter,{className,to},known?'Открыть в Lab':'Lab уже стоит, открыть')
    const ram=ids.reduce((n,id)=>n+machine(id).ram,0)
    const steps=h(Fragment,null,
      h('p',null,h('b',null,'Что понадобится. '),'8 ГБ на диске и '+ram+' ГБ свободной памяти. В первый раз скачается около 850 МБ. Каждый следующий сервер займёт ещё примерно 3 ГБ.'),
      h('p',null,h('b',null,'Зачем VirtualBox. '),'Внутри этой бесплатной программы живёт сервер. Lab сама предложит её поставить, тогда '+(mac?'macOS':'система')+' один раз спросит пароль.'),
      h('p',null,h('b',null,'Что делает строка. '),'Скачивает Lab с нашего сайта и кладёт '+(mac?'в «Программы»':'в твою домашнюю папку')+'. Настройки не трогает и ничего не отправляет.'),
      h('p',null,mac?'Нажми ⌘ и пробел, набери «Терминал» и открой его. Вставь команду и нажми Enter:':'Открой терминал, вставь команду и нажми Enter:'),
      h(bx,{value:command}),
      box('bench-act',h(Copy,{quiet:known}),!known&&enter('tr-quiet')),
      h('details',null,h('summary',null,'Разобрать команду по словам'),
        h('dl',null,...[['curl',' скачивает маленький скрипт с нашего сайта'],['|','передаёт его следующей программе, не сохраняя на диск'],['sh','выполняет скрипт: он скачивает DAYMAYR Lab, сверяет контрольную сумму и кладёт программу на место']]
          .flatMap(([word,text])=>[h('dt',{key:word},h('code',null,word)),h('dd',{key:word+'-'},text)])),
        h('p',null,'Инженер не запускает чужую команду вслепую: сначала смотрит, что внутри. ',h('a',{href:site,target:'_blank',rel:'noopener noreferrer'},'Прочитать скрипт'),'.'),
        h('p',null,'Удалить программу можно так же, серверы и файлы останутся:'),h(bx,{value:'curl -fsSL '+site+' | sh -s -- --uninstall'})))
    return box('lab-get',known&&box('bench-act',enter('tr-go vm-entry')),
      known?h('details',null,h('summary',null,'Поставить Lab на этот компьютер'),box('lab-steps',steps)):steps)
  }
  function Copy({quiet}){
    const [done,set]=React.useState('')
    async function copy(){
      try{await navigator.clipboard.writeText(command);set('Скопировано, теперь в терминал')}
      catch{set('Не вышло. Выдели строку и скопируй сам')}
    }
    return h('button',{type:'button',className:quiet?'tr-calm':'tr-go vm-entry',onClick:copy,'aria-live':'polite'},done||'Скопировать команду')
  }
  // The site cannot see which Lab the student has, so it names the newest one and shows where to compare.
  // A page packed inside Lab knows the opposite: which one the student has.
  const newest=LAB_RELEASE,labNews=()=>carry.inLab?'у тебя '+newest.version:'на сайте '+newest.version+', твоя видна в окне Lab'
  function Update(){
    const [pressed,press]=React.useState(false)
    const byCommand=h(Fragment,null,
      h('p',null,mac?'Значит, у тебя прежняя Lab: кнопку слышат версии с 0.3.14. Обнови её один раз командой, дальше хватит кнопки. ':'Lab обновляется той же командой, которой ставилась. ',
        mac?'Вставь строку в программу «Терминал» и нажми Enter. Если Lab открыта, команда сама её закроет и откроет новую.':'Закрой окно Lab, вставь строку в терминал и нажми Enter:'),
      h(bx,{value:command}),box('bench-act',h(Copy,{quiet:true})))
    return box('lab-get lab-update',
      !carry.inLab&&h('p',null,'Что нового в '+newest.version+': '+newest.notes.join('. ')+'.'),
      mac&&box('bench-act',h('a',{className:'tr-go',href:'daymayr-lab://update',onClick:()=>press(true)},'Обновить Lab')),
      mac&&h('p',null,'Браузер спросит, открыть ли DAYMAYR Lab. Согласись. Закрывать ничего не нужно: Lab сама скачает новую версию, закроется и откроется снова. Если в уроке открыт терминал, сначала спросит.'),
      h('p',null,'Прогресс, серверы и файлы на них останутся.'),
      // A browser never tells the page that no program answers this link, so the way out opens at once.
      mac?h('details',{open:pressed},h('summary',null,'Ничего не произошло?'),byCommand):byCommand)
  }
  function Infrastructure(){
    const {company}=labInventory
    return h('section',{className:'lp-company'},
      h('h2',null,'Инфраструктура · ',company.length,' сервера'),
      ...company.map(({id,role,services})=>h('div',{key:id,className:'lp-server'},
        h('i',{'aria-hidden':true}),
        h('strong',null,role),h('code',null,id),h('small',null,services.join(' · ')))),
      h('p',null,'В уроке 46 почта работает на mail-01. В итоговой сети почта, DNS и Samba находятся на одном сервере net-01.'),
      h('a',{href:'#/lab?project=daymayr',className:'lp-link'},'Открыть серверы магазина'))
  }
  // Everything a curious student may ask about the machine. Closed until asked.
  function More({ids}){
    const {machines}=labInventory
    const fold=(title,...children)=>h('details',{className:'ssh-how'},h('summary',null,title),...children)
    return h('section',{className:'srv-more','aria-label':'Подробнее о сервере'},h('h2',null,'Подробнее'),
      h(Ssh,{ids}),
      canInstall&&fold('Обновить DAYMAYR Lab',h(Update)),
      fold('Что это за '+(ids.length>1?'машины':'машина'),h('p',null,'Виртуальная машина: отдельный компьютер, который живёт в программе VirtualBox. У неё своя память, свой диск и свой адрес в учебной сети.'),
        h('ul',{className:'srv-list'},...ids.map(id=>{const vm=machine(id);return h('li',{key:id},h('code',null,id),h('b',null,vm.title),h('span',null,system(vm)+', '+vm.ram+' ГиБ памяти, диск '+vm.size+' ГиБ, адрес '+vm.ip))}))),
      fold('Как проверяется работа',h('p',null,'Программа не читает твои команды и не сверяет их с ответом. Она заходит на сервер и смотрит, что получилось: какие файлы лежат, какие права стоят, отвечает ли служба. Поэтому решить можно по-своему.'),
        h('ul',{className:'srv-list'},...groups.map(g=>h('li',{key:g.kind},h('a',{href:url(g.kind)},g.title),h('span',null,g.what+' '+g.proof))))),
      fold('Все '+machines.length+' машины курса',h('p',null,'Создавать их все не нужно. Каждая появляется в своём уроке, и одновременно работает одна или две.'),
        h('ul',{className:'srv-list'},...machines.map(vm=>{
          const lessons=work.filter(t=>t.ids.includes(vm.id))
          return h('li',{key:vm.id},h('code',null,vm.id),h('b',null,vm.title),
            h('span',null,vm.ram+' ГиБ памяти. ',lessons.length>1?'Уроки ':'Урок ',...lessons.flatMap((t,i)=>[i?', ':'',h('a',{key:t.id,href:'#/lab?lesson='+t.id},t.no)])))
        }))),
      h(studioUI.Lab))
  }
  // One state, one button. The rest waits under «Подробнее».
  function Overview({params,DeskFrame,navigate}){
    useReceipt()
    const project=params.get('project')==='daymayr'
    const wanted=byID.get(Number(params.get('lesson'))),next=path.nextId()
    const task=project?work.at(-1):wanted||byID.get(next)||work.find(t=>!finished(t.id))||work.at(-1)
    const ids=project?task.projectIds:task.ids,names=ids.join(' и ')
    const early=!project&&!wanted&&[1,2].includes(next)
    const onward=next&&h('a',{className:'tr-go',href:'#/lesson/'+next},lessonCall(next,Ea(e0).choices))
    const head=box('co-heading srv-head',h('h1',null,project?'Серверы магазина':'Мой сервер'),
      h('p',null,project?'Четыре машины, на которых в конце курса работает весь магазин Амины.':'Настоящий Linux внутри твоего компьютера. На нём можно ошибаться: сам компьютер это не затронет. Разбор объясняет, а здесь ты делаешь сам.'))
    if(early)return h(Fragment,null,head,h('section',{className:'srv-card'},
      h('h2',null,'Сейчас сервер не нужен'),
      h('p',null,'Первые два урока целиком идут в браузере. С третьего урока после разбора ждёт работа на настоящем сервере.'),
      box('srv-act',onward,h('a',{className:'tr-quiet',href:'#/lab?lesson='+work[0].id},'Подготовить сервер заранее'))),h(More,{ids:work[0].ids}))
    const lesson=!project&&h('p',{className:'srv-for'},'Для урока '+task.no+'. ',h('a',{href:href(task)},task.title))
    if(local)return h(Fragment,null,head,lesson,
      h(DeskFrame,{key:task.n+(project?'-project':''),taskNumber:task.n,machine:project?'daymayr':null,onAction:navigate}),h(More,{ids}))
    return h(Fragment,null,head,h('section',{className:'srv-card'},lesson,
      h('h2',null,canInstall?carryUI.hasLab()?'Сервер ждёт в DAYMAYR Lab':'Поставь DAYMAYR Lab, один раз':phone?'Сервер живёт на компьютере':'На Windows сервера пока нет'),
      canInstall&&h('p',null,'Эта программа включает '+names+', открывает к '+(ids.length>1?'ним':'нему')+' терминал и проверяет работу. Сайту самому это делать нельзя.'),
      h(Install,{ids,to:project?'#/lab?project=daymayr':'#/lab?lesson='+task.id}),
      canInstall?carry.partner&&h('p',null,'Прогресс перейдёт в Lab вместе с тобой.'):box('srv-act',onward)),h(More,{ids}))
  }
  return {Overview,Route,Ssh,Install,Update,labNews,canInstall,machine,system,Infrastructure,groups,info,kind,finished,duty,ordinal,url,total}
}
