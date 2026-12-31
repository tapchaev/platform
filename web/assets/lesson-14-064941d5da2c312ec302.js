export default function chapter14(){
  const show=(name,text,cmd,parts,pass,insertions)=>({name,text,cmd,parts,pass,help:'show',...(insertions?{insertions}:{})})
  const goal=(name,text,cmd,hint,pass,more)=>({name,text,cmd,hint,pass,help:'goal',...(more?{more}:{})})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=key=>(s,p)=>p===key
  const on=(node,task,changes={})=>({...task,set:{node,...changes}})
  const form=(task,...fields)=>({...task,form:fields.map((label,i)=>['field'+i,label])})
  const invalid=(i,error)=>({error,field:'field'+i})
  const prompt=s=>'student@'+s.node+':~'
  // The operator and the number may be separated, neither may be split.
  const threshold=raw=>raw.trim().replace(/^(<=|>=|=|<|>)\s+(?=\d)/,'$1')
  const monitor='monitor-01',db='db-01',web='web-01'
  const serverIP='192.168.56.30',dbIP='192.168.56.40',webIP='192.168.56.10'
  const agent='zabbix-agent',config='/etc/zabbix/zabbix_agentd.conf'
  const dbHost='DAYMAYR DB Backup',linux='Linux by Zabbix agent'
  const dbKey='proc.num[mariadbd]',space='vfs.fs.size[/,pfree]'
  const error=(error,out)=>({error,...(out?{out}:{})})
  const admin=error('Управлять службами и системными файлами здесь может администратор. Проверь `sudo`.')
  const enabled=name=>'Created symlink /etc/systemd/system/multi-user.target.wants/'+name+'.service → /usr/lib/systemd/system/'+name+'.service.'
  const status=(unit,live,boot,process)=>'Loaded: loaded (/usr/lib/systemd/system/'+unit+'.service; '+(boot?'enabled':'disabled')+')\nActive: '+(live?'active (running)\nMain PID: '+process:'inactive (dead)')
  const ping=ip=>'zabbix_get -s '+ip+' -k agent.ping'
  const probe=(ip,key)=>"zabbix_get -s "+ip+" -k '"+key+"'"
  function getKey(s,c,ip){
    if(!/^(?:sudo )?zabbix_get /.test(c))return
    if(s.node!==monitor)return error('Прямой опрос запускают с monitor-01. Сверь имя машины в приглашении.')
    const args=c.replace(/^(?:sudo )?zabbix_get /,'').split(' ').flatMap(arg=>
      /^--(?:host|key|port)=/.test(arg)?[arg.slice(0,arg.indexOf('=')),arg.slice(arg.indexOf('=')+1)]:[arg])
    const opts={}
    for(let i=0;i<args.length;i+=2){
      const flag=({'--host':'-s','--port':'-p','--key':'-k'})[args[i]]||args[i]
      if(!['-s','-p','-k'].includes(flag)||opts[flag]||!args[i+1])return error('Для опроса укажи адрес агента после -s и ключ после -k.')
      opts[flag]=args[i+1].replace(/^(['"])(.+)\1$/,'$2')
    }
    if(!opts['-k'])return error('Для разового опроса нужен ключ метрики после -k.')
    if(opts['-s']!==ip||opts['-p']&&opts['-p']!=='10050')return error('Нужны IP наблюдаемого узла и порт его агента 10050. Адрес monitor-01 указывают в конфиге агента.')
    return opts['-k']
  }
  function system(line){
    const m=line.match(/^(sudo )?systemctl (?:--no-pager )?(?:(--now) )?(is-active|is-enabled|status|enable|restart|start|stop|cat) (?:(--now) )?([\w.-]+?)(?:\.service)?(?: (--now|--no-pager))?$/)
    if(!m)return
    const [,root,a,verb,b,unit,d]=m, now=!!(a||b||d==='--now')
    if(now&&verb!=='enable')return
    return {verb,unit,now,root:!!root}
  }
  function stateOf(op,live,boot,pid){
    const key=op.verb+':'+op.unit
    if(op.verb==='status')return {out:status(op.unit,live,boot,pid),proof:key,bad:!live}
    if(op.verb==='is-active')return {out:live?'active':'inactive',proof:key,bad:!live}
    if(op.verb==='is-enabled')return {out:boot?'enabled':'disabled',proof:key,bad:!boot}
  }
  function settings(parts,node){
    const [server,active,hostname]=parts
    if(server!==serverIP)return invalid(0,'Server задаёт, откуда разрешён опрос. Укажи IP monitor-01, а не адрес машины с агентом.')
    if(active!==serverIP&&active!==serverIP+':10051')return invalid(1,'ServerActive указывает, куда агент сам отправляет данные. Здесь это monitor-01, стандартный порт 10051.')
    if(hostname!==node)return invalid(2,'Hostname должен точно совпасть с техническим именем узла в Zabbix. Проверь регистр и пробелы.')
    return {patch:{configured:true,serverActive:active},proof:'settings'}
  }
  const fields=c=>c.split('|').map(v=>v.trim())
  const dbSettings=s=>s.configured?[serverIP,s.serverActive||serverIP,dbHost]:['127.0.0.1','127.0.0.1','Zabbix server']
  const dbPing=ping(dbIP),dbProbe=probe(dbIP,dbKey)
  const sql="sudo mariadb -Nse 'SELECT 1'"
  const dbClock=seconds=>'10:'+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
  const tickLabel=n=>dbClock(n*15)
  const polling=s=>s.item&&s.host&&s.active&&s.applied
  // Ручной zabbix_get никогда не меняет историю периодической проверки.
  const last=s=>polling(s)&&s.tick>0?(s.tick>s.changed?Number(s.maria):s.previous):null
  const alarm=s=>s.rule&&last(s)===0
  const restored=s=>s.recovered&&s.maria&&last(s)===1&&!alarm(s)&&s.boot&&s.rule&&s.tick>s.changed&&s.now>=s.tick*15&&s.now-s.tick*15<=180
  // К разбору рисков переходим на monitor-01 после восстановления базы.
  const checkingRisk=s=>s.node===monitor&&s.recovered
  const riskPair=(s,p)=>checkingRisk(s)&&restored(s)&&s.free!==null&&s.load!==null&&['free','load'].includes(p)
  function databaseForm(s,c){
    const parts=fields(c),[a,b,d,e]=parts
    if(s.spaceTrial){
      if(!checkingRisk(s)||!s.risk||s.afterFree==null)return error('Дождись нового замера места на db-01. Нельзя заменить его пробой до ротации журналов.')
      const status=value=>value<20?'PROBLEM':'OK'
      if(a.toUpperCase()!==status(s.free))return invalid(0,'Сначала примени правило к первому замеру. Если значение ниже границы, условие истинно и состояние будет PROBLEM.')
      if(parts.length!==2||b.toUpperCase()!==status(s.afterFree))return invalid(1,'Сверь второй замер. Знак < означает строгое сравнение. Ровно на границе это условие уже ложно.')
      return {proof:'threshold',patch:{threshold:status(s.free)+' → '+status(s.afterFree)}}
    }
    if(parts.length===4){
      if(!s.applied||!s.active)return error('Сначала восстанови связь с агентом.')
      if(a!==dbHost)return invalid(0,'Сверь техническое имя с Hostname агента.')
      if(b!==dbIP)return invalid(1,'Для интерфейса нужен адрес db-01.')
      if(d!=='10050')return invalid(2,'Укажи порт агента Zabbix на db-01.')
      if(e!==linux)return invalid(3,'Найди шаблон Linux для обычного Zabbix agent, без пометки active.')
      return {patch:{host:true}}
    }
    if(parts.length===3&&s.node===db&&s.installed)return settings(parts,dbHost)
    if(parts.length===3&&s.node===monitor){
      if(!s.host)return error('Сначала добавь узел db-01.')
      if(a!=='Zabbix agent')return invalid(0,'Нужен обычный опрос агента сервером. Выбери тип Zabbix agent.')
      if(b!==dbKey)return invalid(1,'Сверь имя процесса с Main PID на db-01. На этом сервере работает mariadbd.')
      if(!/^15s?$/.test(d))return invalid(2,'Укажи интервал в секундах. Слишком редкий опрос пропустит короткую остановку.')
      return {patch:{item:true}}
    }
    if(parts.length===2){
      if(checkingRisk(s)){
        if(s.free===null||s.load===null)return error('Прочитай оба показателя. Отсутствие результата не означает нулевую нагрузку.')
        if(a!==space)return invalid(0,'Сопоставь 17,8% свободного места с нижней границей, а нагрузку 0,34 с верхней. Какой показатель вышел за пределы?')
        if(threshold(b)!=='<20')return invalid(1,'Для диска указан минимум 20%. Выбери сравнение, которое сработает ниже этой границы.')
        return {proof:'capacity',patch:{risk:'мало места на /'}}
      }
      if(!s.item)return error('Сначала создай элемент данных, к которому будет обращаться триггер.')
      if(!/^(High|Высокая)$/i.test(a))return invalid(0,'Для остановки резервной базы в заявке выбрана важность High.')
      const normalized=b.replace(/\s*([=<>])\s*/g,'$1')
      if(!['=0','<1'].some(t=>normalized==='last(/'+dbHost+'/'+dbKey+')'+t))return invalid(1,'Проверь имя хоста, ключ элемента и сравнение последнего значения с нулём. Положительное число означает, что процесс есть.')
      return {patch:{rule:true}}
    }
  }
  function database(s,c,editor){
    if(editor)return databaseForm(s,c)
    if(c==='hostname'){
      const beforeStop=s.node===db&&s.rule&&!s.recovered&&!s.checked&&last(s)===1
      return {out:s.node,proof:'hostname:'+s.node,patch:beforeStop?{checked:true}:undefined}
    }
    const op=system(c)
    if(op){
      const {verb,unit,root,now}=op
      if(s.node===monitor){
        if(unit==='zabbix-server')return stateOf(op,true,true,'720 (zabbix_server)')||error('Сервер Zabbix уже подготовлен. Его настройки в этой работе не меняем.')
        if(unit==='mariadb')return stateOf(op,true,true,'610 (mariadbd)')||error('На monitor-01 находится база самого Zabbix. Останавливать её нельзя. Для опыта выделен db-01.')
        return
      }
      if(![agent,'mariadb'].includes(unit))return
      if(verb!=='is-active'&&!(unit===agent?s.installed:s.hasDb))return error('Сначала установи пакет на db-01.','Unit '+unit+'.service could not be found.')
      const info=unit===agent?stateOf(op,s.active,s.boot,'916 (zabbix_agentd)'):stateOf(op,s.maria,true,'845 (mariadbd)')
      if(verb==='is-active'&&info.bad)return {...info,more:'Ответ inactive не объясняет причину. Проверь службу через `systemctl status '+unit+'`.'}
      if(info)return info
      if(!root)return admin
      if(unit===agent){
        if(!['enable','start','restart'].includes(verb))return
        const start=verb==='start'||verb==='restart'||now
        const reload=verb==='restart'||start&&!s.active
        return {out:verb==='enable'&&!s.boot?enabled(unit):'',proof:verb+':'+unit,patch:{active:s.active||start,boot:s.boot||verb==='enable',applied:reload?s.configured:s.applied}}
      }
      if(verb==='stop'){
        if(!s.maria)return error('MariaDB на db-01 уже остановлена. Подтверди это через `systemctl is-active mariadb` и сверь предыдущий замер.')
        if(!s.checked||!s.window)return error('Сначала отдельной командой сверь имя машины. Для остановки выделена только копия db-01.')
        if(!s.rule||last(s)!==1||!s.maria||s.recovered)return error('Опыт разрешён один раз на копии db-01, после настройки триггера и первого положительного замера.')
        return {proof:'stopped',patch:{previous:last(s),maria:false,changed:s.tick,window:false,checked:false}}
      }
      if(verb==='start'){
        if(s.maria)return {out:'',more:'Служба уже запущена. Проверь её через `systemctl is-active mariadb` и дождись замера агента.'}
        if(!alarm(s))return error('Остановка уже выполнена. Проверь состояние службы и дождись нулевого замера на копии.')
        return {proof:'started',patch:{previous:last(s),maria:true,changed:s.tick,recovered:true}}
      }
    }
    const key=getKey(s,c,dbIP)
    if(key){
      if(typeof key!=='string')return key
      if(!s.active)return error('Проверь, запущен ли агент на db-01.','zabbix_get: cannot connect to ['+dbIP+']:10050: Connection refused')
      if(!s.applied)return {out:'ZBX_NOTSUPPORTED: Received empty response from Zabbix Agent at ['+dbIP+']. Assuming that agent dropped connection because of access permissions.',proof:key==='agent.ping'?'refused':'',bad:true}
      if(key==='agent.ping')return {out:'1',proof:'ping'}
      if(key===dbKey)return {out:s.maria?'1':'0',proof:'dbProcess',more:alarm(s)?'Ноль процессов MariaDB. Проверь доступность самого агента по ключу agent.ping.':undefined}
      if(key==='proc.num[mysqld]')return {out:'0',proof:'otherProcess'}
      if(key===space&&s.spaceTrial)return {out:'20.0',proof:'after-free',patch:{afterFree:20}}
      if(key===space)return {out:'17.8',proof:'free',patch:checkingRisk(s)?{free:17.8}:undefined}
      if(key==='system.cpu.load[percpu,avg5]')return {out:'0.340000',proof:'load',patch:checkingRisk(s)?{load:0.34}:undefined}
    }
    if(s.node!==db)return
    const install=c.match(/^(sudo )?apt(?:-get)? (?:-y )?install (.+)$/)
    if(install){
      if(!install[1])return admin
      const names=install[2].split(' ').filter(n=>n!=='-y')
      if(!names.length||names.some(n=>![agent,'mariadb-server'].includes(n)))return
      const hasDb=s.hasDb||names.includes('mariadb-server')
      return {proof:'packages',out:names.map(n=>(n===agent?s.installed:s.hasDb)?n+' is already the newest version.':'Setting up '+n+' ...').join('\n'),patch:{hasDb,installed:s.installed||names.includes(agent),maria:s.maria||!s.hasDb&&hasDb}}
    }
    const query=c.match(/^sudo (?:mariadb|mysql) (?:-Nse|-Ne|-N -s -e|-N -e|-e) (['"])([^'"]+)\1$/)
    if(query&&/^SELECT\s+1\s*;?$/i.test(query[2].trim())){
      if(!s.hasDb)return error('Установи сервер MariaDB на db-01.')
      if(!s.maria)return error('Служба остановлена. Верни её в работу.','ERROR 2002 (HY000): Can\'t connect to local server through socket \'/run/mysqld/mysqld.sock\' (2)')
      return {out:c.includes('-N')?'1':'+---+\n| 1 |\n+---+\n| 1 |\n+---+',proof:'sql'}
    }
    if(s.installed&&[ "sudo grep -E '^(Server|ServerActive|Hostname)=' "+config,'sudo cat '+config,'cat '+config].includes(c))
      return {out:dbSettings(s).map((value,i)=>['Server','ServerActive','Hostname'][i]+'='+value).join('\n'),proof:'file'}
  }

  const backup={
    prompt,complete:['zabbix-server','mariadb','mariadb-server',agent,config,dbIP],
    start:{node:monitor,installed:false,hasDb:false,maria:false,active:false,boot:false,configured:false,applied:false,host:false,item:false,rule:false,tick:0,now:0,changed:0,previous:null,checked:false,window:false,recovered:false,free:null,load:null,risk:''},
    panels:s=>[
      s.spaceTrial?['db-01 · проверка условия',[
        ['Дежурный предложил','Тревога, если свободно меньше 20%'],
        ['До ротации',s.free+'%'],
        ['После ротации',s.afterFree==null?'Нет замера':s.afterFree+'%'],
        ...(s.threshold?[['На двух значениях',s.threshold]]:[])
      ]]:checkingRisk(s)&&s.free!==null?['db-01 · разовые замеры',[
        ['Свободно на /',s.free+'% · минимум 20%'],
        ['Нагрузка на ядро',s.load===null?'ждём пробу':s.load+' · максимум 2'],
        ...(s.risk?[['Для дежурного',s.risk,true]]:[])
      ]]:['db-01 · резервная база',[
        ['MariaDB',!s.hasDb?'нет пакета':s.maria?'запущена':'остановлена',!s.maria],
        ['Агент',!s.installed?'нет пакета':s.active?'работает':'остановлен',!s.active],
        ['Автозапуск агента',s.boot?'включён':'отключён',s.installed&&!s.boot],
        ['Настройки опроса',s.applied?'применены':s.configured?'изменены на диске':'только с самой машины',s.active&&!s.applied]
      ]],
      ['monitor-01 · Zabbix 7.0',[
        ...(s.previous!==null&&s.tick>s.changed?[['До опроса',tickLabel(s.changed)+' · процессов '+s.previous+(s.previous?' · OK':' · PROBLEM')]]:[]),
        ['Последний замер',!s.item?'нет элемента':last(s)===null?'ожидается':tickLabel(s.tick)+' · процессов '+last(s),last(s)===0],
        ['Триггер',!s.rule?'не создан':last(s)===null?'нет данных':alarm(s)?'PROBLEM · High':restored(s)?'OK · закрыто':'OK',alarm(s)],
        ['Связь с агентом',s.applied&&s.active?'разрешена':'нет доступа',s.active&&!s.applied],
        s.tick?['Сейчас',dbClock(s.now)]:['Узел',s.host?dbHost:'не добавлен',s.applied&&!s.host]
      ]]
    ],
    run:database,
    steps:[
      goal('Кто заметит сбой','Амина хочет узнать об остановке резервной базы DAYMAYR до первого звонка. Zabbix 7.0 будет опрашивать её с monitor-01. Проверь, работает ли там служба `zabbix-server`.',
        'systemctl is-active zabbix-server','Как в главе о systemd, запроси текущее состояние службы.',(s,p)=>['is-active:zabbix-server','status:zabbix-server'].includes(p)),
      on(db,goal('Сервер, за которым следим','Теперь ты на отдельной db-01. Репозиторий агента подключён, списки обновлены. Установи `mariadb-server` и `zabbix-agent`. Сервер Zabbix останется на monitor-01.',
        'sudo apt install mariadb-server zabbix-agent','Для apt перечисли оба пакета через пробел.',(s,p)=>s.hasDb&&s.installed&&p==='packages')),
      goal('Имя настоящего процесса','Выведи полный статус службы `mariadb`. Рядом с Main PID, номером главного процесса, указано имя, которое понадобится агенту.',
        'systemctl status mariadb --no-pager','Посмотри status, не только is-active. Сравни имя службы с текстом в скобках.',saw('status:mariadb')),
      {...show('Запусти агента','Агент на db-01 собирает данные для сервера мониторинга. В этом учебном образе он пока остановлен. Включи запуск при загрузке и запусти его сразу.',
        'sudo systemctl enable --now zabbix-agent',[['sudo systemctl enable','включить при загрузке'],['--now','запустить сейчас'],[agent,'служба на наблюдаемой машине']],(s,p)=>s.active&&s.boot&&['enable','start','restart','status','is-active','is-enabled'].some(v=>p===v+':'+agent)),checkNext:true},
      alone('Проверь службу','Спроси у systemd на db-01, работает ли агент сейчас. Доступ со второй машины проверим отдельно.',
        'systemctl is-active zabbix-agent','Для короткого ответа выбери is-active.',(s,p)=>s.active&&['is-active:'+agent,'status:'+agent].includes(p)),
      on(monitor,show('Доступ с другой машины','Терминал monitor-01, адрес 192.168.56.30. Спроси агента на db-01, принимает ли он запросы. Отказ поможет проверить, кому разрешён опрос.',
        dbPing,[['zabbix_get','разовый запрос, без записи в историю Zabbix'],['-s '+dbIP,'IP агента на db-01, стандартный порт 10050'],['-k agent.ping','проверка ответа агента, не сетевой ping']],saw('refused'))),
      on(db,goal('Кого пускает агент','На db-01 прочти Server, ServerActive и Hostname в `/etc/zabbix/zabbix_agentd.conf`. Для разбора оставлены только эти строки. Адрес 127.0.0.1 означает саму db-01.',
        "sudo grep -E '^(Server|ServerActive|Hostname)=' "+config,'Можно открыть файл через cat или отобрать начала строк с помощью grep -E.',saw('file'))),
      {...form(show('Настройки на db-01','В копии конфига разреши опрос с monitor-01 и укажи его же для активных проверок. Учебная база в плане мониторинга называется DAYMAYR DB Backup. Оригинал сохранён.',
        serverIP+'|'+serverIP+'|'+dbHost,[['Server','откуда сервер может опрашивать агента'],['ServerActive','куда агент отправляет активные проверки'],['Hostname','техническое имя узла в Zabbix']],saw('settings')),
        'Server · адрес опроса','ServerActive · получатель','Hostname · имя в Zabbix'),values:dbSettings},
      goal('Примени изменения','Перезапусти агент на db-01, чтобы он прочёл сохранённые настройки. Повторный start уже работающей службы их не применит.',
        'sudo systemctl restart zabbix-agent','У systemctl перезапуск называется restart. Базу не трогай.',(s,p)=>s.applied&&s.active&&s.boot&&['restart:'+agent,'status:'+agent,'is-active:'+agent].includes(p)),
      on(monitor,alone('Повтори опрос','Запроси с monitor-01 тот же ключ agent.ping у агента db-01. Убедись, что доступ появился.',
        dbPing,'Вспомни zabbix_get. Адрес db-01 — 192.168.56.40.',saw('ping'))),
      {...form(show('Добавь хост','В Zabbix открой «Сбор данных → Узлы сети». Для группы Linux servers создай интерфейс Agent по IP и привяжи шаблон базовых проверок Linux.',
        dbHost+'|'+dbIP+'|10050|'+linux,[['Узел','имя из Hostname агента'],['IP и порт','сервер будет подключаться к агенту'],[linux,'готовый набор элементов и правил для Linux']],s=>s.host),
        'Техническое имя','IP агента','Порт Agent','Шаблон'),groups:[[0,'Узел и подключение'],[3,'Готовые проверки']],values:()=>['','','10050','']},
      show('Процесс MariaDB','Сверь имя из Main PID с ключом опроса. На этой Ubuntu процесс зовётся mariadbd. Количество процессов ничего не говорит о выполнении SQL-запросов.',
        dbProbe,[['zabbix_get -s '+dbIP,'спросить агента на сервере базы'],['-k','ключ элемента данных'],["'proc.num[mariadbd]'",'число процессов с этим именем, кавычки защищают скобки']],saw('dbProcess')),
      form(goal('Регулярный замер','В «Элементах данных» узла настрой опрос процесса агентом каждые 15 секунд. Тип значения уже выбран — целое без знака. Используй обычный тип Zabbix agent.',
        'Zabbix agent|'+dbKey+'|15s','Используй ключ только что проверенного процесса и интервал в секундах с суффиксом s.',s=>s.item),
        'Тип элемента','Ключ','Интервал'),
      form(show('Когда объявить проблему','Создай для этой метрики триггер высокой важности. Он проверяет последнее полученное значение. Ноль процессов означает остановку. Уведомления по почте настраиваются отдельно.',
        'High|last(/'+dbHost+'/'+dbKey+')=0',[['High','высокая важность'],['last(/узел/ключ)','последнее значение именно этого элемента'],['=0','условие тревоги']],s=>s.rule),
        'Важность','Выражение триггера'),
      on(db,alone('Проверь адресата опыта','Прошёл один интервал. На панели есть первый замер. До остановки службы выведи имя текущей машины. Эксперимент разрешён только на отдельной копии db-01 без рабочих данных.',
        'hostname','Команда из первого урока показывает имя машины.',(s,p)=>p==='hostname:'+db&&s.checked&&last(s)===1),{tick:1,now:15,checked:false}),
      on(db,show('Короткая остановка','Только в модели db-01 останови службу `mariadb`. Базу самого Zabbix на monitor-01 оставь в работе. Служба остановится сразу. Через 15 секунд модель покажет новый замер рядом с прежним.',
        'sudo systemctl stop mariadb',[['systemctl stop','остановить до ручного запуска или очередной загрузки'],['mariadb','только резервная база в модели, вернём через start']],(s,p)=>s.node===db&&!s.maria&&last(s)===1&&['stopped','is-active:mariadb','status:mariadb'].includes(p)),{window:true}),
      on(monitor,alone('База или связь','Прошло ещё 15 секунд. В «Проблемах» горит High. Проверь с monitor-01, доступен ли сам агент db-01. Сравни ответ с числом процессов в последнем замере.',
        dbPing,'Проверь связь с агентом по ключу agent.ping, не процесс базы.',(s,p)=>p==='ping'&&alarm(s)),{tick:2,now:30}),
      on(db,alone('Верни резервную базу','Ты снова на db-01. Запусти службу MariaDB. Тревога останется до следующего опроса. На панели сравни два соседних замера.',
        'sudo systemctl start mariadb','Понадобятся права администратора и действие start.',(s,p)=>s.node===db&&s.maria&&s.recovered&&['started','status:mariadb','is-active:mariadb'].includes(p))),
      on(db,show('Проверь ответ базы','Сверь время на панели с последним замером. Допустимо до трёх минут. Процесс вернулся, но отвечает ли сама база? Проверь простой SQL-запрос на db-01.',
        sql,[['sudo mariadb','локальный клиент базы на db-01'],['-Nse','без заголовков, краткий вывод, выполнить запрос'],["'SELECT 1'",'вернуть число без изменения таблиц']],(s,p)=>restored(s)&&p==='sql'),{tick:3,now:50}),
      {...on(monitor,alone('Новый риск для базы','Амина просит проверить место на диске db-01. С monitor-01 запроси у агента ключ `vfs.fs.size[/,pfree]`. Он показывает долю свободного места на корневом разделе в процентах.',
        probe(dbIP,space),'Поменяй ключ в разовом запросе к агенту. Заключи ключ со скобками в кавычки.',(s,p)=>p==='free'||riskPair(s,p)),{free:null,load:null}),checkNext:true},
      alone('Проверь вторую причину','Для сравнения запроси у того же агента `system.cpu.load[percpu,avg5]` — среднюю нагрузку на ядро за пять минут. Сравни с порогами дежурного. Места нужно от 20%, нагрузка тревожит выше 2.',
        probe(dbIP,'system.cpu.load[percpu,avg5]'),'Порт и адрес не меняются. Для нового показателя подставь новый ключ.',riskPair),
      form(alone('Какую границу нарушили','Сверь оба замера с границами на панели. Какой показатель вышел за пределы? Передай дежурному его ключ и условие после last().',
        space+'|<20','Ключ диска — vfs.fs.size[/,pfree], нагрузки — system.cpu.load[percpu,avg5]. Сравни каждое значение со своим порогом.',(s,p)=>restored(s)&&p==='capacity'),
        'Ключ из разового опроса','Сравнение после last()'),
      {...on(monitor,alone('После ротации журналов','Дежурный перенёс старые журналы на другой диск. Повтори с monitor-01 только замер свободного места на корневом разделе db-01. Сравни со значением до ротации.',
        probe(dbIP,space),'Понадобится тот же ключ с pfree. Ручная проверка не заменяет очередной замер Zabbix.',(s,p)=>restored(s)&&s.spaceTrial&&s.afterFree!=null&&p==='after-free',
        'Сейчас нужен новый процент свободного места. Нагрузка и число процессов не покажут эффект ротации.'),{spaceTrial:true,afterFree:null}),resumeKey:'spaceTrial'},
      form(alone('Проверка порога','Перед запуском проверь правило на двух замерах из панели. Укажи состояние для каждого. PROBLEM означает, что условие истинно, OK — ложно. В историю Zabbix эти пробы не попадут.',
        'PROBLEM|OK','По очереди сравни каждое значение с нижней границей. Знак < не включает равенство.',(s,p)=>p==='threshold'&&restored(s)),
        'До ротации · PROBLEM / OK','После ротации · PROBLEM / OK'),
    ],
    end:['Остановка замечена, база снова отвечает','Агент оставался доступным. Правило увидело ноль процессов и последующее восстановление. На диске свободно ровно 20%. Условие «меньше 20%» уже ложно, но запаса сверх минимума пока нет. На практике проверь свежесть данных и закрытие проблемы на db-01.']
  }

  const incoming='/var/videoarchive/incoming',queue='videoarchive.incoming.size'
  const videoLog='/var/log/video_converter_errors.log',photoLog='/var/log/photostock_errors.log'
  const worker='video-converter',template='VideoConverter Monitor',program='video_converter.py'
  const proc='proc.num[python3,,,'+program+']',logKey='log['+videoLog+',ERROR]'
  const processKey=(key,file)=>[file,file.replace('.','\\.')].some(pattern=>key==='proc.num[python3,,,'+pattern+']')
  const photoError='10:41:18 CRITICAL Failed to process image_103.jpg: Broken pipe'
  const failedFile='video_103.mp4'
  const confFile='/etc/zabbix/zabbix_agentd.d/video.conf'
  const countFiles='ls '+incoming+' | wc -l'
  const parameter='UserParameter='+queue+','+countFiles
  const samples=s=>s.link&&s.applied&&s.processRule&&s.limit&&s.logRule&&s.now>0
  const lastWorker=s=>s.now>s.changed?s.live:s.was
  const recent=s=>s.failure!==null&&s.now-s.failure<5
  const alarms=s=>!samples(s)?[]:[...(!lastWorker(s)?['процесс']:[]),...(s.pending>50?['очередь']:[]),...(recent(s)?['ERROR']:[])]
  const clock=m=>'11:'+String(m).padStart(2,'0')
  const videoFailure=s=>s.failure===null?'':clock(s.failure)+':00 ERROR '+failedFile+': invalid frame'
  function videoForm(s,c){
    const args=fields(c)
    if(s.node==='photo-01'){
      if(args.length!==3)return
      const [script,limit,level]=args
      if(processKey(script+']','image_processor.py'))return invalid(0,'В конце ключа процесса потерялась закрывающая скобка `]`.')
      if(!processKey(script,'image_processor.py'))
        return invalid(0,'Ограничь поиск процессом python3. Четвёртый параметр proc.num — регулярное выражение для командной строки.')
      if(!['>100','>=101'].includes(threshold(limit)))return invalid(1,'У фотографий порог превышен после сотого файла.')
      if(level!=='CRITICAL')return invalid(2,'Укажи уровень из журнала снимков.')
      return {patch:{photoRules:true}}
    }
    if(s.node===web)return args.length===3?settings(args,web):undefined
    if(s.node!==monitor)return
    const [name,value,ip,port]=args
    if(s.gapAt){
      const quiet=minute=>s.gapAt-minute>=5?'1':'0'
      if(name!==quiet(s.failure))return invalid(0,'Сравни время последней ERROR с окном в пять минут. Когда новых подходящих записей нет, nodata() возвращает 1.')
      if(value!==quiet(s.heartbeatAt))return invalid(1,'Теперь проверь регулярный элемент. Каждую минуту от агента ждали время работы системы. Его молчание не связано с фильтром ERROR.')
      if(args.length!==3||!/^проверить (?:связь|агента|доставку данных)$/i.test(ip))return invalid(2,'Два молчащих элемента не доказывают исправность. Проверь связь и доставку активных данных. Причина пропуска пока неизвестна.')
      return {proof:'gap',patch:{inspectAgent:true}}
    }
    if(args.length===2&&s.incident&&s.now>s.failure){
      if(name!==s.incident)return invalid(0,'Сверь имя ролика с последней строкой ERROR.')
      if(!/^проверить$/i.test(value))return invalid(1,'Отсутствие новых ошибок не доказывает, что этот файл обработан.')
      return {proof:'handover',patch:{review:name}}
    }
    if(args.length===4&&!s.link){
      if(!s.loaded||!s.applied)return error('Сначала проверь связь и настройку UserParameter.')
      if(name!==template)return invalid(0,'Сверь имя шаблона для видеоконвертера.')
      if(value!==web)return invalid(1,'Укажи Hostname машины с конвертером.')
      if(ip!==webIP)return invalid(2,'Подставь адрес web-01 из запроса к агенту.')
      if(port!=='10050')return invalid(3,'Укажи стандартный порт пассивного агента.')
      return {patch:{link:true}}
    }
    if(!s.link)return error('Сначала создай и привяжи шаблон к web-01.')
    if(args.length===2){
      const comparison=threshold(value)
      if(!s.processRule){
        if(!processKey(name,program))return invalid(0,'Сначала задай ключ процесса конвертера. Сверь запятые в proc.num и имя скрипта.')
        if(!['=0','<1'].includes(comparison))return invalid(1,'Сигнал нужен при отсутствии процесса. Сравни последнее значение с нулём.')
        return {patch:{processRule:true,limit:false},proof:'processRule'}
      }
      if(name!==queue)return invalid(0,'Для очереди возьми ключ из UserParameter без самой команды.')
      if(!['>50','>=51'].includes(comparison))return invalid(1,'Для 50 файлов тревоги ещё нет. Первый проблемный размер очереди — 51.')
      return {patch:{limit:true},proof:'queueRule'}
    }
    if(args.length===4){
      const [,key,match,window]=args
      if(!s.readable)return error('Сначала дай агенту прочитать журнал на web-01.')
      if(name!=='Zabbix agent (active)')return invalid(0,'Для журнала нужен активный агент.')
      if(key!==logKey)return invalid(1,'Сверь путь к журналу конвертера и фильтр ERROR в ключе log.')
      if(match!=='ERROR')return invalid(2,'Сверь строку поиска для find с фильтром журнала.')
      if(!['5m','300s','300'].includes(window))return invalid(3,'Проверь окно без новых ошибок для nodata. В заявке пять минут.')
      return {patch:{logRule:true}}
    }
  }
  function video(s,c,editor){
    if(editor)return videoForm(s,c)
    const photo=s.node==='photo-01'
    if(c==='hostname')return {out:s.node}
    const key=getKey(s,c,webIP)
    if(key){
      if(typeof key!=='string')return key
      if(!s.applied)return error('Проверь адрес сервера и перезапусти агент после правки файла.')
      if(key==='agent.ping')return {out:'1',proof:'ping',patch:s.pinged?undefined:{pinged:true},more:'Агент отвечает. Теперь запроси у него размер очереди.'}
      if(processKey(key,program))return {out:s.live?'1':'0',proof:'workers',more:s.now>=2?'Это число процессов. Отдельно запроси размер очереди по ключу videoarchive.incoming.size.':undefined}
      if(key===queue)return s.loaded?{out:String(s.pending),proof:'queue',patch:s.now||s.agentCount===s.pending?undefined:{agentCount:s.pending},more:s.pinged?'':'Число файлов получено. Проверь связь по agent.ping.'}:error('Агент не загрузил UserParameter. Проверь файл и перезапусти службу.','ZBX_NOTSUPPORTED: Unknown metric '+queue)
      if(key===logKey)return error('Журнал получает сам агент в активном режиме. zabbix_get предназначен для разового опроса.')
      return
    }
    const ps=c.match(/^(?:sudo )?(?:ps (aux|-ef) *\| *grep ((?:-[FiwE]+ |--(?:fixed-strings|ignore-case) )*)|pgrep (-af|-fa|-f|-a -f|-f -a|--full --list-full|--list-full --full|--full) )(['"]?)((?:\/opt\/photostock\/|\/usr\/local\/bin\/)?(?:\[i\]mage_processor|image_processor|video_converter)(?:\\?\.|\[\.\])py)\4$/)
    if(ps&&s.node!==monitor){
      const [,format,flags='',pgrep,quote,pattern]=ps
      const fixed=flags.includes('F')||flags.includes('--fixed-strings')
      if(fixed&&flags.includes('E'))return error('Выбери один способ поиска. -F ищет точный текст, а -E читает регулярное выражение.')
      const script=photo?'image_processor.py':program
      const path=(photo?'/opt/photostock/':'/usr/local/bin/')+script
      const search=quote?pattern:pattern.replace('\\.','.')
      const term=fixed?search:search.replace('[i]','i').replace('[.]','.').replace('\\.','.')
      const found=(photo||s.live)&&(term===script||term===path)
      const exe='python3 '+path,user=photo?'photo':'converter'
      const rows=[]
      if(found)rows.push(pgrep?['-f','--full'].includes(pgrep)?'812':'812 '+exe:format==='aux'?user+'  812  0.3  1.1  36128  9864 ?  S  10:40  0:02 '+exe:user+'  812  1  0  10:40 ?  00:00:02 '+exe)
      if(format&&term===search)rows.push((format==='aux'?'student  947  0.0  0.0  6500  2232 pts/0  S+  10:45  0:00 grep ':'student  947  901  0  10:45 pts/0  00:00:00 grep ')+flags+search)
      return {out:rows.join('\n'),proof:found?'ps:'+script:'',bad:!rows.length}
    }
    const count=c.match(/^(sudo -u zabbix )?ls (?:-1 )?(\/var\/(?:photostock\/queue|videoarchive\/incoming))\/? *\| *wc (?:-l|--lines)$/)
    if(count&&s.node!==monitor){
      if(count[2]!== (photo?'/var/photostock/queue':incoming))return error('Это другой обработчик. Проверь машину и путь к очереди.')
      return {out:String(photo?12:s.pending),proof:photo?'photos':count[1]?'agentFiles':'files',...(!photo&&count[1]?{patch:{manual:s.pending}}:{})}
    }
    if(photo){
      if(/^(?:sudo )?grep (?:-F )?(['"]?)CRITICAL\1 \/var\/log\/photostock_errors\.log$/.test(c))
        return {out:photoError,proof:'incident',patch:{photoIncident:true}}
      if(/^(?:sudo )?tail (?:-n [12] )?\/var\/log\/photostock_errors\.log$/.test(c))
        return {out:(c.includes('-n 1')?'':'10:41:15 INFO Processed image_102.jpg\n')+photoError,proof:'photoLog',patch:{photoIncident:true}}
      return
    }
    if(s.node===web){
      const op=system(c)
      if(op){
        const {verb,unit,root,now}=op
        if(verb==='cat'&&unit===worker)return {out:'[Service]\nUser=converter\nExecStart=/usr/bin/python3 /usr/local/bin/video_converter.py\nRestart=on-failure\nRestartSec=5\n[Install]\nWantedBy=multi-user.target',proof:'definition'}
        if(unit===agent){
          if(verb==='restart')return root?{patch:{applied:s.configured,loaded:s.parameter},proof:'reloaded'}:admin
          return stateOf(op,true,true,'733 (zabbix_agentd)')
        }
        if(unit!==worker)return
        const info=stateOf(op,s.live,s.boot,'812 (python3)')
        if(info)return info
        if(!root)return admin
        if(verb==='stop'&&samples(s)&&!s.live)return error('Конвертер уже остановлен. Проверь `systemctl is-active video-converter`. Следующий замер покажет, что стало с очередью.')
        if(verb==='stop'&&(!samples(s)||!s.live||s.failure!==null))return error('Для плановой остановки нужны работающий учебный конвертер, пробная очередь и первый замер по всем правилам.')
        if(['enable','start','stop'].includes(verb)){
          const live=verb==='enable'?s.live||now:verb==='start'
          return {out:verb==='enable'&&!s.boot?enabled(worker):'',proof:verb+':'+unit,patch:{live,boot:s.boot||verb==='enable',was:lastWorker(s),changed:s.now}}
        }
      }
      if(c==='ls -l '+videoLog)return {out:(s.readable?'-rw-r-----':'-rw-------')+' 1 converter zabbix '+(s.failure===null?0:videoFailure(s).length+1)+' Jan 15 '+clock(s.failure??0)+' '+videoLog,proof:'rights'}
      if(/^sudo -u zabbix (?:tail(?: -n [12])?|cat|test -r) \/var\/log\/video_converter_errors\.log$/.test(c)){
        if(c.includes('test -r'))return {out:'',proof:s.readable?'canRead':'denied',bad:!s.readable,more:s.readable?'Проверка прав успешна. Прочти последнюю строку через `tail` от имени zabbix, чтобы узнать имя файла.':undefined,patch:{readTest:s.readable?0:1}}
        if(!s.readable)return {out:c.includes('tail')?"tail: cannot open '"+videoLog+"' for reading: Permission denied":'cat: '+videoLog+': Permission denied',proof:'denied',bad:true}
        // Чтение журнала в отличие от test -r даёт строку с именем ролика.
        return {out:videoFailure(s),proof:s.failure===null?'canRead':'videoError',patch:{incident:s.failure===null?'':failedFile}}
      }
      if(/^(?:sudo )?chmod (?:0?640|g\+r|u=rw,g=r,o=) \/var\/log\/video_converter_errors\.log$/.test(c))return c.startsWith('sudo ')?{patch:{readable:true},proof:'changedRights'}:admin
      if(c.startsWith('sudo chmod '))return error('Сохрани запись только у converter. Группе zabbix достаточно чтения журнала, прочим права не нужны.')
      const tee=c.match(/^echo (['"])(UserParameter=.+)\1 *\| *sudo tee (\/\S+)$/)
      if(tee){
        if(tee[3]!==confFile)return error('Создай отдельный файл video.conf в подключаемой папке zabbix_agentd.d. Основной конфиг оставь на месте.')
        if(!/^UserParameter=videoarchive\.incoming\.size,ls (?:-1 )?\/var\/videoarchive\/incoming\/? *\| *wc (?:-l|--lines)$/.test(tee[2]))
          return error('Сверь имя ключа и путь. После запятой должна идти проверенная команда подсчёта входящих файлов.')
        return {out:tee[2],patch:{parameter:true},proof:'parameter'}
      }
    }
  }

  const workerState=(s,p,live)=>s.node===web&&s.live===live&&s.boot&&
    [live?'start':'stop',...(live?['enable']:[]),'status','is-active'].some(verb=>p===verb+':'+worker)
  const flow=[[1,50],[2,51],[3,49],[9,12]]
  const measure=(index,node,task)=>on(node,task,{now:flow[index][0],pending:flow[index][1],...(index===2?{failure:flow[index][0]}:{})})
  const videoLesson={
    prompt,complete:['image_processor.py','/var/photostock/queue',photoLog,worker,agent,incoming,videoLog,confFile,webIP,queue],
    start:{node:'photo-01',photoRules:false,photoIncident:false,live:false,boot:false,readable:false,configured:false,parameter:false,applied:false,loaded:false,manual:null,pinged:false,agentCount:null,link:false,processRule:false,limit:false,logRule:false,now:0,changed:0,was:false,pending:50,failure:null,incident:'',review:''},
    panels:s=>s.gapAt?[
      ['web-01 · поступление данных',[
        ['Сейчас',clock(s.gapAt)],
        ['Последняя строка ERROR',clock(s.failure)+' · '+s.review],
        ['Последний system.uptime',clock(s.heartbeatAt)+' · ожидается каждую минуту']
      ]],
      ['Два активных элемента',[
        ['Журнал','Только строки с ERROR'],
        ['system.uptime','Время работы системы · без фильтра'],
        ['nodata(…,5m)','1 — нет значений за 5 минут, 0 — есть'],
        ...(s.inspectAgent?[['Дежурный','Проверит доставку активных данных']]:[])
      ]]
    ]:s.node==='photo-01'?[
      ['DAYMAYR · съёмка рубашек',[
        ...(s.photoIncident?[['Журнал',photoError,true]]:[]),
        ['Загрузка','снимки переданы'],['Каталог','нет фото 103',true]
      ]],
      ['Шаблон daymayr Worker',[['Источник','photo-01'],['Проверки',s.photoRules?'процесс 1 · файлов 12':'нужны условия',!s.photoRules],
        ...(s.photoRules?[['Проблема','ошибка обработки',true]]:[])]]
    ]:[
      ['web-01 · видео для витрины',[
        ...(s.incident?[[s.review?'На проверке':'Последняя ошибка',s.review||videoFailure(s),!s.review]]:[]),
        ...(!s.now&&s.manual!==null?[['Файлы','вручную '+s.manual+(s.agentCount===null?'':' · агент '+s.agentCount)]]:[]),
        ['Конвертер',s.live?'работает':'остановлен',!s.live],
        ['Запуск при загрузке',s.boot?'включён':'отключён',!s.boot],
        ['Журнал для агента',s.readable?(s.readTest===0?'test -r · код 0 · доступен':'доступен'):(s.readTest===1?'test -r · код 1 · нет прав':'нет прав'),(s.live||s.readTest===1)&&!s.readable],
        ['Ключ очереди',s.loaded?'загружен':s.parameter?'только на диске':'отсутствует',s.readable&&!s.loaded]
      ]],
      ['Zabbix · '+(s.now?clock(s.now):'видеоконвертер'),[
        ['Очередь по замерам',samples(s)?flow.filter(([n])=>n<=s.now).map(([,value])=>value).join(' → '):'нет истории'],
        ['Проблемы',!samples(s)?'не проверены':alarms(s).join(', ')||'нет открытых',alarms(s).length>0],
        ['Последний замер',samples(s)?clock(s.now)+' · процессов '+Number(lastWorker(s))+' · файлов '+s.pending:'ждём данные',s.logRule&&!samples(s)],
        ['Шаблон',s.link?template:'не привязан',s.loaded&&!s.link],
        ['Правила',[s.processRule,s.limit,s.logRule].filter(Boolean).length+' из 3',s.link&&!s.logRule]
      ]]
    ],
    run:video,
    steps:[
      show('Фотографии не появились','Амина загрузила фото рубашек для DAYMAYR. На учебной photo-01 найди обработчик. В списке может быть и сам grep. Смотри, какая строка начинается с пользователя photo и содержит python3.',
        'ps aux | grep image_processor.py',[['ps aux','процессы всех пользователей с командными строками'],['| grep','оставить строки по шаблону'],['image_processor.py','имя скрипта, которое ищем']],saw('ps:image_processor.py')),
      goal('Успевает ли обработчик','Посчитай файлы в `/var/photostock/queue`. В этой очереди только обычные снимки без скрытых имён и переносов строки. Тревога нужна, когда их больше ста.',
        'ls /var/photostock/queue | wc -l','Передай список от ls команде подсчёта строк.',saw('photos')),
      alone('Проверь отдельный снимок','Процесс есть, очередь невелика. Прочти конец `/var/log/photostock_errors.log`. Найди имя снимка и уровень последней ошибки.',
        'tail '+photoLog,'Команда tail выводит последние записи.',saw('photoLog')),
      form(show('Шаблон для фотографий','Собери три проверки. Четвёртый параметр proc.num — регулярное выражение для командной строки. Точка совпадает с любым символом, а `\\.` означает именно точку.',
        'proc.num[python3,,,image_processor\\.py]|>100|CRITICAL',[['proc.num','считать процессы python3'],[',,,','пропустить пользователя и состояние'],['>100','тревога после сотого файла'],['CRITICAL','метка из журнала снимков']],s=>s.photoRules),
        'Ключ процесса','Очередь · условие после last()','Фильтр журнала'),
      alone('Проверь причину','В проверке на записях фотоархива сработал один фильтр. Выведи из `/var/log/photostock_errors.log` только события с критической меткой. Амине нужно время и имя снимка.',
        'grep CRITICAL '+photoLog,'Отбери через grep строки с уровнем CRITICAL.',(s,p)=>s.photoRules&&p==='incident'),
      on(web,goal('Другой обработчик','Теперь Амина просит следить за видео. На web-01 подготовлены incoming и converted, агент и файл службы. Прочти определение `video-converter` через systemctl. Найди пользователя и правило перезапуска.',
        'systemctl cat video-converter','У systemctl действие cat показывает файл службы.',saw('definition'))),
      alone('Запуск без терминала','Конвертер работает от converter. Restart=on-failure вернёт его после аварии. Запусти службу и включи её при загрузке web-01.',
        'sudo systemctl enable --now video-converter','Используй сочетание enable и --now из прошлого урока.',(s,p)=>workerState(s,p,true)),
      {...show('Что видит агент','Попробуй прочитать последнюю запись журнала конвертера от имени zabbix. Доступ администратора не доказывает, что агент сможет следить за ошибками.',
        'sudo -u zabbix tail -n 1 '+videoLog,[['sudo -u zabbix','выполнить проверку от имени агента'],['tail -n 1','последняя строка журнала'],[videoLog,'отдельный журнал видео']],(s,p)=>p==='denied'||p==='canRead'),
        preserveUntil:{readable:'Сначала попробуй прочитать журнал от имени агента. После смены прав источник отказа будет уже не виден.'}
      },
      {...alone('Чья группа','Посмотри права и группу файла `/var/log/video_converter_errors.log`. Может ли группа читать его сейчас?',
        'ls -l '+videoLog,'Нужен подробный список для одного файла.',saw('rights')),
        preserveUntil:{readable:'Перед изменением проверь группу и права журнала. Кто получит доступ к файлу?'}
      },
      alone('Верни чтение','Дай группе zabbix чтение этого журнала. Запись должна остаться только у владельца converter. Остальным доступ не нужен.',
        'sudo chmod 640 '+videoLog,'Добавь группе только r или задай режим 640. Путь виден в предыдущей проверке.',(s,p)=>s.readable&&['changedRights','rights','canRead'].includes(p)),
      form(goal('Связь в обе стороны','В настройках агента web-01 укажи для опроса и активной отправки сервер monitor-01 с адресом 192.168.56.30. Техническое имя должно совпасть с именем машины.',
        serverIP+'|'+serverIP+'|'+web,'Здесь Server и ServerActive указывают на одну машину. Hostname принадлежит конвертеру.',saw('settings')),
        'Server','ServerActive','Hostname'),
      goal('Проверь счётчик вручную','На web-01 в `/var/videoarchive/incoming` лежат обычные файлы видео. Получи список от имени zabbix и посчитай строки. Сравним с тем, что вернёт агент.',
        'sudo -u zabbix ls '+incoming+' | wc -l','Права нужны программе, которая читает папку. Подсчёт строк работает без повышения прав.',saw('agentFiles')),
      show('Собственный ключ','UserParameter связывает ключ агента с проверенной командой. Запиши одну строку в новый video.conf в подключаемой папке агента. Кавычки сохраняют внутренний конвейер как текст.',
        "echo '"+parameter+"' | sudo tee "+confFile,[['echo и одинарные кавычки','передать настройку целиком'],['UserParameter=ключ,команда','до запятой имя метрики videoarchive.incoming.size'],['ls … | wc -l','внутри кавычек, это будущая команда агента'],['| sudo tee','записать результат в системный файл и вывести его'],['video.conf','новый файл только для конвертера']],(s,p)=>s.parameter&&p==='parameter',[
          ['Имя метрики',queue],['Команду подсчёта',countFiles],['Путь к video.conf',confFile]
        ]),
      alone('Перечитай настройки','Перезапусти `zabbix-agent` на web-01. После этого новый ключ должен появиться у работающего агента.',
        'sudo systemctl restart zabbix-agent','Повторный start не перечитает конфиг уже работающей службы.',(s,p)=>s.applied&&s.loaded&&['reloaded','status:'+agent,'is-active:'+agent].includes(p)),
      on(monitor,alone('Сравни два числа','С monitor-01 проверь связь с агентом web-01 по адресу 192.168.56.10 через agent.ping. Запроси ключ `videoarchive.incoming.size` и сравни с ручным подсчётом.',
        ping(webIP)+' && zabbix_get -s '+webIP+' -k '+queue,'Вспомни прямой запрос к агенту резервной базы. Сначала проверь связь, затем счётчик.',(s,p)=>s.pinged&&s.manual!==null&&s.manual===s.agentCount&&['ping','queue'].includes(p))),
      {...form(goal('Свяжи шаблон с узлом','В «Сборе данных» создай VideoConverter Monitor и привяжи к web-01. Интерфейс Agent должен вести на машину конвертера. В модели два окна настройки сведены в одну форму.',
        template+'|'+web+'|'+webIP+'|10050','Возьми имя из Hostname и IP из запроса к агенту. Порт пассивного агента по умолчанию 10050.',s=>s.link),
        'Имя шаблона','Техническое имя узла','IP агента','Порт'),groups:[[0,'Привязка шаблона'],[2,'Интерфейс агента']],values:()=>[template,'','','10050']},
      form(goal('Исчез процесс','Создай числовой элемент для python3 со скриптом `video_converter.py`. Четвёртый параметр proc.num — регулярное выражение. Задай условие для last() при отсутствии процесса.',
        proc+'|=0','Первым укажи python3, четвёртым — шаблон имени. Для буквальной точки подойдёт `\\.`. Сравни число процессов с нулём.',saw('processRule')),
        'Ключ процесса','Сравнение после last()'),
      form(alone('Очередь задержалась','Создай вторую числовую проверку по своему ключу. Для видео тревога нужна, если в очереди больше 50 файлов. Не переноси сюда порог для фотографий.',
        queue+'|>50','Используй имя из UserParameter. В условии сравни последнее значение с порогом.',saw('queueRule')),
        'Ключ очереди','Сравнение после last()'),
      {...form(show('Ошибки с автозакрытием','Агент передаёт только ERROR. Строка INFO последнее совпадение не заменит. Укажи тип сбора, затем настрой проверку текста и свежести. Через пять минут без новых ERROR тревога должна закрыться.',
        'Zabbix agent (active)|'+logKey+'|ERROR|5m',[['Zabbix agent (active)','тип элемента для чтения журнала, тип данных Log'],['log[путь,ERROR]','передавать только совпавшие строки'],['find(…,, "like","ERROR")=1','в последнем значении есть ERROR'],['and nodata(…,5m)=0','за пять минут такое значение поступало']],s=>s.logRule),
        'Тип элемента','Ключ журнала','Текст для find','Окно nodata'),
        groups:[[0,'Что передаёт агент'],[2,'Когда держать тревогу открытой']],values:()=>['',logKey,'','']},
      {...measure(0,monitor,alone('Ровно на границе','Поступили первые замеры. На monitor-01 запроси у агента web-01 число процессов конвертера по ключу из шаблона. Сверь с панелью. Ровно 50 файлов не должны вызвать тревогу.',
        probe(webIP,proc),'Передай zabbix_get адрес web-01 и ключ proc.num в одинарных кавычках.',(s,p)=>p==='workers'&&samples(s)&&s.live&&alarms(s).length===0)),
        feedback:{ping:"Агент отвечает. Теперь запроси число процессов по ключу '"+proc+"'.",queue:"Это число файлов. Для проверки процесса запроси ключ '"+proc+"'."}},
      on(web,goal('Контрольный сбой','Останови только учебную службу video-converter на web-01. Для опыта выделены пробные файлы. Плановая остановка через systemd не считается аварией, запуск вернём сами.',
        'sudo systemctl stop video-converter','Используй stop. Агент и сервер Zabbix должны продолжать работу.',(s,p)=>workerState(s,p,false))),
      measure(1,monitor,alone('Ещё один ролик','С monitor-01 заново запроси размер очереди конвертера. Пока обработчик стоял, пришёл ещё один файл. Сравни две открытые проблемы с предыдущей точкой графика.',
        'zabbix_get -s '+webIP+' -k '+queue,'Запроси у агента ключ входящей очереди. Теперь число перешло границу.',(s,p)=>p==='queue'&&alarms(s).length===2)),
      on(web,alone('Возобнови обработку','Верни службу конвертера на web-01 в работу. Подожди следующий замер в модели, чтобы увидеть результат на графике.',
        'sudo systemctl start video-converter','Верни службу через start. Автозапуск уже включён.',(s,p)=>workerState(s,p,true))),
      measure(2,web,alone('Почему осталась тревога','Процесс снова есть, очередь убывает. Прочти последнюю строку `/var/log/video_converter_errors.log` от имени zabbix. Установи, какой ролик требует ручной проверки.',
        'sudo -u zabbix tail -n 1 '+videoLog,'Вернись к проверке прав агента. Теперь в журнале есть запись.',(s,p)=>p==='videoError'&&alarms(s).join()==='ERROR')),
      measure(3,monitor,alone('После паузы','Шесть минут нет новых ERROR. Запроси с monitor-01 размер очереди web-01. Сверь с панелью. Оба числовых замера нужны за последние три минуты, все три тревоги должны закрыться.',
        'zabbix_get -s '+webIP+' -k '+queue,'Запроси у агента собственный ключ из video.conf. Сверь время замера с часами на панели.',(s,p)=>p==='queue'&&s.live&&s.boot&&samples(s)&&!alarms(s).length&&s.failure!==null)),
      form(alone('Передай смену','В Zabbix нет открытых проблем. Какой ролик упоминался в последней ошибке? Реши, можно ли передать его на витрину по имеющимся данным.',
        failedFile+'|проверить','Найди имя в строке ERROR. Пять минут тишины говорят лишь об отсутствии новых сообщений.',(s,p)=>p==='handover'&&s.live&&s.boot&&samples(s)&&!alarms(s).length&&s.review===failedFile),
        'Имя файла','Решение · опубликовать / проверить'),
      {...on(monitor,form(alone('Почему оба элемента молчат','Прошло ещё шесть минут. Помимо журнала на узле есть регулярная активная проверка system.uptime. По времени в панели вычисли nodata() для каждого элемента за пять минут. Что поручишь дежурному?',
        '1|1|проверить связь','К журналу приходят только совпадения. Время работы должно приходить и без ошибок. Проверь, есть ли за пять минут хотя бы одно значение у каждого элемента.',
        (s,p)=>p==='gap'&&s.review===failedFile&&s.inspectAgent&&s.logRule),
        'Журнал · nodata()','Время работы · nodata()','Действие · проверить связь / опубликовать'),{gapAt:15,heartbeatAt:9}),resumeKey:'gapAt'}
    ],
    end:['Три причины различимы','В 11:09 очередь сократилась. К 11:15 перестали поступать и регулярные данные. Проверь передачу от агента и отдельно судьбу video_103.mp4. В практике настрой службу и UserParameter на самом узле.']
  }
  return {14:backup,15:videoLesson}
}