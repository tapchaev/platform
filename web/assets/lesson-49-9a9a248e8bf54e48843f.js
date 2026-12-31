export default function chapter15(){
  const show=(name,text,cmd,parts,pass,insertions)=>({name,text,cmd,parts,pass,help:'show',...(insertions?{insertions}:{})})
  const goal=(name,text,cmd,hint,pass,more)=>({name,text,cmd,hint,pass,help:'goal',...(more?{more}:{})})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=key=>(s,p)=>p===key
  const form=(task,...names)=>({...task,form:names.map((n,i)=>['field'+i,n])})
  const invalid=(i,error)=>({error,field:'field'+i})
  const error=(error,out)=>({error,...(out?{out}:{})})
  const admin=error('На final-01 для этой операции нужны права администратора.')
  const domain='daymayr.test',dir='/var/www/daymayr',app=dir+'/index.php'
  const site='/etc/nginx/sites-available/daymayr',active='/etc/nginx/sites-enabled/'
  const cert='/etc/ssl/certs/daymayr.crt',socket='/run/php/php8.3-fpm.sock'
  const sockets=[socket,'/run/php/php-fpm.sock']
  const errorLog='/var/log/nginx/daymayr_error.log',accessLog='/var/log/nginx/daymayr_access.log'
  const php='php8.3-fpm',units=['nginx','mariadb',php]
  const packages=['nginx','mariadb-server','mariadb-client',php,'php8.3-mysql','php8.3-cli']
  const headers='curl -I http://'+domain
  const visit='curl -4ksS https://'+domain+'/'
  const verified='curl -4sS --cacert '+cert+' https://'+domain+'/'
  const expectedPath=s=>s.reboot?'/index.php':'/'
  const count="sudo mariadb -Nse 'SELECT COUNT(*) FROM visitors' daymayr_db"
  const reload='sudo nginx -t && sudo systemctl reload nginx'
  const checkConfig=/^(?:sudo )?nginx (?:-t(?: -c \/etc\/nginx\/nginx\.conf)?|-c \/etc\/nginx\/nginx\.conf -t)$/
  const applyConfig=/^(?:sudo )?(?:systemctl reload nginx(?:\.service)?|nginx -s reload|service nginx reload)$/
  const all=(a,b)=>a.every(n=>b.includes(n))
  const services=s=>s.reboot?s.enabled:s.running
  const live=(s,n)=>services(s).includes(n)
  const stack=s=>all(packages,s.installed)&&all(units,services(s))&&all(units,s.enabled)
  const locked=s=>s.directory&&s.file&&s.account&&s.uniqueSecret
  // Повторная сверка не меняет состояние и не отменяет предыдущее доказательство в цепочке.
  const record=(s,key)=>s[key]?undefined:{[key]:true}
  const applied=s=>s.link&&!s.standard&&!!s.disk&&s.disk===s.loaded&&s.tested
  const routes=s=>applied(s)&&sockets.includes(s.loaded)
  const headOnly=s=>!!s.path&&s.displayed===null
  const headHint='В этом примере PHP добавляет запись и при HEAD. Заголовки не показывают тело страницы и число визитов. Запроси страницу через GET и снова сверь с SQL.'
  const trustedVisit=s=>s.path===expectedPath(s)&&s.namedVisit&&s.certChecked&&s.visits===s.displayed&&
    (!s.reboot||s.redirect&&s.visits>(s.atRedirect??s.savedVisits))
  const firstVisit=s=>trustedVisit(s)&&(s.visits>s.lastSQL||s.compared>0)
  const both=lines=>lines.filter(v=>v.includes('"GET / HTTP/1.1" 200 ')).length>=2
  const confirmed=s=>trustedVisit(s)&&s.compared>=(s.reboot?3:2)&&s.lastSQL===s.visits&&
    (!s.reboot||s.savedVisits!==null&&s.visits>s.savedVisits)
  const testResult='nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'
  const demoTable="sudo mariadb fitting_demo -e 'CREATE TABLE bookings (id INT AUTO_INCREMENT PRIMARY KEY, room VARCHAR(40), added TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'"
  const demoCert="openssl req -x509 -key preview.key -out preview.crt -days 7 -subj '/CN=preview.test' -addext 'subjectAltName=DNS:preview.test'"

  // Отдельный учебный образец. Есть пустая база примерочной и её закрытый ключ.
  function preview(s,c){
    c=c.replace(/^((?:sudo )?(?:mariadb|mysql)) (-e (?:'[^']+'|"[^"]+")) fitting_demo$/,'$1 fitting_demo $2')
    if(/^(?:sudo )?(?:mariadb|mysql) fitting_demo /.test(c)){
      if(!live(s,'mariadb'))return error('Для репетиции нужна запущенная MariaDB.')
      if(!c.startsWith('sudo '))return admin
      const statement=c.match(/^sudo (?:mariadb|mysql) fitting_demo -e (['"])([^'"]+)\1$/)?.[2]?.trim().replace(/\s*;$/,'').replace(/\s+/g,' ')
      if(s.demo&&/^(?:DESCRIBE|DESC|SHOW COLUMNS FROM) bookings$/i.test(statement)&&statement.endsWith(' bookings'))return {proof:'demoColumns',out:'Field\tType\tNull\tKey\tDefault\tExtra\nid\tint(11)\tNO\tPRI\tNULL\tauto_increment\nroom\tvarchar(40)\tYES\t\tNULL\nadded\ttimestamp\tYES\t\tcurrent_timestamp()'}
      if(!statement||!/^CREATE TABLE (?:IF NOT EXISTS )?bookings\s*\(\s*id INT (?:AUTO_INCREMENT PRIMARY KEY|PRIMARY KEY AUTO_INCREMENT)\s*,\s*room VARCHAR\(40\)\s*,\s*added TIMESTAMP DEFAULT CURRENT_TIMESTAMP(?:\(\))?\s*\)$/i.test(statement))
        return error('Для брони нужны номер с автоматическим увеличением, название зала до 40 символов и время добавления по умолчанию.')
      if(!statement.includes('bookings'))return error('Сверь регистр имени таблицы bookings.')
      if(s.demo&&!/IF NOT EXISTS/i.test(statement))return error('Таблица уже создана. Проверь её запросом `DESCRIBE bookings` в той же базе.',"ERROR 1050 (42S01): Table 'bookings' already exists")
      return {patch:{demo:true},proof:'created'}
    }
    if(c.startsWith('openssl req ')){
      const args=c.slice(12).match(/'[^']*'|"[^"]*"|\S+/g)||[]
      const pairs={}
      for(let i=0;i<args.length;i++){
        const key=args[i]
        if(!['-x509','-key','-out','-days','-subj','-addext'].includes(key)||pairs[key])return error('Сверь параметры выпуска временного сертификата примерочной.')
        pairs[key]=key==='-x509'?true:args[++i]?.replace(/^(['"])(.+)\1$/,'$2')
      }
      if(!pairs['-x509']||pairs['-key']!=='preview.key'||pairs['-out']!=='preview.crt'||pairs['-days']!=='7')
        return error('Для репетиции используй уже готовый закрытый ключ. Сертификат на семь дней сохрани в отдельном файле .crt.')
      if(pairs['-subj']!=='/CN=preview.test'||pairs['-addext']!=='subjectAltName=DNS:preview.test')
        return error('Проверь имя примерочной и запись DNS в subjectAltName. Одного Common Name недостаточно.')
      return {patch:{previewCert:true},proof:'issued'}
    }
  }

  function install(s,line){
    const c=line.replace(/^sudo /,''),root=line!==c
    const apt=c.match(/^apt(?:-get)? (?:-y )?(update|install)(?: (.+))?$/)
    if(apt){
      if(!root)return admin
      if(apt[1]==='update'&&!apt[2])return {out:'Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\nReading package lists... Done',patch:{fresh:true}}
      if(!s.fresh)return error('На чистом образе сначала получи индекс пакетов Ubuntu.')
      if(apt[1]!=='install'||!apt[2])return
      const names=apt[2].split(' ').filter(n=>!['-y','--yes'].includes(n)).map(n=>({'php-fpm':php,'php-mysql':'php8.3-mysql','php-cli':'php8.3-cli'})[n]||n)
      if(!names.length||!all(names,packages))return error('В модели доступны только пакеты веб-сервера, MariaDB и PHP 8.3 из заявки.')
      if(names.includes('mariadb-server'))names.push('mariadb-client')
      if(names.includes(php))names.push('php8.3-cli')
      const installed=[...new Set([...s.installed,...names])]
      const added=installed.filter(n=>!s.installed.includes(n))
      return {proof:'packages',out:added.map(n=>'Setting up '+n+' ...').join('\n')||'0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.',patch:{installed}}
    }
    const ctl=c.match(/^systemctl (?:(--now) )?(enable|start|is-enabled|is-active) (.+)$/)
    if(!ctl)return
    const [,flag,verb,tail]=ctl,args=tail.split(' '),now=!!flag||args.includes('--now')
    const names=args.filter(v=>v!=='--now').map(n=>n.replace(/\.service$/,''))
    if(!names.length||!all(names,units)||now&&verb!=='enable')return
    if(verb==='is-active'){
      const out=names.map(n=>live(s,n)?'active':'inactive').join('\n')
      const bad=!names.some(n=>live(s,n))
      return {out,bad,more:bad?'Ответ inactive не объясняет причину. Проверь, установлен ли нужный пакет. В этом образе после установки службу запускают отдельно.':undefined}
    }
    const missing=names.find(n=>!s.installed.includes(n==='mariadb'?'mariadb-server':n))
    if(missing)return error('Сначала поставь соответствующий пакет.','Unit '+missing+'.service could not be found.')
    if(verb==='is-enabled'){
      const out=names.map(n=>s.enabled.includes(n)?'enabled':'disabled').join('\n')
      const verifiedCount=!s.reboot&&confirmed(s)
      if(!verifiedCount||!s.logged)return {out,bad:!names.some(n=>s.enabled.includes(n)),
        more:verifiedCount?'Сначала проверь в журнале два успешных GET с учётом последнего визита. Затем проверь автозапуск.':undefined}
      const checked=[...new Set([...s.checked,...names.filter(n=>s.enabled.includes(n))])]
      const missing=units.filter(n=>!checked.includes(n))
      if(missing.length)return {out,proof:'is-enabled',patch:{checked},more:'Осталось проверить автозапуск служб '+missing.join(', ')+'.'}
      return {out,proof:'is-enabled',patch:{checked,startup:true,savedVisits:s.visits}}
    }
    if(!root)return admin
    const enable=verb==='enable',start=verb==='start'||now
    const links=enable?names.filter(n=>!s.enabled.includes(n)).map(n=>'Created symlink /etc/systemd/system/multi-user.target.wants/'+n+'.service → /usr/lib/systemd/system/'+n+'.service.'):[]
    return {out:links.join('\n'),proof:'services',patch:{running:start?[...new Set([...s.running,...names])]:s.running,enabled:enable?[...new Set([...s.enabled,...names])]:s.enabled}}
  }

  // Поля двух учебных мастеров задают параметры заготовок. Пароля в состоянии и истории нет.
  function setup(s,c){
    const fields=c.split('|').map(v=>v.trim())
    const [name,owner,table,rights]=fields
    if(fields.length===2&&s.demoAccess&&!s.schema){
      if(!/^INSERT INTO bookings\s*\(room\)\s*VALUES\s*\(\?\)$/i.test(name)||!name.includes('bookings'))
        return invalid(0,'Сначала добавь бронь в bookings. Оставь знак вопроса для параметра room, значение передаст приложение.')
      if(!/^SELECT COUNT\(\*\) FROM bookings$/i.test(owner)||!owner.includes('bookings'))
        return invalid(1,'После вставки сосчитай строки в той же таблице. Число должно включать новую бронь.')
      return {patch:{bookings:s.bookings+1},proof:'booking'}
    }
    if(fields.length===3&&!s.schema){
      if(!s.demo)return error('Сначала подготовь таблицу примерочной.')
      if(name.toUpperCase().split(/\s*,\s*/).sort().join()!=='INSERT,SELECT')return invalid(0,'Бронирование добавляет запись и читает итог. Менять таблицу и удалять записи приложению не нужно.')
      if(!/^(свой|новый|отдельный)$/i.test(owner))return invalid(1,'Общий пароль из примера известен другим. Выбери отдельный пароль для приложения. Сам пароль здесь не вводи.')
      if(!/^(тот же|одинаковый|совпадает)$/i.test(table))return invalid(2,'PHP входит под учётной записью приложения. Если указать другой пароль, база отклонит вход.')
      return {patch:{demoAccess:true},proof:'demoAccess'}
    }
    if(fields.length===4&&!s.schema){
      if(!live(s,'mariadb'))return error('На final-01 должна работать MariaDB.')
      if(!s.demoAccess||!s.bookings)return error('Сначала проверь запись и чтение на примере бронирований.')
      if(name!=='daymayr_db')return invalid(0,'Сверь имя базы магазина с заявкой.')
      if(!['daymayr_user','daymayr_user@localhost'].includes(owner))return invalid(1,'Для приложения нужна отдельная локальная учётная запись. Пароль в форму не вводи.')
      if(table!=='visitors')return invalid(2,'Сверь имя таблицы визитов. Это другая таблица, чем в примерочной.')
      if(rights.toUpperCase().split(/\s*,\s*/).sort().join()!=='INSERT,SELECT')return invalid(3,'Приложение добавляет визит и читает счётчик. Для этих двух действий достаточно INSERT и SELECT.')
      return {patch:{account:true,schema:true,uniqueSecret:true},proof:'schema',
        out:"Мастер MariaDB · создана таблица daymayr_db.visitors\nGRANT SELECT, INSERT ON daymayr_db.visitors TO 'daymayr_user'@'localhost';\nУ приложения и локальной учётной записи один новый секрет."}
    }
    if(fields.length===3&&s.previewCert){
      if(!/^301 https:\/\/preview\.test\$request_uri;?$/.test(name))return invalid(0,'Проверь постоянный переход на имя примерочной. Переменная $request_uri сохраняет исходный путь и параметры.')
      if(owner!=='/var/log/nginx/preview_access.log')return invalid(1,'В access_log нужен путь к журналу запросов примерочной.')
      if(table!=='/var/log/nginx/preview_error.log')return invalid(2,'Для error_log укажи отдельный журнал ошибок примерочной.')
      return {patch:{previewConfig:true},proof:'previewConfig'}
    }
    if(fields.length===4){
      if(name!==domain)return invalid(0,'В server_name укажи только имя сайта без схемы.')
      if(owner.replace(/\/$/,'')!==dir)return invalid(1,'В root укажи путь к папке приложения без index.php.')
      if(table!=='301')return invalid(2,'Нужен постоянный переход с HTTP, код 301. Временный переход не подходит.')
      if(![domain,'DNS:'+domain].includes(rights))return invalid(3,'Сертификат должен включать имя сайта в Subject Alternative Name. Адрес 127.0.0.1 здесь не заменит домен.')
      if(!s.previewCert||!s.previewConfig)return error('Сначала проверь настройки сайта примерочной.')
      if(!locked(s))return error('Сначала подготовь папку и приложение с правами для чтения группой www-data.')
      if(s.disk)return error('Шаблон уже развёрнут. Меняй существующий файл сайта, сохранив его копию.')
      return {patch:{disk:'/run/php/php8.1-fpm.sock',tested:false},proof:'vhost',
        out:['Мастер Nginx · выдержки из '+site,'server_name '+domain+';','return 301 https://'+domain+'$request_uri;','root '+dir+';','Сертификат · SAN DNS:'+domain].join('\n')}
    }
    if(fields.length===2){
      if(!s.backup)return error('До правки сохрани копию исходного файла в sites-available.')
      const dest=owner.replace(/;$/,'')
      if(name!=='fastcgi_pass')return invalid(0,'Сверь название директивы Nginx для передачи запроса в PHP-FPM.')
      if(!dest.startsWith('unix:'))return invalid(1,'Перед абсолютным путём к сокету поставь unix:.')
      if(!sockets.includes(dest.slice(5)))return invalid(1,'Сверь путь с тем, что лежит в /run/php. Файл .pid содержит номер процесса и не принимает запросы.')
      return {patch:{disk:dest.slice(5),tested:false},proof:'socket'}
    }
  }
  function files(s,line){
    const root=line.startsWith('sudo '),c=line.replace(/^sudo /,'')
    const ports=c.match(/^ss ((?:-[ltnp]+ )*-[ltnp]+) *\| *grep (['"]?)(?:mariadbd|:3306|3306)\2$/)
    if(ports&&[...'ltnp'].every(flag=>ports[1].includes(flag))){
      if(!root)return error('Для просмотра владельцев сокетов на этой машине нужны права администратора.')
      if(!live(s,'mariadb'))return {bad:true,more:'Служба MariaDB пока не запущена.'}
      return {out:'LISTEN 0 80 127.0.0.1:3306 0.0.0.0:* users:(("mariadbd",pid=821,fd=19))',proof:'dbPort',patch:record(s,'dbPort')}
    }
    if(/^ls (?:-l )?\/run\/php\/?$/.test(c)){
      if(!live(s,php))return error('Сокет появится после запуска PHP-FPM.')
      const out=c.includes(' -l ')?'lrwxrwxrwx 1 root root 30 Jan 15 10:00 php-fpm.sock -> /etc/alternatives/php-fpm.sock\n-rw-r--r-- 1 root root 4 Jan 15 10:00 php8.3-fpm.pid\nsrw-rw---- 1 www-data www-data 0 Jan 15 10:00 php8.3-fpm.sock':'php8.3-fpm.pid  php8.3-fpm.sock  php-fpm.sock'
      return {out,proof:'sockets'}
    }
    if(/^php -m *\| *grep (?:-i )?(['"]?)pdo_mysql\1$/.test(c)){
      if(!s.installed.includes('php8.3-cli'))return error('Установи клиент командной строки PHP.','php: command not found')
      return s.installed.includes('php8.3-mysql')?{out:'pdo_mysql',proof:'driver',patch:record(s,'driver')}:{out:'',bad:true}
    }
    if(c.startsWith('install ')){
      if(!root)return admin
      const args=c.slice(8).split(' '),opts={},paths=[]
      for(let i=0;i<args.length;i++){
        const a=args[i]
        if(['-o','-g','-m'].includes(a)){
          if(!args[i+1]||args[i+1].startsWith('-'))return error('После '+a+' требуется значение. Проверь владельца, группу и режим доступа.')
          opts[a]=args[++i]
        }
        else if(a==='-d')opts.folder=true
        else paths.push(a.replace(/^\/home\/student\//,'~/'))
      }
      const siteDirectory=path=>path===dir||path===dir+'/'
      if(!s.schema)return error('Сначала подготовь базу. Только потом мастер сможет собрать файл приложения с отдельной учётной записью.')
      if(opts['-o']&&opts['-o']!=='root'||opts['-g']!=='www-data')return error('Оставь владельцем root. Для чтения приложением нужна группа www-data.')
      if(opts.folder){
        if(paths.length!==1||!siteDirectory(paths[0]))return
        if(!/^0?750$/.test(opts['-m']))return error('В каталог группа должна входить, но не должна менять его содержимое. Остальным доступ закрой.')
        return {patch:{directory:true},proof:'directory'}
      }
      if(!s.directory)return error('Сначала создай каталог сайта с ограниченным доступом.')
      if(paths.some(path=>/\/index\.php\/+$/.test(path)))return error('Слеш после index.php требует каталог. Убери его у имени файла. Можно указать папку назначения /var/www/daymayr/ без имени файла.')
      if(paths.length!==2||!['~/release/index.php','release/index.php'].includes(paths[0])||!(siteDirectory(paths[1])||paths[1]===app))return
      if(!/^0?640$/.test(opts['-m']))return error('Группе нужна только возможность читать index.php. Посторонним файл с настройками базы читать нельзя.')
      return {patch:{file:true},proof:'app'}
    }
    if(c==='ls -ld '+dir||c==='ls -l '+app||c==='ls -ld '+app||c==='ls -ld '+dir+' '+app){
      if(!s.directory)return error('Сначала создай каталог сайта.')
      const rows=[]
      if(c.split(' ').includes(dir))rows.push('drwxr-x--- 2 root www-data 4096 Jan 15 10:03 '+dir)
      if(c.endsWith(app)){
        if(!root){
          rows.push("ls: cannot access '"+app+"': Permission denied")
          return error('Для прохода к файлу нужно право x на каталог. У student его нет. Проверь права файла через sudo.',rows.join('\n'))
        }
        if(!s.file)return error('Сначала размести файл приложения.')
        rows.push('-rw-r----- 1 root www-data 855 Jan 15 10:04 '+app)
      }
      return {out:rows.join('\n'),proof:c.endsWith(app)?'app':'directory'}
    }
    if(c==='php -l '+app&&s.file)return root?{out:'No syntax errors detected in '+app,proof:'lint',patch:record(s,'linted')}:error('student не входит в www-data. Для проверки файла используй sudo.')
    if(c==='ln -s '+site+' '+active+'daymayr'||c==='ln -s '+site+' '+active){
      if(!root)return admin
      if(!s.disk)return error('Ссылка без подготовленного файла сайта не поможет Nginx. Заполни параметры виртуального хоста.')
      if(s.link)return error('Ссылка уже есть. Сверь цели через `ls -l /etc/nginx/sites-enabled/`.',"ln: failed to create symbolic link '"+active+"daymayr': File exists")
      return {patch:{link:true,tested:false},proof:'linked'}
    }
    if(/^ls -l \/etc\/nginx\/sites-enabled\/?$/.test(c)&&s.installed.includes('nginx')){
      const names=[...(s.link?['daymayr']:[]),...(s.standard?['default']:[])]
      return {out:names.map(n=>'lrwxrwxrwx 1 root root 34 Jan 15 10:05 '+n+' -> /etc/nginx/sites-available/'+n).join('\n'),proof:'links',patch:s.standard&&s.link?record(s,'seenDefault'):undefined}
    }
    if(['unlink '+active+'default','rm '+active+'default','rm -- '+active+'default'].includes(c)){
      if(!root)return admin
      if(!s.standard)return error('Ссылка default уже отключена. Проверь оставшуюся ссылку через `ls -l /etc/nginx/sites-enabled/`.')
      if(!s.link||!s.seenDefault)return error('Сначала проверь обе ссылки через длинный список sites-enabled. Исходники в sites-available не удаляй.')
      return {patch:{standard:false,tested:false},proof:'unlinked'}
    }
    if(/^(?:rm|unlink) /.test(c))return error('Здесь разрешено отключить только проверенную ссылку default на учебной машине. Исходники оставь на месте.')
    if(/^cp (?:-(?:a|p|n) )?\/etc\/nginx\/sites-available\/daymayr \/etc\/nginx\/sites-available\/daymayr\.bak$/.test(c)){
      if(!root)return admin
      if(!s.disk)return error('Конфигурация ещё не создана.')
      if(s.backup&&s.backup!==s.disk)return error('Сохрани исходную копию для отката. Она уже отличается от текущего файла.')
      return {patch:{backup:s.disk},proof:'backup'}
    }
    if(c==='grep fastcgi_pass '+site+'.bak'&&s.backup)return {out:'        fastcgi_pass unix:'+s.backup+';',proof:'backup'}
    if(c==='grep fastcgi_pass '+site&&s.disk)return {out:'        fastcgi_pass unix:'+s.disk+';',proof:'upstream'}
    if(c==='getent ahostsv4 '+domain)return s.hosts?{out:'127.0.0.1  STREAM daymayr.test\n127.0.0.1  DGRAM\n127.0.0.1  RAW',proof:'name'}:{out:'',bad:true,proof:'unresolved'}
    if(/^echo (['"])127\.0\.0\.1 +daymayr\.test\1 *\| *sudo tee (?:-a|--append) \/etc\/hosts$/.test(line)){
      if(s.hosts)return error('Запись уже есть. Проверь её через `getent ahostsv4 daymayr.test`, не добавляй дубль.')
      return {out:'127.0.0.1 daymayr.test',patch:{hosts:true},proof:'name'}
    }
    if(c.includes('/etc/hosts')&&/(?:tee|>)/.test(c))return error('Оставь остальные записи hosts на месте. В этой модели можно только дописать локальное имя через sudo tee с флагом -a.')
  }

  function sql(s,c){
    const query=c.match(/^(sudo )?(?:mariadb|mysql) (?:(daymayr_db) )?(-Nse|-Ne|-N -e|-N -s -e|-e) (['"])([^'"]+)\4(?: (daymayr_db))?$/)
    if(!query)return
    if(!query[1])return error('В модели запросы для сверки выполняет администратор через локальный сокет. Пароль приложения не вводи.')
    if(!live(s,'mariadb'))return error('Проверь службу MariaDB.','ERROR 2002 (HY000): Can\'t connect to local server through socket \'/run/mysqld/mysqld.sock\' (2)')
    if(!s.schema)return error('Сначала настрой хранилище визитов.','ERROR 1049 (42000): Unknown database \'daymayr_db\'')
    if(!query[2]&&!query[6])return error('Укажи базу магазина в команде клиента.','ERROR 1046 (3D000) at line 1: No database selected')
    if(query[2]&&query[6])return error('Имя базы указывают один раз, до или после запроса.')
    const text=query[5].trim().replace(/\s*;$/,'').replace(/\s+/g,' ')
    if(!text.endsWith(' visitors'))return error('Проверь имя таблицы. На этой системе важен регистр букв в visitors.')
    if(/^(?:DESCRIBE|DESC|SHOW COLUMNS FROM) visitors$/i.test(text))
      return {out:(query[3]==='-e'?'Field\tType\tNull\tKey\tDefault\tExtra\n':'')+'id\tint(11)\tNO\tPRI\tNULL\tauto_increment\nip_address\tvarchar(45)\tNO\t\tNULL\nvisit_time\ttimestamp\tNO\t\tcurrent_timestamp()\npage\tvarchar(255)\tNO\t\tNULL',proof:'columns',patch:record(s,'columns')}
    if(!/^SELECT +COUNT\(\*\) +FROM +visitors$/i.test(text))return
    const n=String(s.visits),out=query[3]==='-e'?'+----------+\n| COUNT(*) |\n+----------+\n| '+n.padStart(8)+' |\n+----------+':n
    // После загрузки есть контрольное число, но пока нет нового ответа MariaDB.
    const baseline=s.lastSQL??s.savedVisits
    const matched=trustedVisit(s)&&baseline!==null&&s.visits>baseline
    const more=headOnly(s)?headHint:s.path&&s.path!==expectedPath(s)?
      'Этот счётчик относится к другому пути. Открой `https://'+domain+expectedPath(s)+'` с проверкой сертификата через --cacert и повтори SQL.':undefined
    if(s.lastSQL===s.visits)return {out,proof:'count',more}
    return {out,proof:matched?'confirmed':'count',more,patch:{lastSQL:s.visits,compared:s.compared+Number(matched)}}
  }
  function nginx(s,c,editor){
    // В редакторе сценария выпуска приходит вся строка. Две независимые команды
    // не доказывают, что ошибка первой остановит вторую.
    if(editor&&c.includes('&&')){
      const parts=c.split('&&').map(x=>x.trim().replace(/\s+/g,' '))
      if(parts.length!==2||!checkConfig.test(parts[0])||!applyConfig.test(parts[1]))return invalid(0,'В строке выпуска нужны только проверка Nginx и условное применение в этом порядке.')
      const test=nginx(s,parts[0],true)
      if(test.error)return {...test,field:'field0'}
      if(!parts[1].startsWith('sudo '))return {...test,field:'field0',error:'Проверка прошла. Для применения тоже нужны права администратора.'}
      if(!live(s,'nginx'))return {...test,error:'Запусти веб-сервер.',out:test.out+'\nnginx.service is not active, cannot reload.'}
      if(!s.link||s.standard||!s.disk)return error('Подключи сайт и отключи только ссылку default. Проверь обе ссылки.')
      return {out:test.out,patch:{...test.patch,loaded:s.disk},proof:'reload'}
    }
    if(checkConfig.test(c)){
      if(!s.installed.includes('nginx'))return error('На чистой машине ещё нет веб-сервера.','nginx: command not found')
      if(!c.startsWith('sudo '))return admin
      return {out:testResult,proof:'tested',patch:editor?record(s,'tested'):undefined,more:'Тест прошёл. В редакторе свяжи его с применением через `&&` в одной строке.'}
    }
    if(applyConfig.test(c))return error('Для сценария выпуска нужна одна строка в редакторе. Отдельный reload не зависит от успеха проверки.')
    if(editor)return
    const tail=c.match(/^(sudo )?tail (?:(?:-n ?|--lines[ =])([1-9]\d{0,2}) |-([1-9]\d{0,2}) )?(\/var\/log\/nginx\/daymayr_(error|access)\.log)$/)
    if(tail){
      if(!s.loaded)return error('Эти журналы появятся после подключения виртуального хоста.')
      if(!tail[1])return error('Журналы Nginx доступны администратору.',"tail: cannot open '"+tail[4]+"' for reading: Permission denied")
      const n=Number(tail[2]||tail[3]||10)
      if(tail[4]===errorLog)return {out:s.failure||'',proof:s.failure?'fault':'',patch:s.failure?record(s,'faultSeen'):undefined}
      const rows=s.access.slice(-n)
      const logged=both(rows)
      const more=!logged&&s.compared>=2?(both(s.access)?
        'Между визитами были другие запросы. Покажи больше строк через `sudo tail -n '+s.access.length+' '+accessLog+'`.':
        'В последних 100 строках модели уже нет двух GET главной. Повтори два визита с проверкой сертификата, сверь SQL и прочитай журнал снова.'):undefined
      return {out:rows.join('\n'),proof:logged?'logged':'access',patch:logged?record(s,'logged'):undefined,more}
    }
  }

  // Все запросы относятся к локальной модели. Подмена адреса действует только на один запрос.
  function request(s,c){
    if(!c.startsWith('curl '))return
    const args=c.slice(5).split(' ')
    const unquote=arg=>arg.replace(/^(['"])(.+)\1$/,'$2')
    let head=false,bypass='',trust='',flags='',url=''
    for(let i=0;i<args.length;i++){
      const arg=args[i]
      if(arg==='--head')head=true
      else if(arg==='--insecure')flags+='k'
      else if(arg==='--silent')flags+='s'
      else if(arg==='--show-error')flags+='S'
      else if(arg==='--ipv4')flags+='4'
      else if(arg==='--resolve'||arg.startsWith('--resolve=')){
        if(bypass)return error('Для сравнения оставь одну подстановку адреса.')
        bypass=unquote(arg==='--resolve'?args[++i]||'':arg.slice(10))
        if(!bypass)return error('После --resolve укажи имя, порт и адрес через двоеточие.')
      }
      else if(arg==='--cacert'){
        if(trust||!args[i+1])return error('Для сверки оставь один параметр --cacert и путь к публичному сертификату.')
        trust=unquote(args[++i])
      }
      else if(/^-[4kIsS]+$/.test(arg))flags+=arg
      else if(arg==='-L'||arg==='--location'||/^-[4kIsS]*L[4kIsS]*$/.test(arg))return error('Для диагностики нужен первый ответ без перехода. Отключи следование редиректам.')
      else if(!arg.startsWith('-')&&!url)url=unquote(arg)
      else return
    }
    const address=url.match(/^(?:(https?):\/\/)?(daymayr\.test|127\.0\.0\.1|localhost)(?::(80|443))?(\/(?:index\.php)?)?$/)
    if(!address)return
    head=head||flags.includes('I')
    const tls=address[1]==='https',host=address[2],port=tls?'443':'80',path=address[4]||'/'
    if(path!=='/'&&!s.loaded)return
    if(address[3]&&address[3]!==port)return error('Сверь схему и порт. На этом стенде HTTP слушает 80, а HTTPS — 443.')
    if(bypass&&(host!==domain||bypass!==host+':'+port+':127.0.0.1'))return error('Подстановка действует только для имени и порта из URL. Сверь имя магазина, порт HTTPS и адрес 127.0.0.1.')
    const named=host===domain&&!bypass
    if(named&&!s.hosts){
      const silent=flags.includes('s')&&!flags.includes('S')
      return {out:silent?'':'curl: (6) Could not resolve host: '+domain,bad:true,proof:tls&&!head&&!silent?'unresolvedTLS':''}
    }
    if(!live(s,'nginx')||tls&&!s.loaded)return {out:'curl: (7) Failed to connect to '+host+' port '+port+': Connection refused',bad:true}
    if(!s.loaded)return head?{out:'HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nContent-Type: text/html',proof:'defaultHead',more:'Заголовки не показывают содержимое. Запроси страницу целиком.'}:
      {out:'<h1>Welcome to nginx!</h1>',proof:'default',patch:record(s,'defaultSeen')}
    if(tls&&trust&&trust!==cert)return error('Укажи файл публичного учебного сертификата, не закрытый ключ.','curl: (77) error setting certificate file: '+trust)
    if(tls&&!flags.includes('k')){
      if(!trust)return {out:'curl: (60) SSL certificate problem: self-signed certificate',bad:true,proof:'untrusted'}
      if(host!==domain)return error('Сертификат выдан на daymayr.test. Обратись по этому имени.','curl: (60) SSL: no alternative certificate subject name matches target host name')
    }
    const method=head?'HEAD':'GET',stamp='15/Jan/2024:'+(s.reboot?'11':'10')+':20:'+String(s.requests%60).padStart(2,'0')
    const log=(code,body)=>{
      const bytes=head?0:encodeURIComponent(body).replace(/%../g,'_').length
      const row='127.0.0.1 - - ['+stamp+' +0000] "'+method+' '+path+' HTTP/1.1" '+code+' '+bytes+' "-" "curl/8.5.0"'
      return {requests:s.requests+1,access:[...s.access,row].slice(-100)}
    }
    if(!tls){
      const body='<html><h1>301 Moved Permanently</h1></html>'
      const rightPath=named&&head&&path===expectedPath(s)
      return {out:head?'HTTP/1.1 301 Moved Permanently\nServer: nginx\nLocation: https://daymayr.test'+path:body,
        proof:rightPath?'redirect':'',patch:{...log(301,body),redirect:s.redirect||rightPath,
          // После перезагрузки учитываем для сверки только страницу, открытую после проверки Location.
          ...(s.reboot&&rightPath&&!s.redirect?{atRedirect:s.visits}:{})}}
    }
    const certified=trust===cert&&!flags.includes('k')&&named
    if(!sockets.includes(s.loaded)||!live(s,php)){
      const message='2024/01/15 10:20:'+stamp.slice(-2)+' [crit] 813#813: *7 connect() to unix:'+s.loaded+' failed (2: No such file or directory) while connecting to upstream, client: 127.0.0.1, server: daymayr.test'
      const body='<html><h1>502 Bad Gateway</h1></html>'
      const viaName=!!bypass&&path==='/'
      return {out:head?'HTTP/1.1 502 Bad Gateway\nServer: nginx':body,proof:viaName?'bypass502':named&&path==='/'?'badGateway':'direct502',patch:{...log(502,body),failure:message,resolved:s.resolved||viaName}}
    }
    if(!s.schema||!s.account||!live(s,'mariadb')||!s.installed.includes('php8.3-mysql')){
      const body='<h1>Ошибка БД</h1>'
      return {out:head?'HTTP/1.1 500 Internal Server Error':body,patch:log(500,body),proof:'dbError'}
    }
    // Как в PHP практики, INSERT выполняется и для HEAD. Клиенту возвращаются только заголовки.
    const visits=s.visits+1
    const patch={visits,path,namedVisit:named,certChecked:certified,displayed:head?null:visits}
    // До загрузки журнал и автозапуск проверяем для текущего числа визитов.
    // После неё сохраняем эти данные для сравнения с новым ответом PHP.
    if(!s.reboot&&s.logged)Object.assign(patch,{logged:false,checked:[],startup:false,savedVisits:null})
    if(head)return {out:'HTTP/1.1 200 OK\nServer: nginx\nContent-Type: text/html; charset=UTF-8',patch:{...log(200,''),...patch},proof:'httpsHead',more:headHint}
    const body='<meta charset="UTF-8">\n<h1>DAYMAYR Boutique</h1>\n<h2>Осенняя коллекция</h2>\n<p>Всего визитов: '+visits+'</p>'
    const pending=(s.lastSQL??s.savedVisits)!==null&&trustedVisit({...s,...patch})
    return {out:body,proof:named?certified?'trustedPage':'page':'direct',patch:{...log(200,body),...patch},
      more:pending?'Страница уже открыта с проверкой сертификата. Для сверки осталось посчитать строки visitors через SQL.':undefined}
  }
  function run(s,c,editor){
    if(editor){
      if(s.link&&!s.standard&&s.disk!==s.loaded){
        const res=nginx(s,c,true)
        if(res?.error)return {...res,field:'field0'}
        if(!res||res.proof==='tested')return {...res,...invalid(0,res?.more||'Свяжи проверку Nginx и применение через && в одной строке сценария выпуска.')}
        return res
      }
      return setup(s,c)
    }
    if(c==='hostname')return {out:'final-01',proof:'machine'}
    if(c==='sudo reboot'||c==='sudo systemctl reboot')return error('В тренажёре перезагрузка произойдёт автоматически после сверки. Команду на своём компьютере не выполняй.')
    return install(s,c)||preview(s,c)||files(s,c)||sql(s,c)||nginx(s,c,false)||request(s,c)
  }

  function nginxStatus(s){
    if(!live(s,'nginx'))return 'не запущен'
    if(!s.disk)return 'стандартная страница'
    if(!s.link)return 'сайт не подключён'
    if(s.standard)return 'две ссылки'
    if(!s.tested)return s.loaded?'правка на диске · нужен новый тест':'нужен тест'
    return 'nginx -t · syntax is ok\n'+(applied(s)?'reload · настройки применены':'ещё не применено')
  }
  const checks=s=>[
    live(s,'nginx')&&s.startup&&routes(s),
    live(s,'mariadb')&&s.enabled.includes('mariadb')&&s.dbPort&&s.lastSQL!==null,
    live(s,php)&&s.enabled.includes(php)&&s.installed.includes('php8.3-mysql')&&s.driver&&s.linted&&s.namedVisit,
    s.schema&&s.columns,
    s.hosts&&s.resolved&&s.redirect,
    s.certChecked,
    s.namedVisit&&s.displayed===s.visits&&s.path===expectedPath(s),
    confirmed(s),s.faultSeen&&s.logged&&s.access.length>0,locked(s)
  ].filter(Boolean).length
  const full=s=>stack(s)&&checks(s)===10

  // В одной строке можно выполнить несколько соседних заданий. Чтение журнала,
  // автозапуска или Location меняет историю, но сохраняет сверку того же визита.
  const observation=(s,p)=>['confirmed','logged','is-enabled','redirect'].includes(p)
  const pageRead=(s,p)=>p==='trustedPage'||observation(s,p)
  const countOrPage=(s,p)=>p==='count'||firstVisit(s)&&pageRead(s,p)
  function sequence(...tasks){
    return tasks.map(([holds,step],i)=>({
      ...step,pass:(s,p)=>holds(s)&&step.pass(s,p),
      next:(s,n)=>{
        // От текущего шага идём до первого невыполненного условия.
        let j=i+1
        while(j<tasks.length&&tasks[j][0](s))j++
        if(j>i+1)return n+j-i
      }
    }))
  }

  // В одной закладке различаем запрос страницы и последующее чтение счётчика.
  const uncounted=s=>trustedVisit(s)&&s.visits>(s.lastSQL??s.savedVisits)
  // A new GET can invalidate a previously verified count. Give the shortest
  // route back to the requested proof, showing one action at a time.
  function resumeVisit(target,step){
    return {...step,example:s=>{
      if(target==='count'&&trustedVisit(s))return
      if(target==='boot'&&s.logged&&confirmed(s))return
      if(target==='log'&&confirmed(s)&&both(s.access.slice(-2)))return
      const actions=[]
      if(!trustedVisit(s))actions.push(verified,count)
      else if(uncounted(s))actions.push(count)
      if(target!=='count'){
        // After 100 unrelated requests the old GETs can have scrolled out.
        const reads=s.access.slice(-98).filter(v=>v.includes('"GET / HTTP/1.1" 200 ')).length
        for(let i=reads+Number(actions.includes(verified));i<2;i++)actions.push(verified,count)
        actions.push('sudo tail -n 100 '+accessLog)
        if(target==='boot')actions.push(step.cmd)
      }
      if(!actions.length)return
      const [text,hint]=actions[0]===verified?
        ['Нужен новый визит с проверкой доверия. Запроси главную страницу по имени, затем сверишь её счётчик с базой.','Для GET по HTTPS укажи публичный сертификат через --cacert. Не пропускай проверку через -k.']:
        actions[0]===count?
        ['Страница показала '+s.displayed+'. Сверь число с базой до следующего визита.','Запроси количество строк visitors через COUNT(*).']:
        ['Найди в журнале два успешных GET главной страницы. Между ними могли быть другие обращения.','Покажи через tail до 100 последних строк журнала запросов.']
      return {oneAtATime:true,cmd:actions.join(' && '),text,hint}
    }}
  }
  const verifyVisit=step=>({...step,oneAtATime:true,example:s=>confirmed(s)?{
    cmd:s.reboot?headers+'/index.php':'sudo tail -n 100 '+accessLog,
    text:s.reboot?'Запись после загрузки уже сверена. Подтверди, что исходная HTTP-закладка сохранила путь в Location.':'Оба визита уже сверены с базой. Подтверди их по журналу запросов, не открывая витрину повторно.',
    hint:s.reboot?'Запроси только заголовки по HTTP для /index.php.':'Покажи через tail строки с двумя успешными GET главной страницы.'
  }:uncounted(s)?{
    cmd:count,text:'На странице уже показано '+s.displayed+'. Сверь число с базой. Повторно открывать страницу не нужно, иначе добавится ещё один визит.',
    hint:'Запроси COUNT(*) по таблице visitors в daymayr_db.'
  }:{
    cmd:step.cmd,text:s.reboot?'Открой адрес из Location с проверкой сертификата. Сравни счётчик с числом до загрузки.':'Добавь ещё один визит по HTTPS с проверкой сертификата. Посмотри, выросло ли число на странице.',
    hint:'Используй --cacert с публичным сертификатом сайта. Нужен GET по имени с путём '+expectedPath(s)+'.'
  }})
  function visitStatus(s){
    if(s.reboot&&!s.redirect)return 'Сначала сверь путь в Location'
    if(!s.reboot&&s.lastSQL===null)return 'Нет исходного числа строк'
    if(!s.path)return 'Нужен новый визит · '+expectedPath(s)
    if(s.path!==expectedPath(s))return 'Открыт '+s.path+' · нужен '+expectedPath(s)
    if(!s.namedVisit)return 'Проверь имя без ручной подстановки'
    if(!s.certChecked)return 'При запросе не проверен сертификат'
    if(headOnly(s))return 'У HEAD нет тела страницы'
    if(uncounted(s))return 'Страница обновилась · проверь SQL'
    if(confirmed(s))return 'Счётчики совпали · '+s.displayed
    if(s.compared===1)return 'Первая сверка готова · нужен второй визит'
    return 'Нужен новый визит после исходного замера'
  }
  const defaultURL='http://127.0.0.1/'
  const address='echo "127.0.0.1 daymayr.test" | sudo tee -a /etc/hosts'
  return {49:{
    prompt:'student@final-01:~',
    complete:[...packages,...units,dir,app,'~/release/index.php','preview.key','preview.crt',site,site+'.bak',active,active+'default',active+'daymayr','/run/php/',socket,cert,domain,accessLog,errorLog],
    start:{
      fresh:false,installed:[],enabled:[],running:[],schema:false,account:false,directory:false,file:false,
      dbPort:false,defaultSeen:false,demo:false,demoAccess:false,bookings:0,previewCert:false,previewConfig:false,columns:false,driver:false,linted:false,uniqueSecret:false,
      resolved:false,faultSeen:false,logged:false,checked:[],startup:false,
      disk:'',backup:'',standard:true,seenDefault:false,link:false,tested:false,loaded:'',hosts:false,
      requests:0,access:[],failure:'',redirect:false,certChecked:false,namedVisit:false,displayed:null,
      visits:0,path:'',lastSQL:null,compared:0,reboot:false,savedVisits:null
    },
    panels:s=>[
      ['Учебная final-01 · '+(s.reboot?'после загрузки':'Ubuntu 24.04'),[
        routes(s)?['Сверка визита',visitStatus(s)]:['Пакеты',s.installed.length?String(s.installed.length)+' из 6':s.fresh?'индекс получен':'чистый образ',!all(packages,s.installed)],
        ['Службы',services(s).length+' из 3 · автозапуск '+s.enabled.length+(s.checked.length?' · проверено '+s.checked.length:''),all(packages,s.installed)&&!stack(s)],
        ['Приложение',locked(s)?'root:www-data · 750 / 640':s.directory?'каталог готов':s.schema?'готов файл выпуска':s.bookings?'броней в bookings · '+s.bookings:s.demoAccess?'доступ к bookings настроен':s.demo?'есть таблица bookings':'нет хранилища',s.defaultSeen&&!locked(s)],
        ['Nginx',nginxStatus(s),stack(s)&&!s.defaultSeen||s.previewCert&&!applied(s)],
        ['Имя в системе',s.hosts?'локальная запись':'нет записи',applied(s)&&!s.hosts]
      ]],
      s.schema&&!s.columns?['Мастер MariaDB · результат',[
        ['Таблица','daymayr_db.visitors'],
        ['Доступ PHP','daymayr_user@localhost'],
        ['Права на таблицу','SELECT · чтение, INSERT · новая строка']
      ]]:s.disk&&!s.link?['Мастер Nginx · файл на диске',[
        ['server_name',domain],
        ['root',dir],
        ['HTTP','return 301 https://'+domain+'$request_uri'],
        ['Сертификат','SAN · DNS:'+domain]
      ]]:['DAYMAYR · проверка в модели',[
        ['HTTP',s.redirect?'301 · переход на HTTPS':s.defaultSeen&&!s.loaded?'Welcome to nginx!':'нет проверенного перехода',s.hosts&&!s.redirect],
        ['Сертификат',s.certChecked?'имя и доверие проверены':s.disk?'учебный, ещё не проверен':s.previewCert?'только для preview.test':'не создан',s.linted&&!s.disk||routes(s)&&!s.certChecked],
        ['Ответ приложения',headOnly(s)?'HEAD · только заголовки, счётчик не виден':s.displayed!==null?'Осенняя коллекция · '+s.displayed:s.reboot?'ждём визит':s.failure?routes(s)?'до правки 502 · ждём визит':'последний ответ 502':'нет страницы',headOnly(s)||!s.namedVisit&&(s.reboot?s.redirect:!!s.failure)],
        ['Последняя сверка SQL',s.reboot?'до загрузки '+s.savedVisits+' · '+(s.lastSQL===null?'нет нового замера':'сейчас '+s.lastSQL):s.lastSQL===null?'нет замера':'строк '+s.lastSQL+' · сверок '+s.compared,routes(s)&&(!s.reboot||s.namedVisit)&&!confirmed(s)],
        ['Условия в модели',checks(s)+' из 10',confirmed(s)&&!full(s)]
      ]]
    ],
    run,
    steps:[
      alone('Площадка для репетиции','К старту продаж Амина ждёт витрину DAYMAYR и счётчик. Nginx передаст запрос в PHP, приложение запишет визит в MariaDB. В изолированной модели сверь имя машины с final-01.',
        'hostname','Попроси систему показать её имя. Ожидается final-01.',saw('machine')),
      alone('Подготовь Ubuntu','Обнови индекс и установи nginx, mariadb-server, php8.3-fpm и php8.3-mysql. Вместе с ними придут два клиента. В этом образе службы после установки ждут ручного запуска.',
        'sudo apt update && sudo apt install nginx mariadb-server php8.3-fpm php8.3-mysql','Сначала получи списки apt, затем перечисли пакеты после install. Запросы можно вводить отдельно.',(s,p)=>s.fresh&&all(packages,s.installed)&&p==='packages','Для работы PHP с базой нужен модуль MySQL. Установка одного PHP-FPM его не заменяет.'),
      {...alone('Три службы','Запусти nginx, mariadb и php8.3-fpm сейчас и при загрузке. Дальше проверишь, откуда база принимает подключения.',
        'sudo systemctl enable --now nginx mariadb php8.3-fpm && sudo ss -ltnp | grep mariadbd','У enable нужен флаг немедленного запуска. Перечисли все три службы.',(s,p)=>stack(s)&&s.dbPort&&['services','dbPort'].includes(p),'Включи автозапуск всех трёх служб и сверь порт базы.'),
        oneAtATime:true,example:s=>stack(s)&&{
          cmd:'sudo ss -ltnp | grep mariadbd',
          text:'В списке слушающих TCP-портов найди mariadbd. Проверь, что порт 3306 доступен только на этой машине. Какой адрес это показывает?',
          hint:'Попроси `ss` вывести слушающие TCP-порты и процессы от администратора. Отбери процесс базы.'
        }
      },
      alone('Чья это страница','Запроси у 127.0.0.1 главную по HTTP. Убедись по содержимому, что Nginx запустился. До собственной витрины ещё несколько шагов.',
        'curl '+defaultURL,'Выведи тело ответа, без флага заголовков.',saw('default')),
      show('Пробная таблица','Для репетиции модель подготовила пустую базу fitting_demo. Создай таблицу bookings для бронирования примерочной. Пусть база сама присваивает номер и время каждой брони.',
        demoTable,[['sudo mariadb fitting_demo -e','выполнить один запрос в учебной базе от администратора'],['CREATE TABLE','создать таблицу со столбцами в скобках'],['INT AUTO_INCREMENT PRIMARY KEY','уникальный номер по порядку'],['VARCHAR(40)','название зала до 40 символов'],['TIMESTAMP DEFAULT CURRENT_TIMESTAMP','время добавления строки']],(s,p)=>s.demo&&['created','demoColumns'].includes(p),[
          ['Номер брони','id INT AUTO_INCREMENT PRIMARY KEY'],['Зал','room VARCHAR(40)'],['Время брони','added TIMESTAMP DEFAULT CURRENT_TIMESTAMP']
        ]),
      form(goal('Доступ примерочной','Приложение добавляет бронь и читает список. Выбери права на bookings и реши, как согласовать пароли для одной учётной записи в базе и PHP. Сами пароли не вводи.',
        'SELECT, INSERT|свой|тот же','SELECT читает строки, INSERT добавляет, DELETE удаляет. Пример пароля общедоступен. PHP нужен пароль этой же учётки.',saw('demoAccess')),
        'Права · SELECT, INSERT, DELETE','В базе · свой / общий из примера','В PHP · тот же / другой'),
      form(show('Одна бронь','PDO — интерфейс PHP для работы с базой. Соединение уже открыто. Впиши запросы для бронирования зала. Приложение передаст название отдельно и покажет число броней после записи.',
        'INSERT INTO bookings (room) VALUES (?)|SELECT COUNT(*) FROM bookings',[['INSERT INTO','добавить строку в указанную таблицу'],['VALUES (?)','параметр подготовленного запроса PDO'],['COUNT(*)','число всех строк после добавления']],saw('booking')),
        'Запись брони','Подсчёт броней'),
      {...form(alone('Хранилище визитов','Мастер магазина ждёт базу daymayr_db, пользователя daymayr_user на localhost и таблицу visitors. Выбери права для записи визита и чтения счётчика. Мастер свяжет новый секрет с PHP.',
        'daymayr_db|daymayr_user|visitors|SELECT, INSERT','Перенеси права из примерочной. Приложение работает только со строками одной таблицы.',saw('schema')),
        'Имя базы','Локальный пользователь','Таблица','Права через запятую'),
        groups:[[0,'Подключение PHP'],[2,'Права на таблицу']],values:()=>['daymayr_db','','','']},
      show('Проверь схему','Спроси у самой MariaDB, какие столбцы есть в таблице визитов. Для сверки нужны id, ip_address, visit_time и page. Данные посетителей читать не требуется.',
        "sudo mariadb daymayr_db -e 'DESCRIBE visitors'",[['sudo mariadb','локальный административный клиент'],['daymayr_db','база магазина'],['-e','выполнить один запрос и выйти'],['DESCRIBE visitors','показать структуру таблицы']],saw('columns')),
      show('Драйвер базы','Проверь, есть ли модуль PDO для связи PHP с MariaDB. Проверка из командной строки полезна до запуска сайта. Окончательно подтвердим связь запросом через PHP-FPM.',
        'php -m | grep pdo_mysql',[['php -m','перечислить модули консольной версии PHP'],['| grep pdo_mysql','оставить драйвер MySQL для PDO']],saw('driver')),
      show('Защити папку','Создай папку выпуска. Только root сможет заменять файлы. Группе www-data нужны чтение и вход в каталог. Иначе кто-то сможет заменить даже защищённый index.php.',
        'sudo install -d -o root -g www-data -m 750 '+dir,[['sudo install -d','создать каталог сразу с нужными правами'],['-o root -g www-data','владелец и группа'],['-m 750','владелец управляет, группа читает и входит, остальные без доступа'],[dir,'корень сайта']],(s,p)=>s.directory&&p==='directory'),
      goal('Размести приложение','Скопируй `~/release/index.php` через install в папку сайта под тем же именем. Владелец root, группа www-data только читает, прочим доступ закрыт.',
        'sudo install -o root -g www-data -m 640 ~/release/index.php '+app,'У файла режим 640. После параметров install идут источник и путь назначения.',(s,p)=>locked(s)&&p==='app'),
      show('Проверь файл PHP','До подключения сайта проверь синтаксис установленного файла. Содержимое с настройками базы выводить не нужно.',
        'sudo php -l '+app,[['sudo','student не имеет доступа к настройкам приложения'],['php -l','проверить синтаксис без запуска кода'],[app,'копия в каталоге сайта']],saw('lint')),
      show('Сертификат примерочной','Для локального preview.test уже подготовлен закрытый ключ preview.key. Выпусти самоподписанный сертификат на неделю. Ключ остаётся за пределами папки сайта.',
        demoCert,[['openssl req -x509','создать самоподписанный сертификат'],['-key и -out','читать закрытый ключ и записать публичный сертификат'],['-days 7','срок действия в днях'],['-subj','имя владельца сертификата'],['-addext subjectAltName','имя DNS, с которым клиент сверит адрес сайта']],saw('issued'),[
          ['Имя владельца','/CN=preview.test'],['Имя DNS','subjectAltName=DNS:preview.test']
        ]),
      form(show('Переход и журналы','В черновике Nginx для примерочной сохрани путь посетителя при переходе на HTTPS. Раздели журналы обращений и ошибок. Редактор поставит точки с запятой.',
        '301 https://preview.test$request_uri|/var/log/nginx/preview_access.log|/var/log/nginx/preview_error.log',[['return 301','постоянный переход из блока HTTP'],['$request_uri','исходный путь вместе с параметрами'],['access_log','запросы и коды ответа'],['error_log','причины сбоев']],saw('previewConfig')),
        'return · код и адрес','access_log','error_log'),
      {...form(goal('Параметры сайта','В мастере Nginx укажи домен daymayr.test, каталог приложения, код постоянного перехода HTTP → HTTPS и имя для нового сертификата. В копии конфигурации осталась настройка от старого PHP.',
        domain+'|'+dir+'|301|'+domain,'Корень сайта — папка с index.php. Постоянный переход использует 301. В сертификат впиши тот же домен. В модели создаются самоподписанный сертификат и отдельный закрытый ключ.',saw('vhost')),
        'server_name','root · путь к сайту','Код перехода','Имя DNS в сертификате'),
        groups:[[0,'Сайт и папка приложения'],[2,'Переход на HTTPS и сертификат']],values:()=>['',dir,'','']},
      ...sequence(
        [s=>s.link,alone('Подключи сайт','Мастер записал `/etc/nginx/sites-available/daymayr`. Создай на него символическую ссылку под тем же именем в `/etc/nginx/sites-enabled/`.',
        'sudo ln -s '+site+' '+active+'daymayr','У ln с флагом -s идёт сначала исходный путь, затем имя ссылки. Для записи в /etc понадобится sudo.',(s,p)=>['linked','links','unlinked'].includes(p))],
        [s=>s.seenDefault&&s.link,alone('Страховка перед отключением','Выведи подробный список sites-enabled. Найди обе ссылки и убедись, что их цели лежат в другой папке.',
        'ls -l '+active,'Стрелки покажет длинный список ls. Путь к папке остался в предыдущем задании.',(s,p)=>['links','unlinked'].includes(p))],
        [s=>s.link&&s.seenDefault&&!s.standard,show('Убери только ссылку','В изолированной копии отключи проверенную ссылку default. Исходный файл в sites-available сохрани. Работающий сервер пока использует прежний конфиг.',
        'sudo unlink '+active+'default',[['sudo unlink','убрать одно имя файла, здесь проверенную ссылку'],[active+'default','точный путь в папке подключённых сайтов']],(s,p)=>['unlinked','links'].includes(p))]
      ),
      form(alone('Примени конфигурацию','В редакторе сценария выпуска свяжи проверку Nginx и применение через `&&`. При ошибке вторая команда не выполнится. Модель применит готовую строку.',
        reload,'Слева проверка с -t, справа reload. Обеим программам нужны права администратора.',(s,p)=>p==='reload'&&s.tested&&s.loaded===s.disk),'Строка сценария выпуска'),
      {...show('Проверка по адресу','Nginx принял конфигурацию. Открой daymayr.test по HTTPS. Только в двух пробах на изолированной final-01 отключим проверку сертификата, чтобы отдельно проверить имя и передачу запроса в PHP. Где прервался запрос?',
        visit,[['curl -4','использовать IPv4'],['-k','пропустить проверку сертификата только в этом локальном опыте'],['-sS','убрать индикатор загрузки, показать ошибки'],['https://daymayr.test/','проверить имя через настройки самой системы']],(s,p)=>p==='unresolvedTLS'||s.hosts&&p==='badGateway'),
        preserveUntil:{hosts:'Сначала проверь адрес без изменения hosts. Посмотри, на какой стадии прервётся запрос.'}
      },
      show('Отдели имя от сервера','Временно укажи IP для одного запроса HTTPS. Имя и порт должны совпадать с URL. Если Nginx вернёт 502, запрос дошёл до него, а сбой случился при обращении к приложению.',
        'curl -sk --resolve daymayr.test:443:127.0.0.1 https://daymayr.test/',[['-sk','тихий запрос к изолированному стенду без проверки доверия'],['--resolve','временно задать адрес, не меняя hosts'],['daymayr.test:443:127.0.0.1','имя, порт HTTPS и адрес на final-01']],saw('bypass502')),
      show('Исправь местное имя','Nginx ответил 502. До разбора PHP проверь имя. Если записи ещё нет, добавь её только внутри учебной final-01. Сохрани остальные строки hosts.',
        address,[['echo','вывести одну строку с IP и именем'],['| sudo tee','записать в системный файл с нужными правами'],['-a /etc/hosts','дописать в конец без перезаписи прежних имён'],['getent ahostsv4 daymayr.test','проверить, если запись уже добавлена']],(s,p)=>s.hosts&&p==='name'),
      alone('Проверь переход','Запроси только заголовки первого ответа по HTTP на daymayr.test без подстановки IP. Сверь код и Location. Такой запрос ещё не проверяет работу PHP.',
        headers,'Вспомни заглавную I у curl. Переходить по ссылке пока не нужно.',(s,p)=>p==='redirect'&&s.hosts&&s.redirect),
      alone('Почему 502','Проверь последнюю строку `/var/log/nginx/daymayr_error.log`. Найди, к какому сокету PHP пытался подключиться Nginx. Запомни версию в пути.',
        'sudo tail -n 1 '+errorLog,'Журнал закрыт от student. Запроси последнюю запись через tail с нужными правами.',saw('fault')),
      alone('Что слушает PHP','Выведи содержимое `/run/php/`. Сравни файл с расширением .sock и путь из ошибки. Сокет передаёт запрос между программами на этой машине.',
        'ls /run/php/','Проверь имена через ls. Файл .pid содержит номер процесса.',saw('sockets')),
      alone('Оставь путь к откату','Сохрани исходный конфиг сайта из sites-available рядом с ним под именем daymayr.bak. В sites-enabled копий быть не должно.',
        'sudo cp '+site+' '+site+'.bak','Оригинал лежит в /etc/nginx/sites-available/daymayr. Второй путь отличается окончанием .bak.',(s,p)=>!!s.backup&&p==='backup'),
      {...form(goal('Исправь связь с PHP','Редактор открыл строку fastcgi_pass. Проверь имя директивы и замени старый адрес на путь к работающему сокету из /run/php/ с префиксом unix:. Точку с запятой редактор поставит сам.',
        'fastcgi_pass|unix:'+socket,'Сверь имя .sock с фактической версией 8.3. В поле значения нет пробела между unix: и абсолютным путём.',saw('socket')),
        'Директива Nginx','Адрес сокета'),values:s=>['fastcgi_pass','unix:'+s.disk]},
      form(alone('Проверь исправление','Правка пока только на диске. В редакторе сценария выпуска повтори проверку и условное применение одной строкой. Перезапускать службу не нужно.',
        reload,'Проверка -t и reload соединяются через `&&`. Предыдущий тест уже устарел.',(s,p)=>p==='reload'&&routes(s)),'Строка сценария выпуска'),
      ...sequence(
        [s=>s.lastSQL!==null,show('Сними исходное число','Nginx принял правку. Тест синтаксиса не проверяет связь с PHP. До открытия страницы сосчитай строки в visitors. Сравним с этим числом результат первого визита.',
          count,[['sudo mariadb -Nse','выполнить SQL и показать значение без заголовков'],['SELECT COUNT(*) FROM visitors','посчитать все записи о визитах'],['daymayr_db','база приложения']],countOrPage)],
        [firstVisit,show('Первый визит с проверкой','Открой сайт по имени. Мастер сохранил известный публичный сертификат этого учебного сайта. Проверь доверие с его помощью. Сверь заголовок, осеннюю коллекцию и число визитов.',
          verified,[['curl -4sS','запрос по IPv4 с сообщениями об ошибках'],['--cacert','доверять указанному учебному сертификату для этого запроса'],[cert,'публичный файл, не закрытый ключ'],['https://daymayr.test/','загрузить страницу по имени']],pageRead)],
        [s=>s.compared>0&&trustedVisit(s),resumeVisit('count',alone('Сверь первую запись','Снова посчитай записи visitors в MariaDB. Число должно вырасти и совпасть с показанным на странице.',
          count,'Повтори запрос COUNT(*) к базе daymayr_db.',countOrPage,'Сверяй сразу после открытия по имени. При необходимости снова запроси страницу с проверкой сертификата.'))],
        [confirmed,verifyVisit(alone('Повторный посетитель','Ещё раз открой страницу по HTTPS с проверкой сертификата и сверь число строк в базе. Если после первой сверки число на странице уже выросло, остался только запрос в базу. Два замера покажут, меняется ли счётчик.',
          verified+' && '+count,'Сначала запроси саму страницу с --cacert, потом повтори SQL-подсчёт. Можно вводить по одной команде.',observation,'Нужен новый запрос с проверкой доверия и следом SQL. HEAD не показывает тело страницы, а -k пропускает проверку.'))],
        [s=>s.logged&&confirmed(s),resumeVisit('log',alone('След двух запросов','Покажи две последние записи `/var/log/nginx/daymayr_access.log`. После починки должны быть видны два успешных GET главной страницы.',
          'sudo tail -n 2 '+accessLog,'Проверь журнал запросов через tail. Журнал ошибок и журнал запросов — разные файлы.',observation,'Если после визитов были другие запросы, посмотри больше строк и заново сверь счётчик.'))],
        [s=>full(s)&&s.savedVisits===s.visits,resumeVisit('boot',alone('Готовность к перезагрузке','Проверь автозапуск всех трёх служб вместе или по одной. Затем модель имитирует перезапуск final-01 и сохранит базу. На своём компьютере ничего перезагружать не нужно.',
          'systemctl is-enabled nginx mariadb php8.3-fpm','У systemctl после is-enabled перечисли имена служб через пробел.',observation,'После нового визита проверь сертификат, сверь число с SQL и снова прочитай журнал запросов. Затем проверь все три службы.'))]
      ),
      {...alone('После загрузки','Модель снова на связи. У продавцов в закладках другой путь к витрине — http://daymayr.test/index.php. Запроси первый ответ по имени. Проверь, сохранился ли путь в Location.',
        headers+'/index.php','Запроси только заголовки. В конце адреса оставь /index.php.',(s,p)=>s.reboot&&s.redirect&&stack(s)&&
          (p==='redirect'||p==='trustedPage'&&trustedVisit(s)||p==='confirmed'&&full(s))),
        next:(s,n)=>full(s)?n+2:undefined,
        set:{reboot:true,lastSQL:null,redirect:false,certChecked:false,namedVisit:false,displayed:null,path:''}},
      verifyVisit(alone('Контрольный визит','Открой адрес из Location с проверкой сертификата. Сверь счётчик витрины со строками в MariaDB. После перезагрузки старые визиты должны сохраниться, новый — добавиться.',
        verified+'index.php && '+count,'Повтори запрос HTTPS с --cacert для /index.php и отдельный подсчёт записей visitors. Сравни с числом до перезапуска.',(s,p)=>observation(s,p)&&s.reboot&&full(s),'Используй путь из закладки и проверку сертификата без --resolve и -k. После визита пересчитай записи в базе.'))
    ],
    end:['Витрина сохранила визиты','После загрузки запрос по закладке добавил запись. Число на странице совпало с числом строк в базе. Это результат модели. На final-01 отдельно проверь магазин до и после перезапуска.']
  }}
}