// Keys are the permanent export IDs. Display numbers come from path.mjs.
// Examples are simulated, never passed to a shell. Only these 29 override the export.
function folder(name,items,extra){
  // The result should match the requested format when a learner adds a flag.
  const list=items.split('  ')
  const rows=list.map(file=>file.includes('.')?'-rw-r--r-- 1 student student 0 '+file:'drwxr-xr-x 2 student student 4096 '+file).join('\n')
  const also=['ls '+extra,'ls -C '+name]
  const other={}
  for(const path of [name,extra]){
    other['ls -1 '+path]=list.join('\n')
    other['ls -a '+path]='.  ..  '+items
    other['ls -l '+path]=rows
    other['ls -al '+path]=other['ls -la '+path]='drwxr-xr-x 2 student student 4096 .\ndrwxr-xr-x 6 student student 4096 ..\n'+rows
  }
  return {directory:name,also,other}
}
function exercise(task,command,output,hint,more,success,options={}){
  return {task,command,output,hint,more,success,...options}
}
const archive='/var/backups/istore-backup-$(date +%F).tar.gz'
const homeList='drwxr-xr-x 4 d.ivanov d.ivanov 4096 .\ndrwxr-xr-x 3 root root 4096 ..\n-rw-r--r-- 1 d.ivanov d.ivanov 0 .env_vars\ndrwxr-xr-x 2 d.ivanov d.ivanov 4096 backups\ndrwxr-xr-x 4 d.ivanov d.ivanov 4096 projects'
export const changes={
  38:exercise(
    'На сервере лежит программа /usr/bin/curl. Узнай, какой пакет её принёс.',
    'dpkg -S /usr/bin/curl','curl: /usr/bin/curl',
    'Список установленного ведёт dpkg. У него есть флаг, который по файлу находит пакет.',
    'Флаг — заглавная S, от search. После него полный путь к файлу.',
    'Слева от двоеточия имя пакета: curl. Теперь понятно, что обновлять, если с этой программой что-то не так.'),
  3:exercise(
    'Саид, дизайнер спрашивает, куда складывать логотипы. Ты в ~/daymayr_project. Покажи, что лежит внутри assets, прямо отсюда.',
    'ls assets','fonts  images  styles',
    'Вспомни, как мы смотрели список файлов. Для этого можно остаться в папке проекта.',
    'Набери ls, поставь пробел и допиши имя папки, в которую хочешь заглянуть.',
    'Видишь папку fonts? Она появилась минуту назад. Дизайнеру можно ответить «Логотипы клади в assets/images, шрифты в assets/fonts».',
    folder('assets','fonts  images  styles','~/daymayr_project/assets')),
  4:exercise(
    'Амина пишет «Все три снимка на месте?» Они в новом черновике, ты уже в папке ~/project_catalog. Покажи, что лежит в images.',
    'ls images','photo1.jpg  photo2.png  photo3.gif',
    'Как мы смотрели содержимое папки со скриптами? Здесь тот же приём, только папка другая.',
    'Начни с ls. Поставь пробел и напиши имя папки со снимками.',
    'Все три снимка на месте. И первый остался в images, как просила Амина.',
    folder('images','photo1.jpg  photo2.png  photo3.gif','~/project_catalog/images')),
  11:exercise(
    'У нового разработчика магазина теперь своё место, /home/d.ivanov. Он пишет «Только что создал .env_vars, а в списке его нет». Ты в его папке. Покажи всё, что здесь лежит, включая скрытые файлы.',
    'ls -a','.  ..  .env_vars  backups  projects',
    'Присмотрись к точке перед env_vars. Вспомни, почему обычный список пропускает такие имена.',
    'К ls добавь флаг со значением «всё». Возьми первую букву английского all.',
    'Вот и .env_vars. Никуда он не пропадал, просто обычный список пропустил имя с точкой.',
    {also:['ls --all','ls -a .','ls -a ~','ls -a ~/','ls --all .'],
     other:{'ls -la':homeList,'ls -al':homeList,'ls -la .':homeList,'ls -la ~':homeList,'ls -al ~':homeList,'ls -A':'.env_vars  backups  projects'}}),
  35:exercise(
    'Ссылка на пальто готова. Ты всё ещё в ~/project_catalog. Выведи подробный список папки images и проверь, куда она ведёт.',
    'ls -l images','total 0\nlrwxrwxrwx 1 student student 18 Nov  2 10:15 coat.jpg -> ../winter/coat.jpg\nlrwxrwxrwx 1 student student 19 Oct 21 09:26 cover.jpg -> ../autumn/cover.jpg\n-rw-r--r-- 1 student student  0 Oct 19 17:05 photo1.jpg\n-rw-r--r-- 1 student student  0 Oct 19 17:05 photo2.png\n-rw-r--r-- 1 student student  0 Oct 19 17:05 photo3.gif',
    'В подробном списке рядом с именем ссылки есть стрелка.',
    'У ls за длинный формат отвечает строчная латинская l. После флага укажи папку.',
    'Справа от стрелки путь к пальто. Первая буква строки, l, тоже выдаёт ссылку.',
    {also:['ls -l images/','ls -l ./images'],other:{'ls -l images/coat.jpg':'lrwxrwxrwx 1 student student 18 Nov  2 10:15 images/coat.jpg -> ../winter/coat.jpg'}}),
  36:exercise(
    'В магазине появился второй сервер. На нём тоже есть make-cover, но снимки выходят старого размера. Узнай полный путь к файлу, который там запускается.',
    'which make-cover','/usr/bin/make-cover',
    'Вспомни, как мы узнавали, какую программу запустит терминал по имени.',
    'Для поиска в PATH подойдёт which. Передай имя программы без пути.',
    'Запускается системная, из /usr/bin. Новую в /usr/local/bin на этот сервер ещё не поставили.',
    {also:['command -v make-cover','type -P make-cover'],other:{'which -a make-cover':'/usr/bin/make-cover\n/bin/make-cover'}}),
  41:exercise(
    'Аслан Алиев вышел на работу. Учётку aslan.a мы завели, а в команду разработчиков точно добавили? Покажи его группы.',
    'groups aslan.a','aslan.a : aslan.a developers',
    'Проверь членство в группах конкретного сотрудника.',
    'Укажи логин после groups. Без логина увидишь свои группы.',
    'В списке есть developers. Аслан в команде.',
    {other:{'id -nG aslan.a':'aslan.a developers','id -Gn aslan.a':'aslan.a developers','id aslan.a':'uid=1001(aslan.a) gid=1001(aslan.a) groups=1001(aslan.a),1004(developers)'}}),
  43:exercise(
    'Перед сдачей проекта покажи, кому принадлежат папки в /srv/daymayr/ и какие права на них стоят. Включи скрытые элементы.',
    'ls -la /srv/daymayr/',
    'drwxr-xr-x 6 root root       4096 .\ndrwxr-xr-x 3 root root       4096 ..\ndrwxrwx--- 2 root developers 4096 code\ndrwxrwxr-x 2 root designers  4096 design\ndrwxr-xr-x 2 root developers 4096 docs\ndrwxrwxr-x 2 root developers 4096 shared',
    'Нужны два параметра. Один покажет права и владельцев, второй — скрытые имена.',
    'Ключи -l и -a у ls можно объединить. Затем укажи путь.',
    'Сравни code и design. Код закреплён за developers, а макеты — за designers.',
    {insert:'/srv/daymayr/',directory:'/srv/daymayr',also:['ls -al /srv/daymayr','ls -a -l /srv/daymayr','ls -l -a /srv/daymayr','ls -l --all /srv/daymayr','ls --all -l /srv/daymayr']}),
  27:exercise(
    'Клиент попросил убрать почтовый сервер Exim4. Мы удалили пакеты. Проверь, остались ли в списке пакетов записи с exim4.',
    'dpkg -l | grep exim4','',
    'Сначала получи список пакетов, затем оставь строки с нужным именем.',
    'Вывод dpkg -l передай через | в grep. Для поиска используй exim4.',
    'Пусто. В этом списке больше нет строк с exim4. Именно это мы и проверяли.',
    {also:['dpkg --list | grep exim4','dpkg -l | grep -i exim4','dpkg-query -l | grep exim4']}),
  12:exercise(
    'Сайт сейчас работает. А если ночью сервер перезагрузится, Nginx сам поднимется или Амине придётся нам звонить? Проверь автозапуск.',
    'systemctl is-enabled nginx','enabled',
    'Вспомни, чем мы управляли службами Linux. Тут важно, что произойдёт при следующей загрузке.',
    'У systemctl нужна проверка автозапуска. Вспомни слово enabled. После проверки укажи nginx.',
    'Видишь enabled? Автозапуск включён. Одной ночной проблемой меньше.',
    {also:['systemctl is-enabled nginx.service']}),
  20:exercise(
    'Конфиг Nginx причесали. Прежде чем перезапускать сервер, проверь конфигурацию. Сам сервис пока не трогай.',
    'sudo nginx -t','nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful',
    'У самого веб-сервера есть режим проверки. Перезапускать службу не нужно.',
    'Запусти nginx через sudo. Вспомни первую букву слова test для короткого флага.',
    'Видишь test is successful? Конфигурация прошла проверку. Службу мы не перезапускали.',
    {also:['sudo nginx -t -c /etc/nginx/nginx.conf','sudo nginx -c /etc/nginx/nginx.conf -t']}),
  17:exercise(
    'Вернись к самому журналу. Ты под student в /var/log/nginx. Глянь, сколько всего строк накопилось в access.log. Журнал доступен владельцу и группе adm, а student в неё не входит.',
    'sudo wc -l access.log','150425 access.log',
    'Вспомни утилиту, которая считает строки, слова и байты.',
    'У wc выбери флаг для подсчёта строк и укажи файл. Для чтения системного журнала используй sudo.',
    'Уже 150 425 строк. Хорошо, что не пришлось считать вручную.',
    {protectedLog:true,also:['sudo wc --lines access.log'],other:{
      'sudo wc -l /var/log/nginx/access.log':'150425 /var/log/nginx/access.log',
      'sudo wc --lines /var/log/nginx/access.log':'150425 /var/log/nginx/access.log',
      'sudo cat access.log | wc -l':'150425','sudo cat access.log | wc --lines':'150425',
      'sudo cat /var/log/nginx/access.log | wc -l':'150425','sudo cat /var/log/nginx/access.log | wc --lines':'150425'}}),
  24:exercise(
    'Амина пишет, что некоторые страницы не открываются. Вытащи из ~/project/access.log строки с кодами ответа 403 или 404.',
    "grep ' 40[34] ' ~/project/access.log",
    '213.180.204.62 - - [01/Jul/2023:12:00:03 +0000] "GET /non-existent-page HTTP/1.1" 404 209\n203.0.113.42 - - [10/Oct/2023:13:59:03 +0000] "GET /admin/dashboard HTTP/1.1" 403 400',
    'У кодов первые две цифры совпадают. Как задать на выбор одну из двух последних цифр?',
    'Используй grep и квадратные скобки для последней цифры. Пробелы вокруг кода помести внутрь кавычек.',
    'Оба кода на месте. У одной страницы ответ 404, у другой — 403.',
    {insert:'~/project/access.log',also:["grep ' 40[43] ' ~/project/access.log","grep -E ' 40[34] ' ~/project/access.log","grep -E ' (403|404) ' ~/project/access.log","grep -E ' 40(3|4) ' ~/project/access.log","grep '40[34]' ~/project/access.log","grep -E '403|404' ~/project/access.log"]}),
  42:exercise(
    'Амине нужен короткий отчёт. Ты в папке filemaster. Посчитай, сколько строк с ERROR попало в data/raw/events.log.',
    'grep -c "ERROR" data/raw/events.log','3',
    'Считать нужно только строки, в которых встречается ERROR.',
    'У grep есть флаг для подсчёта совпавших строк. Вспомни первую букву count.',
    'Три строки с ERROR. Амине можно передать число, не пересылая весь журнал.',
    {insert:'data/raw/events.log',also:['grep --count ERROR data/raw/events.log','grep ERROR data/raw/events.log | wc -l','grep -c ERROR ~/filemaster/data/raw/events.log']}),
  23:exercise(
    'Разработчики не могут зайти на внутренний Git-сервер. Узнай у DNS-сервера 10.0.1.10 адрес git.office.local.',
    'nslookup git.office.local 10.0.1.10','Server: 10.0.1.10\nAddress: 10.0.1.10#53\n\nName: git.office.local\nAddress: 10.0.1.21',
    'Нужен прямой запрос по имени. Обрати внимание на адрес в ответе, а не на адрес сервера DNS.',
    'После nslookup укажи полное имя Git-сервера, затем адрес учебного DNS.',
    'Для git.office.local получили 10.0.1.21. Теперь знаем, куда ведёт имя.',
    {insert:'git.office.local',other:{
      'dig @10.0.1.10 git.office.local +short':'10.0.1.21',
      'dig @10.0.1.10 +short git.office.local':'10.0.1.21',
      'dig +short @10.0.1.10 git.office.local':'10.0.1.21',
      'host git.office.local 10.0.1.10':'Using domain server:\nName: 10.0.1.10\nAddress: 10.0.1.10#53\nAliases:\n\ngit.office.local has address 10.0.1.21'}}),
  45:exercise(
    'Сервер перестал выходить в интернет. Покажи таблицу маршрутизации. Может, маршрут по умолчанию куда-то делся?',
    'ip route show','default via 10.10.10.1 dev eth0\n10.10.10.0/24 dev eth0 proto kernel scope link src 10.10.10.2',
    'Нужен список маршрутов. Одних адресов интерфейсов здесь мало.',
    'У команды ip выбери раздел route и выведи его содержимое.',
    'Видишь default? Маршрут есть, шлюз — 10.10.10.1. Значит, эту версию пока отложим.',
    {also:['ip route','ip r','ip r show','ip route list','ip -4 route','ip -4 route show']}),
  37:exercise(
    'Мы создали учётку dev_user. Прежде чем выдавать доступ к проекту, посмотри, в каких группах уже состоит разработчик.',
    'groups dev_user','dev_user : dev_user',
    'Помнишь, как проверяли группы Аслана? Здесь понадобится другой логин.',
    'После groups впиши имя разработчика, которого проверяем.',
    'Пока видна только личная группа dev_user. Группы проекта в списке ещё нет.',
    {other:{'id -Gn dev_user':'dev_user','id -nG dev_user':'dev_user','id dev_user':'uid=1002(dev_user) gid=1002(dev_user) groups=1002(dev_user)'}}),
  48:exercise(
    'Перед сдачей сервера покажи подробный статус файрвола UFW. Посмотрим, какие порты мы открыли.',
    'sudo ufw status verbose',
    'Status: active\nLogging: on (low)\nDefault: deny (incoming), allow (outgoing)\n\nTo        Action    From\n2222/tcp  ALLOW IN  Anywhere\n80/tcp    ALLOW IN  Anywhere\n443/tcp   ALLOW IN  Anywhere',
    'Нам нужна проверка действующих правил. Менять настройки не нужно.',
    'Начни с sudo ufw status и добавь параметр подробного вывода.',
    'Файрвол активен. В списке видны порты 2222, 80 и 443.'),
  5:exercise(
    'Скрипт написали. А запускаться он сможет? Выдай файлу ~/backup.sh право на выполнение.',
    'chmod +x ~/backup.sh','',
    'Вспомни, чем мы меняли права на файл. Сам скрипт пока запускать не надо.',
    'У chmod знак плюс добавляет право. Вспомни букву для выполнения и укажи путь к скрипту.',
    'Тишина в терминале тут в порядке вещей. Скрипту выдали право на выполнение.',
    {also:['chmod u+x ~/backup.sh']}),
  21:exercise(
    'Ночью сервер сделал свой бэкап, вместе с базой. А внутри-то что? Покажи содержимое сегодняшнего архива сервера без распаковки. Путь можно вставить кнопкой ниже.',
    'tar -tzf '+archive,'istore_db.sql\nvar/www/istore/\nvar/www/istore/index.html',
    'Нужно прочитать список файлов архива .tar.gz. Извлекать их на диск не нужно.',
    'Вспомни tar. Нужны флаги списка, gzip и имени файла. Длинный путь уже готов.',
    'В списке есть и дамп базы, и файлы сайта. Архив остался на месте, распаковывать его не пришлось.',
    {insert:archive,also:['tar -ztf ','tar tzf ','tar ztf ','tar -tf ','tar -tz -f ','tar --list --gzip --file '].map(s=>s+archive)}),
  47:exercise(
    'Коллега хочет запустить твой скрипт мониторинга ~/istore/server_monitor.sh. Покажи ему встроенную справку с доступными параметрами.',
    '~/istore/server_monitor.sh --help','Использование: /home/student/istore/server_monitor.sh [--disk N] [--mem N] [--output FILE]\n  --disk N     Порог диска в % (по умолчанию: 80)\n  --mem N      Порог памяти в % (по умолчанию: 80)\n  --output FILE  Сохранить отчёт в файл',
    'Сам скрипт уже умеет объяснять, как им пользоваться.',
    'Укажи путь к скрипту и добавь длинный флаг со словом help.',
    'Вот параметры для диска, памяти и файла отчёта. Можно передать коллеге.',
    {insert:'~/istore/server_monitor.sh',also:['~/istore/server_monitor.sh -h','bash ~/istore/server_monitor.sh --help','bash ~/istore/server_monitor.sh -h']}),
  44:exercise(
    'Сервер начал подъедать оперативку. Покажи пять процессов с самым большим потреблением памяти. Кто тут самый голодный?',
    'ps aux --sort=-%mem | head -n 6',
    'USER  PID %CPU %MEM  VSZ   RSS TTY STAT START TIME COMMAND\nmysql 421  2.4 23.8 1350000 490000 ? Sl 10:11 0:45 mysqld\nwww   602  1.1  6.0  223000 123000 ? S  10:14 0:18 php-fpm\nwww   605  0.6  4.5  196000  93000 ? S  10:14 0:12 php-fpm\nroot  167  0.1  1.2   85000  25000 ? Ss 10:09 0:01 journald\nwww   530  0.2  0.9   46000  18000 ? S  10:12 0:09 nginx',
    'Отсортируй процессы по убыванию доли памяти. Потом возьми начало списка.',
    'Вспомни ps aux с --sort=-%mem. Передай вывод в head. Учти ещё одну строку для заголовка.',
    'Первым идёт mysqld. В колонке %MEM у него 23,8 %. Всего пять процессов и строка заголовка.',
    {also:['ps aux --sort=-%mem | head -6','ps aux --sort=-%mem | head -n6','ps aux --sort=-pmem | head -n 6','ps aux --sort -%mem | head -n 6','ps aux --sort=-%mem | head --lines=6']}),
  34:exercise(
    'Сервер перезагрузился. Давай проверим, подцепился ли /dev/sdb1 автоматически и куда он примонтировался.',
    'df -h | grep /dev/sdb1','/dev/sdb1 20G 45M 19G 1% /var/log/nginx',
    'Вспомни список смонтированных файловых систем и фильтр по имени устройства.',
    'Передай вывод df -h через вертикальную черту в grep и укажи устройство.',
    'В конце строки виден /var/log/nginx. После перезагрузки диск снова на месте.',
    {also:['df -h | grep sdb1'],other:{'findmnt /dev/sdb1':'TARGET         SOURCE    FSTYPE OPTIONS\n/var/log/nginx /dev/sdb1 ext4   rw,relatime','findmnt -no TARGET /dev/sdb1':'/var/log/nginx','lsblk -no MOUNTPOINT /dev/sdb1':'/var/log/nginx'}}),
  46:exercise(
    'Логический том подключили. Посмотри, сколько места теперь доступно в /mnt/lvm_data. Размеры покажи в удобном виде.',
    'df -h /mnt/lvm_data','Filesystem                     Size Used Avail Use% Mounted on\n/dev/mapper/vg_storage-lv_data  93M  24K   86M   1% /mnt/lvm_data',
    'Проверь место на файловой системе по точке монтирования.',
    'Вспомни df с флагом удобного формата. После него укажи путь.',
    'В колонке Avail видно 86 МБ свободного места. Посмотри на последнюю колонку — это нужный том.',
    {insert:'/mnt/lvm_data',directory:'/mnt/lvm_data',also:['df --human-readable /mnt/lvm_data']}),
  39:exercise(
    'Debian установили. Посмотри, как распределилось место между смонтированными файловыми системами и сколько осталось свободного. Покажи размеры в удобном виде.',
    'df -h',`Filesystem  Size  Used Avail Use% Mounted on
/dev/sda6    27G  1.4G   24G   6% /
tmpfs       990M     0  990M   0% /dev/shm
/dev/sda2   470M   62M  374M  15% /boot
/dev/sda1   511M  5.9M  506M   2% /boot/efi
/dev/sda3   9.8G   24K  9.3G   1% /home
/dev/sda4    40G  190M   38G   1% /var`,
    'Вспомни проверку свободного места. На этот раз нужны все смонтированные файловые системы.',
    'У df добавь флаг для удобного чтения размеров и не ограничивай вывод одной папкой.',
    'У /var и /home свои разделы. По колонке Avail можно сверить, сколько места на каждом осталось.',
    {also:['df --human-readable']}),
  16:exercise(
    'Обе виртуалки поднялись. Ты на app-server. Проверь, отвечает ли db-server по адресу 10.10.10.3. Отправь четыре пакета.',
    'ping -c 4 10.10.10.3',
    'PING 10.10.10.3 (10.10.10.3) 56(84) bytes of data.\n64 bytes from 10.10.10.3: icmp_seq=1 ttl=64 time=0.513 ms\n64 bytes from 10.10.10.3: icmp_seq=2 ttl=64 time=0.384 ms\n64 bytes from 10.10.10.3: icmp_seq=3 ttl=64 time=0.402 ms\n64 bytes from 10.10.10.3: icmp_seq=4 ttl=64 time=0.391 ms\n\n4 packets transmitted, 4 received, 0% packet loss',
    'Нам нужны отклики от второй машины. Вспомни команду из сетевой диагностики.',
    'У ping есть ключ -c для количества пакетов. За ним идут число и адрес.',
    'Ушло четыре пакета, вернулись все четыре. Виртуалки видят друг друга.',
    {insert:'10.10.10.3',also:['ping -c4 10.10.10.3','ping 10.10.10.3 -c 4','ping -4 -c 4 10.10.10.3']}),
  8:exercise(
    'Из john_coffee пишут, что телефония молчит. Для начала проверь, жива ли служба Asterisk.',
    'sudo systemctl status asterisk','● asterisk.service - Asterisk PBX\n     Loaded: loaded (enabled)\n     Active: active (running)',
    'Мы уже проверяли службу Nginx. Здесь поменялось только имя службы.',
    'Вспомни systemctl и запрос статуса. Служба называется asterisk.',
    'Служба работает. Значит, причину тишины придётся искать дальше.',
    {also:['sudo systemctl status asterisk.service','sudo systemctl status asterisk --no-pager'],other:{'systemctl is-active asterisk':'active','systemctl is-active asterisk.service':'active'}}),
  30:exercise(
    'У Амины в заявке указан mail.daymayr.test. Какой IP для него знает учебный DNS? Введи команду по памяти.',
    'nslookup mail.daymayr.test','Server: 192.0.2.53\nAddress: 192.0.2.53#53\n\nNon-authoritative answer:\nName: mail.daymayr.test\nAddress: 192.0.2.46',
    'Помнишь, как проверяли имя Git-сервера? Сейчас нужен такой же запрос.',
    'После nslookup укажи полное имя почтового сервера.',
    'Нашли 192.0.2.46. Это адрес из симулятора. Для входа в почту открой Roundcube по ссылке в уроке.',
    {insert:'mail.daymayr.test',other:{'dig +short mail.daymayr.test':'192.0.2.46','host mail.daymayr.test':'mail.daymayr.test has address 192.0.2.46'}}),
  15:exercise(
    'Амина загрузила фото рубашек, но в каталоге они не появились. Сколько файлов скопилось в /var/photostock/queue? В очереди только обычные файлы снимков.',
    'ls /var/photostock/queue | wc -l','12',
    'Разбей задачу на две части. Сначала список снимков, потом подсчёт строк.',
    'Передай список от ls через | в wc. Выбери флаг, который считает строки.',
    'В очереди 12 снимков. Теперь понятно, какое число увидит Zabbix.',
    {insert:'/var/photostock/queue',directory:'/var/photostock/queue',also:['ls -1 /var/photostock/queue | wc -l','ls /var/photostock/queue | wc --lines']}),
  49:exercise(
    'Ну что, Саид, почти финиш. Амина ждёт сайт. Покажи заголовки первого ответа сервера при обращении к http://daymayr.test по HTTP.',
    'curl -I http://daymayr.test','HTTP/1.1 301 Moved Permanently\nLocation: https://daymayr.test/',
    'Нам важны код ответа и адрес в Location. Саму страницу загружать не нужно.',
    'Вспомни curl. Для запроса заголовков пригодится заглавная латинская I.',
    'Вот теперь хорошо. Код 301 и адрес в Location показывают, что сервер отправляет посетителя на HTTPS. Редирект работает.',
    {insert:'http://daymayr.test',directory:'http://daymayr.test',also:['curl -I daymayr.test','curl --head http://daymayr.test','curl -sI http://daymayr.test','curl -Is http://daymayr.test','curl -s -I http://daymayr.test','curl http://daymayr.test -I']})
}

