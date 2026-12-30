function createChapter(React,useAction,profile){
  const h=React.createElement
  const home='/home/student', sites=home+'/sites', project=sites+'/catalog'
  // [name, prompt, example, hint, goal, praise, more]. The accepted commands are stored
  // and replayed, so they never change. `before` is a warm-up in front of the step:
  // a guess, a real mistake or a recall. It is not stored and grades nothing.
  //   {say, guess:[[text, answer], ...]}   the right one starts with '+'
  //   {say, type, out, cwd, hint}          a command to type; with a hint it is not shown
  const units=[
    {title:'Куда я подключился?',goal:'Узнай, на каком ты сервере, под каким именем и в какой папке.',steps:[
      ['Имя сервера','Ничего не сломалось. Строка `command not found` значит «такой команды нет»: сервер не знает слова `salam`. Её видят каждый день даже опытные админы. А вот свою команду он выполнит. Спроси, как его зовут.','hostname','Набери команду маленькими буквами и нажми Enter.','Проверь, как называется сервер','',{before:[
        {say:'Саид, привет! Я Аслан, буду рядом на каждом шаге. Амина из магазина DAYMAYR Boutique ждёт фото новой коллекции на сайте. Сайт живёт на сервере: это компьютер, который всегда включён. Мышки у него нет, с ним переписываются в терминале, вот в этом чёрном окне. Прежде чем класть туда фото, убедимся, что мы на том сервере, под своим логином и в нужной папке. Что сервер ответит, если с ним поздороваться?',guess:[
          ['Поздоровается','Было бы приятно, но он знает только свои команды.'],
          ['+Скажет, что не понимает','Скорее всего, он знает только свои команды.'],
          ['Промолчит','На незнакомое слово он всё-таки отвечает.']]},
        {say:'Проверь. Набери слово и нажми Enter.',type:'salam',out:'salam: command not found'}]}],
      ['Имя пользователя','Проверим. Команда складывается из вопроса «Who am I?», «Кто я?», и пишется слитно.','whoami','Три английских слова, а в команде они пишутся без пробелов.','Узнай свой логин на сервере','Сервер ответил.',{before:[
        {say:'Есть, `daymayr`! Это сервер магазина. На один сервер заходят разные люди, и каждому можно своё. Как думаешь, что он ответит, если спросить «Кто я?»',guess:[
          ['Моё настоящее имя','Настоящего имени он не знает. Он знает логин — короткое имя, под которым тебя впустил.'],
          ['+Логин, под которым я здесь','Верно. Логин — короткое имя, по нему сервер различает людей.'],
          ['Мой пароль','Пароль он не покажет никому, даже тебе. А вот логин назовёт.']]}]}],
      ['Рабочая папка','Всё дело было в одной букве: для сервера `Whoami` и `whoami` — разные слова. Осталось понять, где мы. В терминале ты всегда находишься в какой-то папке, даже если её не видно. Спроси, в какой.','pwd','Команда означает print working directory. По-нашему — «покажи, где я сейчас».','Посмотри путь к текущей папке','',{before:[
        {name:'Большая буква',say:'Твой логин здесь — `student`. Амина смотрит через плечо и набирает то же самое в телефоне, а он сам ставит большую букву. Набери, как получилось у неё.',type:'Whoami',out:'Whoami: command not found'},
        {name:'Большая буква',say:'Опять «такой команды нет». Бывает, что сервер сам подскажет похожую команду, но тут не подсказал. Найди отличие и набери верно.',type:'whoami',out:'student',hint:'Команды сервера пишут маленькими буквами.'}]}],
      ['Самопроверка','Волна `~` и есть твой дом, `/home/student`. А `$` значит «жду команду», его не набирают. Амина тоже решила зайти и прислала строку с экрана: `hosname: command not found`. Пишет «Он сломался?» Найди ошибку и набери команду правильно.','hostname','Сравни с командой, которой ты узнаёшь имя сервера. У Амины потерялась одна буква.','Помоги Амине узнать имя сервера','',{before:[
        {name:'Начало строки',say:'`/home/student` — это путь, адрес папки. Читай его слева направо: в самом верху папка `/`, в ней `home`, в ней `student`. Это твоя домашняя папка. А теперь посмотри на начало строки, куда вводишь команды: `student@daymayr:~$`. О чём она говорит?',guess:[
          ['Ни о чём, это украшение','Приглядись: два слова в ней тебе уже знакомы.'],
          ['+Кто я, на каком сервере и в какой папке','В точку. Все три ответа были перед глазами с самого начала.'],
          ['Это адрес сайта магазина','Похоже на адрес, но слова тебе знакомы: `student` и `daymayr`.']]},
        {name:'Начало строки',say:'До `@` стоит логин, после него сервер, дальше папка. Опытный админ читает эту строку перед каждой опасной командой. Папка у нас записана волной, `~`. Какой путь за ней стоит? Спроси командой, по памяти.',
          type:'pwd',out:'/home/student',hint:'Команда от слов print working directory, три буквы.'}]}]
    ]},
    {title:'Папка для сайта',goal:'Подготовь место для каталога DAYMAYR и его фотографий.',steps:[
      ['Что лежит дома','Саид, Амина выбрала фото для витрины, им нужно место. То, что видят покупатели, на этом сервере держат в папке `sites`. Проверим, есть ли она. Мы дома, в `/home/student`. Что лежит в папке, показывает `ls`, от слова list, «список».','ls','Попроси терминал показать, что лежит в этой папке. Ищи в списке `sites`.','Посмотри, что лежит в домашней папке'],
      ['Переход в sites','`No such file or directory` — «нет такого файла или папки». Она есть, но зовут её немного иначе. Сверься со списком выше и зайди правильно.','cd sites','Для Linux `Sites` и `sites` — разные имена. В списке папка написана с маленькой буквы.','Перейди в папку sites','',{own:true,before:[
        {say:'Папка есть. Менять папку умеет `cd`, от change directory. После неё через пробел пишут, куда идти. Амина пишет: «Зайди в Sites». Попробуй именно так.',type:'cd Sites',out:'-bash: cd: Sites: No such file or directory'}]}],
      ['Создание папки','Проверим. Создай `catalog` и посмотри на ответ.','mkdir catalog','Команда `mkdir` создаёт папку. Её имя идёт после пробела.','Создай папку catalog внутри sites','',{before:[
        {name:'Две буквы',say:'Зашли, и в начале строки теперь `~/sites`. На сервере работает Linux, это его система, как Windows на ноутбуке. Для неё `Sites` и `sites` — два разных имени. Поэтому имена на серверах почти всегда пишут маленькими буквами. Как назовёшь папку для каталога?',guess:[
          ['Catalog','Можно, но тогда большую букву придётся помнить всегда. Возьмём `catalog`.'],
          ['+catalog','Да, так никто не ошибётся.'],
          ['Каталог','Можно, но придётся всё время переключать раскладку. Возьмём `catalog`.']]},
        {say:'Создаёт папки `mkdir`, от make directory. Как думаешь, что терминал ответит, когда всё получится?',guess:[
          ['«Папка создана»','Так сделала бы программа с окнами. Терминал отвечает скромнее.'],
          ['Спросит, уверен ли я','Он верит тебе с первого раза и ничего не спрашивает.'],
          ['+Ничего','Угадано. Молчание здесь хорошая новость.']]}]}],
      ['Проверка пути','Мы всё ещё в `sites`, это видно и в начале строки. Зайди в `catalog` и проверь, куда мы попали. Вводи по одной команде.','cd catalog','Сначала перейди в папку, потом спроси у терминала полный путь.','Проверь путь к папке catalog','',{before:[
        {say:'Молчит: ошибки не было. Но хорошую новость тоже проверяют. Посмотри, появилась ли папка.',type:'ls',out:'catalog',hint:'Две буквы, от слова list.'},
        {say:'Папка есть. А где сейчас мы?',guess:[
          ['+В `sites`','Да, `mkdir` только создаёт папку.'],
          ['Уже в `catalog`','Так кажется многим. Но `mkdir` только создаёт папку, внутрь она не переносит.'],
          ['Дома, в `/home/student`','Дом мы оставили, когда зашли в `sites`. А `mkdir` нас никуда не переносит.']]}]}],
      ['Самостоятельная работа','Теперь без подсказок. Амина пишет: «Снимков будет сорок, пусть лежат отдельно». Создай внутри `catalog` папку `images`, зайди в неё и покажи полный путь.','mkdir images','Вспомни, как мы завели папку для витрины. Повтори те же шаги для снимков.','Создай папку images, зайди в неё и проверь путь','',{before:[
        {name:'Дорога назад',say:'`/home/student/sites/catalog` — весь путь от самого верха. Теперь дорога назад. Две точки означают «на уровень выше». Где мы окажемся после `cd ..`?',guess:[
          ['Дома','Дом на два уровня выше, а поднимемся мы на один.'],
          ['+В `sites`','Да, ровно на один уровень.'],
          ['В самом верху, в `/`','До самого верха отсюда четыре уровня, а поднимемся мы на один.']]},
        {name:'Дорога назад',say:'Проверь и следи за началом строки.',type:'cd ..',out:'',cwd:sites},
        {name:'Дорога назад',say:'Мы снова в `sites`. Две точки работают из любой папки. Вернись в `catalog`, там ещё есть дело.',type:'cd catalog',out:'',cwd:project,hint:'Папку меняет `cd`. После пробела имя: `catalog`.'}]}]
    ]}
  ]
  // What the terminal itself says to a command it cannot run.
  function refusal(command,cwd,dirs){
    const [cmd,arg,extra]=command.split(' ')
    if(!['hostname','whoami','pwd','ls','cd','mkdir','uname','id','cat'].includes(cmd))return /^[a-z0-9_-]+$/i.test(cmd)?cmd+': command not found':''
    if(!arg||extra)return ''
    const dest=resolvePath(cwd,arg),known=dirs.includes(dest)
    if(cmd==='cd'&&!known&&dest!=='/'&&dest!=='/home')return '-bash: cd: '+arg+': No such file or directory'
    return cmd==='mkdir'&&known?'mkdir: cannot create directory ‘'+arg+'’: File exists':''
  }
  const initial=id=>({id,step:0,cwd:home,dirs:[home,sites,home+'/documents'],commands:[],log:[]})
  const finished=s=>s.step===units[s.id-1].steps.length
  const short=path=>'student@daymayr:~'+path.slice(home.length)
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
    const fail=text=>{
      const said=id===2||!known.includes(cmd)?refusal(command,cwd,dirs):''
      return {...s,error:text,log:said?s.log.concat({display,command,out:said}).slice(-8):s.log}
    }
    if(wrong)return fail(wrong)
    let out='',result='',nextDir=cwd,nextDirs=dirs
    if(['hostname','uname -n','cat /etc/hostname'].includes(command)){out='daymayr';result='host'}
    else if(['whoami','id -un'].includes(command)){out='student';result='user'}
    else if(['pwd','pwd -L','pwd -P'].includes(command)){out=cwd;result='path'}
    else if(id===2 && ['ls','ls .','ls -l','ls -a','ls -la','ls -al','ls ~/','ls ~'].includes(command)){
      const here=command.includes('~')?home:cwd
      const names=dirs.filter(d=>d.slice(0,d.lastIndexOf('/'))===here).map(d=>d.split('/').pop()).sort()
      if(/^ls -(?:a|la|al)$/.test(command)) names.unshift('.','..')
      out=/^ls -.*l/.test(command)?['total '+4*names.length,...names.map(n=>'drwxrwxr-x 2 student student 4096 Oct 19 17:05 '+n)].join('\n'):names.join('  ')
      result='list'
    }
    else if(id===2 && ['cd','mkdir'].includes(cmd)){
      if(cmd==='mkdir'&&args[0]==='-p')args.shift()
      if(args.length!==1)return fail('После '+cmd+' поставь пробел и напиши один путь.')
      const dest=resolvePath(cwd,args[0])
      if(cmd==='cd'){
        if(!dirs.includes(dest)&&dirs.some(d=>d.toLowerCase()===dest.toLowerCase()))return fail('Почти! В именах папок большие и маленькие буквы тоже разные. Сверь имя со списком в ls.')
        if((home+'/').startsWith(dest==='/'?dest:dest+'/')&&dest!==home)return fail('Такая папка есть, но она выше, а нам в другую сторону. '+goal+'.')
        if(!dirs.includes(dest))return fail('Нет такой папки. Сверь имя со списком в ls. Может, мы её ещё не создали?')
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
      feedback:partial?(result==='cd'?'Мы на месте. Как теперь вывести полный путь?':'Папка готова. Зайди в неё и проверь путь.'):''}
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
  const notes={
    1:'Амине можно отвечать: «Сервер цел, в команде не хватало буквы». А теперь задание без тренажёра. Открой терминал на своём компьютере: на Mac это «Терминал», в Windows — PowerShell. Узнай, как зовут твой компьютер, под каким логином ты вошёл и в какой папке стоишь. Команды вспомни сам, они те же. Ответы будут выглядеть иначе: Windows допишет к логину имя компьютера, а путь начнётся с C:\\. На учебном сервере эти же три команды станут первыми.',
    2:'Место для фотографий готово. Задание на своём компьютере, в «Терминале» или PowerShell: заведи папку shop и зайди в неё. Создай news, зайди и туда. Вернись на уровень выше и создай photos: она окажется рядом с news. Зайди в неё и покажи полный путь. PowerShell после mkdir не промолчит, а покажет новую папку, это нормально. А в следующем уроке нарочно потеряем файл и научимся его возвращать.'
  }
  function Page({id}){
    const unit=units[id-1]
    const [action]=useAction()
    const [s,set]=React.useState(()=>replay(id,(readBook()[id]||book[id])?.commands))
    const [hint,show]=React.useState(false)
    const [saved,persist]=React.useState(true)
    const [busy,wait]=React.useState(false)
    const [warm,go]=React.useState(0),[told,tell]=React.useState('')
    const field=React.useRef(null),log=React.useRef(null)
    const passed=finished(s)
    const step=unit.steps[s.step]
    const count=unit.steps.length
    // The warm-up of a step begun earlier is already behind.
    const now=!passed&&!s.feedback&&step[6]?.before?.[warm]||null,secret=now?.type&&now.hint
    const recall=s.step===count-1&&!now
    function further(answer=''){go(warm+1);tell(answer);show(false)}
    React.useEffect(()=>{action({url:'open',id,step:s.step,choices:''})},[id,s.step,action])
    React.useLayoutEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[s])
    async function submit(raw){
      if(busy)return
      if(!raw.trim()){set({...s,error:'Строка пустая. Набери команду из задания и нажми Enter.'});field.current?.focus();return}
      const typed=raw.trim().replace(/\s+/g,' ').replace(/(.)\/$/,'$1')
      if(now?.type){
        const right=typed===now.type
        if(right||secret||typed.toLowerCase()===now.type.toLowerCase()){
          if(right){
            set({...s,cwd:now.cwd||s.cwd,error:'',log:s.log.concat({display:short(s.cwd),command:typed,out:now.out}).slice(-8)})
            further()
            if(field.current)field.current.value=''
          }else set({...s,error:slip(typed,2)||(secret?'Здесь нужна другая команда. Если не вспоминается, открой подсказку.':'Набери в точности «'+now.type+'».')})
          field.current?.focus()
          return
        }
      }
      const next=attempt(s,raw)
      if(now?.guess&&next.error)next.error='Сначала выбери один из ответов, потом проверим командой.'
      if(finished(next)){
        wait(true)
        try{await action({url:'complete',id,attempts:next.commands}).unwrap()}
        catch{set({...s,error:'Не получилось сохранить результат. Попробуй ещё раз, остался один шаг.'});return}
        finally{wait(false)}
      }
      if(next.step!==s.step||next.commands!==s.commands){show(false);go(next.step!==s.step?0:9);tell('')}
      persist(save(id,next.commands,finished(next)))
      set(next)
      // A mistake stays in the field, so one letter can be fixed without retyping.
      if(field.current){if(!next.error)field.current.value='';field.current.focus()}
    }
    function repeat(){
      schoolPath.restart(id)
      set(initial(id));show(false);go(0);tell('');persist(save(id,[],false,true))
    }
    const link=(href,text,style)=>h('a',{href,className:style},text)
    const code=text=>h('code',null,text)
    if(passed)return h(React.Fragment,null,h(studioUI.LessonHeader,{id}),h(strictUI.Finish,{id,again:repeat,
      proof:id===1?['hostname']:['cd images','pwd'],note:notes[id]}))
    const example=s.cwd===project+'/images'||(s.step===3&&s.cwd===project)?'pwd':s.step===4&&s.dirs.includes(project+'/images')?'cd images':step[2]
    const box=(...children)=>h('div',{className:'fl-box'},...children)
    return h('section',{className:'fl'},
      h(PilotTop,{id,title:unit.title,step:s.step,count}),
      h('div',{className:'fl-grid'},
        h('div',{className:'fl-instruction'},
          h('div',{className:'fl-label'},(recall?'Самостоятельно':'Аслан')+' · шаг '+(s.step+1)+' из '+count),
          h('h2',{'aria-live':'polite'},recall?'Самопроверка':now?.name||step[0]),
          h('p',null,told&&BE(told+' '),BE(viewSettings.address(now?now.say:step[1]))),
          now?.guess?h('div',{className:'guess',role:'group','aria-label':'Выбери ответ'},h('b',null,'Как думаешь? Ошибиться здесь полезно'),
            now.guess.map(([text,answer])=>h('button',{key:text,type:'button',onClick:()=>{further(answer);field.current?.focus()}},BE(text.replace(/^\+/,''))))):
          now?!secret&&box(h('span',null,'Введи в терминале'),code(now.type)):
          s.step<3&&!step[6]?.own?box(h('span',null,'Введи в терминале'),code(step[2])):null,
          (!now||secret)&&h('button',{className:'fl-tip',type:'button','aria-expanded':hint,onClick:()=>show(!hint)},hint?'− Скрыть подсказку':'+ Подсказка'),
          hint&&h('p',{className:'fl-help'},BE(now?now.hint:step[3]),' ',code(now?now.type:example)),
          h(PilotSteps,{names:unit.steps.map(([name],i)=>i===count-1?'Самопроверка':name),step:s.step}),
          h(StepHistory,{id,commands:s.commands,key:recall?'recall':'practice'})),
        h('div',{className:'fl-desk'},
          h('div',{className:'fl-bar'},h('b',null,'Терминал'),h('span',null,'тренажёр в браузере')),
          !recall&&h(ascentUI.Signal,{id,s}),
          h('div',{className:'fl-log',ref:log,role:'log','aria-label':'История команд'},
            h('div',{className:'fl-note'},'# '+unit.goal),
            s.log.map((l,i)=>h('div',{key:i,className:'fl-line'},h('span',null,l.display+'$ '),l.command,l.out&&h('pre',null,l.out)))),
          h('form',{onSubmit:e=>{e.preventDefault();submit(field.current.value)}},
            h('label',{htmlFor:'fl-in'},short(s.cwd)+'$'),
            h('input',{id:'fl-in',ref:field,placeholder:recall?'Введи команду по памяти':'Введи команду',maxLength:150,autoComplete:'off',spellCheck:false,autoCapitalize:'off','aria-label':'Команда Linux'}),
            h('button',{className:'fl-main',disabled:busy},'Выполнить ↵')),
          h('div',{className:'fl-status','data-error':!!s.error,role:'status'},
            s.error||s.feedback||(now?.guess?'Сначала предположи, потом проверим.':recall||secret?'Попробуй по памяти. Подсказку можно открыть в любой момент.':step[5]?'✓ '+step[5]:'Набери команду и нажми Enter.')),
          id===2&&h(DirectoryTree,{s}),
          h('div',{className:'fl-foot'},saved?'Прогресс этой главы сохраняется в браузере.':'Хранилище недоступно. Прогресс сохранится только до перезагрузки.',
            id===2&&link('#/lesson/1','← К уроку 1')))))
  }
  return {Page,passed:(id,commands)=>finished(replay(id,commands))}
}
