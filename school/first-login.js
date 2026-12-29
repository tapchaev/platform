function createChapter(React,useAction,profile){
  const h=React.createElement
  const home='/home/student', sites=home+'/sites', project=sites+'/catalog'
  // Prompt, example, help and feedback all refer to the same step.
  const units=[
    {title:'Куда я подключился?',goal:'Узнай, на каком ты сервере, под каким именем и в какой папке.',steps:[
      ['Имя сервера','Саид, привет! Я Аслан. Амина из DAYMAYR Boutique ждёт фото новой коллекции. Они лежат на `photo-server`. Давай сперва проверим, туда ли мы зашли.','hostname','Спросим у самой машины, как её зовут. Набери команду и нажми Enter.','Проверь, как называется сервер'],
      ['Имя пользователя','Есть, `photo-server`! На один сервер могут зайти разные люди, и у каждого свои права. Давай посмотрим, под каким логином ты здесь.','whoami','Вспомни вопрос «Кто я?» по-английски. Три слова, а в команде они пишутся слитно.','Узнай свой логин на сервере','Сервер нашёлся. Теперь проверим логин.'],
      ['Рабочая папка','Твой логин здесь — `student`. Осталось понять, в какой папке мы оказались. Глянь, какой путь покажет терминал. Полный путь начинается с `/`.','pwd','Команда означает print working directory. По-нашему — «покажи, где я сейчас».','Посмотри путь к текущей папке','Логин есть. Осталось узнать путь.'],
      ['Самопроверка','Амина пишет «Ты точно на сервере с фотографиями?» Давай сверимся ещё раз. Какой командой ты узнаешь имя сервера?','hostname','Имя машины по-английски — host name. Соедини эти два слова.','Покажи имя сервера для Амины']
    ]},
    {title:'Папка для сайта',goal:'Подготовь место для каталога DAYMAYR и его фотографий.',steps:[
      ['Содержимое каталога','Саид, Амина выбрала фото для витрины. Ты дома, в `/home/student`. В терминале эту папку можно записать коротко — `~`. Давай глянем, есть ли тут папка `sites`.','ls','Попроси терминал показать, что лежит в этой папке. Ищи в списке `sites`.','Посмотри, что лежит в домашней папке'],
      ['Переход в sites','Вижу `sites`. Зайди в неё. Она прямо здесь, в `/home/student`, поэтому хватит одного имени папки после команды.','cd sites','Команда `cd` меняет рабочую папку. Через пробел напиши, куда идёшь.','Перейди в папку sites','В списке есть sites. Зайдём туда.'],
      ['Создание папки','Мы в `/home/student/sites`. Давай заведём тут папку `catalog` для витрины. Если терминал промолчит, это нормально. Он у нас немногословный.','mkdir catalog','Команда `mkdir` создаёт папку. Её имя идёт после пробела.','Создай папку catalog внутри sites','Мы в sites. Здесь и создадим папку.'],
      ['Проверка пути','Папка `catalog` уже есть, а мы пока в `sites`. Зайди в `catalog` и проверь, куда попал. Вводи по одной команде.','cd catalog','Сначала перейди в папку, потом спроси у терминала полный путь.','Проверь путь к папке catalog','Папка готова. Давай проверим путь.'],
      ['Самостоятельная работа','Теперь твоя очередь. В `catalog` создай папку `images` для снимков. Зайди в неё и выведи полный путь. В конце ждём `/home/student/sites/catalog/images`.','mkdir images','Вспомни, как мы завели папку для витрины. Повтори те же шаги для снимков.','Создай папку images, зайди в неё и проверь путь']
    ]}
  ]
  const initial=id=>({id,step:0,cwd:home,dirs:[home,sites,home+'/documents'],commands:[],log:[]})
  const finished=s=>s.step===units[s.id-1].steps.length
  const short=path=>'~'+path.slice(home.length)
  function resolvePath(base,arg){
    const paths=arg.replace(/^~(?=\/|$)/,home)
    const parts=paths.startsWith('/')?[]:base.split('/').filter(Boolean)
    for(const part of paths.split('/')){
      if(part==='..') parts.pop()
      else if(part && part!=='.') parts.push(part)
    }
    return '/'+parts.join('/')
  }
  // Tell what is wrong with the letters themselves before talking about the task.
  const known=['hostname','whoami','pwd','ls','cd','mkdir']
  const keys=Object.fromEntries(Array.from('йцукенгшщзфывапролдячсмить',(c,i)=>[c,'qwertyuiopasdfghjklzxcvbnm'[i]]))
  function near(a,b){
    if(Math.abs(a.length-b.length)>1||a.length<3)return false
    let i=0,j=0,miss=0
    while(i<a.length&&j<b.length){
      if(a[i]===b[j]){i++;j++;continue}
      if(++miss>1)return a.length===b.length&&[...a].sort().join('')===[...b].sort().join('')
      if(a.length>=b.length)i++
      if(b.length>=a.length)j++
    }
    return miss+(a.length-i)+(b.length-j)<=1
  }
  function slip(command,id){
    const list=id===1?known.slice(0,3):known,[cmd]=command.split(' '),low=cmd.toLowerCase()
    if(/^[$#>~]/.test(command))return 'Знак в начале строки терминал ставит сам. Набери только команду.'
    if(/[а-яё]/i.test(cmd)){
      const latin=Array.from(low,c=>keys[c]||c).join('')
      return list.includes(latin)?'Похоже, включена русская раскладка. Переключи её на английскую и набери ещё раз.':'Команды пишутся латинскими буквами. Переключи раскладку на английскую.'
    }
    if(cmd!==low&&list.includes(low))return 'Почти! Для Linux большие и маленькие буквы разные. Здесь нужны только маленькие.'
    if(!known.includes(cmd)&&list.includes(command.replace(/[ _-]/g,'').toLowerCase()))return 'Почти! Эта команда пишется слитно, одним словом.'
    if(list.some(name=>['cd','mkdir'].includes(name)&&low.startsWith(name)&&low!==name))return 'После команды нужен пробел, а потом путь.'
    if(list.some(name=>name!==cmd&&near(low,name)))return 'Похоже на опечатку. Сверь команду по буквам, она почти верная.'
    return ''
  }
  function attempt(s,raw){
    const command=raw.trim().replace(/\s+/g,' ')
    const [cmd,...args]=command.split(' ')
    const {id,step,cwd,dirs}=s
    if(finished(s))return s
    const display=short(cwd)
    const goal=units[id-1].steps[step][4]
    const wrong=slip(command,id)
    const fail=text=>({...s,error:text})
    if(wrong)return fail(wrong)
    let out='',result='',nextDir=cwd,nextDirs=dirs
    if(['hostname','uname -n','cat /etc/hostname'].includes(command)){out='photo-server';result='host'}
    else if(['whoami','id -un'].includes(command)){out='student';result='user'}
    else if(['pwd','pwd -L','pwd -P'].includes(command)){out=cwd;result='path'}
    else if(id===2 && ['ls','ls .','ls -l','ls -a','ls -la','ls -al','ls ~/','ls ~'].includes(command)){
      const here=command.includes('~')?home:cwd
      const names=dirs.filter(d=>d.slice(0,d.lastIndexOf('/'))===here).map(d=>d.split('/').pop()).sort()
      if(/^ls -(?:a|la|al)$/.test(command)) names.unshift('.','..')
      out=/^ls -.*l/.test(command)?names.map(n=>'drwxr-xr-x  student  '+n).join('\n'):names.join('   ')
      result='list'
    }
    else if(id===2 && ['cd','mkdir'].includes(cmd)){
      if(cmd==='mkdir'&&args[0]==='-p')args.shift()
      if(args.length!==1)return fail('После '+cmd+' поставь пробел и напиши один путь.')
      const dest=resolvePath(cwd,args[0])
      if(cmd==='cd'){
        if(!dirs.includes(dest)&&dirs.some(d=>d.toLowerCase()===dest.toLowerCase()))return fail('Почти! В именах папок большие и маленькие буквы тоже разные. Сверь имя со списком в ls.')
        if((home+'/').startsWith(dest==='/'?dest:dest+'/')&&dest!==home)return fail('Такая папка есть, но она выше, а нам в другую сторону. '+goal+'.')
        if(!dirs.includes(dest))return fail('Не вижу такой папки. Сверь имя со списком в ls. Может, мы её ещё не создали?')
        const target=[null,sites,null,project,project+'/images'][step]
        if(dest!==target)return fail('Сейчас ты в '+cwd+'. '+goal+'.')
        nextDir=dest;result='cd'
      }else{
        const target=step===2?project:step===4?project+'/images':null
        if(dirs.includes(dest))return fail('Эта папка уже есть. Если хочешь зайти в неё, поможет cd.')
        if(dest!==target)return fail('Посмотри ещё раз на имя и путь. '+goal+'.')
        nextDirs=dirs.concat(dest);result='mkdir'
      }
    }else return fail('Тренажёр знает только команды этого урока, такой среди них нет. '+goal+'. Если не выходит, открой подсказку.')
    const ok=id===1?result===['host','user','path','host'][step]:
      [result==='list',nextDir===sites,result==='mkdir',result==='path'&&cwd===project,result==='path'&&cwd===project+'/images'][step]
    const partial=!ok&&(result==='cd'||result==='mkdir')
    const entry={display,command,out}
    const log=s.log.concat(entry).slice(-8)
    if(!ok&&!partial){
      const what={user:'Так ты узнал имя пользователя.',host:'Это имя сервера.',path:'Это путь к текущей папке.',list:'Вот что лежит в папке.'}[result]
      return {...s,log,error:what+' '+goal+'.'}
    }
    // Start the recall exercise with a clean terminal. Replay still uses all saved commands.
    const startRecall=id===1&&step===2&&ok
    return {...s,cwd:nextDir,dirs:nextDirs,commands:s.commands.concat(command),step:step+Number(ok),log:startRecall?[entry]:log,error:'',
      feedback:partial?(result==='cd'?'Ты на месте. Как теперь вывести полный путь?':'Папка готова. Зайди в неё и проверь путь.'):''}
  }
  function replay(id,commands){
    if(!Array.isArray(commands)||commands.length>12||commands.some(c=>typeof c!=='string'||c.length>150))return initial(id)
    // Replay saved sessions from the previous course without changing earned XP.
    const log=id===2?commands.map(cmd=>cmd.replace(/\bportfolio\b/g,'catalog')):commands
    return log.reduce(attempt,initial(id))
  }
  const key='cyborg.linux.first.v1'
  function readBook(){
    try{
      const b=JSON.parse(localStorage.getItem(key))
      if(b&&typeof b==='object'&&!Array.isArray(b))return b
    }catch{}
    return {}
  }
  const book=readBook()
  for(const id of [1,2]){
    const record=book[id]
    if(record?.passed && finished(replay(id,record.passed)))profile.history.push({id,time:record.time})
    else if(record?.passed)delete book[id]
  }
  if(book.last===2)profile.last=2
  function save(id,commands,passed=false,restart=false){
    const recent=readBook(),other=id===1?2:1
    if(recent[other])book[other]=recent[other]
    if(recent[id]?.passed&&finished(replay(id,recent[id].passed)))book[id]=recent[id]
    // A folder, cd and pwd can share one step. Count validated commands on ties.
    const stored=replay(id,recent[id]?.commands),next=replay(id,commands)
    if(!restart&&(stored.step>next.step||stored.step===next.step&&stored.commands.length>next.commands.length))
      commands=stored.commands
    book[id]={...book[id],commands}
    if(passed&&!book[id].passed)Object.assign(book[id],{passed:commands,time:Date.now()})
    book.last=id
    try{localStorage.setItem(key,JSON.stringify(book));return true}catch{return false}
  }
  function DirectoryTree({s}){
    function children(parent){
      const paths=s.dirs.filter(d=>d.slice(0,d.lastIndexOf('/'))===parent).sort()
      return h('ul',null,paths.map(path=>h('li',{key:path},
        h('span',{'data-here':path===s.cwd},path===home?'~':path.split('/').pop(),path===s.cwd?'  ← ты здесь':''),
        children(path))))
    }
    return h('div',{className:'fl-tree','aria-label':'Каталоги на сервере'},children('/home'))
  }
  // Rebuild only completed work from the same accepted commands used by replay().
  // Never put a future solution or a hidden hint into the current terminal.
  function StepHistory({id,commands}){
    const [expanded,setExpanded]=React.useState(false)
    if(!commands.length)return null
    const lines=[]
    if(expanded){
      let state=initial(id)
      const {steps}=units[id-1]
      for(const command of commands){
        const prompt=steps[state.step]?.[1]
        if(!prompt)break
        if(!state.feedback)lines.push(['Аслан',viewSettings.address(prompt)])
        state=attempt(state,command)
        const result=state.log.at(-1)?.out
        lines.push([viewSettings.label(),command+(result?'\n'+result:''),true])
        if(state.feedback)lines.push(['Аслан',state.feedback])
      }
    }
    return h('div',{className:'fl-history'},
      h('button',{type:'button','aria-expanded':expanded,onClick:()=>setExpanded(!expanded)},
        expanded?'Свернуть историю':'История шагов',h('span',{'aria-hidden':true},expanded?'↑':'↓')),
      expanded&&h('div',{tabIndex:0,role:'region','aria-label':'Пройденные шаги и команды'},
        lines.map(([name,value,command],i)=>h('div',{key:i,className:command?'learner':'mentor'},
          h('b',null,name),h(command?'code':'span',null,command?value:value.replaceAll('`',''))))))
  }
  function Page({id}){
    const unit=units[id-1]
    const [action]=useAction()
    const [s,set]=React.useState(()=>replay(id,(readBook()[id]||book[id])?.commands))
    const [hint,show]=React.useState(false)
    const [xp,award]=React.useState(0)
    const [saved,persist]=React.useState(true)
    const [busy,wait]=React.useState(false)
    const field=React.useRef(null),log=React.useRef(null),result=React.useRef(null),justPassed=React.useRef(false)
    const passed=finished(s)
    const recall=s.step===unit.steps.length-1
    const step=unit.steps[s.step]
    const count=unit.steps.length
    React.useEffect(()=>{action({url:'open',id,step:s.step,choices:''})},[id,s.step,action])
    React.useLayoutEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[s])
    // The field disappears with the last command: without this the keyboard starts from the top of the page.
    React.useEffect(()=>{if(passed&&justPassed.current){justPassed.current=false;result.current?.focus()}},[passed])
    async function submit(raw){
      if(busy||!raw.trim())return
      const next=attempt(s,raw)
      if(finished(next)){
        wait(true)
        try{award((await action({url:'complete',id,attempts:next.commands}).unwrap()).xp)}
        catch{set({...s,error:'Не получилось сохранить результат. Попробуй ещё раз, остался один шаг.'});return}
        finally{wait(false)}
      }
      if(next.step!==s.step||next.commands!==s.commands)show(false)
      persist(save(id,next.commands,finished(next)))
      justPassed.current=finished(next)
      set(next)
      // A mistake stays in the field, so one letter can be fixed without retyping.
      if(field.current){if(!next.error)field.current.value='';field.current.focus()}
    }
    function repeat(){
      schoolPath.restart(id)
      set(initial(id));award(0);show(false);persist(save(id,[],false,true))
    }
    const link=(href,text,style)=>h('a',{href,className:style},text)
    const code=text=>h('code',null,text)
    const heading=passed?'Урок пройден':recall?'Самопроверка':step[0]
    const example=passed?null:s.cwd===project+'/images'||(s.step===3&&s.cwd===project)?'pwd':s.step===4&&s.dirs.includes(project+'/images')?'cd images':step[2]
    const box=(...children)=>h('div',{className:'fl-box'},...children)
    return h('section',{className:'fl'},
      h(PilotTop,{id,title:unit.title,step:s.step,count}),
      h('div',{className:'fl-grid'},
        h('div',{className:'fl-instruction'},
          h('div',{className:'fl-label'},passed?'✓ Результат':(recall?'Самостоятельно':'Аслан')+' · шаг '+(s.step+1)+' из '+count),
          h('h2',{'aria-live':'polite',ref:result,tabIndex:-1},heading),
          h('p',null,passed?(id===1?'Можно отвечать Амине «Да, я на photo-server». А если откроешь второй терминал, ты уже знаешь, как проверить, куда попал.':'Есть куда складывать фотографии! Этот путь можно передать Амине, чтобы она сразу нашла нужную папку.'):BE(viewSettings.address(step[1]))),
          passed?(id===2?box(code(s.cwd)):h('div',{className:'fl-results'},
            box('Сервер',code('photo-server')),box('Пользователь',code('student')),box('Папка',code(home)))):
          s.step<3?box(h('span',null,'Введи в терминале'),code(step[2])):null,
          !passed&&h('button',{className:'fl-tip',type:'button','aria-expanded':hint,onClick:()=>show(!hint)},hint?'− Скрыть подсказку':'+ Подсказка'),
          hint&&!passed&&h('p',{className:'fl-help'},BE(step[3]),' ',code(example)),
          passed&&id===2&&h('div',{className:'first-invite'},
            h('b',null,'Аслан'),
            h('p',null,'Ну всё, с терминалом познакомились. Дальше разложим файлы магазина по папкам. Всё так же в браузере. А если захочешь повторить на настоящем сервере, в каждом уроке будет кнопка «На сервере».')),
          passed&&h('div',{className:'fl-actions'},h(studioUI.Next,{id,className:'fl-main'}),
            h('button',{className:'fl-tip',onClick:repeat},'Пройти ещё раз')),
          passed&&h(shopUI.Result,{id}),passed&&h(reviewUI.LessonLink,{id}),
          h(PilotSteps,{names:unit.steps.map(([name],i)=>i===count-1?'Самопроверка':name),step:s.step}),
          h(StepHistory,{id,commands:s.commands,key:recall?'recall':'practice'})),
        h('div',{className:'fl-desk'},
          h('div',{className:'fl-bar'},h('b',null,'student@photo-server'),h('span',null,'тренажёр в браузере')),
          !recall&&h(ascentUI.Signal,{id,s}),
          h('div',{className:'fl-log',ref:log,role:'log','aria-label':'История команд'},
            h('div',{className:'fl-note'},'# '+unit.goal),
            s.log.map((l,i)=>h('div',{key:i,className:'fl-line'},h('span',null,l.display+' $ '),l.command,l.out&&h('pre',null,l.out)))),
          !passed&&h('form',{onSubmit:e=>{e.preventDefault();submit(field.current.value)}},
            h('label',{htmlFor:'fl-in'},short(s.cwd)+' $'),
            h('input',{id:'fl-in',ref:field,placeholder:recall?'Введи команду по памяти':'Введи команду',maxLength:150,autoComplete:'off',spellCheck:false,autoCapitalize:'off','aria-label':'Команда Linux'}),
            h('button',{className:'fl-main',disabled:busy},'Выполнить ↵')),
          h('div',{className:'fl-status','data-error':!!s.error,role:'status'},
            passed?(xp?'✓ Урок засчитан':'✓ Урок уже засчитан. Результат сохранён.'):s.error||s.feedback||(recall?'Попробуй по памяти. Подсказку можно открыть в любой момент.':step[5]?'✓ '+step[5]:'Набери команду и нажми Enter.')),
          id===2&&h(DirectoryTree,{s}),
          h('div',{className:'fl-foot'},saved?'Прогресс этой главы сохраняется в браузере.':'Хранилище недоступно. Прогресс сохранится только до перезагрузки.',
            id===2&&link('#/lesson/1','← К уроку 1')))))
  }
  return {Page,passed:(id,commands)=>finished(replay(id,commands))}
}
