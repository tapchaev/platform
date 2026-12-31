export default function chapter12(){
  const show=(name,text,cmd,parts,pass,extra)=>({name,help:'show',text,cmd,parts,pass,...extra})
  const goal=(name,text,cmd,hint,pass,extra)=>({name,help:'goal',text,cmd,hint,pass,...extra})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=tag=>(s,p)=>p===tag
  const stop=(error,out='')=>({error,out})
  const invalid=(field,error)=>({error,field})
  const admin=()=>stop('Для этой операции нужны права администратора. Укажи `sudo` перед программой, которая меняет систему.')
  const fields=c=>c.split('|').map(v=>v.trim())
  const yes=v=>/^(да|yes|y|вкл|on|включено)$/i.test(v)
  const no=v=>/^(нет|no|n|выкл|off|отключено)$/i.test(v)
  const capacity=(input,mib,defaultUnit='гиб')=>{
    const part=input.toLowerCase().replace(',','.').replace(/\s/g,'').match(/^(\d+(?:\.\d+)?)([a-zа-я]*)$/)
    if(!part)return false
    const n=Number(part[1]),unit=part[2]||defaultUnit
    const mb=Math.round(mib*1048576/1000000)
    if(['мб','mb'].includes(unit))return n===mb
    if(['миб','mib'].includes(unit))return n===mib
    return ['гиб','gib'].includes(unit)&&n*1024===mib
  }
  const disks=[
    ['sda','80G','disk','',''],['├─sda1','512M','part','vfat','/boot/efi'],
    ['├─sda2','512M','part','ext4','/boot'],['├─sda3','10G','part','ext4','/home'],
    ['├─sda4','40G','part','ext4','/var'],['├─sda5','2G','part','swap','[SWAP]'],
    ['└─sda6','27G','part','ext4','/']
  ]
  function layout(s,cmd){
    const args=cmd.match(/^lsblk(?: (?:-o ?|--output[ =])(\+?[\w,:]+))?( \/dev\/sda)?$/)
    if(!args)return null
    const defaults='NAME,MAJ:MIN,RM,SIZE,RO,TYPE,MOUNTPOINTS'
    const columns=(args[1]||defaults).replace(/^\+/,defaults+',').toUpperCase().split(',')
    const keys=['NAME','SIZE','TYPE','FSTYPE','MOUNTPOINTS','MAJ:MIN','RM','RO']
    const indices=columns.map(k=>keys.indexOf(k==='MOUNTPOINT'?'MOUNTPOINTS':k))
    if(indices.includes(-1))return stop('Проверь имена столбцов. В этой модели есть '+keys.join(', ')+'.')
    const rows=disks.map((row,i)=>[...row,'8:'+i,'0','0'])
    if(!args[2]&&s.mounted&&!s.stock)rows.push(['sr1','1M','rom','iso9660','/mnt','11:1','1','1'])
    const widths=indices.map(i=>[7,5,5,8,11,7,2,2][i])
    const out=[columns,...rows.map(row=>indices.map(i=>row[i]))].map(row=>row.map((v,i)=>v.padEnd(widths[i])).join(' ').trimEnd()).join('\n')
    const missing=[0,1,3,4].filter(i=>!indices.includes(i)).map(i=>keys[i])
    return missing.length?{out,more:'В выводе не хватает '+missing.join(', ')+'. Выбери столбцы через `-o`.'}:{out,proof:'layout'}
  }
  function diskSpace(s,cmd){
    const args=cmd.slice(3).split(' ')
    const path=/^\/var(?:\/www)?\/?$/.test(args.at(-1))?args.pop().replace(/\/$/,''):''
    const flags=args.map(x=>x==='--human-readable'?'-h':x==='--print-type'?'-T':x).join(' ')
    if(!['-h','-hT','-Th','-h -T','-T -h'].includes(flags))return null
    const row=(device,type,usage)=>device.padEnd(10)+' '+(flags.includes('T')?type.padEnd(8)+' ':'')+usage
    const lines=[row('Filesystem','Type',' Size  Used Avail Use% Mounted on')]
    if(!path)lines.push(
      row('/dev/sda6','ext4','  27G  1.4G   24G   6% /'),
      row('/dev/sda1','vfat',' 511M  5.9M  506M   2% /boot/efi'),
      row('/dev/sda2','ext4',' 470M   62M  374M  15% /boot'),
      row('/dev/sda3','ext4',' 9.8G   24K  9.3G   1% /home'))
    lines.push(row('/dev/sda4','ext4',s.stock?'  40G   31G  7.0G  82% /var':'  40G  190M   38G   1% /var'))
    if(!path&&s.mounted&&!s.stock)lines.push(row('/dev/sr1','iso9660',' 1.0M  1.0M     0 100% /mnt'))
    const site=path==='/var/www'
    return {out:lines.join('\n'),proof:site?'site':path?'var':'all',...(site&&s.stock?{patch:{spaceChecked:true}}:{})}
  }
  const powerOff='/usr/bin/systemctl poweroff --no-block'
  const setupPreview=[
    '#!/bin/bash','set -eu','id student >/dev/null','…',
    'keys=/home/student/.ssh/authorized_keys',
    '…','chmod 600 "$keys"',
    '…','student ALL=(root) NOPASSWD: '+powerOff,
    '…','ip addr add 192.168.56.42/24 dev "$ifname"','…','(END)'
  ].join('\n')
  const layoutCmd='lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINTS'
  const webReady=s=>s.nginx&&s.active
  const debian={
    prompt:s=>s.stock?'student@stock-02:~':s.boot?'student@install-01:~':'Debian 12 · Install',
    start:{net:false,user:false,disk:false,efi:false,data:false,root:false,written:false,boot:false,media:false,mounted:false,reviewed:false,approved:false,ssh:false,fresh:false,nginx:false,htop:false,active:false,stock:false},
    complete:['/dev/sr1','/mnt','/mnt/setup.sh','nginx','htop','ssh','/var/www'],
    panels:s=>[
      [s.stock?'stock-02 · склад':'install-01 · Debian 12',[
        ['Система',s.boot?'Загружена':s.written?'Базовая система записана':'Установщик · UEFI',!s.boot],
        ['Сеть',s.net?'Первый адаптер · DHCP':'Адреса нет',!s.net],
        ['Пользователь',s.user?'student с sudo':'Не задан'],
        ['Терминал панели',s.ssh?'Доступен по SSH':s.mounted?'Подключён носитель ключа':s.media?'Диск с ключом вставлен':'Недоступен',s.boot&&!s.ssh]
      ]],
      s.root&&!s.written?['install-01 · черновик · 80 ГиБ',[
        ['Загрузка','ESP и /boot по 512 МиБ'],
        ['Данные','/home 10 ГиБ · /var 40 ГиБ'],
        ['Остаток','swap 2 ГиБ · / ≈ 27 ГиБ']
      ]]:s.reviewed&&!s.ssh?['setup.sh · права student',[
        ['От имени','root · NOPASSWD'],
        ['Разрешено',powerOff]
      ]]:s.stock?['stock-02 · каталог сайта',[
        ['HTTP',webReady(s)?'200 · Nginx':'Служба остановлена',!webReady(s)],
        ['Замер для /var/www',s.spaceChecked?'7 ГиБ':'Нет замера'],
        ['Новые фото','8 ГиБ']
      ]]:['DAYMAYR · диск и сайт',[
        ['Диск',s.written?'80 ГиБ · GPT':s.disk?'80 ГиБ · черновик':'Пустой · 85,9 ГБ'],
        ['Загрузка',s.efi?'ESP и /boot · по 512 МиБ':'Нет разделов',s.disk&&!s.efi],
        ['Хранилище',s.data?'/home 10 ГиБ · /var 40 ГиБ':'Не распределено',s.efi&&!s.data],
        ['Остаток',s.root?'swap 2 ГиБ · / около 27 ГиБ':s.data?'Около 29 ГиБ':'Свободно'],
        ['HTTP',webReady(s)?'200 · Nginx':s.nginx?'Служба остановлена':'Нет веб-сервера',s.ssh&&!webReady(s)]
      ]]
    ],
    run(s,c,editor){
      if(editor&&s.stock&&s.spaceChecked){
        if(/^(нет|no)$/i.test(c))return {proof:'shortage'}
        if(/^(да|yes)$/i.test(c))return invalid('fits','Сравни Avail с объёмом фотографий. Разделу нужен ещё и запас под журналы.')
        return invalid('fits','Ответь «да» или «нет» по замеру места для витрины.')
      }
      if(editor&&s.reviewed&&s.reviewOpen&&!s.ssh){
        if(c==='q')return invalid('right','Просмотр уже закрыт. В поле укажи действие из правила NOPASSWD.')
        if(/^(?:выключение|выключить|отключение питания|poweroff|systemctl poweroff(?: --no-block)?)$/i.test(c))
          return {patch:{approved:true,reviewOpen:false},proof:'privilege'}
        return invalid('right','Посмотри, какое действие стоит после systemctl. NOPASSWD действует лишь для указанной команды с этими параметрами.')
      }
      if(editor){
        const values=fields(c),[a,b,d,e]=values,n=values.length
        if(n===3&&!s.net){
          if(!/^install$/i.test(a))return invalid('mode','Выбери текстовую установку Debian.')
          if(!/^(1|первый|адаптер 1)$/i.test(b))return invalid('nic','Второй адаптер оставлен для связи с панелью. Для установки нужен первый.')
          if(!/^dhcp$/i.test(d))return invalid('ip','Укажи автоматическую настройку сети через DHCP.')
          return {patch:{net:true}}
        }
        if(!s.net)return stop('Сначала запусти обычную установку с первым адаптером и автоматической настройкой сети.')
        if(n===3&&!s.user){
          if(a!=='install-01')return invalid('host','Сверь имя машины с карточкой. Отдельный домен не нужен.')
          if(b&&!/^(пусто|нет|пустой)$/i.test(b))return invalid('root','Оставь настройки пароля root пустыми. Личные пароли в тренажёр не вводи.')
          if(d!=='student')return invalid('login','Имя admin в этом установщике занято. Проверка ожидает обычного пользователя student.')
          return {patch:{user:true}}
        }
        if(n===2&&s.user&&!s.disk){
          if(!/^(вручную|manual)$/i.test(a))return invalid('mode','Выбери ручную разметку, чтобы задать размеры разделов.')
          if(!/^(?:85[.,]9\s*(?:гб|gb)|80\s*(?:гиб|gib))$/i.test(b))return invalid('disk','Только новый пустой диск install-01 на 80 ГиБ. Носитель с данными не подходит.')
          return {patch:{disk:true}}
        }
        if(n===4){
          if(!s.disk||s.written)return stop('Сначала выбери ручную разметку пустого учебного диска.')
          if(!s.efi){
            if(!/^(esp|efi|efi system partition|системный раздел efi)$/i.test(a))return invalid('esp','Для прошивки UEFI выбери системный раздел EFI.')
            if(!capacity(b,512,'миб'))return invalid('esize','Для ESP нужно 512 МиБ. В десятичных единицах это примерно 537 МБ.')
            if(!/^ext4$/i.test(d))return invalid('boot','Ядро хранится отдельно на /boot с ext4.')
            if(!capacity(e,512,'миб'))return invalid('bsize','Для /boot нужно 512 МиБ, как для ESP.')
            return {patch:{efi:true}}
          }
          if(!s.data){
            if(a!=='/home')return invalid('userdir','Начни с каталога домашних папок пользователей.')
            if(!capacity(b,10240))return invalid('home','Число без единиц означает ГиБ. Для /home также подойдут 10240 МиБ или 10737 МБ.')
            const mount=d.replace(/\/$/,'')
            if(mount==='/var/www')return invalid('service','У сайта будет свой раздел, а журналы /var/log останутся на корне. Выбери общий каталог /var.')
            if(mount==='/var/log')return invalid('service','У журналов будет свой раздел, а сайт /var/www останется на корне. Выбери общий каталог /var.')
            if(mount!=='/var')return invalid('service','Сайту /var/www и журналам /var/log нужен один раздел. Укажи их общий каталог.')
            if(!capacity(e,40960))return invalid('var','Сайту и журналам нужно 40 ГиБ. Для другого масштаба укажи единицу.')
            return {patch:{data:true}}
          }
          if(!/^(swap|раздел подкачки)$/i.test(a))return invalid('swap','Для подкачки выбери swap. Папка ей не нужна.')
          if(!capacity(b,2048))return invalid('size','Для подкачки нужны 2 ГиБ.')
          if(d!=='/')return invalid('root','У корня точка монтирования /.')
          if(!/^(остаток|всё|все|всё оставшееся место|max|remaining|100%)$/i.test(e))return invalid('left','Для корня оставь весь доступный остаток.')
          return {patch:{root:true}}
        }
        if(n===2&&s.root&&s.disk&&!s.written){
          if(a!=='install-01')return invalid('machine','Запись разрешена только на пустой диск учебной install-01.')
          if(!yes(b)&&!/^записать$/i.test(b))return invalid('write','Запись отменена. Сверь все шесть разделов и цель в окне установки.')
          return {patch:{written:true}}
        }
        if(n===3&&s.written&&!s.boot){
          if(!/^(ssh server|ssh|сервер ssh)$/i.test(a))return invalid('remote','Для удалённого входа нужна служба SSH.')
          if(!/^(standard system utilities|стандартные системные утилиты|standard)$/i.test(b))return invalid('system','Добавь стандартные системные утилиты Debian.')
          if(!no(d))return invalid('gui','При 2 ГиБ памяти сними выбор с графической среды и GNOME.')
          return {patch:{boot:true}}
        }
        if(n===2&&s.boot&&!s.media&&!s.stock){
          if(a!=='student')return invalid('login','Войди под обычным пользователем, которого создал при установке.')
          if(!/^(подключить диск с ключом|диск с ключом|ключ)$/i.test(b))return invalid('media','В панели выбери подключение учебного диска с ключом.')
          return {patch:{media:true}}
        }
        return stop('Сверь режим, имя машины и поля установщика. Здесь не нужны реальные пароли.')
      }
      if(!s.boot)return stop('Терминала пока нет. Сначала заверши установку в окне Debian.')
      const cmd=c.replace(/^sudo /,'').replace(/^apt-get /,'apt ')
      if(/^(?:mount |bash |apt (?:update|install)|systemctl (?:start|restart|enable))/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(cmd==='whoami')return {proof:'user',out:c.startsWith('sudo ')?'root':'student'}
      if(cmd==='hostname')return {proof:'host',out:s.stock?'stock-02':'install-01'}
      if(cmd==='systemctl is-active ssh'||cmd==='systemctl is-active ssh.service')return {proof:'daemon',out:'active'}
      if(/^mount (?:-o ro )?\/dev\/sr1 \/mnt\/?$/.test(cmd)){
        if(!s.media||s.stock)return stop('Вставь учебный диск с ключом в консоли install-01.')
        if(s.mounted)return stop('Уже подключено. Проверь содержимое setup.sh.')
        return {patch:{mounted:true},out:cmd.includes('-o ro')?'':'mount: /mnt: WARNING: source write-protected, mounted read-only.'}
      }
      if(cmd==='less /mnt/setup.sh'||cmd==='cat /mnt/setup.sh'){
        if(!s.mounted||s.stock)return stop('Подключи диск с ключом.', '/mnt/setup.sh: No such file or directory')
        return {proof:'script',patch:{reviewed:true},out:cmd.startsWith('less')?setupPreview:setupPreview.replace('\n(END)','')}
      }
      if(cmd==='bash /mnt/setup.sh'){
        if(s.stock||!s.mounted||!s.reviewed||!s.approved)return stop('Сначала отдельно прочитай скрипт с доверенного носителя и проверь, какое право он выдаёт. Запуска пока не было.')
        if(s.ssh)return stop('Панель уже подключена. Вместо повторного запуска проверь службу через `systemctl is-active ssh`.')
        return {patch:{ssh:true},proof:'connected',out:'DAYMAYR SSH ready'}
      }
      if(cmd==='apt update')return {patch:{fresh:true},proof:'index',out:'Reading package lists... Done\n3 packages can be upgraded.'}
      if(/^apt install /.test(cmd)){
        if(!s.fresh)return stop('Сначала обнови локальный индекс пакетов.')
        const list=cmd.split(' ').slice(2).filter(a=>a!=='-y')
        if(!list.length||!list.every(v=>['nginx','htop'].includes(v)))return null
        const nginx=s.nginx||list.includes('nginx'),htop=s.htop||list.includes('htop')
        return {patch:{nginx,htop,active:s.active||nginx&&!s.nginx},proof:'packages',out:[...new Set(list)].map(v=>s[v]?v+' is already the newest version.':'Setting up '+v+' ...').join('\n')}
      }
      if(/^systemctl (?:start|restart|enable --now) nginx(?:\.service)?$/.test(cmd)){
        if(!s.nginx)return stop('Сначала установи пакет nginx.','Failed to start nginx.service: Unit nginx.service not found.')
        return {patch:{active:true}}
      }
      if(/^systemctl (?:status|is-active) nginx(?:\.service)?(?: --no-pager)?$/.test(cmd)){
        const status=s.active?'active':'inactive'
        if(cmd.includes('is-active'))return {out:status,bad:!s.active,proof:s.nginx?'service':'',
          more:s.active?undefined:'Ответ inactive не объясняет причину. Проверь службу через `systemctl status nginx`.'}
        if(!s.nginx)return stop('Пакет ещё не установлен.','Unit nginx.service could not be found.')
        return {proof:'service',bad:!s.active,out:'● nginx.service - A high performance web server\n   Loaded: loaded (enabled)\n   Active: '+status+(s.active?' (running)':' (dead)')}
      }
      if(cmd.startsWith('lsblk'))return layout(s,cmd)
      if(cmd.startsWith('df '))return diskSpace(s,cmd)
      if(/^curl (?:-I|-sI|--head) http:\/\/(?:127\.0\.0\.1|localhost)\/?$/.test(cmd)){
        if(!webReady(s))return {proof:'offline',bad:true,out:'curl: (7) Failed to connect to 127.0.0.1 port 80: Connection refused'}
        return {proof:'http',out:'HTTP/1.1 200 OK\nServer: nginx/1.22.1\nContent-Type: text/html'}
      }
    },
    steps:[
      show('Старт с образа','Амина открывает вторую точку DAYMAYR. В учебной install-01 чистый диск и ISO Debian 12. Терминала ещё нет. Выбери текстовую установку и автоматический адрес на первом адаптере.','Install|1|DHCP',[['Install','обычная установка без графического интерфейса'],['1','первый адаптер для установки'],['DHCP','автоматическая выдача сетевых настроек']],s=>s.net,{form:[['mode','Пункт загрузочного меню'],['nic','Номер адаптера'],['ip','Настройка сети']]}),
      show('Доступ через sudo','Задай имя как в панели и создай student. Оставь пароль root пустым, чтобы Debian настроил sudo. Пароль обычной учётки в модели уже задан. Никаких секретов не вводи.','install-01|пусто|student',[['install-01','имя компьютера, домен оставляем пустым'],['пусто','оба поля root пропускаем, прямой вход root отключён'],['student','первый обычный пользователь']],s=>s.user,{form:[['host','Имя компьютера'],['root','Поле root · оставь пустым или напиши «пусто»'],['login','Логин первого пользователя']]}),
      goal('Сверь объём','Выбери ручную разметку пустого диска 80 ГиБ. Установщик показывает десятичные гигабайты, поэтому число в окне больше. При чужих данных остановись.','Вручную|85,9 ГБ','В режиме «Вручную» выбери размер из окна. Один ГиБ равен 1 073 741 824 байтам.',s=>s.disk,{form:[['mode','Способ разметки'],['disk','Объём пустого диска с единицами']]}),
      show('Два раздела загрузки','Выдели по 512 МиБ прошивке UEFI и ядру. Укажи назначение первого раздела и файловую систему для второго. В десятичных единицах это примерно по 537 МБ.','ESP|512|ext4|512',[['ESP','системный раздел EFI, будет подключён к /boot/efi'],['ext4','файловая система отдельного /boot'],['512','без суффикса размер читается в единицах поля']],s=>s.efi,{form:[['esp','Использовать первый как'],['esize','Размер первого, МиБ'],['boot','Тип для /boot'],['bsize','Размер /boot, МиБ']]}),
      goal('Отдели данные','Домашним папкам отдай 10 ГиБ, сайту и журналам вместе 40 ГиБ. В десятичных МБ это примерно 10737 и 42950. Оба раздела ext4. Укажи общий каталог сайта и журналов.','/home|10|/var|40','Сравни /var/www и /var/log. Размеры вводи в ГиБ или явно укажи другие единицы. В одном ГиБ 1024 МиБ.',s=>s.data,{form:[['userdir','Домашние папки'],['home','Размер, ГиБ'],['service','Сайт и журналы'],['var','Размер, ГиБ']]}),
      goal('Заверши черновик','Отведи 2 ГиБ подкачке. Она нужна при нехватке оперативной памяти и не требует папки. Весь остаток отдай корневой ext4.','swap|2|/|остаток','Подкачка — `swap`, примерно 2147 МБ. Для корня укажи косую черту и слово «остаток».',s=>s.root,{form:[['swap','Использовать как'],['size','Размер подкачки, ГиБ'],['root','Точка корня'],['left','Размер корня']]}),
      alone('Проверка перед записью','Сверь черновик. ESP и /boot по 512 МиБ, /home 10 ГиБ, /var 40 ГиБ, swap 2 ГиБ, / около 27 ГиБ. Записывай только на пустой диск учебной машины. При сомнении откажись.','install-01|да','Проверь имя и объём диска. Ответ «нет» сохраняет черновик.',s=>s.written,{form:[['machine','Имя учебной машины'],['write','Записать изменения · да / нет']]}),
      show('Сервер без рабочего стола','Базовая система записана. Дополнительные диски не сканируем. Выбери удалённый вход и стандартные утилиты. Графику отключи, у машины 2 ГиБ памяти. Модель завершит установку и перезапустится.','SSH server|standard system utilities|нет',[['SSH server','служба удалённого входа'],['standard system utilities','стандартные утилиты Debian'],['нет','снять выбор со среды рабочего стола и GNOME']],s=>s.boot,{form:[['remote','Сетевая служба'],['system','Набор утилит'],['gui','Графическая среда · да / нет']]}),
      goal('Первый вход','Войди через консоль под созданным пользователем. В панели VirtualBox выбери «Подключить диск с ключом». В Debian появится устройство /dev/sr1. Файлы ещё не открыты. Личные ключи не нужны.','student|Подключить диск с ключом','Вход под обычным пользователем. Выбери носитель именно этой учебной машины.',s=>s.media,{form:[['login','Пользователь'],['media','Действие в VirtualBox']]}),
      goal('Подключи носитель','Теперь в Debian смонтируй /dev/sr1 в пустую папку /mnt. Монтирование сделает файлы носителя доступными в этой папке. Предупреждение о режиме только для чтения здесь нормально.','sudo mount /dev/sr1 /mnt','Сначала укажи носитель, потом папку.',s=>s.mounted),
      show('Что получит права','Прочитай выдержки из setup.sh. Скрипт добавит ключ панели и внутренний адрес. Проверь также правило sudo для student. На сервере до запуска изучи весь файл и сверь источник.','less /mnt/setup.sh',[['less','просмотр без запуска. В модели закроется автоматически, на сервере выход по q'],['/mnt/setup.sh','файл на учебном носителе'],['(root) NOPASSWD','указанную команду можно выполнить от root без пароля']],(s,p)=>s.reviewed&&p==='script'),
      goal('Границы доступа','В setup.sh для student есть правило `NOPASSWD: '+powerOff+'`. Какое действие оно разрешает без пароля? Сверь глагол после systemctl.','выключение','Power off означает отключение питания. Параметр --no-block позволяет не ждать завершения.',saw('privilege'),{set:{reviewOpen:true},form:[['right','Выключение / перезагрузка / любые команды']]}),
      goal('Свяжи с панелью','Источник и права проверены. Только в модели install-01 выполни setup.sh с правами администратора. Панель сможет выключить эту машину.','sudo bash /mnt/setup.sh','Передай полный путь интерпретатору `bash` через `sudo`.',(s,p)=>s.ssh&&['connected','daemon'].includes(p)),
      alone('Обнови индекс','Вошёл через панель под student. Получи свежий список пакетов. Сами программы пока не обновляй.','sudo apt update','У `apt` запроси `update`. Изменение индекса требует прав администратора.',(s,p)=>s.fresh&&['index','packages'].includes(p),{checkNext:true}),
      alone('Подготовь витрину','Установи nginx для сайта и htop для наблюдения за процессами. На этой системе пакет запускает веб-сервер.','sudo apt install nginx htop','После `install` перечисли оба пакета.',(s,p)=>s.nginx&&s.htop&&p==='packages'),
      alone('Разметка в Linux','Выведи дерево диска с размерами, типами файловых систем и подключениями. Найди ESP и активную подкачку.',layoutCmd,'Попроси `lsblk` показать NAME,SIZE,FSTYPE,MOUNTPOINTS.',saw('layout')),
      alone('Реальный запас','Покажи размеры и свободное место всех смонтированных систем в удобных единицах. Флаг `-h` сам подбирает единицы для каждого числа (K, M, G). Подкачка здесь не появится.','df -h','Используй `df` без ограничения одной папкой. Чтобы видеть и типы файловых систем, добавь `-T`.',saw('all')),
      alone('Проверка магазина','Запроси заголовки главной страницы на локальном веб-сервере. Проверь код ответа и имя программы.','curl -I http://127.0.0.1','Вспомни флаг `-I` и адрес localhost.',(s,p)=>s.ssh&&s.htop&&p==='http'),
      alone('Другая машина','На новом stock-02 такая же разметка, но витрина склада не открывается. Nginx установлен. Проверь текущее состояние его службы.','systemctl is-active nginx','Спроси `systemctl`, активен ли nginx.',(s,p)=>s.stock&&p==='service',{set:{stock:true,active:false,media:false,mounted:false}}),
      alone('Восстанови ответ','Запусти веб-сервер склада и перепроверь локальный HTTP. Служба без ответа сайта не решит задачу.','sudo systemctl start nginx && curl -I http://localhost','Запусти службу, затем повтори проверку заголовков.',(s,p)=>s.stock&&s.active&&p==='http'),
      alone('Поместится ли коллекция','Фотографу на складе нужно ещё 8 ГиБ. Передай команде проверки места путь /var/www, чтобы определить раздел именно этой папки. Смотри на Avail.','df -h /var/www','К проверке места добавь путь каталога сайта.',(s,p)=>s.stock&&s.active&&p==='site',{more:'Передай путь к самому каталогу сайта, чтобы узнать, на каком он разделе.'}),
      alone('Ответ фотографу','Можно ли сейчас загрузить всю партию на stock-02? Учти свободное место на разделе сайта.','нет','Сравни размер партии с доступным объёмом, а не с полным размером раздела.',(s,p)=>s.stock&&s.active&&s.spaceChecked&&p==='shortage',{form:[['fits','Загружать все фото · да / нет']]})
    ],
    end:['Сайт отвечает, место проверено','На складе 7 ГиБ свободно, партия в 8 ГиБ не поместится. На install-01 отдельно проверь вход student, SSH, подкачку, все точки монтирования, пакеты и HTTP.']
  }

  const app='10.10.10.2',db='10.10.10.3'
  const note='/root/network_test.txt',blog='/var/www/blog',archive='/tmp/blog_backup.tar.gz'
  const pageNames=['index.html','about.html','contact.html']
  const remote='student@'+app
  const fingerprint='SHA256:AKicVsvAVNGGeL7jCHJLV7qfXe0S9mO6gOsw8zwG4p0'
  const hostKey='ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'
  const theKey='~/.ssh/id_ed25519.pub'
  const keyTarget='~/.ssh/authorized_keys'
  const address=(cmd,ip)=>{
    if(cmd==='hostname -I')return {proof:'address',out:ip}
    if(!/^ip (?:-4 )?(?:-br(?:ief)? )?(?:a|addr|address)(?: show)?(?: (?:dev )?ens19)?$/.test(cmd))return null
    return {proof:'address',out:cmd.includes('-br')?'ens19            UP             '+ip+'/24':'3: ens19: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP\n    inet '+ip+'/24 brd 10.10.10.255 scope global ens19'}
  }
  const probe=(cmd,ip,connected)=>{
    const args=cmd.replace(/^ping (?:-4 )?/,'').replace(/-c(?=[1-5])/,'-c ').split(' ')
    const first=args[0]==='-c',dest=first?args[2]:args[0],n=Number(first?args[1]:args[2])
    if(args.length!==3||!first&&args[1]!=='-c'||!Number.isInteger(n)||n<1||n>5)return stop('Ограничь пробу через -c. В учебной сети можно отправить от одного до пяти пакетов.')
    if(![app,db].includes(dest))return stop('Этот тренажёр моделирует только два внутренних адреса магазина.')
    const self=dest===ip,ok=self||connected
    const lines=['PING '+dest+' ('+dest+') 56(84) bytes of data.']
    if(ok)for(let i=1;i<=n;i++)lines.push('64 bytes from '+dest+': icmp_seq='+i+' ttl=64 time='+(self?'0.026':'0.4'+i+'2')+' ms')
    else lines.push('From '+ip+' icmp_seq=1 Destination Host Unreachable')
    lines.push('','--- '+dest+' ping statistics ---',n+' packets transmitted, '+(ok?n:0)+' received, '+(ok?0:100)+'% packet loss')
    return {proof:self?'self':ok?'peer'+n:'unreachable'+n,bad:!ok,out:lines.join('\n'),
      patch:{probe:dest+' · '+(ok?n:0)+' из '+n+' · потери '+(ok?0:100)+'%'}}
  }
  const makeArchive='tar -czf '+archive+' -C '+blog+' .'
  const checkArchive='tar -tzf '+archive
  const hasPages=s=>pageNames.every(f=>s.pages[f])
  const archived=s=>hasPages(s)&&pageNames.every(f=>s.pages[f]===s.backup[f])
  const host=s=>s.side==='db'?'db-server':'app-server'
  const network={
    start:{linked:false,practice:false,side:'app',probe:'',pair:false,public:false,added:false,trustedKey:'',challenge:false,known:false,note:false,nano:false,dir:false,pages:{},backup:{},prefix:''},
    prompt:s=>s.challenge?'Continue connecting?':'student@'+host(s)+':~',
    complete:[app,db,remote,theKey,keyTarget,'/etc/ssh/ssh_host_ed25519_key.pub',note,blog,archive,...pageNames.map(f=>blog+'/'+f)],
    panels(s){
      const topology=[s.practice?'Сеть практики · 10.10.10.0/24':'Схема Proxmox · две машины',[
        ['Консоль',host(s)+(s.side==='ssh'?' по SSH':'')],
        ...(s.probe?[['Последний ping',s.probe,s.probe.includes('100%')]]:[]),
        ['Приложение',s.practice?app:'app-server · vmbr1'],
        ['База данных',s.practice?db:'db-server · '+(s.linked?'vmbr1':'vmbr2'),!s.linked],
        ['Между машинами',s.linked?'Один сегмент':'Разные мосты',!s.linked]
      ]]
      if(s.challenge)return [['app-server · ED25519',[
        ['Консоль',s.trustedKey],
        ['Запрос SSH',fingerprint,s.trustedKey!==fingerprint]
      ]],topology]
      if(s.declined)return [['db-server · SSH',[
        ['Состояние','Предыдущий запрос закрыт. Вход отменён.',true],
        ['Если сервер проверен','В этом же поле повтори ssh '+remote],
        ['Перед ответом yes','Дождись нового запроса и снова сравни отпечатки. При расхождении сообщи администратору.']
      ]],topology]
      return [topology,['DAYMAYR · доступ и блог',[
        ['Ключ базы',s.added?'Открытый ключ добавлен':s.pair?'Пара на db-server':'Ещё не создан',!!s.trustedKey&&!s.added],
        ['Узел SSH',s.known?'Отпечаток подтверждён':s.added?'Открой сеанс с db-server':'Не проверен',s.practice&&!s.known],
        ['Записка',s.note?'На app-server':'Нет',s.known&&!s.note],
        ['Страницы',Object.keys(s.pages).length+' из 3',s.note&&!hasPages(s)],
        ['Архив',archived(s)?'Все страницы':Object.keys(s.backup).length?'Неполный':'Не создан',(s.prefix||Object.keys(s.pages).length>=2)&&!archived(s)]
      ]]]
    },
    run(s,c,editor){
      if(s.challenge){
        if(!editor)return stop('Сверь отпечатки и ответь в поле клиента SSH.')
        if(c.includes('&&'))return invalid('answer','Клиент SSH ждёт отдельный ответ. Убери `&&` и команды оболочки.')
        if(/^(?:no|нет)$/i.test(c))return {patch:{challenge:false,declined:true},out:'Host key verification failed.',...invalid('answer','Вход отменён. Если сервер проверен, в этом же поле повтори `ssh '+remote+'` с db-server. При расхождении сообщи администратору.')}
        if(c!=='yes'&&c!==fingerprint)return invalid('answer','Сравни отпечаток с доверенной консолью app-server. При совпадении введи yes, при расхождении откажись через no.')
        if(s.trustedKey!==fingerprint)return invalid('answer','Отпечатки различаются. Откажись через no и сверь ключ с администратором.')
        return {patch:{known:true,challenge:false,side:'ssh'},proof:'accepted',out:"Warning: Permanently added '10.10.10.2' (ED25519) to the list of known hosts.\nWelcome to Ubuntu 24.04 LTS"}
      }
      if(editor&&s.added&&!s.known&&['yes','no',fingerprint].includes(c))return invalid('answer','Сейчас открыта оболочка db-server. Повтори `ssh '+remote+'` и дождись запроса SSH.')
      if(editor&&!s.practice&&c.includes('|')){
        const [name,bridge,...extra]=fields(c)
        if(name!=='db-server')return invalid('guest','В модели разрешено менять только внутренний адаптер db-server.')
        if(extra.length||bridge!=='vmbr1')return invalid('bridge','Сверь имя внутреннего моста с app-server.')
        return {patch:{linked:true}}
      }
      if(editor&&s.practice&&c.split('|').length===3){
        const [a,b,d]=fields(c)
        if(s.side==='db'){
          if(!s.public)return stop('Прочитай только открытый ключ на db-server. В форме укажи имя файла, без содержимого.')
          if(![theKey,'/home/student/.ssh/id_ed25519.pub','id_ed25519.pub'].includes(a))return invalid('src','Источник должен оканчиваться на .pub. Закрытый ключ остаётся на db-server.')
          if(![keyTarget,'/home/student/.ssh/authorized_keys'].includes(b))return invalid('dst','Укажи путь к authorized_keys пользователя student на app-server.')
          if(!/^(добавить|добавить строку|append|>>)$/i.test(d))return invalid('mode','Сохрани существующий ключ лаборатории. Добавь отдельную строку в authorized_keys.')
          return {patch:{added:true}}
        }
        if(s.side==='ssh'){
          if(!s.dir||!s.nano)return stop('Сначала установи nano и создай /var/www/blog на сервере приложения.')
          if(!pageNames.includes(a))return invalid('file','В папке блога ожидаются index.html, about.html и contact.html. Проверь имя.')
          if(!/^h[1-6]$/i.test(b))return invalid('tag','Нужен тег заголовка h1–h6 без скобок. Тег title для этого не подходит.')
          if(!d||/[<>]/.test(d))return invalid('title','Введи непустой текст заголовка без разметки.')
          return {patch:{pages:{...s.pages,[a]:'<'+b+'>'+d+'</'+b+'>'}}}
        }
        return null
      }
      // После отказа клиент разрешает в том же поле только повторное подключение.
      if(editor&&!(s.added&&!s.known&&s.side==='db'&&c.startsWith('ssh ')))return
      const cmd=c.replace(/^sudo /,'')
      const ip=s.side==='db'?db:app
      if(cmd==='hostname')return {proof:'hostname',out:host(s)}
      if(cmd.startsWith('ip ')||cmd==='hostname -I')return address(cmd,ip)
      if(cmd.startsWith('ping '))return probe(cmd,ip,s.linked)
      if(!s.practice)return null
      if(cmd===hostKey||cmd==='ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub'){
        if(s.side!=='app')return stop('Эталон ключа хоста получают в доверенной консоли app-server до первого подключения.')
        return {proof:'fingerprint',patch:{trustedKey:fingerprint},out:'256 '+fingerprint+' root@app-server (ED25519)'}
      }
      if(cmd.startsWith('ssh-keygen ')){
        if(s.side!=='db'||c.startsWith('sudo '))return stop('Ключ нужен пользователю student на db-server. Не создавай его от root или на принимающей машине.')
        if(!/^ssh-keygen -t ed25519(?: -f (?:~|\/home\/student)\/\.ssh\/id_ed25519)?(?: -C (?:student@db-server|db-server))?$/.test(c))return stop('Выбери тип ed25519 и стандартное свободное имя в домашней папке student.')
        if(s.pair)return stop('Пара уже есть. Не заменяй ключи. Выведи открытый ключ через `cat ~/.ssh/id_ed25519.pub`.')
        return {patch:{pair:true},proof:'created',out:'Generating public/private ed25519 key pair.\nYour identification has been saved in /home/student/.ssh/id_ed25519\nYour public key has been saved in /home/student/.ssh/id_ed25519.pub'}
      }
      if(/^cat (?:~|\/home\/student)\/\.ssh\/id_ed25519(?:\.pub)?$/.test(cmd)){
        if(!cmd.endsWith('.pub'))return stop('Закрытый ключ нельзя показывать или передавать. Для переноса нужен файл с окончанием .pub.')
        if(!s.pair||s.side!=='db')return stop('Проверь, что пара создана на db-server от имени student.')
        return {proof:'public',patch:{public:true},out:'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI… student@db-server'}
      }
      if(c.startsWith('ssh ')){
        if(s.side!=='db')return stop('Сейчас ты на app-server. Вернись на db-server через `exit`, затем выполни удалённую команду.')
        if(!s.linked)return stop('Сначала проверь связь между машинами.')
        if(!s.added)return stop('Сеть работает, но сервер ещё не знает открытого ключа student.',remote+': Permission denied (publickey).')
        const ssh=c.match(/^ssh (?:-i ~\/\.ssh\/id_ed25519 )?(?:student@)?10\.10\.10\.2(?: (.+))?$/)
        if(!ssh)return stop('Разрешён только вход student на внутренний адрес приложения. Проверку ключа хоста не отключай.')
        if(!s.known){
          if(!s.trustedKey||ssh[1])return stop('Перед удалённой командой выполни обычный вход и сверь отпечаток.')
          // До ответа клиента вход не состоялся. Правую часть && выполнять нельзя.
          return {patch:{challenge:true,declined:false},proof:'challenge',halt:true,more:'Снова открыт запрос SSH. Сверь оба отпечатка в панели app-server. В этом же поле замени команду на ответ.',out:"The authenticity of host '10.10.10.2 (10.10.10.2)' can't be established.\nED25519 key fingerprint is "+fingerprint+'.\nAre you sure you want to continue connecting (yes/no/[fingerprint])?'}
        }
        if(!ssh[1])return {patch:{side:'ssh'},proof:'session',halt:true,out:'Welcome to Ubuntu 24.04 LTS',more:'Сеанс открыт. Для разовой команды вернись через `exit` и передай команду после адреса SSH.'}
        if(/^(['"]?)sudo (?:-n )?cat \/root\/network_test\.txt\1$/.test(ssh[1])){
          return s.note?{proof:'remote-note',out:'Сеть работает!'}:stop('Записка на app-server ещё не создана.')
        }
        return null
      }
      if(s.side!=='ssh')return s.known?stop('Ты на db-server. Для работы на приложении снова войди через `ssh '+remote+'`.'):null
      if(c==='sudo exit'||c==='sudo logout')return stop('Удалённая оболочка всё ещё открыта. Заверши её командой `exit` без sudo. Запущенная через sudo программа не может закрыть родительскую оболочку.')
      // Как и запрос подтверждения SSH, выход останавливает цепочку в текущей оболочке.
      if(c==='exit'||c==='logout')return {patch:{side:'db'},proof:'logout',halt:true,out:'logout\nConnection to 10.10.10.2 closed.',more:'Сеанс завершён. Следующую команду введи отдельной строкой на db-server. Для возврата на приложение повтори `ssh '+remote+'`.'}
      if(cmd.endsWith('> '+note)||cmd.endsWith('| tee '+note))return stop('Перенаправление выполняет оболочка student. Права нужны процессу записи, передай строку через sudo tee.','bash: /root/network_test.txt: Permission denied')
      if(/^echo (?:'Сеть работает!'|"Сеть работает!") \| sudo tee \/root\/network_test\.txt$/.test(c))return {patch:{note:true},out:'Сеть работает!'}
      if(cmd==='cat '+note)return c.startsWith('sudo ')?s.note?{proof:'local-note',out:'Сеть работает!'}:stop('Пока нет записки.'):admin()
      if(/^(?:apt(?:-get)? install|mkdir )/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(/^apt(?:-get)? install (?:-y )?nano(?: -y)?$/.test(cmd))return {patch:{nano:true},out:s.nano?'nano is already the newest version.':'Setting up nano (7.2-2ubuntu0.1) ...'}
      if(/^mkdir (?:-p )?\/var\/www\/blog\/?$/.test(cmd))return {patch:{dir:true}}
      if(cmd==='ls '+blog||cmd==='ls '+blog+'/')return {proof:'files',out:Object.keys(s.pages).sort().join('  ')}
      const create=cmd.match(/^tar -?(?:czf|zcf) \/tmp\/blog_backup\.tar\.gz (\/var\/www\/blog\/?|-C \/var\/www(?:\/blog\/? \.|\/? blog\/?))$/)
      if(create){
        if(!s.dir)return stop('Для архива нужна исходная папка.','tar: /var/www/blog: Cannot open: No such file or directory')
        if(c.startsWith('sudo '))return stop('Страницы доступны для чтения. Сохрани новый архив от student, чтобы этот пользователь мог обновить его.')
        const absolute=create[1].startsWith('/')
        const prefix=absolute?'var/www/blog/':cmd.endsWith(' .')?'./':'blog/'
        return {patch:{backup:{...s.pages},prefix},out:absolute?"tar: Removing leading `/' from member names":''}
      }
      if(/^tar -?(?:tzf|ztf|tf) \/tmp\/blog_backup\.tar\.gz$/.test(cmd)){
        if(!s.prefix)return stop('Архив пока не создан. Сначала упакуй папку.')
        return {proof:'archive',out:[s.prefix,...Object.keys(s.backup).map(f=>s.prefix+f)].join('\n')}
      }
    },
    steps:[
      show('Адрес приложения','Амина открывает вторую точку DAYMAYR. В учебной схеме Proxmox есть две гостевые машины. Ты на app-server. Узнай внутренний IPv4-адрес.','ip a',[['ip','настройки сети Linux'],['a','сокращение address'],['inet и /24','адрес и длина префикса сети']],saw('address')),
      show('Почему нет ответа','С app-server отправь четыре пакета базе по адресу 10.10.10.3. Сравни transmitted и received. При потере всех пакетов проверь, куда подключены машины.','ping -c 4 '+db,[['ping','проверить отклик ICMP'],['-c 4','остановиться после четырёх запросов'],[db,'адрес соседа, не свой адрес']],saw('unreachable4'),{more:'Нужны четыре запроса к базе. Ответ от самого приложения не проверит связь.'}),
      show('Исправь сеть','Потери 100% — ни одного ответа. У гостей разные мосты. Мост соединяет адаптеры внутри сегмента. Переведи внутренний адаптер базы на мост приложения. Внешние интерфейсы не трогай.','db-server|vmbr1',[['db-server','гостевая машина базы'],['vmbr1','внутренний мост приложения в модели Proxmox']],s=>s.linked,{form:[['guest','Машина'],['bridge','Network Device · Bridge']]}),
      goal('Повтори пробу','Ещё раз отправь четыре пакета с приложения на 10.10.10.3. Ожидаем четыре ответа. Это подтверждает связь по IP, но служба базы ещё не проверена.','ping -c 4 '+db,'Используй ограничение числа пакетов `-c`.',saw('peer4')),
      show('Ключ хоста','В практике обе машины VirtualBox уже в одной сети. В доверенной консоли app-server узнай отпечаток открытого ключа хоста. Он поможет узнать приложение при первом входе с базы.',hostKey,[['ssh-keygen -l','показать отпечаток'],['-f','выбрать файл'],['ssh_host_ed25519_key.pub','открытый ключ сервера, не пользователя']],(s,p)=>s.trustedKey&&p==='fingerprint',{set:{practice:true}}),
      alone('Проверь обратный путь','Теперь открыта консоль db-server. Проверь связь в другую сторону двумя пакетами. Адрес приложения 10.10.10.2.','ping -c 2 '+app,'Укажи адрес приложения, а не адрес базы.',(s,p)=>s.side==='db'&&p==='peer2',{set:{side:'db'}}),
      show('Учебная пара','Создай пару ключей для student на db-server. Стандартное имя свободно. Модель принимает настройки учебной пары без ввода секретов. При запросе перезаписи остановись.','ssh-keygen -t ed25519',[['ssh-keygen','создать пару ключей текущего пользователя'],['-t ed25519','тип ключа'],['id_ed25519','закрытая часть остаётся на db-server']],(s,p)=>s.pair&&['created','public'].includes(p)),
      goal('Какую часть переносить','Выведи открытую часть ключа из ~/.ssh. У неё то же имя с окончанием .pub. Модель показывает сокращение и сохраняет ссылку на учебный ключ.','cat '+theKey,'Прочитай `id_ed25519.pub` под student. Файл без суффикса не открывай.',saw('public')),
      show('Сохрани доступ панели','В редакторе двух консолей укажи источник открытого ключа на базе и файл на приложении. Добавь отдельную строку. Имеющийся ключ лаборатории должен остаться.',theKey+'|'+keyTarget+'|добавить',[['.pub','передаётся только открытая часть'],['authorized_keys','кому разрешён вход под student'],['добавить','сохранить прежние строки файла']],s=>s.added,{form:[['src','db-server · путь к открытому ключу'],['dst','app-server · файл разрешённых ключей'],['mode','Добавить или заменить']]}),
      show('Первый вход','С базы подключись к приложению под student. Остановись на вопросе SSH. Ответ вводят отдельно после сверки отпечатков.','ssh '+remote,[['ssh','открыть удалённую оболочку'],['student@','пользователь на принимающем сервере'],[app,'адрес приложения'],['Команда после адреса','в кавычках можно передать одну команду вместо открытия оболочки']],(s,p)=>s.challenge&&p==='challenge'),
      goal('Узнай сервер','Сверь обе строки ED25519 целиком. При расхождении введи no и сообщи администратору. Продолжай только при совпадении.','yes','После отказа в том же поле повтори вход с db-server. Ответь `yes` только при совпадении отпечатков.',(s,p)=>s.known&&s.side==='ssh'&&p==='accepted',{form:[['answer','Ответ SSH · yes / no / отпечаток · после no ввод команды входа']]}),
      goal('Оставь записку','Вход по SSH подтверждён. Для дежурного на app-server запиши «Сеть работает!» в новый /root/network_test.txt вне сайта. Права нужны процессу записи.',"echo 'Сеть работает!' | sudo tee "+note,'Передай текст в одинарных кавычках через `echo` и запиши его с помощью `sudo tee`.',s=>s.note),
      goal('Подготовь блог','Амина хочет разместить адрес новой точки в блоге. На app-server установи редактор nano и создай /var/www/blog для страниц.','sudo apt install nano && sudo mkdir -p '+blog,'Примени `apt install` и затем `mkdir -p`. Проверь, что приглашение всё ещё указывает на app-server.',s=>s.nano&&s.dir,{more:'Нужны редактор и папка. Проверь, что уже готово на app-server.'}),
      show('Заголовок страницы','В учебном редакторе nano открыт каталог блога с правом записи. Создай главную страницу index.html с видимым заголовком. Редактор сам закроет тег.','index.html|h1|Коллекция DAYMAYR',[['index.html','файл главной страницы'],['h1','заголовок первого уровня'],['Коллекция DAYMAYR','текст внутри тега']],s=>!!s.pages['index.html'],{form:pageForm()}),
      goal('О магазине','В том же каталоге создай about.html с заголовком об истории магазина. Придумай свой текст.','about.html|h1|О магазине','Укажи имя файла, тег h1 и непустой заголовок.',s=>!!s.pages['about.html'],{form:pageForm()}),
      show('Пробный архив','Сделай архив первых двух страниц в /tmp/blog_backup.tar.gz. Пока это промежуточный снимок. Файл сохраняется за пределами исходной папки.',makeArchive,[['tar -czf','создать архив с gzip и указать имя файла'],[archive,'временный архив'],['-C '+blog,'перейти в папку блога перед упаковкой'],['.','включить её содержимое']],s=>!!s.backup['index.html']&&!!s.backup['about.html']),
      alone('Новое поручение','Амина просит добавить контакты. Создай contact.html с заголовком для посетителей. Существующий архив сам не обновится.','contact.html|h1|Как нас найти','Укажи имя в единственном числе, тег заголовка и текст.',hasPages,{form:pageForm()}),
      alone('Что забыли упаковать','Проверь состав пробного архива без распаковки. Сравни список с тремя страницами в каталоге.',checkArchive,'Запроси у `tar` список файлов внутри архива с gzip.',saw('archive')),
      alone('Обнови копию','Заново упакуй папку в тот же учебный архив и проверь его содержимое. Внутри должны быть все три страницы.',makeArchive+' && '+checkArchive,'Повтори создание архива и выведи его список без распаковки.',(s,p)=>archived(s)&&p==='archive',{more:'Проверь, что архив пересобран после добавления contact.html. Затем снова выведи список.'}),
      alone('Вернись на базу','Закончи удалённый сеанс. По приглашению убедись, что вернулся на db-server.','exit','Команда выхода из текущей оболочки — `exit`.',(s,p)=>s.side==='db'&&['logout','hostname'].includes(p)),
      alone('Чтение с другой машины','С db-server одной командой SSH прочитай /root/network_test.txt на приложении без диалога. Если потребуется пароль, `sudo -n` завершится отказом. На стенде чтение разрешено.',"ssh "+remote+" 'sudo -n cat "+note+"'","Передай удалённую команду чтения в кавычках после адреса SSH. Флаг -n относится к sudo.",(s,p)=>s.side==='db'&&s.known&&s.added&&s.note&&s.nano&&archived(s)&&p==='remote-note')
    ],
    end:['Обе машины на связи','Проверены оба направления, вход по ключу, записка и актуальный архив блога. В практике начинай с готовых машин. Если архив в /tmp пропал после запуска, собери его заново из /var/www/blog.']
  }
  function pageForm(){return [['file','Имя файла в /var/www/blog'],['tag','Тег без скобок'],['title','Текст заголовка']]}
  return {39:debian,16:network}
}