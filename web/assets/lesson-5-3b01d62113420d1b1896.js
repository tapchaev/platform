export default function chapter08(){
  const show=(name,text,cmd,parts,pass,options)=>({name,text,cmd,parts,pass,help:'show',...options})
  const goal=(name,text,cmd,hint,pass,options)=>({name,text,cmd,hint,pass,help:'goal',...options})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const edit=(...labels)=>labels.map((label,i)=>['field'+i,label])
  const fieldError=(i,error)=>({error,field:'field'+i})
  const fail=(error,out='',code)=>({error,out,code})
  const seen=key=>(s,p)=>p===key
  const noPipe=()=>fail('В этом тренажёре конвейеры не выполняются. Запроси вывод одной команды без |.')
  const today='2026-12-29',tomorrow='2026-12-30'
  const dated=(c,day=today)=>c.replace(/\$\(date \+(?:%F|%Y-%m-%d)\)/g,day)
  const home=c=>c.replace(/(^| )\/home\/student\//g,'$1~/')
  const filePair=input=>input.split(' ').slice(-2).map(p=>p.replace(/^~\//,'/home/student/'))
  const iso=c=>/^date (?:\+(['"]?)(?:%F|%Y-%m-%d)\1|(['"])\+(?:%F|%Y-%m-%d)\2)$/.test(c)
  function restoreFolder(s,c,dir){
    if(s.folder&&!c.includes(' -p '))return fail('Папка уже есть. Проверь путь и выполни распаковку отдельно. Вторая команда после && не запускалась.',"mkdir: cannot create directory '/home/student/"+dir+"': File exists")
    return {patch:{folder:true}}
  }
  // В обоих примерах файл начинается с 644, маска оболочки — 022.
  function scriptMode(c,current='644'){
    const mode=/^chmod (\S+) ~\/backup\.sh$/.exec(c)?.[1]
    if(['u+x','u=rwx'].includes(mode))return '7'+current.slice(1)
    if(mode==='u=rwx,go=r')return '744'
    if(['+x','a+x','ugo+x'].includes(mode))return (parseInt(current,8)|0o111).toString(8)
    return /^0?7[0145][0145]$/.test(mode)?mode.slice(-3):''
  }
  const tarList=c=>/^(?:sudo )?tar (?:-?(?:tz?f|ztf)|-tz -f|--list --gzip --file) (\S+)$/.exec(c)?.[1]
  // У tar в этих заданиях все пути без пробелов. Не превращаем один аргумент в несколько.
  function withArchives(run){
    return (s,c,form)=>{
      if(form)return run(s,c,form)
      if(c.includes('|'))return noPipe()
      if(!/^(?:sudo )?tar /.test(c))return run(s,c,form)
      const expanded=c.replace(/'[^']*'|"[^"]*"|[^'"]+/g,part=>part.startsWith("'")?part:dated(part,s.night?tomorrow:today))
      if(expanded.includes('$(date '))return fail('Для подстановки даты используй $(date +%F) или $(date +%Y-%m-%d) без кавычек или в двойных кавычках.')
      const words=expanded.match(/(?:"[^"]*"|'[^']*'|[^\s'"]+)+/g)
      const args=words.map(w=>w.replace(/"([^"]*)"|'([^']*)'/g,'$1$2'))
      if(args.some((a,i)=>a.startsWith('~/')&&!words[i].startsWith('~/')))
        return fail('В кавычках ~ остаётся обычным символом. Укажи полный путь от /home/student или оставь ~/ вне кавычек.')
      if(words.join(' ')!==expanded||args.some(a=>!a||/\s/.test(a)))return fail('Сверь кавычки и имена. В этой задаче все пути для tar указаны без пробелов.')
      return run(s,home(args.join(' ')),form)
    }
  }
  // После любой другой команды повтор одного echo покажет код уже этой команды.
  // Подсказка восстанавливает нужный запуск, сам результат ученик проверяет отдельно.
  function repeatStatus(proof,command){
    const more='Повтори '+command+' и сразу проверь код отдельной строкой.'
    return {more,feedback:{
      [proof]:'Нужный запуск повторён. Теперь сразу запроси его код.',
      'status-0-clear':'Ноль относится к clear. Очистка экрана тоже команда. '+more,
      'status-1-cat':'Это код команды cat. Она не нашла файл. '+more,
      'status-0-echo':'Предыдущей командой была echo. Она уже заменила код скрипта. '+more,
      'status-1-other-queue':'Предупреждение относится к другому порогу очереди. '+more,
      'status-2-bad-queue':'Это код ошибки в параметрах очереди. '+more,
      'status-0-':'Последняя команда завершилась успешно. '+more,
      'literal-status':'Одинарные кавычки оставили $? текстом. '+more
    }}
  }
  // Отказ редактора или самого тренажёра не запускал процесс.
  // Ошибка исполненной команды имеет свой code и заменяет источник $?.
  function withStatus(run){
    return (s,c,form)=>{
      if(form)return run(s,c,form)
      if(c.includes('|'))return noPipe()
      if(/^echo (?:\$\?|"\$\?")$/.test(c))
        return {out:String(s.code),proof:'status-'+s.code+'-'+s.last,patch:{code:0,last:'echo'}}
      if(c==="echo '$?'")return {out:'$?',proof:'literal-status',patch:{code:0,last:'echo'},more:'Одинарные кавычки оставили $? текстом. Повтори запуск и прочти код без них.'}
      const r=run(s,home(c),form)
      if(!r||r.error&&r.code===undefined)return r
      const code=r.code??(r.bad?1:0)
      // Источник нужен для различения отказов с одинаковым кодом.
      const last=code?r.proof||c.split(' ')[0]:''
      if(code===s.code&&last===s.last)return r
      return {...r,patch:{...r.patch,code,last}}
    }
  }

  const name='backup_'+today+'.tar.gz'
  const inputs={projects:['index.html','prices.csv'],images:['image1.jpg','image2.png'],promo:['sale.html'],covers:['coat.jpg']}
  const packLine=s=>(s.tar||'tar -czf "$archive" "$1"'+(s.packed?' "$2"':''))+' || exit 1'
  const folderTest=(s,i)=>s.tests?.[i-1]||'[ ! -d "$'+i+'" ]'
  function script(s){
    const n=s.guards?3:2
    return ['#!/bin/bash','if [ "$#" -ne '+n+' ]; then','  echo "Нужно путей: '+n+'" >&2','  echo "Порядок: '+(s.guards?'проекты изображения архивы':'источник архивы')+'" >&2','  exit 1','fi',
      ...Array.from({length:n},(_,i)=>'if '+folderTest(s,i+1)+'; then echo "Нет папки $'+(i+1)+'" >&2; exit 1; fi'),
      'archive='+(s.archive||'"$'+(s.packed?3:2)+'/backup_$(date +%F).tar.gz"'),
      packLine(s),'echo "$archive"'].filter(Boolean).join('\n')
  }
  function bashEdit(s,c){
    const f=c.split('|').map(v=>v.trim().replace(/ +/g,' '))
    if(f.length===4){
      if(f[0]!=='3')return fieldError(0,'Сосчитай оба источника и папку назначения. Число сравнивается с $# через -ne.')
      for(const i of [1,2]){
        const expr='! -d "$'+i+'"'
        const arg=/\$(\d+)/.exec(f[i])?.[1]
        if(arg&&arg!==String(i))return fieldError(i,'Для источника №'+i+' нужен "$'+i+'". Сейчас указан "$'+arg+'".')
        if(!['test '+expr,'[ '+expr+' ]','[[ '+expr+' ]]'].includes(f[i]))
          return fieldError(i,'Для источника №'+i+' выбери одну форму проверки — test или скобки с пробелами. Внутри нужны !, -d и путь в двойных кавычках.')
      }
      if(f[3]!=='exit 1')return fieldError(3,'Одного сообщения мало. Нужен немедленный выход из скрипта с кодом 1.')
      if(s.guards)return {out:'Проверки уже сохранены.'}
      return {patch:{guards:true,tests:f.slice(1,3),checked:false},out:'Проверки сохранены. Папка назначения проверяется отдельно.'}
    }
    if(f.length!==2||!s.guards)return fail('Сначала сохрани условия проверки аргументов.')
    if(!/^"?\$3\/backup_\$\(date \+(?:%F|%Y-%m-%d)\)\.tar\.gz"?$/.test(f[0])||f[0].startsWith('"')!==f[0].endsWith('"'))
      return fieldError(0,'Имя строится в третьей папке. Оставь префикс backup_, подстановку даты в формате ГГГГ-ММ-ДД и окончание .tar.gz.')
    const pack=/^tar -?(?:(?:cz|zc)v?|(?:cvz|zvc|vcz|vzc))f "\$archive" "\$([12])" "\$([12])"$/.exec(f[1])
    if(!pack||pack[1]===pack[2])return fieldError(1,'После флагов создания и сжатия нужен "$archive", затем "$1" и "$2" по одному разу в любом порядке. Третий путь в архив не включай.')
    if(s.packed)return {out:'Настройки архива уже сохранены.'}
    return {patch:{packed:true,checked:false,archive:f[0],tar:f[1]},out:'Сохранено в /home/student/backup.sh'}
  }
  function bashRun(s,c,form){
    if(form)return bashEdit(s,c)
    // После сохранения содержимое и права обоих файлов в этой задаче совпадают.
    if(/^(?:cat |bash (?:-n )?)?~\/backup26\.sh(?: |$)/.test(c)){
      if(!s.saved)return fail('Копии ещё нет. Сначала сохрани рабочую версию backup.sh.','/home/student/backup26.sh: No such file or directory',c.startsWith('cat ')?1:127)
      c=c.replace('~/backup26.sh','~/backup.sh')
    }
    if(iso(c))return {out:today,proof:'date',patch:{dateSeen:true}}
    if(c==='cat ~/backup.sh')return {out:script(s),proof:'read',patch:{read:true}}
    if(c==='ls'||c==='ls .'||c==='ls ~/saad_store_backups')return {out:'backups  covers  images  projects  promo  reserve',proof:'folders'}
    if(c.startsWith('chmod ')&&c.endsWith(' ~/backup.sh')){
      if(scriptMode(c)!=='744')return fail('Файл имел права 644. Сохрани обе тройки r--. Знак +x без u при маске 022 добавит запуск и другим.')
      return {patch:{exec:true}}
    }
    if(c==='bash -n ~/backup.sh')return {patch:{checked:true},proof:'syntax'}
    if(/^cp (?:(?:-n|-p|-np) )?~\/backup\.sh ~\/backup26\.sh$/.test(c)){
      if(s.saved)return {out:'Копия backup26.sh уже сохранена.'}
      if(!s.copies.backups)return fail('Сначала проверь, что новая версия действительно собирает обе папки.')
      return {patch:{saved:true}}
    }
    const archive=tarList(c)?.replace(/^~\/saad_store_backups\//,'').replace(/^\.\//,'')
    if(archive){
      const [dir,file,...rest]=archive.split('/')
      if(rest.length||file!==name||!['backups','reserve'].includes(dir)||!s.copies[dir])
        return fail('Проверь каталог назначения, дату и расширение. Архив появится только после успешного запуска.','tar (child): '+archive+': Cannot open: No such file or directory',2)
      return {out:s.copies[dir].join('\n'),proof:'list-'+dir}
    }
    const call=/^(bash )?~\/backup\.sh(?: (.+))?$/.exec(c)
    if(!call)return null
    // У скрипта только позиционные пути. Снимаем парные кавычки у целого аргумента.
    const words=call[2]?.match(/(?:"[^"]*"|'[^']*'|[^\s'"]+)+/g)||[]
    const args=words.map(w=>home(w.replace(/"([^"]*)"|'([^']*)'/g,'$1$2')))
    if(words.some(w=>!w.startsWith('~/')&&w.replace(/['"]/g,'').startsWith('~/')))return fail('В кавычках ~ остаётся обычным символом. Оставь начало ~/ вне кавычек или укажи полный путь от /home/student.')
    const simple=args.map(v=>v.replace(/^(?:~\/saad_store_backups\/|\.\/)/,'').replace(/\/$/,''))
    const [a,b,dest]=simple
    const pair=a==='projects'&&b==='images'
    const triple=pair&&dest==='backups'&&args.length===3
    if(!s.exec&&!call[1])return {out:'bash: /home/student/backup.sh: Permission denied',bad:true,proof:triple?'no-x':'denied',code:126}
    if(args.length!==(s.guards?3:2)){
      const proof=s.guards&&pair&&args.length===2?'wrong-count':!s.guards&&triple?'old-count':'other-count'
      return {out:'Нужно путей: '+(s.guards?3:2)+'\n'+(s.guards?'Порядок: проекты изображения архивы':'Порядок: источник архивы'),bad:true,proof,
        more:proof==='other-count'?'Получено путей: '+args.length+'. Сверь имена и число путей в задании.':undefined}
    }
    if(!s.packed||!s.guards)return fail('В заготовке пока один источник. Сначала согласуй проверки и команду упаковки с тремя путями.')
    for(const [i,dir] of simple.entries())if(!Object.hasOwn(inputs,dir)&&!['backups','reserve'].includes(dir))
      return {out:'Нет папки '+args[i],proof:a==='projects'&&b==='imagess'&&dest==='backups'?'missing-2':'other-missing',bad:true}
    if(!s.checked)return fail('Проверь синтаксис последней версии через bash -n, прежде чем создавать архив.')
    const sources=(one,two)=>a===one&&b===two||a===two&&b===one
    if(!(sources('projects','images')&&dest==='backups'||sources('promo','covers')&&dest==='reserve'))
      return fail('Проверь назначение каждого пути. Первые два — источники одной заявки, последний — отдельная папка копий. Исходники не перезаписываем.')
    const order=s.tar?.endsWith('"$2" "$1"')?[1,0]:[0,1]
    const files=order.flatMap(i=>{
      const dir=simple[i]
      const prefix=args[i].startsWith('~/')?'home/student/saad_store_backups/':args[i].startsWith('./')?'./':''
      const path=prefix+dir+'/'
      return [path,...inputs[dir].map(f=>path+f)]
    })
    const verbose=s.tar?.split(' ')[1].includes('v')??s.verbose
    return {patch:{copies:{...s.copies,[dest]:files}},out:(args.slice(0,2).some(v=>v.startsWith('~/'))?"tar: Removing leading \u0060/' from member names\n":'')+(verbose?files.join('\n')+'\n':'')+args[2].replace('~/','/home/student/').replace(/\/$/,'')+'/'+name,proof:'packed-'+dest}
  }
  const bashLesson={
    start:{exec:false,guards:false,packed:false,checked:false,code:0,last:'',copies:{},saved:false},
    prompt:'student@linux-01:~/saad_store_backups',complete:['~/backup.sh','~/backup26.sh','projects','images','backups/','promo','covers','reserve/'],
    end:['Скрипт сохраняет два источника','Проверили ошибку, состав двух архивов и сохранили backup26.sh. В самопроверке поменяются папки. Вспомни порядок аргументов и право запуска. В практике передай три пути из домашней папки.'],
    panels:s=>[
      ['linux-01 · backup.sh',[['Права',s.exec?'744 · rwxr--r--':'644 · rw-r--r--',!s.exec],
        ...(s.read?[['Проверки',['[ "$#" -ne '+(s.guards?3:2)+' ]',folderTest(s,1),folderTest(s,2),s.guards&&folderTest(s,3),'exit 1'].filter(Boolean).join('\n')],['Упаковка',packLine(s),!s.packed]]:[]),
        ['Синтаксис',s.checked?'Проверен':'Не проверен'],['backup26.sh',s.saved?'Сохранён':'Копии нет']]],
      ['DAYMAYR · копии',[['Каталог',s.copies.backups?name:'Нет архива',!s.copies.backups],['Промоакция',s.copies.reserve?name:'Нет архива'],
        ...(s.dateSeen?[['Дата',today]]:[]),['Код команды',String(s.code),s.code!==0]]]
    ],
    run:withArchives(withStatus(bashRun)),
    steps:[
      show('Почему нет фотографий','Амина ждёт копию каталога DAYMAYR вместе с фото. В текущей папке уже есть projects, images и backups. Попробуй передать эти три пути заготовке из домашней папки.',
        '~/backup.sh projects images backups',[['~/backup.sh','Скрипт в домашней папке student'],['projects images','Две папки с данными'],['backups','Отдельная папка для архива']],(s,p)=>p==='no-x'||s.exec&&p==='old-count'),
      goal('Разреши запуск','Permission denied возникает до первой строки скрипта. Сейчас у файла права 644. Добавь запуск только владельцу. Права группы и остальных сохрани.',
        'chmod u+x ~/backup.sh','У chmod буква u обозначает владельца, +x добавляет право исполнения.',s=>s.exec,{parts:[['chmod','Меняет права на файл'],['u+x','Добавляет право выполнения владельцу']]}),
      goal('Сколько путей принято','Запусти тот же файл с тремя путями. Теперь отказ может выдать сама заготовка. Сравни ожидаемое число аргументов с заявкой.',
        '~/backup.sh projects images backups','Повтори первый запуск. Источники идут перед папкой копий.',seen('old-count')),
      goal('Прочти условие','Выведи содержимое ~/backup.sh. Первая строка выбирает Bash. Переменная `$#` хранит число переданных аргументов, `$1` и `$2` — сами пути. Найди старый предел и строку tar.',
        'cat ~/backup.sh','Покажи весь текст файла без запуска.',seen('read')),
      show('Остановись при ошибке','Исправь число путей. По образцу для $1 добавь проверку папки фото $2. Проверку назначения редактор перенесёт на $3. После сообщения в поток ошибок (`>&2`) скрипт уже завершает работу.',
        '3|[ ! -d "$1" ]|[ ! -d "$2" ]|exit 1',[['-ne','Числа не равны'],['[ ! -d … ]','Каталога нет. У скобок нужны пробелы. Слово test можно использовать вместо скобок'],['"$1" и "$2"','Кавычки сохраняют путь с пробелами целиком'],['exit 1','Завершает скрипт с ошибкой']],s=>s.guards,
        {form:edit('Число путей · вместо 2 в [ "$#" -ne 2 ]','Условие if для $1 · нет папки проектов','Условие if для $2 · нет папки фото','Выход · после echo … >&2'),
          groups:[[0,'Число аргументов'],[1,'Проверки источников'],[3,'Выход при ошибке']],values:['','[ ! -d "$1" ]','','exit 1']}),
      show('Дата для имени','Выведи сегодняшнюю дату в порядке год-месяц-день. Так файлы в алфавитном порядке окажутся и в календарном порядке.',
        'date +%F',[['date','Читает часы учебного сервера'],['+%F','Формат даты, равный +%Y-%m-%d']],seen('date')),
      show('Упакуй оба источника','В папке назначения задай имя archive с префиксом backup_ и датой. Упакуй оба источника. Редактор добавит `|| exit 1`. Если tar даст сбой, скрипт завершится до печати пути к копии.',
        '"$3/backup_$(date +%F).tar.gz"|tar -czf "$archive" "$1" "$2"',[['$3','Папка назначения'],['$(...)','Подставляет результат команды'],['tar -czf','Создать архив, сжать gzip, далее имя файла'],['"$1" "$2"','Что положить внутрь']],s=>s.packed,{form:edit('archive= · дата '+today,'Вместо tar -czf "$archive" "$1"')}),
      show('Проверка без запуска','Пусть Bash прочитает сохранённый скрипт без выполнения. При успехе будет тихо. Верность выбора исходных папок придётся проверить отдельно.',
        'bash -n ~/backup.sh',[['bash','Интерпретатор скрипта'],['-n','Проверяет синтаксис без выполнения команд']],seen('syntax')),
      goal('Забыли назначение','Передай только projects и images. Проверь, что скрипт подсказывает порядок аргументов и не создаёт архив.',
        '~/backup.sh projects images','Вызови изменённый скрипт с двумя путями вместо трёх.',seen('wrong-count')),
      show('Код отказа','Сразу после отказа посмотри код предыдущей команды. Любая промежуточная команда заменит его. У этой проверки ожидаем единицу.',
        'echo $?',[['echo','Выводит значение'],['$?','Код последней команды. Ноль означает успех']],seen('status-1-wrong-count'),repeatStatus('wrong-count','~/backup.sh projects images')),
      goal('Опечатка в пути','Передай все три аргумента, но вместо images напиши imagess. Убедись, что скрипт называет отсутствующую вторую папку. Это другой отказ.',
        '~/backup.sh projects imagess backups','Сохрани порядок и добавь лишнюю s только в имени источника фото.',seen('missing-2'),{more:'Здесь нужна опечатка imagess во втором пути. Правильное имя в кавычках указывает на существующую папку.'}),
      goal('Рабочий запуск','Исправь опечатку. Собери projects и images в backups одним вызовом скрипта. В выводе найди имя с датой.',
        '~/backup.sh projects images backups','Первый и второй аргументы задают источники, третий — каталог для записи.',seen('packed-backups')),
      show('Проверь обе картинки','Прочти список архива без распаковки. Помимо projects нужны два файла из images. Само имя архива не подтверждает, что фотографии попали внутрь.',
        'tar -tzf backups/'+name,[['-t','Показывает список вместо создания'],['-z и -f','Сжатие gzip и путь к архиву']],seen('list-backups')),
      alone('Сохрани свою версию','Завтра понадобится другой backup.sh. Скопируй работающий скрипт в домашнюю папку под именем backup26.sh, не перемещая исходник. Это имя пока свободно.',
        'cp -p ~/backup.sh ~/backup26.sh','Укажи оба пути от домашней папки. Сохранить права поможет ключ -p.',s=>s.saved),
      alone('Другая коллекция','Для акции нужно собрать страницы из promo и фотографии из covers. Сохрани их вместе в reserve, чтобы не заменить сегодняшнюю копию каталога.',
        '~/backup26.sh promo covers reserve','Используй сохранённую копию или исходный скрипт. Передай два новых источника и отдельную папку назначения в том же порядке.',seen('packed-reserve')),
      alone('Сверь новую копию','Проверь содержимое копии акции без распаковки. Найди sale.html и coat.jpg. Оба архива за один день имеют одинаковое имя, обрати внимание на путь.',
        'tar -tzf reserve/'+name,'Возьми путь из последнего успешного запуска. Нужен режим списка у tar.',seen('list-reserve'))
    ]
  }

  const blog='/var/www/daymayr-blog',storage='/opt/backups',pattern='daymayr_blog_backup_$TODAY.tar.gz'
  const blogPath=date=>storage+'/daymayr_blog_backup_'+date+'.tar.gz'
  const content='./\n./index.html\n./style.css\n./app.js'
  const blogMode=s=>s.mode||(s.exec?'744':'644')
  const nightOK=s=>s.night&&!!s.schedule&&s.exec&&s.config
  const files=s=>[s.manual&&today,nightOK(s)&&tomorrow].filter(Boolean)
  const blogFiles=edit('SITE_DIR','BACKUP_DIR','Имя архива с переменной TODAY')
  const cronFields=edit('Пять полей времени','Абсолютный путь команды')
  function autoRun(s,input,form){
    if(form){
      const f=input.split('|').map(v=>v.trim().replace(/ +/g,' '))
      if(f.length===3){
        if(f[0].replace(/\/$/,'')!==blog)return fieldError(0,'Шаблон ссылается на прежний сайт. Возьми каталог блога с файлами HTML, CSS и JS.')
        if(f[1].replace(/\/$/,'')!==storage)return fieldError(1,'Выделенная student папка для архивов находится в /opt. Не сохраняй резервную копию внутри сайта.')
        if(f[2].replace(/\$\{TODAY\}/,'$TODAY')!==pattern)return fieldError(2,'Используй префикс daymayr_blog_backup_, переменную $TODAY и расширение .tar.gz. Фиксированная дата завтра затрёт предыдущую копию.')
        if(s.config)return {out:'Параметры блога уже сохранены.'}
        return {patch:{config:true,checked:false},out:'SITE_DIR='+blog+'\nBACKUP_DIR='+storage+'\nFILE="'+pattern+'"'}
      }
      if(f.length!==2)return fail('Сверь поля редактора. У расписания есть пять полей времени и отдельное поле команды.')
      if(!s.manual)return fail('Сначала выполни и проверь дневную копию вручную.')
      const time=/^(\d\d?) (\d\d?) \* \* \*$/.exec(f[0])
      const clock=time&&time[2].padStart(2,'0')+':'+time[1].padStart(2,'0')
      if(clock!==(s.requestedTime||'03:00'))return fieldError(0,'Сверь время запуска. Cron читает минуты раньше часов. Для ежедневного задания в остальных трёх полях нужны звёздочки.')
      if(!/^(?:\/(?:usr\/)?bin\/bash )?\/home\/student\/backup\.sh$/.test(f[1]))return fieldError(1,'Для cron укажи абсолютный путь к новой версии скрипта. sudo и имя пользователя в личной таблице не нужны.')
      return {patch:{schedule:f.join(' '),clock},out:'crontab: installing new crontab'}
    }
    const c=home(input).replace(/ (?:\.\/)?(backup(?:26)?\.sh|restore-blog)(?=\/| |$)/g,' ~/$1')
    const paths=filePair(input)
    if(c==='ls -l ~/backup26.sh ~/backup.sh'||c==='ls -l ~/backup.sh ~/backup26.sh'){
      const permissions=[...blogMode(s)].map(v=>({0:'---',1:'--x',4:'r--',5:'r-x',7:'rwx'})[v]).join('')
      return {proof:'versions',out:paths.map(path=>path.endsWith('backup26.sh')?
        '-rwxr--r-- 1 student student 544 Dec 28 17:20 '+path:'-'+permissions+' 1 student student 218 Dec 29 09:00 '+path).join('\n')}
    }
    if(c==='cat ~/backup.sh')return {proof:'source',out:'#!/bin/bash\nset -e\numask 077\nSITE_DIR="'+(s.config?blog:'/var/www/daymayr-site')+'"\nBACKUP_DIR="/opt/backups"\nTODAY=$(date +%F)\nFILE="'+(s.config?pattern:'daymayr_backup_$TODAY.tar.gz')+'"\ntar -czf "$BACKUP_DIR/$FILE" -C "$SITE_DIR" .'}
    if(/^ls (?:-1 )?\/var\/www\/daymayr-blog\/?$/.test(c))return {out:'app.js\nindex.html\nstyle.css',proof:'blog-files',patch:{siteSeen:true}}
    const mode=scriptMode(c,blogMode(s))
    if(mode)return {patch:{mode,exec:true}}
    if(c==='bash -n ~/backup.sh')return {proof:'syntax',patch:{checked:true}}
    if(iso(c))return {out:s.night?tomorrow:today,proof:'date'}
    if(/^(?:bash )?(~\/|\.\/)backup\.sh$/.test(c)){
      if(!s.exec&&!c.startsWith('bash '))return fail('Файл пока нельзя запускать напрямую. Проверь x у владельца.','bash: ./backup.sh: Permission denied')
      if(!s.config)return {bad:true,proof:'old-site',out:'tar: /var/www/daymayr-site: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now'}
      if(!s.checked)return fail('Проверь синтаксис файла после правки. Расписание будем настраивать только после ручной проверки.')
      if(s.night||s.manual)return fail('За эту дату архив уже есть. Повторный запуск заменит его. Проверь сохранённый экземпляр через tar -tzf '+blogPath(s.night?tomorrow:today)+'.')
      return {patch:{manual:true},proof:'manual'}
    }
    if(/^ls (?:-(?:l|lh|hl) )?\/opt\/backups\/?$/.test(c)){
      const dates=files(s)
      return {proof:nightOK(s)&&c.includes(' -')?'overnight':'directory',out:dates.map(d=>(c.includes(' -')?'-rw------- 1 student student 382 Dec '+(d===today?'29 16:40':'30 '+s.clock)+' ':'')+blogPath(d).split('/').at(-1)).join('\n')}
    }
    const listed=tarList(c)
    if(listed){
      const date=files(s).find(d=>blogPath(d)===listed)
      if(!date)return fail('Сверь дату и путь из списка /opt/backups.','tar (child): '+listed+': Cannot open: No such file or directory')
      return {out:content,proof:date===today?'manual-list':'night-list'}
    }
    if(['crontab -l','sudo -u student crontab -l','sudo crontab -u student -l','sudo crontab -l -u student'].includes(c))
      return {out:s.schedule||'no crontab for student',proof:s.schedule?'schedule':'empty',patch:s.cronSeen?undefined:{cronSeen:true},bad:!s.schedule}
    if(/^(?:sudo -u student )?crontab (?:-u \S+ -l|-l -u \S+)$/.test(c))return fail('Выбор пользователя через -u требует прав администратора. Ты уже student, проверь свою таблицу без -u.')
    if(c==='sudo crontab -l'||c==='sudo -u root crontab -l')return fail('Это таблица root. Задание блога принадлежит student, проверь личное расписание.')
    if(c==='systemctl is-active cron'||c==='systemctl is-active cron.service')return {out:'active',proof:'cron'}
    if(/^mkdir (?:-p )?(?:-m 0?700 )?~\/restore-blog\/?$/.test(c))return restoreFolder(s,c,'restore-blog')
    const extract=/^tar -?(?:xzf|zxf|xf) (\S+) -C ~\/restore-blog\/?(?: \.\/app\.js)?$/.exec(c)
    if(extract){
      const date=files(s).find(d=>blogPath(d)===extract[1])
      if(!date)return fail('Архив не найден. Проверь дату в /opt/backups.')
      if(!s.folder)return fail('Сначала создай отдельную папку проверки.','tar: /home/student/restore-blog: Cannot open: No such file or directory')
      return {patch:{restored:date},proof:'extracted'}
    }
    if(/^tar .*x/.test(c))return fail('Распаковывай только в выделенную папку через -C. Имя из архива начинается с ./, сайт менять нельзя.')
    if(/^(?:diff(?: -s)?|cmp) (?:~\/restore-blog\/app\.js \/var\/www\/daymayr-blog\/app\.js|\/var\/www\/daymayr-blog\/app\.js ~\/restore-blog\/app\.js)$/.test(c)){
      if(!s.restored)return fail('В проверочной папке пока нет app.js.')
      const equal=s.restored===(s.night?tomorrow:today)
      const [left,right]=paths.map(path=>(path.startsWith(blog+'/')?s.night:s.restored===tomorrow)?2:1)
      return equal?{out:c.startsWith('diff -s ')?'Files '+paths.join(' and ')+' are identical':'',proof:'same'}:
        fail('Версия вчерашняя. Верни app.js из ночного архива в ту же тестовую папку и повтори сравнение.',c.startsWith('cmp')?paths.join(' ')+' differ: byte 17, line 1':'1c1\n< const version = '+left+'\n---\n> const version = '+right)
    }
    return null
  }
  const automation={
    start:{exec:false,config:false,checked:false,manual:false,schedule:'',night:false,folder:false,restored:''},
    prompt:'student@linux-01:~',complete:['~/backup26.sh','~/backup.sh',blog,storage,blogPath(today),blogPath(tomorrow),'~/restore-blog/','cron'],
    end:['Ночная копия вернула новую версию','Время копии совпало с новым расписанием, а app.js совпал с файлом сайта. Для практики нужны три файла блога и сегодняшняя копия. В самопроверке задай другое время и сверь личную таблицу cron.'],
    panels:s=>[
      ['DAYMAYR · блог',[['Дата',s.night?tomorrow:today],['Скрипт',blogMode(s)+' · '+(!s.exec?'Нет права запуска':s.config?s.checked?'Проверен':'Проверь синтаксис':'Старый путь'),!s.exec||!s.config],
        ...(s.siteSeen?[['Файлы','app.js, index.html, style.css']]:[]),
        ['Планировщик',s.schedule||(s.cronSeen?'no crontab for student':'Не проверен'),!s.schedule],['Версия сайта',s.night?'2':'1']]],
      ['Восстановление',[['Копии в /opt',files(s).join(', ')||'Нет архивов'],['Проверочная папка',s.folder?'Создана':'Не создана'],['Версия app.js',s.restored===today?'1':s.restored?'2':'Не извлекали',!!s.restored&&s.night&&s.restored!==tomorrow]]]
    ],
    run:withArchives((s,c,form)=>{
      const result=autoRun(s,c,form)
      if(!result||result.error||!s.config||s.manual||result.patch?.manual)return result
      return {...result,more:s.checked||result.patch?.checked?'Синтаксис проверен. Теперь запусти файл.':'После правки проверь синтаксис через bash -n, затем запусти файл.'}
    }),
    steps:[
      goal('Два варианта скрипта','Амина хочет ночную копию блога DAYMAYR. В домашней папке сохранён backup26.sh и лежит новый backup.sh. Выведи права обоих файлов. Первую версию оставь в покое.',
        'ls -l ~/backup26.sh ~/backup.sh','Передай ls с -l два домашних пути. У нового файла проверь x.',seen('versions')),
      goal('Новая версия','Разреши владельцу запускать новый файл так, как его будет запускать планировщик. Старый скрипт не меняй.',
        'chmod u+x ~/backup.sh','Используй chmod с добавлением x для владельца.',s=>s.exec),
      goal('Проба вручную','Выполни новый backup.sh без аргументов. Пути заданы внутри. Прочти, какой именно каталог не смог открыть tar.',
        './backup.sh','Ты в домашней папке. Перед именем исполняемого файла поставь ./ или ~/.',seen('old-site')),
      goal('Найди настройку','Прочти скрипт. SITE_DIR задаёт источник, BACKUP_DIR — хранилище. В команде tar параметр -C меняет каталог, а точка выбирает его содержимое.',
        'cat ~/backup.sh','Выведи текст нового скрипта. Сверь путь с отказом tar.',seen('source'),
        {parts:[['set -e','Здесь останавливает скрипт при ошибке команды'],['umask 077','Закрывает новые архивы для группы и остальных'],['-C "$SITE_DIR" .','Перейти в каталог сайта и упаковать его содержимое']]}),
      goal('Сверь источник','Сайт переехал в /var/www/daymayr-blog. Проверь файлы именно там. Ожидаем главную страницу, стили и JavaScript.',
        'ls /var/www/daymayr-blog/','Выведи имена в каталоге блога и запомни три расширения.',seen('blog-files')),
      show('Настрой имя на каждый день','В редакторе замени значения переменных. Для student уже выделена папка /opt/backups. После префикса daymayr_blog_backup_ подставь дату из TODAY. Кавычки добавляет редактор.',
        blog+'|'+storage+'|'+pattern,[['SITE_DIR','Папка с тремя файлами сайта'],['BACKUP_DIR','Место для копий вне сайта'],['$TODAY','Вычисляется при каждом запуске через date +%F'],['.tar.gz','Архив tar со сжатием gzip']],s=>s.config,{form:blogFiles}),
      goal('Проверь и запусти','Проверь синтаксис Bash. Только после успеха выполни скрипт вручную. В этот день запускай его один раз, чтобы не заменить готовую копию.',
        'bash -n ~/backup.sh && ~/backup.sh','Сначала проверь файл ключом -n, затем запусти его по пути. Если копия уже есть, проверь её состав через tar.',(s,p)=>s.manual&&['manual','manual-list'].includes(p),{checkNext:true}),
      goal('Убедись в составе','Посмотри содержимое копии за 29 декабря в /opt/backups. Сверь все три имени. Дата на стенде — 2026-12-29.',
        'tar -tzf '+blogPath(today),'Посмотри список файлов хранилища через ls, затем запроси список внутри архива через tar.',seen('manual-list')),
      show('Чьё расписание','Cron запускает команды по расписанию. Посмотри таблицу текущего пользователя. Здесь нет необходимости в правах root, доступ к папке уже выдан.',
        'crontab -l',[['crontab','Работает с заданиями пользователя'],['-l','Показывает текущую таблицу. У student её пока может не быть']],seen('empty')),
      show('Ежедневно в три','У student ещё нет заданий. Добавь в личную таблицу ежедневный запуск в 03:00 по времени сервера. Укажи полный путь, чтобы работа не зависела от каталога запуска.',
        '0 3 * * *|/home/student/backup.sh',[['crontab -e','Так открывают этот редактор в терминале'],['0 3','Минуты, затем часы'],['* * *','Любой день месяца, месяц и день недели'],['/home/student/backup.sh','В личной таблице команда следует сразу за временем']],s=>s.clock==='03:00',{form:cronFields}),
      alone('Разведи две задачи','В три часа магазин выгружает цены, и диск занят. В редакторе замени строку student так, чтобы копирование начиналось каждый день в 04:15. Оставь тот же скрипт и только один запуск.',
        '15 4 * * *|/home/student/backup.sh','Сначала укажи минуты, затем часы. Остальные три поля времени и команду оставь как в текущей строке планировщика.',s=>s.clock===s.requestedTime,{form:cronFields,set:{requestedTime:'04:15'},values:s=>{
          const words=s.schedule.split(' ')
          return [words.slice(0,5).join(' '),words.slice(5).join(' ')]
        }}),
      alone('Проверь запись','Покажи сохранённое расписание student. Сверь новое время и путь. Убедись, что старой строки больше нет.',
        'crontab -l','Выведи личную таблицу тем же способом, что перед правкой.',(s,p)=>p==='schedule'&&s.clock===s.requestedTime),
      alone('Утро следующего дня','Вечером разработчик обновил app.js. Учебные часы перешли на 30 декабря. Выведи файлы /opt/backups с временем. Найди вторую копию и убедись, что первая осталась.',
        'ls -lh /opt/backups/','У ls включи длинный формат. Время ночного запуска должно совпасть с расписанием.',seen('overnight'),{set:{night:true}}),
      goal('Отдельное место','Создай в домашней папке каталог restore-blog для проверки. При восстановлении не трогай рабочую версию сайта.',
        'mkdir -m 700 ~/restore-blog','Используй mkdir. Можно сразу ограничить доступ владельцем через -m 700.',s=>s.folder),
      show('Верни файл из копии','Из утреннего архива извлеки app.js в проверочную папку. После -C укажи папку назначения, имя внутри архива сохрани с начальным ./',
        'tar -xzf '+blogPath(tomorrow)+' -C ~/restore-blog ./app.js',[['-xzf','Извлекает данные из сжатого архива'],['-C','Куда распаковывать'],['./app.js','Имя из списка tar']],(s,p)=>s.restored===tomorrow&&p==='extracted',{more:'Проверь дату архива. Нужна версия после ночного запуска.'}),
      alone('Сравни с сайтом','Сравни содержимое восстановленного app.js с файлом в /var/www/daymayr-blog. Важны данные, даже если имя и размер не изменились.',
        'diff -s ~/restore-blog/app.js /var/www/daymayr-blog/app.js','Передай diff два пути к app.js. При совпадении diff молчит. С флагом -s он напечатает подтверждение.',seen('same'),{parts:[['diff -s','Показывает разницу или подтверждает совпадение файлов']]})
    ]
  }

  const backupDir='/var/backups/saad_store',site='/var/www/saad_store'
  const prefix=backupDir+'/saad_store-backup-',fresh=prefix+today+'.tar.gz'
  const previous=prefix+'2026-12-28.tar.gz',expired=prefix+'2026-12-18.tar.gz'
  const mask='saad_store-backup-*.tar.gz',members='saad_store/\nsaad_store/index.html\nsaad_store/config.php\norders.sql'
  const orderRows='id\ttitle\n1\tПальто\n2\tШарф'
  const preview='find '+backupDir+" -maxdepth 1 -type f -name '"+mask+"' -mtime +7 -print"
  // В этой задаче у tar один архив, один каталог и не более одного имени внутри.
  function storeTar(s,cmd){
    const args=cmd.slice(4).split(' ')
    const flags={'--create':'c','--extract':'x','--list':'t','--gzip':'z','--verbose':'v','--file':'f','--to-stdout':'O'}
    let options='',file='',dir='',member=''
    for(let i=0;i<args.length;i++){
      const word=args[i]
      if(word==='-C'||word==='--directory'){
        if(dir||member||!args[i+1])return fail('Укажи каталог после -C до имени из архива.')
        dir=args[++i].replace(/\/$/,'')
      }else if(word.startsWith('-')||i===0){
        const letters=Object.hasOwn(flags,word)?flags[word]:word.replace(/^-/,'')
        if(!/^[cxtzOv]*f?$/.test(letters)||!letters)return null
        if(letters.endsWith('f')){
          if(file||!args[i+1])return fail('После -f нужен один путь к архиву.')
          file=args[++i]
        }
        options+=letters
      }else if(!member)member=word
      else return fail('В этой задаче работаем с одним источником или одним файлом из архива.')
    }
    const mode=options.replace(/[^cxt]/g,''),stdout=options.includes('O'),verbose=options.includes('v')
    if(!file||mode.length!==1||stdout&&mode!=='x')return fail('Выбери одно действие tar, укажи архив через -f. Вывод содержимого через -O относится к извлечению.')
    const siteFiles=members.split('\norders.sql')[0],siteArchive=['~/site.tar.gz','site.tar.gz','./site.tar.gz'].includes(file)
    if(mode==='c'){
      if(!options.includes('z')||!siteArchive||dir!=='/var/www'||member.replace(/\/$/,'')!=='saad_store')
        return fail('Для пробы нужен сжатый site.tar.gz в домашней папке. Перейди через -C в /var/www и передай имя папки сайта.')
      return {patch:{siteOnly:true},out:verbose?siteFiles:''}
    }
    const old=file===previous,own=siteArchive&&s.siteOnly
    if(!old&&!own&&!(file===fresh&&s.fresh))return fail('Сверь путь и дату архива.','tar (child): '+file+': Cannot open: No such file or directory')
    const sql='CREATE TABLE orders (id INT PRIMARY KEY, title VARCHAR(80));'+(old?'':"\nINSERT INTO orders VALUES (1,'Пальто'),(2,'Шарф');")
    if(mode==='t'){
      if(dir||member)return fail('Запроси полный список архива без выбора отдельного имени.')
      const list=own?siteFiles:members
      const sizes=[0,318,94,new TextEncoder().encode(sql+'\n').length]
      const out=verbose?list.split('\n').map((name,i)=>(i?'-rw-------':'drwx------')+' student/student '+sizes[i]+' '+(old?'2026-12-28':today)+' 03:00 '+name).join('\n'):list
      return {out,proof:own?'site-only':old?'old-list':'new-list'}
    }
    if(stdout){
      if(own||member!=='orders.sql')return fail('Укажи orders.sql из комплекта с базой. В отдельной копии сайта дампа нет.')
      return {proof:old?'empty-dump':'full-dump',out:(verbose?'orders.sql\n':'')+sql}
    }
    if(dir!=='~/restore'||member)return fail('Для чтения SQL в терминале нужен -O. Для восстановления извлеки весь комплект через -C в отдельную папку ~/restore.')
    if(!s.folder)return fail('Создай отдельную папку с правами 700.','tar: /home/student/restore: Cannot open: No such file or directory')
    if(old||own)return fail('Нужен свежий комплект. Во вчерашнем дампе есть только структура, а в копии сайта нет SQL.')
    return {patch:{extracted:true},out:verbose?members:''}
  }
  function mysqlBackup(s,input,form){
    if(form){
      const f=input.split('|').map(v=>v.trim().replace(/ +/g,' '))
      if(f.length!==3)return fail('Заполни команду дампа, путь к сайту и отдельный фильтр имени архивов.')
      if(!f[0]||f[0]==='mysqldump saad_store_db')return fieldError(0,'По умолчанию mysqldump блокирует таблицы. Для снимка InnoDB без остановки приёма заказов добавь --single-transaction.')
      if(!['--single-transaction','mysqldump --single-transaction saad_store_db'].includes(f[0]))
        return fieldError(0,'Замени --no-data одним ключом для снимка InnoDB с данными. Имя базы уже есть в скрипте. Пароль здесь не вводи.')
      if(f[1].replace(/\/$/,'')!==site)return fieldError(1,'Нужен каталог сайта saad_store под /var/www. Файлы блога в этот комплект не входят.')
      if(f[2].replace(/^(['"])(.+)\1$/,'$2')!==mask)return fieldError(2,'Фильтр обязан оставить только архивы этого магазина. Укажи его точный префикс, звёздочку вместо даты и окончание .tar.gz.')
      if(!s.siteOnly)return fail('Сначала проверь путь к сайту, создав отдельную копию его файлов.')
      if(!s.preview)return fail('Сначала проверь список кандидатов на ротацию без удаления.')
      return {patch:{configured:true,checked:false},out:'Источник SQL: saad_store_db\nФайлы: '+site+'\nРотация: '+mask+' · -mtime +7'}
    }
    const c=home(input).replace(/ (?:\.\/)?(restore|backup\.sh)(?=\/| |$)/g,' ~/$1'),cmd=c.replace(/^sudo /,'')
    if(cmd.startsWith('mysqldump ')){
      if(!s.demo||!s.slots||!s.slot)return fail('Сначала подготовь таблицу slots с номером примерки. Заказы магазина выгружает отдельный скрипт.')
      const args=cmd.split(' ').slice(1).map(a=>a.replace(/^(['"])(.+)\1$/,'$2'))
      const names=args.filter(a=>!a.startsWith('--'))
      if(!['fitting_demo','fitting_demo slots'].includes(names.join(' '))||
        args.some(a=>a.startsWith('--')&&!['--single-transaction','--quick','--no-data'].includes(a)))
        return fail('Выгружай только fitting_demo в терминал. Укажи ключ для снимка и имя базы без перенаправления в файл.')
      const schema='CREATE TABLE slots (id INT PRIMARY KEY) ENGINE=InnoDB;'
      if(args.includes('--no-data'))return {out:schema,proof:'schema-only',more:'Структура есть, но нет INSERT. Убери ключ, который исключает данные.'}
      if(!args.includes('--single-transaction'))return fail('Приём примерок продолжается. Добавь ключ для согласованного снимка InnoDB без блокировки таблиц.')
      return {out:schema+'\nINSERT INTO slots VALUES (7);',proof:'slot-dump'}
    }
    const sql=/^mysql (?:(saad_store_db|saad_store_restore|fitting_demo) )?-e (['"])([^'"]+)\2$/.exec(cmd)
    if(sql){
      if(!c.startsWith('sudo '))return fail('На mysql-01 для локального администрирования MySQL нужен sudo.')
      const [,database,,statement]=sql
      const query=statement.trim().replace(/;$/,'').trimEnd().replace(/ +/g,' ')
      // На учебном Linux имена баз и таблиц чувствительны к регистру, ключевые слова SQL нет.
      if(query.match(/\b(?:slots|orders|saad_store_restore)\b/gi)?.some(name=>name!==name.toLowerCase()))
        return fail('Сверь регистр имени базы и таблицы. На этом сервере они записаны строчными буквами.')
      if(database==='fitting_demo'){
        if(!s.demo)return fail('Сначала проверь восстановленные заказы. Для примерок будет отдельная пустая база.')
        if(/^SHOW TABLES$/i.test(query))
          return s.slots?{out:'Tables_in_fitting_demo\nslots',proof:'slots'}:{out:'',proof:'no-slots'}
        if(/^CREATE TABLE slots ?\( ?id INT PRIMARY KEY ?\)$/i.test(query)){
          if(s.slots)return fail('Таблица уже создана. Проверь её через SHOW TABLES в базе fitting_demo.')
          return {patch:{slots:true},proof:'slots'}
        }
        if(!s.slots)return fail('Сначала создай таблицу slots с целочисленным ключом id.')
        const read=/^SELECT (?:id|\*) FROM slots$/i
        const [insert,verify,...extra]=query.split(';').map(q=>q.trim())
        if(/^INSERT INTO slots(?: ?\(id\))? VALUES ?\( ?7 ?\)$/i.test(insert)){
          if(extra.length||verify!==undefined&&!read.test(verify))return fail('После вставки можно только прочесть номер из slots. Проверь вторую инструкцию. Тренажёр оставил таблицу без изменений.')
          if(s.slot)return fail('Седьмой номер уже занят. Проверь сохранённую строку через SELECT.')
          if(verify)return {patch:{slot:true},out:'id\n7',proof:'slot'}
          return {patch:{slot:true},more:'Строка добавлена. Прочти номер из slots в той же базе.'}
        }
        if(read.test(query))return {out:s.slot?'id\n7':'',proof:s.slot?'slot':'empty-slots'}
        return fail('В этой пробе у slots один столбец id. В VALUES нужен только номер примерки из заявки.')
      }
      if(!database&&/^CREATE DATABASE (?:IF NOT EXISTS )?saad_store_restore$/i.test(query)){
        if(s.db&&!/IF NOT EXISTS/i.test(query))return fail('Тестовая база уже есть. Убедись через SHOW TABLES, что она пустая.','ERROR 1007 (HY000): Can\'t create database \'saad_store_restore\'; database exists')
        return {patch:{db:true},proof:'restore-db'}
      }
      if(!database)return fail('Используй новое имя saad_store_restore. Рабочую базу не меняем.')
      const copy=database==='saad_store_restore'
      if(copy&&!s.db)return fail('Сначала создай отдельную базу для проверки.',"ERROR 1049 (42000): Unknown database 'saad_store_restore'")
      if(/^SHOW TABLES$/i.test(query))return {out:copy&&!s.imported?'':'Tables_in_'+database+'\norders',proof:copy?s.imported?'tables':'empty-db':'schema'}
      if(/^SELECT (?:id, ?title|\*) FROM orders(?: (?:LIMIT 5|ORDER BY id))?$/i.test(query)){
        if(copy&&!s.imported)return fail('Таблица не восстановлена. Направь в новую базу SQL из свежего архива.',"ERROR 1146 (42S02): Table 'saad_store_restore.orders' doesn't exist")
        return {out:orderRows+(!copy&&s.fresh?'\n3\tПерчатки':''),proof:copy?'restored-rows':'live-rows'}
      }
      return null
    }
    const redirect=/^mysql ([^\s<]+) ?< ?(.*)$/.exec(cmd)
    if(redirect){
      const source=home(redirect[2]).replace(/^(?:\.\/)?restore\//,'~/restore/')
      if(redirect[1]!=='saad_store_restore'||source!=='~/restore/orders.sql')
        return fail('Импорт разрешён только в отдельную saad_store_restore из проверенного orders.sql. Исходная база должна остаться нетронутой.')
      if(!c.startsWith('sudo '))return fail('Для подключения к MySQL здесь нужен sudo. Файл читает твоя оболочка.')
      if(!s.db)return fail('Сначала создай пустую базу saad_store_restore.')
      if(!s.extracted)return fail('Дамп нужно получить именно из нового архива. Проверь каталог restore.')
      if(s.imported)return fail('Пробный импорт уже выполнен. Проверь восстановленную базу через SHOW TABLES без повторной загрузки.')
      return {patch:{imported:true},proof:'imported'}
    }
    if(cmd.replaceAll('"',"'")===preview||cmd.replaceAll('"',"'")+' -print'===preview)
      return {proof:'preview',patch:{preview:true},out:s.fresh?'':expired}
    if(cmd.startsWith('find '))return fail('Ограничь поиск первой глубиной, обычными файлами, маской только этого магазина и возрастом +7. Нужен предварительный список без удаления.')
    if(/^ls (?:-lh? )?\/var\/backups\/saad_store\/?$/.test(cmd)){
      const paths=[backupDir+'/blog-2026-12-12.tar.gz',s.fresh?fresh:expired,previous]
      return {out:paths.sort().map(p=>(cmd.startsWith('ls -')?'-rw------- 1 student student 1.8K Dec '+p.slice(-9,-7)+' 03:00 ':'')+p.split('/').at(-1)).join('\n'),proof:s.fresh?'rotation':'directory'}
    }
    if(cmd==='bash -n ~/backup.sh')return {patch:{checked:true},proof:'syntax',more:'Синтаксис проверен. Теперь запусти скрипт от student.'}
    if(['~/backup.sh','bash ~/backup.sh','./backup.sh'].includes(c)){
      if(!s.configured||!s.preview||!s.checked)return fail('Проверь отбор старых копий, настройки дампа и синтаксис скрипта перед запуском.')
      if(s.fresh)return fail('Сегодняшняя копия уже есть. Проверь её без перезаписи через tar -tzf '+fresh+'.')
      return {patch:{fresh:true},proof:'fresh',out:'Архив проверен: '+fresh+'\nРотация: 1 архив'}
    }
    if(cmd.startsWith('tar ')){
      const result=storeTar(s,cmd)
      if(c.startsWith('sudo ')&&result?.patch)return fail('Учебные копии принадлежат student. Создавай и извлекай их без sudo.')
      return result
    }
    if(/^mkdir (?:-p )?-m 0?700 ~\/restore\/?$/.test(c))return restoreFolder(s,c,'restore')
    if(c.startsWith('mkdir '))return fail('Для конфигурации и дампа нужна закрытая папка restore в домашнем каталоге. Укажи владельцу все права, остальным никаких.')
    const compare=/^(diff(?: -s)?|cmp) (?:~\/restore\/saad_store\/(index\.html|config\.php) \/var\/www\/saad_store\/\2|\/var\/www\/saad_store\/(index\.html|config\.php) ~\/restore\/saad_store\/\3)$/.exec(c)
    if(compare){
      if(!s.extracted)return fail('Сначала распакуй проверенную копию отдельно от рабочего сайта.')
      const file=compare[2]||compare[3]
      return {out:compare[1]==='diff -s'?'Files '+filePair(input).join(' and ')+' are identical':'',proof:'same-'+file}
    }
    return null
  }

  const backupLesson={
    start:{siteOnly:false,preview:false,configured:false,checked:false,fresh:false,folder:false,extracted:false,db:false,imported:false},
    prompt:'student@mysql-01:~',complete:[site,backupDir,previous,fresh,'~/backup.sh','~/restore/','~/restore/orders.sql','saad_store_db','saad_store_restore','fitting_demo'],
    end:['Файлы и заказы вернулись из архива','Мы проверили строки из дампа. Для защиты от поломки диска нужна ещё одна проверенная копия на другом носителе. На сервере восстанови свою таблицу в отдельной базе. В самопроверке вспомни режимы tar.'],
    panels:s=>[
      ['mysql-01 · копии',[['Вчера','Файлы и SQL'],...(s.configured?[['Выгрузка',s.demo?'Заказы · снимок InnoDB':'mysqldump --single-transaction saad_store_db']]:[]),
        ['Ротация',s.fresh?'Архив за 18 декабря убран':s.preview?'Кандидат · '+expired.split('/').at(-1):'Нет списка'],
        ['Сегодня',s.fresh?'Сайт и дамп':s.siteOnly?'Только сайт':'Нет архива',!s.fresh],['Чужая копия','Сохранена']]],
      ['Пробное восстановление',[['Файлы сайта',s.extracted?'Извлечены отдельно':'Не извлечены',s.fresh&&!s.extracted],['Тестовая база',s.imported?'Дамп загружен':s.db?'Пустая':'Ещё не создана',s.extracted&&!s.imported],['Исходная база',s.fresh?'Заказ №3 принят во время выгрузки':'Принимает заказы'],
        ...(s.demo?[['fitting_demo',s.slot?'slots · примерка №7':s.slots?'slots · нет строк':'Нет таблиц']]:[])]]
    ],
    run:withArchives(mysqlBackup),
    steps:[
      show('С чем сравнить копию','Амина просит вернуть заказы DAYMAYR с тестового сайта saad_store. На mysql-01 прочти исходные заказы. Запомни номера и названия. Восстанавливать будем в другую базу.',
        'sudo mysql saad_store_db -e "SELECT id, title FROM orders"',[['mysql saad_store_db','Клиент MySQL и рабочая база учебного магазина'],['-e','Выполнить SQL из кавычек и выйти'],['SELECT … FROM orders','Выбрать номера и названия заказов']],seen('live-rows')),
      goal('Вчерашняя копия','Посмотри список файлов во вчерашнем архиве saad_store-backup-2026-12-28.tar.gz из /var/backups/saad_store. Владелец копий — student. Найди дамп, выгрузку базы в SQL.',
        'tar -tzf '+previous,'Попроси tar вывести список без распаковки. Полный путь можно дополнить клавишей Tab.',seen('old-list')),
      show('Почему заказов нет','Прочти orders.sql прямо из архива. В этой маленькой базе CREATE TABLE описывает структуру, INSERT добавляет заказы. Проверь, есть ли оба вида строк.',
        'tar -xOzf '+previous+' orders.sql',[['-x','Извлекает выбранный файл'],['-O','Заглавная O направляет содержимое в терминал'],['orders.sql','Только учебный дамп с вымышленными данными']],seen('empty-dump')),
      show('Сделай копию файлов','Старый скрипт выгрузил только схему. Отдельно упакуй файлы сайта с путями от папки saad_store. В домашней папке маска 077, имя site.tar.gz свободно.',
        'tar -czf ~/site.tar.gz -C /var/www saad_store',[['-czf','Создать сжатый архив с указанным именем'],['-C /var/www','Перейти в родительский каталог источника'],['saad_store','Внутри архива останется относительный путь']],s=>s.siteOnly),
      show('Кто попадёт под ротацию','Перед включением очистки посмотри кандидатов. В папке есть чужая копия блога. Выбирай только обычные файлы своего магазина старше семи полных суток по правилам find.',
        preview,[['-maxdepth 1 -type f','Только обычные файлы этого каталога'],['-name','Кавычки передают маску программе find'],['-mtime +7','Больше семи полных 24-часовых интервалов, начиная с восьми'],['-print','Только вывод. Ничего не удаляет']],seen('preview')),
      show('Верни данные в дамп','В backup.sh замени --no-data ключом для снимка заказов без блокировки таблиц. Проверенные путь и маска уже перенесены. После проверки архива скрипт заменит -print на -delete в том же отборе.',
        '--single-transaction|'+site+'|'+mask,[['mysqldump','Записывает структуру и строки в orders.sql в закрытой папке'],['--single-transaction','Читает данные InnoDB на момент снимка. Если заказ №3 подтвердят позже, во время выгрузки, в этот дамп он не попадёт'],['Маска','Оставь префикс магазина и расширение. Вместо даты укажи *. Глубина и возраст уже заданы.']],s=>s.configured,
        {form:edit('Ключ в mysqldump … saad_store_db','Каталог сайта · полный путь внутри /var/www','-name · найден '+expired.split('/').at(-1)),
          groups:[[0,'Снимок базы'],[1,'Файлы сайта и ротация']],values:['--no-data',site,mask]}),
      goal('Собери новую копию','Проверь синтаксис ~/backup.sh и запусти его от student. Доступ для локального дампа уже настроен. Скрипт проверяет чтение нового архива перед заменой и ротацией.',
        'bash -n ~/backup.sh && ~/backup.sh','После проверки Bash выполни подготовленный файл без аргументов. Если копия уже есть, проверь её состав через tar.',(s,p)=>s.fresh&&['fresh','rotation','new-list'].includes(p),{checkNext:true,more:'Проверь синтаксис и запусти скрипт без аргументов.'}),
      goal('Сверь ротацию','Посмотри содержимое /var/backups/saad_store. Архив от 18 декабря должен исчезнуть, вчерашняя копия и чужой архив блога должны остаться. Найди сегодняшнее имя.',
        'ls -lh '+backupDir,'Выведи список файлов в каталоге, который проверяли через find.',seen('rotation')),
      alone('Проверь комплект','Проверь список внутри нового архива от 29 декабря. Нужны оба файла сайта и orders.sql. Не перепутай с отдельной копией site.tar.gz.',
        'tar -tzf '+fresh,'У `tar` ключ `t` покажет список без распаковки, `z` означает gzip, после `f` нужен путь к архиву. Имя возьми из последнего списка.',seen('new-list')),
      alone('Дамп с данными','Пока шла выгрузка, купили перчатки. Выведи orders.sql из свежего архива. Сравни номера в INSERT с заказами, которые уже были в базе в момент снимка.',
        'tar -xOzf '+fresh+' orders.sql','Сочетай извлечение и вывод в терминал. В конце укажи имя SQL из архива.',seen('full-dump')),
      goal('Закрытая папка','Создай в домашнем каталоге новую папку restore. Доступ к данным и конфигурации нужен только владельцу. Задай режим сразу при создании.',
        'mkdir -m 700 ~/restore','У mkdir есть флаг -m для режима. Доступ владельца — rwx, остальные без прав.',s=>s.folder),
      goal('Распакуй отдельно','Извлеки проверенный архив целиком в ~/restore. Не меняй файлы в /var/www. Здесь архив создан твоим скриптом, его пути проверены.',
        'tar -xzf '+fresh+' -C ~/restore','После пути к архиву укажи -C и новую закрытую папку. Для извлечения на диск флаг O не нужен.',s=>s.extracted),
      show('Побайтовая проверка','Сравни восстановленную главную с оригиналом. При совпадении cmp молчит. При различии укажет место первой разницы, не выводя всё содержимое.',
        'cmp ~/restore/saad_store/index.html /var/www/saad_store/index.html',[['cmp','Сравнивает два файла по байтам'],['Первый путь','Файл из распакованной копии'],['Второй путь','Рабочий оригинал']],seen('same-index.html')),
      alone('Сверь второй файл','Проверь совпадение восстановленного config.php с исходным. Содержимое конфигурации в терминал не выводи.',
        'cmp ~/restore/saad_store/config.php /var/www/saad_store/config.php','Используй ту же пару каталогов и имя второго файла из архива.',seen('same-config.php')),
      goal('Новая база','Создай пустую базу saad_store_restore рядом с рабочей. Подключись к MySQL через sudo. Не меняй и не очищай исходную базу.',
        'sudo mysql -e "CREATE DATABASE IF NOT EXISTS saad_store_restore"','Вспомни SQL из установки блога. Если создал базу заранее, через SHOW TABLES проверь, что она пустая.',(s,p)=>s.db&&['restore-db','empty-db','tables'].includes(p)),
      show('Пробный импорт','Загрузи доверенный orders.sql из папки восстановления в новую базу. В этом дампе нет переключения базы. Перед импортом проверь имя назначения.',
        'sudo mysql saad_store_restore < ~/restore/orders.sql',[['saad_store_restore','Отдельная база для проверки'],['<','Оболочка подаёт файл на стандартный ввод клиента'],['orders.sql','Дамп, извлечённый из свежего архива']],(s,p)=>s.imported&&['imported','tables'].includes(p)),
      alone('Проверь оба заказа','Запроси номера и названия из orders в восстановленной базе. Сверь со списком до выгрузки. Новый заказ остался в рабочей базе и попадёт в следующий снимок.',
        'sudo mysql saad_store_restore -e "SELECT id, title FROM orders"','Повтори первый запрос, изменив базу на тестовую. Проверь номера 1 и 2.',seen('restored-rows')),
      show('Пустая база примерок','Как подготовить данные для следующей проверки копий? В отдельной пустой базе fitting_demo создай таблицу slots для номеров примерок. Номера должны быть целыми и не повторяться.',
        'sudo mysql fitting_demo -e "CREATE TABLE slots (id INT PRIMARY KEY)"',[['CREATE TABLE slots','Создаёт пустую таблицу'],['id INT','Столбец для целого номера'],['PRIMARY KEY','Запрещает повтор и пустое значение']],(s,p)=>s.slots&&['slots','empty-slots','slot'].includes(p),{set:{demo:true},checkNext:true}),
      alone('Одна примерка','В fitting_demo добавь в slots номер 7. Затем прочти номер из таблицы. Можно вызвать клиент дважды или разделить две инструкции SQL точкой с запятой внутри кавычек. Вспомни INSERT из дампа.',
        'sudo mysql fitting_demo -e "INSERT INTO slots VALUES (7)" && sudo mysql fitting_demo -e "SELECT id FROM slots"',
        'После INSERT INTO идёт имя таблицы, после VALUES — одно число в скобках. Для проверки выбери столбец id.',seen('slot'),{more:'Таблица без строк даёт пустой результат. Добавь номер и запроси его ещё раз.'}),
      alone('Копия для примерок','Магазин принимает новые записи. Выведи в терминал согласованный снимок базы fitting_demo со строками без блокировки таблицы InnoDB. Найди номер 7 в сокращённом выводе. Доступ для дампа уже настроен.',
        'mysqldump --single-transaction fitting_demo','Вспомни ключ для снимка в backup.sh. После mysqldump укажи его и имя базы примерок. Проверь, что за CREATE TABLE следует INSERT.',
        (s,p)=>s.demo&&s.slots&&s.slot&&p==='slot-dump')
    ]
  }

  const monitor='~/istore/server_monitor.sh',stats='~/istore/file_stats.sh',queueMonitor='~/istore/queue_monitor.sh'
  const report='/tmp/my_report.txt',evening='/tmp/evening.txt'
  const help='Использование: /home/student/istore/server_monitor.sh [--disk N] [--mem N] [--output FILE]\n--disk N       Порог диска в % (80)\n--mem N        Порог памяти в % (80)\n--output FILE  Сохранить отчёт в файл\n-h, --help     Показать справку'
  function readings(s,disk,mem){
    const warnings=[s.disk>=disk,s.mem>=mem,!s.fixed]
    const flag=i=>warnings[i]?'[ВНИМАНИЕ] ':'[OK] '
    const alerts=['Диск','Память','SSH'].filter((_,i)=>warnings[i]).join(', ')
    return {code:alerts?1:0,alerts:alerts||'Нет',text:[
      'Использование дисков · '+flag(0)+'/ занято '+s.disk+'%',
      'Использование памяти · '+flag(1)+'Занято '+s.mem+'%',
      'CPU · Load average: '+(s.mem>80?'1.20':'0.42'),
      'Проверка сервисов',flag(2)+(s.fixed?'ssh: active':'sshd: unit not found'),
      'Топ-5 по памяти · PID  %MEM COMMAND','421  '+(s.mem>80?'37.5':'18.1')+' mysqld','602  6.0 php-fpm','605  4.5 php-fpm','167  1.2 systemd-journal','530  0.9 nginx'
    ].join('\n')}
  }
  const normal=(s,key)=>{
    const file=s.reports[key],morning=key===report
    return file?.disk===80&&file.mem===80&&file.used===(morning?58:91)&&file.code===(morning?0:1)
  }
  const redo=key=>'Заново сохрани '+key+' с обычными порогами, без --disk и --mem. Затем повтори проверку.'
  const bothReports=s=>normal(s,report)&&normal(s,evening)
  function monitorRun(s,c,form){
    if(form){
      const f=c.split('|').map(v=>v.trim())
      if(s.queue&&!s.queueArg){
        if(f.length!==2||!/^("?)\$(?:2|\{2\})\1$/.test(f[0]))return fieldError(0,'В паре --queue N первый аргумент — ключ. Для лимита нужен второй аргумент Bash.')
        if(f[1]!=='2')return fieldError(1,'Сосчитай аргументы пары. После shift в начале не должно остаться ни ключа, ни его значения.')
        return {patch:{queueArg:f[0]},proof:'queue-option'}
      }
      if(s.queue){
        if(f.length!==3||f[0]!=='0')return fieldError(0,'Пять заказов ещё не достигают порога. Вспомни код обычного запуска без предупреждений.')
        if(f[1]!=='1')return fieldError(1,'При равенстве порогу уже есть предупреждение. Настройки при этом верны.')
        if(f[2]!=='2')return fieldError(2,'Неизвестный ключ означает ошибку вызова. Для неё предусмотрен отдельный код.')
        return {patch:{queueCodes:f},proof:'queue'}
      }
      if(f.length!==3||!/^ssh(?:\.service)?$/.test(f[0]))return fieldError(0,'Сверь имя юнита через systemctl. В этой Ubuntu процесс sshd запущен службой ssh.')
      if(f[1]!=='-ge')return fieldError(1,'Для целых чисел в [ ] используй «больше или равно» (-ge). При -gt ровно 80 пропустили бы.')
      if(f[2]!=='80')return fieldError(2,'В limit укажи порог 80 целым числом без знака процента.')
      if(s.fixed)return {out:'Параметры уже сохранены.'}
      return {patch:{fixed:true,checked:false},out:'unit='+f[0]+'\nlimit=80\nif [ "$used" -ge "$limit" ]; then warn "Диск"; fi'}
    }
    c=c.replace(/(^| )(?:\.\/)?istore\//g,'$1~/istore/')
    if(c==='bash -n '+monitor)return {patch:{checked:true},proof:'syntax'}
    if(c==='bash -n '+stats)return {patch:{statsOK:true},proof:'stats-syntax'}
    if(c==='df -h /')return {out:'Filesystem  Size  Used Avail Use% Mounted on\n/dev/sda2    20G   14G    6G  '+s.disk+'% /',proof:'usage'}
    if(/^systemctl (?:status|is-active) ssh(?:\.service)?$/.test(c))return {out:c.includes('is-active')?'active':'● ssh.service - OpenBSD Secure Shell server\n   Active: active (running)',proof:'ssh',patch:s.sshSeen?undefined:{sshSeen:true}}
    if(/^systemctl (?:status|is-active) sshd(?:\.service)?$/.test(c))return {bad:true,out:c.includes('status')?'Unit sshd.service could not be found.':'inactive',code:4,proof:'no-unit'}
    const [path,...words]=c.replace(/^bash /,'').match(/(?:"[^"]*"|'[^']*'|[^\s'"]+)+/g)||[]
    const args=words.map(word=>word.replace(/"([^"]*)"|'([^']*)'/g,'$1$2'))
    if(c.startsWith('bash ')&&path!==monitor&&path!==stats&&path!==queueMonitor)return fail('После bash укажи путь к скрипту. Для чтения отчёта вызови cat напрямую.')
    if(path===queueMonitor){
      if(!bothReports(s))return fail(redo(normal(s,report)?evening:report))
      if(!s.queue||!s.queueArg||!s.queueCodes)return fail('Сначала настрой разбор параметра очереди и коды в копии монитора.')
      if(args.length!==2||args[0]!=='--queue'||!/^[1-9]\d{0,2}$/.test(args[1]))
        return {bad:true,code:Number(s.queueCodes[2]),out:'Нужен параметр --queue и целое число от 1 до 999.',proof:'bad-queue'}
      const orders=7,limit=Number(args[1]),warning=orders>=limit
      const code=Number(s.queueCodes[warning?1:0])
      return {out:(warning?'[ВНИМАНИЕ]':'[OK]')+' Заказов '+orders+', порог '+limit,bad:code!==0,code,
        proof:limit===s.queue?'queue-warning':'other-queue',patch:{queueTrial:{orders,limit,code}},
        more:limit!==s.queue?'Проверь лимит смены. Сейчас порог '+limit+', нужен '+s.queue+'.':undefined}
    }
    if(path===monitor){
      if(!s.checked)return fail('После последней правки сначала проверь синтаксис server_monitor.sh без запуска.')
      if(args.length===1&&['--help','-h'].includes(args[0]))return {out:help,proof:'help'}
      let disk=80,mem=80,output=''
      const flags=new Set()
      for(let i=0;i<args.length;i+=2){
        const opt=args[i],value=args[i+1]
        if(!['--disk','--mem','--output'].includes(opt))return {out:'Неизвестный параметр: '+opt+'\nИспользуйте --help',bad:true,code:2,proof:args.length===2&&opt==='--dsk'&&value==='1'?'unknown':'other-option'}
        if(flags.has(opt))return fail('Укажи каждый параметр только один раз.','Повтор параметра: '+opt,2)
        flags.add(opt)
        if(opt==='--output'){
          if(!value)return {bad:true,code:2,out:'Не указан файл для --output',proof:'bad-value'}
          if(![report,evening].includes(value))return fail('В этой задаче разрешены два учебных файла в /tmp. Проверь имя отчёта.')
          output=value
        }else{
          if(!/^(?:[1-9]\d?|100)$/.test(value))return {out:'Для '+opt+' нужно целое число от 1 до 100',bad:true,code:2,proof:'bad-value'}
          if(opt==='--disk')disk=+value
          else mem=+value
        }
      }
      if(output===report&&s.mem>80)return fail('Утренний замер нужен для сравнения. Используй отдельный файл вечерней смены.')
      if(output===evening&&s.queue&&(disk!==80||mem!==80))
        return fail('Вечерний отчёт нужен для сравнения. Для пробы с другими порогами убери --output.')
      const result=readings(s,disk,mem)
      const proof=output?'saved-'+output:!args.length?(s.fixed?'default':'false-alarm'):disk===1&&mem===1?'thresholds':'custom'
      const patch={alerts:result.alerts}
      if(output)patch.reports={...s.reports,[output]:{...result,disk,mem,used:s.mem}}
      return {proof,code:result.code,bad:result.code!==0,out:output?'Отчёт сохранён: '+output:result.text,patch,
        more:output&&(disk!==80||mem!==80)?redo(output):undefined}
    }
    if(path==='cat'&&args.length===1&&[report,evening].includes(args[0])){
      const file=s.reports[args[0]]
      return file?{out:file.text,proof:'read-'+args[0],patch:s.alerts===file.alerts?undefined:{alerts:file.alerts},more:!normal(s,args[0])?redo(args[0]):undefined}:
        fail('Файл ещё не создан. Запусти монитор с параметром --output и нужным путём.','cat: '+args[0]+': No such file or directory',1)
    }
    if(path===stats){
      if(!s.statsOK)return fail('Сначала проверь синтаксис второго скрипта.')
      if(!args.length||args.some(a=>![report,evening,'/nonexistent'].includes(a)))return fail('Передай пути к двум отчётам и тестовый путь /nonexistent.')
      const rows=args.map(file=>{
        const item=s.reports[file]
        if(!item)return file+': файл не найден'
        const text=item.text+'\n'
        return file+': строк '+(text.split('\n').length-1)+', слов '+text.trim().split(/\s+/).length+', символов '+Array.from(text).length
      })
      const complete=args.length===3&&new Set(args).size===3&&args[1]==='/nonexistent'
      return {out:rows.join('\n'),proof:complete?'stats':'partial',
        more:!complete?'Поставь /nonexistent между двумя отчётами. Строка статистики после пропуска подтвердит, что цикл продолжился.':
          !normal(s,evening)?redo(evening):!normal(s,report)?'В утренней копии нет исходного замера. Вернись к сохранению утреннего отчёта.':undefined}
    }
    return null
  }
  const monitoring={
    start:{checked:false,fixed:false,disk:70,mem:58,code:0,last:'',reports:{},statsOK:false},
    prompt:'student@linux-01:~',complete:[monitor,stats,queueMonitor,report,evening,'ssh','ssh.service'],
    end:['Предупреждение можно проверить','У этого монитора 0 означает норму, 1 — предупреждение, 2 — неверные параметры. В практике проверь оба скрипта и пять разделов файла. В самопроверке разберись с чужим скриптом, не запуская его.'],
    panels:s=>s.queue?[
      ['Копия монитора · Bash',[['Аргументы','--queue '+s.queue],
        ['Разбор ключа','case "$1" in\n  --queue) limit='+(s.queueArg||'…')+'; shift '+(s.queueArg?'2':'…')+' ;;\n  *) exit '+(s.queueCodes?.[2]||'…')+' ;;\nesac'],
        ['Порог','[ "$orders" -ge "$limit" ]']]],
      ['Очередь DAYMAYR',[['Лимит',s.queueArg?String(s.queue):'Лимит не задан'],
        ...[5,6].map(n=>[n+' заказов',!s.queueCodes?'Нет проверки':n>=s.queue?'Предупреждение · код '+s.queueCodes[1]:'Норма · код '+s.queueCodes[0]]),
        ['Незнакомый ключ',s.queueCodes?'Ошибка вызова · код '+s.queueCodes[2]:'Нет проверки'],
        ...(s.queueTrial?[['Новый замер','Заказов '+s.queueTrial.orders+', порог '+s.queueTrial.limit]]:[])]]]:[
      ['linux-01 · DAYMAYR',[['Диск',s.disk+'%'],['Память',s.mem+'%',s.mem>=80],['systemd',s.sshSeen?'ssh · active':'SSH не проверен',!s.sshSeen],
        ['Тревоги отчёта',s.alerts||'Нет замера',!!s.alerts&&s.alerts!=='Нет'],['Код команды',String(s.code),s.code!==0]]],
      ['Дежурная смена',[['Монитор',s.checked?'Синтаксис проверен':'Требуется проверка'],...[[report,'Утро'],[evening,'Вечер']].map(([key,title])=>[title,s.reports[key]?'Память '+s.reports[key].used+'% · код '+s.reports[key].code:'Файла нет'])]]
    ],
    run:withStatus(monitorRun),
    steps:[
      goal('Сначала без запуска','Амина получила сигнал о сбое SSH, хотя сервер DAYMAYR доступен. Команда DAYMAYR уже проверила код ~/istore/server_monitor.sh. Проверь синтаксис Bash, не запуская его.',
        'bash -n '+monitor,'После bash поставь флаг чтения без выполнения и путь ~/istore/server_monitor.sh.',seen('syntax')),
      show('Параметры монитора','`bash -n` проверяет только синтаксис. Даже с `--help` скрипт запускается, поэтому сначала нужно проверить сам код. В справке проверенного монитора найди пороги диска и памяти и способ сохранить отчёт в файл.',
        monitor+' --help',[['~/istore/server_monitor.sh','Запускает учебный монитор'],['--help','Показывает параметры и завершает работу']],seen('help')),
      goal('Откуда взялась тревога','Выполни монитор с обычными порогами, без аргументов. Найди строку из раздела сервисов. Сообщение unit not found указывает на имя службы.',
        monitor,'Введи путь к исполняемому скрипту без ключей.',seen('false-alarm')),
      goal('Сверь с systemd','На этой машине процесс называется sshd, а имя юнита заканчивается на ssh.service. Проверь через systemd, активна ли служба ssh.',
        'systemctl is-active ssh','Спроси состояние службы через is-active. При active перезапуск не нужен.',seen('ssh')),
      show('Исправь проверку','Служба активна. Перенеси её имя в скрипт. В условии [ ] для целых чисел включи предупреждение от 80% включительно. Функция warn отмечает тревогу и считает её.',
        'ssh|-ge|80',[['unit','Служба, которую опросит systemctl'],['-ge','Больше или равно. При -gt ровно 80 пропустили бы'],['80','Порог в процентах без знака %']],s=>s.fixed,{form:edit('unit','Оператор между $used и $limit','limit')}),
      goal('Обычный запуск','Проверь синтаксис и запусти монитор без параметров. Сверь SSH. Процент CPU измеряет занятость процессора. Load average — среднее число задач в работе, в очереди на CPU и в ожидании дискового ввода-вывода.',
        'bash -n '+monitor+' && '+monitor,'Сначала Bash с -n, затем сам исполняемый файл.',(s,p)=>p==='default'&&s.code===0),
      show('Тест предупреждений','Снизь оба порога до 1% только на один запуск. Реальная нагрузка не меняется. Проверь, что предупреждения появились в двух разделах.',
        monitor+' --disk 1 --mem 1',[['--disk 1','Предупреждать при занятости диска от 1%'],['--mem 1','Такой же временный порог для памяти']],seen('thresholds')),
      goal('Как узнает другая программа','Сразу после запуска выведи код возврата. У этого скрипта предупреждение даёт 1, нормальный отчёт даёт 0.',
        'echo $?','Переменная $? хранит код только последней команды.',seen('status-1-thresholds'),repeatStatus('thresholds',monitor+' --disk 1 --mem 1')),
      goal('Ошибка в параметре','Проверь, как скрипт реагирует на опечатку. Вместо параметра диска передай неизвестный --dsk со значением 1. Данные не должны попасть в отчёт.',
        monitor+' --dsk 1','Запусти тот же файл с намеренно укороченным именем ключа.',seen('unknown')),
      goal('Различи два отказа','Посмотри код предыдущего запуска. Для ошибки в параметрах разработчики выделили код 2. Такой сигнал требует исправить команду.',
        'echo $?','Выведи значение $? до любых других действий.',seen('status-2-unknown'),repeatStatus('unknown',monitor+' --dsk 1')),
      show('Утренний отчёт','Верни обычные пороги, просто не указывая их. Сохрани результат в /tmp/my_report.txt. В другой смене понадобятся сами показания.',
        monitor+' --output '+report,[['--output','Записать отчёт в указанный файл'],['/tmp/my_report.txt','Временный файл для сравнения замеров']],(s,p)=>p==='saved-'+report&&normal(s,report)),
      goal('Проверь файл','Прочти утренний файл. Нужны проценты диска и памяти, нагрузка CPU, состояние сервисов и пять процессов. Проверь, что ложного предупреждения по SSH больше нет.',
        'cat '+report,'Выведи целиком файл из /tmp. Проверь числа под заголовками.',(s,p)=>p==='read-'+report&&normal(s,report)),
      alone('Вечерний всплеск','Началась распродажа. Сохрани новый отчёт с обычными порогами в /tmp/evening.txt. Утренний файл должен остаться для сравнения.',
        monitor+' --output '+evening,'Передай путь вечернего файла после флага сохранения. Пороги менять не нужно.',(s,p)=>p==='saved-'+evening&&normal(s,evening),{set:{mem:91}}),
      alone('Какая метрика изменилась','Прочти вечерний файл. Найди строку с предупреждением и сравни занятость памяти с утренней. Служба SSH по-прежнему должна отвечать.',
        'cat '+evening,'Открой именно evening.txt из /tmp.',(s,p)=>p==='read-'+evening&&normal(s,evening)),
      alone('Другая программа','В ~/istore подготовлен второй скрипт file_stats.sh. Его цикл проходит по путям из "$@" и считает строки, слова и символы. Проверь синтаксис этого файла без запуска.',
        'bash -n '+stats,'Укажи новый файл после флага проверки Bash.',seen('stats-syntax')),
      alone('Проверь весь список','Передай file_stats.sh оба отчёта. Между ними поставь несуществующий путь /nonexistent. После сообщения о пропуске должна появиться статистика второго файла.',
        stats+' '+report+' /nonexistent '+evening,'После пути ~/istore/file_stats.sh перечисли файлы через пробел. Проверь, что цикл не оборвался на пропуске.',(s,p)=>p==='stats'&&normal(s,report)&&normal(s,evening)),
      goal('Новый ключ для очереди','Амина хочет следить за очередью заказов. В копии монитора case выбирает ветку по `$1`. Укажи аргумент для лимита после --queue и сколько аргументов убрать через shift, чтобы перейти к следующему ключу.',
        '"$2"|2','Ключ идёт первым, число вторым. Запиши позиционный аргумент для числа. После сдвига из списка должна исчезнуть вся пара.',seen('queue-option'),
        {set:{queue:6},form:edit('limit= · аргумент Bash','shift · сколько аргументов убрать'),parts:[['case "$1" in','Выбирает ветку по первому аргументу'],['--queue)','Здесь читаем значение лимита'],['shift 2','Убирает из начала списка ключ и значение'],['*)','Ветка для остальных ключей']]}),
      alone('Когда звать смену','Проверь копию с лимитом в шесть заказов. Предупреждение начинается при достижении порога. Какие коды получит смена для пяти заказов, для шести и при опечатке в ключе?',
        '0|1|2','Сопоставь три исхода с обычным запуском, предупреждением о памяти и ошибкой в имени ключа. Условие -ge включает равенство.',
        (s,p)=>p==='queue'&&!!s.queueCodes&&normal(s,report)&&normal(s,evening),
        {form:edit('Код · 5 заказов','Код · 6 заказов','Код · незнакомый ключ')}),
      alone('Семь заказов','В очереди уже семь заказов. Копия ~/istore/queue_monitor.sh прошла проверку синтаксиса. Запусти её с параметром --queue и лимитом смены в шесть заказов. Проверь предупреждение.',
        queueMonitor+' --queue 6','После имени скрипта передай ключ и число через пробел.',(s,p)=>p==='queue-warning'&&s.code===1&&bothReports(s)),
      alone('Код для смены','Сразу после предупреждения о семи заказах проверь код завершения. Сверь его с прогнозом для очереди, которая уже достигла лимита.',
        'echo $?','Выведи код предыдущей команды отдельной строкой. Даже очистка экрана меняет код.',
        (s,p)=>p==='status-1-queue-warning'&&bothReports(s),repeatStatus('queue-warning',queueMonitor+' --queue 6'))
    ]
  }
  return {5:bashLesson,10:automation,21:backupLesson,47:monitoring}
}