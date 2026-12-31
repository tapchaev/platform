// «Своё приложение на сервере»: three lessons for people who write code.
// One small Python program goes all the way: a systemd service, settings and
// secrets outside the code, Nginx in front of it.
// The examples follow Ubuntu 24.04. Commands and responses stay in the model.
// The step format is the one of the networking course, see school/net/lessons.mjs.
// `at` names the terminal window, `alters` marks a command that prints and changes.
const app=`from http.server import BaseHTTPRequestHandler, HTTPServer

class Orders(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write("Заказы принимаем\\n".encode())

print("Жду запросы на порту 8000", flush=True)
HTTPServer(("127.0.0.1", 8000), Orders).serve_forever()`
export const appWithSettings=`import os
from http.server import BaseHTTPRequestHandler, HTTPServer

PORT = int(os.environ.get("PORT", 8000))
PAY_KEY = os.environ.get("PAY_KEY")

class Orders(BaseHTTPRequestHandler):
    def do_GET(self):
        text = "Заказы принимаем\\n"
        if self.path == "/pay":
            text = "Оплата включена\\n" if PAY_KEY else "Нет ключа оплаты\\n"
        self.send_response(200)
        self.end_headers()
        self.wfile.write(text.encode())

print("Жду запросы на порту", PORT, flush=True)
HTTPServer(("127.0.0.1", PORT), Orders).serve_forever()`
const archivedApp=appWithSettings.replace('os.environ.get("PAY_KEY")','"pay-7c1f2e90"')
const grepCode=(code,word,number=true)=>code.split('\n').flatMap((line,i)=>
  line.includes(word)?[(number?i+1+':':'')+line]:[]).join('\n')
const unit=`[Unit]
Description=Orders of the shop
After=network.target

[Service]
User=orders
ExecStart=/usr/bin/python3 /opt/orders/app.py
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target`
export const unitWithSettings=unit.replace('RestartSec=2','RestartSec=2\nEnvironmentFile=/etc/orders.env')
export const proxy=`server {
    listen 80;
    server_name shop.lab;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}`
const brokenProxy=proxy.replace('8000;','8000')
const bad502=`<html>
<head><title>502 Bad Gateway</title></head>
<body>
<center><h1>502 Bad Gateway</h1></center>
<hr><center>nginx/1.24.0 (Ubuntu)</center>
</body>
</html>`
const running=(pid,since,ago,cpu,tail)=>`● orders.service - Orders of the shop
     Loaded: loaded (/etc/systemd/system/orders.service; enabled; preset: enabled)
     Active: active (running) since Tue 2026-12-29 ${since} UTC; ${ago} ago
   Main PID: ${pid} (python3)
      Tasks: 1 (limit: 9396)
     Memory: 8.7M (peak: 8.7M)
        CPU: ${cpu}
     CGroup: /system.slice/orders.service
             └─${pid} /usr/bin/python3 /opt/orders/app.py

${tail}`
const ok='Заказы принимаем',refused="curl: (7) Failed to connect to localhost port 8000 after 0 ms: Couldn't connect to server"
const file='/opt/orders/app.py',note='/etc/systemd/system/orders.service',settings='/etc/orders.env',site='/etc/nginx/conf.d/orders.conf'
const one='Первое окно',two='Второе окно'
const lostPath='/opt/order/app.py',lostSettings='/etc/order.env'
const fixPath="sed -i 's|/opt/order/|/opt/orders/|' "+note
const fixPort="sed -i 's/^PORT=.*/PORT=8000/' "+settings
const enableNow='systemctl enable --now orders',checkBoth='systemctl is-enabled orders nginx'
const unreadUnit='В тренажёре systemd ещё не прочитал файл orders.service.'
const envText='PORT=8000\nPAY_KEY=pay-3b9d51aa'
const paid='Оплата включена',unpaid='Нет ключа оплаты'
const listeners=(port,pid)=>[
  'State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process',
  port&&'LISTEN  0       5            127.0.0.1:'+port+'        0.0.0.0:*      users:(("python3",pid='+pid+',fd=3))',
  'LISTEN  0       511            0.0.0.0:80          0.0.0.0:*      users:(("nginx",pid=132,fd=5),("nginx",pid=131,fd=5))',
  'LISTEN  0       511               [::]:80             [::]:*      users:(("nginx",pid=132,fd=6),("nginx",pid=131,fd=6))'
].filter(Boolean).join('\n')

