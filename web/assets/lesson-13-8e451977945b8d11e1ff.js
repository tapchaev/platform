export default function chapter10(){
  const show=(name,text,cmd,parts,pass,extra)=>({name,help:'show',text,cmd,parts,pass,...extra})
  const goal=(name,text,cmd,hint,pass,extra)=>({name,help:'goal',text,cmd,hint,pass,...extra})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=tag=>(s,p)=>p===tag
  const review=(cmd,text)=>({cmd,text,hint:'Сверь результат без повторного изменения.',parts:undefined})
  const refuse=(error,out='')=>({error,out})
  const invalid=(field,error)=>({error,field})
  const admin=()=>refuse('Здесь нужны права администратора. Сверь цель и добавь `sudo`.')
  const formatting=cmd=>/^(?:mkfs(?:\.\S+)?|mke2fs)\b/.test(cmd)
  const rootRisk=()=>refuse('Стоп. На vda находится корень /. Форматирование уничтожит систему и данные. Проверь дерево устройств.')
  const title='<title>DAYMAYR. Осенняя коллекция</title>'
  const tree='tree_2.1.0-1_amd64.deb'
  const report='~/installed_packages.txt'
  const aptConfig='APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";'
  const owner=s=>s.light?'lighttpd':s.nginx?'nginx':''
  const tlsPackages=['libssl3','openssl']
  const packages=s=>['curl','htop',...tlsPackages,'lighttpd','wget',...s.tools,s.mc==='ii'&&'mc',s.nginx&&'nginx',s.tree&&'tree',s.autoPkg&&'unattended-upgrades'].filter(Boolean).sort()
  // Раньше в сохранённых списках не было обоих системных пакетов из плана обновления.
  const savedPackages=s=>s.report.length&&!tlsPackages.some(name=>s.report.includes(name))?[...s.report,...tlsPackages].sort():s.report
  const reportCurrent=s=>savedPackages(s).join()===packages(s).join()
  const siteReady=s=>s.nginx&&!s.light&&!s.enabled
  const debianReady=s=>siteReady(s)&&s.tools.length===2&&s.tree&&s.auto&&s.updated&&!s.mc&&reportCurrent(s)
  const stopService=(cmd,name)=>new RegExp('^systemctl (?:stop|disable(?: --now)?|--now disable) '+name+'(?:\\.service)?(?: --now)?$').test(cmd)
  // Both servers use the same local URL and distinguish HEAD from a quiet GET.
  function localRequest(cmd){
    const [request,filter,...rest]=cmd.split(/\s*\|\s*/)
    if(rest.length||filter!==undefined&&!['grep "<title>"',"grep '<title>'"].includes(filter))return
    const [verb,...flags]=request.split(' ')
    if(verb!=='curl'||!/^http:\/\/(?:127\.0\.0\.1|localhost)\/?$/.test(flags.pop()))return
    if(!flags.every(f=>/^-[IsS]+$/.test(f)||['--head','--silent','--show-error'].includes(f)))return
    if(flags.some(f=>f==='--head'||f.includes('I')))return filter?undefined:'http'
    if(flags.some(f=>f==='--silent'||/^-[IsS]*s/.test(f)))return 'html'
  }
  function reserveRun(s,c){
    const cmd=c.replace(/^sudo /,'')
    const status=/^systemctl (?:--no-pager )?(status|is-active) (nginx|apache2)(?:\.service)?(?: --no-pager)?$/.exec(cmd)
    if(status){
      const nginx=status[2]==='nginx',running=nginx?s.online:s.apache
      const state=running?'active':nginx?'failed':'inactive'
      const detail=running?' (running)':nginx?' (Result: exit-code)':' (dead)'
      return {out:status[1]==='is-active'?state:status[2]+'.service\n   Active: '+state+detail,bad:!running,
        more:s.online?'Nginx запущен. Проверь ответ HTTP, нужны код 200 и заголовок Server.':s.apache?'Проверь владельца порта 80 через ss.':'Порт свободен. Проверь автозапуск старой службы и запусти Nginx.'}
    }
    if(/^ss(?: -[lntp]+)+$/.test(cmd)&&new Set(cmd.slice(3).replace(/[- ]/g,'')).size===4){
      if(cmd===c)return refuse('Обычному пользователю могут быть не видны чужие процессы. Для просмотра владельца порта нужны права администратора.')
      const process=s.apache?'apache2':s.online?'nginx':''
      return {proof:'ports',patch:s.apache&&!s.found?{found:true}:undefined,out:'State  Recv-Q Send-Q Local Address:Port Peer Address:Port Process\nLISTEN 0      128    0.0.0.0:22        0.0.0.0:*         users:(("sshd",pid=731,fd=3))'+(process?'\nLISTEN 0      511    0.0.0.0:80        0.0.0.0:*         users:(("'+process+'",pid='+(s.apache?836:912)+',fd=4))':'')}
    }
    if(stopService(cmd,'apache2')){
      if(!s.found)return refuse('До остановки проверь, какой процесс на этом сервере слушает TCP 80.')
      if(cmd===c)return admin()
      return {patch:{apache:s.apache&&cmd.includes('disable')&&!cmd.includes('--now'),autoApache:s.autoApache&&!cmd.includes('disable')},
        more:'Проверь и работающий процесс, и автозапуск старой службы.'}
    }
    if(/^systemctl (?:start|restart) nginx(?:\.service)?$/.test(cmd)){
      if(cmd===c)return admin()
      if(s.apache)return refuse('Сначала найди владельца порта через список слушающих процессов.','nginx: [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)')
      if(s.autoApache)return refuse('При загрузке конфликт повторится. Отключи автозапуск старой службы.')
      return {patch:{online:true},more:'Теперь проверь код HTTP и заголовок Server.'}
    }
    if(localRequest(cmd)==='http'){
      if(!s.apache&&!s.online)return refuse('Порт свободен. Запусти установленный Nginx.')
      return {proof:'reserve-http',out:'HTTP/1.1 200 OK\nServer: '+(s.apache?'Apache/2.4.62 (Debian)':'nginx/1.22.1'),more:'Заголовок подсказывает программу. Подтверди процесс на TCP 80 через ss.'}
    }
    if(/^systemctl (?:--now )?(?:stop|disable|restart|start) /.test(cmd))return refuse('Для замены согласована только старая служба на порту 80. SSH нужен для доступа, его не трогай.')
    return null
  }
  const upToDate='Доступных обновлений больше нет. Если история сохранилась, прокрути терминал вверх к предыдущему выводу apt list --upgradable, чтобы сверить версии.'
  const bookworm={
    prompt:s=>s.reserve?'student@reserve-02:~':'student@debian-01:~',
    start:{fresh:false,updated:false,light:true,enabled:true,nginx:false,mc:'ii',deb:false,tree:false,autoPkg:false,dialog:false,auto:false,report:[],tools:[],space:false},
    complete:['lighttpd','nginx','unattended-upgrades','tree',tree,'/usr/bin/curl','/usr/bin/tree',report,'/etc/apt/apt.conf.d/20auto-upgrades'],
    panels:s=>s.reserve?[
      ['reserve-02 · запасная витрина',[['Порт 80',s.online?'Nginx':s.apache?s.found?'Apache':'Занят':'Свободен'],['Запуск Nginx',s.online?'Выполнен':s.apache?'Address already in use':'Ожидает запуска',!s.online]]],
      ['Перенос коллекции',[['Пакеты debian-01','Список сохранён'],['Старая служба',s.autoApache?'Есть в автозапуске':'Автозапуск отключён',s.autoApache],['Снимки','Ожидают отдельного диска']]]
    ]:[
      ['DAYMAYR · HTTP',[
        ['Порт 80',owner(s)||'Свободен',s.updated&&!s.nginx],
        ['Витрина',owner(s)?'Осенняя коллекция':'Нет соединения',!owner(s)],
        ['Lighttpd при загрузке',s.enabled?'Включён':'Отключён',!!s.sawLight&&s.enabled],
        ['Снимки · нужно 6 ГиБ',s.space?'Проверено · свободно 3 ГиБ':'Замер смены · в / свободно 3 ГиБ',true],
        ['Инструменты',s.tools.length+3+' из 5',s.tree&&s.tools.length<2]
      ]],
      ['Debian · пакеты',[
        ['Обновления',s.updated?'Установлены':s.fresh?'Доступно 3':'Индекс устарел',!s.updated],
        ['mc',s.mc==='ii'?'Установлен':s.mc==='rc'?'Остались настройки':'Удалён полностью',s.nginx&&!!s.mc],
        ['tree',s.tree?'Установлен':s.deb?'Скачан файл':'Отсутствует',!s.mc&&!s.tree],
        ['Автоматически',s.auto?'Каждый день':'Выключено',s.tools.length===2&&!s.auto],
        ['Отчёт',!s.report.length?'Не сохранён':reportCurrent(s)?'Актуален':'Устарел',(s.auto||s.report.length>0)&&!reportCurrent(s)]
      ]]
    ],
    run(s,c,form){
      if(s.reserve)return reserveRun(s,c)
      const cmd=c.replace(/^sudo /,'').replace(/^apt-get (?=(?:update|upgrade|install|purge|remove|download)\b)/,'apt ')
      if(form){
        if(!s.dialog)return refuse('Открой настройку пакета, прежде чем выбрать ответ.')
        if(/^(yes|да|y)$/i.test(c))return {patch:{dialog:false,auto:true}}
        if(/^(no|нет|n)$/i.test(c))return invalid('choice','Для заявки нужны автоматические обновления. В этом окне можно изменить выбор.')
        return invalid('choice','Заверши настройку пакета. В диалоге доступны Yes и No.')
      }
      if(cmd.startsWith('apt-get list'))return refuse('У apt-get нет действия list. Список обновлений показывает apt.','E: Invalid operation list')
      if(/^df (?:-h|--human-readable) \/var\/www\/html\/?$/.test(cmd))return {proof:'space',patch:{space:true},out:'Filesystem  Size  Used Avail Use% Mounted on\n/dev/vda1    20G   16G  3.0G  85% /'}
      if(/^(apt (?:update|upgrade|install|purge|remove)|dpkg (?:-i|--install)|dpkg-reconfigure|systemctl (?:--now )?(?:stop|disable))\b/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(cmd==='apt update')return {proof:'fresh',patch:s.fresh?undefined:{fresh:true},more:s.updated?upToDate:undefined,out:'Reading package lists... Done\n'+(s.updated?'All packages are up to date.':'3 packages can be upgraded.')}
      if(cmd==='apt list --upgradable')return {proof:'list',patch:s.fresh&&!s.updated?{planSeen:true}:undefined,
        more:s.updated?upToDate:undefined,
        out:'Listing... Done'+(s.fresh&&!s.updated?'\ncurl/oldstable-security 7.88.1-10+deb12u8 amd64 [upgradable from: 7.88.1-10+deb12u5]\nlibssl3/oldstable-security 3.0.15-1~deb12u1 amd64 [upgradable from: 3.0.11-1~deb12u2]\nopenssl/oldstable-security 3.0.15-1~deb12u1 amd64 [upgradable from: 3.0.11-1~deb12u2]':'')}
      if(cmd==='apt upgrade'){
        if(!s.fresh)return refuse('Сначала освежи индекс пакетов. Иначе план обновления устарел.')
        if(!s.planSeen&&!s.updated)return refuse('До установки сравни старые и новые версии через apt list --upgradable. После обновления этот список опустеет.')
        return {proof:'upgrade',patch:s.updated?undefined:{updated:true},more:s.updated?upToDate:undefined,out:(s.updated?0:3)+' upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'}
      }
      const binary=cmd.match(/^dpkg(?:-query)? (?:-S|--search) (\/usr\/bin\/(curl|tree|wget))$/)
      if(binary)return packages(s).includes(binary[2])?{proof:binary[2],out:binary[2]+': '+binary[1]}:refuse('Скачанный файл ещё не установлен.','dpkg-query: no path found matching pattern '+binary[1])
      if(/^systemctl is-active lighttpd(?:\.service)?$/.test(cmd))
        return {proof:'light-state',out:s.light?'active':'inactive',bad:!s.light}
      const request=localRequest(cmd)
      if(request){
        if(!owner(s))return refuse('Порт освободился. Проверь остановку через systemctl is-active lighttpd. Затем запусти новый веб-сервер.','curl: (7) Failed to connect to localhost port 80')
        if(request==='http')return {proof:'http',patch:{sawLight:s.sawLight||s.light},out:'HTTP/1.1 200 OK\nServer: '+(s.light?'lighttpd/1.4.69':'nginx/1.22.1')+'\nContent-Type: text/html'}
        return {proof:'html',out:cmd.includes('|')?title:'<!doctype html>\n'+title+'\n<h1>DAYMAYR</h1>'}
      }
      if(stopService(cmd,'lighttpd')){
        if(!s.sawLight)return refuse('Не прерывай работу витрины вслепую. Сверь имя действующего сервера в заголовках HTTP.')
        const disable=cmd.includes('disable'),stop=!disable||cmd.includes('--now')
        return {proof:'light-change',patch:{enabled:s.enabled&&!disable,light:s.light&&!stop},out:s.enabled&&disable?'Removed "/etc/systemd/system/multi-user.target.wants/lighttpd.service".':''}
      }
      if(cmd==='apt install nginx'){
        if(s.light)return refuse('Тренажёр остановил установку до конфликта на порту 80. Освободи порт и убери старую службу из автозапуска.')
        if(s.enabled)return refuse('При загрузке Lighttpd снова займёт порт. Отключи автозапуск перед установкой.')
        return {proof:'nginx',patch:{nginx:true},out:s.nginx?'nginx is already the newest version.':'Setting up nginx (1.22.1-9+deb12u3) ...\nCreated symlink /etc/systemd/system/multi-user.target.wants/nginx.service → /lib/systemd/system/nginx.service.'}
      }
      if(/^apt install (?:git|unzip)(?: (?:git|unzip))?$/.test(cmd)){
        const names=cmd.split(' ').slice(2)
        return {proof:'tools',patch:{tools:[...new Set([...s.tools,...names])]},out:names.map(name=>s.tools.includes(name)?name+' is already the newest version.':'Setting up '+name+' ...').join('\n'),more:'Для развёртывания нужны оба пакета, git и unzip.'}
      }
      if(/^apt (?:remove|purge|remove --purge) mc$/.test(cmd)){
        const purge=cmd.includes('purge')
        return {proof:'mc',patch:{mc:purge?'':s.mc?'rc':''},out:[s.mc==='ii'&&'Removing mc (3:4.8.29-2) ...',s.mc&&purge&&'Purging configuration files for mc (3:4.8.29-2) ...'].filter(Boolean).join('\n')}
      }
      if(cmd==='apt download tree')return {proof:'download',patch:{deb:true},out:s.deb?'':'Get:1 file:/srv/debian bookworm/main amd64 tree amd64 2.1.0-1 [52.5 kB]'}
      if(/^(?:dpkg (?:-i|--install) (?:\.\/)?|apt install \.\/)(?:tree_2\.1\.0-1_amd64\.deb|tree\*\.deb)$/.test(cmd)){
        if(!s.deb)return refuse('В домашней папке ещё нет пакета. Сначала скачай его.')
        return {proof:'installed-tree',patch:{tree:true},out:'Setting up tree (2.1.0-1) ...'}
      }
      if(cmd==='apt install tree')return refuse('В этом упражнении нужен локальный .deb. Укажи скачанный файл вместе с путём `./`.')
      if(cmd==='apt install unattended-upgrades')return {proof:'auto-pkg',patch:{autoPkg:true},out:s.autoPkg?'unattended-upgrades is already the newest version.':'Setting up unattended-upgrades (2.9.1+nmu3) ...'}
      if(/^dpkg-reconfigure (?:-plow |-p low |--priority=low )?unattended-upgrades$/.test(cmd)){
        if(!s.autoPkg)return refuse('Сначала установи пакет автоматических обновлений.')
        if(s.auto)return refuse('Автоматические обновления уже разрешены. Проверь периодичность в 20auto-upgrades.')
        return {proof:'dialog',patch:{dialog:true},out:'Automatically download and install stable updates? [Yes/No]'}
      }
      if(cmd==='cat /etc/apt/apt.conf.d/20auto-upgrades'||cmd==='apt-config dump | grep Periodic')return {proof:'config',out:s.auto?aptConfig:aptConfig.replaceAll('"1"','"0"')}
      if(/^dpkg --get-selections *> *(?:~\/|\/home\/student\/|\.\/)?installed_packages\.txt$/.test(cmd))return {proof:'written',patch:{report:packages(s)}}
      if(/^(?:cat|grep -E ['"]\^\((?:nginx\|tree|tree\|nginx)\)['"]) (?:~\/|\/home\/student\/|\.\/)?installed_packages\.txt$/.test(cmd)){
        if(!s.report.length)return refuse('Сохрани список в файл в домашней папке.')
        return {proof:'report',out:savedPackages(s).filter(v=>cmd.startsWith('cat ')||['nginx','tree'].includes(v)).map(v=>v+'\tinstall').join('\n')}
      }
    },
    steps:[
      goal('Список обновлений','Для 6 ГиБ снимков на debian-01 свободно только 3 ГиБ. Перенос отложен. Пока ждём диск, подготовь веб-сервер к показу коллекции. Копия системы есть. Обнови индекс пакетов Debian с местного зеркала.','sudo apt update','У `apt` за список отвечает `update`. Нужны права администратора.',(s,p)=>s.fresh&&['fresh','list','upgrade'].includes(p),{next:(s,n)=>s.planSeen?n+(s.updated?3:2):undefined}),
      show('План работ','Свежий индекс ещё ничего не установил. Посмотри, какие программы получат новые версии. В квадратных скобках указаны старые.','apt list --upgradable',[['apt list','вывести список пакетов'],['--upgradable','оставить доступные обновления']],(s,p)=>s.planSeen&&['list','upgrade'].includes(p),{checkNext:true}),
      goal('Установи обновления','План согласован, удалений нет. В учебное окно обслуживания обнови установленные программы. В этой модели подтверждение плана уже дано.','sudo apt upgrade','Понадобится `upgrade`. Команда `update` меняет только индекс.',(s,p)=>s.updated&&['list','upgrade'].includes(p)),
      show('Кто принёс файл','Проверь, к какому пакету относится программа /usr/bin/curl. Это поможет понять, какое из обновлений её затронуло.','dpkg -S /usr/bin/curl',[['dpkg','локальная база пакетов'],['-S','поиск пакета по файлу, S заглавная'],['/usr/bin/curl','полный путь к программе']],saw('curl')),
      show('Кто отвечает на порту 80','Проверь заголовки главной страницы. Строка Server на этом сервере показывает, какая программа сейчас обслуживает запросы.','curl -I http://localhost',[['curl -I','запросить только заголовки HTTP'],['http://localhost','этот сервер, порт 80']],(s,p)=>s.sawLight&&['http','light-change','light-state'].includes(p),{checkNext:true,example:s=>!s.light&&s.sawLight&&review('systemctl is-active lighttpd','В заголовках был Lighttpd. Проверь, что он уже остановлен.')}),
      show('Освободи порт','Lighttpd займёт порт и при следующей загрузке. Останови его и отключи автозапуск. До установки Nginx витрина в модели будет недоступна.','sudo systemctl disable --now lighttpd',[['sudo systemctl','управлять службами от администратора'],['disable','отключить автозапуск'],['--now','заодно остановить сейчас'],['lighttpd','старый веб-сервер']],(s,p)=>!s.light&&!s.enabled&&['light-change','light-state'].includes(p),{more:'У службы два состояния. Проверь, что она остановлена и не вернётся при загрузке.'}),
      goal('Верни страницу','Поставь nginx. В этом Debian пакет запускает службу, а оба сайта используют /var/www/html.','sudo apt install nginx','Попроси `apt` установить пакет через `install`.',(s,p)=>siteReady(s)&&['nginx','http'].includes(p),{checkNext:true}),
      goal('Проверь ответ','Снова запроси заголовки на том же адресе. Сверь код ответа и имя нового сервера.','curl -I http://localhost','Используй заглавную `I` для заголовков.',(s,p)=>siteReady(s)&&p==='http'),
      goal('Проверь коллекцию','Даже заглушка может вернуть 200. Выведи тело главной страницы без индикатора прогресса. Найди название осенней коллекции.','curl -s http://localhost','У `curl` строчная `-s` убирает индикатор. Флаг заголовков больше не нужен.',(s,p)=>siteReady(s)&&p==='html'),
      show('Убери лишнее','По плану подготовки витрины убираем только mc вместе с системными настройками. Обычный remove оставит конфигурацию. Для снимков место проверим отдельно.','sudo apt purge mc',[['sudo apt purge','удалить пакет с его файлами настроек'],['mc','файловый менеджер']],(s,p)=>!s.mc&&p==='mc',{more:'В состоянии rc остались настройки. Их тоже нужно удалить.'}),
      show('Забери пакет','Дизайнер просит дерево каталогов. Скачай пакет tree из учебного репозитория в текущую папку. Запомни версию и архитектуру.','apt download tree',[['apt download','получить .deb без установки'],['tree','имя пакета']],(s,p)=>s.deb&&['download','installed-tree'].includes(p),{checkNext:true}),
      show('Установи из файла','Установи полученный .deb. На стенде зависимости уже есть. Из произвольного источника такой файл брать нельзя.','sudo dpkg -i '+tree,[['sudo dpkg -i','установить локальный пакет'],[tree,'имя, версия и архитектура файла']],(s,p)=>s.tree&&['installed-tree','tree'].includes(p)),
      goal('Инструменты переноса','Для шаблонов нужен git, для архивов со снимками — unzip. Установи оба пакета. В базовом образе уже есть curl, wget и htop.','sudo apt install git unzip','После install перечисли имена через пробел.',(s,p)=>s.tools.length===2&&p==='tools'),
      goal('Подготовь автообновления','На новой витрине согласованы ежедневные обновления безопасности. Установи пакет unattended-upgrades. Его настройки проверим отдельно.','sudo apt install unattended-upgrades','Установи пакет по имени через `apt`.',(s,p)=>s.autoPkg&&['auto-pkg','dialog'].includes(p),{checkNext:true}),
      show('Открой настройку','В Debian некоторые вопросы скрыты из-за низкого приоритета. Открой настройку пакета так, чтобы увидеть и их.','sudo dpkg-reconfigure -plow unattended-upgrades',[['dpkg-reconfigure','заново настроить установленный пакет'],['-plow','показывать даже вопросы с низким приоритетом'],['unattended-upgrades','автоматическая установка обновлений']],(s,p)=>s.dialog&&p==='dialog'),
      goal('Выбор для Debian','В диалоге Debian разреши автоматически получать и устанавливать обновления из разрешённых источников. В этой системе это обновления безопасности.','Yes','Выбери положительный ответ.',s=>s.auto&&!s.dialog,{form:[['choice','Автоматическая установка · Yes / No']]}),
      goal('Периодичность','Прочитай файл /etc/apt/apt.conf.d/20auto-upgrades. Единица в обоих параметрах означает ежедневное обновление индекса и запуск установки.','cat /etc/apt/apt.conf.d/20auto-upgrades','Выведи содержимое файла с помощью `cat`.',(s,p)=>p==='config'&&s.auto),
      show('Передай список смене','Сохрани выбор пакетов в домашней папке. Имя свободно, поэтому перенаправление ничего не затрёт. В модели показан только учебный набор пакетов.','dpkg --get-selections > '+report,[['dpkg --get-selections','показать пакеты и выбранное действие'],['>','записать вывод в файл'],[report,'отчёт пользователя student']],(s,p)=>s.report.includes('nginx')&&s.report.includes('tree')&&reportCurrent(s)&&['written','report'].includes(p),{checkNext:true}),
      alone('Проверь отчёт','Прочитай сохранённый файл. Убедись, что nginx и tree отмечены как install.','cat '+report,'Выведи `installed_packages.txt` из домашней папки.',(s,p)=>p==='report'&&debianReady(s)),
      alone('Поместится ли коллекция','После обслуживания проверь, сколько места осталось для /var/www/html на debian-01. Сравни Avail с объёмом снимков в 6 ГиБ. Если места мало, отложи перенос до подключения диска, на котором поместится вся коллекция.','df -h /var/www/html','Укажи папку сайта в запросе места на файловой системе.',saw('space')),
      alone('Почему не стартует Nginx','На debian-01 свободно только 3 ГиБ. Снимки подождут. Проверим запасную витрину reserve-02. Установленный Nginx сообщает Address already in use. Найди процесс на TCP 80 среди слушающих сокетов.','sudo ss -tlnp','У ss запроси TCP, слушающие сокеты, номера портов и процессы. Для чужих процессов нужен sudo.',(s,p)=>s.found&&p==='ports',{set:{reserve:true,apache:true,autoApache:true,online:false,found:false}}),
      alone('Освободи нужный порт','Смена согласована только для старого HTTP-сервера. Останови его и отключи автозапуск. Имя службы совпадает с именем процесса в строке порта 80. SSH должен работать.','sudo systemctl disable --now apache2','Вспомни disable с ключом для немедленной остановки. Возьми имя из нового вывода ss.',s=>!s.apache&&!s.autoApache),
      alone('Запасная витрина','Запусти установленный Nginx на reserve-02. Проверь заголовки главной страницы локально. Нужны HTTP 200 и имя нового сервера.','sudo systemctl start nginx && curl -I http://localhost','Запусти службу, затем проверь ответ через curl с ключом заголовков.',(s,p)=>debianReady(s)&&s.space&&s.online&&!s.autoApache&&p==='reserve-http')
    ],
    end:['Обе витрины отвечают через Nginx','Для 6 ГиБ снимков на debian-01 доступны только 3 ГиБ. Перенос отложен. В следующем уроке потренируемся в разметке на другом сервере disk-01. Его учебный диск на 5 ГиБ слишком мал для коллекции.']
  }

  const rootUUID='6f97028a-20ab-455d-a6bf-6dc0251f711e'
  const first='7c9e6679-7425-40de-944b-e07fc1f90ae7'
  const second='b2c3d4e5-f6a7-4901-a345-67890abcdef1'
  const logsUUID='9c55c615-c022-4eff-a15b-34e0227c5743'
  const blk=(path,uuid)=>path+': UUID="'+uuid+'" TYPE="ext4"'
  const diskInfo='Disk /dev/vdb: 5 GiB, 5368709120 bytes, 10485760 sectors\nSector size (logical/physical): 512 bytes / 512 bytes'
  const bounds=[[2048,4196351],[4196352,10483711]]
  const table=n=>diskInfo+'\nDisklabel type: gpt'+(n?'\nDevice       Start      End Sectors Size Type':'')+
    bounds.slice(0,n).map(([start,end],i)=>'\n/dev/vdb'+(i+1)+'  '+String(start).padStart(7)+' '+String(end).padStart(8)+' '+(end-start+1)+'   '+(i+2)+'G Linux filesystem').join('')
  const listing=(s,fs,only)=>{
    const rows=[fs?'NAME    FSTYPE UUID                                 MOUNTPOINTS':'NAME    SIZE TYPE MOUNTPOINTS']
    if(!only)rows.push(fs?'vda\n└─vda1  ext4   '+rootUUID+' /':'vda      20G disk\n└─vda1   20G part /')
    rows.push(fs?'vdb':'vdb       5G disk')
    if(s.written)rows.push(fs?'├─vdb1  '+(s.one?'ext4   '+first:''):'├─vdb1    2G part',fs?'└─vdb2  '+(s.two?'ext4   '+second:''):'└─vdb2    3G part')
    return rows.join('\n')
  }
  const fdFields=[['action','Действие','n'],['number','Номер','1'],['start','Начало','Enter'],['end','Конец','+2G']]
  const spareUUID='954c33f9-d7f5-4afe-b336-dc14bbdb202c'
  const spareTree=s=>'NAME     SIZE TYPE FSTYPE MOUNTPOINTS\nvda       20G disk\n└─vda1    20G part ext4   /\nvdc        8G disk\n├─vdc1     1G part\n├─vdc2     3G part ext4   /srv/photos\n└─vdc3     4G part'+(s.spareFS?' ext4':'')
  const partitions={
    prompt:s=>s.edit?'fdisk (/dev/vdb)':s.spare?'student@copy-02:~':'student@disk-01:~',
    start:{seen:false,checked:false,edit:false,gpt:false,count:0,review:false,written:false,inspect:false,one:false,compared:false,two:false},
    complete:['/dev/vda','/dev/vdb','/dev/vdb1','/dev/vdb2','/dev/vdc1','/dev/vdc2','/dev/vdc3'],
    panels:s=>s.spare?[
      ['copy-02 · опись',[['Выделено','Новый раздел 4 ГиБ'],['Фотографии','/srv/photos · подключены']]],
      ['Носитель для копий',[['Дерево',s.spareSeen?'Проверено':'Не проверено'],['Файловая система',s.spareFS?'ext4':'Нет',!s.spareFS]]]
    ]:[
      ['disk-01 · устройства',[
        ['Системный диск','20 ГиБ · корень /'],
        ['Диск для данных','5 ГиБ · '+(s.written?'GPT записана':'без разметки'),!s.written],
        ['Режим',s.edit?'fdisk · изменения в памяти':'Командная строка']
      ]],
      s.edit&&s.review?['Черновик GPT · секторы',[
        ['Диск','/dev/vdb · 5 ГиБ'],
        ...bounds.map(([start,end],i)=>['vdb'+(i+1)+' · '+(i?'≈ 3':'2')+' ГиБ',start+' – '+end+'\n'+(end-start+1)+' секторов'])
      ]]:['Место для DAYMAYR',[
        ['Таблица',s.written?'GPT':s.gpt?'Черновик GPT':'Нет'],
        ['Данные',s.count<1?'Нет раздела':'2 ГиБ · '+(s.one?'ext4':s.written?'нет ФС':'проект'),s.gpt&&s.count<1||s.inspect&&!s.one],
        ['Копии',s.count<2?'Нет раздела':'≈ 3 ГиБ · '+(s.two?'ext4':s.written?'нет ФС':'проект'),s.count===1||!!s.copiesApproved&&!s.two]
      ]]
    ],
    run(s,c,form){
      if(form){
        const fields=c.split('|').map(v=>v.trim().toLowerCase())
        const [key,id,start,last]=fields,n=s.count+1
        if(!s.edit||!s.gpt)return refuse('Сначала создай таблицу GPT.')
        if(key!=='n')return invalid('action','Открой создание раздела буквой n.')
        if(fields.length!==4)return refuse('После n ответь на три вопроса fdisk.')
        if(n>2)return refuse('Свободное место уже распределено. Дальше нужна сверка черновика.')
        if(!['enter','',String(n)].includes(id))return invalid('number','Бери следующий свободный номер. Нумерация начинается с 1.')
        const [firstSector,lastSector]=bounds[n-1].map(String)
        if(!['enter','',firstSector].includes(start))return invalid('start','Оставь выровненное начало по умолчанию. Впиши Enter.')
        if(n===1&&!['+2g','+2gib','+2048m','+2048mib',lastSector].includes(last))return invalid('end','На первый раздел нужно ровно 2 ГиБ. Знак + задаёт длину от начала. Enter оставит второй без места.')
        if(n===2&&!['enter','',lastSector].includes(last))return invalid('end','Номинальные 3 ГиБ не поместятся из-за GPT и выравнивания. Оставь последний доступный сектор через Enter.')
        return {patch:{count:n,review:false},out:"Created a new partition "+n+" of type 'Linux filesystem' and of size "+(n===1?2:3)+' GiB.'}
      }
      const cmd=c.replace(/^sudo /,'')
      if(formatting(cmd)&&/\/dev\/vda(?:\d+)?\b/.test(cmd))return rootRisk()
      if(s.spare){
        if(/^lsblk (?:-o |--output[ =])NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS$/.test(cmd))
          return {proof:'spare-tree',patch:{spareSeen:true},out:spareTree(s)}
        if(cmd==='lsblk'||cmd==='lsblk -f')return refuse('Для выбора нужны вместе размер, тип устройства, FSTYPE и точки подключения. Укажи столбцы через -o.')
        if(formatting(cmd)){
          if(!s.spareSeen)return refuse('На другом сервере имена изменились. Сначала сверь дерево с описью.')
          if(!/^mkfs(?:\.ext4| -t ext4) \/dev\/vdc3$/.test(cmd))return refuse('Выделен только новый неподключённый раздел 4 ГиБ. Пустое поле FSTYPE само по себе не разрешает запись.')
          if(s.spareFS)return refuse('Здесь уже есть ext4. Повторное форматирование уничтожит данные.')
          if(cmd===c)return admin()
          return {patch:{spareFS:true},out:'Filesystem UUID: '+spareUUID}
        }
        return null
      }
      if(s.edit){
        if(c==='g')return s.count?refuse('Новая таблица сотрёт черновик. Посмотри текущий план через `p`.'):
          {halt:true,patch:{gpt:true},out:'Created a new GPT disklabel (GUID: 2E8F5B7A-7D1A-4F3C-9B6E-3E5D6F4B1A0C).'}
        if(c==='q')return {patch:{edit:false,gpt:false,count:0,review:false},error:'fdisk закрыт без записи. Верни шаг к началу, чтобы восстановить черновик.'}
        if(c==='p')return {halt:true,proof:'draft',patch:{review:s.count===2},out:s.gpt?table(s.count):diskInfo}
        if(c==='w'){
          if(!s.review||s.count!==2)return refuse('Запись заблокирована в модели. Подготовь оба раздела и проверь их через `p`.')
          return {halt:true,proof:'written',patch:{written:true,edit:false},out:'The partition table has been altered.\nCalling ioctl() to re-read partition table.\nSyncing disks.'}
        }
        return refuse('Сейчас открыт fdisk. Буква p покажет план, w запишет проверенную таблицу, q отменит черновик.')
      }
      if(/^lsblk(?: --tree| -f| --fs| (?:-o |--output[ =])NAME,SIZE,TYPE(?:,FSTYPE)?,MOUNTPOINTS)?(?: \/dev\/vdb)?$/.test(cmd)){
        const fs=/ -f| --fs/.test(cmd),only=cmd.endsWith('/dev/vdb')
        let out=listing(s,fs,only)
        if(cmd.includes('FSTYPE'))out=out.replace('TYPE MOUNTPOINTS','TYPE FSTYPE MOUNTPOINTS').replace('part /','part ext4   /').replace('2G part','2G part'+(s.one?' ext4':'')).replace('3G part','3G part'+(s.two?' ext4':''))
        const compared=fs&&s.one&&!s.two
        return {out,proof:compared?'compared':fs?'types':'sizes',patch:{seen:s.seen||(!only&&!fs),inspect:s.written,compared:s.compared||compared},
          more:fs&&!s.seen?'Для выбора диска нужны размеры и точка /. Посмотри всё дерево без -f.':'Сверь режим вывода. Для типа и UUID нужны сведения о файловых системах.'}
      }
      if(cmd.startsWith('fdisk ')&&!['fdisk -l','fdisk -l /dev/vdb','fdisk /dev/vdb'].includes(cmd))
        return refuse('Разметка разрешена только на выделенном пустом диске 5 ГиБ. Системный диск и разделы защищены.')
      if(/^(?:fdisk|blkid) /.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(cmd==='fdisk -l /dev/vdb'||cmd==='fdisk -l')return {proof:'disk',patch:{checked:true},out:(cmd==='fdisk -l'?'Disk /dev/vda: 20 GiB, 21474836480 bytes, 41943040 sectors\n/dev/vda1  2048 41943039 41940992 20G Linux filesystem\n\n':'')+(s.written?table(2):diskInfo)}
      if(cmd==='fdisk /dev/vdb'){
        if(s.written)return refuse('Таблица уже записана. Проверь оба раздела через `lsblk`.')
        if(!s.seen||!s.checked)return refuse('Перед записью сверь системный диск, размер и отсутствие разделов через `lsblk` и `fdisk -l`.')
        return {halt:true,proof:'editor',patch:{edit:true},out:'Welcome to fdisk (util-linux 2.38.1).\nChanges will remain in memory only, until you decide to write them.\nCommand (m for help):'}
      }
      if(formatting(cmd)){
        const path=cmd.match(/^mkfs(?:\.ext4| -t ext4) (\/dev\/vdb[12])$/)?.[1]
        if(!path)return refuse('Разрешена только ext4 на новом пустом разделе с номером. Форматирование всего диска уничтожит таблицу.')
        if(!s.written||!s.inspect)return refuse('Сначала запиши таблицу и сверь появившиеся разделы в дереве устройств.')
        const key=path.endsWith('1')?'one':'two'
        if(s[key])return refuse('Там уже есть ext4. Повторное форматирование уничтожит данные, проверь тип через `lsblk -f`.')
        if(key==='two'&&(!s.compared||!s.copiesApproved))return refuse('Сначала сравни обе строки в `lsblk -f`. Дождись разрешения на раздел для копий, его тип должен быть пустым.')
        if(cmd===c)return admin()
        return {proof:'ext4',patch:{[key]:true},out:'Creating filesystem with '+(key==='one'?524288:785920)+' 4k blocks\nFilesystem UUID: '+(key==='one'?first:second)+'\nWriting superblocks and filesystem accounting information: done'}
      }
      if(/^blkid (?:\/dev\/vdb1 \/dev\/vdb2|\/dev\/vdb2 \/dev\/vdb1)$/.test(cmd))return {proof:'types',out:cmd.split(' ').slice(1).map(d=>d.endsWith('1')?s.one&&blk(d,first):s.two&&blk(d,second)).filter(Boolean).join('\n'),more:'У blkid нет строки для пустого раздела. Покажи обе ветки в `lsblk -f`.'}
    },
    steps:[
      show('Найди диск','На disk-01 Амина выделила пустой диск на 5 ГиБ для тренировки в разметке. Снимки объёмом 6 ГиБ сюда не поместятся. Найди учебный диск в дереве. Диск с корневым разделом / не трогай.','lsblk',[['lsblk','дерево блочных устройств'],['SIZE и TYPE','размер, диск (disk) или раздел (part)'],['MOUNTPOINTS','папки, куда подключено устройство'],['-f','смени режим вывода этим флагом, когда понадобятся типы файловых систем']],(s,p)=>s.seen&&['sizes','types','disk','editor'].includes(p),{next:(s,n)=>s.edit?n+3:s.checked?n+2:undefined}),
      show('Вторая сверка','В /dev устройства представлены файлами. Прочитай границы выбранного диска. Нужны 5 GiB без старых разделов и подтверждение, что диск выделен именно нам.','sudo fdisk -l /dev/vdb',[['fdisk -l','только показать разметку'],['/dev/vdb','выделенный учебный диск']],(s,p)=>s.checked&&['disk','editor'].includes(p),{checkNext:true}),
      goal('Открой редактор','Открой проверенный диск в fdisk для разметки. До записи можно посмотреть черновик. В примере диск вымышленный, на сервере имя сверь заново.','sudo fdisk /dev/vdb','Убери флаг просмотра `-l`, сохрани `sudo` и путь ко всему диску.',s=>s.edit),
      show('Задай таблицу','Внутри fdisk создай GPT. Это таблица границ разделов. До записи изменения останутся в памяти.','g',[['g','новая пустая таблица GPT в памяти']],s=>s.gpt),
      show('Раздел данных','Отведи данным 2 ГиБ. В модели слово Enter принимает предложенный сектор.','n|1|Enter|+2G',[['n и 1','создать раздел номер 1'],['Enter','предложенное начало'],['+2G','длина от начала']],s=>s.count===1,{form:fdFields}),
      goal('Место для копий','Создай следующий раздел на всё оставшееся пространство. В обоих полях секторов прими значения по умолчанию.','n|2|Enter|Enter','Начни с n, затем номер 2. Слово Enter оставляет предложенную границу.',s=>s.count===2,{form:fdFields.map(([key,label])=>[key,label])}),
      show('Сверь черновик','Выведи план. Ожидаем GPT, сначала 2 ГиБ, затем около 3 ГиБ. Часть места заняли таблица и выравнивание.','p',[['p','print, показать таблицу без записи']],(s,p)=>s.review&&p==='draft'),
      goal('Запиши план','Сверь диск и границы в окне черновика GPT. Второй раздел начинается сразу после конца первого. Если всё верно, запиши таблицу и выйди из fdisk. При расхождении выйди без записи через q.','w','Запись выполняется одной буквой от write.',(s,p)=>s.written&&['written','disk','sizes','types'].includes(p)),
      goal('Проверь ядро','Проверь дерево блочных устройств в Linux. У диска теперь должны быть видны две ветки разделов. Пока это только границы.','lsblk','Вызови список блочных устройств вне редактора.',(s,p)=>s.inspect&&['sizes','types'].includes(p)),
      show('Создай ext4','Подготовь первый новый раздел для хранения файлов. Форматирование уничтожает прежние данные. Сверь номер и используй только пустой учебный раздел.','sudo mkfs.ext4 /dev/vdb1',[['mkfs.ext4','создать файловую систему ext4'],['/dev/vdb1','первый раздел, единица обязательна']],(s,p)=>s.one&&['ext4','compared','types'].includes(p),{checkNext:true,example:s=>s.one&&review('lsblk -f /dev/vdb','Первая ext4 создана. Не форматируй повторно. Проверь типы и UUID обоих разделов.')}),
      goal('Проверь, что изменилось','Сравни типы файловых систем на обоих разделах. У первого появились ext4 и UUID, уникальный идентификатор. У второго поле FSTYPE пока пустое.','lsblk -f /dev/vdb','Попроси `lsblk` показать файловые системы с флагом `-f`.',(s,p)=>s.one&&!s.two&&s.compared&&p==='compared'),
      alone('Второй раздел','Амина разрешила готовить место для копий. По выводу выбери оставшийся новый раздел и создай на нём ext4. Первый уже готов, его форматировать нельзя.','sudo mkfs.ext4 /dev/vdb2','Сверь строку без типа с размером раздела для копий в плане GPT.',(s,p)=>s.one&&s.two&&s.compared&&['ext4','types'].includes(p),{checkNext:true,set:{copiesApproved:true},example:s=>s.two&&review('lsblk -f /dev/vdb','Второй раздел уже готов. Покажи обе ext4 и их UUID без повторного форматирования.')}),
      alone('Передай диск','Покажи тип файловой системы и UUID обоих разделов. В следующем уроке первый раздел понадобится для журналов.','lsblk -f /dev/vdb','К списку устройств добавь `-f`. Можно также запросить `blkid` для обоих разделов.',(s,p)=>s.written&&s.one&&s.two&&p==='types'),
      show('Другая схема','На учебном copy-02 для копий выделили только новый раздел 4 ГиБ. Сверь размер и отсутствие подключения. Пустой FSTYPE сам по себе не доказывает, что данные можно стирать.','lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS',[['-o','выбрать столбцы'],['TYPE и FSTYPE','тип устройства и тип файловой системы']],saw('spare-tree'),{set:{spare:true,spareSeen:false,spareFS:false}}),
      alone('Копии на copy-02','Подготовь ext4 только на выделенном разделе из описи. Затем ещё раз покажи дерево с размерами, типами и подключениями. Проверь, что фотографии остались на месте.','sudo mkfs.ext4 /dev/vdc3 && lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS','Нужна строка part на 4 ГиБ. После форматирования повтори просмотр с теми же столбцами.',(s,p)=>s.spareFS&&p==='spare-tree')
    ],
    end:['Два раздела готовы','Проверь на disk-01 размер диска и точку /. После записи GPT должны быть видны два раздела ext4. Разделы на одном диске не защищают от его отказа.']
  }

  const nginx=['/dev/sdb1','/var/log/nginx',logsUUID]
  const apache=['/dev/vdb1','/var/log/apache2',first]
  const rootLine='UUID='+rootUUID+' / ext4 defaults 0 1'
  const fstabOK='Success, no errors or warnings detected'
  const logDraft='/etc/fstab.logs-check'
  const logRow=([,dir,uuid])=>'UUID='+uuid+' '+dir+' ext4 defaults,nofail 0 2'
  const logFields=[['source','Источник по UUID · '+first],['target','Папка и тип'],['flags','Опции, dump и очередь проверки']]
  const logMounted=s=>s.boot?s.saved&&s.verified&&s.reloaded:s.mounted
  const logListing=(s,cmd,[dev,dir,uuid])=>{
    const [query,filter,...rest]=cmd.split(/ *\| *grep (?:-F )?/)
    const name=dev.slice(5)
    if(rest.length||filter!==undefined&&![dev,name,dir,dir+'/'].includes(filter))return
    const rows=[]
    let identify=false,more
    if(['df -h','df --human-readable','df -h '+dir,'df --human-readable '+dir,...s.mounted?['df -h '+dev,'df --human-readable '+dev]:[]].includes(query)){
      const byPath=query.endsWith(dir)||query.endsWith(dev)
      if(byPath&&!s.dir)return refuse('Папка не создана.')
      rows.push('Filesystem Size Used Avail Use% Mounted on')
      if(!byPath||!s.mounted)rows.push('/dev/vda1   20G   11G  8.0G  58% /')
      if(s.mounted)rows.push(dev+(s.apache?'  2.0G  24K  1.8G  1% ':'   20G   45M   19G  1% ')+dir)
    }else{
      const tree=/^lsblk(?: (-f|--fs|(?:-o |--output[ =])NAME,(?:SIZE,TYPE,FSTYPE|FSTYPE,UUID),MOUNTPOINTS))?(?: (\/dev\/\w+))?$/.exec(query)
      if(!tree||tree[2]&&![dev,dev.slice(0,-1)].includes(tree[2]))return
      identify=tree[1]==='-f'||tree[1]==='--fs'||query.includes('FSTYPE,UUID')
      const type=tree[1]?' ext4':''
      const part=(key,size,id)=>key+'    '+(identify?'ext4   '+id:size+' part'+type)
      rows.push(identify?'NAME    FSTYPE UUID                                 MOUNTPOINTS':'NAME    SIZE TYPE'+(type?' FSTYPE':'')+' MOUNTPOINTS')
      if(!tree[2])rows.push(part('vda1','20G',rootUUID)+' /')
      rows.push(part(name,s.apache?'2G':'20G',uuid)+(s.mounted?' '+dir:''))
      if(s.apache&&tree[2]!==dev)rows.push(part('vdb2','3G',second))
      if(!identify&&!s.identified)more='Для сверки типа и UUID покажи lsblk -f '+dev+'.'
    }
    const out=(filter?rows.filter(row=>row.includes(filter)):rows).join('\n')
    if(!out)return {bad:true,proof:'absent',more:'Фильтр не нашёл строк. Сверь имена в выводе без grep.'}
    return {out,proof:s.mounted?'at':identify?'id':'absent',patch:identify&&!s.identified?{identified:true}:undefined,more}
  }
  const logStart={identified:false,dir:false,empty:false,mounted:false,draft:'',verified:false,saved:false,reloaded:false,fromTable:false,boot:false}
  const mountCheck='sudo findmnt --verify --tab-file '+logDraft
  const activateLogs='sudo cp -a '+logDraft+' /etc/fstab && sudo systemctl daemon-reload'
  function applyLogs(s){
    if(s.saved)return {cmd:'sudo systemctl daemon-reload',
      text:'3 из 3. Таблица установлена. Попроси systemd перечитать настройки. Сам раздел подключим позже.',
      hint:'Вспомни действие `daemon-reload` у systemctl.'}
    if(s.verified)return {cmd:activateLogs,
      text:'2 из 3. В копии нет ошибок. Замени учебный файл `/etc/fstab` проверенной копией. Резервный файл сохранён.',
      hint:'В `cp -a` сначала укажи проверенную копию, затем место назначения.'}
  }
  const mountedLog=s=>s.mounted&&review('findmnt -M '+(s.apache?apache:nginx)[1],'До подключения проверили пустую папку. Теперь сверь фактический источник журналов.')
  const logs={
    prompt:s=>s.apache?'student@disk-01:~':'student@web-01:~',
    start:{...logStart,apache:false},
    complete:[...nginx.slice(0,2),...apache.slice(0,2),'/etc/fstab',logDraft],
    panels(s){
      const [dev,dir]=s.apache?apache:nginx
      const mounted=logMounted(s)
      return [
        [s.apache?'disk-01 · Apache':'web-01 · Nginx',[
          ['Раздел',dev+' · ext4 · '+(s.apache?'2 ГиБ':'20 ГиБ')],
          ['Папка',s.dir?dir:'Ещё не создана',!s.dir],
          ['Место записи',mounted?dev:'Корневой диск',!mounted]
        ]],
        ['Монтирование',[
          ['Черновик',s.verified?'Проверен':s.draft?'Не проверен':s.apache?'Нет строки':'Есть опечатка',(s.apache?s.empty:mounted)&&!s.verified],
          ...(s.draft?[['Строка',s.draft]]:[]),
          ['В системе',s.reloaded?'Настройки перечитаны':s.saved?'Менялся fstab':'Нет записи',s.verified&&!s.reloaded],
          ['Подключение',!mounted?'Нет':s.boot?'При загрузке':s.fromTable?'По fstab':'Вручную',(s.apache?s.reloaded:s.empty)&&(!mounted||!s.fromTable)]
        ]]
      ]
    },
    run(s,c,form){
      const volume=s.apache?apache:nginx,[dev,dir,uuid]=volume
      if(s.boot)s={...s,mounted:logMounted(s)}
      const input=c.replace(/^sudo /,'')
      const cmd=input.includes('|')?input:input.replace(/(\/var\/log\/(?:nginx|apache2))\/$/,'$1')
      const row=logRow(volume)
      if(form&&!s.apache){
        if(!s.identified||!s.mounted)return refuse('Сначала сверь TYPE и UUID на диске и проверь ручное подключение.')
        if(s.saved)return refuse('Строка уже установлена. Проверь подключение по таблице.')
        if(c!=='ext4')return invalid('type','Сверь TYPE в выводе blkid. Укажи только тип файловой системы без кавычек.')
        return {patch:{draft:row,verified:false},out:row}
      }
      if(form){
        const fields=c.split('|').map(v=>v.trim().replace(/\s+/g,' '))
        if(![3,6].includes(fields.length))return refuse('Заполни все поля записи fstab.')
        const [source,target,flags]=fields.length===6?[fields[0],fields.slice(1,3).join(' '),fields.slice(3).join(' ')]:fields
        if(source!=='UUID='+uuid)return invalid('source','Нужен UUID именно этой ext4 после префикса UUID=. Не копируй идентификатор корня или PARTUUID.')
        if(!s.dir)return refuse('Сначала создай папку для журналов и проверь, что она пуста.')
        if(target!==dir+' ext4'&&target!==dir+'/ ext4')return invalid('target','Сверь папку с заявкой и тип с выводом blkid. Раздели их пробелом.')
        if(!['defaults,nofail 0 2','nofail,defaults 0 2'].includes(flags))return invalid('flags','Оставь обычные опции и nofail, без пробела. Для этого раздела dump отключён, проверка после корня.')
        if(s.saved)return refuse('В fstab уже есть одна запись. Дубли добавлять нельзя.')
        const draft=[source,target,flags].join(' ')
        return {patch:{draft,verified:false},out:draft}
      }
      if(formatting(cmd))return cmd.includes('/dev/vda')?rootRisk():refuse('Здесь ext4 уже создана. Форматирование уничтожит данные и сменит UUID.')
      if(/^(?:lsblk|df)\b/.test(cmd)){
        const view=logListing(s,cmd,volume)
        if(view)return view
      }
      if(['blkid '+dev,'blkid -s UUID -s TYPE '+dev,'blkid -s TYPE -s UUID '+dev].includes(cmd))
        return {proof:'id',patch:s.identified?undefined:{identified:true},out:blk(dev,uuid),
          more:s.mounted?'В blkid видны тип и UUID. Чтобы увидеть точку подключения, проверь findmnt '+dir+'.':undefined}
      if(cmd==='blkid -s UUID -o value '+dev)return {proof:'uuid',out:uuid,more:'Виден UUID. Запроси также TYPE, убрав фильтр по одному полю.'}
      if(cmd==='cat /etc/fstab'||cmd==='cat '+logDraft){
        const draft=cmd.endsWith(logDraft)
        const line=draft?s.draft||(s.apache?'':row.replace('ext4','ext44')):s.saved?s.draft:''
        return {proof:draft?'draft':'current',out:rootLine+(line?'\n'+line:'')}
      }
      if(/^(?:mkdir|mount|umount|cp |systemctl daemon-reload|findmnt --verify)/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(cmd==='mkdir -p '+dir||cmd==='mkdir '+dir){
        if(s.dir&&!cmd.includes('-p'))return refuse('Папка уже есть. Убедись, что она пуста.',"mkdir: cannot create directory '"+dir+"': File exists")
        return {patch:{dir:true}}
      }
      const list=/^ls(?: (-[aAl]+|--almost-all|--all))? (\S+)$/.exec(cmd)
      if(list&&list[2]===dir){
        if(!s.dir)return refuse('Папки ещё нет. Создай точку монтирования.',"ls: cannot access '"+dir+"': No such file or directory")
        const flags=list[1]||''
        const all=flags==='--all'||!flags.startsWith('--')&&flags.includes('a')
        const hidden=all||flags.includes('A')||flags==='--almost-all'
        const names=[all&&'.',all&&'..',s.mounted&&'lost+found'].filter(Boolean)
        const long=!flags.startsWith('--')&&flags.includes('l')
        const out=long?['total '+(names.length?names.length*4:0),...names.map(name=>(name==='lost+found'?'drwx------':'drwxr-xr-x')+' 2 root root 4096 Dec 29 10:00 '+name)].join('\n'):names.join('  ')
        return {proof:hidden?'contents':'visible',patch:{empty:hidden&&!s.mounted||s.empty},out,more:!hidden?'Обычный список пропускает скрытые файлы. Покажи их через -A или -a.':s.mounted?'Папка уже подключена.':'В папке нет файлов. Теперь можно подключить проверенный раздел.'}
      }
      if(cmd==='findmnt --verify --tab-file '+logDraft||cmd==='findmnt --verify -F '+logDraft){
        if(!s.draft)return s.apache?refuse('Проверять пока нечего. Добавь запись в учебную копию.'):refuse('В черновике не совпадает тип файловой системы.',dir+'\n   [W] ext44 does not match with on-disk ext4')
        return {proof:'valid',patch:{verified:true},out:fstabOK}
      }
      if(cmd==='cp -a '+logDraft+' /etc/fstab'){
        if(!s.verified)return refuse('Сохранять можно только проверенный черновик с неизменённой строкой корня.')
        if(s.saved)return refuse('Проверенная строка уже установлена. Выполни sudo systemctl daemon-reload. Повторная замена не нужна.')
        return {proof:'saved',patch:{saved:true,reloaded:false},more:'Теперь попроси systemd перечитать настройки.'}
      }
      if(cmd==='systemctl daemon-reload')return {proof:'reload',patch:{reloaded:s.saved}}
      if(s.boot&&/^(?:mount|umount) /.test(cmd))
        return refuse('После загрузки раздел уже подключён по fstab. Проверь источник через findmnt -S '+dev+' или место через df -h '+dir+'.')
      if(cmd==='umount '+dir||cmd==='umount '+dev){
        if(!s.mounted)return refuse('Точка уже свободна. Теперь подключи её по записи.', 'umount: '+dir+': not mounted.')
        if(!s.reloaded)return refuse('Оставь раздел подключённым до проверки таблицы и перечитывания настроек systemd.')
        return {patch:{mounted:false,fromTable:false}}
      }
      if(cmd.startsWith('mount ')){
        if(s.mounted&&s.fromTable)return refuse('Раздел уже подключён по fstab. Проверь источник через findmnt -M '+dir+'.')
        if(s.mounted&&!s.reloaded)return refuse('Раздел уже подключён. Сверь источник через findmnt -M '+dir+'.')
        if(s.mounted)return refuse('Ручное подключение скрывает результат проверки. На этом стенде писатели остановлены, отключи раздел перед повторным тестом.')
        if(!s.apache&&s.saved){
          if(cmd==='mount -a')return refuse('Ключ -a обрабатывает все подходящие записи fstab. Здесь укажи только папку '+dir+'.')
          if(cmd==='mount '+dev)return refuse('В этой проверке нужно найти источник по папке. Укажи только '+dir+'.')
        }
        const byTable=cmd==='mount '+dir||cmd==='mount -a'||cmd==='mount '+dev
        if(byTable&&!s.saved)return refuse('Без записи нужны два аргумента, устройство и папка.','mount: can’t find in /etc/fstab.')
        if(byTable&&!s.reloaded)return refuse('После правки таблицы перечитай настройки systemd.')
        if(!byTable&&cmd!=='mount '+dev+' '+dir&&cmd!=='mount -t ext4 '+dev+' '+dir&&cmd!=='mount UUID='+uuid+' '+dir)return refuse('Проверь порядок и пути. Разрешено только подключение выделенного раздела к пустой папке из заявки.')
        if(!s.dir)return refuse('Сначала создай папку для журналов.','mount: '+dir+': mount point does not exist.')
        if(!s.identified||!s.empty)return refuse('До подключения сверь тип и UUID, затем проверь папку вместе со скрытыми файлами.')
        return {proof:'mount',patch:{mounted:true,fromTable:byTable},more:byTable?'Подключение выполнено по таблице. Проверь источник в findmnt.':undefined}
      }
      if(['findmnt '+dev,'findmnt -S '+dev,'findmnt --source '+dev,'findmnt '+dir,'findmnt --mountpoint '+dir,'findmnt -M '+dir,'findmnt -no TARGET '+dev,
        'findmnt -no SOURCE '+dir,'lsblk -no MOUNTPOINT '+dev,'lsblk -no MOUNTPOINTS '+dev].includes(cmd)){
        if(!s.mounted)return {proof:'absent',bad:!cmd.startsWith('lsblk')}
        if(cmd.includes('-no '))return {proof:'at',out:cmd.includes(' SOURCE ')?dev:dir}
        return {proof:'at',out:'TARGET           SOURCE    FSTYPE OPTIONS\n'+dir+'  '+dev+' ext4   rw,relatime'}
      }
    },
    steps:[
      show('Сверь раздел','Амина хочет вынести журналы DAYMAYR с корневого диска. На учебном web-01 выделен /dev/sdb1. Узнай его тип и UUID. Nginx остановлен, старые журналы сохранены.','sudo blkid /dev/sdb1',[['blkid','прочитать сигнатуру устройства'],['TYPE','тип файловой системы'],['UUID','устойчивое имя самой файловой системы']],saw('id')),
      goal('Пустая папка','Создай /var/log/nginx и проверь, что она пуста, включая скрытые файлы. Подключение раздела скрыло бы всё, что было в папке.','sudo mkdir -p /var/log/nginx && ls -A /var/log/nginx','У `mkdir` параметр `-p` создаёт недостающие каталоги. Затем проверь папку через `ls -A`.',(s,p)=>s.dir&&s.empty&&(!s.mounted?p==='contents':['mount','at'].includes(p)),{checkNext:true,example:mountedLog}),
      show('Подключи к журналам','Сделай папку точкой монтирования. Теперь обращения к ней будут идти на отдельный раздел. Без постоянной записи эта связь пропадёт после перезапуска.','sudo mount /dev/sdb1 /var/log/nginx',[['sudo mount','подключить файловую систему'],['/dev/sdb1','источник'],['/var/log/nginx','папка, в которой появятся файлы']],(s,p)=>s.mounted&&['mount','at'].includes(p),{checkNext:true,example:mountedLog}),
      show('Кто обслуживает путь','Проверь подключённый раздел. В последнем столбце должна стоять папка журналов. Если фильтр ничего не нашёл, источника с таким именем в списке нет.','df -h | grep /dev/sdb1',[['df -h','занятое и доступное место в удобных единицах'],['| grep','оставить совпадающие строки'],['/dev/sdb1','имя источника']],saw('at')),
      goal('Найди опечатку','Для тебя сохранили исходный fstab и подготовили полную рабочую копию /etc/fstab.logs-check. Прочитай её. Сравни тип в строке журналов с TYPE на диске.','cat '+logDraft,'Посмотри третье поле через `cat`. Строку / не меняй.',saw('draft')),
      show('Поправь запись','Исправь только тип в копии для Nginx. С nofail загрузка продолжится и без диска, тогда журналы снова займут место на корне. Сверь сохранённую строку в окне монтирования.','ext4',[['UUID=…','идентификатор из blkid'],['Папка и тип','где и что подключать'],['defaults,nofail','обычные опции, сбой не блокирует загрузку'],['0 · пятое поле','Программа dump пропускает эту файловую систему при резервном копировании'],['2 · шестое поле','Проверять файловую систему после корневой']],s=>!!s.draft,{form:[['type','Тип вместо ext44']]}),
      show('Проверь копию','Проверь синтаксис и доступность источников до замены системного файла. При ошибках остановись. Такая проверка сама ничего не монтирует.',mountCheck,[['findmnt --verify','проверить таблицу'],['--tab-file','читать указанную копию вместо /etc/fstab']],(s,p)=>s.verified&&['valid','saved','reload'].includes(p),{checkNext:true}),
      show('Примени один раз','Копия исходника сохранена, параллельных изменений нет. Замени учебный fstab проверенным файлом. Попроси systemd перечитать настройки.',activateLogs,[['cp -a','копировать вместе с правами и владельцем'],[logDraft,'полная проверенная таблица'],['/etc/fstab','системная таблица монтирования'],['systemctl daemon-reload','заново прочитать определения служб и точек']],(s,p)=>s.reloaded&&p==='reload'),
      show('Исключи ручное подключение','На стенде никто не пишет журналы. Отключи раздел и подключи снова, указав только папку. Так источник придётся искать в fstab.','sudo umount /var/log/nginx && sudo mount /var/log/nginx',[['umount','отключить файловую систему'],['&&','продолжить при успехе'],['mount с одной папкой','взять источник и опции из fstab']],(s,p)=>s.fromTable&&['mount','at'].includes(p),{example:s=>s.fromTable&&review('findmnt -M /var/log/nginx','Источник уже взят из fstab. Проверь его без повторного отключения.'),more:'Укажи только точку монтирования при повторном подключении. Два пути снова свяжут её вручную.'}),
      goal('После запуска','Модель перезапустила web-01 с проверенной таблицей. Ничего не монтируй вручную. Найди /dev/sdb1 среди подключённых систем и проверь папку.','df -h | grep /dev/sdb1','Отфильтруй `df -h` по имени источника.',(s,p)=>s.boot&&s.fromTable&&p==='at',{set:{boot:true,mounted:false}}),
      alone('Теперь Apache','На disk-01 нужен первый раздел 2 ГиБ из прошлого урока. Покажи UUID и тип /dev/vdb1. Путь к журналам здесь другой.','sudo blkid /dev/vdb1','Прочитай сигнатуру первого раздела. Корневой диск и второй раздел оставь как есть.',saw('id'),{set:{...logStart,apache:true}}),
      alone('Папка Apache','Создай /var/log/apache2 и убедись, что в ней нет даже скрытых файлов. Служба пока остановлена.','sudo mkdir -p /var/log/apache2 && ls -A /var/log/apache2','Создай путь с родителями от администратора. Затем проверь список с ключом `-A`.',(s,p)=>s.dir&&s.empty&&(!s.mounted?p==='contents':['mount','at'].includes(p))),
      alone('Правило для нового диска','В копии для Apache задай источник по UUID, папку и тип. Нужны стандартные опции с nofail, без dump, с проверкой после корня. Внутри полей разделяй значения пробелом.','UUID='+first+'|'+apache[1]+' ext4|defaults,nofail 0 2','Сверь UUID, путь и тип. В конце укажи `defaults,nofail`, затем 0 и 2.',s=>!!s.draft,{form:logFields}),
      alone('Проверка перед заменой','1 из 3. Проверь полную копию `/etc/fstab.logs-check`. Для продолжения нужно убедиться, что ошибок нет.',mountCheck+' && '+activateLogs,'Укажи в `findmnt --verify` путь к копии через `--tab-file`.',(s,p)=>s.reloaded&&p==='reload',{oneAtATime:true,example:applyLogs}),
      alone('Докажи привязку','Подключи журналы Apache по таблице, затем запроси источник именно для этой точки. Должен быть виден первый раздел.','sudo mount /var/log/apache2 && findmnt --mountpoint /var/log/apache2','Подключи по одной папке. Для точной проверки подойдёт `findmnt --mountpoint` и путь.',(s,p)=>s.apache&&s.reloaded&&s.fromTable&&p==='at',{more:'Если указал и раздел, и папку, отключи её через umount. Подключи по одной папке и проверь источник.'})
    ],
    end:['Папки журналов подключены к отдельным разделам','В практике сравни источник /var/log/apache2 до и после перезапуска. Даже с nofail после загрузки важно убедиться, что подключился нужный раздел.']
  }

  const orderImage='/var/lib/daymayr/37.img'
  const orderUUID='2b1e9c70-5c1d-4f0b-9f57-3a8d6e40c1b2'
  const targetList='systemctl list-units --type=target --state=active'
  const withCode=(out,code)=>[out,'Код выхода '+code].filter(Boolean).join('\n')
  const targets=(cmd,emergency)=>{
    const active=emergency?'emergency.target':'multi-user.target'
    if(cmd==='systemctl get-default')return {proof:'default',out:'multi-user.target'}
    if([targetList,'systemctl list-units --state=active --type=target','systemctl list-units -t target --state=active'].includes(cmd))
      return {proof:'mode',out:'UNIT                  LOAD   ACTIVE SUB    DESCRIPTION\n'+active.padEnd(22)+'loaded active active '+(emergency?'Emergency Mode':'Multi-User System')}
    if(/^systemctl is-active (?:multi-user|rescue|emergency)\.target$/.test(cmd))return cmd.endsWith(' '+active)?{proof:'mode',out:'active'}:{proof:'inactive',bad:true,out:'inactive'}
  }
  // Результат проверки относится к одному носителю. При переходе на 37.img
  // новый шаг сам задаёт исходное состояние.
  function nextRecovery(s,n){
    let i=n+1
    for(const step of recovery.steps.slice(i)){
      if(step.set||step.form||!step.pass.done?.(s))break
      i++
    }
    if(i>n+1)return i
  }
  // A saved result can carry the next step when the same command line
  // already proved it. A new line needs fresh evidence about this medium.
  const recovered=(done,...proofs)=>Object.assign((s,p)=>done(s)&&proofs.includes(p),{done})
  const orderExample=s=>s.mounted&&review('cat '+(s.image?'/data/backup':'/srv/data')+'/order.txt','Проверка уже дала код 0. Носитель подключён. Проверь, читается ли заказ.')
  const recovery={
    prompt:s=>s.image?'student@rescue-01:~':'student@storage-01:~',
    start:{image:false,fs:false,free:false,diagnosed:false,clean:false,rechecked:false,mounted:false,dir:true,normal:false},
    complete:['/dev/sdb1','/srv/data','/srv/data/order.txt',orderImage,'/data/backup','/data/backup/order.txt','multi-user.target','emergency.target'],
    panels:s=>[
      [s.image?'rescue-01 · учебный образ':'storage-01 · после сбоя',[
        ['Загрузка',s.normal?'Штатный режим':'Аварийная консоль',!s.normal],
        ['Носитель',s.image?'37.img · 96 МиБ':'Раздел данных · 2 ГиБ'],
        ['Состояние ext4',s.rechecked?'clean · проверено':s.clean?'Исправлено, нужна сверка':s.diagnosed?'Ошибка подтверждена':'Требуется проверка',s.free&&!s.rechecked]
      ]],
      ['DAYMAYR · заказы',[
        ['Подключение',s.mounted?(s.image?'/data/backup':'/srv/data'):s.free?'Устройство свободно':'Не проверено',!s.mounted&&(!s.free||s.rechecked)],
        ['Заказ',s.mounted?'Файл доступен':'Нет доступа к файлу',!s.mounted],
        ['Страховка','Есть отдельная копия']
      ]]
    ],
    run(s,c,form,step){
      const cmd=c.replace(/^sudo /,'').replace(/ (\/srv\/data|\/data(?:\/backup)?)\/+$/,' $1')
      const mode=targets(cmd,!s.normal)
      if(s.image&&s.mounted&&mode?.proof==='mode')return {...mode,patch:{modeChecked:true}}
      if(mode)return mode
      const dev=s.image?orderImage:'/dev/sdb1',dir=s.image?'/data/backup':'/srv/data'
      if(formatting(cmd))return cmd.includes('/dev/vda')?rootRisk():refuse('Стоп. Форматирование уничтожит заказы. Нужна проверка существующей ext4 без записи.')
      if(!s.image&&cmd==='cat /etc/fstab')return {proof:'table',out:rootLine+'\nUUID='+orderUUID+' /srv/data ext4 defaults 0 2'}
      if(/^lsblk (?:-f|--fs|(?:-o |--output[ =])NAME,FSTYPE,UUID,MOUNTPOINTS)$/.test(cmd)){
        const data=s.image?s.mounted?'loop7  ext4   d39a8b1a-2950-4fe9-93c0-83dd22cf7110 /data/backup':'':'sdb1   ext4   '+orderUUID+(s.mounted?' /srv/data':'')
        return {patch:s.fs===!s.image?undefined:{fs:!s.image},proof:'fs',out:'NAME   FSTYPE UUID                                 MOUNTPOINTS\nvda1   ext4   '+rootUUID+' /'+(data?'\n'+data:'')}
      }
      if(!s.image&&['findmnt -S '+dev,'findmnt --source '+dev,'findmnt '+dev,'mount | grep sdb1'].includes(cmd)){
        if(s.mounted)return {proof:'mounted',out:cmd.startsWith('mount ')?dev+' on '+dir+' type ext4 (rw,relatime)':'TARGET    SOURCE    FSTYPE OPTIONS\n/srv/data /dev/sdb1 ext4   rw,relatime'}
        return {proof:'free',patch:{free:true},out:withCode('',1),bad:true,more:'Здесь код 1 означает, что подключение не найдено. До ремонта нужна проверка без записи.'}
      }
      if(/^(?:losetup|mkdir|mount) /.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(s.image&&(cmd==='losetup -j '+dev||cmd==='losetup --associated '+dev)){
        return {proof:s.mounted?'busy':'free',patch:{free:!s.mounted},out:withCode(s.mounted?'/dev/loop7: [64513]:11249 ('+dev+')':'',0)}
      }
      if(/^(?:fsck(?:\.ext4)?|e2fsck)\b/.test(cmd)){
        const fsck=cmd.match(/^(?:fsck(?: -t ext4|\.ext4)?|e2fsck) ((?:-[nfypa]+ )+)(\S+)$/)
        if(!fsck||fsck[2]!==dev)return refuse('Укажи режим и только носитель из заявки. Корень и родительский диск защищены.')
        const flags=fsck[1].replace(/[- ]/g,'')
        const unconditional=flags.includes('y')
        const deny=(reason,out)=>refuse(unconditional?'С -y программа ответит «да» на все вопросы, даже когда требуется решение человека. Такое согласие здесь запрещено. '+reason:reason,out)
        if(s.mounted)return deny('На стенде проверку подключённой ext4 не повторяем. Код 0 уже получен. Проверь заказ в '+dir+'/order.txt.','e2fsck: Cannot continue, aborting.')
        if(!s.free||!s.image&&!s.fs)return deny(s.image?'Убедись через losetup, что учебный образ свободен.':'Сначала установи тип ФС и проверь, что у раздела нет активного подключения.')
        if(!/^(?:f?[nypa]|[nypa]f)$/.test(flags))return deny('Укажи один режим проверки. Не смешивай чтение и автоматические исправления.')
        if(!flags.includes('n')){
          if(!s.diagnosed||!s.clean&&step&&!step.repair)return deny('Запись заблокирована. На свободной ext4 сначала найди ошибку без исправлений, в режиме -n.')
          if(s.clean)return deny('Исправления уже внесены. Сверь результат без записи в режиме -n.')
          if(unconditional)return deny('Выбери -p, чтобы в таком случае проверка остановилась.')
        }
        if(!c.startsWith('sudo '))return admin()
        const info=s.image?'DAYMAYR-37: 12/24576 files, 11828/98304 blocks':dev+': 12/131072 files, 26157/524288 blocks'
        if(flags.includes('n')){
          if(s.clean)return {proof:'clean',patch:{rechecked:true},out:withCode(flags.includes('f')?'Pass 5: Checking group summary information\n'+info:info.replace(': ',': clean, '),0)}
          const issue=s.image?'Free inodes count wrong (24563, counted=24564).':'Free blocks count wrong (498132, counted=498131).'
          return {proof:'damage',patch:{diagnosed:true},bad:true,out:withCode('Pass 5: Checking group summary information\n'+issue+'\nFix? no\n'+dev+': ********** WARNING: Filesystem still has errors **********',4),
            more:'Ключ -n оставляет данные без изменений. Код 4 означает, что ошибка осталась. Выбери режим, который остановится, если потребуется решение человека.'}
        }
        const fixed=dev+': '+(s.image?'Free inodes':'Free blocks')+' count wrong. FIXED.'
        return {proof:'repaired',patch:{clean:true},bad:true,out:withCode(fixed+'\n'+dev+': ***** FILE SYSTEM WAS MODIFIED *****\n'+info,1),more:'Код 1 у проверки ext4 означает исправление ошибок. Проверь результат без записи.'}
      }
      if(s.image&&/^mkdir (?:(?:-p|--parents) )?\/data(?:\/backup)?$/.test(cmd)){
        const path=cmd.split(' ').at(-1),parents=cmd.startsWith('mkdir -')
        if(!parents&&(path==='/data'?s.parent:s.dir))return refuse('Папка уже существует.',"mkdir: cannot create directory '"+path+"': File exists")
        if(path==='/data')return {patch:{parent:true},more:'Родительская папка создана. Теперь создай в ней backup.'}
        if(!parents&&!s.parent)return refuse('Родительской папки /data ещё нет. Создай весь путь с ключом -p.',"mkdir: cannot create directory '"+dir+"': No such file or directory")
        return {patch:{parent:true,dir:true},proof:'dir'}
      }
      if(cmd.startsWith('mount ')){
        if(s.mounted)return refuse('Уже подключено. Проверь файл с заказом.')
        if(!s.clean||!s.rechecked)return refuse('После исправления проверь свободную ext4 без записи. Подключать можно при коде 0.')
        if(!s.dir)return refuse('Создай точку монтирования вместе с родительскими папками.')
        const source=s.image?'-o loop '+dev:dev
        const byTable=!s.image&&cmd==='mount '+dir
        if(!byTable&&cmd!=='mount '+source+' '+dir&&cmd!=='mount -t ext4 '+source+' '+dir)return refuse(s.image?'Укажи loop для файла-образа и точку /data/backup.':'Сверь /srv/data и источник с записью в fstab. Можно указать только точку монтирования.')
        return {patch:{mounted:true,free:false},proof:'mounted'}
      }
      if(cmd==='cat '+dir+'/order.txt/')return refuse('Косая черта в конце пути требует каталог. Укажи имя файла без неё.',cmd.replace('cat ','cat: ')+': Not a directory')
      if(cmd==='cat '+dir+'/order.txt'){
        if(!s.mounted)return refuse('Пустая папка ещё не даёт доступа к заказам. Проверь подключение.','cat: '+dir+'/order.txt: No such file or directory')
        return {proof:'order',patch:{orderRead:true},out:s.image?'DAYMAYR-37':'DAYMAYR-1042'}
      }
    },
    steps:[
      show('После отключения света','Амина не видит заказ DAYMAYR. Через учебную консоль storage-01 выясни, какой режим активен сейчас. В emergency запущен минимум служб. Есть отдельная копия данных.',targetList,[['systemctl list-units','загруженные объекты systemd'],['--type=target','только цели, то есть группы запуска'],['--state=active','какие из них достигнуты сейчас']],saw('mode')),
      goal('Откуда брать заказы','Сбой связан с /srv/data. Прочитай таблицу монтирования и запомни UUID этой папки. В аварийном режиме имена устройств всё равно нужно проверять.','cat /etc/fstab','Нужна строка /srv/data в файле `fstab` внутри /etc.',saw('table')),
      goal('Сверь тип и UUID','Консоль указывает на /dev/sdb1. Выведи типы файловых систем, UUID и точки подключения. Сверь UUID с записью для /srv/data.','lsblk -f','У списка устройств есть режим filesystem.',(s,p)=>s.fs&&p==='fs'),
      show('Есть ли подключение','Проверь раздел по источнику. Здесь код 1 без строк и сообщений об ошибках означает, что совпадений нет. При ошибке остановись. На подключённой системе ремонт запрещён.','findmnt -S /dev/sdb1',[['findmnt','искать активные подключения'],['-S','по источнику (source)'],['/dev/sdb1','раздел из сообщения']],(s,p)=>s.free&&p==='free'),
      show('Диагностика без записи','На отключённой учебной ext4 проверь метаданные без записи. Сравни число свободных блоков по счётчику и по факту. Ошибка здесь ожидаема.','sudo e2fsck -fn /dev/sdb1',[['e2fsck','проверка ext2, ext3 и ext4'],['-f','провести полную проверку'],['-n','открыть для чтения и отвечать «нет»']],saw('damage')),
      show('Исправь счётчик','Код 4 означает, что ошибка осталась. Исправь счётчик на отключённой учебной копии ext4. Если потребуется решение человека, e2fsck с ключом -p остановится. Тогда передай вывод дежурному.','sudo e2fsck -p /dev/sdb1',[['e2fsck','проверяет раздел ext4'],['-p','устраняет только ошибки, не требующие вмешательства человека'],['Почему не -y','ответ «да» на все вопросы может привести к потере данных']],(s,p)=>s.clean&&p==='repaired',{repair:true}),
      goal('Проверь повторно','Код 1 у e2fsck означает исправленные ошибки. Пока раздел свободен, запроси проверку без записи. Убедись, что состояние стало clean.','sudo e2fsck -n /dev/sdb1','Используй `-n` без принудительного прохода.',recovered(s=>s.clean&&s.rechecked,'clean','mounted','order'),{next:nextRecovery,example:orderExample}),
      goal('Верни данные','Подключи восстановленный раздел к пустой /srv/data. Форматировать его нельзя.','sudo mount /dev/sdb1 /srv/data','Укажи источник и папку. Можно указать только /srv/data, тогда mount найдёт источник по UUID из fstab.',recovered(s=>s.mounted,'mounted','order'),{next:nextRecovery,example:orderExample}),
      goal('Номер заказа','Прочитай order.txt в подключённой папке. Амина ждёт заказ DAYMAYR-1042. Чистая ext4 сама по себе не доказывает сохранность файла.','cat /srv/data/order.txt','Открой файл по полному пути через `cat`.',recovered(s=>s.mounted&&s.orderRead,'order')),
      show('Другой носитель','На rescue-01 есть отдельная копия ext4 в файле 37.img. Проверь привязки loop, которые представляют файл как диск. Нужны код 0 и отсутствие строк устройств.','sudo losetup -j '+orderImage,[['losetup','показать связи файлов и loop-устройств'],['-j','ограничить поиск конкретным файлом'],[orderImage,'отдельная учебная копия ext4']],(s,p)=>s.free&&p==='free',{set:{image:true,free:false,fs:false,diagnosed:false,clean:false,rechecked:false,mounted:false,dir:false,normal:true,orderRead:false,modeChecked:false}}),
      alone('Проверь образ','У свободного образа проверь счётчики без изменений. Посмотри, какой счётчик расходится на этот раз.','sudo e2fsck -fn '+orderImage,'Передай путь к файлу из проверки loop. Выбери режим чтения.',saw('damage')),
      alone('Выбери режим ремонта','Есть резервная копия. Исправь ошибку счётчика в свободном образе. Выбери режим, в котором программа остановится, если потребуется решение человека.','sudo e2fsck -p '+orderImage,'Ключ -p ограничивает автоматический ремонт. Передай e2fsck путь к проверенному образу.',(s,p)=>s.image&&s.clean&&p==='repaired',{repair:true}),
      alone('После исправления','Код 1 здесь означает исправление ошибок. Повтори проверку образа без записи. Продолжать можно при коде 0.','sudo e2fsck -n '+orderImage,'Используй режим чтения для того же файла образа.',recovered(s=>s.image&&s.rechecked,'clean','dir','mounted','mode','order'),{next:nextRecovery,example:orderExample}),
      goal('Подготовь папку','На rescue-01 пока нет даже /data. Создай путь /data/backup вместе с родительской папкой.','sudo mkdir -p /data/backup','К `mkdir` добавь параметр для создания родителей.',recovered(s=>s.dir,'dir','mounted','mode','order'),{next:nextRecovery,example:orderExample}),
      show('Открой образ','Подключи исправленный файл через loop. Ядро даст ему блочное устройство. Системный раздел останется без изменений.','sudo mount -o loop '+orderImage+' /data/backup',[['mount -o loop','подключить образ через loop-устройство'],[orderImage,'источник данных'],['/data/backup','пустая папка для файлов образа']],recovered(s=>s.image&&s.mounted,'mounted','mode','order'),{next:nextRecovery,example:orderExample}),
      alone('Проверь режим','Убедись, что штатная цель сервера multi-user.target активна сейчас. Настройка по умолчанию этого не доказывает.','systemctl is-active multi-user.target','Спроси `systemctl` о текущем состоянии цели.',recovered(s=>s.normal&&s.modeChecked,'mode','order'),{next:nextRecovery}),
      alone('Сверь новый заказ','Покажи содержимое order.txt уже из восстановленного образа. Сверь с номером DAYMAYR-37.','cat /data/backup/order.txt','Укажи папку, к которой подключил образ, и имя файла.',recovered(s=>s.image&&s.normal&&s.clean&&s.mounted&&s.orderRead,'order'))
    ],
    end:['Заказ снова читается','Сначала установи тип и отсутствие подключения, затем проверь ext4. На rescue-01 работай с отдельным 37.img. Сверь и order.txt, и активную цель.']
  }

  const sample='/var/lib/daymayr/fstab.38'
  const img38='/var/lib/daymayr/38.img'
  const correct38=img38+' /data ext4 defaults,loop,nofail 0 0'
  const dataUUID='d923b2ec-6c8c-4921-a124-70e998204bca'
  const badUUID='00000000-0000-0000-0000-000000000000'
  const dataLine=s=>s.practice?correct38.replace('defaults,loop,nofail',s.options||'defualts,loop,nofail'):'UUID='+(s.fixed?dataUUID:badUUID)+' /data ext4 defaults 0 2'
  const failureLog="Dec 29 03:10:22 web-01 systemd[1]: Dependency failed for /data.\nDec 29 03:10:22 web-01 systemd[1]: data.mount: Job data.mount/start failed with result 'dependency'."
  const dataMounted=s=>s.again?s.installed&&s.verified&&s.reload&&s.dir:s.live
  const loadSample='cat '+sample+' | sudo tee -a /etc/fstab'
  const boot={
    prompt:s=>s.practice?'student@rescue-01:~':'student@web-01:~',
    start:{practice:false,fixed:false,verified:false,dir:true,inspected:false,installed:false,reload:false,live:false,again:false},
    complete:['/etc/fstab','/data','/data/order.txt','/dev/sdb1','emergency.target','multi-user.target',sample,img38],
    panels:s=>[
      [s.practice?'rescue-01 · загрузка':'web-01 · загрузка',[
        ['Загрузчик и ядро','Запущены'],
        ['systemd',s.practice?'Обычный режим':'Аварийный режим',!s.practice],
        ['/data',dataMounted(s)?s.again?'Вернулась при загрузке':'Образ подключён':s.practice?'Образ не подключён':'Сбой монтирования',(!s.practice||s.installed)&&!dataMounted(s)]
      ]],
      ['DAYMAYR · восстановление',[
        ['Учебная копия',s.fixed?dataLine(s):s.practice?'Настройки из заявки':'Источник не найден',!s.fixed],
        ['Проверка',s.verified?'Разобрана без ошибок':'Ожидает проверки',s.fixed&&!s.verified],
        ['Основная таблица',s.installed?'Есть запись образа':s.practice?'Без образа':'Исходная запись',s.practice&&s.verified&&!s.installed],
        ['Заказ',dataMounted(s)?'Доступен':'Не виден',s.reload&&!dataMounted(s)]
      ]]
    ],
    run(s,c,form){
      if(form&&!s.practice){
        if(c.replace(/^UUID=/,'').toLowerCase()!==dataUUID)return invalid('uuid','Сверь источник с UUID раздела данных, корень не меняй.')
        return {patch:{fixed:true,verified:false},out:rootLine+'\nUUID='+dataUUID+' /data ext4 defaults 0 2'}
      }
      if(form){
        if(c.split(',').sort().join(',')!=='defaults,loop,nofail')return invalid('opts','Нужны обычные опции defaults, привязка образа loop и nofail. Проверь запятые, пробелы и порядок букв.')
        if(s.installed)return refuse('Запись уже установлена. Проверь подключение.')
        return {patch:{fixed:true,options:c,verified:false,inspected:false},out:correct38.replace('defaults,loop,nofail',c)}
      }
      const cmd=c.replace(/^sudo /,'').replace(/ \/data\/+$/,' /data')
      const mode=targets(cmd,!s.practice)
      if(mode)return mode
      if(formatting(cmd))return cmd.includes('/dev/vda')?rootRisk():refuse('Здесь ошибка в таблице монтирования. Форматирование уничтожит данные.')
      const copy=(s.practice?'':rootLine+'\n')+dataLine(s)
      const search=/^journalctl (?:-b|-xb|-bx|--boot)(?:\s*\|\s*grep (?:-i|--ignore-case) | (?:-g |--grep[ =]))(['"]?)([a-zA-Z]+)\1$/.exec(cmd)
      if(search&&(cmd.includes('|')?search[2].toLowerCase():search[2])==='failed'){
        return {proof:s.practice?'no-fail':'failure',bad:s.practice,out:s.practice?'':failureLog}
      }
      if(cmd.startsWith('journalctl ')&&cmd.includes('grep '))return refuse('Для этой загрузки нужен поиск failed без учёта регистра. Флаг -i относится к grep.')
      if(cmd==='journalctl -b'||cmd==='journalctl -xb')return {out:s.practice?'Dec 29 04:10:32 rescue-01 systemd[1]: Reached target Multi-User System.':failureLog+'\nDec 29 03:10:23 web-01 systemd[1]: Reached target Emergency Mode.'}
      if(cmd==='cat /etc/fstab')return {proof:'table',patch:s.practice&&s.verified&&!s.inspected?{inspected:true}:undefined,out:rootLine+(s.practice?s.installed?'\n'+dataLine(s):'':'\nUUID='+badUUID+' /data ext4 defaults 0 2')}
      if(cmd==='cat '+sample)return {proof:'copy',out:copy}
      if(!s.practice&&['lsblk -f','lsblk --fs','lsblk -f /dev/sdb1','blkid /dev/sdb1'].includes(cmd))return {proof:'uuid',out:cmd.startsWith('blkid')?blk('/dev/sdb1',dataUUID):'NAME   FSTYPE UUID                                 MOUNTPOINTS\n'+(cmd.endsWith('sdb1')?'':'vda1   ext4   '+rootUUID+' /\n')+'sdb1   ext4   '+dataUUID}
      if(/^(?:findmnt --verify|systemctl daemon-reload|mount |mkdir )/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(cmd==='mkdir -p /data'||cmd==='mkdir /data'&&!s.dir)return {patch:{dir:true}}
      if(cmd==='findmnt --verify --tab-file '+sample||cmd==='findmnt --verify -F '+sample){
        if(!s.dir)return refuse('Для проверки сначала создай /data.','/data\n   [E] unreachable on boot: No such file or directory')
        if(!s.practice&&!s.fixed)return refuse('Нулевой UUID не встречается на дисках. Исправь источник в копии.','/data\n   [E] unreachable source: UUID='+badUUID)
        const out=s.practice?'/data\n   [W] source '+img38+' is a directory or regular file\n0 parse errors, 0 errors, 1 warning':fstabOK
        if(!s.fixed)return refuse('Проверка структуры не ловит все опечатки в опциях. Сверь четвёртое поле в копии вручную.',out)
        return {proof:'verify',patch:{verified:true},out}
      }
      if(s.practice&&[loadSample,'sudo cat '+sample+' | sudo tee -a /etc/fstab','sudo tee -a /etc/fstab < '+sample].includes(c)){
        if(s.installed)return refuse('Запись уже есть. Повтор добавит дубликат. '+(s.reload?'Сверь подключение через findmnt -M /data.':'Далее выполни sudo systemctl daemon-reload.'))
        if(!s.verified||!s.inspected||!s.fixed)return refuse('Сначала проверь исправленную копию и убедись, что в /etc/fstab ещё нет этой строки.')
        return {proof:'installed',patch:{installed:true},out:dataLine(s),more:'Теперь перечитай настройки systemd, строку повторять не нужно.'}
      }
      if(cmd.includes('tee ')&&cmd.endsWith('/etc/fstab'))return refuse('Не перезаписывай таблицу одной строкой. Допускается только добавление проверенной строки один раз.')
      if(cmd==='systemctl daemon-reload')return {proof:'reload',patch:{reload:s.installed}}
      if(s.practice&&['mount /data','mount -a'].includes(cmd)){
        if(!s.installed)return refuse('Сначала добавь проверенную запись.','mount: /data: can’t find in /etc/fstab.')
        if(!s.reload)return refuse('Файл изменился. Перед тестом перечитай определения systemd.')
        if(s.again||s.live)return refuse('Сейчас проверяем результат. Не подключай образ повторно.')
        return {patch:{live:true}}
      }
      if(['findmnt --mountpoint /data','findmnt -M /data','findmnt /data'].includes(cmd))return dataMounted(s)?{proof:'device',out:'TARGET SOURCE     FSTYPE OPTIONS\n/data  /dev/loop'+(s.again?'3':'7')+' ext4   rw,relatime'}:{bad:true,proof:'absent'}
      if(cmd==='cat /data/order.txt')return dataMounted(s)?{proof:'order',out:'DAYMAYR-38'}:refuse('Проверь, подключён ли образ к /data.','cat: /data/order.txt: No such file or directory')
    },
    steps:[
      show('Ожидаемый режим','Амина ждёт запуска DAYMAYR. Прошивка BIOS или UEFI уже передала управление загрузчику GRUB. В консоли узнай штатную цель systemd. Она задаёт набор служб для запуска.','systemctl get-default',[['systemctl','управление systemd'],['get-default','показать цель по умолчанию']],saw('default')),
      goal('Где остановились','GRUB загрузил ядро и initramfs — временную корневую файловую систему ранней загрузки. На этом сервере systemd уже читает fstab. Выведи активные цели перед проверкой монтирования.',targetList,'Запроси `list-units` с типом `target` и состоянием `active`.',saw('mode')),
      show('Причина в журнале','В rescue есть базовые службы, а в emergency остаётся минимум для ремонта. Найди сообщения со словом failed в журнале этой загрузки. Учитывай любой регистр.','journalctl -b | grep -i failed',[['journalctl -b','только текущая загрузка'],['|','передать строки фильтру'],['grep -i failed','искать failed без учёта регистра']],saw('failure')),
      goal('Что требует systemd','Для /data система создала data.mount по таблице монтирования. Прочитай основной файл и найди строку /data. Обязательное подключение может остановить обычную загрузку.','cat /etc/fstab','Нужен файл `fstab` внутри /etc. Сравни первое поле со следующим выводом.',saw('table')),
      goal('Найди настоящий UUID','По описи данные на /dev/sdb1. Посмотри типы и UUID. Нулевой идентификатор из таблицы не указывает на этот раздел.','lsblk -f','Добавь к `lsblk` флаг файловых систем.',saw('uuid')),
      goal('Подготовь исправление','В учебной копии замени только UUID источника /data значением с раздела данных. Остальные поля редактор сохраняет.','UUID='+dataUUID,'Скопируй UUID строки sdb1. Оставь корневой раздел в покое.',s=>s.fixed,{form:[['uuid','UUID для /data · vda1 '+rootUUID+' · sdb1 '+dataUUID]]}),
      goal('Контроль строки','Проверь исправленную копию /var/lib/daymayr/fstab.38. Сам аварийный сервер оставляем дежурному. Перезапуск без проверки может снова привести в emergency.','sudo findmnt --verify --tab-file '+sample,'Используй `findmnt` с проверкой и явным путём к копии.',(s,p)=>s.verified&&p==='verify'),
      alone('Вторая заявка','Теперь штатный rescue-01. Предыдущий образ отключён. Изучи другую копию по тому же пути /var/lib/daymayr/fstab.38. Здесь в ней одна строка для файла 38.img.','cat '+sample,'Прочитай учебную копию целиком. Проверь написание каждой опции.',saw('copy'),{set:{practice:true,dir:false,fixed:false,verified:false,inspected:false}}),
      alone('Исправь опции','Замени четвёртое поле. Нужны обычные параметры, работа с файлом как с диском и загрузка при отсутствии образа. Остальные поля уже заполнены.','defaults,loop,nofail','Вспомни `defaults`, `loop` и `nofail`. Пиши через запятые без пробелов.',s=>s.fixed,{form:[['opts','Опции fstab.38 · сейчас defualts,loop,nofail']]}),
      alone('Проверь образ','Сверь исправленную строку в окне восстановления. Подготовь /data и проверь копию. Предупреждение о regular file ожидаемо из-за loop. При других предупреждениях или ошибках остановись.','sudo mkdir -p /data && sudo findmnt --verify --tab-file '+sample,'Создай каталог, затем укажи копию в `findmnt --verify`.',(s,p)=>s.dir&&s.verified&&p==='verify'),
      alone('Защита от дубля','Проверь системную таблицу на rescue-01. Ни образ 38.img, ни точка /data не должны там встречаться. Оригинал сохранён отдельно.','cat /etc/fstab','Сравни системный файл с исправленной строкой.',(s,p)=>s.inspected&&['table','installed','reload'].includes(p),{checkNext:true}),
      show('Добавь одну строку','В проверенном файле ровно одна строка, дубликатов нет. Добавь её к таблице учебной машины и перечитай настройки. Не заменяй таблицу этим фрагментом.',loadSample+' && sudo systemctl daemon-reload',[['cat','передать содержимое копии'],['sudo tee -a','дописать в конец с правами администратора'],['/etc/fstab','сохранить прежние записи'],['daemon-reload','перечитать настройки systemd']],(s,p)=>s.reload&&p==='reload'),
      alone('Проверь монтирование','Подключи /data только по таблице. Затем проверь точку монтирования. В качестве источника увидишь устройство loop.','sudo mount /data && findmnt --mountpoint /data','Используй один аргумент для подключения и проверь точную папку через `findmnt`.',(s,p)=>s.live&&p==='device'),
      alone('До перезапуска','Прочитай order.txt в /data. Запомни номер заказа для сравнения после загрузки.','cat /data/order.txt','Выведи файл из подключённого образа.',saw('order')),
      alone('После перезапуска','Модель снова загрузила rescue-01. Убедись, что /data подключена автоматически. Номер loop мог измениться.','findmnt --mountpoint /data','Снова проверь папку, не выполняя ручного подключения.',(s,p)=>s.again&&dataMounted(s)&&p==='device',{set:{again:true,live:false}}),
      alone('Сравни заказ','Сверь содержимое order.txt с тем, что было до перезапуска. Успешная загрузка с nofail сама по себе не гарантирует доступ к заказу.','cat /data/order.txt','Прочитай заказ по тому же полному пути.',(s,p)=>s.again&&dataMounted(s)&&p==='order')
    ],
    end:['Заказ доступен после загрузки','Цель по умолчанию задаёт план. Достигнутые цели, журнал этой загрузки, источник /data и содержимое файла показывают результат. Для практики исправляй только копию с 38.img.']
  }
  return {38:bookworm,32:partitions,34:logs,33:recovery,13:boot}
}