// A small, closed grammar for the examples above. This never evaluates shell
// syntax. In particular $(date +%F) is only a literal piece of a file name.
// Export IDs stay stable. Match only equivalent forms checked on the course VM.
export function matchesPractice(id,line,expected){
  return practiceResponse(id,line,expected)!==null
}

// Only the requested command and explicitly verified alternatives have a response.
// Most share the example output. A symbolic mask must be displayed symbolically.
export function practiceResponse(id,line,expected,output=''){
  const command=line.trim().replace(/\s+/g,' ')
  if(/[\r\n\x00]/.test(line.trim()))return null
  if(command===expected||((id===6||id===25)&&command==='sudo '+expected))return output
  if(id===31&&expected==='umask'&&command==='umask -S')return 'u=rwx,g=rx,o=rx'
  const equivalents={
    28:['groups','id -Gn'],
    29:['ls -l index.html','ls -l ./index.html'],
    7:['systemctl is-active smbd','systemctl is-active smbd.service'],
    19:['ps -p 42 -o pid,ni,comm','ps -o pid,ni,comm -p 42'],
    40:['ldconfig -p','/sbin/ldconfig -p'],
    32:['lsblk','lsblk --tree','lsblk -o NAME,SIZE,TYPE','lsblk --output NAME,SIZE,TYPE'],
    26:['apt show nginx','apt show "nginx"',"apt show 'nginx'"],
    18:['nice','/usr/bin/nice'],
    38:['dpkg -S /usr/bin/curl','dpkg --search /usr/bin/curl','dpkg-query -S /usr/bin/curl','dpkg-query --search /usr/bin/curl'],
    33:['lsblk -f','lsblk --fs'],
    14:['systemctl is-active zabbix-agent','systemctl is-active zabbix-agent.service']
  }
  const pair=equivalents[id]
  return pair&&pair[0]===expected&&pair.includes(command)?output:null
}
// A real but unrelated command is not a mistake. Say what it does and return to the task.
// The simulator never runs a shell, so it also says plainly what it cannot do.
export function terminalReply(id,line,ex){
  const text=line.trim(),cmd=text.replace(/^sudo\s+/,'').replace(/\s+/g,' ')
  if(!cmd)return 'Попробуй набрать команду. Если застрянешь, нажми «Намекни».'
  if(/^(?:\$ |~ \$ |[^\s]+@[^\s]+[$#] )/.test(cmd))return 'В начале затесалось приглашение терминала. Введи только саму команду.'
  if(/[\r\n]/.test(text))return 'Похоже, тут несколько строк. Оставь только одну команду для этой проверки.'
  const answer=(output,about)=>output+'\nАслан · Команда сработала и ответила, '+about+'. А в задании вопрос другой. Прочитай его ещё раз.'
  if(id===28&&cmd==='id')return 'uid=1000(student) gid=1000(student) groups=1000(student),100(users)\nАслан · Группы здесь уже видны, в конце строки. А есть команда, которая покажет только их имена. Вспомнишь?'
  if(ex.command.includes('|')&&!cmd.includes('|')&&cmd.split(' ')[0]===ex.command.split(' ')[0])return 'Здесь можно связать две команды. Как передать вывод первой на вход второй?'
  if(id===1003&&/^mkdir (?:-p )?(?:\.\/)?fonts\/?$/.test(cmd))return 'Так папка появится рядом с assets, а нужна внутри. Напиши путь: сначала assets, потом косая черта и имя.'
  if(cmd.split(' ')[0]===ex.command.replace(/^sudo /,'').split(' ')[0])return 'Начало знакомое. Сверь параметры с заданием и попробуй ещё раз.'
  // Some tasks move the learner to another server, account or folder.
  if(!/[Тт]ы (?:уже )?(?:в|на|под) /.test(ex.task)){
    if(['whoami','id -un'].includes(cmd))return answer('student','под каким логином ты работаешь')
    if(['hostname','uname -n'].includes(cmd))return answer('daymayr','как называется сервер')
    if(cmd==='pwd')return answer('/home/student','в какой ты папке')
  }
  if(/[а-яё]/i.test(cmd.split(' ')[0]))return 'Терминал понимает только команды, обычные слова он не разберёт. Не помнишь команду — нажми «Намекни».'
  const name=cmd.split(' ')[0]
  const known='apt apt-cache apt-get asterisk awk bash blkid cat cd chgrp chmod chown clear cp crontab curl cut date df diff dig dmesg dpkg du echo env export fdisk find findmnt free fsck fwconsole getent grep groupadd groups gunzip gzip head history host hostname hostnamectl htop id ip iptables journalctl kill last ldconfig ldd less ln lsblk ls lsof lvcreate lvextend lvs man mdadm mkdir mkfs more mount mv mysql nano netstat nft nginx nice nslookup passwd php ping ps pvcreate pvs pwd python3 renice rm rmdir route rsync scp sed service sort ss ssh stat su systemctl tail tar tee timedatectl top touch tree type ufw umask umount uname uniq unzip uptime useradd userdel usermod vgcreate vgs vi vim w wc wget whereis which who whoami xargs yum zip'.split(' ')
  if(known.includes(name))return 'Есть такая команда — '+name+'. Но это тренажёр: он выполняет только то, что нужно для задания. Остальное можно пробовать на своём сервере.'
  if(known.includes(name.toLowerCase()))return 'Linux различает большие и маленькие буквы. Попробуй набрать '+name.toLowerCase()+' маленькими.'
  if(/^[\w-]+$/.test(name))return 'Тренажёр не знает команды '+name+'. Проверь, нет ли опечатки, или открой подсказку.'
  return 'Этот вариант тренажёр не распознал. Попробуй ещё раз или открой подсказку.'
}
export function createChecker(exercises){
  function tokens(line,exercise){
    const text=line.trim()
    if(!text || /[\r\n\x00]/.test(text))return null
    const args=[]
    let word='',quote='',started=false
    const end=()=>{
      if(started)args.push(word)
      word='';started=false
    }
    for(let i=0;i<text.length;i++){
      const ch=text[i]
      if(quote){
        if(ch===quote)quote=''
        else word+=ch
      }else if(ch==="'"||ch==='"'){
        // A quoted tilde won't expand, nor will a single-quoted date.
        if(text[i+1]==='~'||(ch==="'"&&text.slice(i+1).split("'")[0].includes('$(')))return null
        quote=ch;started=true
      }else if(ch==='$'&&text.startsWith('$(date +%F)',i)){
        word+='$(date +%F)';started=true;i+='$(date +%F)'.length-1
      }else if(ch==='|'||ch==='<'){
        end()
        args.push(ch==='|'?'\x00pipe':'\x00in')
      }else if(/\s/.test(ch))end()
      else{word+=ch;started=true}
    }
    if(quote)return null
    end()
    // For mkdir a leading ./, a closing slash and -p lead to the same folder.
    if(args[0]==='mkdir'&&args.length>1)return ['mkdir',...args.slice(1).filter(a=>a!=='-p'&&a!=='--parents').map(a=>a.replace(/^\/home\/student\//,'~/').replace(/^(?:\.\/+)+(?=[^-])/,'').replace(/(.)\/+$/,'$1'))]
    if(!exercise.protectedLog&&args[0]==='sudo' && ['systemctl','dpkg','df','ls','ping','ip','groups','id','ps','chmod','nginx','wc'].includes(args[1]))args.shift()
    return args.map((arg,i)=>{
      // A relative path is equivalent to a filename only in a file operand.
      // ./-c must never turn into grep's count option or ./ERROR into a pattern.
      if(i&&arg.startsWith('./')&&!arg.startsWith('./-')&&
        (args[0]==='ls'||(args[0]==='grep'&&i>=2&&i===args.length-1)||args.slice(0,i).includes('wc'))){
        arg=arg.slice(2)||'.'
      }
      if(arg.startsWith('/home/student/'))arg='~/'+arg.slice('/home/student/'.length)
      if(exercise.directory && arg.endsWith('/') && arg.slice(0,-1).endsWith(exercise.directory))arg=arg.slice(0,-1)
      return arg
    })
  }
  function key(line,exercise){
    const args=tokens(line,exercise)
    return args&&JSON.stringify(args)
  }
  const solutions=new Map()
  for(const [id,exercise] of Object.entries(exercises)){
    const variants=new Map()
    for(const cmd of [exercise.command,...exercise.also||[]])variants.set(key(cmd,exercise),exercise.output)
    for(const [cmd,out] of Object.entries(exercise.other||{}))variants.set(key(cmd,exercise),out)
    if(variants.has(null))throw Error('Invalid simulator answer in '+id)
    solutions.set(Number(id),variants)
  }
  function retry(id,input,ex){
    const cmd=input.trim().replace(/^sudo\s+/,'')
    if(!cmd||/[\r\n]/.test(cmd))return terminalReply(id,input,ex)
    if(ex.protectedLog){
      const args=tokens(input,ex)||[]
      const file=args.find(a=>a==='access.log'||a==='/var/log/nginx/access.log')
      if(file&&args.includes('\x00in'))return 'bash: '+file+': Permission denied\nАслан · Папка та самая. Но при перенаправлении < файл открывает твоя оболочка ещё до запуска команды. Передай имя файла самой утилите с нужными правами.'
      if(file&&args[0]==='cat'&&args.includes('\x00pipe')&&args.includes('wc'))
        return 'cat: '+file+': Permission denied\n0\nАслан · Видишь ноль? Не спеши говорить Амине, что журнал пустой. Глянь на строку выше. У cat нет доступа, вот и считать дальше нечего. Права нужны команде, которая читает файл.'
      if(file&&args[0]==='wc')return 'wc: '+file+': Permission denied\nАслан · С файлом ты угадал. А как дать команде права на чтение журнала?'
    }
    if(id===23&&/\b(?:dig|host|nslookup)\b/.test(cmd)&&cmd.includes('git.office.local')&&!cmd.includes('10.0.1.10'))return 'Здесь нужен ответ именно от учебного DNS. Укажи адрес сервера из задания в самой команде.'
    if(id===30&&/^dig\s+mail\.daymayr\.test\s*$/i.test(cmd))return 'Так ты получишь полный ответ DNS. Попробуй запросить у dig только адрес. Если не помнишь короткий вариант, открой подсказку.'
    if(id===12){
      if(/^systemctl\s+status\b/.test(cmd))return 'Близко! В общем статусе тоже видно автозапуск. А помнишь, как спросить именно о нём?'
      if(/\bis-active\b/.test(cmd))return 'Так ты узнаешь, запущена ли служба сейчас. А что будет после перезагрузки?'
      if(/\benable\b/.test(cmd))return 'Так ты меняешь настройку. Нам нужно только посмотреть, включён ли автозапуск.'
    }
    if((id===3||id===4)&&cmd==='ls')return 'Ты заглянул в корень проекта. А как посмотреть, что лежит в нужной подпапке? Добавь её имя через пробел.'
    if(id===11&&cmd==='ls')return 'Такой список мы уже видели. Какой флаг покажет ещё и имена с точкой в начале?'
    if(id===35&&/^ls\s+images/.test(cmd))return 'Имена есть. Добавь подробности, чтобы увидеть стрелку и путь.'
    if(id===48&&/^ufw\s+status/.test(input.trim()))return 'Запрос верный по смыслу. Вспомни, как запустить его с правами администратора.'
    if([37,41].includes(id)&&cmd==='groups')return 'Это твои группы. Добавь логин сотрудника из задания.'
    if(id===44&&/\bhead\s+-n\s+5$/.test(cmd))return 'Одну строку займёт шапка таблицы. Сколько строк нужно для пяти процессов вместе с ней?'
    if(id===49&&cmd.startsWith('curl '))return 'Проверь адрес и регистр флага. Нам нужны только заголовки первого ответа по HTTP.'
    if(id===16&&cmd.startsWith('ping '))return 'Сверь адрес db-server и количество запросов. Ждём ровно четыре.'
    if(id===21&&cmd.startsWith('tar '))return 'Сверь флаги списка и имя архива. Путь можно вставить целиком.'
    if(id===24&&cmd.startsWith('grep '))return 'Проверь обе последние цифры и кавычки вокруг шаблона. Нужны строки и с 403, и с 404.'
    if(id===42&&cmd.startsWith('grep '))return 'Нужно получить одно число. Проверь, включён ли подсчёт совпавших строк.'
    return terminalReply(id,input,ex)
  }
  return function check(id,line){
    const ex=exercises[id]
    if(!ex)return null
    const lookup=solutions.get(id),input=key(line,ex)
    return lookup.has(input)?{ok:true,output:lookup.get(input)}:{ok:false,error:retry(id,line,ex)}
  }
}
