export default function chapter07(){
  const fail=(error,out='')=>({error,out})
  const noPipe=c=>fail('В этом тренажёре конвейеры не выполняются. '+(/^(?:sudo )?testparm\b/.test(c)?'Посмотри все секции через testparm -s.':'Запроси вывод одной команды без |.'))
  const seen=key=>(s,p)=>p===key
  const show=(name,text,cmd,parts,pass,options)=>({name,text,cmd,parts,pass,help:'show',...options})
  const goal=(name,text,cmd,hint,pass,options)=>({name,text,cmd,hint,pass,help:'goal',...options})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const edit=(...labels)=>labels.map((label,i)=>['field'+i,label])
  const fieldError=(i,error)=>({error,field:'field'+i})
  const prompt=s=>(s.user||'student')+'@'+s.machine+':~'
  const client={machine:'client-01',user:'student'},access={machine:'access-01'},guard={machine:'guard-01',user:'student'}
  const net={machine:'net-01'}
  const sudo=()=>fail('Для этого изменения нужны права администратора. Используй `sudo`.')
  const has=(s,p)=>s.ports.includes(p)
  const allowed=s=>s.ports.map(p=>p+'/tcp').join(', ')||'Правил нет'
  function firewall(s,c){
    if(/^(?:sudo )?systemctl is-enabled ufw(?:\.service)?$/.test(c))return {out:'enabled',proof:'boot'}
    if(!c.startsWith('sudo '))return fail('Даже для просмотра правил UFW нужны права администратора.','ERROR: You need to be root to run this script')
    const op=c.slice('sudo ufw '.length)
    if(op==='status'||op==='status verbose'){
      const verbose=op.endsWith(' verbose')
      if(!s.active)return {out:'Status: inactive',proof:'inactive'}
      const rows=s.ports.map(p=>(p+'/tcp').padEnd(13)+(verbose?'ALLOW IN':'ALLOW').padEnd(12)+'Anywhere')
      return {proof:verbose?'verbose':'status',out:'Status: active'+(verbose?'\nLogging: on (low)\nDefault: deny (incoming), allow (outgoing), disabled (routed)\nNew profiles: skip':'')+
        '\n\nTo           Action      From\n--           ------      ----\n'+rows.join('\n')}
    }
    if(op==='show added')return {out:'Added user rules (see \'ufw status\' for running firewall):\n'+s.ports.map(p=>'ufw allow '+p+'/tcp').join('\n'),proof:'added'}
    if(op==='enable'){
      if(!has(s,22)&&!s.reconnected)return fail('Тренажёр остановил включение. Сначала разреши действующий порт SSH и сохрани первый сеанс. Иначе после разрыва связи можешь потерять доступ.')
      return {patch:{active:true},out:'Firewall is active and enabled on system startup'}
    }
    if(op==='delete allow 22/tcp'||op==='delete allow ssh'||op==='delete allow OpenSSH'){
      if(!s.sudoOK||!s.reconnected||s.running!=='key'||!has(s,2222))return fail('Оставь правило для порта 22. Сначала проверь sudo на новом порту и повтори вход по ключу после окончательной настройки.')
      if(!has(s,22))return {out:'Could not delete non-existent rule'}
      return {patch:{ports:s.ports.filter(p=>p!==22)},out:'Rule deleted'}
    }
    if(op.startsWith('allow ')){
      if(/^(?:allow )(?:in )?(['"]).*\s.*\1$/.test(op))return fail('Кавычки объединили всё правило в один аргумент. Убери их вокруг нескольких слов. Отдельное имя профиля или номер с протоколом можно оставить в кавычках.')
      const spec=op.slice(6).replace(/^in /,'').replace(/^(['"])(.+)\1$/,'$2')
      const byService={OpenSSH:22,ssh:22,'ssh/tcp':22,http:80,https:443}
      const tcp=/^(?:(\d+)\/tcp|proto tcp to any port (\d+)|to any port (\d+) proto tcp)$/.exec(spec)
      const port=tcp?Number(tcp[1]||tcp[2]||tcp[3]):Object.hasOwn(byService,spec)?byService[spec]:0
      if(![22,80,443].includes(port)&&!(port===2222&&s.running))
        return fail('Ограничь разрешение нужным портом TCP. Номер без /tcp может открыть и UDP. Для стандартного SSH подходит профиль OpenSSH.')
      if(port===22&&s.running==='key')return fail('Переход завершён. Оставь только новый порт SSH.')
      if(has(s,port))return {out:'Skipping adding existing rule'}
      return {patch:{ports:[...s.ports,port]},out:s.active?'Rule added':'Rules updated'}
    }
    if(/^(disable|reset|deny|delete|default allow incoming|--force)\b/.test(op))return fail('Сохрани действующие правила и сеанс управления. На стенде добавляем только нужные разрешения.')
    return null
  }

  const root='/var/www/test_daymayr',testFile=root+'/price.txt'
  const directory=s=>s.dir&&s.owner&&s.writable
  const ready=s=>s.admin&&s.member&&directory(s)&&s.price&&s.active&&[22,80,443].every(p=>has(s,p))
  function roles(s,c,form){
    if(form)return null
    if(c.includes('|'))return noPipe(c)
    if(s.machine==='client-01'&&!c.startsWith('ssh '))return fail('На client-01 проверяй новое подключение. Правила UFW меняются на access-01.')
    c=c.replace(/^(sudo )?\/usr\/sbin\/ufw /,'$1ufw ')
    const command=c.replace(/^sudo /,'')
    if(/^(ufw |systemctl is-enabled ufw)/.test(command))return firewall(s,c)
    if(/^ssh (?:-p 22 )?student@192\.168\.56\.23(?: whoami)?$/.test(command)){
      if(s.active&&!has(s,22))return fail('Проверь, разрешён ли SSH в активных правилах.','ssh: connect to host 192.168.56.23 port 22: Connection timed out')
      if(!command.endsWith(' whoami'))return fail('Здесь SSH выполняет одну команду без интерактивного сеанса. Допиши whoami после адреса.')
      return {out:'student',proof:'remote'}
    }
    const identity=/^(groups|id|id -Gn|id -nG) (test_admin|test_dev)$/.exec(command)
    if(identity){
      const [,how,user]=identity,admin=user==='test_admin',num=admin?1002:1003
      if(!(admin?s.adminUser:s.dev))return fail('Такой учётки пока нет. Создай её с домашней папкой.',how.split(' ')[0]+': ‘'+user+'’: no such user')
      const extra=admin?s.admin&&'sudo':s.member&&'test_webapp'
      const names=[user,extra].filter(Boolean).join(' ')
      return {proof:user,out:how==='id'?'uid='+num+'('+user+') gid='+num+'('+user+') groups='+num+'('+user+')'+(extra?','+(admin?'27':'1004')+'('+extra+')':''):
        (how==='groups'?user+' : ':'')+names}
    }
    const rights=/^(?:ls -(?:ld|dl|l -d|d -l)|stat -c '%U:%G:%a') (\S+)$/.exec(command)
    if(rights&&[root,root+'/'].includes(rights[1])){
      if(!s.dir)return fail('Сначала создай каталог сайта.',"ls: cannot access '"+root+"': No such file or directory")
      const who=s.owner?'test_dev:test_webapp':'root:root'
      return {proof:'rights',out:command.startsWith('stat')?who+':'+(s.writable?'775':'755'):
        (s.writable?'drwxrwxr-x':'drwxr-xr-x')+' 2 '+who.replace(':',' ')+' 4096 Dec 20 09:00 '+root}
    }
    if(!c.startsWith('sudo ')&&/^(adduser|useradd|groupadd|addgroup|usermod|gpasswd|mkdir|chown|chmod|ufw)\b/.test(command))return sudo()
    const user=/^(adduser|useradd -m(?: -s \/bin\/bash)?|useradd -s \/bin\/bash -m) (test_admin|test_dev)$/.exec(command)
    if(user){
      const name=user[2],field=name==='test_admin'?'adminUser':'dev'
      if(s[field])return fail('Учётка уже есть. Проверь её через id '+name+'.',user[1].split(' ')[0]+": The user '"+name+"' already exists.")
      return {patch:{[field]:true},proof:name,out:user[1]==='adduser'?"Adding user '"+name+"' ...\nCreating home directory '/home/"+name+"' ...":''}
    }
    if(/^useradd /.test(command))return fail('Проверь логин и создай домашнюю папку. Для useradd нужен ключ -m, у adduser это поведение по умолчанию.')
    if(/^(?:groupadd|addgroup) test_webapp$/.test(command))return s.group?
      fail(s.member?'Разработчик уже в группе. Проверь членство через groups test_dev.':'Группа уже есть. Выполни только добавление test_dev в неё.',"groupadd: group 'test_webapp' already exists"):{patch:{group:true}}
    if(/^usermod -G /.test(command))return fail('Без добавления через -a можно заменить все дополнительные группы. Сохрани прежние членства.')
    const add=/^usermod (?:-aG|-a -G|--append --groups) (\S+) (\S+)$/.exec(command)
    const pair=/^(?:adduser|gpasswd -a) (\S+) (\S+)$/.exec(command)
    if(add||pair){
      const who=add?add[2]:pair[1],group=add?add[1]:pair[2]
      if(who==='test_dev'&&group==='sudo')return fail('Разработчику нужна запись в папку, а не права администратора. Добавь его только в рабочую группу.')
      if(who==='test_admin'&&group==='sudo')return s.adminUser?{patch:{admin:true}}:fail('Сначала создай учётку администратора.')
      if(who==='test_dev'&&group==='test_webapp'){
        if(!s.dev)return fail('Сначала заведи разработчика.')
        if(!s.group)return fail('Группа проекта ещё не создана.',"usermod: group 'test_webapp' does not exist")
        return {patch:{member:true},proof:'joined'}
      }
      return fail('Сверь роли. Администратор управляет системой, разработчик работает только с файлами проекта.')
    }
    if(['mkdir -p '+root,'mkdir '+root,'mkdir -p '+root+'/'].includes(command)){
      if(s.dir&&!command.includes(' -p '))return fail('Каталог уже есть. Проверь его владельца.',"mkdir: cannot create directory '"+root+"': File exists")
      return {patch:{dir:true}}
    }
    if(/^(?:chown|chmod) /.test(command)){
      if(!s.dir)return fail('Нет каталога приложения. Проверь путь и создай папку.')
      if(!command.endsWith(' '+root)&&!command.endsWith(' '+root+'/'))return fail('Меняем только каталог проекта. Сверь путь.')
      if(command.startsWith('chown ')){
        if(!s.group||!s.dev)return fail('Сначала нужны разработчик и группа проекта.')
        if(command.split(' ')[1]!=='test_dev:test_webapp'||command.split(' ').length!==3)return fail('Укажи владельца и рабочую группу через двоеточие. Вложенные файлы менять не нужно.')
        return {patch:{owner:true},more:!s.writable?'Владелец уже может писать при 755. Для остальных участников test_webapp добавь запись группе.':undefined}
      }
      if(!/^chmod (?:0?775|u=rwx,g=rwx,o=rx|ug=rwx,o=rx|g\+w) \S+$/.test(command))return fail('У группы должна быть запись. Остальным нужны только чтение и вход в каталог. Не разрешай запись всем.')
      return {patch:{writable:true}}
    }
    if(c==='sudo -u test_dev touch '+testFile){
      if(!s.dev)return fail('Сначала создай пользователя test_dev.','sudo: unknown user test_dev')
      if(!s.dir)return fail('Сначала создай папку проекта.')
      if(!s.owner)return {bad:true,proof:'denied',out:"touch: cannot touch '"+testFile+"': Permission denied"}
      return {patch:{price:true},proof:'created',more:!s.writable?'Файл создал владелец. Для коллег из группы ещё нет права записи в каталог.':undefined}
    }
    return null
  }

  const accountLesson={
    start:{...access,adminUser:false,admin:false,dev:false,group:false,member:false,dir:false,owner:false,writable:false,price:false,ports:[],active:false},
    prompt,complete:['test_admin','test_dev','test_webapp',root,testFile,'OpenSSH','ufw'],
    end:['Прайс можно обновлять, вход сохранён','У администратора есть sudo, разработчику хватает прав на папку. В самопроверке заведи нового коллегу и сохрани доступ по SSH. На сервере также проверь автозапуск UFW и вход с другой машины.'],
    panels:s=>[
      ['DAYMAYR · команда',[['Администратор',s.admin?'В sudo':s.adminUser?'Обычная учётка':'Нет учётки',!s.admin],
        ['Разработчик',s.member?'В группе проекта':s.dev?'Личная группа':'Нет учётки',s.admin&&!s.member],
        ['Каталог',s.dir?(s.owner?'test_dev:test_webapp':'root:root')+(s.writable?' 775':' 755'):'Отсутствует',s.member&&!directory(s)],
        ['Пробная запись',s.price?'price.txt создан':'Нет файла']]],
      ['access-01 · UFW',[['Фильтр',s.active?'Status: active':'Status: inactive',!s.active],['Входящие',s.active?'По умолчанию запрещены':'Фильтр не действует'],['Разрешения TCP',allowed(s)],['Управление',has(s,22)?'Правило есть':'Нет правила SSH',!has(s,22)]]]
    ],
    run:roles,
    steps:[
      show('С чего начинаем','Амина просит открыть портал DAYMAYR и дать разработчику обновлять прайс. На учебном access-01 есть UFW, сетевой фильтр. Проверь его состояние. Сеанс student по SSH оставь открытым.',
        'sudo ufw status',[['sudo','Разрешает читать системные правила'],['ufw','Управляет фильтрацией соединений'],['status','Показывает действующие правила']],(s,p)=>s.active?['status','verbose'].includes(p):p==='inactive'),
      show('Администратор','Заведи test_admin с домашним каталогом. В обычном терминале adduser задаст вопросы о пароле и профиле. Здесь диалог пропущен, вводить секреты не нужно.',
        'sudo adduser test_admin',[['adduser','Создаёт учётную запись и домашний каталог'],['test_admin','Логин для управления системой']],(s,p)=>s.adminUser&&p==='test_admin'),
      goal('Дай право на sudo','Добавь администратора в группу sudo, сохранив прежние группы. В новом сеансе он сможет выполнять административные задачи.',
        'sudo usermod -aG sudo test_admin','В usermod ключ -a добавляет, -G задаёт дополнительные группы. Последним укажи логин.',s=>s.admin),
      alone('Другая роль','Создай для разработчика test_dev отдельную учётку с домашней папкой. Административные права ему не выдавай.',
        'sudo adduser test_dev','Повтори создание пользователя с новым логином.',(s,p)=>s.dev&&p==='test_dev'),
      show('Группы разработчика','Проверь, в каких группах состоит test_dev. Сразу после создания у него только личная группа. Если пропустить логин, увидишь свои группы.',
        'groups test_dev',[['groups','Выводит имена групп пользователя'],['test_dev','Чью учётную запись проверяем']],seen('test_dev'),
        {next:(s,n)=>s.member?n+3:undefined}),
      goal('Команда проекта','Создай группу test_webapp и добавь в неё test_dev. Участникам будет нужна запись в общую папку. Сохрани их прежние группы.',
        'sudo groupadd test_webapp && sudo usermod -aG test_webapp test_dev','Если группы ещё нет, создай её через groupadd. Затем добавь разработчика в test_webapp, сохранив прежние группы.',(s,p)=>s.member&&['joined','test_dev'].includes(p),
        {checkNext:true,more:'Группа и членство — разные вещи. Убедись, что разработчик добавлен.'}),
      goal('Сверь назначения','Повтори проверку групп разработчика. В списке должна появиться группа проекта. Убедись, что ему не досталась sudo.',
        'groups test_dev','Передай команде проверки групп логин test_dev.',(s,p)=>s.member&&p==='test_dev'),
      goal('Папка портала','Создай каталог /var/www/test_daymayr от имени администратора. В этой системе с обычной маской 022 у нового каталога будут права 755.',
        'sudo mkdir -p '+root,'Используй mkdir. Ключ -p создаст недостающие родительские папки.',s=>s.dir),
      show('Проверка от лица разработчика','Создай пустой price.txt от имени разработчика. Пока каталог принадлежит root и имеет права 755, ожидаем Permission denied. Если уже сменил владельца, проверь, появился ли файл.',
        'sudo -u test_dev touch '+testFile,[['sudo -u test_dev','Администратор выполняет одну команду от имени разработчика'],['touch','Создаёт пустой файл, если его ещё нет']],(s,p)=>p==='denied'||p==='created'),
      goal('Дай доступ команде','Назначь папку test_dev и группе test_webapp. Владелец сможет создавать файлы уже при 755. Разреши запись и другим участникам группы. Остальным оставь только чтение и вход.',
        'sudo chown test_dev:test_webapp '+root+' && sudo chmod 775 '+root,'Сначала chown с парой через двоеточие, затем chmod. Для каталога rwx даёт 7, r-x даёт 5.',directory,{more:'Проверь и пару владельца с группой, и права на каталог.'}),
      goal('Проверь режим','Покажи права самой папки. У владельца действует первая тройка rwx. Для коллег из test_webapp нужна вторая rwx. Сверь имена и последнюю тройку r-x.',
        'ls -ld '+root,'Флаг -d у ls покажет каталог, -l добавит права и владельцев.',(s,p)=>directory(s)&&p==='rights'),
      alone('Повтори запись','Снова выполни touch для price.txt от имени test_dev. Так проверишь доступ владельца. Права группы мы сверили по второй тройке у каталога.',
        'sudo -u test_dev touch '+testFile,'Укажи пользователя после sudo -u и полный путь файла после touch.',(s,p)=>s.price&&p==='created'),
      show('Сохрани управление','Входящие без правила по умолчанию блокируются. До включения UFW разреши действующий SSH. На учебном сервере профиль OpenSSH соответствует TCP-порту 22.',
        'sudo ufw allow OpenSSH',[['allow','Разрешает входящие соединения по правилу'],['OpenSSH','Профиль стандартного SSH, эквивалент 22/tcp']],s=>has(s,22)),
      show('Порт витрины','Разреши обычный HTTP на TCP-порту 80. Правило разрешает соединение с сервисом, а запускать веб-сервер нужно отдельно.',
        'sudo ufw allow 80/tcp',[['80','Номер порта HTTP'],['/tcp','Ограничивает разрешение нужным транспортом']],s=>has(s,80)),
      alone('Защищённая витрина','Добавь такое же разрешение для HTTPS. На этом сервере он использует порт 443 и только TCP.',
        'sudo ufw allow 443/tcp','Укажи номер и протокол через косую черту.',s=>has(s,443)),
      show('Примени правила','Убедись, что SSH разрешён и есть доступ к консоли стенда. Включи UFW только на access-01. В реальном терминале после проверки правил подтверди запрос клавишей y.',
        'sudo ufw enable',[['enable','Включает фильтр сейчас и при загрузке. Здесь подтверждение уже дано']],s=>s.active),
      show('Сверь политику','Посмотри подробный статус. Здесь стенд только с IPv4. Проверь active, запрет входящих по умолчанию и три разрешения. Исходящие соединения разрешены.',
        'sudo ufw status verbose',[['status','Применённые правила'],['verbose','Добавляет политики по умолчанию и режим журнала']],(s,p)=>ready(s)&&p==='verbose'),
      alone('После перезагрузки','Проверь, включён ли автозапуск службы ufw через systemd. Убедись, что система напечатает enabled.',
        'systemctl is-enabled ufw','У systemctl есть отдельная проверка автозапуска. Её имя начинается с is-.',seen('boot')),
      alone('Второй вход','С client-01 узнай по SSH имя пользователя на 192.168.56.23. Ключ student подтверждает право входа. Сервер уже проверили по отпечатку — хешу его открытого ключа. Укажи удалённую команду после адреса.',
        'ssh student@192.168.56.23 whoami','После ssh укажи логин и адрес через @, затем команду whoami для выполнения на сервере.',(s,p)=>ready(s)&&p==='remote',{set:client,parts:[['ssh','Открывает защищённое соединение'],['student@…','Учётная запись и узел'],['whoami','Сервер выведет имя пользователя и закроет сеанс']]})
    ]
  }

  const keyFile='/home/secadmin/.ssh/authorized_keys',sshd='/etc/ssh/sshd_config'
  const sshFields=edit('Port · номера через пробел','PermitRootLogin · вход root','MaxAuthTries · попытки за сеанс','PasswordAuthentication · пароль','KbdInteractiveAuthentication · опрос')
  const portList=mode=>mode==='old'?[22]:mode==='dual'?[22,2222]:[2222]
  const sshValues=mode=>[portList(mode).join(' '),mode==='old'?'without-password':'no',mode==='old'?'6':'3',mode==='key'?'no':'yes','no']
  const sshForm={form:sshFields,values:s=>sshValues(s.draft),groups:[[0,'Порты и ограничения входа'],[3,'Пароль и опрос с клавиатуры']]}
  const sshCommand='ssh -o BatchMode=yes -i ~/.ssh/daymayr_lab -p 2222 secadmin@192.168.56.24'
  const validate='sudo sshd -t && sudo sshd -T'
  const apply='sudo systemctl daemon-reload && sudo systemctl restart ssh.socket ssh.service'
  function guardForm(s,c){
    const fields=c.split('|').map(v=>v.trim().toLowerCase())
    if(fields.length===6){
      const [service,port,retry,interval,ban,action]=fields
      if(!s.package)return fail('Сначала установи пакет fail2ban.')
      if(service!=='sshd')return fieldError(0,'Секция Fail2ban называется sshd, по имени фильтра попыток входа.')
      if(port!=='2222')return fieldError(1,'Сверь порт с действующим слушающим сокетом SSH после переезда.')
      if(retry!=='3')return fieldError(2,'В maxretry укажи число неудачных попыток с одного адреса.')
      if(!['600','10m'].includes(interval))return fieldError(3,'В findtime задай окно в десять минут. Укажи секунды или добавь m после числа минут.')
      if(!['3600','1h','60m'].includes(ban))return fieldError(4,'bantime задаёт длительность блокировки. Переведи час в секунды или используй суффикс h.')
      if(action!=='ufw')return fieldError(5,'В поле banaction укажи файрвол, который уже работает на guard-01.')
      if(s.jail)return {out:'Эти параметры уже сохранены.'}
      return {patch:{jail:true,jailTest:false},out:'[sshd]\nenabled = true\nbackend = systemd\nport = 2222\nmaxretry = 3\nfindtime = '+interval+'\nbantime = '+ban+'\nbanaction = ufw'}
    }
    if(fields.length!==5)return fail('Сверь все поля редактора SSH. Порты перечисли отдельно от параметров входа.')
    if(!s.backup||!s.secure)return fail('До правки нужны копия основного конфига и безопасные права на файл ключей.')
    if(!has(s,2222))return fail('Сначала разреши новый порт TCP в UFW. Старое правило пока оставь.')
    const [ports,rootLogin,tries,password,interactive]=fields
    const dual=/^(22[\s,]+2222|2222[\s,]+22)$/.test(ports)
    if(!dual&&ports!=='2222')return fieldError(0,'Каждый порт указывается один раз. Для перехода нужны старый и новый, после проверки остаётся только новый.')
    if(rootLogin!=='no')return fieldError(1,'Запрети прямой вход root через PermitRootLogin.')
    if(tries!=='3')return fieldError(2,'В MaxAuthTries ограничь число попыток аутентификации в одном соединении тремя.')
    if(interactive!=='no')return fieldError(4,'Отключи интерактивный запрос через клавиатуру. Иначе пароль может остаться доступным этим способом.')
    if(dual){
      if(s.sudoOK)return fieldError(0,'Новый вход уже проверен. Не возвращай старые настройки, оставь только новый порт.')
      if(password!=='yes')return fieldError(3,'На переходном этапе сохрани прежний способ входа до проверки ключа в новом сеансе.')
    }else{
      if(!s.sudoOK)return fieldError(0,'Пока оставь оба порта. Нужен проверенный вход secadmin на 2222 и проверка sudo из этого сеанса.')
      if(password!=='no')return fieldError(3,'Ключ проверен. Теперь отключи парольный вход по SSH. Локальный пароль для sudo сохранится.')
    }
    const mode=dual?'dual':'key'
    if(s.draft===mode)return {out:'Эти параметры уже сохранены.'}
    return {patch:{draft:mode,syntax:false,effective:false,generator:false},
      out:portList(mode).map(p=>'Port '+p).join('\n')+'\nPermitRootLogin no\nMaxAuthTries 3\nPasswordAuthentication '+password+'\nKbdInteractiveAuthentication no'}
  }
  function login(s,c){
    const args=c.slice(4).split(' ')
    let port,identity='',batch=false,who=false
    while(args[0]?.startsWith('-')){
      const arg=args.shift()
      if(arg==='-p'||/^-p\d+$/.test(arg)){
        if(port!==undefined)return fail('Укажи один порт. С двумя параметрами -p нельзя подтвердить, куда ты подключился.')
        port=arg==='-p'?args.shift():arg.slice(2)
      }
      else if(arg==='-i')identity=args.shift()
      else if(arg.startsWith('-o')){
        const option=(arg.slice(2)||args.shift()||'').replace(/^(['"])(.+)\1$/,'$2')
        if(!/^BatchMode=yes$/i.test(option))return fail('Для проверки ключа без диалога задай BatchMode=yes.')
        batch=true
      }
      else return null
    }
    port??='22'
    const target=args.shift()
    if(args.length===1&&args[0]==='whoami')who=true
    else if(args.length)return null
    if(!/^(secadmin|student)@192\.168\.56\.24$/.test(target)||!['22','2222'].includes(port))return fail('Проверь пользователя, адрес guard-01 и номер порта из заявки.')
    if(!has(s,+port))return fail('UFW не пропускает этот порт. Первый сеанс оставь открытым.','ssh: connect to host 192.168.56.24 port '+port+': Connection timed out')
    if(!portList(s.running).includes(+port))return fail('Правило есть, но порт пока не слушает. Проверь конфиг, ssh.socket и ssh.service.','ssh: connect to host 192.168.56.24 port '+port+': Connection refused')
    if(target.startsWith('student@')){
      if(identity)return fail('У student отдельный подготовленный ключ управления. Ключ secadmin ему не принадлежит.')
      if(!who)return fail('Для проверки ключа управления запроси whoami в той же строке SSH.')
      return {out:'student',proof:'student-'+port}
    }
    if(!['~/.ssh/daymayr_lab','/home/student/.ssh/daymayr_lab'].includes(identity))return fail('Для secadmin укажи клиентский ключ daymayr_lab через -i. Его открытая часть .pub уже установлена на сервере.')
    if(!batch&&s.running!=='key')return fail('Пароль ещё разрешён. Ключ -i выбирает файл, но не исключает запрос пароля. Повтори проверку с -o BatchMode=yes.')
    if(!s.secure){
      return {bad:true,proof:'key-denied',out:target+': Permission denied (publickey,password).'}
    }
    if(who){
      // После отключения пароля для следующего шага остаётся первый сеанс secadmin.
      if(port==='2222'&&s.running==='key'&&s.session===2222&&s.sudoOK)
        return {out:'secadmin',proof:'login-2222',patch:{reconnected:true}}
      return {out:'secadmin',proof:'who-'+port,more:'После whoami соединение закрывается. Для проверки sudo открой сеанс без удалённой команды.'}
    }
    if(port!=='2222')return fail('Это прежний порт. Сохрани первый сеанс и проверь новый порт 2222.')
    return {patch:{session:+port,reconnected:s.reconnected||s.running==='key'&&port==='2222'},
      out:'Welcome to Ubuntu 24.04 LTS\nsecadmin@guard-01:~$',proof:'login-'+port}
  }
  function secureServer(s,c,form){
    if(form&&s.keyRequest){
      const [source,target,action,...extra]=c.split('|').map(v=>v.trim())
      if(!/^(?:~|\/home\/student)\/\.ssh\/studio\.pub$/.test(source))return fieldError(0,'На сервер передают только открытую часть с окончанием .pub. Закрытый ключ остаётся на клиенте.')
      if(target!=='/home/editor/.ssh/authorized_keys')return fieldError(1,'Проверь домашнюю папку получателя. В его каталоге .ssh нужен список разрешённых ключей.')
      if(extra.length||!['добавить','дописать','>>'].includes(action?.toLowerCase()))return fieldError(2,'В списке уже есть действующий ключ. Допиши строку, чтобы сохранить прежний доступ.')
      return {patch:{keyPlan:true},proof:'public-only'}
    }
    if(form)return s.machine==='guard-01'?guardForm(s,c):null
    if(c.includes('|'))return noPipe(c)
    if(c.startsWith('ssh '))return s.machine==='client-01'?login(s,c):fail('Ключ находится на client-01. Используй второй терминал для подключения.')
    if(s.machine==='client-01')return fail('С клиента проверь вход по SSH. Серверный сеанс остаётся открытым на guard-01.')
    c=c.replace(/^(sudo )?\/usr\/sbin\/ufw /,'$1ufw ')
    const cmd=c.replace(/^sudo /,'')
    if(/^(ufw |systemctl is-enabled ufw)/.test(cmd))return firewall(s,c)
    if(cmd==='whoami'){
      if(!c.startsWith('sudo '))return {out:s.user,proof:'user'}
      if(s.user==='secadmin'&&s.session===2222)return {out:'root',patch:{sudoOK:true},proof:'elevated'}
      return {out:'root',proof:'other-user'}
    }
    if(cmd==='groups secadmin'||cmd==='id -Gn secadmin')return {out:(cmd.startsWith('groups')?'secadmin : ':'')+'secadmin sudo',proof:'secadmin'}
    if(!c.startsWith('sudo ')&&/^(cp |chmod |sshd |\/usr\/sbin\/sshd |systemctl (restart|daemon-reload)|apt|fail2ban-client|ls -l \/home\/secadmin|stat )/.test(cmd))return sudo()
    if(cmd==='ls -l '+keyFile||cmd==="stat -c '%U:%a' "+keyFile){
      const perms=s.secure?'600':'664'
      return {proof:'key-mode',out:cmd.startsWith('stat')?'secadmin:'+perms:(s.secure?'-rw-------':'-rw-rw-r--')+' 1 secadmin secadmin 99 Dec 20 09:00 '+keyFile}
    }
    if(cmd.startsWith('chmod ')){
      if(!cmd.endsWith(' '+keyFile))return fail('Исправь только authorized_keys пользователя secadmin. Не меняй файлы student.')
      if(!/^chmod (0?600|u=rw,go=|go-rwx) \S+$/.test(cmd))return fail('Нужны чтение и запись владельцу, без прав группы и остальных. Файл не должен быть исполняемым.')
      return {patch:{secure:true}}
    }
    if(/^cp (?:-[ap] )?\/etc\/ssh\/sshd_config \/etc\/ssh\/sshd_config\.bak$/.test(cmd))return {patch:{backup:true}}
    if(/^(?:\/usr\/sbin\/)?sshd -[tT]$/.test(cmd)){
      if(cmd.endsWith('-t'))return {out:'',proof:'syntax',patch:{syntax:true}}
      const lines=portList(s.draft).map(p=>'port '+p)
      const [,rootLogin,tries,password,interactive]=sshValues(s.draft)
      lines.push('permitrootlogin '+rootLogin,'maxauthtries '+tries,
        'pubkeyauthentication yes','passwordauthentication '+password,'kbdinteractiveauthentication '+interactive)
      return {out:lines.join('\n'),patch:{effective:true},proof:'effective'}
    }
    if(cmd==='systemctl daemon-reload'){
      if(!s.syntax||!s.effective)return fail('Сначала проверь синтаксис и итоговые параметры sshd после последней правки.')
      return {patch:{generator:true}}
    }
    if(/^systemctl restart (?:ssh\.socket ssh(?:\.service)?|ssh(?:\.service)? ssh\.socket)$/.test(cmd)){
      if(!s.generator)return fail('В этой Ubuntu порт открывает ssh.socket. Перечитай конфигурацию systemd после обеих проверок sshd.')
      if(s.draft==='key'&&!s.sudoOK)return fail('Не закрывай 22 до подтверждения входа и прав на новом порту.')
      return {patch:{running:s.draft,generator:false}}
    }
    if(/^systemctl (restart|reload) ssh/.test(cmd))return fail('Здесь включена активация через сокет. После daemon-reload нужны и ssh.socket, и ssh.service.')
    if(/^ss(?: -[tlnp]+)+$/.test(cmd)&&['t','l','n'].every(flag=>cmd.includes(flag))){
      const users=c.startsWith('sudo ')&&cmd.includes('p')
      return {proof:'listeners',out:portList(s.running).map((port,i)=>'LISTEN 0 4096 0.0.0.0:'+port+' 0.0.0.0:*'+(users?' users:(("sshd",pid=2391,fd='+(3+i)+'),("systemd",pid=1,fd='+(61+i)+'))':'')).join('\n')}
    }
    if(/^apt(?:-get)? install (?:-y )?fail2ban(?: -y)?$/.test(cmd))return {patch:{package:true},out:s.package?'fail2ban is already the newest version.':'Setting up fail2ban ...'}
    if(cmd.startsWith('fail2ban-client ')||/^systemctl restart fail2ban(?:\.service)?$/.test(cmd)){
      if(!s.package)return fail('Пакет fail2ban ещё не установлен.')
      if(cmd==='fail2ban-client -t'||cmd==='fail2ban-client --test')return {patch:{jailTest:true},out:'OK: configuration test is successful',proof:'jail-test'}
      if(/^systemctl restart fail2ban(?:\.service)?$/.test(cmd)||cmd==='fail2ban-client reload'){
        if(!s.jail||!s.jailTest)return fail('Сначала сохрани настройки sshd в jail.local и проверь конфигурацию Fail2ban.')
        return {patch:{protected:true,jailSeen:false,actionsSeen:false}}
      }
      if(!s.protected)return fail('Локальные правила ещё не применены. Проверь конфигурацию и перечитай её.','Sorry but the jail \'sshd\' does not exist')
      if(cmd==='fail2ban-client status sshd')return {proof:'jail-status',patch:s.jailSeen?undefined:{jailSeen:true},
        more:!s.actionsSeen?'Счётчики видны. Запроси действие секции sshd.':undefined,
        out:'Status for the jail: sshd\n|- Filter\n|  |- Currently failed: 0\n|  \u0060- Total failed: 0\n\u0060- Actions\n   |- Currently banned: 0\n   |- Total banned: 0\n   \u0060- Banned IP list:'}
      if(cmd==='fail2ban-client get sshd actions')return {proof:'actions',patch:s.actionsSeen?undefined:{actionsSeen:true},
        more:!s.jailSeen?'Действие известно. Проверь статус секции sshd.':undefined,
        out:'The jail sshd has the following actions:\nufw'}
      const get=/^fail2ban-client get sshd (maxretry|findtime|bantime)$/.exec(cmd)
      if(get)return {proof:get[1],out:({maxretry:'3',findtime:'600',bantime:'3600'})[get[1]]}
    }
    return null
  }


  const admin={machine:'guard-01',user:'secadmin'}
  const checked=s=>s.syntax&&s.effective
  const guarded=s=>s.running==='key'&&s.sudoOK&&s.reconnected&&!has(s,22)&&[2222,80,443].every(p=>has(s,p))
  const sshLesson={
    start:{...client,active:true,ports:[22,80,443],secure:false,backup:false,draft:'old',running:'old',syntax:false,effective:false,generator:false,
      session:0,sudoOK:false,reconnected:false,package:false,jail:false,jailTest:false,protected:false,jailSeen:false},
    prompt,complete:['secadmin',keyFile,sshd,sshd+'.bak','~/.ssh/daymayr_lab','ssh.service','ssh.socket','fail2ban','sshd'],
    end:['Вход по ключу и запасной доступ проверены','Сначала разрешили новый порт, проверили вход и sudo, затем убрали старый. В самопроверке вспомни правило TCP и подробный статус UFW. В практике начинай со снимка и оставляй ключ student.'],
    panels:s=>[
      ['guard-01 · SSH',[['Ключ secadmin',s.secure?'Права только у владельца':'Группа может менять файл',!s.secure],
        ['Редактор',s.draft===s.running?'Нет неприменённых правок':checked(s)?'Проверено':'Ждёт проверки',s.draft!==s.running],
        ['Слушает',portList(s.running).join(', ')+' / TCP'],['Пароль по SSH',s.running==='key'?'Запрещён':'Ещё разрешён',s.sudoOK&&s.running!=='key']]],
      ['DAYMAYR · доступ',[['UFW',(s.active?'active · ':'inactive · ')+allowed(s)],
        s.keyRequest?['Заявка editor',s.keyPlan?'Добавить открытый ключ':'Черновик']:['Исходный сеанс','Сохранён'],
        ['Новый вход',s.reconnected?'Подтверждён повторно':s.session?'Ключ принят':'Не проверен',s.running==='dual'?s.session!==2222:s.running==='key'&&!s.reconnected],
        ['sudo у secadmin',s.sudoOK?'whoami → root':'Не проверено',s.session===2222&&!s.sudoOK],
        ['Fail2ban',s.protected?'Правила sshd активны':s.jail?'Изменения на диске':s.package?'Установлен':'Не установлен',guarded(s)&&!s.protected]]]
    ],
    run:secureServer,
    steps:[
      show('Ключ администратора не принят','Амина просит защитить вход DAYMAYR на guard-01. Снимок выключенной ВМ сделан, первый сеанс student открыт. С client-01 проверь ключ secadmin без запроса пароля. Отпечаток узла уже сверен.',
        'ssh -o BatchMode=yes -i ~/.ssh/daymayr_lab -p 22 secadmin@192.168.56.24',
        [['-o BatchMode=yes','Не запрашивать пароль или другие подтверждения'],['-i','Выбирает закрытый ключ клиента. На сервер передают открытую часть .pub'],['-p 22','Действующий порт SSH'],['secadmin@…','Новая учётка на guard-01']],seen('key-denied')),
      goal('Почему отказ','На guard-01 у secadmin есть sudo, каталог .ssh имеет режим 700, открытый ключ уже внесён. Проверь владельца и права `/home/secadmin/.ssh/authorized_keys`. Ищи лишнюю запись для группы.',
        'sudo ls -l '+keyFile,'Для просмотра в чужой домашней папке используй sudo и длинный вывод ls.',seen('key-mode'),{set:guard}),
      goal('Ограничь доступ','При строгой проверке sshd отвергает файл, который может менять группа. Оставь для authorized_keys только чтение и запись владельца. Файлы student не трогай.',
        'sudo chmod 600 '+keyFile,'У chmod чтение даёт 4, запись 2. Для группы и остальных прав нет. Укажи полный путь к файлу secadmin.',s=>s.secure),
      goal('Копия до изменений','Сохрани основной файл `/etc/ssh/sshd_config` рядом с суффиксом .bak. Для правок в sshd_config.d подготовлены два свободных имени. На сервере заранее проверь, что они не заняты.',
        'sudo cp -p '+sshd+' '+sshd+'.bak','Сделай копию через sudo cp. Флаг -p сохраняет права и время.',s=>s.backup),
      goal('Сначала доступ','На guard-01 уже работает UFW. До смены порта разреши новый SSH на 2222 только по TCP. Порт 22 оставь. Смена номера сама по себе не защищает учётку.',
        'sudo ufw allow 2222/tcp','Вспомни правило для HTTP. Замени номер, сохрани протокол.',s=>has(s,2222)),
      show('Переходный режим','В редакторе sshd_config.d сохрани оба порта, запрети прямой вход root и дай три попытки на соединение. Пока оставь пароль, интерактивный вход через клавиатуру отключи.',
        '22 2222|no|3|yes|no',[['Port','По строке на порт в 01-daymayr-ports.conf'],['without-password','Запрещает root вход по паролю, но оставляет вход по ключу. Для полного запрета нужно no'],['yes / no','Разрешить или запретить в 00-daymayr.conf'],['Опрос','Другой способ запросить пароль через клавиатуру']],s=>s.draft==='dual',sshForm),
      show('Прочти итоговые параметры','Проверь синтаксис и итоговые параметры. В сокращённом выводе нужны оба port, запрет root и три попытки. При расхождении оставь службу как есть.',
        validate,[['sshd -t','Проверяет конфиг и ключи сервера. При успехе молчит'],['&&','Второй запрос выполнится после успеха первого'],['sshd -T','Выводит эффективные настройки с учётом подключённых файлов']],checked,{checkNext:true,more:'Нужны обе проверки. Регистр букв t и T важен.'}),
      show('Примени оба порта','На этой Ubuntu 24.04 сокет открывает systemd. Перечитай настройки менеджера и перезапусти сокет со службой. Не закрывай сеанс student. На других системах порядок может отличаться.',
        apply,[['daemon-reload','Заново читает описания служб и запускает генераторы'],['restart ssh.socket ssh.service','Обновляет слушающий сокет и процесс SSH на стенде']],s=>s.running==='dual'),
      goal('Что слушает на самом деле','Покажи слушающие TCP-сокеты. Убедись, что в локальных адресах видны и 22, и 2222. Ни правило UFW, ни файл конфигурации не подтверждают запуск.',
        'sudo ss -tlnp','У ss нужны TCP, LISTEN и числовые порты. Процессы удобно посмотреть с sudo и флагом p.',(s,p)=>p==='listeners'&&s.running==='dual'),
      goal('Второй терминал','С client-01 открой сеанс secadmin на 192.168.56.24 через 2222. Отпечаток узла сверен. Ключ daymayr_lab здесь единственный. Исключи запрос пароля, пока сервер ещё его принимает.',
        sshCommand,'Флаг -i выбирает ~/.ssh/daymayr_lab. Добавь -o BatchMode=yes, чтобы SSH не мог спросить пароль. После -p укажи новый порт.',seen('login-2222'),{set:client}),
      goal('Проверь полномочия','В новом сеансе проверь, от чьего имени выполняется команда через sudo. Нужен root. Локальный пароль secadmin для sudo в тренажёре не вводится.',
        'sudo whoami','Выполни whoami с повышенными правами именно из сеанса secadmin.',seen('elevated'),{set:admin}),
      alone('Только ключ','Права sudo подтверждены. В первом сеансе оставь только новый порт и запрети пароль по SSH. Сохрани запреты входа root и опроса через клавиатуру, а также лимит попыток.',
        '2222|no|3|no|no','Нужен один Port. В трёх параметрах способов входа требуется запрет. Лимит относится к одному соединению.',s=>s.draft==='key',{...sshForm,set:guard}),
      alone('Проверь новую версию','До применения снова проверь синтаксис и эффективный конфиг SSH. Убедись, что порт один и оба способа запроса пароля выключены.',
        validate,'Повтори две проверки sshd с разным регистром флага.',checked,{checkNext:true}),
      alone('Обнови сокет','Примени проверенные настройки тем же способом, что при включении двух портов. Не закрывай уже открытые сеансы.',
        apply,'Сначала перечитай конфигурацию systemd. Затем перезапусти вместе сокет и службу SSH.',s=>s.running==='key'),
      alone('Новый сеанс после смены','С client-01 снова войди по ключу secadmin на новый порт. Можно запросить whoami. Уже открытый сеанс сам по себе не подтверждает, что новый вход работает.',
        sshCommand,'Используй клиентский ключ daymayr_lab, порт 2222 и адрес guard-01.',(s,p)=>s.reconnected&&p==='login-2222',{set:client}),
      show('Убери прежнее правило','В открытом сеансе secadmin на guard-01 убери из UFW только старое разрешение для 22/tcp. Действующее правило SSH и веб-порты оставь.',
        'sudo ufw delete allow 22/tcp',[['delete','Удаляет только совпадающее правило'],['allow 22/tcp','Прежнее разрешение стандартного SSH']],s=>!has(s,22),{set:admin}),
      goal('Проверь фильтр','Покажи подробные правила UFW. Проверь, что открыт новый SSH и оба веб-порта, старого разрешения больше нет, входящие по умолчанию блокируются.',
        'sudo ufw status verbose','К обычной проверке статуса добавь параметр подробного вывода.',(s,p)=>guarded(s)&&p==='verbose'),
      goal('Защита от повторных ошибок','Установи fail2ban из подготовленного репозитория стенда. Служба читает события входа и временно блокирует адрес источника через файрвол.',
        'sudo apt install fail2ban','Список пакетов уже обновлён. Используй apt с действием install.',s=>s.package),
      show('Правило для SSH','В jail.local уже указаны sshd, новый порт и UFW. Задай порог в три ошибки с одного адреса за 10 минут. Блокировка должна длиться час. Журнал systemd уже подключён.',
        'sshd|2222|3|600|3600|ufw',[['jail','Правила службы. Секция включена'],['findtime','За какой период считать ошибки'],['bantime','Сколько длится блокировка. Без суффикса время в секундах, m — минуты, h — часы']],s=>s.jail,
        {form:edit('Секция · фильтр службы','port · порт SSH','maxretry · число ошибок','findtime · период подсчёта','bantime · срок блокировки','banaction · чем блокировать'),
          groups:[[0,'Служба и лимит ошибок'],[3,'Время · секунды, m или h'],[5,'Блокировка']],values:['sshd','2222','','','','ufw']}),
      show('Проверка Fail2ban','Проверь конфигурацию Fail2ban до перезапуска. Успешная проверка не меняет действующие правила.',
        'sudo fail2ban-client -t',[['fail2ban-client','Утилита управления Fail2ban'],['-t','Проверяет файлы настроек']],s=>s.jail&&s.jailTest,{checkNext:true}),
      goal('Подключи правило','Новые параметры пока только на диске. Перезапусти службу fail2ban, чтобы она прочитала локальную секцию.',
        'sudo systemctl restart fail2ban','Используй systemctl для службы fail2ban.',s=>s.protected),
      show('Действующая защита','Узнай статус секции sshd и её действие. Ноль блокировок нормален. Для проверки не нужно создавать неудачные попытки входа.',
        'sudo fail2ban-client status sshd && sudo fail2ban-client get sshd actions',[['status sshd','Показывает счётчики работающей секции'],['get sshd actions','Спрашивает активные действия. В списке нужен ufw']],(s,p)=>s.jailSeen&&s.actionsSeen&&['jail-status','actions'].includes(p),{more:'Нужны статус секции sshd и список её действий.'}),
      alone('Сверь длительность','Узнай, на сколько секунд работающий Fail2ban блокирует адрес для sshd. Проверь действующее значение, а не файл на диске.',
        'sudo fail2ban-client get sshd bantime','В запросе параметров секции замени actions на название времени блокировки.',seen('bantime')),
      alone('Сохрани доступ для обслуживания','С client-01 проверь отдельный ключ управления student на 192.168.56.24 через новый SSH. Ключ выбран по умолчанию. Запроси имя пользователя одной удалённой командой.',
        'ssh -p 2222 student@192.168.56.24 whoami','Укажи новый порт и логин student. Убери ключ secadmin из команды. В конце поставь whoami.',(s,p)=>p==='student-2222'&&guarded(s)&&s.protected,{set:client}),
      alone('Второй ключ редактора','Для отдельного сервера студии подготовили пару ~/.ssh/studio и ~/.ssh/studio.pub. Заполни заявку на ещё один ключ для editor. Его папка /home/editor. Сохрани прежний доступ. Нужны только пути и действие.',
        '~/.ssh/studio.pub|/home/editor/.ssh/authorized_keys|добавить','Передают одну строку из .pub. В списке authorized_keys её добавляют с новой строки, сохраняя прежние ключи.',
        (s,p)=>p==='public-only'&&s.keyPlan&&guarded(s)&&s.protected,
        {set:{keyRequest:true},form:edit('Файл на клиенте','Файл на сервере','Действие · добавить или заменить')})
    ]
  }

  const smbRoot='/srv/samba/',smbConfig='/etc/samba/smb.conf',server='192.168.56.53'
  const shares=['public','design','contracts'],accounts=['manager','designer1','accountant']
  const accessFile='~/.smb-demo/designer2'
  const policies={
    public:'read only = yes\nguest ok = yes\nwrite list = manager',
    design:'valid users = @designers\nread only = no\nforce group = designers\ncreate mask = 0660\nforce create mode = 0660\ndirectory mask = 2770',
    contracts:'valid users = accountant\nbrowseable = no\nread only = no'
  }
  const names={public:'price.txt',design:'plan.txt',contracts:'deal.txt'}
  const samples={'price.txt':'DAYMAYR · Пальто — 8 900 ₽','plan.txt':'Эскиз шарфа · версия 1','update.txt':'Эскиз шарфа · версия 2','deal.txt':'Образец договора для учебного стенда'}
  const shareText=share=>'['+share+']\npath = '+smbRoot+share+'\n'+policies[share]
  const flag=(v,yes)=>(yes?['yes','true','1']:['no','false','0']).includes(v.toLowerCase())
  function sambaForm(s,c){
    if(!s.copy)return fail('Перед редактированием сделай резервную копию smb.conf.')
    const [path,...args]=c.split('|').map(v=>v.trim())
    const share=shares.find(name=>path===smbRoot+name||path===smbRoot+name+'/')
    const current=shares.find(name=>!s.sections.includes(name))
    if(!share||current&&current!==share)return fieldError(0,'Сверь path с открытой секцией. Укажи каталог '+(current||'ресурса')+' внутри /srv/samba.')
    const [a,b,d,e]=args
    if(args.length!==(share==='design'?4:3))return fail('Сверь число параметров секции с формой.')
    if(share==='public'){
      if(!flag(a,true))return fieldError(1,'Включи read only для общего доступа. Право записи менеджеру даёт отдельное исключение.')
      if(!flag(b,true))return fieldError(2,'Разреши гостевой вход через guest ok, иначе продавцам понадобится учётка.')
      if(d!=='manager')return fieldError(3,'В write list укажи только учётку менеджера, без группы и без гостей.')
    }
    if(share==='design'){
      if(a!=='@designers')return fieldError(1,'В valid users добавь @ перед именем группы designers.')
      if(b!=='designers')return fieldError(2,'В force group укажи имя группы designers без знака @.')
      if(!/^0?660$/.test(d))return fieldError(3,'В create mask оставь чтение и запись владельцу и группе без исполнения. Закрой доступ остальным.')
      if(e!=='2770')return fieldError(4,'В directory mask разреши владельцу и группе все права, включая вход в папки. Сохрани бит SGID, остальным доступ закрой.')
    }
    if(share==='contracts'){
      if(a!=='accountant')return fieldError(1,'Скрытие из списка не ограничивает вход по прямому пути. Укажи только бухгалтера в valid users.')
      if(!flag(b,false))return fieldError(2,'Отключи browseable, чтобы договоры не появлялись в общем списке.')
      if(!flag(d,false))return fieldError(3,'Бухгалтеру нужна запись. Отключи режим read only.')
    }
    if(s.sections.includes(share))return {out:shareText(share)}
    const sections=[...s.sections,share]
    return {patch:{sections,tested:false},out:shareText(share)}
  }
  const unquote=arg=>arg?.replace(/^(['"])(.*)\1$/,'$2')
  function fileError(path){
    if(/^['"]~\//.test(path))return fail('В кавычках ~ остаётся частью имени. Убери кавычки вокруг пути с тильдой или укажи полный путь от /home/student.',unquote(path)+': No such file or directory')
    if(![accessFile,'/home/student/.smb-demo/designer2','.smb-demo/designer2','./.smb-demo/designer2'].includes(unquote(path)))
      return fail('Файл учебной учётки designer2 находится в закрытой папке .smb-demo на клиенте.')
  }
  // Доступ проверяется при каждом новом подключении. Гостевой режим Samba
  // оставляет в силе права каталога на самом net-01.
  function smbClient(s,c){
    const args=c.slice('smbclient '.length).match(/(?:"[^"]*"|'[^']*'|[^\s'"]+)+/g)||[]
    let who='',action='',resource='',list=false,noPassword=false,credentials=''
    while(args.length){
      const arg=unquote(args.shift())
      if(arg==='-N'||arg==='--no-pass')noPassword=true
      else if(arg==='-A'||arg==='--authentication-file'){
        if(credentials)return fail('Для одного подключения выбери один файл входа.')
        credentials=args.shift()
        const error=fileError(credentials)
        if(error)return error
      }
      else if(arg==='--user'||arg.startsWith('-U')){
        if(who)return fail('Для одного подключения укажи одну учётку.')
        who=arg==='--user'||arg==='-U'?unquote(args.shift()):arg.slice(2)
        if(!who)return fail('После -U нужен логин.')
      }
      else if((arg==='-c'||arg==='--command')&&!action)action=unquote(args.shift())
      else if((arg==='-L'||arg==='--list')&&!resource){list=true;resource=unquote(args.shift())}
      else if(arg.startsWith('//')&&!resource)resource=arg
      else return fail('Проверь параметры smbclient. Операцию с аргументами после -c бери целиком в кавычки.')
    }
    if(credentials){
      if(who||noPassword)return fail('Имя и пароль уже есть в файле. Для этого подключения убери -U и -N.')
      if(!s.privateFile)return fail('Сначала оставь доступ к файлу только владельцу. Пароль на экран не выводи.')
      who='designer2'
    }
    if(who==='%'||who==='guest%'||!who&&noPassword)who='guest'
    if(!who||who.includes('%'))return fail('Укажи учётку после -U. Пароль в команду не вставляй. Для гостя подходит -U%.')
    if(!s.active)return fail('Служба smbd пока не принимает соединения.','do_connect: Connection to '+server+' failed (Error NT_STATUS_CONNECTION_REFUSED)')
    if(who!=='guest'&&(!s.users.includes(who)||noPassword))
      return fail('Учётка не прошла вход. Проверь имя, регистрацию через smbpasswd и убери -N для сотрудника. Отказ входа не доказывает защиту папки.','session setup failed: NT_STATUS_LOGON_FAILURE')
    if(list){
      if(![server,'//'+server].includes(resource)||action)return fail('Для списка ресурсов после -L достаточно адреса net-01.')
      return {out:'Sharename       Type\n---------       ----\n'+s.live.filter(v=>v!=='contracts').map(v=>v.padEnd(16)+'Disk\n').join('')+'IPC$            IPC',proof:'list-'+who}
    }
    const share=shares.find(k=>resource==='//'+server+'/'+k||resource==='//'+server+'/'+k+'/')
    if(!share||!s.live.includes(share))return fail('Ресурс с таким именем не опубликован. Сверь путь //сервер/ресурс и проверь, применён ли smb.conf.','tree connect failed: NT_STATUS_BAD_NETWORK_NAME')
    if(!action)return fail('Добавь -c и одну операцию клиента, например ls. Интерактивный сеанс здесь не открывается.')
    const [verb,src,dest,...rest]=action.trim().split(/\s+/)
    if(rest.length||!['ls','dir','get','put'].includes(verb))return fail('Выполни одну операцию за подключение. Доступны ls, get и put.')
    if(share==='design'&&!['designer1','designer2'].includes(who)||share==='contracts'&&who!=='accountant'){
      const read=verb==='get'&&src===names[share]&&dest==='-'
      return {bad:true,proof:read?'blocked-'+who+'-'+share:'denied-other',out:'tree connect failed: NT_STATUS_ACCESS_DENIED',
        more:read?undefined:'Сервер отклонил подключение ещё до работы с файлом. Повтори именно чтение нужного файла с выводом в терминал.'}
    }
    const file=names[share],stored=s.files[share]
    if(verb==='ls'||verb==='dir'){
      if(src)return fail('Для проверки списка достаточно одной операции ls.')
      return {out:'  .                         D        0\n  ..                        D        0'+(stored?'\n  '+file.padEnd(26)+'A       '+bytes(stored):''),proof:'listed-'+share+'-'+who}
    }
    if(verb==='put'){
      const source=src?.replace(/^\.\//,'')
      if(!Object.hasOwn(samples,source))return fail('Такого учебного файла нет на клиенте. Проверь имя из задания.',''+(src||'')+' does not exist')
      const target=dest||source
      if(target!==file||source!==file&&!(share==='design'&&source==='update.txt'))return fail('Оставь тестовые данные в отведённом им ресурсе. Сверь локальное имя и имя копии на сервере.')
      if(share==='public'&&who!=='manager'||share==='design'&&!s.teamMode)
        return {bad:true,proof:'readonly-'+share+'-'+who,out:'NT_STATUS_ACCESS_DENIED opening remote file \\'+target}
      if(share==='design'&&!stored&&(source!=='plan.txt'||who!=='designer1'))
        return fail('Тренажёр оставил папку пустой. Для проверки прав группы исходный plan.txt должен создать designer1. Затем designer2 сможет изменить чужой файл.')
      const next={author:stored?.author||who,by:who,source,original:!!stored?.original||who==='designer1'&&source==='plan.txt'}
      return {out:'putting file '+src+' as \\'+target+' (20.0 kb/s) (average 20.0 kb/s)',patch:{files:{...s.files,[share]:next}},proof:'put-'+who+'-'+share}
    }
    if(!stored||src!==file)return fail('Клиент ищет имя на сервере. Сначала положи нужный файл в этот ресурс.','NT_STATUS_OBJECT_NAME_NOT_FOUND opening remote file \\'+(src||''))
    if(dest!=='-')return fail('Для проверки без перезаписи локальной копии выведи содержимое в терминал. Укажи дефис после имени файла.')
    return {out:samples[stored.source]+'\ngetting file \\'+file+' of size '+bytes(stored)+' as -',proof:'get-'+who+'-'+share+(credentials?'-file':''),
      more:share==='design'&&!updated(s)?'Нужна правка второго дизайнера. Снова передай update.txt как plan.txt от designer2 и повтори чтение.':undefined}
  }
  const bytes=file=>new TextEncoder().encode(samples[file.source]).length
  function samba(s,c,form){
    if(form)return s.machine==='net-01'?sambaForm(s,c):null
    if(c.includes('|'))return noPipe(c)
    if(c.startsWith('smbclient '))return s.machine==='client-01'?smbClient(s,c):fail('Клиент SMB с учебными файлами находится на client-01.')
    if(s.machine==='client-01'){
      const mode=/^chmod (\S+) (\S+)$/.exec(c)
      if(mode){
        const error=fileError(mode[2])
        if(error)return error
        // У файла 640 (или уже 600). У группы есть максимум чтение, у остальных нет прав.
        if(!/^(?:0?600|u=rw,go=|go?-(?:r|rw|rx|rwx)|go?=)$/.test(mode[1]))
          return fail('Нужны только чтение и запись владельцу. В исходном режиме 640 достаточно убрать чтение у группы.')
        return {patch:{privateFile:true},more:'Файл закрыт для остальных. Подключись к design через -A и проверь эскиз.'}
      }
      return fail('Здесь работаем с клиентом SMB и его файлом доступа. Службу и каталоги настраивают на net-01.')
    }
    const cmd=c.replace(/^sudo /,'')
    if(/^ls -l \/srv\/samba\/?$/.test(cmd))return {proof:'folders',out:'drwx------ 2 accountant accountant 4096 Dec 20 09:00 contracts\n'+
      (s.teamMode?'drwxrws---':'drwxr-x---')+' 2 root       designers  4096 Dec 20 09:00 design\ndrwxrwxr-x 2 root       users      4096 Dec 20 09:00 public'}
    if(cmd==='ls -l /srv/samba/design/plan.txt'||cmd==="stat -c '%U:%G:%a' /srv/samba/design/plan.txt"){
      if(!s.files.design)return fail('На сервере ещё нет файла plan.txt. Запиши его через SMB с клиента.')
      if(!c.startsWith('sudo '))return fail('student не состоит в группе designers. Для проверки файла на сервере нужны права администратора.','ls: cannot access \'/srv/samba/design/plan.txt\': Permission denied')
      const file=s.files.design
      return {out:cmd.startsWith('stat')?file.author+':designers:660':'-rw-rw---- 1 '+file.author+' designers '+bytes(file)+' Dec 20 10:45 /srv/samba/design/plan.txt',proof:'plan-mode'}
    }
    if(/^systemctl (?:is-active|status) smbd(?:\.service)?$/.test(cmd))return {
      bad:!s.active,proof:'smbd',more:s.active?undefined:'Служба остановлена. Проверка не прошла, поэтому команда справа от && не выполнится.',
      out:cmd.includes('is-active')?(s.active?'active':'inactive'):'● smbd.service - Samba SMB Daemon\n   Active: '+(s.active?'active (running)':'inactive (dead)')}
    if(/^testparm -s(?: \/etc\/samba\/smb\.conf)?$/.test(cmd)){
      return {out:'Load smb config files from '+smbConfig+'\nLoaded services file OK.\nServer role: ROLE_STANDALONE\n\n'+s.sections.map(shareText).join('\n\n'),
        proof:'config',patch:{tested:true}}
    }
    if(!c.startsWith('sudo ')&&/^(chmod|cp|smbpasswd|systemctl restart|service smbd)\b/.test(cmd))return sudo()
    if(cmd.startsWith('chmod ')){
      if(!/^chmod (?:2770|u=rwx,g=rwxs,o=) \/srv\/samba\/design\/?$/.test(cmd))return fail('У design нужны полный доступ владельцу и группе, наследование группы и никаких прав остальным. Права public и contracts уже готовы.')
      return {patch:{teamMode:true}}
    }
    if(/^cp (?:-[ap] )?\/etc\/samba\/smb\.conf \/etc\/samba\/smb\.conf\.bak$/.test(cmd)){
      if(s.sections.length)return fail('Не перезаписывай копию после правок. Исходный smb.conf уже сохранён.')
      return {patch:{copy:true}}
    }
    if(cmd.startsWith('smbpasswd ')){
      const account=/^smbpasswd -a (manager|designer1|accountant)$/.exec(cmd)?.[1]
      if(!account)return fail('После -a укажи один существующий логин Linux. Пароль вводят отдельно, в тренажёре он не нужен.')
      if(s.users.includes(account))return {out:'Password changed for user '+account+'.'}
      return {patch:{users:[...s.users,account]},out:'Added user '+account+'.'}
    }
    if(/^(systemctl restart smbd(?:\.service)?(?: nmbd)?|service smbd restart)$/.test(cmd)){
      if(!s.tested)return fail('Перед перезапуском проверь последнюю версию smb.conf через testparm.')
      if(s.sections.length!==3)return fail('В конфигурации ещё не все три ресурса. Проверь вывод testparm.')
      return {patch:{live:[...s.sections],active:true}}
    }
    return null
  }

  const smb=(share,user,action)=>'smbclient //'+server+'/'+share+' '+(user==='guest'?'-N -U%':'-U '+user)+" -c '"+action+"'"
  const sharesReady=s=>s.sections.length===3&&s.teamMode
  const updated=s=>s.files.design?.original&&s.files.design.by==='designer2'&&s.files.design.source==='update.txt'
  const filesReady=s=>s.files.public?.by==='manager'&&updated(s)&&s.files.contracts?.by==='accountant'
  const sambaLesson={
    start:{...net,teamMode:false,copy:false,sections:[],tested:false,active:false,live:[],users:['designer2'],files:{}},
    prompt,complete:['smbd',smbConfig,smbConfig+'.bak',smbRoot,smbRoot+'design',smbRoot+'design/plan.txt','manager','designer1','designer2','accountant','price.txt','plan.txt','deal.txt','update.txt',accessFile],
    end:['Прайс общий, договоры у бухгалтера','Проверили права Linux, запуск smbd, запись и чтение по SMB. В самопроверке перезапусти службу и выбери, какой эскиз разрешено изменить. На сервере задай отдельные пароли Samba и используй защищённые файлы учётных данных клиента.'],
    panels:s=>[
      ['net-01 · Samba',[['Служба',s.active?'Работает':'Остановлена',!s.active],['testparm',s.tested?'Loaded services file OK':'Без проверки'],
        ['Секции',s.sections.map(k=>'['+k+']').join(' ')||'Нет секций'],
        ['Папка эскизов',s.teamMode?'Группа может менять':'Группа только читает',!s.teamMode],['Учётки заявки',String(accounts.filter(a=>s.users.includes(a)).length)+' из 3']]],
      ['client-01 · файлы по SMB',[...shares.map(share=>[share,s.files[share]?names[share]+' · '+s.files[share].by:s.live.includes(share)?'Доступен по пути':'Не опубликован',s.copy&&share===shares[s.sections.length]&&!s.live.includes(share)]),
        ...(s.accessDemo||s.privateFile?[['Файл входа',s.privateFile?'600 · только владелец':'640 · читает и группа',!s.privateFile]]:[])]]
    ],
    run:samba,
    steps:[
      goal('Три папки DAYMAYR','Амина хочет один прайс для продавцов, общие эскизы и отдельные договоры. На net-01 уже есть Samba и учётки Linux. Посмотри права папок в /srv/samba. Где группе не хватает записи?',
        'ls -l /srv/samba','Выведи длинный список содержимого каталога. У design во второй тройке прав не хватает w.',seen('folders')),
      goal('Наследование группы','У public уже есть root:users и 775, у contracts — accountant и 700. В design дай владельцу и группе полный доступ, остальным никакого. Включи SGID для наследования группы designers.',
        'sudo chmod 2770 /srv/samba/design','Перед обычными тремя цифрами режима поставь 2 для SGID. У папки уже правильная группа.',s=>s.teamMode),
      goal('Сохрани прежние настройки','Сделай копию /etc/samba/smb.conf с суффиксом .bak рядом с исходником. Три новые секции будем добавлять в рабочий файл.',
        'sudo cp '+smbConfig+' '+smbConfig+'.bak','После sudo cp укажи исходный путь и полный путь копии.',s=>s.copy),
      show('Прайс для всех','В секции [public] укажи путь на сервере. Гости читают прайс без входа, обновляет его только manager. Он уже состоит в системной группе users.',
        '/srv/samba/public|yes|yes|manager',[['path','Папка на диске net-01'],['read only','По умолчанию только чтение'],['guest ok','Разрешает гостевое подключение'],['write list','Исключение для записи. Права Linux тоже должны её позволять']],s=>s.sections.includes('public'),{form:edit('[public] · path','read only','guest ok','write list')}),
      show('Редактирование эскизов','В [design] укажи группу designers и маски для общих файлов и папок. Путь задан, запись включена. Маска ограничивает права, а force create mode = 0660 добавляет чтение и запись владельцу и группе.',
        '/srv/samba/design|@designers|designers|0660|2770',[['valid users','Допущенные учётки, @ обозначает группу'],['force group','Группа для работы с ресурсом'],['create mask','Маска новых файлов, без исполнения'],['directory mask','Разрешает биты каталогов. Наследование группы даёт SGID родительской папки']],s=>s.sections.includes('design'),
        {form:edit('[design] · path','valid users','force group','create mask','directory mask'),
          groups:[[0,'Кто работает с эскизами'],[3,'Права новых файлов и папок']],values:[smbRoot+'design','','','','']}),
      goal('Отдельный ресурс договоров','В [contracts] разреши доступ только accountant. Скрой ресурс из общего списка параметром browseable. Бухгалтеру нужна и запись. Одно скрытие не запрещает вход по известному пути.',
        '/srv/samba/contracts|accountant|no|no','Для отдельного логина знак @ не нужен. Выключи показ в списке и режим только для чтения.',s=>s.sections.includes('contracts'),{form:edit('[contracts] · path','valid users','browseable','read only'),parts:[['browseable','Управляет видимостью ресурса в списке, не проверяет права']]}),
      show('Проверка smb.conf','Проверь, как Samba прочитала конфигурацию. Найди Loaded services file OK и три секции. Эта проверка ещё не доказывает доступ конкретного пользователя.',
        'testparm -s',[['testparm','Проверяет и выводит параметры Samba'],['-s','Без ожидания Enter. На экране показаны параметры трёх ресурсов']],(s,p)=>sharesReady(s)&&p==='config'),
      show('Пароль для SMB','У manager уже есть учётка Linux. Зарегистрируй его в Samba. В обычном терминале пароль дважды вводят скрыто после запуска команды. Здесь этот ввод смоделирован.',
        'sudo smbpasswd -a manager',[['smbpasswd','Управляет паролями Samba'],['-a','Добавить уже существующего пользователя Linux в базу Samba'],['manager','Логин для обновления прайса']],s=>s.users.includes('manager')),
      alone('Остальные роли','Зарегистрируй designer1 и accountant в Samba. Дизайнер уже входит в designers, второй дизайнер designer2 настроен заранее. Не передавай пароли в командной строке.',
        'sudo smbpasswd -a designer1 && sudo smbpasswd -a accountant','Повтори действие регистрации по одному разу на каждый логин.',s=>accounts.every(a=>s.users.includes(a)),{more:'Нужны обе записи в базе Samba. В окне net-01 виден счётчик.'}),
      show('Примени настройки','На учебном net-01 нет работающих клиентов. Перезапусти файловую службу Samba после проверки конфигурации. На работающем сервере перезапуск может разорвать подключения.',
        'sudo systemctl restart smbd',[['restart','Перезапускает службу или запускает остановленную'],['smbd','Служба файлового доступа по протоколу SMB']],s=>s.active&&s.live.length===3),
      goal('Проверь службу','Узнай, активна ли сейчас smbd. При active можно перейти к проверке прав с client-01 по TCP-порту 445.',
        'systemctl is-active smbd','Спроси у systemctl состояние одной службы через is-active.',(s,p)=>s.active&&p==='smbd'),
      show('Что видно в сети','На client-01 есть smbclient. Попроси список ресурсов net-01 от лица гостя. Найди public и design. Договоров в перечне быть не должно.',
        'smbclient -L 192.168.56.53 -N -U%',[['smbclient','Клиент для проверки доступа по SMB'],['-L','Запрос списка ресурсов сервера'],['-N','Не спрашивать пароль'],['-U%','Пустые имя и пароль для гостя']],seen('list-guest'),{set:client}),
      show('Попробуй как гость','На клиенте подготовлен price.txt. Попробуй положить его в public без входа. Отказ записи в общую папку — ожидаемый результат. Сам ресурс при этом доступен.',
        smb('public','guest','put price.txt'),[['//192.168.56.53/public','Адрес сервера и имя ресурса'],['-c','Выполнить операцию SMB и выйти'],['put price.txt','Передать локальный файл, сохранив имя']],seen('readonly-public-guest')),
      goal('Загрузи прайс','Повтори передачу price.txt в public как manager. Для сотрудника используй -U с логином, убери -N. Диалог пароля на клиенте смоделирован.',
        smb('public','manager','put price.txt'),'Замени гостевые параметры на -U manager. Сохрани адрес и операцию put.',seen('put-manager-public'),{parts:[['-U manager','Подключиться от имени менеджера']]}),
      show('Прочти как продавец','В новом гостевом соединении получи содержимое price.txt с сервера. Выведи текст без перезаписи исходной копии на клиенте. Проверь цену пальто.',
        smb('public','guest','get price.txt -'),[['get','Считывает файл с сервера'],['price.txt','Имя в public'],['-','Отправляет полученные данные на экран']],seen('get-guest-public')),
      alone('Файл первого дизайнера','В папку design положи подготовленный plan.txt от лица designer1. Факт успешной записи понадобится для проверки доступа к договорам.',
        smb('design','designer1','put plan.txt'),'Укажи новый ресурс, логин и операцию put с именем эскиза.',(s,p)=>p==='put-designer1-design'&&s.files.design.source==='plan.txt'),
      goal('Проверь файл на диске','На net-01 под sudo покажи длинный список для /srv/samba/design/plan.txt. Сверь группу и права. Вторая пара rw нужна другому дизайнеру для изменения файла.',
        'sudo ls -l /srv/samba/design/plan.txt','Выведи ls с флагом -l для самого файла. Он находится в закрытой папке.',seen('plan-mode'),{set:net}),
      goal('Правка вторым дизайнером','На client-01 у designer2 есть update.txt. Передай его поверх учебного plan.txt в design. У put вторым именем после локального файла задают имя на сервере.',
        smb('design','designer2','put update.txt plan.txt'),'Открой design как designer2. Внутри кавычек укажи put, локальное имя, затем имя существующего эскиза.',(s,p)=>p==='put-designer2-design'&&s.files.design?.source==='update.txt',{set:client,parts:[['put update.txt plan.txt','Локальная правка заменяет содержимое общего эскиза']]}),
      alone('Проверь правку','От лица designer1 выведи содержимое plan.txt с сервера в терминал. Убедись, что вторая версия доступна и первому дизайнеру.',
        smb('design','designer1','get plan.txt -'),'Запроси файл из design через get с выводом в терминал.',(s,p)=>p==='get-designer1-design'&&updated(s),{more:'Теперь прочти plan.txt через SMB как designer1. Так проверишь, что правка коллеги видна первому дизайнеру.'}),
      alone('Договор по прямому пути','Теперь по известному пути contracts положи учебный deal.txt от имени accountant. Папка скрыта, поэтому введи её имя сам.',
        smb('contracts','accountant','put deal.txt'),'Используй тот же сервер и операцию записи, сменив ресурс, пользователя и имя файла.',seen('put-accountant-contracts')),
      alone('Прочти договор','Проверь с клиента, может ли бухгалтер прочитать тот же договор через SMB. Выведи текст на экран, не меняй локальную копию.',
        smb('contracts','accountant','get deal.txt -'),'Прочти deal.txt в contracts как accountant. Место назначения для вывода на экран — дефис.',seen('get-accountant-contracts')),
      alone('Сработает ли известный путь','Дизайнер designer1 знает точный путь к contracts. Попробуй тем же способом прочесть deal.txt под его учёткой. Нужен отказ в доступе к ресурсу при исправном входе в Samba.',
        smb('contracts','designer1','get deal.txt -'),'В последнем подключении поменяй только пользователя. Ожидается NT_STATUS_ACCESS_DENIED, ошибка пароля ничего не доказывает.',(s,p)=>filesReady(s)&&p==='blocked-designer1-contracts',{more:'Проверь, что в design осталась правка designer2, а в contracts — договор бухгалтера. Повтори попытку чтения как designer1.'}),
      alone('Вход из файла','На клиенте есть учебный файл ~/.smb-demo/designer2 с логином и паролем. Оставь чтение и запись только владельцу. Затем через -A с путём к файлу прочти plan.txt в design. Пароль не выводи.',
        'chmod 600 '+accessFile+' && smbclient //'+server+'/design -A '+accessFile+" -c 'get plan.txt -'",
        'Установи режим 600. Замени -U с логином на -A с путём. У каждой роли свой файл со строками username и password.',(s,p)=>s.privateFile&&filesReady(s)&&p==='get-designer2-design-file',
        {set:{accessDemo:true},parts:[['-A','Читает логин и пароль из закрытого файла на клиенте']],more:'Нужны защищённый файл входа и чтение последней версии эскиза через -A.'})
    ]
  }
  return {37:accountLesson,48:sshLesson,7:sambaLesson}
}