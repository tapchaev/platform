export default function chapter04(){
  const show=(name,text,cmd,parts,pass,more)=>({name,text,cmd,parts,pass,help:'show',...(more?{more}:{})})
  const goal=(name,text,cmd,hint,pass,more)=>({name,text,cmd,hint,pass,help:'goal',...(more?{more}:{})})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=(...keys)=>(s,p)=>keys.includes(p)
  const web='student@web-01:~'
  const admin={error:'Для этой операции нужны права администратора. Поставь `sudo` перед командой.'}
  const syntaxOK='nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'
  const syntax=/^nginx (?:-t(?: -c \/etc\/nginx\/nginx\.conf)?|-c \/etc\/nginx\/nginx\.conf -t)$/
  const home='http://127.0.0.1/'
  function status(unit,live,enabled=true){
    const custom=unit==='learning'
    const title=custom?'DAYMAYR training':unit==='nginx'?'A high performance web server and a reverse proxy server':'Lighttpd Daemon'
    return (live?'● ':'○ ')+unit+'.service - '+title+
      '\n   Loaded: loaded ('+(custom?'/etc':'/lib')+'/systemd/system/'+unit+'.service; '+(enabled?'enabled':'disabled')+')'+
      '\n   Active: '+(live?'active (running)':'inactive (dead)')
  }
  function http(c,port,body,server='nginx'){
    const match=c.match(/^curl(?: (-I|-sI|-Is|--head|-s|-sS))? (?:http:\/\/)?(localhost|127\.0\.0\.1)(?::(80|8080|8081))?\/?$/)
    if(!match)return
    const asked=Number(match[3]||80)
    if(port!==asked)return {bad:true,proof:'refused',out:'curl: (7) Failed to connect to '+match[2]+' port '+asked+': Connection refused'}
    if(/I|head/.test(match[1]))return {out:'HTTP/1.1 200 OK\nServer: '+server+'\nContent-Type: text/html',proof:'head:'+port}
    return {out:body,proof:'page:'+port}
  }

  const schoolPage=(c,live)=>http(c,live?8080:0,'<h1>DAYMAYR · Школа продавцов</h1>','SimpleHTTP/0.6 Python/3.12.3')

  // Два разных образа. Каталог apt и состояния dpkg на них независимы.
  const exim=['exim4','exim4-base','exim4-config','exim4-daemon-light']
  const catalog={
    nginx:['1.22.1-9','httpd','small, powerful, scalable web/proxy server'],
    lighttpd:['1.4.69-1','httpd','fast webserver with minimal memory footprint'],
    nano:['7.2-1','editors','small, friendly text editor inspired by Pico'],
    atop:['2.8.1-1','admin','Monitor for system resources and process activity'],
    htop:['3.3.0-4build1','utils','interactive processes viewer'],
    mc:['3:4.8.30-1build2','utils','Midnight Commander - a powerful file manager'],
    ...Object.fromEntries(exim.map((pkg,i)=>[pkg,['4.97-4ubuntu4','mail',['metapackage to ease Exim MTA installation','support files for all Exim MTA packages','configuration for the Exim MTA','lightweight Exim MTA daemon'][i]]]))
  }
  const version=(s,n)=>s.ubuntu&&n==='nginx'?'1.24.0-2ubuntu7':catalog[n][0]
  const arch=n=>['exim4','exim4-config'].includes(n)?'all':'amd64'
  const installed=(s,n)=>s.pkgs[n]==='ii'
  const clearMail=s=>exim.every(n=>!s.pkgs[n])
  const componentsOnly=s=>!s.pkgs.exim4&&exim.slice(1).every(n=>installed(s,n))
  const aptRow=(s,n)=>n+'/'+(s.ubuntu?'noble':'bookworm')+',now '+version(s,n)+' '+arch(n)+' [installed]'
  const dpkgRow=(s,n)=>s.pkgs[n]+'  '+n+'  '+version(s,n)+'  '+arch(n)+'  '+catalog[n][2]
  const inventory=s=>Object.keys(s.pkgs).sort().filter(n=>installed(s,n)).map(n=>aptRow(s,n)).join('\n')
  const tzdataUpdate='2024a-0+deb12u1'
  const completeList=s=>s.fresh&&s.upgraded&&installed(s,'lighttpd')&&installed(s,'atop')&&!s.pkgs.nano&&s.report===inventory(s)
  function packageChanges(s){
    if(s.report===null)return 'не сохранён'
    const saved=s.report.split('\n').filter(Boolean).map(row=>row.split('/')[0])
    const extra=saved.filter(name=>!installed(s,name))
    const missing=Object.keys(s.pkgs).filter(name=>installed(s,name)&&!saved.includes(name))
    return [extra.length?'лишние записи — '+extra.join(', '):'',missing.length?'нет '+missing.join(', '):''].filter(Boolean).join('\n')||'совпадает с пакетами'
  }
  function packages(s,line){
    const root=line.startsWith('sudo '), c=line.replace(/^sudo /,'')
    const names=Object.keys(s.pkgs)
    if(c==='apt list --upgradable'){
      if(!s.fresh)return {error:'Сначала обнови индекс пакетов. Пока неизвестно, для каких программ есть новые версии.'}
      return {out:'Listing... Done'+(s.upgraded?'':'\ntzdata/bookworm '+tzdataUpdate+' all [upgradable from: 2023c-5+deb12u1]'),
        more:s.upgraded?'Доступных обновлений нет.':'Для tzdata доступна новая версия. Просмотр списка оставил прежнюю версию на месте.'}
    }
    if(c==='apt list --installed')return {out:'Listing... Done\n'+inventory(s),proof:'apt:all',
      more:s.ubuntu?'Здесь показаны установленные пакеты заявки. Остатки настроек со статусом rc видны в списке dpkg.':undefined}
    const match=c.match(/^(apt|apt-cache) show (?:'([\w-]+)'|"([\w-]+)"|([\w-]+))$/)
    if(match){
      const n=match[2]||match[3]||match[4]
      if(!names.includes(n))return
      if(!s.fresh)return {error:'Обнови местный индекс, иначе apt не видит весь каталог.',out:'E: No packages found'}
      return {out:'Package: '+n+'\nVersion: '+version(s,n)+'\nSection: '+catalog[n][1]+'\nDescription: '+catalog[n][2],proof:'show:'+n}
    }
    const query=c.match(/^(?:dpkg(?:-query)? (?:-l|--list)|apt list --installed)(?: (['"]?)([\w-]+\*?)\1| *\| *(?:sudo )?grep (?:-i |-F )?(['"]?)([\w-]+)\3)$/)
    if(query){
      const apt=c.startsWith('apt'), key=query[2]||query[4], family=key==='exim4*'||query[4]==='exim4'
      if(!names.includes(key)&&!(s.ubuntu&&family))return
      if(query[2]==='exim4*'&&!query[1])return {error:'Защити звёздочку кавычками, чтобы шаблон получила программа просмотра пакетов.'}
      const rows=names.filter(n=>(family?exim.includes(n):query[4]?n.includes(key):n===key)&&(apt?installed(s,n):s.pkgs[n]))
      const proof=(apt?'apt:':'dpkg:')+(family?'mail':key)
      const more=!apt&&!family&&exim.includes(key)?
        'Проверено одно имя. У компонентов Exim4 свои имена. Передай весь список dpkg в `grep` или запроси семейство по шаблону `\'exim4*\'`.':undefined
      if(!rows.length&&!query[4]&&!apt)return {out:'dpkg-query: no packages found matching '+key,proof,bad:true,more}
      const patch=!apt&&family&&rows.length===4&&exim.every(n=>installed(s,n))?{mailSeen:true}:
        !apt&&family&&s.mailSeen&&componentsOnly(s)?{compared:true}:undefined
      return {out:(apt&&!query[4]?'Listing... Done\n':'')+rows.map(n=>(apt?aptRow:dpkgRow)(s,n)).join('\n'),proof,bad:!rows.length&&!!query[4],patch,more}
    }
    if(!s.ubuntu){
      const report='(?:~/|/home/student/|\\./)?my_packages\\.txt'
      if(new RegExp('^apt list --installed *>> *'+report+'$').test(c))
        return {error:'При дописывании в отчёте останутся старые строки. Замени весь список одним знаком `>`.'}
      if(new RegExp('^apt list --installed *> *'+report+'$').test(c))
        return {patch:{report:inventory(s)},out:'WARNING: apt does not have a stable CLI interface. Use with caution in scripts.'}
      if(new RegExp('^(?:cat|head(?: -n 5| -5)?) '+report+'$').test(c)){
        if(s.report===null)return {error:'Сначала сохрани список пакетов в указанный файл.',out:c.split(' ')[0]+': my_packages.txt: No such file or directory'}
        return {out:s.report,proof:'report'}
      }
    }
    if(!/^(?:apt(?:-get)? |dpkg (?:--purge|-P) )/.test(c))return
    const [tool,...op]=c.split(' '),dpkg=tool==='dpkg'
    const [verb,...args]=dpkg?op:op.filter(x=>!['-y','--yes','--assume-yes'].includes(x))
    if(!dpkg&&!['install','remove','purge','update','upgrade'].includes(verb))return
    if(!root)return admin
    if(verb==='update'&&!args.length)return {patch:{fresh:true},out:(s.ubuntu?'Hit:1 http://archive.ubuntu.com/ubuntu noble':'Hit:1 http://deb.debian.org/debian bookworm')+' InRelease\nReading package lists... Done'+
      (c.startsWith('apt-get')?'':s.upgraded?'\nAll packages are up to date.':'\n1 package can be upgraded. Run \'apt list --upgradable\' to see it.')}
    if(!s.fresh&&['install','upgrade'].includes(verb))return {error:'На этом образе нет свежих списков. Сначала обнови индекс пакетов.'}
    if(verb==='upgrade'&&!args.length)return {patch:{upgraded:true},out:s.upgraded?'0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.':'1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\nSetting up tzdata ('+tzdataUpdate+') ...'}
    const purge=dpkg||verb==='purge'||verb==='remove'&&args.includes('--purge')
    if(!dpkg&&!['install','remove','purge'].includes(verb))return
    if(!dpkg&&args.includes('exim4*'))return {error:'Без кавычек оболочка может подставить имена местных файлов. Чтобы удалить только согласованные пакеты, перечисли их точные имена.'}
    const targets=[...new Set(args.filter(x=>!(x==='--purge'&&verb==='remove')).flatMap(x=>
      !dpkg&&/^(['"])exim4\*\1$/.test(x)?exim:[x.replace(/^(['"])([\w-]+)\1$/,'$2')]))]
    if(!targets.length||targets.some(n=>!names.includes(n)))return dpkg?
      {error:'Для очистки через dpkg перечисли точные имена пакетов. Шаблон в кавычках подходит для просмотра списка, но dpkg -P его не раскрывает.'}:undefined
    const installing=verb==='install'
    const allowed=installing?(s.ubuntu?['nginx','htop']:['lighttpd','atop']):(s.ubuntu?[...exim,'mc']:['nano'])
    if(targets.some(n=>!allowed.includes(n)))return {error:'За пределами заявки. На этом стенде меняем только согласованные пакеты, иначе можно прервать работу сайта.'}
    if(s.ubuntu&&!installing&&targets.some(n=>exim.includes(n))&&!s.compared){
      if(!s.mailSeen)return {error:'До удаления посмотри в dpkg все пакеты с exim4 в имени. Понадобится исходный список.'}
      if(targets.some(n=>exim.slice(1).includes(n)))return {error:s.pkgs.exim4?'Пока согласовано удаление только метапакета exim4. Оставь три компонента для сравнения.':'Сначала сравни с исходным списком все записи dpkg с exim4. Так увидишь, что осталось после удаления метапакета.'}
    }
    if(s.ubuntu&&!installing&&targets.some(n=>exim.slice(1).includes(n)&&installed(s,n))&&exim.some(n=>installed(s,n)&&!targets.includes(n)))
      return {error:'У компонентов почты есть зависимости. Сверь список и укажи вместе все установленные пакеты Exim4.'}
    const pkgs={...s.pkgs}, lines=[]
    for(const n of targets){
      if(installing){
        if(installed(s,n))lines.push(n+' is already the newest version ('+version(s,n)+').')
        else lines.push('Unpacking '+n+' ('+version(s,n)+') ...','Setting up '+n+' ('+version(s,n)+') ...')
        pkgs[n]='ii'
      }else{
        if(installed(s,n))lines.push('Removing '+n+' ('+version(s,n)+') ...')
        if(purge&&pkgs[n]&&n!=='exim4')lines.push('Purging configuration files for '+n+' ('+version(s,n)+') ...')
        if(pkgs[n])pkgs[n]=purge||n==='exim4'?'':'rc'
      }
    }
    const more=!installing&&targets.some(n=>pkgs[n]==='rc')?'Остались настройки со статусом rc. Для их удаления нужен `purge`.':undefined
    return {out:lines.join('\n')||(dpkg?'':'0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'),patch:{pkgs},more}
  }

  const debian={
    prompt:'student@debian-01:~',complete:['nginx','lighttpd','lighttpd.service','nano','atop','~/my_packages.txt'],
    start:{ubuntu:false,fresh:false,upgraded:false,pkgs:{nano:'ii',nginx:'',lighttpd:'',atop:''},report:null},
    panels:s=>[
      ['debian-01 · Debian 12',[
        ['Индекс apt',s.fresh?'получен':'нет свежего списка',!s.fresh],
        ['Обновления',!s.fresh?'не проверены':s.upgraded?'установлены':'доступен 1 пакет',s.fresh&&!s.upgraded],
        ['Lighttpd · порт 80',installed(s,'lighttpd')?'HTTP 200 · запрос выполнен успешно':'нет соединения',s.upgraded&&!installed(s,'lighttpd')]
      ]],
      ['Заявка DAYMAYR',[
        ['Редактор nano',s.pkgs.nano==='ii'?'установлен':s.pkgs.nano?'остались настройки':'удалён',s.report!==null&&!!s.pkgs.nano],
        ['Монитор atop',installed(s,'atop')?'установлен':'отсутствует',!s.pkgs.nano&&!installed(s,'atop')],
        ['Список для Амины',packageChanges(s),s.report===null?installed(s,'lighttpd'):s.report!==inventory(s)]
      ]]
    ],
    run(s,c){
      if(c==='cat /etc/os-release')return {out:'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nID=debian',proof:'version'}
      if(/^(?:sudo )?systemctl (?:--no-pager )?(status|is-active) lighttpd(?:\.service)?(?: --no-pager)?$/.test(c)){
        if(!installed(s,'lighttpd'))return {error:'Сначала установи сервер.',out:'Unit lighttpd.service could not be found.'}
        return {out:c.includes('is-active')?'active':status('lighttpd',true),proof:'service'}
      }
      return http(c,installed(s,'lighttpd')?80:0,'<h1>Placeholder page</h1>','lighttpd/1.4.69')||packages(s,c)
    },
    steps:[
      show('Откуда взять сервер','Амина выбирает веб-сервер для показа DAYMAYR. На учебном Debian обнови индекс — местный список программ и версий из хранилищ пакетов. Сами программы пока останутся прежними.',
        'sudo apt update',[['sudo','права на запись в системный каталог'],['apt','управляет пакетами Debian'],['update','получить актуальные списки']],s=>s.fresh),
      show('Установи обновление','На учебном сервере согласовано обновление одного пакета. Увидеть его до установки можно через `apt list --upgradable`. В настоящем терминале перед подтверждением проверь список изменений.',
        'sudo apt upgrade',[['sudo apt','изменить систему с правами администратора'],['upgrade','обновить уже установленные программы']],s=>s.upgraded),
      show('Первый кандидат','Начни с Nginx. Открой карточку пакета. Для чтения sudo не нужен. Найди в Description назначение программы. Наличие карточки ещё ничего не говорит об установке.',
        'apt show nginx',[['apt show','показать сведения из каталога'],['nginx','имя пакета веб-сервера']],saw('show:nginx')),
      goal('Второй кандидат','Для пробного показа Амина ищет сервер с небольшим расходом памяти. Открой карточку `lighttpd`. В описании `minimal memory footprint` означает, что программе нужно мало памяти.',
        'apt show lighttpd','У apt за карточку отвечает действие show. Имена пакетов здесь в нижнем регистре.',saw('show:lighttpd')),
      show('Что есть на машине','Проверь местную базу пакетов. Установленный пакет отмечен двумя буквами ii. Если dpkg не знает такого пакета, сравни это с ответом apt на прошлом шаге.',
        'dpkg -l lighttpd',[['dpkg','ведёт учёт пакетов на машине'],['-l','показать строки со статусами'],['lighttpd','ограничить поиск одним именем']],saw('dpkg:lighttpd')),
      show('Подними пробную витрину','По номеру порта сервер направляет запрос нужной программе. Здесь порт 80 для обычного HTTP свободен. Установи Lighttpd. Установщик попробует сразу запустить службу.',
        'sudo apt install lighttpd',[['sudo apt install','установить пакет и необходимые зависимости'],['lighttpd','веб-сервер для показа']],s=>installed(s,'lighttpd')),
      goal('Сверь статус пакета','Вернись к базе dpkg. Проверь, как теперь отмечен `lighttpd`. Обрати внимание на первые две буквы.',
        'dpkg -l lighttpd','Запроси список dpkg с коротким флагом -l и именем пакета.',(s,p)=>installed(s,'lighttpd')&&p==='dpkg:lighttpd'),
      show('Работает ли служба','Установка прошла. Теперь спроси у systemd, запущена ли служба — программа, работающая в фоне. Смотри на Active. На панели Debian виден ещё и ответ сайта на порту 80.',
        'systemctl status lighttpd --no-pager',[['systemctl','обращается к диспетчеру служб systemd'],['status','показать состояние службы'],['lighttpd','имя службы'],['--no-pager','вывести прямо в терминал']],saw('service')),
      show('Список для Амины','Сохрани снимок установленных пакетов. Здесь список сокращён до пакетов заявки. Предупреждение apt относится к скриптам, вручную этот список читать удобно.',
        'apt list --installed > ~/my_packages.txt',[['apt list','перечислить пакеты'],['--installed','только установленные'],['>','записать вывод, заменив прежний файл'],['~/my_packages.txt','в домашней папке student']],s=>s.report===inventory(s)),
      goal('Что с редактором','Пришло уточнение. Для этого стенда оставляют другой редактор, `nano` больше не нужен. Проверь его статус в dpkg, прежде чем менять систему.',
        'dpkg -l nano','Спроси местную базу об одном пакете, как при проверке Lighttpd.',saw('dpkg:nano')),
      show('Убери и настройки','На учебном Debian есть запасной редактор. Удали nano с системными настройками. Обычный remove может оставить их со статусом rc. Заметь первое расхождение со снимком.',
        'sudo apt purge nano',[['sudo apt purge','удалить пакет и его системные настройки'],['nano','согласованный редактор, личные файлы пользователя останутся']],s=>!s.pkgs.nano,'При rc программа удалена, остались настройки. Для них тоже подходит `purge`.'),
      {...alone('Инструмент наблюдения','Амина хочет следить за нагрузкой во время показа. Узнай по карточке `atop`, для чего нужна эта программа.',
        'apt show atop','Изучи описание в каталоге apt.',saw('show:atop')),checkNext:true},
      alone('Добавь монитор','Установи `atop` на пробный сервер, если его ещё нет. Сравни список установленных программ со снимком. Какие расхождения видны сейчас?',
        'sudo apt install atop','Вспомни установку веб-сервера. Теперь нужен пакет atop.',s=>installed(s,'atop')),
      alone('Проверь установку','Подтверди по местной базе, что монитор `atop` установлен.',
        'dpkg -l atop','Подойдут статус dpkg или список установленных пакетов apt.',(s,p)=>installed(s,'atop')&&['dpkg:atop','apt:atop','apt:all'].includes(p)),
      goal('Что попало в снимок','Открой `~/my_packages.txt`. Сравни его с текущим составом программ. Успеет ли Амина узнать про монитор из этого файла?',
        'cat ~/my_packages.txt','Выведи содержимое файла через cat.',saw('report')),
      alone('Обнови отчёт','Запиши актуальный список установленных пакетов в тот же `~/my_packages.txt`. Старые строки в отчёте не нужны.',
        'apt list --installed > ~/my_packages.txt','Попроси apt перечислить установленные пакеты. Перенаправь вывод с заменой файла.',completeList),
      alone('Контрольный экземпляр','Прочти обновлённый файл для Амины. В нём должны быть веб-сервер и монитор. Проверь, что лишний редактор исчез.',
        'cat ~/my_packages.txt','Открой сохранённый список, а не каталог apt.',(s,p)=>p==='report'&&completeList(s)),
      show('Ответ пробного сайта','Проверь ответ сайта с этой же машины. Запроси заголовки. Код `200 OK` означает, что запрос выполнен успешно. Найди имя программы в Server.',
        'curl -I http://localhost/',[['curl','отправить HTTP-запрос'],['-I','запросить заголовки без тела страницы'],['localhost','тот же компьютер, порт HTTP по умолчанию 80']],saw('head:80')),
      alone('Какая система','Амина хочет повторить показ на такой же системе. Прочти `/etc/os-release`. В начале файла найди название системы и номер выпуска в VERSION_ID.',
        'cat /etc/os-release','Покажи содержимое системного файла через cat.',(s,p)=>p==='version'&&completeList(s))
    ],
    end:['Пробный сайт отвечает','Карточка apt описывает доступную программу, dpkg показывает её статус, а systemd — работу службы. В практике проверь Lighttpd ещё и из браузера. Список для Амины сохраняй последним.']
  }

  const nginxWelcome='<h1>Welcome to nginx!</h1>'
  const monitorReady=s=>installed(s,'htop')&&!s.monitor&&s.live&&s.tested
  const website={
    prompt:s=>s.monitor?'htop · web-01':web,
    complete:['nginx','nginx.service','htop','mc',...exim],
    start:{ubuntu:true,fresh:false,upgraded:true,pkgs:{nginx:'',htop:'',mc:'rc',...Object.fromEntries(exim.map(n=>[n,'ii']))},tested:false,live:false,monitor:false,mailSeen:false,compared:false},
    panels:s=>[
      ['web-01 · Ubuntu',[
        ['Пакет nginx',installed(s,'nginx')?'установлен':'отсутствует',!installed(s,'nginx')],
        ['Конфигурация',s.tested?'проверена':'не проверена',installed(s,'nginx')&&!s.tested],
        ['Витрина · порт 80',s.live?'HTTP 200 · Welcome to nginx!':'нет соединения',!s.live],
        ['Монитор',s.monitor?'открыт':installed(s,'htop')?'готов':'отсутствует',s.live&&!installed(s,'htop')]
      ]],
      ['Что осталось от прежнего проекта',[
        ['Exim4 · установлено',String(exim.filter(n=>installed(s,n)).length),s.mailSeen&&exim.some(n=>installed(s,n))],
        ['Exim4 · только настройки',String(exim.filter(n=>s.pkgs[n]==='rc').length),exim.some(n=>s.pkgs[n]==='rc')],
        ['Файловый менеджер mc',s.pkgs.mc?'остались настройки':'убран',clearMail(s)&&!!s.pkgs.mc]
      ]]
    ],
    run(s,line){
      const root=line.startsWith('sudo '), c=line.replace(/^sudo /,'')
      if(s.monitor){
        if(/^(?:q|F10)$/.test(line))return {patch:{monitor:false},proof:'quit',halt:true}
        return {error:'Сейчас открыт htop. Выйди клавишей q или F10, затем вводи команды.'}
      }
      if(c==='htop'){
        if(!installed(s,'htop'))return {out:'htop: command not found',error:'Сначала установи утилиту htop.'}
        return {out:'CPU [||          3.2%]   Mem [||||    412M/1.9G]\n  PID USER       CPU% MEM% Command\n    1 root        0.0  0.6 /sbin/init'+(s.live?'\n  741 www-data    0.2  0.3 nginx: worker process':'')+'\n  802 '+(root?'root   ':'student')+'     0.7  0.2 htop\nF1 Help   F10 Quit',patch:{monitor:true},halt:true}
      }
      if(syntax.test(c)){
        if(!installed(s,'nginx'))return {out:'nginx: command not found',error:'Проверь, установлен ли пакет nginx.'}
        if(!root)return admin
        return {out:syntaxOK,patch:{tested:true},proof:'valid'}
      }
      const unit=c.match(/^systemctl (?:--no-pager )?(status|is-active|start) (nginx|htop|exim4)(?:\.service)?(?: --no-pager)?$/)
      if(unit){
        const [,action,name]=unit
        if(name==='htop')return {out:'Unit htop.service could not be found.',error:'htop открывается в терминале как обычная программа. Введи её имя.'}
        if(name==='exim4'){
          if(action==='start')return
          if(!installed(s,'exim4-daemon-light'))return {out:action==='status'?'Unit exim4.service could not be found.':'inactive',bad:true}
          return {out:action==='status'?'● exim4.service - LSB: Exim Mail Transport Agent\n   Active: active (running)':'active'}
        }
        if(!installed(s,'nginx'))return {out:'Unit nginx.service could not be found.',error:'Проверь, есть ли сам пакет nginx на web-01.'}
        if(action==='start'){
          if(!root)return admin
          if(!s.tested)return {error:'Перед запуском проверь конфигурацию Nginx на этом стенде.'}
          return {patch:{live:true}}
        }
        return {out:action==='status'?status(name,s.live,false):s.live?'active':'inactive',proof:'live',bad:!s.live}
      }
      return http(c,s.live?80:0,nginxWelcome)||packages(s,line)
    },
    steps:[
      goal('Сервер для зала','Амина переносит DAYMAYR на web-01 с Ubuntu. Почта уже работает отдельно. Здесь нужны Nginx и монитор нагрузки. Узнай у dpkg, есть ли на этой машине `nginx`.',
        'dpkg -l nginx','Вспомни проверку пакета Lighttpd по имени.',saw('dpkg:nginx')),
      alone('Свежий список','На этой машине тоже нужен свежий индекс пакетов. Обнови только список.',
        'sudo apt update','У apt за обновление сведений отвечает update.',s=>s.fresh),
      alone('Установи сервер','Поставь `nginx` из репозитория Ubuntu. В этом учебном образе автоматический старт при установке отключён.',
        'sudo apt install nginx','Попроси apt установить веб-сервер с правами администратора.',s=>installed(s,'nginx')),
      show('Проверка до запуска','Nginx умеет проверить синтаксис настроек и открыть указанные в них файлы без запуска службы. Проверь, готов ли конфиг.',
        'sudo nginx -t',[['sudo','даёт доступ к системным файлам'],['nginx','программа веб-сервера'],['-t','проверить настройки и завершиться']],saw('valid')),
      goal('Почему нет страницы','Успешная проверка не открывает порт. Посмотри статус службы `nginx`. Определи по полю Active, принимает ли она запросы.',
        'systemctl status nginx --no-pager','Используй ту же проверку службы, что и на Debian.',saw('live')),
      show('Запусти сейчас','Порт 80 нужен для обычного HTTP. Если служба остановлена, дай systemd команду запустить её. Это не меняет правила следующей загрузки.',
        'sudo systemctl start nginx',[['sudo systemctl','управлять службами с правами администратора'],['start','запустить сейчас'],['nginx','имя службы, можно добавить .service']],s=>s.live),
      goal('От процесса к сайту','Проверь заголовки ответа на самом web-01. Адрес 127.0.0.1 ведёт на эту же машину. В первой строке ищи код HTTP, ниже — имя сервера.',
        'curl -I '+home,'Повтори запрос к Lighttpd, заменив localhost на 127.0.0.1.',saw('head:80')),
      goal('Чем смотреть нагрузку','Амина хочет знать, что происходит с сервером во время показа. Установи интерактивный монитор `htop`.',
        'sudo apt install htop','Монитор поставляется отдельным пакетом в том же репозитории.',s=>installed(s,'htop')),
      show('Кто занят работой','Открой монитор. Вверху загрузка процессора CPU и расход памяти Mem, ниже процессы. Найди рабочий процесс Nginx. В модели показан один снимок.',
        'htop',[['htop','запустить интерактивный просмотр процессов'],['F10 или q','вернуться к командной строке']],s=>s.monitor),
      goal('Вернись в терминал','Закрой монитор клавишей выхода. Сам сайт при этом продолжит принимать запросы. Здесь введи обозначение клавиши и нажми Enter.',
        'q','Клавиша q или F10 закрывает htop.',saw('quit')),
      show('Что стоит за почтой','Местную почту вывели из работы. Посмотри все записи dpkg, в которых встречается exim4. Слева ii означает установленный пакет, rc — остатки настроек.',
        'dpkg -l | grep exim4',[['dpkg -l','все учтённые пакеты, включая остатки'],['|','передать вывод следующей программе'],['grep exim4','оставить строки с указанным текстом']],(s,p)=>p==='dpkg:mail'&&s.mailSeen&&exim.every(n=>installed(s,n))),
      goal('Только метапакет','Первая строка — метапакет `exim4`. Он собирает компоненты через зависимости. Удали с настройками только этот пакет на учебной машине. Проследи за числом установленных компонентов.',
        'sudo apt purge exim4','Укажи apt одно точное имя без звёздочки. Удаление настроек уже встречалось на Debian.',s=>s.mailSeen&&componentsOnly(s)),
      goal('Кто остался','Повтори поиск по всем записям dpkg с `exim4`. Сравни имена. За работу почты отвечает пакет с daemon в имени.',
        'dpkg -l | grep exim4','Нужен список пакетов с фильтром по части имени, а не запрос одного точного имени.',(s,p)=>p==='dpkg:mail'&&s.compared&&componentsOnly(s)),
      show('Заверши перенос почты','Удали все три оставшихся компонента с настройками. Здесь мы сверили все совпадения. Надёжнее перечислить имена отдельно. Маска может захватить лишние пакеты, даже если взять её в кавычки.',
        'sudo apt purge exim4-base exim4-config exim4-daemon-light',[['sudo apt purge','убрать перечисленные пакеты и их конфиги'],['exim4-base exim4-config','общие файлы и настройки'],['exim4-daemon-light','пакет с почтовой службой'],["'exim4*'",'в этом разборе мы сверили все совпадения. Кавычки защищают от подстановки имён файлов, но не ограничивают выбор пакетов']],s=>s.compared&&clearMail(s)),
      alone('Проверь всю группу','Убедись по базе dpkg, что по `exim4` не осталось ни ii, ни rc. При поиске через grep отсутствие строк здесь ожидаемо.',
        'dpkg -l | grep exim4','Сравни ту же выборку до удаления и после него.',(s,p)=>clearMail(s)&&p==='dpkg:mail','Список apt с установленными пакетами скрывает rc. Проверь именно базу dpkg.'),
      alone('След старой программы','От прошлого проекта мог остаться файловый менеджер `mc`. Проверь его запись в dpkg. По первым двум буквам определи, что ещё есть на сервере.',
        'dpkg -l mc','Укажи точное имя программы в запросе списка dpkg.',saw('dpkg:mc')),
      alone('Убери остаток','Амина подтвердила, что настройки `mc` здесь не нужны. Удали их, не устанавливая программу заново.',
        'sudo apt purge mc','Удаление вместе с настройками работает и для состояния rc.',s=>!s.pkgs.mc),
      alone('Проверка перед показом','Проверь через dpkg, остались ли записи с `mc`. Запускать файловый менеджер для этого не нужно.',
        'dpkg -l | grep mc','Передай список из dpkg в grep. После очистки совпадений не ожидается.',(s,p)=>monitorReady(s)&&s.compared&&clearMail(s)&&!s.pkgs.mc&&p==='dpkg:mc')
    ],
    end:['Веб-сервер готов к показу','Nginx ответил по HTTP. Удаление метапакета оставляло компоненты, поэтому проверяли всю группу в dpkg. В практике открой страницу с компьютера через порт 48080, который ведёт к порту 80 на web-01.']
  }

  // После смены загрузки работа службы определяется её настройкой на момент загрузки.
  const running=(s,name)=>s[name].boot===s.boot?s[name].live:s[name].enabled
  const unitPath='/etc/systemd/system/learning.service'
  const unitText='[Unit]\nDescription=DAYMAYR training\nAfter=network.target\n[Service]\nUser=www-data\nWorkingDirectory=/var/www/html\nExecStart=/usr/bin/python3 -m http.server 8080\n[Install]\nWantedBy=multi-user.target'
  const stats={
    uptime:' 10:05:12 up 5 min,  1 user,  load average: 0.12, 0.07, 0.03',
    'free -h':'              total   used   free   shared   buff/cache   available\nMem:          1.9Gi  420Mi  1.0Gi     10Mi        496Mi       1.4Gi\nSwap:         1.0Gi     0B  1.0Gi',
    'df -h /':'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda2        25G  5.2G   19G  22% /'
  }
  const saved=(s,proof,boot=2)=>s.report.some(row=>row.boot===boot&&row.proof===proof)
  const audit=s=>Object.keys(stats).filter(key=>saved(s,key)).length
  const hasBefore=s=>saved(s,'status:learning',1)
  const hasAfter=s=>saved(s,'status:learning',2)
  const ready=s=>running(s,'learning')&&s.learning.enabled&&running(s,'nginx')&&s.nginx.enabled
  const reportReady=s=>hasBefore(s)&&hasAfter(s)&&audit(s)===3&&saved(s,'action')
  const reportPath='~/learning_report.txt'
  const draftPath='~/preview.service'
  function service(s,line,form){
    if(form){
      if(!s.drafting)return
      const fields=line.split('|').map(v=>v.trim())
      if(fields.length!==3)return
      const [user,dir,exec]=fields
      if(user!=='preview')return {field:'user',error:'В поле User укажи учётку preview. Повышенные права здесь не нужны.'}
      if(dir.replace(/\/$/,'')!=='/srv/samples')return {field:'dir',error:'В WorkingDirectory укажи папку со страницей образцов без имени файла.'}
      if(!/^\/usr\/bin\/python3\s+-m\s+http\.server\s+8081$/.test(exec))return {field:'exec',error:'Проверь ExecStart. Повтори запуск Python из файла школы, но для образцов укажи порт 8081.'}
      return {proof:'draft',patch:{drafting:false,draft:'[Service]\nUser='+user+'\nWorkingDirectory='+dir+'\nExecStart='+exec}}
    }
    const c=line.replace(/^sudo /,'')
    if(/^cat (?:~\/|\/home\/student\/|\.\/)?preview\.service$/.test(c)&&s.draft)return {proof:'preview',out:s.draft}
    const redirect=c.match(/^(.+?) *(>>?) *(?:~\/|\/home\/student\/|\.\/)?learning_report\.txt$/)
    if(redirect){
      const [,command,mode]=redirect
      if(mode==='>'&&s.report.length&&!(s.boot===1&&!s.learning.enabled&&command.includes('status learning')))
        return {error:'Тренажёр сохранил предыдущие замеры. Один знак `>` затрёт их. Для добавления в конец нужен `>>`.'}
      const result=service(s,command)
      if(result?.error)return result
      if(!result?.out||!['status:learning','enabled:learning','action',...Object.keys(stats)].includes(result.proof))return
      const {proof,out}=result
      if(s.boot===1&&(proof!=='status:learning'||s.learning.enabled||running(s,'learning')))
        return {error:'Это ещё первая загрузка. Проверь автозапуск без записи в файл. Следующий снимок и замеры нужны после перезагрузки.'}
      if(mode==='>>'&&saved(s,proof,s.boot))return {error:'Эта запись уже есть. Прочти отчёт, чтобы подтвердить её без повторов.'}
      const report=mode==='>>'?[...s.report]:[]
      report.push({proof,out,boot:s.boot})
      return {patch:{report},proof:'saved:'+proof,bad:result.bad}
    }
    if(/^cat (?:~\/|\/home\/student\/|\.\/)?learning_report\.txt$/.test(c))
      return s.report.length?{out:s.report.map(row=>row.out).join('\n'),proof:'read'}:{out:'cat: learning_report.txt: No such file or directory',error:'Сначала запиши исходный статус.'}
    if(/^echo (['"])systemctl /.test(c))return {error:'Коллега войдёт как student. Внутри кавычек укажи и `sudo`, чтобы он мог повторить настройку.'}
    if(/^echo (['"])sudo systemctl (?:--now )?enable (?:--now )?learning(?:\.service)?(?: --now)?\1$/.test(c))
      return {out:c.slice(6,-1),proof:'action'}
    if(Object.hasOwn(stats,c))return {out:stats[c],proof:c,more:'Замер виден только в терминале. Допиши его в отчёт через `>>`.'}
    if(c==='cat '+unitPath||/^systemctl cat learning(?:\.service)?$/.test(c))return {out:unitText,proof:'unit'}
    const root=line.startsWith('sudo ')
    if(c==='systemctl daemon-reload')return root?{patch:{loaded:true}}:admin
    if(/^systemctl (?:reboot|poweroff)$|^reboot$/.test(c))return {error:'Оставь перезагрузку тренажёру. Она пройдёт автоматически, когда проверишь настройку второй службы.'}
    if(c.startsWith('curl '))return c.includes(':8080')?schoolPage(c,running(s,'learning')):http(c,running(s,'nginx')?80:0,nginxWelcome)
    const match=c.match(/^systemctl (?:--no-pager )?(?:(--now) )?(status|is-enabled|is-active|start|enable) (?:(--now) )?(nginx|learning)(?:\.service)?(?: (--now|--no-pager))?$/)
    if(!match)return
    const [,a,verb,b,name,d]=match, now=!!(a||b||d==='--now')
    if(now&&verb!=='enable')return
    if(name==='learning'&&!s.loaded)return {error:'Файл службы добавили на диск. Попроси systemd перечитать определения служб.'}
    const live=running(s,name), enabled=s[name].enabled
    const more=name==='learning'&&s.boot===2&&!hasAfter(s)?'Нужен полный статус после загрузки. Допиши его в отчёт, сохранив первый снимок.':undefined
    if(verb==='status')return {out:status(name,live,enabled),proof:'status:'+name,bad:!live,more}
    if(verb==='is-active')return {out:live?'active':'inactive',proof:'live:'+name,bad:!live,more}
    if(verb==='is-enabled')return {out:enabled?'enabled':'disabled',proof:'enabled:'+name,bad:!enabled}
    if(!root)return admin
    if(name==='learning'&&!hasBefore(s))return {error:'Сначала сохрани исходный статус learning для сравнения. После изменения восстановить этот снимок сложнее.'}
    const start=verb==='start'||now, enable=verb==='enable'
    const out=enable&&!enabled?'Created symlink /etc/systemd/system/multi-user.target.wants/'+name+'.service → '+(name==='learning'?unitPath:'/lib/systemd/system/nginx.service')+'.':''
    return {out,patch:{[name]:{live:live||start,enabled:enabled||enable,boot:s.boot}}}
  }
  const services={
    prompt:web,complete:['nginx','nginx.service','learning','learning.service',unitPath,reportPath,draftPath],
    start:{boot:1,nginx:{live:false,enabled:false,boot:1},learning:{live:false,enabled:false,boot:1},loaded:false,report:[],draft:''},
    panels:s=>[
      ['web-01 · '+(s.boot===1?'после отключения питания':'после контрольной загрузки'),['nginx','learning'].flatMap(n=>[
        [n+' · сейчас',running(s,n)?'работает':'остановлена',(n==='nginx'||s.boot===2)&&!running(s,n)],
        [n+' · при загрузке',s[n].enabled?'включена':'отключена',(n==='nginx'||hasBefore(s))&&!s[n].enabled]
      ])],
      ['Школа продавцов · 8080',[
        ['Файл службы',s.loaded?'прочитан systemd':'добавлен на диск',running(s,'nginx')&&!s.loaded],
        ['Страница',running(s,'learning')?'Школа продавцов':'нет соединения',s.boot===2&&!running(s,'learning')],
        ['Снимки в отчёте',Number(hasBefore(s))+Number(hasAfter(s))+' из 2'+(hasBefore(s)?'\nДо · disabled / inactive':'')+(hasAfter(s)?'\nПосле · enabled / active':''),s.loaded&&(!hasBefore(s)||s.boot===2&&!hasAfter(s))],
        ['Замеры в отчёте',audit(s)+' из 3',saved(s,'action')&&audit(s)!==3],
        ...(s.draft?[['Черновик',draftPath]]:[])
      ]]
    ],
    run:service,
    steps:[
      goal('Утром витрина недоступна','Ночью отключалось питание. Амина пишет, что DAYMAYR не открывается. Запроси общий статус `nginx`. Сравни Active и пометку в строке Loaded.',
        'systemctl status nginx --no-pager','Попроси systemctl показать статус службы.',saw('status:nginx')),
      show('Что произойдёт при загрузке','На web-01 службами управляет systemd. Уточни, включён ли запуск Nginx при старте системы. Эта проверка возвращает одно слово.',
        'systemctl is-enabled nginx',[['systemctl','спросить systemd'],['is-enabled','включено ли участие в загрузке'],['nginx','проверяемая служба']],saw('enabled:nginx')),
      show('Исправь причину','Свяжи службу с обычной загрузкой системы. В ответе появится путь к ссылке в multi-user.target.wants. Она указывает systemd, какую службу поднимать при загрузке.',
        'sudo systemctl enable nginx',[['sudo systemctl','изменить настройку службы'],['enable','включить автозапуск'],['nginx','веб-сервер витрины']],s=>s.nginx.enabled),
      {...show('А прямо сейчас','Проверь текущее состояние. Обычный enable не запускает процесс в текущем сеансе. С флагом `--now` служба запускается сразу.',
        'systemctl is-active nginx',[['is-active','узнать, работает ли служба сейчас'],['nginx','сравни с результатом проверки автозапуска']],saw('live:nginx')),checkNext:true},
      goal('Верни сайт к открытию','До следующей загрузки ещё целый день. Запусти службу `nginx` сейчас, сохранив её автозапуск.',
        'sudo systemctl start nginx','Вспомни действие start на web-01. Повторный запуск работающей службы через start безопасен.',s=>running(s,'nginx')&&s.nginx.enabled),
      alone('Проверь витрину','Запроси заголовки главной страницы на 127.0.0.1 по HTTP. Убедись, что web-01 отвечает.',
        'curl -I '+home,'У curl за запрос заголовков отвечает заглавная I.',saw('head:80')),
      goal('Второй сайт','У продавцов есть учебная страница в /var/www/html. Для неё подготовили файл `/etc/systemd/system/learning.service`. Прочти его. Найди пользователя, рабочую папку и порт запуска Python.',
        'cat '+unitPath,'Выведи содержимое файла полностью через cat.',saw('unit')),
      show('Сообщи о файле','User задаёт пользователя, WorkingDirectory — папку, ExecStart — запуск на порту 8080. WantedBy описывает, куда добавить ссылку. Попроси systemd перечитать файлы служб.',
        'sudo systemctl daemon-reload',[['sudo systemctl','обратиться к системному диспетчеру'],['daemon-reload','перечитать определения служб, без запуска Python']],s=>s.loaded),
      goal('Зафиксируй исходную точку','Сохрани полный статус `learning.service` в новый файл `~/learning_report.txt`. Для остановленной службы статус тоже полезен.',
        'systemctl status learning.service --no-pager > '+reportPath,'После запроса статуса перенаправь вывод в файл одним знаком >.',hasBefore),
      alone('Подготовь второй сайт','Включи для `learning.service` запуск при загрузке. Вручную поднимать Python для проверки не потребуется.',
        'sudo systemctl enable learning.service','Вспомни, какое действие создало ссылку для Nginx.',s=>s.learning.enabled),
      alone('Проверка настройки','Убедись отдельным коротким запросом, что автозапуск `learning.service` включён. После этого тренажёр сам смоделирует перезагрузку web-01.',
        'systemctl is-enabled learning.service','Нужен вопрос об автозапуске. Запрос текущего состояния отвечает на другой вопрос.',(s,p)=>s.learning.enabled&&p==='enabled:learning'),
      {...show('После загрузки','Модель web-01 снова на связи. Добавь второй статус в конец отчёта. Первый снимок понадобится для сравнения.',
        'systemctl status learning.service --no-pager >> '+reportPath,[['systemctl status','текущее состояние после загрузки'],['>>','дописать в конец, сохранив прежние строки'],[reportPath,'отчёт для Амины']],(s,p)=>p==='saved:status:learning'&&ready(s)&&hasBefore(s)&&hasAfter(s)),set:{boot:2}},
      goal('Как повторить настройку','Запиши в конец отчёта текст команды, которой включают автозапуск learning.service. Передай текст в кавычках утилите `echo`.',
        'echo "sudo systemctl enable learning.service" >> '+reportPath,'Внутри кавычек — команда включения. После них добавь два знака > и путь к отчёту.',s=>saved(s,'action')),
      show('Нагрузка','Добавь в отчёт время работы и load average. Три числа дают среднюю нагрузку за 1, 5 и 15 минут. Для вывода о перегрузке сравни несколько замеров и учти число процессоров.',
        'uptime >> '+reportPath,[['uptime','время работы, число пользователей и нагрузка'],['load average','среднее число задач на процессоре, готовых к выполнению и в непрерываемом ожидании, например при чтении диска'],['>>','добавить к двум статусам']],s=>saved(s,'uptime')),
      show('Доступная память','Сохрани показатели памяти. В конце отчёта обрати внимание на available. Часть кеша Linux может вернуть приложениям.',
        'free -h >> '+reportPath,[['free','память и подкачка'],['-h','понятные единицы размера'],['>>','добавить следующий замер']],s=>saved(s,'free -h')),
      show('Место для витрины','Добавь в отчёт свободное место на разделе с корневой папкой. Колонка Avail покажет, сколько места доступно.',
        'df -h / >> '+reportPath,[['df','использование файловой системы'],['-h','удобные единицы'],['/','выбрать корневую файловую систему'],['>>','дописать замер']],s=>saved(s,'df -h /')),
      alone('Сверь отчёт','Прочти `~/learning_report.txt` целиком. Сравни статусы до и после. Найди действие администратора и данные о нагрузке, памяти и диске.',
        'cat '+reportPath,'Покажи всё содержимое отчёта через cat.',(s,p)=>p==='read'&&reportReady(s)),
      alone('Проверка со стороны продавца','Запроси саму страницу учебного сайта по HTTP на 127.0.0.1, порт 8080. После загрузки должна открыться школа продавцов. Для чтения страницы опусти флаг заголовков.',
        'curl http://127.0.0.1:8080/','Укажи порт через двоеточие после адреса. Смотри на текст страницы.',(s,p)=>p==='page:8080'&&ready(s)&&reportReady(s)),
      {...alone('Черновик для каталога','Для показа образцов заполни секцию [Service] в `~/preview.service`. Используй учётку preview, папку /srv/samples и тот же модуль Python на порту 8081. Оставь файл в домашней папке.',
        'preview|/srv/samples|/usr/bin/python3 -m http.server 8081','В ExecStart нужен полный путь к Python. Ключ `-m` запускает модуль http.server, за ним укажи новый порт.',saw('draft')),
        set:{drafting:true},form:[['user','User'],['dir','WorkingDirectory'],['exec','ExecStart','/usr/bin/python3 -m http.server …']]},
      alone('Сверь черновик','Покажи содержимое `~/preview.service` перед передачей коллеге. Проверь, от чьего имени и в какой папке запустится Python. Службу по черновику не запускай.',
        'cat '+draftPath,'Прочитай сам файл. Диспетчер служб этот черновик не загружал.',(s,p)=>p==='preview'&&ready(s)&&reportReady(s))
    ],
    end:['Оба сайта поднялись сами','После загрузки learning.service отдаёт страницу продавцов. Для практики подготовь index.html и файл службы от www-data. Сохрани оба статуса и три замера, затем проверь перезапуск из панели.']
  }

  const main='/etc/nginx/nginx.conf', client='/etc/nginx/sites-available/client.conf'
  const rootDir='/var/www/client/html', index=rootDir+'/index.html'
  const page='<meta charset="UTF-8">\n<h1>Сайт клиента работает!</h1>\n<p>DAYMAYR · Коллекция пальто</p>'
  const fitting='/etc/nginx/sites-available/fitting.conf',enabledDir='/etc/nginx/sites-enabled/'
  const apply='sudo nginx -t && sudo systemctl reload nginx'
  const workerLine=s=>[s.fixed?'worker_processes':'worker_process','auto']
  const siteSaved=s=>s.port===80&&s.dir===rootDir
  const mainText=s=>'user www-data;\n'+workerLine(s).join(' ')+';\nevents { worker_connections 768; }\nhttp {\n    include /etc/nginx/sites-enabled/*;\n}'
  const siteText=s=>'server {\n    listen '+s.port+';\n    root '+s.dir+';\n    index index.html;\n}'
  function edit(s,line,form){
    if(form){
      const fields=line.split('|').map(v=>v.trim())
      if(fields.length!==2)return
      const [left,right]=fields
      if(s.fitting==='draft'){
        if(left.toUpperCase()!=='UTF-8')return {field:'charset',error:'Укажи название кодировки русской страницы так же, как в файле клиента.'}
        if(right!=='Примерочная открыта')return {field:'heading',error:'Проверь слова Амины. В поле заголовка нужен только текст без тегов.'}
        return {proof:'html',patch:{fitting:'saved',edit:'',html:'<meta charset="'+left+'">\n<h1>'+right+'</h1>'}}
      }
      if(s.edit==='main'){
        if(left!=='worker_processes')return {field:'directive',error:'Проверь окончание в первом поле. В имени директивы слово `processes` стоит во множественном числе.'}
        if(right!=='auto')return {field:'value',error:'Меняем только имя директивы. Верни прежнее значение из второй строки.'}
        return {patch:{fixed:true,edit:'',tested:false},proof:'write:main'}
      }
      if(s.edit!=='site')return
      if(!/^([1-9]\d{0,4})$/.test(left)||Number(left)!==80)return {field:'listen',error:'Укажи стандартный порт для http без двоеточия и имени директивы. Порт 8080 уже занят школой.'}
      if(right.replace(/\/$/,'')!==rootDir)return {field:'root',error:'Для root нужна папка, где лежит проверенный index.html. Само имя файла в путь не входит.'}
      return {patch:{port:Number(left),dir:right.replace(/\/$/,''),edit:'',tested:false},proof:'write:site'}
    }
    const c=line.replace(/^sudo /,''), sudo=line!==c
    if(syntax.test(c)){
      if(!sudo)return admin
      if(!s.fixed)return {out:'nginx: [emerg] unknown directive "worker_process" in '+main+':2\nnginx: configuration file '+main+' test failed',patch:{fault:true},bad:true,proof:'invalid'}
      return {out:syntaxOK,patch:{tested:true},proof:'valid',more:'Проверка успешна. Теперь попроси работающую службу перечитать настройки через reload.'}
    }
    const linked=['linked','live'].includes(s.fitting)
    if(/^ls -l \/etc\/nginx\/sites-enabled\/?$/.test(c))return {out:(linked?[client,s.fittingTarget||fitting]:[client]).map(file=>'lrwxrwxrwx 1 root root '+file.length+' Oct 12 08:55 '+file.split('/').at(-1)+' -> '+file).join('\n'),proof:'link'}
    if((s.fitting&&c==='cat '+fitting)||(linked&&c==='cat '+enabledDir+'fitting.conf'))return {out:'server {\n    listen 8081;\n    root /var/www/fitting;\n    index index.html;\n}'}
    if(s.html&&c==='cat /var/www/fitting/index.html')return {out:s.html}
    if(s.fitting&&c.startsWith('ln ')){
      if(!sudo)return admin
      const [,flag,from,to,...extra]=c.split(' ')
      if(flag!=='-s'||![fitting,'../sites-available/fitting.conf'].includes(from)||![enabledDir,enabledDir.slice(0,-1),enabledDir+'fitting.conf'].includes(to)||extra.length)
        return {error:'Оригинал остаётся в sites-available. В sites-enabled нужна символическая ссылка на него.'}
      if(linked)return {error:'Ссылка уже есть. Проверь её цель через `ls -l /etc/nginx/sites-enabled/`.'}
      if(!s.html)return {error:'Сначала подготовь страницу примерочной.'}
      return {proof:'linked',patch:{fitting:'linked',fittingTarget:from,tested:false}}
    }
    if(c==='cat '+index)return {out:page,proof:'source'}
    const read=c.match(/^(?:cat|head(?: -n 10| -10)?) (\S+)$/)
    if(read){
      const path=read[1]
      if(path===main)return {out:mainText(s),proof:'main'}
      if(path===client||path==='/etc/nginx/sites-enabled/client.conf')return {out:siteText(s),proof:'site'}
      if([main+'.bak',client+'.bak'].includes(path)){
        const backup=path===main+'.bak'?s.mainCopy:s.siteCopy
        return backup?{out:backup}:{error:'Сначала создай резервную копию.',out:'cat: '+path+': No such file or directory'}
      }
    }
    const copy=c.match(/^cp (?:-(?:a|p|n) )?(\S+) (\S+)$/)
    if(copy){
      if(!sudo)return admin
      const [,from,to]=copy
      if(to.startsWith('/etc/nginx/sites-enabled/'))return {error:'Nginx читает все файлы в sites-enabled. Резервную копию создай рядом с исходником в sites-available.'}
      if(![main,client].includes(from)||to!==from+'.bak')return {error:'В этой заявке копию кладём рядом с исходным файлом. Добавь к полному пути суффикс .bak.'}
      const key=from===main?'mainCopy':'siteCopy', contents=from===main?mainText(s):siteText(s)
      if(s[key]&&s[key]!==contents)return {error:'Исходная копия уже есть. Сохрани её для восстановления.'}
      return {patch:{[key]:contents}}
    }
    const open=c.match(/^(?:nano|vi|vim) (\S+)$/)
    if(open){
      if(!sudo)return {error:'Системный файл получится прочесть, но сохранить правку без прав администратора нельзя.'}
      const path=open[1]
      if(![main,client].includes(path))return
      if(path===main?s.fixed:siteSaved(s))return {error:'Правка уже сохранена. Повторное редактирование в этом разборе не предусмотрено. Проверь файл через `cat '+path+'`.'}
      if(!(path===main?s.mainCopy:s.siteCopy))return {error:'До правки сохрани копию именно этого файла с окончанием .bak.'}
      const name=path===main?'main':'site'
      return {out:path===main?mainText(s):siteText(s),proof:'open:'+name}
    }
    if(/^(?:systemctl reload nginx(?:\.service)?|nginx -s reload|service nginx reload)$/.test(c)){
      if(!sudo)return admin
      if(!s.tested)return {error:'Тренажёр остановил применение. Сначала проверь конфигурацию после последней записи на диск.'}
      return {patch:{livePort:s.port,liveDir:s.dir,...(linked?{fitting:'live'}:{})},proof:'reload'}
    }
    if(/^systemctl (?:restart|start) nginx(?:\.service)?$/.test(c))return {error:'Служба работает. После проверки примени конфиг через reload, чтобы сохранить текущие соединения.'}
    if(/^systemctl (?:--no-pager )?status nginx(?:\.service)?(?: --no-pager)?$/.test(c))return {out:status('nginx',true),proof:'status'}
    if(c.includes(':8080'))return schoolPage(c,true)
    if(c.includes(':8081')&&s.fitting==='live')return http(c,8081,s.html)
    return http(c,s.livePort,s.liveDir===rootDir?page:nginxWelcome)
  }
  const editing={
    prompt:web,complete:[main,main+'.bak',client,client+'.bak',enabledDir,index,'nginx',fitting],
    start:{fixed:false,fault:false,mainCopy:'',siteCopy:'',edit:'',tested:false,port:8081,dir:'/var/www/html/old',livePort:80,liveDir:'/var/www/html',fitting:'',html:''},
    panels:s=>[
      ['На диске · Nginx',[
        ['Проверка',s.tested?'пройдена':s.fixed?'нужен новый тест':s.fault?'ошибка в строке 2':'не проведена',!s.tested],
        ['Резервные копии',Number(!!s.mainCopy)+Number(!!s.siteCopy)+' из 2',s.fault&&!s.mainCopy||s.tested&&!s.siteCopy],
        ['Порт сайта',String(s.port),s.tested&&s.port!==80],
        ['Каталог',s.dir,s.tested&&s.dir!==rootDir],
        ...(s.fitting?[['Примерочная',({draft:'нужна страница',saved:'страница готова',linked:'ссылка создана',live:'ссылка создана'})[s.fitting]]]:[])
      ]],
      ['Что видят продавцы',[
        ['Служба','работает'],
        ['Порт 80',s.livePort!==80?'нет соединения':s.liveDir===rootDir?'Коллекция пальто':'Welcome to nginx!',s.livePort!==80||s.liveDir!==rootDir],
        ['Редактор',s.fitting==='draft'?'index.html':s.edit==='main'&&!s.fixed?'nginx.conf':s.edit==='site'&&!siteSaved(s)?'client.conf':'закрыт'],
        ...(s.fitting?[['Порт 8081',s.fitting==='live'?'Примерочная открыта':'нет соединения',s.fitting!=='live']]:[])
      ]]
    ],
    run:edit,
    steps:[
      goal('Открывается чужая страница','Амина ждёт коллекцию пальто DAYMAYR. После правок на экране всё ещё приветствие Nginx. Запроси страницу целиком у 127.0.0.1 по HTTP, как в прошлом уроке.',
        'curl '+home,'Без флага заголовков curl выводит содержимое страницы.',saw('page:80')),
      alone('Проверь файлы на диске','Nginx пока обслуживает посетителей с прежними настройками. Проверь конфигурацию на диске. При ошибке ищи имя файла и номер строки.',
        'sudo nginx -t','У nginx есть режим проверки без запуска службы.',saw('invalid','valid')),
      goal('Найди опечатку','Прочти начало `/etc/nginx/nginx.conf`. Сверь вторую строку со справкой. Директива `worker_processes` задаёт число рабочих процессов, значение auto оставляет выбор серверу.',
        'head '+main,'Выведи первые строки через head или открой весь короткий файл через cat.',saw('main')),
      show('Сохрани исходник','Сохрани исходный конфиг для сравнения и отката правки. Эта копия тоже содержит опечатку. При восстановлении её потребуется проверить.',
        'sudo cp '+main+' '+main+'.bak',[['sudo cp','копирование в системной папке'],[main,'исходный файл'],['nginx.conf.bak','копия рядом с ним под другим именем']],s=>!!s.mainCopy),
      show('Открой файл','Открой основной конфиг на запись. В терминале nano сохраняет через Ctrl+O и Enter, выходит через Ctrl+X. Здесь следующая форма заменит эти действия.',
        'sudo nano '+main,[['sudo','позволяет сохранить правку'],['nano','текстовый редактор в терминале'],[main,'открыть оригинал, копию оставить как есть']],saw('open:main')),
      {...goal('Исправь вторую строку','В полях уже стоит вторая строка файла. Исправь имя директивы, оставь прежнее значение. Редактор сам поставит пробел и точку с запятой.',
        'worker_processes|auto','Верное имя — `worker_processes`. Сохрани автоматический выбор количества процессов.',saw('write:main')),
        set:{edit:'main'},form:[['directive','Имя директивы'],['value','Значение']],values:workerLine},
      alone('Прочти результат теста','Повтори проверку Nginx после сохранения. Успешный тест говорит о синтаксисе. Он ещё не гарантирует, что браузер получит нужный файл.',
        'sudo nginx -t','Проверь весь конфиг так же, как при поиске опечатки.',saw('valid')),
      goal('Что подключено','Основной файл подключает всё из `/etc/nginx/sites-enabled/`. Покажи подробный список этой папки. Стрелка укажет на исходник сайта в sites-available.',
        'ls -l /etc/nginx/sites-enabled/','Чтобы увидеть цель символической ссылки, запроси длинный список ls.',saw('link')),
      goal('Порт и каталог','Коллега уже заменил ссылку стандартного сайта ссылкой на client.conf. Прочти файл по пути за стрелкой. listen задаёт порт, root — папку с файлами сайта.',
        'cat '+client,'Используй cat и путь из предыдущего вывода.',saw('site')),
      goal('Сверь страницу клиента','Открой на диске `/var/www/client/html/index.html`. Проверь название коллекции и объявление кодировки UTF-8. Запомни папку с этой страницей.',
        'cat '+index,'Прочитай сам файл через cat, пока сайт ещё не обновлён.',saw('source')),
      alone('Копия второго файла','Сохрани исходный `/etc/nginx/sites-available/client.conf` рядом с ним, дописав .bak к имени. Копии в sites-enabled тоже попали бы в настройки.',
        'sudo cp '+client+' '+client+'.bak','Вспомни копирование основного конфига. Оба пути ведут в sites-available.',s=>!!s.siteCopy),
      alone('Подготовь правку сайта','Открой оригинал client.conf в sites-available для редактирования с правами администратора.',
        'sudo nano '+client,'Укажи редактору полный путь к оригиналу за стрелкой.',saw('open:site')),
      {...alone('Верни витрину','Укажи стандартный порт HTTP без явного номера в адресе и папку с проверенной страницей клиента. В поля впиши только значения.',
        '80|'+rootDir,'Обычный HTTP приходит на порт 80. Для root убери из пути к странице последнее имя index.html.',saw('write:site')),
        set:{edit:'site'},form:[['listen','listen · номер порта'],['root','root · папка сайта']],values:s=>[String(s.port),s.dir]},
      show('Примени после проверки','Файлы на диске изменились. Свяжи проверку и применение через `&&`. Nginx перечитает настройки только при успешном тесте. Текущие соединения смогут завершиться.',
        apply,[['sudo nginx -t','заново проверить изменённые файлы'],['&&','продолжить при успехе первой команды'],['sudo systemctl reload nginx','перечитать конфигурацию работающей службы']],(s,p)=>p==='reload'&&s.liveDir===rootDir&&s.livePort===80),
      alone('Что увидит Амина','Открой главную по HTTP на 127.0.0.1 без нестандартного порта. Сверь текст ответа с проверенным index.html. Одних заголовков недостаточно.',
        'curl '+home,'Запроси тело страницы через curl. Сравни кириллицу и заголовок.',(s,p)=>p==='page:80'&&s.liveDir===rootDir&&s.tested),
      {...alone('Страница примерочной','Амина открывает примерочную на порту 8081. В редакторе `/var/www/fitting/index.html` укажи кодировку как у клиента и заголовок «Примерочная открыта». Теги уже расставлены.',
        'UTF-8|Примерочная открыта','В начале страницы укажи UTF-8. В h1 впиши фразу без кавычек.',saw('html')),
        set:{fitting:'draft',edit:''},form:[['charset','<meta charset="…">'],['heading','<h1>…</h1>']]},
      goal('Подключи примерочную','Настройки готовы в `/etc/nginx/sites-available/fitting.conf`. Создай на этот файл символическую ссылку в `/etc/nginx/sites-enabled/`. Оставь витрину на порту 80.',
        'sudo ln -s '+fitting+' '+enabledDir,'С правами администратора передай ln ключ -s, путь к оригиналу и затем папку для ссылки.',(s,p)=>['linked','live'].includes(s.fitting)&&['linked','link'].includes(p)),
      alone('Открой примерочную','После подключения нового файла прошлый тест устарел. Проверь, можно ли применить настройки. Если всё верно, обнови работающую службу без перерыва в обслуживании.',
        apply,'Свяжи новый тест и перечитывание конфигурации через `&&`.',(s,p)=>p==='reload'&&s.fitting==='live'),
      alone('Проверка примерочной','Запроси по HTTP страницу с нового порта 8081 на 127.0.0.1. Найди объявление кодировки и русский заголовок в самом ответе.',
        'curl http://127.0.0.1:8081/','Для чтения страницы укажи адрес и порт без ключа -I.',(s,p)=>p==='page:8081'&&s.fitting==='live'&&s.liveDir===rootDir&&s.livePort===80&&s.tested)
    ],
    end:['Витрина и примерочная открыты','Каждый сайт отвечает на своём порту. Ссылка подключает файл, проверка выявляет ошибки в настройках, а запрос страницы показывает, какой текст получит посетитель.']
  }
  return {26:debian,27:website,12:services,20:editing}
}