// Keys are the permanent export IDs. Display numbers come from path.mjs.
// Examples are simulated, never passed to a shell. Each key overrides the export.
function folder(name,items,project){
  // The result should match the requested format when a learner adds a flag.
  const extra=project+'/'+name
  const list=items.split('  ')
  const row=(item,links=2)=>{
    const image=item.includes('.')&&item!=='.'&&item!=='..'
    return (image?'-rw-r--r-- 1 student student 48213':'drwxr-xr-x '+links+' student student  4096')+' Dec 30 10:00 '+item
  }
  const rows=list.map(file=>row(file)).join('\n')
  const dirs=name==='assets'?5:2
  const total=name==='assets'?12:144
  const also=['ls '+extra,'ls -C '+name]
  const other={}
  for(const path of [name,extra]){
    other['ls -1 '+path]=list.join('\n')
    other['ls -a '+path]='.  ..  '+items
    other['ls -l '+path]='total '+total+'\n'+rows
    other['ls -al '+path]=other['ls -la '+path]=['total '+(total+8),row('.',dirs),row('..',6),rows].join('\n')
  }
  // The backup predates the new fonts folder.
  const saved={images:'jacket.jpg  logo.png',styles:''}
  const tree=name==='assets'?{
    assets:{fonts:'',...saved},backups:{assets:saved,docs:'project_brief.txt'},
    docs:'price.txt  project_brief.txt',src:'main.js'
  }:{
    catalog:'about.html  contacts.html  index.html  preview.jpg',css:'style.css',images:items,js:'script.js'
  }
  return {directory:name,also,other,tree,project:project.replace('~','/home/student')}
}
function exercise(task,command,output,hint,more,success,options={}){
  return {task,command,output,hint,more,success,...options}
}
const archive='/var/backups/istore-backup-$(date +%F).tar.gz'
const detailedArchive='-rw------- student/student 1524 2026-12-29 02:00 istore_db.sql\ndrwxr-xr-x student/student    0 2026-12-29 01:54 var/www/istore/\n-rw-r--r-- student/student  703 2026-12-29 01:54 var/www/istore/index.html'
const homeList='drwxr-xr-x 4 d.ivanov d.ivanov 4096 .\ndrwxr-xr-x 3 root root 4096 ..\n-rw-r--r-- 1 d.ivanov d.ivanov 0 .env_vars\ndrwxr-xr-x 2 d.ivanov d.ivanov 4096 backups\ndrwxr-xr-x 4 d.ivanov d.ivanov 4096 projects'
const coats='total 0\nlrwxrwxrwx 1 student student 18 Nov  2 10:15 coat.jpg -> ../winter/coat.jpg\nlrwxrwxrwx 1 student student 19 Oct 21 09:26 cover.jpg -> ../autumn/cover.jpg\n-rw-r--r-- 1 student student  0 Oct 19 17:05 photo1.jpg\n-rw-r--r-- 1 student student  0 Oct 19 17:05 photo2.png\n-rw-r--r-- 1 student student  0 Oct 19 17:05 photo3.gif'
const numberedCoats=coats.split('\n').map((line,i)=>i?(531+i)+' '+line:line).join('\n')
const allCoats=coats.replace('total 0','total 8\ndrwxr-xr-x 2 student student 4096 Nov  2 10:15 .\ndrwxr-xr-x 3 student student 4096 Nov  2 10:00 ..')
const mountedLog='sdb1 ext4   1.0         9c55c615-c022-4eff-a15b-34e0227c5743     19G     1% /var/log/nginx'
const diskFields='NAME FSTYPE FSVER LABEL UUID                                 FSAVAIL FSUSE% MOUNTPOINTS'
const mountedFiles='Filesystem  Size Used Avail Use% Mounted on'
const logSpace='/dev/sdb1    20G  45M   19G   1% /var/log/nginx'
export const changes={
  38:exercise(
    'На сервере лежит программа /usr/bin/curl. Узнай, какой пакет её принёс.',
    'dpkg -S /usr/bin/curl','curl: /usr/bin/curl',
    'Список установленного ведёт dpkg. У него есть флаг, который по файлу находит пакет.',
    'Флаг — заглавная S, от search. После него полный путь к файлу.',
    'Слева от двоеточия имя пакета: curl. Теперь понятно, что обновлять, если с этой программой что-то не так.',
    {also:['dpkg-query -S /usr/bin/curl','dpkg --search /usr/bin/curl','dpkg-query --search /usr/bin/curl']}),
  3:exercise(
    'Ты снова в ~/daymayr_project. Дизайнер спрашивает, куда складывать логотипы. Покажи, что теперь лежит внутри assets, прямо отсюда.',
    'ls assets','fonts  images  styles',
    'Вспомни, как мы смотрели список файлов. Для этого можно остаться в папке проекта.',
    'Набери ls, поставь пробел и допиши имя папки, в которую хочешь заглянуть.',
    'Видишь папку fonts? Она появилась минуту назад. Дизайнеру можно ответить «Логотипы клади в assets/images, шрифты в assets/fonts».',
    folder('assets','fonts  images  styles','~/daymayr_project')),
  4:exercise(
    'Амина пишет «Все три снимка на месте?» Они в новом черновике, ты уже в папке ~/project_catalog. Покажи, что лежит в images.',
    'ls images','photo1.jpg  photo2.png  photo3.gif',
    'Как мы смотрели содержимое папки со скриптами? Здесь тот же приём, только папка другая.',
    'Начни с ls. Поставь пробел и напиши имя папки со снимками.',
    'Все три снимка на месте. И первый остался в images, как просила Амина.',
    folder('images','photo1.jpg  photo2.png  photo3.gif','~/project_catalog')),
  11:exercise(
    'У нового разработчика магазина теперь своё место, /home/d.ivanov. Он пишет «Только что создал .env_vars, а в списке его нет». Ты в его папке. Покажи всё, что здесь лежит, включая скрытые файлы.',
    'ls -a','.  ..  .env_vars  backups  projects',
    'Присмотрись к точке перед env_vars. Вспомни, почему обычный список пропускает такие имена.',
    'К ls добавь флаг со значением «всё». Возьми первую букву английского all.',
    'Вот и .env_vars. Никуда он не пропадал, просто обычный список пропустил имя с точкой.',
    {home:'/home/d.ivanov',directory:'~',also:['ls --all','ls -a .','ls -a ~','ls --all .','ls --all ~'],
     other:{'ls -la':homeList,'ls -al':homeList,'ls -la .':homeList,'ls -al .':homeList,'ls -la ~':homeList,'ls -al ~':homeList,'ls -A':'.env_vars  backups  projects','ls -A .':'.env_vars  backups  projects','ls -A ~':'.env_vars  backups  projects'}}),
  35:exercise(
    'Ссылка на пальто готова. Ты всё ещё в ~/project_catalog. Выведи подробный список папки images и проверь, куда она ведёт.',
    'ls -l images',coats,
    'В подробном списке рядом с именем ссылки есть стрелка.',
    'У ls за длинный формат отвечает строчная латинская l. После флага укажи папку.',
    'Справа от стрелки путь к пальто. Первая буква строки, l, тоже выдаёт ссылку.',
    {cwd:'~/project_catalog',directory:'images',also:['ls -l images/','ls -l ./images','ls -lA images','ls -Al images'],other:{'ls -li images':numberedCoats,'ls -il images':numberedCoats,'ls -la images':allCoats,'ls -al images':allCoats,'ls -l images/coat.jpg':'lrwxrwxrwx 1 student student 18 Nov  2 10:15 images/coat.jpg -> ../winter/coat.jpg'}}),
  36:exercise(
    'В магазине появился второй сервер. На нём тоже есть make-cover, но снимки выходят старого размера. Узнай полный путь к файлу, который там запускается.',
    'which make-cover','/usr/bin/make-cover',
    'Вспомни, как мы узнавали, какую программу запустит терминал по имени.',
    'Для поиска в PATH подойдёт which. Передай имя программы без пути.',
    'По имени запускается версия из /usr/bin. Это говорит о выборе в PATH. Другая версия может лежать вне пути поиска.',
    {also:['command -v make-cover','type -P make-cover'],other:{'which -a make-cover':'/usr/bin/make-cover\n/bin/make-cover'}}),
  41:exercise(
    'Покажи группы zarina.r. Проверь, что у Зарины теперь есть developers и осталась managers.',
    'groups zarina.r','zarina.r : zarina.r managers developers',
    'Проверь членство в группах конкретного сотрудника.',
    'Укажи логин после groups. Без логина увидишь свои группы.',
    'В списке есть и managers, и developers. Зарина сохранила доступ менеджера и получила доступ разработчика.',
    {other:{'id -nG zarina.r':'zarina.r managers developers','id -Gn zarina.r':'zarina.r managers developers','id zarina.r':'uid=1001(zarina.r) gid=1001(zarina.r) groups=1001(zarina.r),1003(managers),1004(developers)'}}),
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
    'В списке больше нет пакетов с именем exim4. При поиске по маске dpkg может прямо написать, что совпадений нет.',
    {also:['dpkg --list | grep exim4','dpkg -l | grep -i exim4','dpkg -l | grep -F exim4','dpkg-query -l | grep exim4'],other:{"dpkg-query -l 'exim4*'":'dpkg-query: no packages found matching exim4*',"dpkg -l 'exim4*'":'dpkg-query: no packages found matching exim4*'}}),
  12:exercise(
    'Сайт сейчас работает. А если ночью сервер перезагрузится, Nginx сам поднимется или Амине придётся нам звонить? Проверь автозапуск.',
    'systemctl is-enabled nginx','enabled',
    'Вспомни, чем мы управляли службами Linux. Тут важно, что произойдёт при следующей загрузке.',
    'У systemctl нужна проверка автозапуска. Вспомни слово enabled. После проверки укажи nginx.',
    'Видишь enabled? Автозапуск включён. Одной ночной проблемой меньше.',
    {also:['systemctl is-enabled nginx.service'],other:Object.fromEntries(['nginx','nginx.service'].flatMap(name=>['',' --no-pager'].map(flag=>
      ['systemctl status '+name+flag,'● nginx.service - A high performance web server and a reverse proxy server\n     Loaded: loaded (/lib/systemd/system/nginx.service; enabled; preset: enabled)\n     Active: active (running)'])))}),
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
      'sudo wc -l ./access.log':'150425 ./access.log','sudo wc --lines ./access.log':'150425 ./access.log',
      'sudo cat ./access.log | wc -l':'150425','sudo cat ./access.log | wc --lines':'150425',
      'sudo wc -l /var/log/nginx/access.log':'150425 /var/log/nginx/access.log',
      'sudo wc --lines /var/log/nginx/access.log':'150425 /var/log/nginx/access.log',
      'sudo cat access.log | wc -l':'150425','sudo cat access.log | wc --lines':'150425',
      'sudo cat /var/log/nginx/access.log | wc -l':'150425','sudo cat /var/log/nginx/access.log | wc --lines':'150425'}}),
  24:exercise(
    'Покажи в ~/project/access.log только отказы 403 и 404. Смотри на код сразу после запроса. В журнале есть и такой успешный ответ на фото coat-404.jpeg размером 404 байта — "GET /coat-404.jpeg HTTP/1.1" 200 404 "-"',
    "grep '\" 40[34] ' ~/project/access.log",
    '213.180.204.62 - - [01/Jul/2023:12:00:03 +0000] "GET /non-existent-page HTTP/1.1" 404 209 "-" "Mozilla/5.0"\n203.0.113.42 - - [10/Oct/2023:13:59:03 +0000] "GET /admin/dashboard HTTP/1.1" 403 400 "-" "EvilBot/1.0"',
    'Число 404 бывает в имени, коде и размере. Какой знак стоит перед пробелом и кодом?',
    'Внутри одинарных кавычек начни с закрывающей двойной кавычки запроса и пробела. Через квадратные скобки задай последнюю цифру кода. Можно оставить пробел и после кода.',
    'Получили отказ в доступе и ненайденную страницу. Фото с ответом 200 в выборку не попало.',
    {insert:'~/project/access.log',also:["grep '\" 40[43] ' ~/project/access.log","grep -E '\" 40[34] ' ~/project/access.log","grep -E '\" 40[43] ' ~/project/access.log","grep -E '\" (403|404) ' ~/project/access.log","grep -E '\" (404|403) ' ~/project/access.log","grep -E '\" 40(3|4) ' ~/project/access.log","grep -E '\" 40(4|3) ' ~/project/access.log","awk '$9 == 403 || $9 == 404' ~/project/access.log"]}),
  42:exercise(
    'Амине нужен короткий отчёт. Ты в папке filemaster. Посчитай, сколько строк с ERROR попало в data/raw/events.log.',
    'grep -c "ERROR" data/raw/events.log','3',
    'Считать нужно только строки, в которых встречается ERROR.',
    'У grep есть флаг для подсчёта совпавших строк. Вспомни первую букву count.',
    'Три строки с ERROR. Амине можно передать число, не пересылая весь журнал.',
    {insert:'data/raw/events.log',also:['grep -cF ERROR data/raw/events.log','grep -Fc ERROR data/raw/events.log','grep -F -c ERROR data/raw/events.log','grep -c -F ERROR data/raw/events.log','grep --count ERROR data/raw/events.log','grep ERROR data/raw/events.log | wc -l','grep ERROR data/raw/events.log | wc --lines','grep -c ERROR ~/filemaster/data/raw/events.log'],other:{'wc -l errors.txt':'3 errors.txt','wc --lines errors.txt':'3 errors.txt','wc -l ./errors.txt':'3 ./errors.txt','wc --lines ./errors.txt':'3 ./errors.txt','wc -l < ./errors.txt':'3','wc -l < errors.txt':'3'}}),
  23:exercise(
    'Разработчики не могут зайти на внутренний Git-сервер. Узнай у DNS-сервера 10.0.1.10 адрес git.office.local.',
    'nslookup git.office.local 10.0.1.10','Server: 10.0.1.10\nAddress: 10.0.1.10#53\n\nName: git.office.local\nAddress: 10.0.1.21',
    'Нужен прямой запрос по имени. Обрати внимание на адрес в ответе, а не на адрес сервера DNS.',
    'После nslookup укажи полное имя Git-сервера, затем адрес учебного DNS.',
    'Для git.office.local получили 10.0.1.21. Теперь знаем, куда ведёт имя.',
    {insert:'git.office.local',other:{
      'dig @10.0.1.10 git.office.local':';; status: NOERROR\n;; ANSWER SECTION:\ngit.office.local.  3600  IN  A  10.0.1.21\n;; SERVER: 10.0.1.10#53(10.0.1.10)',
      'dig @10.0.1.10 git.office.local A':';; status: NOERROR\n;; ANSWER SECTION:\ngit.office.local.  3600  IN  A  10.0.1.21\n;; SERVER: 10.0.1.10#53(10.0.1.10)',
      'dig @10.0.1.10 git.office.local +short':'10.0.1.21',
      ...Object.fromEntries(['',' A'].flatMap(type=>['+tcp +short','+short +tcp'].map(flags=>
        ['dig @10.0.1.10 git.office.local'+type+' '+flags,'10.0.1.21']))),
      'dig @10.0.1.10 git.office.local A +short':'10.0.1.21',
      'dig +short @10.0.1.10 git.office.local A':'10.0.1.21',
      'dig @10.0.1.10 +short git.office.local A':'10.0.1.21',
      'dig @10.0.1.10 +short git.office.local':'10.0.1.21',
      'dig +short @10.0.1.10 git.office.local':'10.0.1.21',
      ...Object.fromEntries(['host','host -t A','host -T -t A'].map(tool=>[tool+' git.office.local 10.0.1.10',
        'Using domain server:\nName: 10.0.1.10\nAddress: 10.0.1.10#53\nAliases:\n\ngit.office.local has address 10.0.1.21']))}}),
  45:exercise(
    'Сервер перестал выходить в интернет. Покажи таблицу маршрутизации. Может, маршрут по умолчанию куда-то делся?',
    'ip route show','default via 10.10.10.1 dev eth0\n10.10.10.0/24 dev eth0 proto kernel scope link src 10.10.10.2',
    'Нужен список маршрутов. Одних адресов интерфейсов здесь мало.',
    'У команды ip выбери раздел route и выведи его содержимое.',
    'Видишь default? Маршрут есть, шлюз — 10.10.10.1. Значит, эту версию пока отложим.',
    {also:['ip route','ip r','ip r show','ip route list','ip -4 route','ip -4 route show','ip -4 r','ip r list','ip -4 r show','ip -4 r list','ip -4 route list']}),
  6:exercise(
    'В письме ссылка http://127.0.0.1:48021/?p=63. Амина опубликовала «Новый кофе» под номером 36. С reader-01 запроси верную ссылку от лица гостя через curl. Покажи статус и текст.',
    "curl -i 'http://127.0.0.1:48021/?p=36'",'HTTP/1.1 200 OK\nContent-Type: text/html; charset=UTF-8\n\n<h1>Новый кофе</h1>',
    'Сверь номер после ?p= с номером публикации. Одних заголовков мало.',
    'Строчная -i показывает и заголовки, и текст. Весь адрес возьми в одинарные кавычки.',
    'Гость получил 200 и видит «Новый кофе». Можно отправлять исправленную ссылку.',
    {insert:'http://127.0.0.1:48021/',also:["curl --include 'http://127.0.0.1:48021/?p=36'"]}),
  37:exercise(
    'Ты вошёл по SSH на порт 22. В UFW разрешены только 80 и 443. После включения фильтр закроет остальные входящие соединения. Какое правило добавишь заранее, чтобы снова войти? Разреши только TCP.',
    'sudo ufw allow 22/tcp','Rules updated\nRules updated (v6)',
    'Не закрывай текущий сеанс. Сначала разреши вход на тот порт, по которому подключился.',
    'После sudo ufw allow укажи номер порта и протокол через косую черту. Подойдёт и готовый профиль OpenSSH.',
    'Правило для SSH готово. После включения фильтра проверь новый вход во втором окне. Первое оставь открытым до успешной проверки.',
    {also:['sudo ufw allow proto tcp to any port 22','sudo ufw allow in proto tcp to any port 22','sudo ufw allow OpenSSH','sudo ufw allow in OpenSSH','sudo ufw allow in 22/tcp','sudo ufw allow ssh','sudo ufw allow ssh/tcp','sudo ufw allow to any port 22 proto tcp','sudo ufw allow in to any port 22 proto tcp']}),
  48:exercise(
    'Старый сеанс SSH на 22 пока открыт. Покажи подробный статус UFW и проверь, что разрешены оба порта.',
    'sudo ufw status verbose',
    'Status: active\nLogging: on (low)\nDefault: deny (incoming), allow (outgoing)\n\nTo        Action    From\n22/tcp    ALLOW IN  Anywhere\n2222/tcp  ALLOW IN  Anywhere\n80/tcp    ALLOW IN  Anywhere\n443/tcp   ALLOW IN  Anywhere',
    'Нам нужна проверка действующих правил. Менять настройки не нужно.',
    'Начни с sudo ufw status и добавь параметр подробного вывода.',
    'UFW пропускает оба порта. Это ещё не проверка SSH. Сохрани текущий сеанс и проверь вход и sudo во втором окне.',
    {also:['sudo /usr/sbin/ufw status verbose']}),
  7:exercise(
    'Папка //192.168.56.53/design открылась. Ты в группе designers. Через smbclient от имени designer2 загрузи update.txt поверх того эскиза, который тебе разрешено менять. Пароль введёт тренажёр.',
    "smbclient //192.168.56.53/design -U designer2 -c 'put update.txt scarf.txt'",'putting file update.txt as \\scarf.txt (20.0 kb/s) (average 20.0 kb/s)',
    'Оба файла создал designer1. Найди w в средней тройке прав. Она относится к группе.',
    'После адреса укажи -U и имя второго дизайнера. За -c в кавычках напиши put, местный файл и имя эскиза на сервере.',
    'Шарф обновлён. У группы на scarf.txt есть rw, а у coat.txt только r. Открыть папку и изменить чужой файл — разные права.',
    {insert:'//192.168.56.53/design',sample:'-rw-r----- designer1 designers coat.txt\n-rw-rw---- designer1 designers scarf.txt',
     also:["smbclient //192.168.56.53/design -A ~/.smb-demo/designer2 -c 'put update.txt scarf.txt'"]}),
  5:exercise(
    'Скрипт ~/backup.sh уже написан. Добавь запуск хотя бы владельцу, не меняя права чтения и записи.',
    'chmod +x ~/backup.sh','',
    'Вспомни, чем мы меняли права на файл. Сам скрипт пока запускать не надо.',
    'У chmod знак плюс добавляет право. Вспомни букву для выполнения и укажи путь к скрипту.',
    'Тишина в терминале тут в порядке вещей. Скрипту выдали право на выполнение.',
    {also:['chmod u+x ~/backup.sh','chmod a+x ~/backup.sh','chmod ug+x ~/backup.sh','chmod gu+x ~/backup.sh','chmod uo+x ~/backup.sh','chmod ugo+x ~/backup.sh']}),
  21:exercise(
    'Ночью сервер сделал свой бэкап, вместе с базой. А внутри-то что? Покажи содержимое сегодняшнего архива сервера без распаковки. Путь можно вставить кнопкой ниже.',
    'tar -tzf '+archive,'istore_db.sql\nvar/www/istore/\nvar/www/istore/index.html',
    'Нужно прочитать список файлов архива .tar.gz. Извлекать их на диск не нужно.',
    'Вспомни tar. Нужны флаги списка, gzip и имени файла. Длинный путь уже готов.',
    'В списке есть и дамп базы, и файлы сайта. Архив остался на месте, распаковывать его не пришлось.',
    {insert:archive,also:['tar -ztf ','tar tzf ','tar ztf ','tar -tf ','tar -tz -f ','tar --list --gzip --file '].map(flag=>flag+archive),
      other:Object.fromEntries(['-tvzf','-tzvf','-ztvf','-vtzf','tvzf','tzvf','-tvf'].map(flag=>['tar '+flag+' '+archive,detailedArchive]))}),
  47:exercise(
    'Халим предлагает посмотреть справку чужого скрипта. Пока мы не прочитали код, запускать его нельзя. Найди в ~/istore/server_monitor.sh строку со словом help. Ты в /home/student.',
    'grep help ~/istore/server_monitor.sh','    -h|--help) usage; exit 0 ;;',
    'Даже с параметром --help программа начнёт работать. Ищи текст в самом файле.',
    'После grep укажи слово help и путь к файлу.',
    'Нашли обработку --help, не запуская скрипт. До запуска ещё нужно прочитать остальной код.',
    {insert:'~/istore/server_monitor.sh',cwd:'~',also:['grep -F help ~/istore/server_monitor.sh','grep -w help ~/istore/server_monitor.sh','grep -i help ~/istore/server_monitor.sh','grep --fixed-strings help ~/istore/server_monitor.sh','grep -e help ~/istore/server_monitor.sh','grep -- --help ~/istore/server_monitor.sh','grep -F -- --help ~/istore/server_monitor.sh'],
     other:{'grep -n help ~/istore/server_monitor.sh':'8:    -h|--help) usage; exit 0 ;;'}}),
  44:exercise(
    'Процесс с PID 2140 завершился. На сервере снимков всё ещё не хватает памяти. Покажи пять процессов, у которых самая большая доля оперативной памяти. Сравни первую строку с остальными.',
    'ps aux --sort=-%mem | head -n 6',
    'USER  PID %CPU %MEM  VSZ   RSS TTY STAT START TIME COMMAND\nphoto 731 51.3 28.0  721300 573440 ? R  11:43 1:15 convert\nwww   602  1.1  6.0  223000 123000 ? S  10:14 1:01 php-fpm\nwww   605  0.6  4.5  196000  93000 ? S  10:14 0:33 php-fpm\nroot  167  0.1  1.2   85000  25000 ? Ss 10:09 0:06 journald\nwww   530  0.2  0.9   46000  19000 ? S  10:12 0:12 nginx',
    'Отсортируй процессы по убыванию доли памяти. Потом возьми начало списка.',
    'Вспомни ps aux с --sort=-%mem. Передай вывод в head. Учти ещё одну строку для заголовка.',
    'Больше всех занимает convert, обработчик фотографий. В колонке %MEM у него 28 %. Видно пять процессов и строку заголовка.',
    {also:['--sort=-pmem','--sort=-%mem','--sort -pmem','--sort -%mem'].flatMap(sort=>
      ['-6','-n6','-n 6','--lines=6','--lines 6'].map(limit=>'ps aux '+sort+' | head '+limit))}),
  34:exercise(
    'Дежурный добавил раздел в /etc/fstab и перезагрузил сервер. Убедись, что /dev/sdb1 снова подключён к /var/log/nginx.',
    'df -h | grep /dev/sdb1','/dev/sdb1 20G 45M 19G 1% /var/log/nginx',
    'Вспомни список смонтированных файловых систем и фильтр по имени устройства.',
    'Передай вывод df -h через вертикальную черту в grep и укажи устройство.',
    'Точка подключения /var/log/nginx на месте. После перезагрузки раздел доступен.',
    {also:['df -h | grep sdb1','df -h | grep /var/log/nginx','df -h | grep -F /var/log/nginx','df -h | grep -F /dev/sdb1'],other:{
      'df -h':mountedFiles+'\n/dev/vda1    20G  11G  8.0G  58% /\n'+logSpace,
      'df -h /dev/sdb1':mountedFiles+'\n'+logSpace,
      'lsblk -f':diskFields+'\nvda\n└─vda1 ext4 1.0         6f97028a-20ab-455d-a6bf-6dc0251f711e    8.0G    58% /\nsdb\n└─'+mountedLog,
      'lsblk -f /dev/sdb':diskFields+'\nsdb\n└─'+mountedLog,
      'lsblk -f | grep sdb1':'└─'+mountedLog,
      'lsblk -f | grep /var/log/nginx':'└─'+mountedLog,
      'lsblk':'NAME   MAJ:MIN RM SIZE RO TYPE MOUNTPOINTS\nvda    252:0    0  20G  0 disk\n└─vda1 252:1    0  20G  0 part /\nsdb      8:16   0  20G  0 disk\n└─sdb1   8:17   0  20G  0 part /var/log/nginx',
      'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS':'NAME   SIZE TYPE FSTYPE MOUNTPOINTS\nvda     20G disk\n└─vda1  20G part ext4   /\nsdb     20G disk\n└─sdb1  20G part ext4   /var/log/nginx',
      'lsblk -o NAME,FSTYPE,UUID,MOUNTPOINTS':'NAME   FSTYPE UUID                                 MOUNTPOINTS\nvda\n└─vda1 ext4   6f97028a-20ab-455d-a6bf-6dc0251f711e /\nsdb\n└─sdb1 ext4   9c55c615-c022-4eff-a15b-34e0227c5743 /var/log/nginx',
      'df -h /var/log/nginx':mountedFiles+'\n'+logSpace,
      'findmnt -no SOURCE /var/log/nginx':'/dev/sdb1','findmnt -n -o SOURCE /var/log/nginx':'/dev/sdb1',
      'findmnt /var/log/nginx':'TARGET         SOURCE    FSTYPE OPTIONS\n/var/log/nginx /dev/sdb1 ext4   rw,relatime',
      'lsblk -f /dev/sdb1':diskFields+'\n'+mountedLog,
      'findmnt -M /var/log/nginx':'TARGET         SOURCE    FSTYPE OPTIONS\n/var/log/nginx /dev/sdb1 ext4   rw,relatime',
      'findmnt --mountpoint /var/log/nginx':'TARGET         SOURCE    FSTYPE OPTIONS\n/var/log/nginx /dev/sdb1 ext4   rw,relatime','findmnt -S /dev/sdb1':'TARGET         SOURCE    FSTYPE OPTIONS\n/var/log/nginx /dev/sdb1 ext4   rw,relatime','findmnt /dev/sdb1':'TARGET         SOURCE    FSTYPE OPTIONS\n/var/log/nginx /dev/sdb1 ext4   rw,relatime','findmnt -no TARGET /dev/sdb1':'/var/log/nginx','lsblk -no MOUNTPOINT /dev/sdb1':'/var/log/nginx','lsblk -no MOUNTPOINTS /dev/sdb1':'/var/log/nginx'}}),
  33:exercise(
    'Только в тренажёре. На /dev/sdb1 лежит учебная копия ext4. Проверили, что раздел отключён. Чтение без записи выявило ошибку счётчика. Исправь её в режиме, который остановится, если потребуется решение человека.',
    'sudo e2fsck -p /dev/sdb1','/dev/sdb1: Free blocks count wrong. FIXED.\n/dev/sdb1: ***** FILE SYSTEM WAS MODIFIED *****',
    'Не нужно соглашаться на всё. Вспомни, как проверяли образ 37.img.',
    'У e2fsck есть режим preen. Его короткое имя начинается с p. Понадобятся права администратора.',
    'FIXED означает, что счётчик исправлен. Теперь проверь копию без записи и убедись, что заказ сохранился.',
    {insert:'/dev/sdb1',also:['sudo fsck.ext4 -p /dev/sdb1','sudo fsck -t ext4 -p /dev/sdb1','sudo e2fsck -fp /dev/sdb1']}),
  46:exercise(
    'Логический том подключили. Посмотри, сколько места теперь доступно в /mnt/lvm_data. Размеры покажи в удобном виде.',
    'df -h /mnt/lvm_data','Filesystem                     Size Used Avail Use% Mounted on\n/dev/mapper/vg_storage-lv_data  93M  24K   86M   1% /mnt/lvm_data',
    'Проверь место на файловой системе по точке монтирования.',
    'Вспомни df с флагом удобного формата. После него укажи путь.',
    'В первой колонке источник, в последней — папка /mnt/lvm_data. В Avail свободно 86 МиБ.',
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
    'У /var и /home свои разделы. Место на /home не прибавляется к доступному для сайта на /var.',
    {also:['df --human-readable'],other:Object.fromEntries(['-hT','-Th','-h -T','-T -h','--human-readable --print-type','--print-type --human-readable'].map(flags=>['df '+flags,`Filesystem Type  Size  Used Avail Use% Mounted on
/dev/sda6  ext4   27G  1.4G   24G   6% /
tmpfs      tmpfs 990M     0  990M   0% /dev/shm
/dev/sda2  ext4  470M   62M  374M  15% /boot
/dev/sda1  vfat  511M  5.9M  506M   2% /boot/efi
/dev/sda3  ext4  9.8G   24K  9.3G   1% /home
/dev/sda4  ext4   40G  190M   38G   1% /var`]))}),
  16:exercise(
    'С кассы kassa-02 проверь связь со складом stock-02. В заявке два адреса, 10.20.5.14 и 10.20.5.21. Определи адрес склада по предыдущему выводу и отправь ему четыре пакета.',
    'ping -c 4 10.20.5.21',
    'PING 10.20.5.21 (10.20.5.21) 56(84) bytes of data.\n64 bytes from 10.20.5.21: icmp_seq=1 ttl=64 time=0.513 ms\n64 bytes from 10.20.5.21: icmp_seq=2 ttl=64 time=0.384 ms\n64 bytes from 10.20.5.21: icmp_seq=3 ttl=64 time=0.402 ms\n64 bytes from 10.20.5.21: icmp_seq=4 ttl=64 time=0.391 ms\n\n4 packets transmitted, 4 received, 0% packet loss',
    'Свой адрес ты уже знаешь. Для проверки склада выбери другой.',
    'У ping есть ключ -c для количества пакетов. За ним идут число и адрес.',
    'Ушло четыре пакета, вернулись все четыре. Склад отвечает кассе. Доступность приложения проверяют отдельно.',
    {sample:'kassa-02 · ens19 · 10.20.5.14/24',also:['ping -c4 10.20.5.21','ping 10.20.5.21 -c 4','ping 10.20.5.21 -c4','ping -4 10.20.5.21 -c 4','ping -4 10.20.5.21 -c4','ping -4 -c 4 10.20.5.21','ping -4 -c4 10.20.5.21','ping -c4 -4 10.20.5.21','ping -c 4 -4 10.20.5.21']}),
  8:exercise(
    'После обновления на соседней точке молчат все телефоны. Проверь состояние службы Asterisk.',
    'sudo systemctl status asterisk','● asterisk.service - Asterisk PBX\n     Loaded: loaded (enabled)\n     Active: active (running)',
    'Мы уже проверяли службу Nginx. Здесь поменялось только имя службы.',
    'Вспомни systemctl и запрос статуса. Служба называется asterisk.',
    'Служба работает. Дальше проверь регистрацию телефонов, затем сделай пробный звонок.',
    {also:['systemctl status asterisk','systemctl status asterisk.service','sudo systemctl status asterisk.service','sudo systemctl status asterisk --no-pager','sudo systemctl status asterisk.service --no-pager','systemctl status asterisk --no-pager','systemctl status asterisk.service --no-pager',...['','sudo '].flatMap(prefix=>['asterisk','asterisk.service'].map(name=>prefix+'systemctl --no-pager status '+name))],other:{'sudo systemctl is-active asterisk':'active','sudo systemctl is-active asterisk.service':'active','systemctl is-active asterisk':'active','systemctl is-active asterisk.service':'active'}}),
  30:exercise(
    'У Амины в заявке указан mail.daymayr.test. Какой IP для него знает учебный DNS? Введи команду по памяти.',
    'nslookup mail.daymayr.test','Server: 192.0.2.53\nAddress: 192.0.2.53#53\n\nNon-authoritative answer:\nName: mail.daymayr.test\nAddress: 192.0.2.46',
    'Помнишь, как проверяли имя Git-сервера? Сейчас нужен такой же запрос.',
    'После nslookup укажи полное имя почтового сервера.',
    'Учебный DNS вернул 192.0.2.46. Ссылка на Roundcube в уроке нужна только после отдельной установки почтового стенда.',
    {insert:'mail.daymayr.test',other:{'dig +short mail.daymayr.test':'192.0.2.46','dig mail.daymayr.test +short':'192.0.2.46','host mail.daymayr.test':'mail.daymayr.test has address 192.0.2.46'}}),
  15:exercise(
    'Очередь пуста. Какой снимок ещё рано публиковать? У него после ERROR нет OK. Через grep выведи из /var/log/photostock.log строки с полным именем этого снимка.',
    'grep -F coat-08.jpg /var/log/photostock.log','12:03 ERROR coat-08.jpg',
    'Сверь имена. После ошибки один снимок обработали повторно. У другого подтверждения ещё нет.',
    'После grep укажи -F для точного поиска текста, затем имя снимка и путь к журналу.',
    'Отложи coat-08.jpg до повторной проверки. У coat-09.jpg после ERROR есть строка OK. Пустая очередь сама по себе не подтверждает успех.',
    {insert:'/var/log/photostock.log',sample:'12:03 ERROR coat-08.jpg\n12:04 ERROR coat-09.jpg\n12:06 OK    coat-09.jpg\n12:07 OK    coat-10.jpg',
     also:['grep coat-08.jpg /var/log/photostock.log','grep --fixed-strings coat-08.jpg /var/log/photostock.log',"grep 'coat-08\\.jpg' /var/log/photostock.log","grep 'coat-08[.]jpg' /var/log/photostock.log"]}),
  49:exercise(
    'До перезагрузки на витрине был 41 визит. Теперь закладка Амины даёт ответ ниже. Запроси адрес из Location через curl с учебным сертификатом /etc/ssl/certs/daymayr.crt. Что показывает витрина?',
    'curl -4sS --cacert /etc/ssl/certs/daymayr.crt https://daymayr.test/index.php',
    '<meta charset="UTF-8">\n<h1>DAYMAYR Boutique</h1>\n<h2>Осенняя коллекция</h2>\n<p>Всего визитов: 42</p>',
    'Код 301 показывает адрес перехода. Чтобы увидеть число визитов, запроси саму страницу по HTTPS. Проверка сертификата должна остаться включённой.',
    'Укажи после curl параметр --cacert и путь к публичному сертификату. Затем добавь адрес закладки целиком.',
    'На витрине название магазина и 42 визита. Сертификат проверен, страница показала ещё один визит. Чтобы отдельно проверить запись в базе, сравни это число с результатом SQL-запроса.',
    {sample:'После загрузки final-01\nHTTP/1.1 301 Moved Permanently\nLocation: https://daymayr.test/index.php'})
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
  if(command===expected||((id===6||id===25)&&!expected.startsWith('sudo ')&&command==='sudo '+expected))return output
  if(id===10&&expected==='crontab -l'&&/^sudo (?:crontab (?:-u student -l|-l -u student)|-u student crontab -l)$/.test(command))return output
  if(id===40&&expected==='ldconfig -p'&&/^(?:sudo )?(?:\/(?:usr\/)?sbin\/)?ldconfig -p *\| *grep (?:-F )?(['"]?)libphoto(?:\.so(?:\.1)?)?\1$/.test(command))return output.split('\n')[0]
  if(id===25&&expected==='lvs'&&/^(?:sudo )?lvs (?:-o |--options[ =])vg_name,lv_name,lv_size,devices$/.test(command))
    return 'VG  LV   LSize  Devices\nvg0 data 20.00g /dev/vdb1(0)'
  if(id===32&&expected==='lsblk -f'){
    const disk=command.match(/^(?:sudo )?lsblk (?:-f|--fs) \/dev\/vdb(1?)$/)
    if(disk)return output.split('\n').filter((s,i)=>i===0||s.includes('vdb'+disk[1])).join('\n').replace('└─vdb1',disk[1]?'vdb1  ':'└─vdb1')
    if(/^(?:sudo )?lsblk (?:-f|--fs)$/.test(command))return output
    if(/^(?:sudo )?lsblk (?:-o |--output[ =])NAME,FSTYPE,UUID,MOUNTPOINTS?$/.test(command)){
      // matchesPractice validates the command before the simulator supplies
      // a disk listing. Only the rendering pass has UUIDs to format.
      if(!output)return ''
      const uuid=output.match(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/g)
      if(uuid?.length!==2)return null
      return 'NAME   FSTYPE UUID                                 '+command.split(',').at(-1)+'\nvda\n└─vda1 ext4   '+uuid[0]+' /\nvdb\n└─vdb1 ext4   '+uuid[1]
    }
    const columns=command.match(/^(?:sudo )?lsblk (?:-o |--output[ =])NAME,(?:(SIZE,TYPE,))?FSTYPE(,MOUNTPOINTS?)?( \/dev\/vdb)?$/)
    if(columns){
      const size=Boolean(columns[1]),mount=columns[2]?.slice(1)
      const row=(name,detail,type='',path='')=>[name,size&&detail,type,path].filter(Boolean).join(' ').trimEnd()
      return [row('NAME   ','SIZE TYPE','FSTYPE',mount),...columns[3]?[]:[row('vda    ',' 40G disk'),row('└─vda1 ',' 40G part','ext4  ',mount&&'/')],row('vdb    ','  5G disk'),row('└─vdb1 ','  5G part','ext4')].join('\n')
    }
  }
  if(id===22&&expected==='cat /proc/mdstat'){
    if(command==='sudo cat /proc/mdstat')return output
    if(/^sudo mdadm (?:--detail|-D) \/dev\/md0$/.test(command))
      return '/dev/md0:\n        Raid Level : raid1\n             State : clean\n    Active Devices : 2\n    Failed Devices : 0\n\n    Number   Major   Minor   RaidDevice State\n       0     252       17        0      active sync   /dev/vdb1\n       1     252       33        1      active sync   /dev/vdc1'
  }
  if(id===28&&expected==='groups intern'){
    if(/^(?:sudo )?id -(?:Gn|nG) intern$/.test(command))return 'intern photos sudo'
    if(/^(?:sudo )?id intern$/.test(command))return 'uid=1001(intern) gid=1001(intern) groups=1001(intern),1002(photos),27(sudo)'
    if(command==='sudo groups intern')return output
  }
  if(id===14&&expected==='systemctl is-active zabbix-agent'&&/^(?:sudo )?systemctl (?:--no-pager )?status zabbix-agent(?:\.service)?(?: --no-pager)?$/.test(command))
    return '● zabbix-agent.service - Zabbix Agent\n     Loaded: loaded (enabled)\n     Active: active (running)'
  if(id===6&&expected==='sudo nginx -t'&&['sudo nginx -t -c /etc/nginx/nginx.conf','sudo nginx -c /etc/nginx/nginx.conf -t'].includes(command))return output
  if(id===7&&expected==='systemctl is-active smbd'&&/^(?:sudo )?systemctl (?:--no-pager )?status smbd(?:\.service)?(?: --no-pager)?$/.test(command))
    return '● smbd.service - Samba SMB Daemon\n     Active: active (running)'
  if(id===31&&expected==='umask'&&command==='umask -S')return 'u=rwx,g=rx,o=rx'
  if(id===31&&expected==='umask'&&command==='umask -p')return 'umask 0022'
  const equivalents={
    29:['ls -l index.html','ls -l ./index.html','ls -ld index.html','ls -dl index.html','ls -ld ./index.html','ls -dl ./index.html','ls -la index.html','ls -al index.html','ls -la ./index.html','ls -al ./index.html'],
    7:['systemctl is-active smbd','systemctl is-active smbd.service','sudo systemctl is-active smbd','sudo systemctl is-active smbd.service'],
    19:['ionice -p 42','ionice --pid 42','ionice --pid=42','sudo ionice --pid 42','sudo ionice --pid=42','ionice -p42','sudo ionice -p 42','sudo ionice -p42'],
    40:['ldconfig -p','/sbin/ldconfig -p','/usr/sbin/ldconfig -p','sudo ldconfig -p','sudo /sbin/ldconfig -p','sudo /usr/sbin/ldconfig -p'],

    13:['systemctl get-default','sudo systemctl get-default'],
    26:['apt show curl','sudo apt show curl','apt show "curl"',"apt show 'curl'","sudo apt show 'curl'",'sudo apt show "curl"'],
    18:['nice','/usr/bin/nice'],
    38:['dpkg -S /usr/bin/curl','dpkg --search /usr/bin/curl','dpkg-query -S /usr/bin/curl','dpkg-query --search /usr/bin/curl'],
    33:['lsblk -f','lsblk --fs','sudo lsblk -f','sudo lsblk --fs'],
    14:['systemctl is-active zabbix-agent','systemctl is-active zabbix-agent.service','sudo systemctl is-active zabbix-agent','sudo systemctl is-active zabbix-agent.service'],
    9:['fwconsole --version','fwconsole -V','sudo fwconsole --version','sudo fwconsole -V']
  }
  const pair=equivalents[id]
  return pair&&pair[0]===expected&&pair.includes(command)?output:null
}
// A real but unrelated command is not a mistake. Say what it does and return to the task.
// The simulator never runs a shell, so it also says plainly what it cannot do.
export function terminalReply(id,line,ex){
  const text=line.trim(),cmd=text.replace(/^sudo\s+/,'').replace(/\s+/g,' ')
  if(!cmd)return 'Попробуй набрать команду. Если застрянешь, нажми «Подсказка».'
  if(/^(?:\$ |~ \$ |[^\s]+@[^\s]+[$#] )/.test(cmd))return 'В начале затесалось приглашение терминала. Введи только саму команду.'
  if(/[\r\n]/.test(text))return 'Похоже, тут несколько строк. Оставь только одну команду для этой проверки.'
  if(id===32&&/^lsblk(?: --tree| (?:-o|--output) NAME,SIZE,TYPE)?$/.test(cmd))
    return 'NAME  SIZE TYPE\nvda    40G disk\n└─vda1 40G part\nvdb     5G disk\n└─vdb1  5G part\nАслан · Видишь vdb1? Слово part означает раздел. Чтобы убедиться в наличии ext4, добавь сведения о файловой системе.'
  if(id===1033&&!cmd.includes('/dev/vda')&&/^(?:e2fsck|fsck(?:\.ext4)?|mkfs(?:\.ext4)?)\b/.test(cmd))
    return 'Стоп. Пока мы не сверили раздел и точку подключения, ничего не исправляем. Посмотри список дисков.'
  if(id===22&&/^mdadm --wait \/dev\/md0$/.test(cmd))return 'Ожидание завершилось. Теперь посмотри состояние массива и убедись, что оба раздела на месте.'
  if(id===1044&&/^ps -p 2140(?: -o (?:user,pid,args|pid,user,args))?$/.test(cmd)){
    const row=cmd.endsWith('user,pid,args')?'USER       PID COMMAND\nstudent   2140 sleep 600':cmd.endsWith('pid,user,args')?'  PID USER     COMMAND\n 2140 student  sleep 600':'  PID TTY          TIME CMD\n 2140 pts/0    00:00:00 sleep'
    return row+'\nАслан · Сверил процесс. Теперь попроси его завершиться обычным сигналом.'
  }
  if(/^(?:mkfs(?:\.\w+)?|mkswap|wipefs|dd|fdisk|parted|mdadm|pvcreate|lvremove|fsck(?:\.\w+)?|e2fsck)\b/.test(cmd))
    return /\/dev\/vda(?:\d+)?(?:\s|$)/.test(cmd)?
      'Остановись. Здесь vda — системный диск. Можно потерять систему и данные. Тренажёр ничего не изменил. Сверь имя учебного раздела.':
      'Стоп. Так можно изменить данные на диске. Здесь команда не выполнялась. Сверь название отключённого учебного раздела и условие задачи.'
  if(id===10&&/^(?:sudo\s+-u\s+student\s+)?crontab\s+-e$/.test(text))
    return 'Параметр -e открывает расписание для правки. Сохранять заново не нужно. Чтобы только увидеть записи, используй -l.'
  if(id===10&&/^sudo\s+-u\s+\S+\s+crontab\b/.test(text))
    return 'Ключ -u выбирает пользователя, от чьего имени sudo запустит crontab. Нужна таблица student. Проверь её от своего имени.'
  if(id===10&&/^sudo\s+crontab\b/.test(text)&&/(?:^|\s)-u/.test(cmd))return 'Сверь логин и флаг просмотра. Нужна таблица пользователя student.'
  if(id===10&&/^sudo\s+crontab\b/.test(text))return 'Так ты откроешь таблицу root. Задание записано в расписании student. Проверь его от своего имени.'
  const answer=(output,about)=>output+'\nАслан · Команда сработала и ответила, '+about+'. А в задании вопрос другой. Прочитай его ещё раз.'
  if(/^sudo\s/.test(text)&&['whoami','id -un'].includes(cmd))return answer('root','от чьего имени выполнена эта команда с sudo')
  if(id===28&&cmd==='id'&&text==='id')return 'uid=1000(student) gid=1000(student) groups=1000(student),100(users)\nАслан · Это группы student. Укажи логин стажёра intern.'
  if(id===28&&/^(?:groups|id(?: -(?:Gn|nG))?)(?: \w[\w.-]*)?$/.test(cmd)&&!cmd.endsWith(' intern'))
    return 'Проверь логин. Нужны группы стажёра intern, включая photos и sudo.'
  if(ex.command.includes('|')&&!cmd.includes('|')&&cmd.split(' ')[0]===ex.command.split(' ')[0])return 'Здесь можно связать две команды. Как передать вывод первой на вход второй?'
  if(id===1011&&/^touch\s+(?:(?:\.|~|\/home\/d\.ivanov)\/)?env_vars$/.test(cmd))
    return 'В начале имени нужна точка. Без неё получится другой файл, он будет виден в обычном списке.'
  if(id===1035&&/^ln\s+(?:-s|--symbolic)\s+(?:\.\/)*winter\/coat\.jpg\s/.test(cmd))
    return 'Ссылка лежит в images. С таким путём она ищет снимок в images/winter. Сначала поднимись на один уровень из images, затем укажи зимнюю папку.'
  if(id===1003){
    const inside=ex.command==='mkdir fonts'
    if(/^cd(?: |$)/.test(cmd))return inside?'Ты уже в assets. Чтобы вернуться в папку проекта, набери `cd ..`.':'Ты в папке проекта. Проверь путь к assets.'
    if(inside&&cmd.startsWith('mkdir '))return /^sudo\s/.test(text)?'Здесь хватает твоих прав. Попробуй без `sudo`.':'Ты уже в assets. Проверь имя новой папки. Писать перед ним assets/ не нужно.'
    if(/^mkdir (?:-p )?(?:\.\/)?fonts\/?$/.test(cmd))return 'Так папка появится рядом с assets, а нужна внутри. Напиши путь: сначала assets, потом косая черта и имя.'
  }
  if(id===1004&&cmd.startsWith('cp ')&&cmd.includes('photo3.gif'))
    return 'Копирование оставит исходный файл на месте. Здесь его нужно переместить. Файлы пока не изменились.'
  if(cmd.split(' ')[0]===ex.command.replace(/^sudo /,'').split(' ')[0])return 'Начало знакомое. Сверь параметры с заданием и попробуй ещё раз.'
  // The prompt describes a specific desk. Never infer a path from how the
  // author chose to phrase the question, or guess it on a second machine.
  const lesson=id%1000
  const cwd={3:'/home/student/daymayr_project',4:'/home/student/project_catalog',
    11:'/home/d.ivanov',35:'/home/student/project_catalog',17:'/var/log/nginx'}[lesson]
  if(cmd==='pwd'&&cwd)return answer(cwd,'в какой ты папке')
  if(['whoami','id -un'].includes(cmd)&&[3,4,11,28,35].includes(lesson))
    return answer(lesson===11?'d.ivanov':'student','под каким логином ты работаешь')
  if(['hostname','uname -n'].includes(cmd)&&[3,4,11,16,28,35].includes(lesson))
    return answer(lesson===16?'kassa-02':'daymayr','как называется сервер')
  if(/[а-яё]/i.test(cmd.split(' ')[0]))return 'Терминал понимает только команды, обычные слова он не разберёт. Не помнишь команду — нажми «Подсказка».'
  const name=cmd.split(' ')[0]
  const known='adduser command dpkg-query gpasswd pgrep rndc apt apt-cache apt-get asterisk awk bash blkid cat cd chgrp chmod chown clear cp crontab curl cut date df diff dig dmesg dpkg du echo env export fdisk find findmnt free fsck fwconsole getent grep groupadd groups gunzip gzip head history host hostname hostnamectl htop id ip iptables journalctl kill last ldconfig ldd less ln lsblk ls lsof lvcreate lvextend lvs man mdadm mkdir mkfs more mount mv mysql nano netstat nft nginx nice nslookup passwd php ping ps pvcreate pvs pwd python3 renice rm rmdir route rsync scp sed service sort ss ssh stat su systemctl tail tar tee timedatectl top touch tree type ufw umask umount uname uniq unzip uptime useradd userdel usermod vgcreate vgs vi vim w wc wget whereis which who whoami xargs yum zip'.split(' ')
  if(known.includes(name))return 'Есть такая команда — '+name+'. В этой проверке она не выполняется. Данные не изменились.'
  if(known.includes(name.toLowerCase()))return 'Linux различает большие и маленькие буквы. Попробуй набрать '+name.toLowerCase()+' маленькими.'
  if(/^[\w-]+$/.test(name))return 'Тренажёр не знает команды '+name+'. Проверь, нет ли опечатки, или открой подсказку.'
  return 'Этот вариант тренажёр не распознал. Попробуй ещё раз или открой подсказку.'
}
export function createChecker(exercises){
  // The photo exercises ask for a line, not a count. Only accept switches
  // which preserve the lines returned for these specific examples.
  function photoPattern(parts){
    let fixed=false,fold=false,extended=false
    const needle=parts.at(-1)
    if(!needle)return ''
    for(const [i,opt] of parts.slice(0,-1).entries()){
      if((opt==='--'||opt==='-e')&&i===parts.length-2)continue
      if(opt==='--fixed-strings')fixed=true
      else if(opt==='--ignore-case')fold=true
      else if(opt==='--extended-regexp')extended=true
      else if(/^-[iFEw]+$/.test(opt)){
        fixed||=opt.includes('F')
        fold||=opt.includes('i')
        extended||=opt.includes('E')
      }else return ''
    }
    if(fixed&&extended)return ''
    const word=fold?needle.toLowerCase():needle
    return fixed?word:word.replace(/\\\.|\[\.\]/g,'.').replace(/^(\/opt\/photostock\/)?\[i\]/,'$1i')
  }
  function tokens(line,exercise){
    const text=line.trim()
    if(!text || /[\r\n\x00]/.test(text))return null
    if(exercise.editor){
      const fields=text.split(/\s+/)
      if(fields.length===2&&['Перенос','Письмо'].includes(exercise.editor))fields[1]=fields[1].toLowerCase()
      return fields
    }
    const args=[]
    let word='',quote='',started=false
    const end=()=>{
      if(started)args.push(word)
      word='';started=false
    }
    for(let i=0;i<text.length;i++){
      const ch=text[i]
      if(quote){
        if(quote==='"'&&ch==='\\'&&text[i+1]==='"'){word+='"';i++;continue}
        if(quote==='"'&&ch==='\\'&&text[i+1]==='$'&&/\d/.test(text[i+2])){word+='$';i++;continue}
        if(quote==='"'&&ch==='$'&&/\d/.test(text[i+1]))return null
        if(ch===quote)quote=''
        else word+=ch
      }else if(ch==='\\'&&text[i+1]==='.'&&(exercise.insert==='/var/log/photostock.log'||exercise.command==='ps aux | grep image_processor.py')){
        // Without quotes the shell itself consumes the backslash before a dot.
        word+='.';started=true;i++
      }else if(ch==="'"||ch==='"'){
        // A quoted tilde won't expand, nor will a single-quoted date.
        if(text[i+1]==='~'||(ch==="'"&&text.slice(i+1).split("'")[0].includes('$(')))return null
        quote=ch;started=true
      }else if(ch==='$'&&text.startsWith('$(date +',i)){
        const date=['$(date +%F)','$(date +%Y-%m-%d)'].find(v=>text.startsWith(v,i))
        if(!date)return null
        word+=date;started=true;i+=date.length-1
      }else if(ch==='|'||ch==='<'||ch==='>'||ch==='&'){
        // Operators inside quotes are arguments. A redirect can touch the filename.
        if(ch==='&'){
          if(text[i+1]!=='&')return null
          end();args.push('\x00and');i++
        }else if(ch==='>'&&word==='2'&&/(?:^|\s)2$/.test(text.slice(0,i))){
          word='';started=false;args.push('\x00err')
        }else{
          end()
          args.push({'|':'\x00pipe','<':'\x00in','>':'\x00out'}[ch])
        }
      }else if(ch==='~'&&!word&&(started||/['"]/.test(text[i+1])))return null // ""~/ and ~"/" keep a literal tilde
      else if(/\s/.test(ch))end()
      else{word+=ch;started=true}
    }
    if(quote)return null
    end()
    // Normalise only the operand being taught. Quoting has already been
    // resolved, so quoted operators and other arguments stay literal.
    if(exercise.command==='systemctl is-enabled nginx'&&args.includes('status')&&args.includes('--no-pager')&&args.includes('systemctl')){
      const i=args.indexOf('--no-pager')
      if(i===args.indexOf('systemctl')+1){args.splice(i,1);args.push('--no-pager')}
    }
    // Only the file operand can lose its leading ./. Leave switches,
    // patterns and filenames printed by wc untouched.
    const verb=args[0]==='sudo'?1:0
    if(exercise.command.startsWith('zabbix_get ')&&args[verb]==='zabbix_get'){
      const options=new Map()
      for(let i=verb+1;i<args.length;i++){
        const flag=args[i].match(/^(-[skp])(.+)?$|^--(host|key|port)(?:=(.*))?$/)
        if(!flag)return null
        const name=flag[1]||{host:'-s',key:'-k',port:'-p'}[flag[3]]
        const value=flag[2]??flag[4]??args[++i]
        if(!value||options.has(name))return null
        options.set(name,value)
      }
      if(options.has('-p')&&options.get('-p')!=='10050')return null
      return ['zabbix_get','-s',options.get('-s'),'-k',options.get('-k')]
    }
    if(exercise.command==='ps aux | grep image_processor.py'){
      if(args[0]==='pgrep'){
        const pattern=photoPattern(args.slice(-1))
        if(pattern==='image_processor.py'||pattern==='/opt/photostock/image_processor.py')args[args.length-1]='image_processor.py'
        for(let i=1;i<args.length-1;i++){
          if(args[i]==='--full')args[i]='-f'
          if(args[i]==='--list-full')args[i]='-a'
        }
      }
      if(args[0]==='ps'&&args[2]==='\x00pipe'&&args[3]==='grep'){
        const pattern=photoPattern(args.slice(4))
        if(pattern==='image_processor.py'||pattern==='/opt/photostock/image_processor.py')args.splice(4,args.length-4,'image_processor.py')
      }
    }
    if(exercise.insert==='/var/log/photostock.log'&&args[0]==='grep'&&photoPattern(args.slice(1,-1))==='coat-08.jpg')
      args.splice(1,args.length-2,'-F','coat-08.jpg')
    if(exercise.command==='lsblk -f'&&args[verb]==='lsblk'&&args[verb+1]==='--fs')args[verb+1]='-f'
    if(args.at(-2)==='\x00out'&&args.at(-1)==='./errors.txt')args[args.length-1]='errors.txt'
    if(args[verb]==='cat'&&args[verb+2]==='\x00pipe'&&args[verb+3]==='grep'&&['./access.log','./data/raw/events.log'].includes(args[verb+1]))args[verb+1]=args[verb+1].slice(2)
    if(args[verb]==='grep'&&args[verb+2]==='./data/raw/events.log'&&args[verb+3]==='\x00pipe')args[verb+2]='data/raw/events.log'
    if(exercise.command.startsWith('df -h ')&&args[verb]==='df'&&args[verb+1]==='--human-readable')args[verb+1]='-h'
    if(exercise.command==='df -h | grep /dev/sdb1'){
      if(args[verb]==='lsblk'&&args[verb+1]==='--fs')args[verb+1]='-f'
      if(args[verb]==='lsblk'&&args[verb+1]==='--output')args[verb+1]='-o'
      if(args[verb]==='lsblk'&&args[verb+1]?.startsWith('--output='))args.splice(verb+1,1,'-o',args[verb+1].slice('--output='.length))
      if(args[verb]==='findmnt'&&args[verb+1]==='--source')args[verb+1]='-S'
    }
    if(exercise.command.startsWith('sudo lvcreate ')&&args[0]==='sudo'&&args[1]==='lvcreate'){
      const name=args.indexOf('-ndata')
      if(name>=2)args.splice(name,1,'-n','data')
      // The reference exercise uses 20 GiB. Keep name, group and all other operands.
      for(let i=2;i<args.length;i++){
        if(['-L','--size'].includes(args[i-1])&&/^(20[gG]|20480[mM])$/.test(args[i]))args[i]='20G'
        args[i]=args[i].replace(/^(-L|--size=)(?:20[gG]|20480[mM])$/,(_,flag)=>flag+'20G')
      }
    }
    if(exercise.command==='df -h | grep /dev/sdb1'&&['df','findmnt'].includes(args[verb])&&!args.includes('\x00pipe')&&args.at(-1)==='/var/log/nginx/')args[args.length-1]='/var/log/nginx'
    if(exercise.command.startsWith('tar -czf /tmp/site.tar.gz ')&&args.at(-3)==='-C'){
      args[args.length-2]=args.at(-2)?.replace(/^\/var\/www\/$/,'/var/www')
      args[args.length-1]=args.at(-1)?.replace(/^istore\/$/,'istore')
    }
    if(exercise.command.startsWith('tar -tzf ')&&args[0]==='tar')
      args[args.length-1]=args.at(-1).replace('$(date +%Y-%m-%d)','$(date +%F)')
    if(['nslookup','host','dig'].includes(args[0]))for(const [i,arg] of args.entries())
      if(/^(?:git\.office\.local|mail\.daymayr\.test)\.?$/i.test(arg))args[i]=arg.toLowerCase().replace(/\.$/,'')
    if(args[0]==='dig'&&args.includes('git.office.local')){
      if(args.includes('+tcp'))args.splice(args.indexOf('+tcp'),1)
      if(args.includes('+short'))args.push(...args.splice(args.indexOf('+short'),1))
    }
    if(args[0]==='ping'&&['-c3','-c4'].includes(args[1]))args.splice(1,1,'-c',args[1].slice(2))
    if(args[0]==='ping'&&args[1]==='-c'&&args[3]==='-4')args.splice(3,1)
    if(exercise.command.startsWith('bash ~/backup.sh prices ')&&args[0]==='bash'){
      for(let i=2;i<args.length;i++)args[i]=args[i].replace(/^(?:\.\/)+/,'').replace(/\/+$/,'')
    }
    if(exercise.command.startsWith('smbclient ')&&args[0]==='smbclient'){
      // The walkthrough accepts the login both attached to -U and separated.
      if(args.length===5){
        const compact=args.findIndex(a=>a.startsWith('-U')&&a.length>2)
        if(compact>0)args.splice(compact,1,'-U',args[compact].slice(2))
      }
      if(args.length!==6)return null
      const flags={'--user':'-U','--authentication-file':'-A','--command':'-c'}
      for(let i=1;i<args.length;i++)if(Object.hasOwn(flags,args[i]))args[i]=flags[args[i]]
      // A single share plus two flag/value pairs, in any order. Keep the
      // account, destination and direction of the transfer for the comparison.
      const share=args.indexOf(exercise.insert),auth=args.findIndex(a=>a==='-U'||a==='-A'),run=args.indexOf('-c')
      const positions=[share,auth,auth+1,run,run+1]
      if(positions.every(i=>i>0&&i<args.length)&&new Set(positions).size===5){
        const command=args[run+1].trim().replace(/\s+/g,' ').replace(/^put \.\/update\.txt /,'put update.txt ')
        args.splice(1,5,args[share],args[auth],args[auth+1],'-c',command)
      }
    }
    if(exercise.command.startsWith('curl -i ')&&args[0]==='curl'){
      const operands=[]
      let headers=false
      for(const token of args.slice(1)){
        if(token==='--include'||token==='--show-headers'||/^-[sS4]*i[sS4]*$/.test(token))headers=true
        else if(!/^-[4sS]+$/.test(token)&&!['--silent','--show-error','--ipv4'].includes(token))operands.push(token.replace(/^(http:\/\/127\.0\.0\.1:48021)\?/,'$1/?'))
      }
      return headers?['curl','-i',...operands]:args
    }
    if(exercise.command.includes(' --cacert ')&&args[0]==='curl'){
      // Accept the same trusted GET in either option order. Preserve option
      // operands. A header request, bypass, second URL or pipeline is different.
      const addresses=[]
      let cert
      for(let i=1;i<args.length;i++){
        const arg=args[i]
        if(arg==='--cacert'&&cert===undefined&&i+1<args.length)cert=args[++i]
        else if(!/^-[4sS]+$/.test(arg)&&!['--silent','--show-error','--ipv4'].includes(arg))addresses.push(arg)
      }
      return ['curl','--cacert',cert,...addresses]
    }
    if(exercise.command.startsWith('sudo ionice ')&&args[0]==='sudo'&&args[1]==='ionice'){
      for(let j=2;j<args.length;j++)if(/^-[cnp]\d+$/.test(args[j]))args.splice(j,1,args[j].slice(0,2),args[j].slice(2))
      const i=args.findIndex(a=>/^--pid(?:=\d+)?$/.test(a))
      if(i>=2)args.splice(i,1,'-p',...args[i].split('=').slice(1))
    }
    if(exercise.command.startsWith('sudo mdadm ')&&args[0]==='sudo'&&args[1]==='mdadm')
      for(let i=2;i<args.length;i++){
        if(/^-[ln]\d+$/.test(args[i]))args.splice(i,1,args[i].slice(0,2),args[i].slice(2))
        if(args[i]==='--level=raid1')args[i]='--level=1'
        if(args[i]==='raid1'&&['--level','-l'].includes(args[i-1]))args[i]='1'
      }
    if(exercise.command.startsWith('sudo e2fsck ')&&args[0]==='sudo'&&['e2fsck','fsck','fsck.ext4'].includes(args[1])){
      if(args[1]==='fsck'&&args[2]==='-t'&&args[3]==='ext4')args.splice(2,2)
      const flags=args.slice(2,-1)
      if(flags.length===1&&/^-(?:[pa]|f[pa]|[pa]f)$/.test(flags[0])||
        flags.length===2&&flags.includes('-f')&&flags.some(v=>/^-[pa]$/.test(v)))
        return ['sudo','e2fsck','-p',args.at(-1)]
    }
    if(exercise.command.startsWith('journalctl ')){
      if(args[0]==='sudo'&&args[1]==='journalctl')args.shift()
      if(args[1]==='-bx')args[1]='-xb'
      if(args.at(-2)==='--ignore-case')args[args.length-2]='-i'
    }
    if(exercise.command==='journalctl -b | grep -i failed'&&args.at(-2)==='-i'&&args.at(-1)?.toLowerCase()==='failed')args[args.length-1]='failed'
    // On these logs, an HTTP status is three digits after the quoted request.
    // In a union BOTH alternatives need that boundary. The trailing space is optional.
    if(exercise.insert==='~/project/access.log'&&args[0]==='grep'){
      if(args[1]==='--extended-regexp')args[1]='-E'
      const extended=args[1]==='-E',i=extended?2:1,pattern=args[i]||''
      if(/^" 40\[(?:34|43|3-4)\] ?$/.test(pattern))args[i]='" 40[34] '
      else if(extended){
        const branches=pattern.split('|').map(s=>s.replace(/ $/,''))
        if(branches.length===2&&branches.sort().join('|')==='" 403|" 404')args[i]='" 40[34] '
        else if(pattern.startsWith('" ')&&!pattern.endsWith(' '))args[i]+=' '
      }
    }
    if(args[0]==='awk'&&args.length===3&&/^\$9\s*==\s*(403|404)\s*\|\|\s*\$9\s*==\s*(403|404)$/.test(args[1])){
      const codes=args[1].match(/40[34]/g)
      if(codes[0]!==codes[1])args[1]='$9 == 403 || $9 == 404'
    }
    if(exercise.packages&&args[0]==='sudo'&&['apt','apt-get','dpkg'].includes(args[1])){
      if(args[1]==='dpkg')return ['-P','--purge'].includes(args[2])?['sudo','apt','purge',...args.slice(3).sort()]:null
      const n=args[2]==='purge'?3:args[2]==='remove'&&args[3]==='--purge'?4:0
      if(n)return ['sudo','apt','purge',...args.slice(n).sort()]
    }
    // A tilde expands only at the beginning of a word. Normalizing ./
    // first would silently turn an ordinary name into a home directory.
    if(args.some(a=>/^(?:\.\/+)+~(?:\/|$)/.test(a)))return null
    // For mkdir a leading ./, a closing slash and -p lead to the same folder.
    const mkdir=args[0]==='mkdir'?0:exercise.inside&&args[0]==='cd'&&args[2]==='\x00and'&&args[3]==='mkdir'?3:-1
    if(mkdir>=0&&args.length>mkdir+1)return [...args.slice(0,mkdir+1),...args.slice(mkdir+1).filter(a=>a!=='-p'&&a!=='--parents').map(a=>a.replace(/^\/home\/student\//,'~/').replace(/^(?:\.\/+)+(?=[^-])/,'').replace(/(.)\/+$/,'$1'))]
    if(args[0]==='ln'&&['-s','--symbolic'].includes(args[1])&&args[2]==='./../winter/coat.jpg')args[2]=args[2].slice(2)
    if(exercise.command.includes('grep "')&&exercise.command.includes(' > ')){
      const i=args[0]==='sudo'?1:0
      if(args[i]==='grep'){
        const file=i+(args[i+1]==='-F'?3:2)
        if(/^\.\/[^/]/.test(args[file])&&args[file+1]==='\x00out')args[file]=args[file].slice(2)
        if(args[i+1]==='-F'&&['ERROR','EvilBot'].includes(args[i+2]))args.splice(i+1,1)
      }
    }
    if(!exercise.protectedLog&&!exercise.command.startsWith('sudo ')&&args[0]==='sudo' && ['systemctl','dpkg','df','findmnt','lsblk','ls','ping','ip','groups','id','ps','kill','chmod','nginx','wc'].includes(args[1]))args.shift()
    // Recursive headings retain ./ and the trailing slash after tilde expansion.
    if(exercise.tree&&args[0]==='ls'){
      const paths=[]
      let flags=''
      for(const arg of args.slice(1)){
        if(arg==='--recursive')flags+='R'
        else if(/^-[R1C]+$/.test(arg))flags+=arg.slice(1)
        else paths.push(arg)
      }
      if(flags.includes('R')){
        if(paths.length>1)return null
        const format=flags.lastIndexOf('1')>flags.lastIndexOf('C')?'-1R':'-R'
        return ['ls',format,(paths[0]??'.').replace(/^~\//,'/home/student/')]
      }
    }
    return args.map((arg,i)=>{
      // Only a file operand can be relative to the exercise directory.
      // In particular, never strip a path off a program name or a pattern.
      if(i===0||i===verb||(exercise.cwd==='~'&&i!==args.length-1))return arg
      // A relative path is equivalent to a filename only in a file operand.
      // ./-c must never turn into grep's count option or ./ERROR into a pattern.
      if(i&&arg.startsWith('./')&&!arg.startsWith('.//')&&!arg.startsWith('./-')&&
        (['ls','mv','touch'].includes(args[0])||['ln','chmod'].includes(args[0])&&i===args.length-1||(args[0]==='grep'&&i>=2&&i===args.length-1)||!exercise.protectedLog&&!(args[0]==='wc'&&arg==='./errors.txt')&&args.slice(0,i).includes('wc'))){
        arg=arg.slice(2)||'.'
      }
      const home=exercise.home||'/home/student'
      if(arg===home)arg='~'
      else if(arg.startsWith(home+'/'))arg='~/'+arg.slice(home.length+1)
      if(exercise.directory==='~'&&args[0]==='ls'&&i===args.length-1&&arg==='~/.')arg='~'
      if(exercise.cwd&&(args[0]!=='ln'||i===args.length-1)&&arg.startsWith(exercise.cwd+'/')){
        const name=arg.slice(exercise.cwd.length+1)
        if(!name.startsWith('-'))arg=name
      }
      if(exercise.directory && arg.endsWith('/') && arg.slice(0,-1).endsWith(exercise.directory))arg=arg.slice(0,-1)
      return arg
    })
  }
  function key(line,exercise){
    const args=tokens(line,exercise)
    return args&&JSON.stringify(args)
  }
  function walk(path,dir){
    if(typeof dir==='string')return path+':'+(dir?'\n'+dir:'')
    const children=Object.entries(dir).map(([name,child])=>walk(path.replace(/\/$/,'')+'/'+name,child))
    return [path+':\n'+Object.keys(dir).join('  '),...children].join('\n\n')
  }
  const solutions=new Map()
  for(const [id,exercise] of Object.entries(exercises)){
    const variants=new Map()
    for(const cmd of [exercise.command,...exercise.also||[]])variants.set(key(cmd,exercise),exercise.output)
    for(const [cmd,out] of Object.entries(exercise.other||{}))variants.set(key(cmd,exercise),out)
    if(exercise.tree){
      const {tree,project,directory}=exercise
      for(const dir of ['.',project,directory,'./'+directory,project+'/'+directory]){
        for(const path of [dir,dir+'/']){
          const out=walk(path,dir==='.'||dir===project?tree:tree[directory])
          variants.set(key('ls -R '+path,exercise),out)
          variants.set(key('ls -1R '+path,exercise),out.replaceAll('  ','\n'))
        }
      }
    }
    if(variants.has(null))throw Error('Invalid simulator answer in '+id)
    solutions.set(Number(id),variants)
  }
  function retry(id,input,ex){
    const cmd=input.trim().replace(/^sudo\s+/,'')
    if(ex.editor==='Перенос'){
      if(/^\/(?:var|home|$)/.test(cmd))return 'Это точка подключения. Найди имя устройства в столбце Filesystem.'
      if(/^(?:\/dev\/)?sda4\s+(?:да|yes)$/i.test(cmd))return 'По Avail места для снимков хватит. Сколько останется для журналов после переноса?'
      return 'Сверь устройство в столбце Filesystem. После него через пробел напиши «да» или «нет» с учётом запаса под журналы.'
    }
    if(ex.editor==='Письмо'){
      if(/\bSent\b|отправлен/i.test(cmd))return 'Копия в отправленных подтверждает отправку. Для проверки доставки найди письмо у адресата.'
      if(/\binbox\b|входящие/i.test(cmd))return 'Сверь тему и ящик получателя. В списке две поставки с похожими номерами.'
      return 'Найди письмо у получателя. Введи логин из первого столбца и папку из последнего через пробел.'
    }
    if(ex.editor==='Маршрут АТС')return 'До открытия отдел выбрать нельзя. Сверь номер общего ящика в условии и напиши «почта» и номер через пробел.'
    if(ex.editor)return 'Это строка расписания. Начни с минут и часов, укажи три поля для дней и месяцев. В конце нужен полный путь к скрипту.'
    if(!cmd||/[\r\n]/.test(cmd))return terminalReply(id,input,ex)
    if((id===1028||id===1041)&&/^usermod\s+-G(?:\s+|[A-Za-z])/.test(cmd)){
      const previous=id===1028?'photos':'managers'
      const groups=cmd.match(/^usermod\s+-G\s*(\S+)/)?.[1].split(',')||[]
      return 'Флаг -G заменит прежний список дополнительных групп. '+
        (groups.includes(previous)?'Группа '+previous+' указана, но пропадут все не перечисленные здесь группы. ':'Так пропадёт '+previous+'. ')+
        'Добавь -a, чтобы сохранить доступ.'
    }
    if(id===24&&/^awk\s+"/.test(cmd)&&/[^\\]\$9/.test(cmd))return 'В двойных кавычках оболочка подставит значение $9 до запуска awk. Возьми всё условие в одинарные кавычки.'
    if(id===24&&/^(?:awk|grep)\s/.test(cmd)&&/\s(['"])~\/[^'"]+\1$/.test(cmd))
      return 'В кавычках тильда `~` остаётся обычным символом. Сними кавычки только с пути к журналу. Само условие оставь в кавычках.'
    if(id===24&&/^awk\s/.test(cmd)){
      const [,expr,file]=tokens(cmd,ex)||[]
      if(expr&&file!==ex.insert)return 'Сверь путь к журналу. Нужен `'+ex.insert+'`.'
      if(/^\s*\$9\s*==/.test(expr))return 'Проверь два разных кода. Сравни `$9` с 403 и с 404, соедини условия через `||`.'
    }
    if(id===1037&&cmd==='useradd dev_user')return 'На этом сервере без -m у пользователя не появится домашняя папка. Добавь этот флаг перед логином. Тренажёр пока ничего не изменил.'
    if(/(?:^|\s)(?:\.\/+)+~(?:\/|\s|$)/.test(input))return 'В `./~` тильда будет буквальным именем в текущей папке. Для домашней папки начни путь с `~/`.'
    if(/&\s+&/.test(input))return 'Два знака `&&` образуют один оператор. Убери пробел между ними.'
    if(/\b2\s+>/.test(input)&&ex.command.startsWith('find '))return 'В `2>` цифра и знак идут вплотную. Иначе 2 станет аргументом, а в файл уйдёт обычный вывод.'
    if(ex.packages&&/^apt(?:-get)? remove (?!.*--purge)/.test(cmd))
      return 'remove оставит файлы настроек. Здесь просят удалить и их. Вспомни purge.'
    if(ex.command.includes('renice')&&/^renice\b/.test(cmd))return 'Сверь номер процесса, а потом значение nice. В этой задаче ты владеешь процессом.'
    // Never recommend extra privileges for a different action or device.
    if(!ex.protectedLog&&ex.command.startsWith('sudo ')&&!/^sudo\s/.test(input.trim())&&solutions.get(id).has(key('sudo '+cmd,ex)))
      return 'На учебном сервере этой команде нужны права администратора. Начни с `sudo`.'
    if(id===1008){
      if(/^systemctl\b/.test(cmd))return 'Служба уже активна. Проверь, для каких номеров у АТС есть адрес вызова.'
      if(cmd.includes('show endpoints'))return 'Это список профилей. Для вызова нужен ещё адрес зарегистрированного телефона.'
      if(cmd.includes('show channels'))return 'Каналы покажут текущий разговор. Сейчас нужны зарегистрированные телефоны, даже если никто не звонит.'
      if(/^asterisk\b/.test(cmd))return 'Передай запрос списка контактов одним аргументом в кавычках после -rx.'
    }
    if(id===1014){
      if(/^ping\b/.test(cmd))return 'Сетевой ping не проверяет ответ агента Zabbix. Запроси ключ у самого агента.'
      if(/^systemctl\b/.test(cmd))return 'Служба на db-02 уже активна. С monitor-01 проверь, отвечает ли агент на запрос.'
      if(/^zabbix_get\b/.test(cmd)){
        if(!cmd.includes(ex.insert))return 'Сверь адрес db-02. Нужен IP новой копии базы.'
        if(!cmd.includes('agent.ping'))return 'Проверь ключ. Нужен отклик агента, независимо от состояния базы.'
        return 'Укажи адрес и ключ по одному разу. Стандартный порт агента 10050 можно опустить.'
      }
    }
    if(ex.packages&&/exim4\s*[*?]/.test(cmd))return 'Маска может захватить и другие пакеты. По плану нужно удалить только три. Перечисли их имена через пробел без звёздочки.'
    if(ex.packages&&/(?:^|\s)exim4(?:$|\s)/.test(cmd))return 'Метапакет уже убран. Перечисли три оставшихся имени из задания без звёздочки и удали их вместе с настройками.'
    if(/['"]>['"]/.test(input)&&ex.command.includes(' > '))return 'В кавычках знак > станет обычным аргументом. Чтобы направить вывод в файл, оставь знак без кавычек.'
    if(id===1017){
      const args=tokens(input,ex)||[],i=args.indexOf('grep')
      if(i>0){
        args.splice(i+1,i===1&&args[i+1]==='-F'?2:1,'ERROR')
        if(solutions.get(id).has(JSON.stringify(args)))return 'Сверь метку события. В `~/errors.log` нужны строки с ERROR.'
      }
    }
    if(ex.protectedLog){
      const args=tokens(input,ex)||[]
      const file=args.find(a=>a==='access.log'||a==='./access.log'||a==='/var/log/nginx/access.log')
      if(file&&args.includes('\x00in'))return 'bash: '+file+': Permission denied\nАслан · Папка та самая. Но при перенаправлении < файл открывает твоя оболочка ещё до запуска команды. Передай имя файла самой утилите с нужными правами.'
      if(file&&args[0]==='cat'&&args.includes('\x00pipe')&&args.includes('wc'))
        return 'cat: '+file+': Permission denied\n0\nАслан · Видишь ноль? Не спеши говорить Амине, что журнал пустой. Глянь на строку выше. У cat нет доступа, вот и считать дальше нечего. Права нужны команде, которая читает файл.'
      if(file&&args[0]==='wc')return 'wc: '+file+': Permission denied\nАслан · С файлом ты угадал. А как дать команде права на чтение журнала?'
    }
    if(id===23&&/\b(?:dig|host|nslookup)\b/.test(cmd)&&cmd.includes('git.office.local')&&!cmd.includes('10.0.1.10'))return 'Здесь нужен ответ именно от учебного DNS. Укажи адрес сервера из задания в самой команде.'
    if(id===30&&/^dig\s+mail\.daymayr\.test\s*$/i.test(cmd))return 'Так ты получишь полный ответ DNS. Попробуй запросить у dig только адрес. Если не помнишь короткий вариант, открой подсказку.'
    if(id===30&&/^(?:nslookup|host|dig)\b/.test(cmd)&&!/(?:^|\s)mail\.daymayr\.test\.?(?:\s|$)/i.test(cmd))
      return 'Сверь полное имя почтового узла в заявке. Для самого домена и для почты DNS может вернуть разные адреса.'
    if(id===1049&&/^(?:nginx|systemctl|service)\b/.test(cmd)){
      if(!/\bnginx\s+.*-t\b/.test(cmd))return 'Сначала проверь исправленные настройки. Запрос на перечитывание должен уйти только после успешной проверки.'
      if(!/\breload\b/.test(cmd))return 'Проверка покажет ошибку в настройках, но сама служба их не перечитает. Добавь второе действие в ту же строку.'
      if(!cmd.includes('&&'))return 'Здесь перечитывание должно начаться только после успеха проверки. Выбери связку, которая остановится при ошибке.'
      return 'Сверь имя службы, порядок действий и права на каждую команду. Сначала проверка, затем перечитывание той же службой.'
    }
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
    if(id===44&&/\bhead\s+(?:-n\s*|--lines[= ]|-)5$/.test(cmd))return 'Одну строку займёт шапка таблицы. Сколько строк нужно для пяти процессов вместе с ней?'
    if(id===49&&cmd.startsWith('curl ')){
      if(/^curl (?:-(?:4|s) )?(?:-[4s]*I[4s]*|--head) (?:http:\/\/)?daymayr\.test\/?$/.test(cmd))
        return 'HTTP/1.1 301 Moved Permanently\nLocation: https://daymayr.test/\nАслан · Перенаправление работает. Открой саму закладку по HTTPS, чтобы увидеть счётчик.'
      if(/(?:^|\s)(?:-[4sSI]*k|--insecure)/.test(cmd))return 'Параметр -k отключает проверку сертификата. Здесь важно проверить, кому доверяем. Вместо обхода укажи публичный сертификат стенда.'
      if(/\s(?:-[4sS]*I|--head)/.test(cmd))return 'Так ты запросил заголовки. Счётчик виден в теле страницы. Убери запрос одних заголовков.'
      if(!cmd.includes('--cacert'))return 'Сертификат стенда самоподписанный. Укажи, какому файлу доверяешь для этого запроса.'
      return 'Сверь путь к публичному сертификату и точный адрес закладки с /index.php. Сделай один запрос.'
    }
    if(id===16&&cmd.startsWith('ping '))return 'Проверь, что выбрал склад, а не адрес кассы. Ждём ровно четыре запроса.'
    if(id===21&&cmd.startsWith('tar '))return 'Сверь флаги списка и имя архива. Путь можно вставить целиком.'
    if(id===24&&cmd.startsWith('grep ')&&tokens(cmd,ex)?.some(arg=>arg.startsWith('" ')))return 'Закрывающая кавычка запроса на месте. Сверь оба кода и путь к журналу.'
    if(id===24&&cmd.startsWith('grep '))return 'Число 404 встречается и в имени coat-404.jpeg, и в размере ответа «200 404». Одних пробелов тут мало. Перед кодом есть ещё один ориентир — двойная кавычка в конце запроса.'
    if(id===1025&&/(?:-L *|--size[ =])20[mM](?: |$)/.test(cmd))
      return '20M означает 20 МиБ. Нужны 20 ГиБ. В одном ГиБ 1024 МиБ. Сверь единицы размера.'
    if(id===6){
      if(/^nginx\b/.test(cmd))return 'Настройки уже применили. Сверь номер в письме с номером публикации. Что увидит гость по исправленной ссылке?'
      if(/^curl\b/.test(cmd)){
        if(cmd.includes('?p=63'))return 'Это номер из письма. Сверь его с номером опубликованной новости.'
        if(!/127\.0\.0\.1:48021\/?\?p=36/.test(cmd))return 'Проверь адрес reader-01, порт и номер после ?p=. Нужна сама публикация.'
        if(/(?:^|\s)-[a-zA-Z]*I|--head\b/.test(cmd))return 'Заглавная -I запрашивает только заголовки. Мы ищем ещё и текст новости.'
        return 'Запроси заголовки вместе с текстом страницы. Укажи только одну ссылку.'
      }
    }
    if(id===37){
      if(/^ufw (?:--force )?enable\b/.test(cmd))return 'Сначала разреши SSH. Иначе после разрыва связи войти заново не получится.'
      if(/^ufw\b/.test(cmd))return 'Для нового входа разреши только TCP на порту 22. Проверь действие, номер и протокол.'
      if(/^(?:groups|id)\b/.test(cmd))return 'Группы определяют права после входа. Сейчас нужно пропустить само соединение через UFW.'
    }
    if(id===7){
      if(/^systemctl\b/.test(cmd))return 'Служба работает. Теперь проверь, что может сделать второй дизайнер по сети.'
      if(/^smbclient\b/.test(cmd)){
        if(/\bcoat\.txt\b/.test(cmd))return 'У группы для coat.txt только чтение. В каком файле в средней тройке есть w?'
        if(!cmd.includes('designer2'))return 'Первый дизайнер владеет файлами. Нужен вход от имени его коллеги designer2.'
        if(/\bget\b/.test(cmd))return 'get скачивает эскиз. Сейчас нужно загрузить правку на сервер.'
        return 'Сверь адрес папки. В кавычках у put сначала местный update.txt, потом имя существующего эскиза.'
      }
    }
    if(id===47){
      if(/^(?:bash|sh|source|\.)(?:\s|$)/.test(cmd)||/^(?:\S*\/)?server_monitor\.sh\b/.test(cmd))return 'Даже --help может запустить чужой код. Не запускай файл. Найди нужную строку в нём через grep.'
      if(/^grep\b/.test(cmd))return 'Ищи слово help без дефисов. После слова укажи путь к чужому скрипту.'
    }
    if(id===1033&&/^lsblk\b/.test(cmd))return 'Сверь весь список. Нужны и тип файловой системы, и UUID, и точка подключения.'
    if(id===33&&/^(?:e2fsck|fsck(?:\.ext4)?)\b/.test(cmd)){
      if(cmd.includes('/dev/vda'))return terminalReply(id,input,ex)
      if(!/ \/dev\/sdb1$/.test(cmd)||/\/dev\/(?!sdb1\b)/.test(cmd))return 'Стоп. Работать можно только с отключённой учебной копией /dev/sdb1.'
      if(/ -[a-z]*y/.test(cmd))return 'С -y ты заранее отвечаешь «да» на все вопросы. Выбери режим, который остановится при сложной ошибке.'
      if(/ -[a-z]*n/.test(cmd))return 'Режим -n не меняет файлы. Так уже нашли ошибку. Для учебной копии нужен режим ограниченного исправления.'
      return 'Сверь режим проверки ext4. Для исправления простых ошибок достаточно одного ключа.'
    }
    if(id===1015&&/^(?:pgrep|ps)\b/.test(cmd)){
      if(cmd.includes('video_converter'))return 'video_converter.py обрабатывает ролики. Сейчас Амина ждёт фотографии. Найди процесс image_processor.py.'
      if(!cmd.includes('image_processor'))return 'Программа поиска подходит. Сверь имя обработчика фотографий с заданием.'
      if(cmd.startsWith('pgrep')){
        if(!/(?:^|\s)(?:-[a-zA-Z]*f[a-zA-Z]*|--full)(?:\s|$)/.test(cmd))
          return 'Для поиска скрипта просматривай всю строку запуска с помощью -f.'
        return 'Тренажёр понимает поиск по имени скрипта. Проверь имя и параметры, оставь только поиск по строке запуска.'
      }
      if(/\|\s*grep\b/.test(cmd))return 'Для этого фильтра тренажёр показывает только полные строки. Попробуй grep с именем скрипта без дополнительных параметров.'
      return 'Передай список процессов из ps aux в grep и оставь строки с именем обработчика.'
    }
    if(id===15){
      const name=cmd.replace(/\\\.|\[\.\]/g,'.')
      if(/^ls\b/.test(cmd))return 'В очереди уже нет файлов. По ней нельзя узнать, как закончилась обработка. Посмотри строки журнала.'
      if(/\bcoat-(?:09|10)\.jpg\b/.test(name))return 'Для этого снимка есть OK. Сверь события по времени. У какого файла последняя отметка — ERROR?'
      if(/^grep\b/.test(cmd)&&name.includes('coat-08.jpg')&&cmd.endsWith('/var/log/photostock.log'))return 'Снимок выбран верно. Здесь тренажёр показывает только полные строки. Оставь grep, имя снимка и путь без дополнительных параметров.'
      if(/^grep\b/.test(cmd)&&name.includes('coat-08'))return 'Снимок выбран верно. Укажи его полное имя и путь /var/log/photostock.log. Нужна сама строка с ошибкой.'
      if(/^grep\b/.test(cmd)&&/\bOK\b/.test(cmd))return 'В строках OK видны успешно обработанные снимки. Найди имя того, для кого такой строки нет.'
      if(/^grep\b/.test(cmd)&&/\bERROR\b/.test(cmd))return 'Фильтр по слову ERROR покажет и исправленную ошибку. Ищи полное имя одного снимка в журнале /var/log/photostock.log.'
      if(/^grep\b/.test(cmd))return 'Сверь имя снимка в журнале и укажи его целиком, вместе с расширением .jpg.'
    }
    if(id===42&&/^wc\s+(?:-l|--lines)(?:\s|<)/.test(cmd))return 'wc считает все строки файла. В `errors.txt` уже собраны строки с ERROR. В исходном журнале сначала отфильтруй их.'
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
