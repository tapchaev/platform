import {play,ok,miss,unknown,esc,frame,deadPage,ownProcesses,connectionFailure} from './tools.mjs'

const LOG='/var/log/shop/debug.log',CONF='/srv/shop/config.env',HOME='/home/you'
const mysqlError='02:31:07 [ERROR] InnoDB: Write to ./shop/orders.ibd failed\n02:31:07 [ERROR] OS error 28: No space left on device\n02:31:08 [Note] mysqld: Shutdown complete'
const incident={mysql:mysqlError,shop:'02:31:09 shop[731]: ERROR нет связи с mysql на 127.0.0.1:3306',nginx:'nginx.service: Started'}
const initialPids={nginx:612,shop:731,mysql:2210}
const debugLine='02:47:11 DEBUG cart: пересчёт корзины, дамп памяти 4096 байт…'
const units=['mysql','shop','nginx']
const absolute=(dir,p,dirs)=>{
  const path=[],full=p.startsWith('/')?p:dir+'/'+p
  for(const name of full.split('/')){
    // В пути missing/../file сначала нужно пройти через каталог missing.
    // Конечная косая черта тоже требует, чтобы предыдущая часть была каталогом.
    if(!Object.hasOwn(dirs,'/'+path.join('/')))return full
    if(name==='..')path.pop()
    else if(name&&name!=='.')path.push(name)
  }
  return '/'+path.join('/')
}
const gb=n=>n===0?'0':n<1?Math.round(n*1024)+'M':(+n.toFixed(1))+'G'

