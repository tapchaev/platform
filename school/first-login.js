function createChapter(React,useAction,profile){
  const h=React.createElement
  const home='/home/student', sites=home+'/sites', project=sites+'/catalog'
  // [name, prompt, example, hint, goal, praise, more]. The accepted commands are stored
  // and replayed, so they never change. `before` is a warm-up in front of the step:
  // a real mistake or a recall. It has a separate bookmark and grades nothing.
  //   {say, type, out, cwd, hint}          a command to type; with a hint it is not shown
  const units=[
    {title:'Куда я подключился?',goal:'Узнай, на каком ты сервере, под каким именем и в какой папке.',steps:[
      ['Имя сервера','Он ответил «такой команды нет». Ничего не сломалось: слова `salam` сервер просто не знает. А свою команду выполнит. Спроси, как его зовут.','hostname','Набери команду маленькими буквами и нажми Enter.','Проверь, как называется сервер','',{before:[
        {name:'Поздоровайся с сервером',say:'Саид, привет! Я Аслан. Амине нужны фото на сайте DAYMAYR. Пока мы в тренажёре. Он покажет, как ответил бы сервер магазина. Набери слово из примера после знака `$` в терминале и нажми Enter.',type:'salam',out:'salam: command not found'}]}],
      ['Имя пользователя','Сервер — компьютер, который отдаёт покупателям страницы магазина. Здесь его зовут `daymayr`. Людей он различает по логину, короткому имени. Спроси «Кто я?», по-английски «Who am I?», одним словом.','whoami','Три английских слова, а в команде они пишутся без пробелов.','Узнай свой логин на сервере','Сервер ответил.'],
      ['Рабочая папка','Осталось понять, где мы. В терминале ты всегда стоишь в какой-то папке, даже если её не видно. Спроси, в какой.','pwd','Команда означает print working directory. По-нашему — «покажи, где я сейчас».','Посмотри путь к текущей папке','',{before:[
        {name:'Одна большая буква',say:'Твой логин здесь `student`. Амина набрала то же самое с телефона, а он сам поставил большую букву. Повтори за ней.',type:'Whoami',out:'Whoami: command not found'},
        {name:'Поправь букву',say:'Для сервера `Whoami` и `whoami` — разные слова. Поправь одну букву.',type:'whoami',out:'student',hint:'Регистр важен. У команды `whoami` первая буква маленькая.'}]}],
      ['Самопроверка','Домашняя папка `/home/student` в начале строки обозначена волной `~`. Амина пишет: «У меня `hosname: command not found`. Сервер сломался?» Исправь опечатку и узнай имя сервера.','hostname','Вспомни название команды. Между `s` и `n` пропала буква.','Помоги Амине узнать имя сервера','']
    ]},
    {title:'Папка для сайта',goal:'Подготовь место для каталога DAYMAYR и его фотографий.',steps:[
      ['Что лежит дома','Амина выбрала фото для витрины, им нужно место. То, что видят покупатели, лежит в папке `sites`. Проверь, есть ли она: `ls` показывает, что лежит в папке.','ls','Попроси терминал показать, что лежит в этой папке. Ищи в списке `sites`.','Посмотри, что лежит в домашней папке'],
      ['Переход в sites','Отказ: «нет такого файла или папки». Она есть, но зовут её немного иначе. Сверь имя с деревом папок и зайди правильно.','cd sites','Для Linux `Sites` и `sites` — разные имена. В списке папка написана с маленькой буквы.','Перейди в папку sites','',{own:true,before:[
        {name:'Зайди в Sites',say:'Папка `sites` есть. Заходит в папку `cd`, имя пишут через пробел. Амина просит: «Зайди в Sites». Сделай именно так.',type:'cd Sites',out:'-bash: cd: Sites: No such file or directory'}]}],
      ['Создание папки','Ты в `sites`. Linux различает большие и маленькие буквы. Папки создаёт `mkdir`. Создай `catalog`.','mkdir catalog','Команда `mkdir` создаёт папку. Её имя идёт после пробела.','Создай папку catalog внутри sites',''],
      ['Проверка пути','Папка есть, но ты всё ещё в `sites`: `mkdir` внутрь не переносит. Перейди в новую папку `catalog`.','cd catalog','Сначала перейди в папку, потом спроси у терминала полный путь.','Проверь путь к папке catalog','',{before:[
        {name:'Проверь, появилась ли она',say:'При успехе `mkdir` обычно молчит. Убедись, что папка появилась. Посмотри, что теперь лежит рядом.',type:'ls',out:'catalog',hint:'Две буквы, от слова list.'}]}],
      ['Самостоятельная работа','Амина пишет: «Снимков будет сорок, пусть лежат отдельно». Создай для них папку `images` внутри `catalog`.','mkdir images','Вспомни, как мы завели папку для витрины. Повтори те же шаги для снимков.','Создай папку images, зайди в неё и проверь путь','',{before:[
        {name:'Дорога назад',say:'Вот весь путь от самого верха. Теперь дорога назад: две точки значат «на уровень выше». Набери и смотри, куда переедет отметка «ты здесь».',type:'cd ..',out:'',cwd:sites},
        {name:'Вернись к витрине',say:'Снова `sites`. Вернись в `catalog`, там ещё есть дело.',type:'cd catalog',out:'',cwd:project,hint:'Папку меняет `cd`. После пробела имя: `catalog`.'}]}]
    ]}
  ]
  // What the terminal itself says to a command it cannot run.
  function refusal(command,cwd,dirs){
    const [cmd,arg,extra]=command.split(' ')
    if(cmd==='who')return ''
    if(!['hostname','whoami','pwd','ls','cd','mkdir','uname','id','cat'].includes(cmd))return /^[a-z0-9_-]+$/i.test(cmd)?cmd+': command not found':''
    if(!arg||extra)return ''
    const dest=resolvePath(cwd,arg,dirs),known=dirs.includes(dest)
    if(cmd==='cd'&&!known&&dest!=='/'&&dest!=='/home')return '-bash: cd: '+arg+': No such file or directory'
    return cmd==='mkdir'&&known?'mkdir: cannot create directory ‘'+arg+'’: File exists':''
  }
  const initial=id=>({id,step:0,cwd:home,dirs:[home,sites,home+'/documents'],commands:[],log:[]})
  const finished=s=>s.step===units[s.id-1].steps.length
  const short=path=>'student@daymayr:~'+path.slice(home.length)
  function resolvePath(base,arg,dirs,parents=false){
    const paths=arg.replace(/^~(?=\/|$)/,home).replace(/^(["'])([^'"]+)\1$/,'$2')
    if(/["']/.test(paths))return null
    const parts=paths.startsWith('/')?[]:base.split('/').filter(Boolean)
    const route=paths.split('/').filter(Boolean)
    for(const [i,part] of route.entries()){
      if(part==='..') parts.pop()
      else if(part!=='.') parts.push(part)
      const location='/'+parts.join('/')
      // Outside the lesson we cannot say whether a path exists.
      if(!['/','/home',home].includes(location)&&!location.startsWith(home+'/'))return undefined
      if(i<route.length-1&&!['/','/home',...dirs].includes(location)){
        if(!parents||route.slice(i+1).some(part=>part!=='.'))return null
      }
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
    if(id===2&&/^[1Ii]s$/.test(cmd))return 'В команде `ls` первая буква — строчная латинская `l`, как в слове list. Проверь её.'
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
    const record=out=>s.log.concat({display,command,out}).slice(-8)
    const observe=out=>({...s,log:record(out),error:''})
    const fail=(text,said=id===2||!known.includes(cmd)?refusal(command,cwd,dirs):'')=>
      ({...s,error:text,log:said?record(said):s.log})
    const outside=()=>fail('В этом тренажёре доступна только домашняя папка и то, что внутри неё. '+goal+'.','')
    if(wrong){
      const next=fail(wrong)
      if(id===1&&step<2&&command==='Whoami')next.typoAt=step
      return next
    }
    if(id===2&&args.some(arg=>/["']/.test(arg)&&!/^(["'])[^"']+\1$/.test(arg)))return fail('Проверь кавычки вокруг имени. Нужна пара одинаковых кавычек.','')
    let out='',result='',nextDir=cwd,nextDirs=dirs
    if(['hostname','uname -n','cat /etc/hostname'].includes(command)){out='daymayr';result='host'}
    else if(['whoami','id -un'].includes(command)){out='student';result='user'}
    else if(['pwd','pwd -L','pwd -P'].includes(command)){out=cwd;result='path'}
    else if(id===2 && cmd==='ls'){
      const flags=/^-(?:a|l|la|al|1)$/.test(args[0])?args.shift():''
      if(args.length>1||args[0]?.startsWith('-'))return fail('Здесь можно посмотреть одну папку. Набери `ls` или добавь путь после пробела.')
      const here=resolvePath(cwd,args[0]||'.',dirs)
      if(here===undefined||here==='/'||here==='/home')return outside()
      if(!dirs.includes(here))return fail('Такой папки в тренажёре нет. Сверь путь с деревом папок.',
        "ls: cannot access '"+args[0]+"': No such file or directory")
      const children=dir=>dirs.filter(d=>d.slice(0,d.lastIndexOf('/'))===dir)
      const names=children(here).map(d=>d.split('/').pop()).sort()
      if(flags.includes('a')) names.unshift('.','..')
      out=flags.includes('l')?['total '+4*names.length,...names.map(name=>{
        const dir=resolvePath(here,name,dirs),links=2+children(dir).length
        const admin=dir==='/home'
        return (admin?'drwxr-xr-x ':'drwxrwxr-x ')+links+(admin?' root root ':' student student ')+'4096 Oct 19 17:05 '+name
      })].join('\n'):names.join(flags==='-1'?'\n':'  ')
      // Checking the result is useful even between mkdir, cd and pwd.
      if(step>0)return observe(out)
      result=here===home?'homeList':'list'
    }
    else if(id===2 && ['cd','mkdir'].includes(cmd)){
      const parents=cmd==='mkdir'&&args[0]==='-p'
      if(parents)args.shift()
      if(args.length!==1)return fail('После '+cmd+' поставь пробел и напиши один путь.')
      if(args[0].startsWith('-'))return fail('Этот вариант в тренажёре не выполняется. Укажи только путь.', '')
      const dest=resolvePath(cwd,args[0],dirs,parents)
      if(dest===undefined||cmd==='mkdir'&&(dest==='/'||dest==='/home'))return outside()
      if(!dest&&parents)return fail('Тренажёр остановил создание вложенных папок. Проверь путь. '+goal+'.')
      if(!dest&&cmd==='mkdir'&&cwd===project&&args[0]==='catalog/images')return fail('Ты уже в `catalog`. Если повторить имя, Linux будет искать ещё одну папку catalog внутри. Оставь после команды только имя новой папки.',
        'mkdir: cannot create directory ‘catalog/images’: No such file or directory')
      if(!dest&&cmd==='mkdir')return fail('В пути не хватает родительской папки. Проверь имена до последней черты.',
        'mkdir: cannot create directory ‘'+args[0]+'’: No such file or directory')
      if(!dest)return fail('Одной из папок в пути нет. Проверь каждое имя до `/`.')
      if(cmd==='cd'){
        if(dest===cwd)return observe('')
        if(!dirs.includes(dest)&&dirs.some(d=>d.toLowerCase()===dest.toLowerCase()))return fail('Почти! В именах папок большие и маленькие буквы тоже разные. Сверь имя со списком в ls.')
        if((home+'/').startsWith(dest==='/'?dest:dest+'/')&&dest!==home)return fail('Такая папка есть, но она выше, а нам в другую сторону. '+goal+'.')
        if(!dirs.includes(dest))return fail('Нет такой папки. Сверь имя со списком в ls. Может, мы её ещё не создали?')
        const target=[null,sites,null,project,project+'/images'][step]
        if(dest!==target)return fail('Тренажёр остановил переход. Ты по-прежнему в '+cwd+'. '+goal+'.')
        nextDir=dest;result='cd'
      }else{
        const target=step===2?project:step===4?project+'/images':null
        if(dirs.includes(dest))return parents?observe(''):fail('Эта папка уже есть. Если хочешь зайти в неё, поможет cd.')
        if(dest!==target)return fail('Тренажёр остановил создание. В Linux по этому пути появилась бы другая папка. '+goal+'.')
        nextDirs=dirs.concat(dest);result='mkdir'
      }
    }else return fail('Тренажёр знает только команды этого урока, такой среди них нет. '+goal+'. Если не выходит, открой подсказку.')
    const ok=id===1?result===['host','user','path','host'][step]:
      [result==='homeList',nextDir===sites,result==='mkdir',result==='path'&&cwd===project,result==='path'&&cwd===project+'/images'][step]
    const partial=!ok&&(result==='cd'||result==='mkdir')
    const entry={display,command,out}
    const log=s.log.concat(entry).slice(-8)
    if(!ok&&!partial){
      const what={user:'Так ты узнал имя пользователя.',host:'Это имя сервера.',path:'Это путь к текущей папке.',homeList:'Это домашняя папка.',list:'Ты посмотрел другую папку.'}[result]
      return {...s,log,error:what+' '+goal+'.'}
    }
    // Start the recall exercise with a clean terminal. Replay still uses all saved commands.
    const startRecall=id===1&&step===2&&ok
    // A real correction already teaches the two actions in the next warm-up.
    const warm=id===1&&step===1&&command==='whoami'&&s.typoAt!=null?['Whoami','whoami']:[]
    return {...s,warm,cwd:nextDir,dirs:nextDirs,commands:s.commands.concat(command),step:step+Number(ok),log:startRecall?[entry]:log,error:'',
      feedback:partial?(result==='cd'?'Мы на месте. Покажи полный путь, чтобы сверить адрес.':'Папка готова. Зайди в неё.'):''}
  }
  function replay(id,commands){
    if(!Array.isArray(commands)||commands.length>12||commands.some(c=>typeof c!=='string'||c.length>150))return initial(id)
    // Replay saved sessions from the previous course without changing earned XP.
    const log=id===2?commands.map(cmd=>cmd.replace(/\bportfolio\b/g,'catalog')):commands
    // An early Whoami can come between the greeting and the server name.
    return log.reduce((s,cmd)=>id===1&&cmd==='salam'&&!s.step?warmup(s,cmd)||s:attempt(s,cmd),initial(id))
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
  function warmup(s,typed){
    const previous=s.warm||[]
    const now=units[s.id-1].steps[s.step]?.[6]?.before?.[previous.length]
    if(!now||s.feedback||typeof typed!=='string'||typed.length>150)return
    let out=now.out
    if(now.type==='ls'){
      const result=attempt(s,typed),row=result.log.at(-1)
      if(result.error||row?.command!==typed||!/^ls(?: |$)/.test(typed)||!/\bcatalog\b/.test(row.out))return
      out=row.out
    }else if(now.cwd){
      if(!typed.startsWith('cd ')||resolvePath(s.cwd,typed.slice(3),s.dirs)!==now.cwd)return
    }else if(typed!==now.type)return
    return {...s,cwd:now.cwd||s.cwd,warm:previous.concat(typed),error:'',
      log:s.log.concat({display:short(s.cwd),command:typed,out}).slice(-8)}
  }
  function resume(id,saved=readBook()[id]||book[id]){
    let s=replay(id,saved?.commands)
    if(Array.isArray(saved?.warm))for(const typed of saved.warm.slice(0,2)){
      const next=warmup(s,typed)
      if(!next)break
      s=next
    }
    return s
  }
  // Use the same position for the screen, other tabs and imported bookmarks.
  function position(s){
    const warm=s.warm?.length||0
    return s.id===1?[0,2,3,6,7][s.step]+warm:
      [0,1,3,4,7,12][s.step]+(s.feedback?(s.step===3?2:s.cwd===project?3:4):warm)
  }
  function save(next,restart=false){
    let {commands,warm=[]}=next
    const {id}=next,recent=readBook(),other=id===1?2:1
    if(recent[other])book[other]=recent[other]
    if(recent[id]?.passed&&finished(replay(id,recent[id].passed)))book[id]=recent[id]
    if(!restart&&recent[id]&&position(resume(id,recent[id]))>position(next)){
      commands=recent[id].commands
      warm=recent[id]?.warm||[]
    }else if(id===1&&next.typoAt!=null&&next.step<=2){
      // Only the local replay needs the early mistake. Keep graded commands intact.
      commands=commands.slice()
      commands.splice(next.typoAt,0,'Whoami')
      if(!next.step)commands.unshift(...warm)
      if(!next.step||next.commands[1]==='whoami')warm=[]
    }
    book[id]={...book[id],commands,warm}
    if(finished(next)&&!book[id].passed)Object.assign(book[id],{passed:next.commands,time:Date.now()})
    book.last=id
    try{localStorage.setItem(key,JSON.stringify(book));return true}catch{return false}
  }
  // What is already known about the server, and later the folders on it.
  function View({s,warm}){
    if(s.id===2){
      const files=dirs=>Object.fromEntries(dirs.map(d=>[d,null])),old=s.commands.at(-1)?.startsWith('mkdir')&&!warm?s.dirs.slice(0,-1):s.dirs
      const ready=s.dirs.includes(project+'/images')
      return h(PlayWindow,{place:'Файлы в тренажёре',note:ready?'Место для фото готово':s.dirs.includes(project)?'Есть папка для витрины':'Сорока снимкам нужно место',ok:ready},
        h(PlayFolders,{files:files(s.dirs),old:files(old),cwd:s.cwd}))
    }
    const known=[s.step>0,s.step>1,s.step>2]
    const card=(name,value,i)=>h('div',{'data-known':known[i]},name,h('strong',null,known[i]?value:'?'))
    return h(PlayWindow,{place:'Сервер в тренажёре',note:known[2]?'Всё сходится':known[0]?'Узнаём дальше':'Пока неизвестно',ok:known[2]},
      h('div',{className:'sc-who'},card('Сервер','daymayr',0),card('Твой логин','student',1),card('Папка','/home/student',2),
        h('p',null,known[2]?h(React.Fragment,null,'В начале строки то же самое: ',h('code',null,'student@daymayr:~$')):'')))
  }
  const notes={
    1:'Амине можно ответить «Сервер цел, в команде не хватало буквы». В следующем уроке потренируемся создавать папки. Устанавливать ничего не нужно.',
    2:'Папка для фотографий готова. Урок 3 начнём с нового примера в тренажёре. Соберём витрину, а потом подготовим склад на отдельном сервере с Linux. Вот для него понадобятся Lab и VirtualBox.'
  }
  function Page({id}){
    const unit=units[id-1]
    const [action]=useAction()
    const [s,set]=React.useState(()=>resume(id))
    const [hint,show]=React.useState(0),misses=React.useRef(0)
    function retry(){
      misses.current++
      if(misses.current>=2)show(n=>Math.max(n,misses.current>=4?2:1))
    }
    function clearHelp(){show(0);misses.current=0}
    const [saved,persist]=React.useState(true)
    const [busy,wait]=React.useState(false)
    const warm=s.warm?.length||0
    const field=React.useRef(null),[fresh,cheer]=React.useState(0)
    React.useLayoutEffect(()=>{
      const repair=s.warm?.at(-1)
      if(!field.current||!['Whoami','cd Sites'].includes(repair))return
      field.current.value=repair
      const index=repair.search(/[A-Z]/)
      field.current.setSelectionRange(index,index+1)
    },[s.warm])
    const passed=finished(s)
    const step=unit.steps[s.step]
    // The durable profile still stores the old milestones. The road follows each action.
    const count=id===1?7:12
    const index=position(s)
    // The warm-up of a step begun earlier is already behind.
    const now=!passed&&!s.feedback&&step[6]?.before?.[warm]||null,secret=now?.hint
    const recall=s.step===unit.steps.length-1&&!now
    React.useEffect(()=>{action({url:'open',id,step:s.step,choices:''})},[id,s.step,action])
    React.useEffect(()=>{if(!fresh)return;const t=setTimeout(()=>cheer(0),1100);return ()=>clearTimeout(t)},[fresh])
    async function submit(raw){
      if(busy)return
      if(!raw.trim()){set({...s,error:'Строка пустая. Набери команду из задания и нажми Enter.'});field.current?.focus();return}
      const typed=raw.trim().replace(/\s+/g,' ')
      if(now){
        const next=warmup(s,typed)
        if(next){
          persist(save(next))
          set(next);clearHelp();cheer(Date.now())
          if(field.current)field.current.value=''
        }else{
          retry()
          set({...s,error:slip(typed,id)||(secret?'Проверь, что получилось. Если не вспоминается, открой подсказку.':'Сейчас повторяем пример. Набери «'+now.type+'».')})
          if(field.current)field.current.value=raw
        }
        field.current?.focus()
        return
      }
      const next=attempt(s,raw)
      if(finished(next)){
        wait(true)
        try{await action({url:'complete',id,attempts:next.commands}).unwrap()}
        catch{set({...s,error:'Не получилось сохранить результат. Попробуй ещё раз, остался один шаг.'});return}
        finally{wait(false)}
      }
      if(next.commands!==s.commands){clearHelp();cheer(Date.now())}else if(next.error)retry()
      persist(save(next))
      set(next)
      // A mistake stays in the field, so one letter can be fixed without retyping.
      if(field.current){field.current.value=next.error?raw:'';field.current.focus()}
    }
    function repeat(){
      schoolPath.restart(id)
      const start=initial(id)
      set(start);clearHelp();persist(save(start,true))
    }
    if(passed)return h(React.Fragment,null,h(studioUI.LessonHeader,{id}),h(strictUI.Finish,{id,again:repeat,
      proof:id===1?['hostname → daymayr']:['mkdir images','cd images','pwd → '+project+'/images'],note:notes[id]}))
    const example=s.cwd===project+'/images'||(s.step===3&&s.cwd===project)?'pwd':s.step===4&&s.dirs.includes(project+'/images')?'cd images':step[2]
    const shown=hint===2?(now?.type||example):now?!secret&&now.type:s.step<3&&!step[6]?.own&&!s.feedback&&step[2]
    const parts={hostname:[['hostname','имя сервера']],whoami:[['whoami','под каким именем я работаю (who am I)']],pwd:[['pwd','полный путь к текущей папке (print working directory)']],ls:[['ls','список файлов и папок (от английского list)']],
      'cd Sites':[['cd','перейти в папку'],['Sites','имя из сообщения Амины']],'cd ..':[['cd','сменить папку'],['..','на один уровень выше']],'mkdir catalog':[['mkdir','создать папку'],['catalog','имя новой папки']]}
    const tip=now?.hint||(s.feedback?(example==='pwd'?'Вспомни три буквы от print working directory.':'Переход в папку начинается с `cd`.'):step[3])
    const past=unit.steps.slice(0,s.step).map(([name,text,cmd])=>[name+'.',text+' `'+cmd+'`'])
    return h(PlayScreen,{id,title:unit.title,step:index,count,past,hint,name:now?.name||(recall&&id===2?['Самопроверка · 1 из 3','Самопроверка · 2 из 3','Самопроверка · 3 из 3'][index-9]:s.feedback?'Проверь полный путь':step[0]),
      mood:s.error?'miss':fresh?'ok':'wait',word:s.error?'не то':fresh?'да':'',
      view:h(View,{s,warm}),
      terminal:h(PlayTerminal,{id:'fl-in',field,prompt:short(s.cwd),run:submit,busy,onEdit:s.error?()=>{set({...s,error:''});cheer(0)}:undefined,complete:id===2?line=>playComplete({cwd:s.cwd,files:Object.fromEntries(s.dirs.map(d=>[d,null]))},line):null,error:s.error||(saved?'':'Хранилище недоступно. Прогресс сохранится только до перезагрузки.'),
        log:s.log.map(l=>({at:l.display,cmd:l.command,out:l.out,bad:/not found|No such|cannot/.test(l.out)}))})},
      h('p',null,s.feedback||BE(viewSettings.address(now?now.say:step[1]))),
      hint>0&&h('p',{className:'sc-alone'},BE(tip)),
      shown&&h(PlayCommand,{input:'fl-in'},shown),
      shown&&parts[shown]&&h('dl',{className:'sc-parts'},parts[shown].map(([word,why])=>h('div',{key:word},h('dt',null,h('code',null,word)),h('dd',null,why)))),
      !shown&&h('button',{className:'sc-hint',type:'button',onClick:()=>{show(hint+1);field.current?.focus({preventScroll:true})}},hint?'Показать команду':'Подсказка'))
  }
  return {Page,near,passed:(id,commands)=>finished(replay(id,commands)),position:(id,saved)=>position(resume(id,saved))}
}