export const lessons=[
{id:1,title:'Приложение, которое не падает',minutes:20,layer:[],
 goal:'Отдашь своё приложение системе. Она запустит его после перезагрузки и поднимет после сбоя.',
 request:'Программист сделал приём заказов и запустил его вечером. Утром заказов ноль: он закрыл ноутбук, и всё остановилось. Так будет каждую ночь?',
 scheme:{nodes:[{id:'user',name:'Покупатель',ns:'curl'},{id:'app',name:'Приложение',ns:'порт 8000',at:1}],links:[{a:'user',b:'app',at:1,ok:2,bad:[3,6,9,11]}]},
 steps:[
  {title:'Программа, которая ждёт',say:'Приложение на Python открывает порт, ждёт запросы GET и отвечает одной фразой. Ему нужен постоянно работающий процесс.\n\nВ тренажёре ты работаешь от имени root. На учебном сервере используй `sudo` только для действий, которым нужны права администратора.',
   terms:[['Порт','номер окошка, по которому обращаются к программе'],['`127.0.0.1`','адрес «этот же компьютер». Из интернета по нему не попасть'],['root','главный пользователь Linux, ему можно всё. `sudo` выполняет одну команду с его правами']],
   do:[{cmd:'cat '+file,out:app}],
   after:'Самое важное в последней строке: адрес `127.0.0.1` и порт `8000`. По ним мы и постучимся.'},
  {title:'Запусти руками',say:'У тебя открыты два окна терминала, оба подключены к одному серверу. В первом запусти приложение: оно займёт окно и будет ждать. Во втором обратись к нему, как это сделал бы браузер.',
   do:[{at:one,cmd:'python3 '+file,out:'Жду запросы на порту 8000'},{at:two,cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Отвечает. Программист вчера увидел то же самое и пошёл домой.'},
  {title:'Ноутбук закрыли',setup:{manual:0},say:'Рабочий день кончился, программист закрыл первое окно. Обратись к приложению ещё раз.',
   do:[{at:two,cmd:'curl localhost:8000',out:refused,trip:'user !'}],
   after:'В нашем сеансе при закрытии окна процесс получил сигнал завершения. Порт освободился, и покупателю больше никто не отвечает.'},
  {title:'Кто присмотрит за ней',say:'Нужен тот, кто не закрывает ноутбук. В Linux это systemd. Он стартует первым при включении сервера и следит за службами. Чтобы он взял твоё приложение, ему нужна записка. Она называется unit-файл, и в ней три раздела. Разложи по ним пожелания.',
   terms:[['Служба','программа, за которой следит система: запускает, останавливает, поднимает'],['Unit-файл','записка для systemd: что запускать и как']],
   play:'sort',with:{ask:'В какой это раздел?',back:'Вернёмся к этому в конце.',bins:[['unit','[Unit]','что это такое'],['service','[Service]','как это запускать'],['install','[Install]','когда включать само']],items:[
     ['Это приём заказов магазина','unit','Это описание, по нему службу узнают в списке.'],
     ['Запускай python3 и вот этот файл','service','Команда запуска. В записке она идёт после `ExecStart=`.'],
     ['Включайся вместе с сервером','install','Этот раздел читает команда `enable`, о ней чуть позже.'],
     ['Если упало, подними снова','service','Запуск и подъём после сбоя записаны рядом.'],
     ['Работай от имени пользователя orders','service','Пользователь тоже относится к запуску.']]},
   after:'Осталось перевести пожелания на язык systemd. В следующем шаге увидишь ту же записку настоящими словами.'},
  {title:'Записка для systemd',say:'Сначала заведи приложению своего пользователя. Если приложение взломают, вору достанутся права только этого пользователя, а не root. Потом прочитай записку. Аслан уже положил её на место.',
   do:[{cmd:'useradd --system orders'},{cmd:'cat '+note,out:unit}],
   after:'Главных строк четыре. `User=` говорит, от чьего имени работать. `ExecStart=` говорит, что запускать, путь к программе здесь пишут целиком. `Restart=always` значит: остановилось само — подними снова. `WantedBy=multi-user.target` значит: включай при обычной загрузке сервера.'},
  {title:'Включи службу',say:'После правки описания службы попроси systemd перечитать файлы. `enable` ставит службу в автозапуск, а `--now` запускает её сразу.',
   do:[{cmd:'systemctl daemon-reload'},
    {cmd:enableNow,alters:true,out:'Created symlink /etc/systemd/system/multi-user.target.wants/orders.service → /etc/systemd/system/orders.service.'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user'},
    {cmd:'systemctl status orders',out:running(970,'14:56:12','1s','20ms','Dec 29 14:56:12 linux-01 systemd[1]: Started orders.service - Orders of the shop.\nDec 29 14:56:12 linux-01 python3[970]: Жду запросы на порту 8000\nDec 29 14:56:13 linux-01 python3[970]: 127.0.0.1 - - [29/Dec/2026 14:56:13] "GET / HTTP/1.1" 200 -')}],
   after:'В строке `Loaded` видно `enabled` — включён автозапуск. Строка `Active` показывает `active (running)` — процесс работает сейчас. Ответ покупателю ты проверил отдельно через `curl`.'},
  {title:'Сломай нарочно',say:'Проверим обещание `Restart=always`. Убей приложение, как это сделала бы нехватка памяти. Подожди пару секунд и обратись к нему снова.',
   do:[{cmd:'systemctl kill -s KILL orders'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user'},
    {cmd:'systemctl status orders',out:running(978,'14:56:15','880ms','41ms','Dec 29 14:56:15 linux-01 systemd[1]: orders.service: Scheduled restart job, restart counter is at 1.\nDec 29 14:56:15 linux-01 systemd[1]: Started orders.service - Orders of the shop.\nDec 29 14:56:15 linux-01 python3[978]: Жду запросы на порту 8000\nDec 29 14:56:16 linux-01 python3[978]: 127.0.0.1 - - [29/Dec/2026 14:56:16] "GET / HTTP/1.1" 200 -')}],
   after:'Номер процесса `Main PID` сменился с 970 на 978. Systemd запустил приложение заново через две учебные секунды, как задано в `RestartSec=2`.'},
  {title:'Сервер перезагрузили',recall:true,setup:{pid:924},say:'Ночью Аслан обновил систему и перезагрузил сервер. После этого никто не входил и ничего не запускал. Проверь заказы.',
   do:[{cmd:'systemctl is-active orders',out:'active'},{cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Служба запустилась без ручного вмешательства. Запрос подтвердил, что приложение принимает заказы.'},
  {title:'Чужая правка',setup:{unitPath:lostPath,loadedPath:lostPath,process:null,pid:1000,phase:'activating'},say:'Коллега поменял описание службы и применил его. Заказы пропали. Сначала посмотри состояние службы, затем найди в журнале сообщение программы.',
   do:[{cmd:'systemctl status orders',fact:'Active: activating (auto-restart)',out:`● orders.service - Orders of the shop
     Loaded: loaded (/etc/systemd/system/orders.service; enabled; preset: enabled)
     Active: activating (auto-restart) (Result: exit-code) since Tue 2026-12-29 15:02:26 UTC; 1s ago
    Process: 1000 ExecStart=/usr/bin/python3 /opt/order/app.py (code=exited, status=2)
   Main PID: 1000 (code=exited, status=2)
        CPU: 10ms

Dec 29 15:02:24 linux-01 python3[998]: can't open file '/opt/order/app.py': [Errno 2] No such file or directory
Dec 29 15:02:26 linux-01 systemd[1]: orders.service: Scheduled restart job, restart counter is at 3.
Dec 29 15:02:26 linux-01 python3[1000]: can't open file '/opt/order/app.py': [Errno 2] No such file or directory
Dec 29 15:02:26 linux-01 systemd[1]: orders.service: Failed with result 'exit-code'.`},
    {cmd:'journalctl -u orders -n 3',out:`Dec 29 15:02:26 linux-01 python3[1000]: /usr/bin/python3: can't open file '/opt/order/app.py': [Errno 2] No such file or directory
Dec 29 15:02:26 linux-01 systemd[1]: orders.service: Main process exited, code=exited, status=2/INVALIDARGUMENT
Dec 29 15:02:26 linux-01 systemd[1]: orders.service: Failed with result 'exit-code'.`}],
   after:'`activating (auto-restart)` означает ожидание новой попытки. Здесь отказы повторяются у PID 998 и 1000, счётчик перезапусков уже 3. Сравни путь из ошибки с файлом из начала урока.'},
  {title:'Прочитай причину',say:'В журнале одна строка от самого Python: `can\'t open file \'/opt/order/app.py\'`. Остальные строки пишет systemd, они только сообщают, что программа вышла.',
   ask:'Что сломал коллега?',pick:['Код приложения','Путь к приложению в записке','Порт 8000'],right:1,no:'Вспомни, какой файл мы читали в начале урока, и сравни его путь с этим.',
   after:'Python не дошёл до кода. Исправишь путь сам. Команда `sed -i \'s|старое|новое|\' файл` заменяет текст прямо в файле. Вертикальные черты разделяют части замены.'},
  {title:'Верни заказы самостоятельно',recall:true,independent:true,say:'В журнале Python жалуется на `/opt/order/app.py`. Приложение осталось в `/opt/orders/`. Файл службы — `/etc/systemd/system/orders.service`.',
   do:[{cmd:fixPath,resume:'Путь исправлен в файле службы. В памяти systemd пока старый путь.',alt:["sed -i 's|/opt/order/|/opt/orders/|g' "+note,"sed -i 's|/opt/order/app.py|/opt/orders/app.py|' "+note,"sed -i 's|/opt/order/app.py|/opt/orders/app.py|g' "+note],
      hint:'Сравни `ExecStart` в `/etc/systemd/system/orders.service` с настоящим путём. Для замены имени папки подойдёт `sed -i \'s|старое|новое|\' файл`.'},
    {cmd:'systemctl daemon-reload',resume:'systemd уже перечитал исправленный путь.',hint:'Изменился файл на диске. У systemd осталась копия в памяти. Вспомни действие из шага включения службы.'},
    {cmd:'systemctl restart orders',alt:['systemctl start orders'],hint:'У `systemctl` действие `restart` запускает службу заново. Укажи её имя.'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user',hint:'Убедись, что покупатель видит «Заказы принимаем». Запроси страницу через `curl` на порту 8000.'}],
   after:'Заказы снова идут. Ты исправил `ExecStart` на диске, обновил копию в памяти systemd и запустил процесс по новому пути. Ответ на порту 8000 подтвердил результат.'}],
 can:['Запустить приложение как службу','Проверить, поднимется ли оно после сбоя и перезагрузки','По журналу понять, почему служба не стартует'],
 free:'Ты закрываешь ноутбук, и приложение работает дальше. За ним следит система.',
 book:[['useradd --system orders','завести приложению своего пользователя, один раз'],['systemctl daemon-reload','после каждой правки unit-файла'],['systemctl enable --now orders','запустить сейчас и включать вместе с сервером'],['systemctl status orders','`active` работает сейчас, `enabled` в автозапуске, `auto-restart` ждёт следующей попытки'],['journalctl -u orders -n 20','что служба написала перед остановкой'],['systemctl restart orders','перезапустить'],['systemctl reset-failed orders','если в журнале `start-limit-hit`, служба исчерпала лимит запусков. Исправь причину, выполни эту команду и запусти снова']],
 home:{task:'Используй только выделенный учебный сервер Ubuntu 24.04 без рабочих служб и чужих данных. Убедись, что имена службы, пользователя и файлов свободны. Для урока достаточно тренажёра.',
  first:'sudo mkdir -p /opt/orders\nsudo useradd --system orders',
  files:[[file,app],[note,unit]],
  then:'Теперь включи службу. Если приложение ещё работает в другом окне, сначала останови его там клавишами Ctrl+C, иначе порт будет занят. Если `status` открылся на весь экран, выйди клавишей `q`.',
  run:'sudo systemctl daemon-reload\nsudo systemctl enable --now orders\nsystemctl status orders',
  show:'Проверь `enabled`, `active (running)` и ответ `curl localhost:8000`. Если на выделенном учебном сервере разрешена перезагрузка, повтори запрос после неё без ручного запуска службы.',
  mine:'Получилось? Возьми своё приложение. Положи его в `/opt`, а не в домашнюю папку: туда пользователь `orders` не войдёт. В `ExecStart=` укажи программу целиком. Так выглядит раздел для Flask, у которого библиотеки лежат в папке `venv`. Для Node строка будет `ExecStart=/usr/bin/node /opt/myapp/server.js`.',
  sample:'[Service]\nUser=orders\nWorkingDirectory=/opt/myapp\nExecStart=/opt/myapp/venv/bin/gunicorn --bind 127.0.0.1:8000 app:app\nRestart=always\nRestartSec=2'}},

{id:2,title:'Секреты и настройки отдельно от кода',minutes:20,layer:[],
 goal:'Уберёшь пароли из кода, закроешь их от чужих глаз и передашь приложению.',
 request:'Программист прислал мне архив с кодом, чтобы другой мастер посмотрел. А внутри ключ от оплаты! Это же как отдать ключ от кассы вместе с чертежом магазина?',
 scheme:{nodes:[{id:'conf',name:'Файл настроек',ns:'orders.env',at:4},{id:'app',name:'Приложение',ns:'порт 8000'}],links:[{a:'conf',b:'app',at:6,ok:8,bad:[9,10]}]},
 steps:[
  {title:'Ключ лежит в коде',say:'Приложение научилось принимать оплату. Для этого ему нужен секретный ключ от платёжного сервиса. Найди, где он лежит.',
   do:[{cmd:'grep -n PAY_KEY '+file,out:grepCode(archivedApp,'PAY_KEY')}],
   after:'Пятая строка. Этот ключ видит каждый, кому попал код: вся команда, подрядчик, другой мастер, которому Амина чуть не переслала архив.'},
  {title:'Стереть и забыть?',say:'Программист стёр ключ из файла и сделал новый коммит в Git. Говорит: «Всё, убрал».',
   ask:'Ключ теперь в безопасности?',pick:['Да, в коде его больше нет','Нет, он остался в старых коммитах'],right:1,no:'Вспомни, зачем вообще нужен Git: он хранит всё, что было раньше.',
   after:'Старый коммит откроет любой, у кого есть репозиторий. Ключ уже считается чужим, его меняют на новый.'},
  {title:'Настройка приходит снаружи',setup:{process:{port:8000,key:false}},say:'Переменные окружения — пары «имя и значение», которые программа получает на старте. Аслан убрал ключ из кода и перезапустил службу. Посмотри на две главные строки, потом запусти то же приложение на другом порту.',
   terms:[['Переменная окружения','имя и значение, которые программе передают при запуске, например `PORT=9000`']],
   do:[{cmd:'grep -n environ '+file,out:grepCode(appWithSettings,'environ')},
    {at:one,cmd:'PORT=9000 python3 '+file,out:'Жду запросы на порту 9000'},{at:two,cmd:'curl localhost:9000',out:ok}],
   after:'Служба orders по-прежнему слушает порт 8000. Только временный процесс в первом окне получил `PORT=9000`. У двух процессов один и тот же код.'},
  {title:'Что куда положить',setup:{manual:0},say:'Тестовый процесс на 9000 остановлен. Реши, что относится к логике магазина, а что зависит от места запуска или должно оставаться в секрете.',
   play:'sort',with:{ask:'Куда это?',back:'Вернёмся к этому в конце.',bins:[['code','В код','одинаково везде, можно показать'],['env','В настройки','секрет или своё на каждом сервере']],items:[
     ['Пароль от базы данных','env','С ним любой прочитает заказы.'],
     ['Текст «Заказы принимаем»','code','Он одинаков везде, и это не секрет.'],
     ['Адрес базы данных','env','На ноутбуке база одна, на сервере другая.'],
     ['Как считать скидку','code','Скидка считается одинаково на любом сервере, и покупатель видит её в чеке.'],
     ['Ключ от оплаты','env','Этим ключом можно списывать деньги.']]},
   after:'В новой версии кода нет значения ключа. Файл настроек останется на сервере. Старый ключ отозвали, ведь копии архива могли сохраниться.'},
  {title:'Файл для секретов',setup:{envName:settings,mode:644},say:'Аслан положил в файл учебное значение. Владелец файла — root. Проверь доступ от имени `www-data`, пользователя веб-сервера. Затем закрой доступ и повтори опыт.',
   do:[{cmd:'ls -l '+settings,out:'-rw-r--r-- 1 root root 31 Dec 29 14:56 /etc/orders.env'},{cmd:'sudo -u www-data cat '+settings,out:envText},
    {cmd:'chmod 600 '+settings,alt:['chmod 0600 '+settings,'chmod go-r '+settings,'chmod go-rwx '+settings]},{cmd:'sudo -u www-data cat '+settings,out:'cat: /etc/orders.env: Permission denied'}],
   after:'`rw-r--r--` — это три тройки: владелец, его группа, все остальные. `r` — читать, `w` — писать. Последняя тройка пускала читать всех. В `600` цифры о тех же троих: `6` — читать и писать, `0` — ничего. Теперь файл открыт только владельцу, а это root.'},
  {title:'А как же приложение?',say:'Приложение работает от имени `orders`. Файл оно тоже не откроет.',
   ask:'Как ключ попадёт в приложение?',pick:['Придётся вернуть права всем','Файл прочитает systemd и передаст приложению готовые переменные','Приложению надо дать права root'],right:1,no:'Кто запускает приложение? У него прав хватает на любой файл.',
   after:'Systemd работает от имени root. Он читает файл, кладёт пары в окружение и только потом запускает приложение от имени `orders`.'},
  {title:'Отдай файл службе',setup:{unitEnv:settings},say:'В записке для systemd появилась новая строка, `EnvironmentFile=`. Найди её. Попроси systemd перечитать записку и спроси приложение про оплату.',
   do:[{cmd:'grep EnvironmentFile '+note,out:'EnvironmentFile=/etc/orders.env'},{cmd:'systemctl daemon-reload'},{cmd:'curl localhost:8000/pay',out:'Нет ключа оплаты'}],
   after:'Записка верная, файл на месте, а ключа приложение не видит. Подумай, когда оно в последний раз запускалось.'},
  {title:'Чего не хватило',recall:true,say:'Переменные программа получает один раз, на старте. Наше приложение запустили ещё до появления файла, вот оно и живёт со старыми настройками. Сделай одно действие со службой и спроси про оплату снова.',
   do:[{cmd:'systemctl restart orders'},{cmd:'curl localhost:8000/pay',out:'Оплата включена'}],
   after:'После перезапуска программа прочитала новые переменные. Сам ключ она не показывает никому, только говорит, есть он или нет.'},
  {title:'Служба не стартует',recall:true,setup:{envName:lostSettings},say:'После уборки в `/etc` нужен новый запуск orders. Проверь, что изменилось. В журнале найди причину, а в каталоге проверь имена.',
   do:[{cmd:'systemctl restart orders',alters:true,out:'Job for orders.service failed because of unavailable resources or another system error.'},
    {cmd:'journalctl -u orders -n 4',fact:'Failed to load environment files: No such file or directory',out:`Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed to load environment files: No such file or directory
Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed to spawn 'start' task: No such file or directory
Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed with result 'resources'.
Dec 29 14:56:53 linux-01 systemd[1]: Failed to start orders.service - Orders of the shop.`},{cmd:'ls /etc/order*',out:'/etc/order.env'}],
   after:'`Failed to load environment files` означает, что systemd не смог прочитать обязательный файл. Сравни найденное имя с тем, которое указано в описании службы.'},
  {title:'Верни оплату самостоятельно',recall:true,independent:true,say:'При запуске службы systemd читает `/etc/orders.env`. Сохрани настройки и проверь, что приложение получило ключ оплаты.',
   do:[{cmd:'mv /etc/order.env '+settings,resume:'Файл снова называется orders.env. Служба ещё не запущена.',alt:['mv -i /etc/order.env '+settings],hint:'Для переименования у `mv` сначала укажи текущее имя, затем имя из EnvironmentFile.'},
    {cmd:'systemctl restart orders',alt:['systemctl start orders'],hint:'Служба остановлена. Подойдёт запуск или перезапуск orders.'},
    {cmd:'curl localhost:8000/pay',out:paid,hint:'Проверяй точный путь `/pay`. Ответ главной страницы ничего не говорит о ключе.'}],
   after:'Оплата снова включена. `daemon-reload` здесь не понадобился: записку мы не трогали, поменялось только имя файла рядом.'},
  {title:'Замена ключа без долгой паузы',say:'Перед распродажей Амина планово меняет ключ. Сервис разрешает два действующих ключа. Как перейти на новый и проверить оплату до отключения старого?',
   play:'order',with:{sides:['Ты','Сервис оплаты'],lines:[['>','Новый ключ','Прошу выдать второй'],['=','Новый ключ лежит в файле настроек'],['=','Служба перезапущена'],['=','Пробная оплата прошла'],['>','Старый ключ','Теперь отключите его']],show:[3,0,4,1,2],
     no:['Пока нового ключа нет, менять не на что.','Новый ключ есть, но приложение о нём не знает.','Файл новый, а программа живёт со старыми настройками.','Прежде чем отключать старый ключ, убедись, что новый работает.','Осталось отключить прежний ключ.']},
   after:'«Оплата включена» подтверждает только наличие ключа. Его пригодность проверяют пробной оплатой. При утечке скомпрометированный ключ нужно отозвать срочно.'}],
 can:['Отличить настройку от кода','Закрыть файл с ключом от посторонних пользователей','Заменить ключ и проверить оплату'],
 free:'Код можно отдать другому мастеру: ключ от оплаты лежит в файле, который читает только root.',
 book:[['EnvironmentFile=/etc/orders.env','строка в разделе [Service]: откуда взять переменные'],['chmod 600 /etc/orders.env','файл читает только владелец'],['systemctl daemon-reload','если менялась сама записка, и до перезапуска'],['systemctl restart orders','после каждой правки настроек']],
 home:{task:'Продолжи на выделенном учебном сервере из первого урока. Используй только вымышленный ключ. Повторный `install` из `/dev/null` обнулит прежние настройки. Проверка перед ним пропустит создание, если файл уже есть. Тогда сначала сверь владельца и права, сохрани прежние значения.',
  first:'sudo test -e /etc/orders.env || sudo install -m 600 /dev/null /etc/orders.env\nsudo ls -l /etc/orders.env',
  files:[[file,appWithSettings],[note,unitWithSettings],[settings,envText]],
  then:'Убедись, что файл настроек принадлежит root и имеет права `600`. Строки в нём имеют вид `имя=значение`. Примени изменения.',
  run:'sudo systemctl daemon-reload\nsudo systemctl restart orders',
  show:'`curl localhost:8000/pay` отвечает «Оплата включена», а `sudo -u nobody cat /etc/orders.env` отвечает `Permission denied`.',
  mine:'Если ключи твоего проекта лежат в файле `.env` рядом с кодом, добавь `.env` в `.gitignore`. Не пиши ключ прямо в записку строкой `Environment=`: её может прочитать любой пользователь сервера.'}},

{id:3,title:'Nginx перед приложением',minutes:20,layer:[],
 goal:'Откроешь приложение по имени сайта и научишься чинить ошибку 502.',
 request:'Программист говорит: приложение работает. А я набираю shop.lab, и там какое-то «Welcome to nginx!». Где мои заказы?',
 scheme:{nodes:[{id:'user',name:'Покупатель',ns:'shop.lab'},{id:'nginx',name:'Nginx',ns:'порт 80',kind:'router'},{id:'app',name:'Приложение',ns:'порт 8000'}],links:[{a:'user',b:'nginx',at:0,ok:0},{a:'nginx',b:'app',at:3,ok:5,bad:[7,8,10,12]}]},
 steps:[
  {title:'Кто здесь отвечает',say:'Nginx — это веб-сервер, программа, которая первой встречает посетителей сайта. Посмотри на сайт глазами Амины. Потом спроси у сервера, какие программы ждут запросов и на каких портах.',
   do:[{cmd:'curl -s http://shop.lab | grep title',out:'<title>Welcome to nginx!</title>',trip:'user nginx user'},
    {cmd:'ss -tlnp',out:listeners(8000,71)}],
   after:'В столбце Local Address приложение слушает только `127.0.0.1:8000` на этом сервере. Nginx слушает порт 80 на всех интерфейсах IPv4 (`0.0.0.0`) и IPv6 (`[::]`). Пока Nginx отдаёт свою страницу.'},
  {title:'Зачем нужен посредник',say:'Можно было бы открыть всему миру и порт приложения. Но так почти никто не делает: впереди ставят Nginx, а приложение прячут за ним.',
   ask:'Что Nginx берёт на себя?',pick:['Перезапускает приложение, если оно упало','Держит HTTPS и медленные соединения','Хранит пароли и ключи приложения'],right:1,no:'Упавшее приложение поднимает systemd, а ключи лежат в файле настроек. Что осталось?',
   after:'Nginx стоит в дверях: встречает, проверяет и передаёт внутрь. Приложение занято только заказами. Такой посредник называется обратный прокси. HTTPS у нас пока не включён, это отдельная настройка.'},
  {title:'Правило для Nginx',say:'Аслан написал правило: кто пришёл на `shop.lab`, того передавай приложению. Прочитай файл и проверь его, прежде чем включать.',
   terms:[['`server_name`','для какого имени сайта это правило'],['`proxy_pass`','кому передать запрос']],
   do:[{cmd:'cat '+site,out:brokenProxy},{cmd:'nginx -t',out:'2026/12/29 14:56:58 [emerg] 1200#1200: invalid number of arguments in "proxy_pass" directive in /etc/nginx/conf.d/orders.conf:7\nnginx: configuration file /etc/nginx/nginx.conf test failed'}],
   after:'Проверка не прошла, но сайт жив. Nginx работает по старым правилам, пока ему не велят перечитать новые. Но бросать файл с ошибкой нельзя: после перезагрузки сервера Nginx с ним не запустится.'},
  {title:'Найди опечатку',say:'Nginx пишет: неверное число аргументов у `proxy_pass`, файл `orders.conf`, строка 7. Сама `proxy_pass` стоит в шестой строке. Сравни её с соседними.',
   excerpt:brokenProxy.split('\n').slice(1,7).map((line,i)=>(i+2)+'  '+line.trim()).join('\n'),
   ask:'Чего в ней не хватает?',pick:['Точки с запятой в конце','Буквы s в слове http','Имени сайта'],right:0,no:'Посмотри, чем заканчиваются строки `listen` и `server_name`.',
   after:'Без `;` Nginx решил, что строка продолжается, и споткнулся уже на седьмой. Показали на седьмую, а чинить пришлось шестую. Так бывает со всеми пропущенными `;` и скобками: смотри строкой выше.'},
  {title:'Включи правило',setup:{valid:true},say:'Точка с запятой на месте. Проверь файл ещё раз, попроси Nginx перечитать правила и открой сайт.',
   do:[{cmd:'nginx -t',hint:'Вспомни проверку синтаксиса из шага с опечаткой.',out:'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'},{cmd:'systemctl reload nginx',alt:['nginx -s reload']},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'}],
   after:'Амина видит свои заказы. `reload` меняет правила на ходу, и покупатели ничего не замечают. А опечатку `nginx -t` поймал раньше, чем её увидел кто-то из них.'},
  {title:'Кто к нам пришёл?',say:'Приложение записывает каждое обращение. Посмотри на последнее.',
   do:[{cmd:'journalctl -u orders -n 1',out:'Dec 29 14:56:59 linux-01 python3[71]: 127.0.0.1 - - [29/Dec/2026 14:56:59] "GET / HTTP/1.0" 200 -'}],
   after:'Для приложения любой покупатель теперь `127.0.0.1`: с ним говорит только Nginx. Настоящий адрес Nginx передаёт в заголовке `X-Real-IP`, это восьмая строка правила. Если приложению нужен адрес покупателя, научи его читать этот заголовок.'},
  {title:'Устрой ошибку 502',say:'Останови приложение и посмотри, что увидит покупатель. А потом прочитай, что об этом написал Nginx.',
   do:[{cmd:'systemctl stop orders'},{cmd:'curl http://shop.lab',out:bad502,trip:'user nginx !'},
    {cmd:'tail -n 1 /var/log/nginx/error.log',out:'2026/12/29 14:56:59 [error] 1210#1210: *7 connect() failed (111: Connection refused) while connecting to upstream, client: 127.0.0.1, server: shop.lab, request: "GET / HTTP/1.1", upstream: "http://127.0.0.1:8000/", host: "shop.lab"'}],
   after:'`Connection refused` и `upstream`: Nginx постучался к приложению, а там никого. Словом upstream он называет того, кто стоит за ним. Значит, Nginx работает, но до приложения не достучался. Проверь два места: жива ли служба и тот ли порт в `proxy_pass`.'},
  {title:'Подними по памяти',recall:true,say:'Запусти службу и проверь сайт глазами покупателя.',
   do:[{cmd:'systemctl start orders',alt:['systemctl restart orders']},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'}],
   after:'Nginx мы не перезапускали: он сам попробовал снова при следующем запросе и нашёл приложение на месте.'},
  {title:'Какая ошибка о чём',say:'Покупатель видит три цифры. Ты по ним понимаешь, куда идти. Разложи причины.',
   play:'sort',with:{ask:'Какая это ошибка?',back:'Вернёмся к этому в конце.',bins:[['500','500','приложение ответило: у меня ошибка'],['502','502','нормального ответа от приложения нет'],['504','504','приложение думало слишком долго']],items:[
     ['Служба остановлена','502','Стучаться не к кому.'],
     ['Приложение перехватило ошибку деления на ноль и вернуло «Internal Server Error»','500','Здесь приложение само вернуло статус 500. Неперехваченное исключение может просто оборвать соединение.'],
     ['За минуту ожидания Nginx не получил от приложения ни байта','504','У этого прокси истекло время ожидания ответа.'],
     ['Nginx стучится не в тот порт','502','Приложение живо, но в том порту никого нет.']]},
   after:'В этих примерах 500 вернуло приложение, 502 выдал прокси без корректного ответа, а 504 означает, что истекло время ожидания. Причину подтверждай по журналам.'},
  {title:'Что видит Амина?',recall:true,independent:true,checksFrom:0,setup:{envPort:8001,pid:143,process:{port:8001,key:true}},say:'После обновления заказы снова пропали. Сопоставь ответ сайта, состояние orders и адрес работающего процесса. Начни с любой проверки.',
   do:[{cmd:'curl http://shop.lab',out:bad502,fact:'Магазин вернул 502.',hint:'Запроси главную страницу магазина. Что получил покупатель?',trip:'user nginx !'},{cmd:'systemctl is-active orders',out:'active',fact:'Служба orders активна.',hint:'Спросить о состоянии службы можно через `systemctl`. Нужна служба `orders`.'},
    {cmd:'ss -tlnp',out:listeners(8001,143),fact:'python3 слушает порт 8001.',hint:'Найди слушающий TCP-порт и имя программы. В начале урока для этого была команда `ss`.'}],
   after:'Служба работает, а сайт не отвечает как надо. В таблице найди адрес python3. Сравни его с тем, куда передаёт запрос Nginx.'},
  {title:'Найди расхождение',recall:true,independent:true,checksFrom:0,say:'Узнай цель прокси и порт из файла настроек. Не выводи на экран весь файл с ключом. Для сверки достаточно двух строк.',
   do:[{cmd:'grep proxy_pass '+site,out:'        proxy_pass http://127.0.0.1:8000;',fact:'Nginx передаёт запросы на порт 8000.',hint:'Отбери через `grep` только строку с именем директивы пересылки.'},
    {cmd:'grep PORT '+settings,alt:['grep ^PORT= '+settings],out:'PORT=8001',fact:'В файле указан порт 8001.',hint:'Вспомни, как искать по имени переменной. Здесь нужна только строка `PORT`.'}],
   after:'Теперь есть три наблюдения — адрес в правиле, порт из файла и порт работающего процесса. По договорённости правило Nginx должно остаться прежним.'},
  {title:'Верни заказы самостоятельно',recall:true,independent:true,checksFrom:2,say:'Амина просит сохранить правило Nginx. Исправь только порт в настройках orders, примени изменение, проверь ответ сайта и автозапуск обеих служб.',
   do:[{cmd:fixPort,resume:'В файле уже PORT=8000.',alt:["sed -i 's|PORT=8001|PORT=8000|' "+settings,"sed -i 's/PORT=8001/PORT=8000/' "+settings],
      hint:'Вспомни `sed -i`. В кавычках укажи замену `s|старое|новое|`. Меняй строку PORT в файле настроек на порт из proxy_pass.'},
    {cmd:'systemctl restart orders',hint:'Программа получает PORT при запуске. Сам файл службы остался прежним.'},
    {cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'},
    {cmd:checkBoth,alt:['systemctl is-enabled nginx orders'],out:'enabled\nenabled',fact:'Автозапуск обеих служб включён.'}],
   after:'Сайт вернул «Заказы принимаем». Теперь Nginx и приложение используют один порт. Две строки `enabled` подтверждают, что обе службы включены в автозапуск.'}],
 can:['Поставить Nginx перед любым своим приложением','Отличить 500, 502 и 504 и сразу знать, куда смотреть','Найти поломку, даже когда служба пишет «всё работает»'],
 free:'Сайт показал 502, а ты проверяешь службу, сравниваешь порты и чинишь.',
 book:[['nginx -t','проверить правила, всегда перед `reload`'],['systemctl reload nginx','перечитать правила без остановки'],['tail -n 20 /var/log/nginx/error.log','что Nginx думает о приложении'],['ss -tlnp','кто на каком порту ждёт'],['500','ошибка внутри приложения, читай его журнал'],['502','приложение не отвечает: служба или порт'],['504','приложение отвечает слишком долго']],
 home:{task:'На изолированном учебном сервере из первых двух уроков без доступа извне настрой Nginx. Сначала проверь, что имя `shop.lab` свободно. Добавь его в `/etc/hosts` только один раз.',
  first:'sudo apt update\nsudo apt install -y nginx curl\necho "127.0.0.1 shop.lab" | sudo tee -a /etc/hosts',
  files:[[site,proxy]],
  then:'Оператор `&&` пропустит применение правила при ошибке проверки. Если вместо заказов видишь «Welcome to nginx!», проверь имя `shop.lab` в команде запроса.',
  run:'sudo nginx -t && sudo systemctl reload nginx\ncurl http://shop.lab',
  show:'`curl http://shop.lab` отвечает «Заказы принимаем». Проверь автозапуск orders и nginx. Для каждой службы ожидается `enabled`.',
  mine:'Запись в `/etc/hosts` задаёт имя на этом компьютере. `listen 80` принимает запросы на всех IPv4-интерфейсах. Доступ извне зависит от сети и правил фильтрации. Для учебного сервера оставь его закрытым. HTTPS разбираем в уроке 49.'}}
]
export const place=id=>lessons.findIndex(l=>l.id===id)+1
// An application step can use two terminals. Give the next action only.
// A first encounter includes an example, later work starts with a goal.
const actions=[
  [
    ['!В DAYMAYR пропали ночные заказы. Помоги Амине вернуть приём заказов. Открой код и найди адрес и порт. Ты на учебном сервере под root.'],
    ['!В первом окне запусти приём заказов. Процесс займёт это окно и будет ждать запросов.','!Во втором окне проверь, что ответит программа на порту 8000. Оба окна подключены к одному серверу.'],
    ['Программист закрыл первое окно. Повтори запрос во втором и сравни ответ с предыдущим.'],
    null,
    ['!Заведи для службы отдельного системного пользователя orders. Приложению не нужны права администратора.','Прочитай файл /etc/systemd/system/orders.service. Найди, под кем запустится программа и что случится при сбое.'],
    ['!Попроси systemd перечитать файлы служб. Так он увидит новую инструкцию.','!Включи автозапуск orders и запусти её сразу.','Проверь, вернулся ли приём заказов на порту 8000.','!Покажи состояние службы orders. Сравни строки Loaded и Active.'],
    ['!Только в тренажёре прерви процесс orders сигналом KILL. Проверим, сработает ли автоматическое восстановление.','Прошло несколько секунд. Проверь приём заказов через тот же порт.','Посмотри состояние службы. Сравни Main PID с прежним номером 970.'],
    ['Ночью учебный сервер перезагрузили. Никто ещё не запускал приложение вручную. Узнай одним словом состояние службы orders.','Проверь ответ на порту 8000 после загрузки.'],
    ['Коллега правил файл службы. Заказы перестали приходить. Начни с подробного статуса orders.','!Покажи три последние записи журнала этой службы. Ищи причину отказа.'],
    null,
    ['Верни службу orders в работу без переноса приложения. Докажи Амине, что на порту 8000 снова принимают заказы.']
  ],
  [
    ['!Амина собирается передать код DAYMAYR подрядчику. Проверь, попадёт ли к нему ключ оплаты. Найди PAY_KEY и номер строки. Все значения учебные.'],
    null,
    ['Программист убрал ключ из кода. Найди строки с environ в /opt/orders/app.py и сверь имена настроек.','!Служба orders уже слушает порт 8000. В первом окне запусти вторую копию программы с временным значением PORT.','Из второго окна обратись к временному процессу на порту 9000. Служба продолжает отвечать на 8000.'],
    null,
    ['Посмотри владельца и права /etc/orders.env. Не выводи настоящие ключи на экран.','!В этом опыте в файле только учебная заглушка. Проверь, видит ли её посторонняя служба www-data.','!Оставь чтение и запись /etc/orders.env только владельцу root.','Повтори попытку чтения от лица www-data. Ожидается отказ.'],
    null,
    ['Найди строку EnvironmentFile в /etc/systemd/system/orders.service. К какому файлу она ведёт?','Перечитай описание службы через systemd.','Запроси у приложения /pay на порту 8000. Сработала ли оплата у уже запущенного процесса?'],
    ['Обнови окружение процесса. Перезапусти orders.','Повтори запрос к /pay и сверь ответ.'],
    ['После уборки в `/etc` Амина просит обновить настройки оплаты. Перезапусти orders и посмотри, что произойдёт.','В тренажёре запроси последние четыре записи журнала orders. Что помешало запуску?','Найди в `/etc` имена, которые начинаются с order. Звёздочка подходит к любому окончанию.'],
    ['Служба ждёт `/etc/orders.env`, а на диске остался `/etc/order.env`. Верни оплату без потери настроек. Докажи, что приложение на порту 8000 получило ключ.',
     'Файл `/etc/orders.env` на месте. Запусти службу orders, чтобы она получила настройки.',
     'Служба orders запущена. Докажи, что приложение на порту 8000 получило ключ оплаты.'],
    null
  ],
  [
    ['!Вместо заказов DAYMAYR Амина видит чужую страницу на http://shop.lab. Проверь её заголовок.','!Узнай, какие процессы слушают TCP-порты. Обрати внимание на 80 и 8000.'],
    null,
    ['Покажи правило /etc/nginx/conf.d/orders.conf. Найди адрес приложения после proxy_pass.','!Проверь синтаксис до применения. Если Nginx пожалуется на строку ниже, посмотри и на предыдущую.'],
    null,
    ['Программист вернул точку с запятой. Проверь синтаксис Nginx ещё раз.','!Перечитай правила Nginx без полной остановки.','Открой http://shop.lab как покупатель. Убедись, что отвечает приложение заказов.'],
    ['Покажи последнюю запись журнала orders. Сверь адрес источника запроса.'],
    ['!Только на учебном сервере останови orders. Посмотрим, что увидит покупатель при сбое.','Запроси http://shop.lab и найди номер ошибки в ответе.','!Прочитай последнюю строку /var/log/nginx/error.log. Найди адрес, с которым нет связи.'],
    ['Верни службу приёма заказов в работу.','Повтори запрос к магазину и проверь ответ.'],
    null,
    ['После обновления заказы на `http://shop.lab` снова пропали. Сверь ответ магазина, состояние `orders` и порт процесса. Порядок проверок выбираешь ты.'],
    ['Сравни правило в `/etc/nginx/conf.d/orders.conf` и настройку в `/etc/orders.env` с портом процесса. Покажи две нужные строки в любом порядке. Не выводи ключ оплаты.'],
    ['Верни заказы на `http://shop.lab`, сохрани правило Nginx и ключ оплаты. Подтверди ответ магазина и автозапуск обеих служб.']
  ]
]
lessons.forEach((lesson,i)=>lesson.steps.forEach((step,j)=>step.do?.forEach((beat,k)=>{
  const goals=actions[i][j]
  const line=step.independent&&goals.length===1?goals[0]:goals[k]
  beat.order=true
  beat.show=line.startsWith('!')
  if(beat.cmd==='curl http://shop.lab')beat.alt=['curl http://shop.lab:80/']
  beat.goal=line.replace(/^!/,'')
})))

function launch(m,pid=m.pid+1){
  const ready=m.loadedPath===file&&(!m.loadedEnv||m.loadedEnv===m.envName)
  m.phase=ready?'active':'failed'
  if(ready)m.pid=pid
  m.process=ready?{port:m.loadedEnv?m.envPort:8000,key:!!m.loadedEnv}:null
}

// Предыдущие шаги однозначны. Внутри шага service учитывает и промежуточные
// состояния службы. Очистка терминала их не меняет.
function serverAt(lesson,state){
  const {id,steps}=lesson,env=id===3?settings:''
  const m={code:id===1?app:id===2&&state.step===0?archivedApp:appWithSettings,
    unitPath:file,loadedPath:id===1?'':file,unitEnv:env,loadedEnv:env,
    envName:env,envPort:8000,mode:600,manual:0,enabled:id!==1,nginx:id===3,phase:id===1?'inactive':'active',
    process:id===1?null:{port:8000,key:true},pid:71,valid:false,tested:false,target:0}
  for(let i=0;i<=state.step;i++){
    const step=steps[i]
    Object.assign(m,step.setup)
    for(const [j,beat] of (step.do||[]).entries()){
      if(i===state.step&&!state.done.includes(j))continue
      switch(beat.cmd){
        case 'python3 '+file:m.manual=8000;break
        case 'PORT=9000 python3 '+file:m.manual=9000;break
        case fixPath:m.unitPath=file;break
        case 'systemctl daemon-reload':m.loadedPath=m.unitPath;m.loadedEnv=m.unitEnv;break
        case enableNow:m.enabled=true;launch(m,970);break
        case 'systemctl stop orders':m.process=null;m.phase='inactive';break
        case 'systemctl kill -s KILL orders':launch(m,978);break // После RestartSec.
        case 'systemctl restart orders':
        case 'systemctl start orders':launch(m);break
        case 'chmod 600 '+settings:m.mode=600;break
        case 'mv '+lostSettings+' '+settings:m.envName=settings;break
        case 'nginx -t':m.tested=m.valid;break
        case 'systemctl reload nginx':if(m.tested)m.target=8000;break
        case fixPort:m.envPort=8000;break
      }
    }
  }
  return Object.assign(m,state.service)
}

function requestTo(m,host,port,path){
  if(m.nginx&&port===80&&host!=='shop.lab')return '<title>Welcome to nginx!</title>'
  if(host==='shop.lab'){
    if(port!==80)return 'curl: (7) Failed to connect to shop.lab port '+port
    if(!m.target)return '<title>Welcome to nginx!</title>'
    if(m.target!==m.process?.port)return bad502
  }else if(port!==m.process?.port&&(!m.manual||port!==m.manual))return refused.replace('8000',port)
  if(path==='/pay'&&m.code!==app)return port!==m.manual&&m.process?.key?paid:unpaid
  return ok
}

function readServer(m,cmd){
  if(cmd==='cat '+file)return m.code
  const search=/^grep (-n )?(PAY_KEY|environ|PORT) \/opt\/orders\/app\.py$/.exec(cmd)
  if(search)return grepCode(m.code,search[2],!!search[1])
  if(cmd==='ls /etc/order*')return m.envName
  if(cmd==='cat '+note)return (m.unitEnv?unitWithSettings:unit).replace(file,m.unitPath)
  if(cmd==='grep EnvironmentFile '+note)return m.unitEnv?'EnvironmentFile='+m.unitEnv:''
  if(cmd==='cat '+site)return m.valid?proxy:brokenProxy
  if(cmd==='grep proxy_pass '+site)return readServer(m,'cat '+site).split('\n').find(line=>line.includes('proxy_pass'))
  if(cmd==='systemctl is-active orders')return m.phase
  if(cmd==='systemctl is-enabled orders')return m.enabled?'enabled':'disabled'
  if(cmd==='systemctl is-enabled nginx'&&m.target)return 'enabled'
  if(cmd===checkBoth&&m.target)return (m.enabled?'enabled':'disabled')+'\nenabled'
  const read=/^(ls -l|cat|sudo -u www-data cat|grep PORT) (\/etc\/orders?\.env)$/.exec(cmd)
  if(!read)return
  const [,how,name]=read
  if(name!==m.envName)return name+': No such file or directory'
  if(how==='ls -l')return (m.mode===600?'-rw-------':'-rw-r--r--')+' 1 root root 31 Dec 29 14:56 '+name
  if(how==='sudo -u www-data cat'&&m.mode===600)return 'cat: '+name+': Permission denied'
  if(how==='grep PORT')return 'PORT='+m.envPort
  return envText.replace('8000',m.envPort)
}

// Только простая замена из урока. Сравниваем весь файл, чтобы правка
// пути не испортила, например, User=orders. Шаблон ученика не исполняется.
function sameRepair(m,cmd,want){
  const edit=/^sed -i (['"])s([|/])([^'"\s]+)\1 (\/\S+)$/.exec(cmd)
  if(!edit)return false
  const parts=edit[3].split(edit[2])
  if(parts.length!==3||!/^g?$/.test(parts[2]))return false
  const [from,to]=parts,path=edit[4]
  if(want===fixPort&&path===settings&&m.envPort===8001)
    return (/^\^?PORT=(8001|\.\*)\$?$/.test(from)&&to==='PORT=8000')||(from==='8001'&&to==='8000')
  if(want!==fixPath||path!==note||!/^[/\w.]+$/.test(from)||!/^[/\w.]+$/.test(to))return false
  const original=readServer(m,'cat '+note)
  return original.split('\n').map(line=>parts[2]?line.replaceAll(from,to):line.replace(from,to)).join('\n')===unit
}

const pendingAction=(step,s)=>step.do?.find((_,i)=>!s.done.includes(i))

// В закладке только номера принятых действий и коды частей составных целей.
// Команды, введённые учеником, и содержимое файлов туда не попадают.
const partial={
  enable:'systemctl enable orders',start:'systemctl start orders',stop:'systemctl stop orders',
  restart:'systemctl restart orders',orders:'systemctl is-enabled orders',nginx:'systemctl is-enabled nginx'
}
function replayApp(lesson,initial,moves,match){
  const step=lesson.steps[initial.step]
  if(!step?.do||!Array.isArray(moves)||moves.length>64)return initial
  const both=step.do.findIndex(b=>b.cmd===checkBoth)
  let s=initial,carried=false
  for(const move of moves){
    const cmd=Number.isInteger(move)?step.do[move]?.cmd:typeof move==='string'&&Object.hasOwn(partial,move)&&partial[move]
    if(!cmd)return initial
    // Старая закладка могла требовать ещё одну проверку автозапуска после
    // смены процесса. Пропускаем только уже подтверждённое. Если за ответом
    // сайта был новый запуск, засчитывается ответ последнего процесса.
    if(carried&&s.service?.process){
      if((move===both||move==='orders'||move==='nginx')&&(s.done.includes(both)||s.checked===move))continue
      if(s.won&&(move==='stop'||move==='restart'))
        s={...s,won:false,done:s.done.filter(i=>step.do[i].cmd!=='curl http://shop.lab')}
    }
    const next=appCommand(lesson,s,cmd,match)
    if(next.moves===s.moves||next.moves.at(-1)!==move)return initial
    s=next
    if(both>=0&&(move==='start'||move==='restart'))carried=s.done.includes(both)||!!s.checked
  }
  return s
}

// Общий распознаватель знает варианты флагов. Окно, пользователя и полный
// путь HTTP проверяем до нормализации, пока различия ещё видны.
function appCommand(lesson,state,raw,match){
  if(state.won||!raw.trim())return state
  const step=lesson.steps[state.step],beat=pendingAction(step,state)
  if(!beat)return state
  const record=entry=>({...state,log:state.log.concat({cmd:raw,at:beat.at||'',...entry}).slice(-24)})
  const reject=out=>record({slip:true,out})
  const line=raw.trim().replace(/\s+/g,' ')
  if(line==='clear')return {...state,log:[]}
  if(/[;&]/.test(line))return reject(beat.at===one?
    'Программа займёт первое окно. Запусти её отдельно, затем отправь запрос во втором окне.':
    'В этом тренажёре вводи по одной команде. Сверь ответ перед следующим действием.')
  if(/^-u\b/.test(line))return reject('Ключ -u задаёт пользователя для sudo. Сам по себе он ничего не запускает.')
  const asUser=/^sudo (?:-u |--user[ =])www-data /.test(line)
  let cmd=asUser?line.replace(/^sudo (?:-u |--user[ =])/,'sudo -u '):line.replace(/^sudo /,'')
  if(beat.cmd==='journalctl -u orders -n 4'&&/^journalctl (?:--no-pager )?-xeu(?: |$)/.test(cmd))
    return reject('Тренажёр не поддерживает -xeu. Чтобы увидеть последние четыре записи службы, введи '+beat.cmd)
  if(cmd.startsWith('sed ')&&!/^sed -i (['"])s[|/][^\s'"]+\1 \/\S+$/.test(cmd))
    return reject('Заключи замену sed в кавычки целиком. Пробелы внутри изменят искомый текст. Имя файла укажи отдельно.')
  if(cmd.startsWith('grep '))cmd=cmd.replace(/^(grep (?:-n )?)(['"])([^\s'"]+)\2 /,'$1$3 ')
  if(!/^(?:sed |curl )/.test(cmd)&&/['"]/.test(cmd))
    return reject('Введи команду и аргументы отдельными словами без кавычек.')
  if(cmd.startsWith('systemctl ')&&cmd.split(' ').some(w=>w.endsWith('.service')&&!['orders.service','nginx.service'].includes(w)))
    return reject('Окончание .service относится к имени службы. Проверь имя и действие.')
  if(cmd.startsWith('systemctl '))cmd=cmd.replace(/ --no-pager(?= |$)/g,'').replace(/\.service(?= |$)/g,'')
  const m=serverAt(lesson,state)
  const accepted=(next,move=next.done.at(-1))=>({...next,moves:(state.moves||[]).concat(move)})
  // Две отдельные команды могут выполнить одну цель. В истории остаётся
  // ровно тот ответ, который дала текущая команда.
  const complete=(out,index=state.done.length,move=index)=>{
    const done=state.done.concat(index)
    return accepted({...record({out}),done,won:done.length===step.do.length},move)
  }
  if(beat.cmd===enableNow&&['systemctl enable orders','systemctl start orders'].includes(cmd)){
    const enable=cmd==='systemctl enable orders'
    const out=enable&&!m.enabled?beat.out:''
    if(enable)m.enabled=true
    else if(!m.process)launch(m,970)
    const move=enable?'enable':'start'
    if(m.enabled&&m.process)return {...complete(out,state.done.length,move),service:undefined}
    if(state.service)return record({out})
    return accepted({...record({out}),service:{enabled:m.enabled,process:m.process,pid:m.pid,phase:m.phase}},move)
  }
  const both=step.do.findIndex(b=>b.cmd===checkBoth)
  if(step.do[0].cmd===fixPort&&/^systemctl (stop|start|restart) orders$/.test(cmd)){
    if(cmd==='systemctl start orders'&&m.process)
      return record({note:true,out:'Служба уже запущена. start не меняет окружение работающего процесса.'})
    if(cmd==='systemctl stop orders'){m.process=null;m.phase='inactive'}
    else launch(m)
    // Ответ сайта относится к процессу. Настройка порта в файле и автозапуск от PID не зависят.
    const done=state.done.slice(0,1)
    if(done.length&&m.process?.port===m.target)done.push(1)
    if(state.done.includes(both))done.push(both)
    const out=m.process&&m.process.port!==m.target?'Процесс снова слушает порт '+m.process.port+'. Проверь настройки.':''
    return accepted({...record({out}),done,service:{process:m.process,pid:m.pid,phase:m.phase}},cmd.split(' ')[1])
  }
  // Проверяем содержимое ответа без оформления. В терминал возвращаем
  // именно то, что ученик запросил (номер строки, права, отбор заголовка).
  let out,shown
  if(cmd.startsWith('sed ')&&sameRepair(m,cmd,beat.cmd))cmd=beat.cmd
  if(cmd==='ls -l /etc/order*'&&m.envName){
    shown=readServer(m,'ls -l '+m.envName)
    cmd='ls /etc/order*'
  }
  const grep=/^grep (-n )?(EnvironmentFile|proxy_pass|\^?PORT=?) (\S+)$/.exec(cmd)
  if(grep){
    const word=grep[2].replace(/^\^|=$/g,''),name=grep[3]
    if(name===({EnvironmentFile:note,proxy_pass:site,PORT:settings})[word]){
      cmd='grep '+word+' '+name
      if(grep[1]&&(name!==settings||name===m.envName))shown=grepCode(readServer(m,'cat '+name),word)
    }
  }
  if(cmd==='grep environ '+file&&beat.cmd==='grep -n environ '+file){
    shown=readServer(m,cmd)
    cmd=beat.cmd
  }
  if(cmd==='cat '+note&&beat.cmd==='grep EnvironmentFile '+note){
    shown=readServer(m,cmd)
    cmd=beat.cmd
  }
  if(cmd.startsWith('curl ')){
    const url=/^curl (?:-[sS]+ )*(['"]?)(?:http:\/\/)?(shop\.lab|localhost|127\.0\.0\.1)(?::(\d+))?(\/[^\s'"]*)?\1( *\| *grep title)?$/.exec(cmd)
    if(!url)return reject('Проверь имя, порт и путь. Здесь доступен один учебный адрес по HTTP.')
    const [,,host,number,path='/',filter]=url,port=Number(number||80)
    if(!port||port>65535)return reject('Укажи порт приложения от 1 до 65535.')
    if(host==='shop.lab'&&lesson.id!==3)return reject('Здесь приложение доступно на этом же сервере. Сверь адрес и порт.')
    out=requestTo(m,host,port,path)
    if(out.startsWith('curl: (7)')&&cmd.includes('-s')&&!cmd.includes('S'))
      return reject('С ключом -s сообщение об ошибке скрыто. Повтори запрос без него или добавь -S.')
    if(filter){
      shown=out.split('\n').filter(row=>row.includes('title')).join('\n')
      if(!shown)return reject('В ответе нет строки с title. Убери фильтр, чтобы увидеть сам ответ.')
    }
    if(path!=='/'&&path!=='/pay')return reject((shown??out)+'\nПуть проверяется целиком.'+(lesson.id===2?' Только точный /pay показывает состояние оплаты.':' Сверь путь с заданием.'))
    cmd='curl '+(host==='shop.lab'?'http://shop.lab'+(port===80?'':':'+port):'localhost:'+port)+(path==='/'?'':path)
    if(cmd==='curl http://shop.lab'&&!m.target)cmd+=' | grep title'
  }
  if(lesson.id===3&&/^ss(?: -[lntp]+)+$/.test(cmd)&&['l','n','t','p'].every(flag=>cmd.includes(flag))){
    cmd='ss -tlnp'
    out=listeners(m.process?.port,m.pid)
  }
  if(lesson.id===3&&cmd==='cat '+settings)return reject('Файл содержит ключ оплаты. Покажи только строку с портом.')
  // После обязательных действий независимые проверки можно делать в любом порядке.
  if(step.checksFrom!==undefined&&step.do.slice(0,step.checksFrom).every((_,i)=>state.done.includes(i))){
    if(cmd==='systemctl status orders'){
      cmd='systemctl is-active orders'
      shown=orderStatus(m)
    }
    if(cmd==='cat '+site&&step.do.some(b=>b.cmd==='grep proxy_pass '+site)){
      shown=readServer(m,cmd)
      cmd='grep proxy_pass '+site
    }
    if(cmd==='systemctl is-enabled nginx orders')cmd=checkBoth
    if(both>=0&&!state.done.includes(both)&&/^systemctl is-enabled (orders|nginx)$/.test(cmd)){
      const unit=cmd.split(' ').at(-1),out=readServer(m,cmd)
      if(out!=='enabled')return reject(out)
      if(state.checked===unit)return record({out})
      if(state.checked)return complete(out,both,unit)
      return accepted({...record({out}),checked:unit},unit)
    }
    const index=step.do.findIndex((b,i)=>i>=step.checksFrom&&b.cmd===cmd)
    if(index>=0){
      const actual=out??readServer(m,cmd)
      if(actual!==step.do[index].out)return reject('Проверь результат и состояние службы.')
      if(state.done.includes(index))return record({out:shown??actual,note:true})
      return complete(shown??actual,index)
    }
  }
  const next=match(lesson,state,cmd)
  const hit=next.done.length>state.done.length
  const observation=out??readServer(m,hit?beat.cmd:cmd)
  if(hit){
    if(beat.cmd===enableNow&&m.enabled)shown=''
    if(observation!==undefined&&observation!==beat.out)
      return reject(observation+'\nРезультат отличается от ожидаемого. Проверь файл и состояние службы.')
    const entry=next.log.at(-1)
    return accepted({...next,service:beat.cmd===enableNow?undefined:state.service,
      log:next.log.slice(0,-1).concat({...entry,cmd:raw,out:shown??observation??entry.out})})
  }
  if(observation!==undefined){
    if(cmd.startsWith('curl '))return reject((shown??out)+'\nПроверка пока не пройдена. '+(beat.cmd.startsWith('curl ')?'Сверь адрес и путь.':'Сначала выполни текущее действие.'))
    return record({out:shown??observation,note:true})
  }
  if(cmd==='systemctl status orders')return record({note:true,out:orderStatus(m)})
  if(/^chmod /.test(cmd)&&m.mode===644&&beat.cmd!=='chmod 600 '+settings)
    return reject('Права ещё не менялись. Сначала посмотри их и проверь доступ от имени www-data.')
  if(/^(systemctl reload nginx|nginx -s reload)/.test(cmd)&&!m.tested)
    return reject('Правило не применено. Сначала проверь синтаксис исправленного файла.')
  if(/^systemctl (re)?start orders$/.test(cmd)){
    if(!m.loadedPath)return reject(unreadUnit+' Сначала попроси его перечитать описания служб.')
    if(m.loadedPath!==m.unitPath)return reject('Warning: orders.service changed on disk.\nПуть исправлен на диске, в памяти systemd осталась прежняя команда. Сначала обнови описание службы.')
    if(m.unitPath!==file)return reject("python3: can't open file '"+m.loadedPath+"'\nСначала исправь путь в файле службы.")
    if(m.loadedEnv&&m.loadedEnv!==m.envName)return reject('Failed to load environment files: No such file or directory\nВерни файл под именем из описания службы.')
    if(m.target&&m.envPort!==m.target)return reject('При таком запуске процесс снова получит PORT='+m.envPort+'. Исправь файл перед перезапуском.')
  }
  if(cmd.startsWith('sed '))return reject('Замена не применена. Проверь старое и новое значения, разделители и путь к файлу.')
  if(cmd.startsWith('mv '))return reject('Файлы не изменились. Сначала укажи существующее имя, затем ожидаемое службой.')
  return record({...next.log.at(-1),cmd:raw})
}

function orderStatus(m){
  if(!m.loadedPath)return unreadUnit
  const active=readServer(m,'systemctl is-active orders')
  return '● orders.service - Orders of the shop\n     Loaded: loaded ('+(m.enabled?'enabled':'disabled')+')\n     Active: '+active+
    (m.process?' (running)\n   Main PID: '+m.pid+' (python3)':'')
}

function appScheme(lesson,s){
  const m=serverAt(lesson,s),{nodes,links}=lesson.scheme
  if(lesson.id===2&&m.manual)return {
    nodes:[{id:'app',name:'Служба orders',ns:'порт '+m.process.port},
      {id:'manual',name:'Временный процесс',ns:'порт '+m.manual}],
    links:[{a:'app',b:'manual',at:Infinity}]
  }
  const port=m.manual||m.process?.port
  const inspected=lesson.id!==3||s.step!==9||s.done.includes(2)
  const labels={
    conf:m.envName?m.envName.split('/').at(-1)+(s.step>4||s.done.length?' · '+m.mode:''):'файла нет',
    nginx:m.target?'вход 80 · цель '+m.target:'порт 80',
    app:!inspected?'порт ?':port?'порт '+port:'остановлено'
  }
  if(lesson.id===3&&(s.step>10||s.step===10&&s.done.includes(1)))labels.app+=' · файл '+m.envPort
  const ok=lesson.id===1?!!port:lesson.id===2?m.process?.key&&!!m.loadedEnv:m.target===port
  const connected=lesson.id===1?s.step>0:lesson.id===2?!!m.loadedEnv:!!m.target
  return {
    nodes:nodes.map(n=>({...n,ns:labels[n.id]||n.ns})),
    links:links.map(link=>link.b!=='app'?link:{...link,at:connected?0:Infinity,ok:ok?0:Infinity,bad:ok||!inspected?[]:[0,Infinity]})
  }
}

// Одна учебная цель иногда достигается несколькими строками. Подсказка
// показывает только то, что осталось сделать.
function currentAction(lesson,s){
  const step=lesson.steps[s.step],beat=pendingAction(step,s)
  if(beat?.cmd===enableNow&&s.service){
    if(s.service.enabled)return {...beat,cmd:'systemctl start orders',goal:'Автозапуск включён. Запусти службу orders сейчас.'}
    return {...beat,cmd:'systemctl enable orders',goal:'Служба работает. Включи автозапуск orders при загрузке сервера.'}
  }
  if(beat?.cmd==='systemctl restart orders'&&s.service?.process===null)
    return {...beat,cmd:'systemctl start orders',goal:'Служба остановлена. Верни orders в работу с новым портом.'}
  if(beat?.cmd==='curl http://shop.lab'&&s.done.some(i=>step.do[i].cmd===checkBoth))
    return {...beat,goal:'Проверь, что магазин по адресу `http://shop.lab` снова принимает заказы.'}
  if(beat?.cmd===checkBoth&&s.checked){
    const other=s.checked==='nginx'?'orders':'nginx'
    return {...beat,cmd:'systemctl is-enabled '+other,goal:'Автозапуск '+s.checked+' подтверждён. Осталось проверить '+other+'.'}
  }
  return beat
}

for(const lesson of lessons){
  lesson.server=s=>serverAt(lesson,s)
  lesson.action=s=>currentAction(lesson,s)
  lesson.run=(s,raw,match)=>appCommand(lesson,s,raw,match)
  lesson.replay=(s,moves,match)=>replayApp(lesson,s,moves,match)
  lesson.schemeAt=s=>appScheme(lesson,s)
}