// Диагностировать можно в любом порядке. У подсказки ровно одна текущая цель.
export function shopTask(saved,replay=false){
  const s={dir:HOME,db:false,shop:true,nginx:true,failed:true,log:replay?0:31,held:replay?31:0,gone:replay,
    replay,level:'debug',running:'debug',editing:false,seen:{},orders:0,failedOrders:3,done:false,...saved}
  const seen=s.seen,free=()=>31-s.log-s.held
  const active=u=>u==='mysql'?s.db:s[u]
  const healthy=()=>s.nginx&&s.shop&&s.db
  const pid=u=>s.pids?.[u]??initialPids[u]
  // Фрагмент аварии остаётся доступен, сколько бы раз ни менялось состояние служб.
  const journal=u=>[incident[u],...s.journals?.[u]||[]].join('\n')
  function record(u,line){
    s.journals??={}
    s.journals[u]=[...s.journals[u]||[],'02:47 '+line].slice(-10)
  }
  // Случайный ремонт не заменяет диагностику. После очистки размер уже
  // изменился, поэтому пропущенные наблюдения восстанавливаем по снимку аварии.
  const deleted=()=>s.replay||seen.held
  const diagnosed=()=>seen.diagnosis||(deleted()?seen.open:seen.reason&&seen.file)
  // df и пробный заказ можно проверить в любом порядке, пока службы не менялись.
  function checkResult(){
    s.done=!!(diagnosed()&&seen.space&&seen.order&&healthy()&&free()&&s.level==='info'&&s.running==='info')
  }
  const status=()=>!s.nginx?'Нет соединения':!s.shop?'502 Bad Gateway':!s.db?'500 Internal Server Error':'200 OK'
  function task(){
    if(s.done)return null
    const t=(key,step,title,text,hint,cmd)=>({key,step,title,text,hint,cmd})
    if(s.editing&&s.level==='info')return {...t('edit',10,'Настройка уже сохранена','В файле уже `LOG_LEVEL=info`. Выйди клавишей Esc без изменений.'+
      (s.running==='info'?'':' Затем примени настройку к запущенному приложению.'),'Можно также ввести слово «Отмена».','Отмена'),prompt:'config.env',cancel:true}
    if(s.editing)return {...t('edit',10,'Что писать в журнал?','Открыта строка `LOG_LEVEL=debug`. Замени её целиком. Enter сохранит файл, Esc отменит правку. Это учебная версия редактора.',
      'Обычный уровень называется `info`. Слева от знака равенства оставь имя настройки.','LOG_LEVEL=info'),prompt:'config.env',cancel:true}
    if(!s.nginx)return t('nginx',8,'Браузер потерял связь','Сейчас выключен и Nginx. Верни вход в магазин, чтобы снова видеть ответы приложения.',
      'Запусти веб-сервер с правами администратора.','sudo systemctl start nginx')
    if(!s.shop)return t('shop',8,'Вместо заказа — 502','Nginx работает, а приложение остановлено. Верни процесс магазина.',
      'Служба магазина называется `shop`.','sudo systemctl start shop')
    if(!free()){
      if(s.held&&(seen.deleted||seen.dir||seen.logs||seen.open)){
        if(!seen.open)return t('held',5,'Файла нет. Почему диск полон?','Папка `/var/log/shop` пуста. `du` ищет файлы по именам, а `df` учитывает место и после удаления имени, пока файл открыт. Найди процесс через `lsof`, список открытых файлов.',
          'Параметр `+L1` отбирает файлы без имён в каталогах. Для просмотра чужих процессов нужен `sudo`.','sudo lsof +L1')
        return t('release',6,'Освободи удалённый журнал','У файла с пометкой `(deleted)` больше нет имени. Когда последний процесс закроет его, освободится 31 ГБ. Действие `restart` перезапускает службу. Выбери ту, что держит файл.',
          'В столбце COMMAND виден node, это процесс службы `shop`. При перезапуске он закроет старый файл.','sudo systemctl restart shop')
      }
      if(seen.file)return t('clear',6,'Верни место базе','Журнал занимает 31 ГБ. Обнули только этот учебный журнал. Записи пропадут. `truncate` меняет размер файла, `sudo` даёт права администратора.',
        'У `truncate` параметр `-s 0` задаёт нулевой размер. После него укажи путь к журналу.','sudo truncate -s 0 '+LOG)
      if(seen.readLog)return t('measure',5,'Сколько места занимает журнал?','Ты видел записи, но пока не знаешь размер файла. Измерь объём `debug.log` с помощью `du`.',
        'Ключи `-sh` покажут итог в удобных единицах. Укажи полный путь к журналу.','du -sh '+LOG)
      if(seen.logs)return t('file',5,'Какой файл растёт?','В папке `/var/log/shop` много данных. Сравни размеры файлов внутри неё с помощью `du`.',
        'Поставь звёздочку после последней косой черты, чтобы увидеть каждый файл.','du -sh /var/log/shop/*')
      if(seen.dir&&!s.held)return t('logs',4,'Где лишние гигабайты?','Строка `/var/log` больше остальных. Сравни журналы разных служб.',
        'Снова используй `du`, теперь для содержимого папки журналов.','du -sh /var/log/*')
      if(seen.disk)return t('dir',3,'Куда ушло место?','Сравни размеры папок в `/var`. Команда `du -sh` покажет итог для каждой папки, а `du -ah` сразу покажет и файлы внутри.',
        'Звёздочка в `/var/*` подставит имена папок. Для просмотра всего дерева с файлами укажи `/var` без звёздочки.','du -sh /var/*')
      if(seen.reason)return t('disk',2,'Хватит ли места для заказа?','Проверь диск через `df`. Колонка Size показывает объём, Used — занятое место, Avail — свободное.',
        'Ключ `-h` покажет объём в удобных единицах.','df -h')
      if(seen.db||!s.failed&&!s.db)return t('reason',1,'Почему остановилась база?','Команда `journalctl` читает журнал служб. Найди последнее сообщение об ошибке MySQL.',
        'После `-u` укажи имя службы `mysql`.','journalctl -u mysql')
      return t('first',0,'Заказы не проходят',(s.replay?'Амина снова видит 500. Удаление большого файла не помогло. ':'Амина видит ошибку 500 при заказе. Я Аслан. Найдём причину в тренажёре. ')+'Команда `systemctl` показывает состояние служб. Найди сбой.',
        'Ключ `--failed` оставит в списке службы, завершившиеся с ошибкой.','systemctl --failed')
    }
    if(!seen.space)return t('space',7,'Место действительно вернулось?','Проверь колонку Avail ещё раз. Базе нужен свободный диск.',
      'Размеры папок и свободное место показывают разные команды. Нужна `df`.','df -h')
    if(!s.db)return t('mysql',8,'Верни базу в работу','Место есть. Через `systemctl` перезапусти MySQL и посмотри на ответ сайта.',
      'У `systemctl` для перезапуска есть действие `restart`. Нужны права администратора.','sudo systemctl restart mysql')
    if(s.level==='debug'){
      if(!seen.config)return t('config',9,'А следующей ночью?','Магазин ответил. Прочитай файл `/srv/shop/config.env` через `cat`. Найди настройку, из-за которой журнал растёт так быстро.',
        'Напиши имя файла с полным путём после команды чтения.','cat '+CONF)
      return t('level',10,'Отключи подробную запись','Уровень `debug` оставили после проверки. Открой настройки в редакторе `nano` и верни обычный уровень `info`.',
        'Файл конфигурации может менять администратор. Открой его через `sudo nano`.','sudo nano '+CONF)
    }
    if(s.running!=='info')return t('reload',11,'Примени настройку','В файле уже `info`, а запущенное приложение помнит `debug`. Оно читает настройки при старте.',
      'Перезапусти приложение магазина, сохрани работу базы.','sudo systemctl restart shop')
    if(seen.order&&!diagnosed()){
      const evidence='Пробный заказ принят. В момент сбоя MySQL сообщил `No space left on device`. '
      return {...t('diagnose',12,'Почему заказы не проходили?',evidence+(deleted()?
        'На снимке диск заполнен, папка пуста. В списке открытых файлов есть `node  shop  31G  debug.log (deleted)`. Что мешало базе?':
        'На снимке диск заполнен. Файл `/var/log/shop/debug.log` занимал 31 ГБ из 40. Почему MySQL не смог записать заказ?'),
        deleted()?'Имя удалили. Вспомни, когда освобождается место открытого файла.':'Сравни размер подробного журнала со свободным местом на диске.',
        deleted()?'3':'2'),prompt:'Номер ответа',options:[
          ['1','1. Nginx перестал принимать соединения'],
          ['2',deleted()?'2. MySQL занял место временными файлами':'2. Подробный журнал занял свободное место'],
          ['3',deleted()?'3. Процесс shop держал удалённый журнал открытым':'3. Приложение обращалось к другому порту базы']
        ]}
    }
    return {...t('test',12,'Проверь заказ целиком','Через `curl` отправь запрос на `http://localhost/order`. По умолчанию GET читает страницу. Здесь POST создаёт пробный заказ. Ответ `201 Created` подтвердит, что заказ принят.',
      'Ключ `-i` показывает заголовки со статусом. После `-X` укажи метод `POST`, затем адрес.','curl -i -X POST http://localhost/order'),fresh:true}
  }

  function files(){
    return {'/srv/shop/app.js':'// DAYMAYR — оформление заказа',
      [CONF]:'PORT=3000\nDB_HOST=127.0.0.1\nLOG_LEVEL='+s.level,
      '/var/log/mysql/error.log':journal('mysql'),
      '/var/log/nginx/access.log':['"POST /order HTTP/1.1" 500','"POST /order HTTP/1.1" 500',...s.access||[]].join('\n'),
      '/var/log/nginx/error.log':s.upstreamError||'',
      '/var/log/syslog':'02:31:07 server systemd[1]: mysql.service: Failed with result exit-code.',
      ...s.gone?{}:{[LOG]:s.log?Array(3).fill(debugLine).join('\n')+'\n…':''}
    }
  }
  function tree(){
    return {'/':['etc','home','srv','var'],'/etc':['nginx','mysql'],'/etc/nginx':['nginx.conf'],'/etc/mysql':['my.cnf'],
      '/home':['you'],[HOME]:[],'/srv':['shop'],'/srv/shop':['app.js','config.env'],'/var':['backups','lib','log'],
      '/var/backups':['shop-2026-12-29.sql.gz'],'/var/lib':['mysql'],'/var/lib/mysql':['shop'],
      '/var/log':['mysql','nginx','shop','syslog'],'/var/log/mysql':['error.log'],'/var/log/nginx':['access.log','error.log'],
      '/var/log/shop':s.gone?[]:['debug.log']}
  }
  const size=p=>({'/':9+s.log,'/var':3.7+s.log,'/var/lib':2.1,'/var/lib/mysql':2.1,'/var/lib/mysql/shop':2.1,'/var/backups':1.2,
    '/var/log':.4+s.log,'/var/log/shop':s.log,[LOG]:s.log,'/var/log/mysql':.01,'/var/log/nginx':.2,
    '/var/log/mysql/error.log':.01,'/var/log/nginx/access.log':.19,'/var/log/nginx/error.log':.01,
    '/var/log/syslog':.19,'/var/backups/shop-2026-12-29.sql.gz':1.2})[p]??.004
  const rootOnly=()=>miss('Эту операцию выполняет администратор. Нужен sudo.','Permission denied')
  function service(action,u,sudo){
    if(action==='--failed'||action==='list-units'){
      if(u&&!units.includes(u))return miss('Здесь можно отобрать одну службу по имени nginx, mysql или shop.')
      const selected=u?[u]:units
      const failed=s.failed&&selected.includes('mysql')
      if(failed||action==='list-units'&&selected.includes('mysql')&&!s.db)seen.db=true
      if(action==='--failed')return ok(failed?'mysql.service   loaded failed failed   MySQL Server':'0 loaded units listed.')
      return ok(selected.map(name=>name+'.service   '+(active(name)?'active':name==='mysql'&&s.failed?'failed':'inactive')).join('\n'))
    }
    if(!units.includes(u))return miss('Здесь работают службы nginx, mysql и shop.')
    if(action==='status'||action==='is-active'){
      if(u==='mysql'&&!s.db)seen.db=true
      const status=active(u)?'active':u==='mysql'&&s.failed?'failed':'inactive'
      if(action==='is-active')return ok(status,u==='shop'&&s.shop&&!s.db?'Приложение запущено. Проверь, нет ли сбоев у других служб.':'')
      const note=u==='shop'&&s.shop?'\n  LOG_LEVEL='+s.running+(!s.db?'\n  Нет связи с mysql':''):''
      return ok(u+'.service\n  Active: '+status+(active(u)?' (running)':'')+note)
    }
    if(!['restart','start','stop'].includes(action))return miss('Здесь доступны status, start, stop и restart.')
    if(!sudo)return rootOnly()
    if(action==='start'&&active(u))return ok('','Служба уже запущена. Повторный start не перечитывает настройки.')
    seen.order=false
    const on=action!=='stop'
    if(on&&(u!=='mysql'||free())){
      s.pids??={}
      s.pids[u]=Math.max(...units.map(pid))+1
    }
    if(u==='mysql'){
      if(on&&!free()){
        s.db=false;s.failed=true;seen.db=true
        return miss('Загляни в журнал MySQL.','Job for mysql.service failed.')
      }
      s.db=on;s.failed=false
      record(u,'mysqld: '+(on?'ready for connections':'Shutdown complete'))
      if(s.shop)record('shop','shop['+pid('shop')+']: '+(on?'MySQL connected':'ERROR нет связи с mysql'))
    }
    if(u==='nginx'){
      s.nginx=on
      record(u,'nginx.service: '+(on?'Started':'Stopped'))
    }
    if(u==='shop'){
      s.shop=on
      const closed=s.held
      s.held=0
      if(on){s.running=s.level;s.gone=false}
      record(u,'shop['+pid('shop')+']: '+(on?'Started LOG_LEVEL='+s.running:'Stopped'))
      if(closed)return ok('','Процесс закрыл удалённый журнал. Проверь свободное место.')
    }
    return ok('',u+'.service · '+(on?'active':'inactive'))
  }
  function excerpt(text,n,first=false){
    if(n===undefined)return text
    const lines=text.split('\n')
    return (first?lines.slice(0,n):lines.slice(Math.max(0,lines.length-n))).join('\n')
  }
  function readMysql(out){
    if(!out)return ok('','Выборка пуста. Запроси больше строк журнала.')
    if(out.includes('Shutdown complete'))seen.db=true
    if(out.includes('No space left on device')){seen.reason=true;checkResult()}
    return ok(out,seen.db&&!seen.reason?'Видна остановка MySQL. Посмотри предыдущие записи, чтобы найти причину.':'')
  }
  function run(line){
    if(seen.order&&/^\d+$/.test(line)&&task()?.key==='diagnose'){
      if(line!==task().cmd)return miss(deleted()?'Сверь имя процесса рядом с (deleted).':'Проверь, что помешало MySQL записать данные на диск.')
      seen.diagnosis=true
      checkResult()
      return ok('','Причина установлена. Пробный заказ уже принят.')
    }
    if(s.editing){
      if(line==='Отмена'){s.editing=false;return ok('','Настройки остались без изменений.')}
      if(s.level==='info'&&line!=='LOG_LEVEL=info')return miss('Уровень info уже сохранён. Выйди клавишей Esc.')
      if(line!=='LOG_LEVEL=info')return miss('Измени только значение после знака равенства. Нужен обычный уровень info.')
      if(s.level!=='info')seen.order=false
      s.editing=false;s.level='info'
      return ok('LOG_LEVEL=info','Сохранено в '+CONF)
    }
    const sudo=/^sudo\s+/.test(line),x=line.replace(/^sudo\s+/,'').replace(/\s+/g,' ')
    const [cmd,...args]=x.split(' '),plain=args.filter(a=>!a.startsWith('-'))
    if(cmd==='pwd')return ok(s.dir)
    if(cmd==='whoami')return ok(sudo?'root':'you')
    if(cmd==='hostname')return ok('shop')
    if(cmd==='uptime')return ok('02:47  up 214 days,  load average: 0.31, 0.28, 0.30')
    if(cmd==='free')return ok('          total   used   free\nMem:       3.8G   1.4G   1.9G')
    if(x==='ps')return ownProcesses()
    if(['ps','top','htop'].includes(cmd))return ok(['  PID USER   COMMAND',s.nginx&&String(pid('nginx')).padStart(5)+' root   nginx: master process',
      s.shop&&String(pid('shop')).padStart(5)+' shop   node /srv/shop/app.js',s.db&&String(pid('mysql')).padStart(5)+' mysql  /usr/sbin/mysqld'].filter(Boolean).join('\n'))
    if(cmd==='systemctl'){
      if(args.some(a=>a.startsWith('-')&&!['--failed','--no-pager'].includes(a)))return miss('Проверь ключи systemctl. Службы не изменились.')
      if(plain.length>2)return miss('Разбираем по одной службе за раз.')
      if(args.includes('--failed')&&plain.length&&plain[0]!=='list-units')
        return miss('Здесь --failed применяется к списку служб. Для отбора по имени укажи list-units и имя службы.')
      const u=(plain[1]||'').replace(/\.service$/,'').replace(/^(mysqld|mariadb)$/,'mysql')
      return service(args.includes('--failed')?'--failed':plain[0],u,sudo)
    }
    if(cmd==='journalctl'){
      let u='mysql',n
      for(let i=0;i<args.length;i++){
        const a=args[i]
        if(a==='--no-pager')continue
        const arg=a.match(/^(-[un])(.*)$/)||a.match(/^(--unit|--lines)(?:=(.+))?$/)
        if(!arg)return miss('Проверь ключи журнала. После --unit и --lines отделяй значение пробелом или знаком равенства.')
        const value=arg[2]||args[++i]
        if(!value||value.startsWith('-'))return miss('Укажи службу после -u и число последних строк после -n.')
        if(arg[1]==='-u'||arg[1]==='--unit')u=value.replace(/\.service$/,'')
        else if(/^\d+$/.test(value))n=Number(value)
        else return miss('После -n укажи число строк журнала.')
      }
      if(['mysql','mysqld','mariadb'].includes(u))return readMysql(excerpt(journal('mysql'),n))
      if(u==='shop'||u==='nginx')return ok(excerpt(journal(u),n))
      return ok('-- No entries --')
    }
    const dirs=tree()
    const path=p=>absolute(s.dir,p?.replace(/^~(?=\/|$)/,HOME)||HOME,dirs)
    const exists=p=>p in dirs||(dirs[p.slice(0,p.lastIndexOf('/'))||'/']||[]).includes(p.split('/').at(-1))
    const missing=p=>{
      if(s.gone&&p===LOG)seen.deleted=true
      return miss('Файл или папка не найдены.',p+': No such file or directory')
    }
    if(cmd==='df'){
      if(args.some(a=>/^-\w*i/.test(a)||a==='--inodes'))return miss('Ключ -i считает записи о файлах. Базе сейчас нужны свободные блоки диска. Проверь объём без -i.')
      if(args.some(a=>a.startsWith('-')&&!/^-[hPT]+$/.test(a)&&a!=='--human-readable'))
        return miss('В этом тренажёре у df доступна проверка объёма диска. Для удобных единиц добавь -h.')
      if(plain.length>1)return miss('Укажи один путь или запроси все диски без пути.')
      if(plain.length&&!exists(path(plain[0])))return missing(path(plain[0]))
      seen.disk=true;seen.space=free()>0
      checkResult()
      const human=args.some(a=>a==='--human-readable'||/^-[hPT]*h/.test(a))
      const type=args.some(a=>/^-[hPT]*T/.test(a))
      const size=human?'Size':args.some(a=>/^-[hPT]*P/.test(a))?'1024-blocks':'1K-blocks'
      const amount=n=>human?gb(n):String(n*1024**2)
      const used=40-free()
      return ok(`Filesystem  ${type?'Type  ':''}${size}  Used  Avail  Use%  Mounted on\n/dev/sda1   ${type?'ext4  ':''}${amount(40)}  ${amount(used)}  ${amount(free())}  ${Math.ceil(100*used/40)}%  /`,
        'Avail — свободно, Used — занято, '+size+' — всего.')
    }
    if(cmd==='lsof'){
      if(args.some(a=>a.startsWith('-i')))return miss('Ключ -i отбирает сетевые соединения. Здесь нужно найти файлы без имён в папках.')
      if(args.filter(a=>a!=='-n'&&a!=='-P'&&a!=='-nP').join(' ')!=='+L1')
        return miss('В тренажёре у lsof доступен поиск открытых файлов с числом имён меньше одного. Проверь фильтр.')
      if(!sudo)return miss('Журнал держит другой пользователь. Для проверки всех процессов понадобятся права администратора.')
      if(s.held)seen.open=true
      return ok(s.held?'COMMAND PID  USER  SIZE  NAME\nnode    '+pid('shop')+'  shop  '+gb(s.held)+'   '+LOG+' (deleted)':'',
        s.held?'Фрагмент вывода. Имя удалено, но процесс ещё держит файл открытым.':'Удерживаемых удалённых файлов нет.')
    }
    const contents=files()
    if(cmd==='cd'){
      if(sudo)return miss('cd меняет папку текущей оболочки. Здесь набери cd без sudo.')
      if(args.length>1||args.length!==plain.length)return miss('После cd укажи один путь. Без пути команда вернёт тебя домой.')
      const d=path(plain[0])
      if(!(d in dirs))return miss('Такой папки нет. Посмотри имена через ls.')
      s.dir=d;return ok()
    }
    if(['ls','ll','du'].includes(cmd)){
      const du=cmd==='du',sizes=du||cmd==='ll'||args.some(a=>/^-\w*l/.test(a))
      const flags=du?/^(?:-[shax]+|--(?:summarize|human-readable|max-depth=1)|-[ahx]*d1?)$/:/^-[alh1]+$/
      if(args.some(a=>a.startsWith('-')&&!flags.test(a)))return miss('Проверь ключи '+cmd+'. Здесь доступны du -sh, du -ah и ls -lh.')
      const d=args.findIndex(a=>/^-[ahx]*d$/.test(a))
      if(d>=0&&args[d+1]!=='1')return miss('В этом упражнении для -d доступна глубина 1.')
      const paths=args.filter((a,i)=>!a.startsWith('-')&&(d<0||i!==d+1))
      if(paths.length>1)return miss('Здесь можно указать один путь или шаблон.')
      const arg=paths[0]||s.dir,glob=arg.match(/(?:^|\/)(\*(?:\.log)?)$/)?.[1]
      const base=glob?arg.slice(0,-glob.length):arg
      if(/[*?\[]/.test(base))return miss('В тренажёре доступны шаблоны * и *.log в конце пути.')
      const p=path(base||s.dir)
      if(!exists(p)||glob&&!(p in dirs))return missing(p)
      const depth=args.some(a=>/max-depth|^-\w*d/.test(a))
      const all=du&&args.some(a=>/^-\w*a/.test(a))
      const summary=du&&args.some(a=>/^-\w*s/.test(a)||a==='--summarize')
      if(summary&&(all||depth))return miss('Выбери либо обход папок, либо итог по каждому пути (-s).')
      const children=dir=>dirs[dir].map(name=>(dir==='/'?'':dir)+'/'+name)
      const roots=glob?children(p).filter(n=>n.endsWith(glob.slice(1))):[p]
      if(!roots.length){
        if(s.gone&&p==='/var/log/shop')seen.deleted=true
        return miss('В этой папке нет файлов по такому шаблону.')
      }
      const walk=(dir,left)=>left&&dir in dirs?
        [...children(dir).filter(n=>all||n in dirs).flatMap(n=>walk(n,left-1)),dir]:[dir]
      const names=du?roots.flatMap(n=>walk(n,summary?0:depth?1:Infinity)):!glob&&p in dirs?children(p):roots
      if(du){
        if(names.includes('/var/log'))seen.dir=true
        if(names.includes('/var/log/shop')||p==='/var/log/shop')seen.logs=true
      }
      if(sizes&&names.includes(LOG)&&s.log>0)seen.file=true
      if(p==='/var/log/shop'&&s.gone)seen.deleted=true
      const human=args.some(a=>/^-\w*h/.test(a)||a==='--human-readable')
      const amount=n=>{
        if(du)return human?gb(size(n)):String(Math.round(size(n)*1024**2))
        if(n in dirs)return human?'4.0K':'4096'
        return human?gb(size(n)):String(Math.round(size(n)*1024**3))
      }
      const lines=names.map(n=>(sizes?amount(n).padStart(6)+'  ':'')+(du?n:n.split('/').at(-1)))
      return ok(lines.join('\n'),s.gone&&p==='/var/log/shop'?'В каталоге нет журнала.':
        !du&&sizes&&names.some(n=>n in dirs)?'У папки ls показывает размер самого каталога. Объём файлов внутри подсчитает du.':'')
    }
    if(['cat','less','tail','head','more'].includes(cmd)){
      const limited=cmd==='head'||cmd==='tail'
      const read=/^(?:(?:-n ?|-)(\d+) )?([^- ]\S*)$/.exec(args.join(' '))
      if(!read||!limited&&read[1])return miss(limited?'После -n укажи число строк, затем путь к файлу.':'Здесь укажи одно имя файла без ключей.')
      const p=path(read[2])
      if(!exists(p))return missing(p)
      if(!(p in contents))return miss('Проверь имя и путь к текстовому файлу.')
      const out=read[1]?excerpt(contents[p],Number(read[1]),cmd==='head'):contents[p]
      if(p==='/var/log/mysql/error.log')return readMysql(out)
      if(p===CONF&&out.includes('LOG_LEVEL='))seen.config=true
      if(p===LOG&&out){
        seen.readLog=true
        if(cmd==='cat')return ok(out,'Это фрагмент. У большого журнала лучше смотреть последние строки через tail.')
      }
      if(p==='/var/log/syslog'&&out)seen.db=true
      return ok(out)
    }
    if(['nano','vim','vi'].includes(cmd)){
      if(!sudo)return rootOnly()
      if(args.length!==1||path(args[0])!==CONF)return miss('В учебном редакторе укажи только путь к конфигурации магазина.')
      s.editing=true;return ok(contents[CONF])
    }
    if(cmd==='curl'){
      let route,post=false,head=false,include=false
      const parts=args.flatMap(a=>{
        const group=/^-([siISv]+)X(POST)?$/.exec(a)
        return group?['-'+group[1],'-X'+(group[2]||'')]:[a]
      })
      for(let i=0;i<parts.length;i++){
        const a=parts[i]
        if(a==='--silent'||a==='--show-error')continue
        if(/^-[siISv]+$/.test(a)||a==='--head'||a==='--include'){
          head||=a.includes('I')||a==='--head'
          include||=a.includes('i')
          continue
        }
        if(!post&&(a==='-XPOST'||a==='--request=POST'||(a==='-X'||a==='--request')&&parts[i+1]==='POST')){
          if(a==='-X'||a==='--request')i++
          post=true;continue
        }
        const url=/^(?:http:\/\/)?(?:localhost|127\.0\.0\.1|daymayr\.test)(?::80)?(\/.*)?$/.exec(a)
        if(!url||route)return miss('Укажи один адрес учебного магазина по HTTP и метод запроса. Для заказа нужен POST.')
        route=url[1]||'/'
      }
      if(!route)return miss('Нет адреса магазина. Запрос не отправлен.')
      const order=route==='/order'
      // Свободный ввод в снимок не попадает, только учебные пути и коды.
      function response(code){
        const method=post?'POST':head?'HEAD':'GET',path=order||route==='/'?route:'/…'
        s.access=[...s.access||[],'"'+method+' '+path+' HTTP/1.1" '+code.slice(0,3)].slice(-16)
        if(code.startsWith('502'))s.upstreamError='connect() failed (111: Connection refused) while connecting to upstream'
        return (include||head?'HTTP/1.1 ':'')+code
      }
      if(head&&post)return miss('Проверку заголовков и отправку заказа здесь выполняют отдельно. Убери -I или --head.')
      if(!healthy()){
        if(order&&post)s.failedOrders++
        if(!s.nginx)return connectionFailure(parts,'Заказ пока недоступен.')
        return miss('Заказ пока недоступен.',response(status()))
      }
      if(!order){
        if(route==='/'&&!post)return ok(response('200 OK'),'Витрина доступна. Приём заказов проверяется отдельно.')
        return miss('Проверь весь путь после имени магазина. Заказы принимает только /order.',response('404 Not Found'))
      }
      if(!post)return miss('Заказ создаётся запросом POST.',response('405 Method Not Allowed'))
      s.orders++
      seen.order=s.level==='info'&&s.running==='info'
      checkResult()
      return ok(response('201 Created')+'\nDAYMAYR · тестовый заказ №'+s.orders,s.done?'Заказ принят.':
        seen.order&&seen.space?'Заказ принят. Осталось установить причину сбоя.':
        seen.order?'Заказ принят. Осталось проверить свободное место.':'Заказ принят. Осталось проверить, что авария не повторится.')
    }
    if(cmd==='rm'){
      if(!sudo)return rootOnly()
      if(args.some(a=>a.startsWith('-')&&!['--','-f'].includes(a))||plain.length!==1||path(plain[0])!==LOG||s.gone)return miss('Защита тренажёра. Базу, резервные копии и каталоги не удаляем.')
      s.gone=true;s.held=s.shop?s.log:0;s.log=0;seen.deleted=true
      if(s.held)seen.held=true
      return ok('',s.held?'Имя исчезло. Сравни свободное место и размер папки.':'Файл закрыт и удалён.')
    }
    if(/(^| )>/.test(x))return miss('У тебя нет прав на запись. Перенаправление открывает файл до sudo.','Permission denied')
    const clear=x.match(/^truncate (?:-s ?0|--size=0) (\S+)$/)
    if(clear){
      if(!sudo)return rootOnly()
      if(path(clear[1])!==LOG)return miss('Чистить можно только подробный журнал учебного магазина.')
      if(s.gone){seen.deleted=true;return miss('Это имя удалено. Новый пустой файл не освободит место, занятое старым.')}
      s.log=0
      return ok('','Размер файла стал нулевым. Проверь диск.')
    }
    return unknown(x,['df','du','systemctl','journalctl','lsof','truncate','curl','nano','rm'])
  }
  function paint(el){
    const statusText=healthy()&&(s.done||seen.order)?'201 Created':status()
    const body=!healthy()?deadPage(!s.nginx?'Нет соединения':s.shop?'Ошибка 500':'Ошибка 502','Покупатель не может оформить заказ.'):
      `<div class="store"><strong>DAYMAYR</strong><p>${s.orders?'Принято пробных заказов — '+s.orders:'Витрина открылась'}</p></div>`
    el.innerHTML=frame('daymayr.test',statusText,body,!healthy())+
      `<p class="caption" role="status">${esc(['Сорвалось заказов — '+s.failedOrders,seen.disk?'Свободно '+free()+' ГБ':'',
        seen.config?'В файле '+s.level+' · В процессе '+(s.shop?s.running:'остановлен'):''].filter(Boolean).join(' · '))}</p>`
  }
  function finish(){
    return `<div><h2>Пробный заказ принят</h2><p><code>201 Created</code> · заказ №${s.orders} · ${free()} ГБ свободно</p>
      <p>Подробный журнал занял 31 ГБ. База не смогла записать заказ. ${seen.held||s.replay?'Имя файла исчезло, но место вернулось лишь после закрытия файла процессом.':'Ты освободил место и вернул базу в работу.'}</p></div>
      <div><h3>После аварии</h3><p>Приложение читает уровень info. За размером журналов по-прежнему нужно следить. Дальше найдёшь неудачные запросы покупателей в журнале Nginx.</p><p class="acts"><a class="go" href="#/courses/5">К главе о журналах</a><button type="button" class="quiet" data-retry>${s.replay?'Повторить аварию':'Другой случай · файла уже нет'}</button></p></div>`
  }
  return {state:s,title:'02:47, магазин лежит',done:'Заказы снова проходят',count:13,task,run,paint,finish,persistRows:false,
    prompt:()=>'you@shop:'+(s.dir===HOME?'~':s.dir)}
}
export function second(root){return play(root,'avariya',shopTask)}
