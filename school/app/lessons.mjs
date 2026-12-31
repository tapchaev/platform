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

server = HTTPServer(("127.0.0.1", 8000), Orders)
print("Жду запросы на порту 8000", flush=True)
server.serve_forever()`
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

server = HTTPServer(("127.0.0.1", PORT), Orders)
print("Жду запросы на порту", PORT, flush=True)
server.serve_forever()`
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
const welcomeTitle='<title>Welcome to nginx!</title>'
const welcome=['<!DOCTYPE html>','<html>','<head>',welcomeTitle,'</head>',
  '<body>','<h1>Welcome to nginx!</h1>','</body>','</html>'].join('\n')
const invalidProxy='2026/12/29 14:56:58 [emerg] 1200#1200: invalid number of arguments in "proxy_pass" directive in /etc/nginx/conf.d/orders.conf:7\nnginx: configuration file /etc/nginx/nginx.conf test failed'
const validProxy='nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'
const upstreamError=(time,n)=>'2026/12/29 '+time+' [error] 1210#1210: *'+n+' connect() failed (111: Connection refused) while connecting to upstream, client: 127.0.0.1, server: shop.lab, request: "GET / HTTP/1.1", upstream: "http://127.0.0.1:8000/", host: "shop.lab"'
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
const readPort='grep ^PORT= '+settings
const enableNow='systemctl enable --now orders',checkBoth='systemctl is-enabled orders nginx'
const checkVisit='journalctl -u orders -n 1'
const unreadUnit='В тренажёре systemd ещё не прочитал файл orders.service.'
const envText='PORT=8000\nPAY_KEY=pay-3b9d51aa'
const paid='Оплата включена',unpaid='Нет ключа оплаты'
const pythonListener=(port,pid)=>port&&'LISTEN  0       5            127.0.0.1:'+port+'        0.0.0.0:*      users:(("python3",pid='+pid+',fd=3))'
const listeners=(port,pid,nginx=true,manual=0)=>[
  'State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process',
  pythonListener(port,pid),pythonListener(manual,913),
  nginx&&'LISTEN  0       511            0.0.0.0:80          0.0.0.0:*      users:(("nginx",pid=132,fd=5),("nginx",pid=131,fd=5))',
  nginx&&'LISTEN  0       511               [::]:80             [::]:*      users:(("nginx",pid=132,fd=6),("nginx",pid=131,fd=6))'
].filter(Boolean).join('\n')

export const lessons=[
{id:1,title:'Как systemd перезапускает службу заказов',minutes:20,layer:[],
 goal:'Запустишь приложение как службу. Проверишь, что оно отвечает после сбоя и перезагрузки.',
 request:'Программист сделал приём заказов и запустил его вечером. Утром заказов ноль: он закрыл ноутбук, и всё остановилось. Так будет каждую ночь?',
 scheme:{nodes:[{id:'user',name:'Покупатель',ns:'curl'},{id:'app',name:'Приложение',ns:'порт 8000',at:1}],links:[{a:'user',b:'app',at:1,ok:2,bad:[3,6,9,11]}]},
 steps:[
  {title:'Программа, которая ждёт',say:'Метод `do_GET` отвечает на запрос страницы. Код 200 означает успешный ответ. Это учебная заглушка на Python. Она не сохраняет заказы.\n\nВ тренажёре ты работаешь от имени root. В своей учебной системе запускай приложение от обычного пользователя.',
   terms:[['Порт','номер, по которому запрос на сервере попадает к нужной программе'],['127.0.0.1','адрес этого же компьютера. С другого компьютера он недоступен'],['root','администратор Linux. Для отдельных действий с его правами используют `sudo`']],
   do:[{cmd:'cat '+file,out:app}],
   after:'`HTTPServer` открывает порт `8000` на `127.0.0.1`. Запросить страницу можно только с этого сервера. `serve_forever()` ждёт запросов, пока процесс работает.'},
  {title:'Запусти руками',say:'У тебя открыты два окна терминала, оба подключены к одному серверу. В первом запусти приложение: оно займёт окно и будет ждать. Во втором обратись к нему, как это сделал бы браузер.',
   do:[{at:one,cmd:'python3 '+file,out:'Жду запросы на порту 8000'},{at:two,cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Во втором окне пришёл ответ «Заказы принимаем». Первое окно всё ещё занято программой. Вчера программист закрыл его после такой же проверки.'},
  {title:'Ноутбук закрыли',setup:{manual:0},say:'Рабочий день кончился, программист закрыл первое окно. Обратись к приложению ещё раз.',
   do:[{at:two,cmd:'curl localhost:8000',out:refused,trip:'user !'}],
   after:'`Failed to connect` означает, что соединение не установлено. В нашем сеансе закрытие окна завершило процесс. Теперь на порту 8000 никто не ждёт запросы.'},
  {title:'Кто присмотрит за приложением',say:'На этом сервере Ubuntu за службами следит systemd. Он запускается при загрузке и продолжает работать, когда ты выходишь. Разложи инструкции для него по трём разделам файла службы.',
   terms:[['Служба','программа, которой управляет система'],['Unit-файл','файл с инструкциями для systemd. У службы он оканчивается на `.service`']],
   play:'sort',with:{ask:'В какой это раздел?',back:'Вернёмся к этому в конце.',bins:[['unit','[Unit]','что это такое'],['service','[Service]','как это запускать'],['install','[Install]','когда включать само']],items:[
     ['Это приём заказов магазина','unit','Это описание, по нему службу узнают в списке.'],
     ['Запускай python3 и вот этот файл','service','Команда запуска в файле службы идёт после `ExecStart=`.'],
     ['Включайся вместе с сервером','install','Этот раздел читает команда `enable`, о ней чуть позже.'],
     ['Если упало, подними снова','service','Запуск и подъём после сбоя записаны рядом.'],
     ['Работай от имени пользователя orders','service','Пользователь тоже относится к запуску.']]},
   after:'Найди эти три раздела в файле `orders.service`. Такие файлы с инструкциями для systemd называют unit-файлами.'},
  {title:'Файл службы для systemd',say:'Аслан подготовил файл службы. Отдельная учётная запись ограничит доступ приложения к файлам сервера. Строка `After=network.target` задаёт порядок запуска. Сама по себе она не гарантирует готовность сети.',
   do:[{cmd:'useradd --system orders'},{cmd:'cat '+note,out:unit}],
   after:'`User=orders` задаёт пользователя, `ExecStart=` — команду. Если процесс завершится сам, `Restart=always` запустит его снова через `RestartSec=2` секунды. `WantedBy=multi-user.target` пригодится, когда включишь автозапуск.'},
  {title:'Включи службу',say:'После правки описания службы попроси systemd перечитать файлы. `enable` ставит службу в автозапуск, а `--now` запускает её сразу.',
   do:[{cmd:'systemctl daemon-reload'},
    {cmd:enableNow,alters:true,out:'Created symlink /etc/systemd/system/multi-user.target.wants/orders.service → /etc/systemd/system/orders.service.'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user'},
    {cmd:'systemctl status orders',out:running(970,'14:56:12','1s','20ms','Dec 29 14:56:12 linux-01 systemd[1]: Started orders.service - Orders of the shop.\nDec 29 14:56:12 linux-01 python3[970]: Жду запросы на порту 8000\nDec 29 14:56:13 linux-01 python3[970]: 127.0.0.1 - - [29/Dec/2026 14:56:13] "GET / HTTP/1.1" 200 -')}],
   after:'В строке `Loaded` видно `enabled` — включён автозапуск. Строка `Active` показывает `active (running)` — процесс работает сейчас. Ответ покупателю ты проверил отдельно через `curl`.'},
  {title:'Проверь восстановление',say:'Только в тренажёре прерви процесс. Сигнал KILL завершает его сразу, без сохранения данных. Модель сама пропустит две секунды ожидания. Сравни номера процессов до и после сбоя.',
   do:[{cmd:'systemctl kill -s KILL orders'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user'},
    {cmd:'systemctl status orders',out:running(978,'14:56:15','880ms','41ms','Dec 29 14:56:15 linux-01 systemd[1]: orders.service: Scheduled restart job, restart counter is at 1.\nDec 29 14:56:15 linux-01 systemd[1]: Started orders.service - Orders of the shop.\nDec 29 14:56:15 linux-01 python3[978]: Жду запросы на порту 8000\nDec 29 14:56:16 linux-01 python3[978]: 127.0.0.1 - - [29/Dec/2026 14:56:16] "GET / HTTP/1.1" 200 -')}],
   after:'Номер процесса `Main PID` сменился с 970 на 978. После сбоя systemd запустил новую копию через две учебные секунды. Если остановить службу командой `stop`, она останется выключенной до следующего запуска.'},
  {title:'Сервер перезагрузили',recall:true,setup:{pid:924},say:'Ночью Аслан обновил систему и перезагрузил сервер. После этого никто не входил и ничего не запускал. Проверь заказы.',
   do:[{cmd:'systemctl is-active orders',hint:'У `systemctl` есть короткая проверка состояния. Действие начинается с `is-` и спрашивает, активна ли служба.',out:'active'},{cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Служба запустилась сама. `active` говорит о состоянии службы, а ответ на HTTP-запрос подтверждает работу страницы заказов.'},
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
   ask:'Что сломал коллега?',pick:['Код приложения','Путь к приложению в файле службы','Порт 8000'],right:1,no:'Вспомни, какой файл мы читали в начале урока, и сравни его путь с этим.',
   after:'Python не открыл файл. В `sed -i \'s|старое|новое|\' файл` ключ `-i` меняет файл на месте. Черты отделяют шаблон от замены. Меняй путь к папке целиком, иначе можно задеть имя пользователя `orders`.'},
  {title:'Верни заказы самостоятельно',recall:true,independent:true,say:'В журнале Python жалуется на `/opt/order/app.py`. Приложение осталось в `/opt/orders/`. Файл службы — `/etc/systemd/system/orders.service`.',
   do:[{cmd:fixPath,resume:'Путь исправлен в файле службы. В памяти systemd пока старый путь.',alt:["sed -i 's|/opt/order/|/opt/orders/|g' "+note,"sed -i 's|/opt/order/app.py|/opt/orders/app.py|' "+note,"sed -i 's|/opt/order/app.py|/opt/orders/app.py|g' "+note],
      hint:'Сравни `ExecStart` в `/etc/systemd/system/orders.service` с настоящим путём. Для замены имени папки подойдёт `sed -i \'s|старое|новое|\' файл`.'},
    {cmd:'systemctl daemon-reload',resume:'systemd уже перечитал исправленный путь.',hint:'Изменился файл на диске. У systemd осталась копия в памяти. Вспомни действие из шага включения службы.'},
    {cmd:'systemctl restart orders',alt:['systemctl start orders'],hint:'У `systemctl` действие `restart` запускает службу заново. Укажи её имя.'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user',hint:'Убедись, что покупатель видит «Заказы принимаем». Запроси страницу через `curl` на порту 8000.'}],
   after:'Страница снова отвечает. Ты исправил `ExecStart` на диске, обновил копию в памяти systemd и запустил процесс по новому пути. Дальше этой же службе понадобятся настройки оплаты.'}],
 can:['Запустить приложение как службу','Проверить, поднимется ли оно после сбоя и перезагрузки','По журналу понять, почему служба не стартует'],
 free:'Ты закрываешь ноутбук, и приложение работает дальше. За ним следит система.',
 book:[['useradd --system orders','завести приложению своего пользователя, один раз'],['systemctl daemon-reload','после каждой правки unit-файла'],['systemctl enable --now orders','запустить сейчас и включать вместе с сервером'],['systemctl status orders','`active` работает сейчас, `enabled` в автозапуске, `auto-restart` ждёт следующей попытки'],['journalctl -u orders -n 20','что служба написала перед остановкой'],['systemctl restart orders','перезапустить'],['systemctl reset-failed orders','если в журнале `start-limit-hit`, служба исчерпала лимит запусков. Исправь причину, выполни эту команду и запусти снова']],
 home:{task:'Для урока достаточно тренажёра. Повторять можно только на изолированном учебном сервере Ubuntu 24.04 без рабочих служб и чужих данных. Проверь, что порт 8000, имена службы, пользователя и файлов свободны. `http.server` подходит для этого опыта, не используй его для настоящего магазина.',
  first:'sudo mkdir -p /opt/orders\nsudo useradd --system orders',
  files:[[file,app],[note,unit]],
  then:'Теперь включи службу. Если приложение ещё работает в другом окне, сначала останови его там клавишами Ctrl+C, иначе порт будет занят. Если `status` открылся на весь экран, выйди клавишей `q`.',
  run:'sudo systemctl daemon-reload\nsudo systemctl enable --now orders\nsystemctl status orders',
  show:'Проверь `enabled`, `active (running)` и ответ `curl localhost:8000`. Если на выделенном учебном сервере разрешена перезагрузка, повтори запрос после неё без ручного запуска службы.',
  mine:'Для другого учебного проекта проверь, что пользователь службы может пройти по всем папкам пути и прочитать код. Ниже пример для Flask с установленным Gunicorn в `venv`. Для Node строка может выглядеть так — `ExecStart=/usr/bin/node /opt/myapp/server.js`.',
  sample:'[Service]\nUser=orders\nWorkingDirectory=/opt/myapp\nExecStart=/opt/myapp/venv/bin/gunicorn --bind 127.0.0.1:8000 app:app\nRestart=always\nRestartSec=2'}},

{id:2,title:'Секреты и настройки отдельно от кода',minutes:20,layer:[],
 goal:'Проверишь, кто может прочитать файл настроек, и передашь учебный ключ службе orders.',
 request:'Программист прислал мне архив с кодом, чтобы другой мастер посмотрел. А внутри ключ от оплаты! Это же как отдать ключ от кассы вместе с чертежом магазина?',
 scheme:{nodes:[{id:'conf',name:'Файл настроек',ns:'orders.env',at:4},{id:'app',name:'Приложение',ns:'порт 8000'}],links:[{a:'conf',b:'app',at:6,ok:8,bad:[9,10]}]},
 steps:[
  {title:'Ключ лежит в коде',say:'Заказы уже обслуживает служба orders. В новой версии страница `/pay` сообщает, есть ли у программы ключ. Мы работаем только с вымышленными значениями, без платёжного сервиса и денег.',
   do:[{cmd:'grep -n PAY_KEY '+file,out:grepCode(archivedApp,'PAY_KEY')}],
   after:'Строка 5 задаёт значение ключа. Следующее совпадение только проверяет, есть ли он. Каждый, кому достанется архив, сможет прочитать значение из строки 5.'},
  {title:'Стереть и забыть?',say:'Программист стёр ключ из файла и сделал новый коммит в Git. Говорит: «Всё, убрал».',
   ask:'Ключ теперь в безопасности?',pick:['Да, в коде его больше нет','Нет, он остался в старых коммитах'],right:1,no:'Вспомни, зачем вообще нужен Git: он хранит всё, что было раньше.',
   after:'Значение осталось в истории Git и могло попасть в копии архива. При утечке сразу отзывают старый ключ и выпускают новый. Здесь старый ключ уже отозван.'},
  {title:'Настройка приходит снаружи',setup:{process:{port:8000,key:false}},say:'Переменные окружения — пары «имя и значение», которые программа получает на старте. Аслан убрал ключ из кода и перезапустил службу. Посмотри на две главные строки, потом запусти то же приложение на другом порту.',
   terms:[['os.environ.get','берёт значение по имени. Если `PORT` не задан, здесь подставится 8000. При отсутствии `PAY_KEY` программа получит `None`'],['int','превращает текст с номером порта в целое число']],
   do:[{cmd:'grep -n environ '+file,out:grepCode(appWithSettings,'environ')},
    {at:one,cmd:'PORT=9000 python3 '+file,out:'Жду запросы на порту 9000'},{at:two,cmd:'curl localhost:9000',out:ok}],
   after:'Значение `PORT=9000` получила только временная копия. Служба orders по-прежнему слушает порт 8000. В коде `os.environ.get` берёт значение из окружения, а при отсутствии `PORT` подставляет 8000.'},
  {title:'Что куда положить',setup:{manual:0},say:'Тестовый процесс на 9000 остановлен. Реши, что относится к логике магазина, а что зависит от места запуска или должно оставаться в секрете.',
   play:'sort',with:{ask:'Куда это?',back:'Вернёмся к этому в конце.',bins:[['code','В код','одинаково везде, можно показать'],['env','В настройки','секрет или своё на каждом сервере']],items:[
     ['Пароль от базы данных','env','Пароль даёт доступ в пределах прав учётной записи. Его нельзя распространять вместе с кодом.'],
     ['Текст «Заказы принимаем»','code','Он одинаков везде, и это не секрет.'],
     ['Адрес базы данных','env','На ноутбуке база одна, на сервере другая.'],
     ['Как считать скидку','code','Скидка считается одинаково на любом сервере, и покупатель видит её в чеке.'],
     ['Ключ от оплаты','env','Ключ даёт доступ к операциям платёжного сервиса. Его нельзя включать в архив кода.']]},
   after:'В новой версии кода нет значения ключа. Файл настроек останется на сервере. Старый ключ отозвали, ведь копии архива могли сохраниться.'},
  {title:'Файл для секретов',setup:{envName:settings,mode:644},say:'Аслан положил в файл учебное значение. Владелец файла — root. Проверь доступ от имени `www-data`, пользователя веб-сервера. Затем закрой доступ и повтори опыт.',
   do:[{cmd:'ls -l '+settings,out:'-rw-r--r-- 1 root root 31 Dec 29 14:56 /etc/orders.env'},{cmd:'sudo -u www-data cat '+settings,out:envText},
    {cmd:'chmod 600 '+settings,alt:['0600','go-r','go-rwx','go=','u=rw,go='].map(mode=>'chmod '+mode+' '+settings)},{cmd:'sudo -u www-data cat '+settings,out:'cat: /etc/orders.env: Permission denied'}],
   after:'В `rw-r--r--` три группы прав — владелец, группа, остальные. У `www-data` было `r`, чтение. Режим `600` оставил чтение и запись владельцу root. Теперь `Permission denied` подтверждает отказ для `www-data`.'},
  {title:'А как же приложение?',say:'Приложение работает от имени `orders`. Файл оно тоже не откроет.',
   ask:'Как ключ попадёт в приложение?',pick:['Придётся вернуть права всем','Файл прочитает systemd и передаст приложению готовые переменные','Приложению надо дать права root'],right:1,no:'Вспомни, кто запускает службу от имени orders и может прочитать файл владельца root.',
   after:'Системный экземпляр systemd читает файл как root и передаёт переменные процессу `orders` при запуске. Сам файл остаётся закрытым. Переменные доступны программе и могут попасть в её дочерние процессы.'},
  {title:'Отдай файл службе',setup:{unitEnv:settings},say:'В секции `[Service]` появилась строка `EnvironmentFile=`. Здесь указан обязательный файл с переменными для следующего запуска.',
   do:[{cmd:'grep EnvironmentFile '+note,out:'EnvironmentFile=/etc/orders.env'},{cmd:'systemctl daemon-reload'},{cmd:'curl localhost:8000/pay',out:'Нет ключа оплаты'}],
   after:'`daemon-reload` обновил описание службы в памяти systemd. Уже работающая программа по-прежнему отвечает «Нет ключа оплаты». Когда она получает своё окружение?'},
  {title:'Чего не хватило',recall:true,say:'Переменные программа получает один раз, на старте. Наше приложение запустили ещё до появления файла, вот оно и живёт со старыми настройками. Сделай одно действие со службой и спроси про оплату снова.',
   do:[{cmd:'systemctl restart orders'},{cmd:'curl localhost:8000/pay',out:'Оплата включена'}],
   after:'После запуска с новым окружением ответ сменился на «Оплата включена». Наш `/pay` проверяет лишь наличие непустого значения. Настоящую оплату этот код не проводит.'},
  {title:'Служба не стартует',recall:true,setup:{envName:lostSettings},say:'После уборки в `/etc` нужен новый запуск orders. Проверь, что изменилось. В журнале найди причину, а в каталоге проверь имена.',
   do:[{cmd:'systemctl restart orders',alters:true,out:'Job for orders.service failed because of unavailable resources or another system error.'},
    {cmd:'journalctl -u orders -n 4',fact:'Failed to load environment files: No such file or directory',out:`Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed to load environment files: No such file or directory
Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed to spawn 'start' task: No such file or directory
Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed with result 'resources'.
Dec 29 14:56:53 linux-01 systemd[1]: Failed to start orders.service - Orders of the shop.`},{cmd:'ls /etc/order*',out:'/etc/order.env'}],
   after:'`Failed to load environment files` и `No such file` указывают на отсутствие обязательного файла по нужному пути. Сравни найденное имя с `EnvironmentFile` в описании службы.'},
  {title:'Верни оплату самостоятельно',recall:true,independent:true,say:'При запуске службы systemd читает `/etc/orders.env`. Сохрани настройки и проверь, что приложение получило ключ оплаты.',
   do:[{cmd:'mv /etc/order.env '+settings,resume:'Файл снова называется orders.env. Служба ещё не запущена.',alt:['mv -i /etc/order.env '+settings],hint:'Для переименования у `mv` сначала укажи текущее имя, затем имя из EnvironmentFile.'},
    {cmd:'systemctl restart orders',alt:['systemctl start orders'],hint:'Служба остановлена. Подойдёт запуск или перезапуск orders.'},
    {cmd:'curl localhost:8000/pay',out:paid,hint:'Проверяй точный путь `/pay`. Ответ главной страницы ничего не говорит о ключе.'}],
   after:'Страница `/pay` подтвердила, что процесс получил ключ. Менялось только имя файла настроек. Содержимое файла службы осталось прежним, поэтому `daemon-reload` не понадобился.'},
  {title:'Плановая замена ключа',say:'Другой случай. Утечки нет, срок ключа подходит к концу. Сервис разрешает два действующих ключа. В каком порядке Амине перейти на новый и проверить его до отключения старого?',
   play:'order',with:{sides:['Ты','Сервис оплаты'],lines:[['>','Новый ключ','Прошу выдать второй'],['=','Новый ключ лежит в файле настроек'],['=','Служба перезапущена'],['=','Проверка в тестовом режиме прошла'],['>','Старый ключ','Теперь отключите его']],show:[3,0,4,1,2],
     no:['Пока нового ключа нет, менять не на что.','Новый ключ есть, но приложение о нём не знает.','Файл новый, а программа живёт со старыми настройками.','Прежде чем отключать старый ключ, убедись, что новый работает.','Осталось отключить прежний ключ.']},
   after:'При плановой замене сначала проверяют новый ключ в тестовом режиме сервиса. При утечке старый ключ отзывают сразу. В следующем уроке используешь вторую настройку этой службы — порт.'}],
 can:['Отличить настройку от кода','Закрыть файл с ключом от посторонних пользователей','Проверить передачу ключа и спланировать его замену'],
 free:'В новом коде остались имена переменных. Файл со значениями лежит отдельно, systemd читает его при запуске службы.',
 book:[['EnvironmentFile=/etc/orders.env','в разделе `[Service]` указывает путь к файлу переменных'],['chmod 600 /etc/orders.env','оставить чтение и запись владельцу, здесь это root'],['systemctl daemon-reload','если менялся файл службы, перечитай его перед перезапуском'],['systemctl restart orders','при запуске процесс получит значения из файла настроек'],['/pay','показывает наличие учебного ключа. Его пригодность проверяют отдельно']],
 home:{task:'Продолжи на выделенном учебном сервере из первого урока. Используй только вымышленный ключ. Повторный `install` из `/dev/null` обнулит прежние настройки. Проверка перед ним пропустит создание, если файл уже есть. Тогда сначала сверь владельца и права, сохрани прежние значения.',
  first:'sudo test -e /etc/orders.env || sudo install -m 600 /dev/null /etc/orders.env\nsudo ls -l /etc/orders.env',
  files:[[file,appWithSettings],[note,unitWithSettings],[settings,envText]],
  then:'Убедись, что файл настроек принадлежит root и имеет права `600`. Строки в нём имеют вид `имя=значение`. Примени изменения.',
  run:'sudo systemctl daemon-reload\nsudo systemctl restart orders',
  show:'`curl localhost:8000/pay` отвечает «Оплата включена», а `sudo -u nobody cat /etc/orders.env` отвечает `Permission denied`.',
  mine:'Исключи файл с ключом из архивов и Git. `.gitignore` не защитит уже отслеживаемый файл и историю. Не помещай ключ в общедоступный файл службы. Режим `600` закрывает сам файл, но переменные могут попасть в журналы или дочерние процессы. Для настоящих секретов используй предусмотренное проектом хранилище.'}},

{id:3,title:'Nginx перед приложением',minutes:20,layer:[],
 goal:'Откроешь приложение по имени сайта и научишься чинить ошибку 502.',
 request:'Программист говорит: приложение работает. А я набираю shop.lab, и там какое-то «Welcome to nginx!». Где мои заказы?',
 scheme:{nodes:[{id:'user',name:'Покупатель',ns:'shop.lab'},{id:'nginx',name:'Nginx',ns:'порт 80',kind:'router'},{id:'app',name:'Приложение',ns:'порт 8000'}],links:[{a:'user',b:'nginx',at:0,ok:0},{a:'nginx',b:'app',at:3,ok:5,bad:[7,8,10,12]}]},
 steps:[
  {title:'Кто здесь отвечает',say:'В учебной системе имя `shop.lab` ведёт на `127.0.0.1`. Для HTTP без явного порта используется 80. Здесь на нём ждёт веб-сервер Nginx. Приложение orders работает отдельно.\n\nВ терминале показаны учебные выдержки из файлов и журналов. Запросы никуда не отправляются.',
   do:[{cmd:'curl -s http://shop.lab | grep title',out:welcomeTitle,trip:'user nginx user'},
    {cmd:'ss -tlnp',out:listeners(8000,71)}],
   after:'В `Local Address:Port` видно, что Python принимает запросы на `127.0.0.1:8000`. Nginx слушает порт 80 на всех интерфейсах IPv4 (`0.0.0.0`) и IPv6 (`[::]`). Пока он отдаёт свою страницу.'},
  {title:'Зачем нужен посредник',say:'Оставим приложение доступным только на самом сервере. Пусть Nginx принимает запросы посетителей и передаёт их приложению. Такой посредник называется обратным прокси.',
   ask:'Что ещё можно поручить Nginx?',pick:['Перезапускать приложение после сбоя','Обслуживать HTTPS и медленные соединения','Передавать ключи оплаты через systemd'],right:1,no:'Службой и её окружением управляет systemd. Что относится к соединению с браузером?',
   after:'Nginx может обслуживать защищённое соединение с браузером. Для этого нужны сертификат и отдельная настройка. В этом уроке магазин работает по HTTP.'},
  {title:'Правило для Nginx',say:'Аслан написал правило: кто пришёл на `shop.lab`, того передавай приложению. Прочитай файл и проверь его, прежде чем включать.',
   terms:[['listen','на каком порту принимать запросы'],['server_name','для какого имени сайта это правило'],['location /','какие пути обрабатывать. Здесь правило охватывает все пути'],['proxy_pass','адрес, куда передать запрос'],['proxy_set_header','какой заголовок передать приложению. `Host` содержит имя сайта']],
   do:[{cmd:'cat '+site,out:brokenProxy},{cmd:'nginx -t',out:invalidProxy}],
   after:'Проверка не прошла, но сайт жив. Nginx работает по старым правилам, пока ему не велят перечитать новые. Но бросать файл с ошибкой нельзя: после перезагрузки сервера Nginx с ним не запустится.'},
  {title:'Найди опечатку',say:'Nginx пишет: неверное число аргументов у `proxy_pass`, файл `orders.conf`, строка 7. Сама `proxy_pass` стоит в шестой строке. Сравни её с соседними.',
   excerpt:brokenProxy.split('\n').slice(1,7).map((line,i)=>(i+2)+'  '+line.trim()).join('\n'),
   ask:'Чего в ней не хватает?',pick:['Точки с запятой в конце','Буквы s в слове http','Имени сайта'],right:0,no:'Посмотри, чем заканчиваются строки `listen` и `server_name`.',
   after:'Из-за пропуска `;` Nginx принял текст седьмой строки за продолжение шестой. Номер в сообщении показывает, где проверка заметила ошибку. Её причина может находиться выше.'},
  {title:'Включи правило',setup:{valid:true},say:'Точка с запятой на месте. Проверь файл ещё раз, попроси Nginx перечитать правила и открой сайт.',
   do:[{cmd:'nginx -t',hint:'Вспомни проверку синтаксиса из шага с опечаткой.',out:validProxy},{cmd:'systemctl reload nginx',alt:['nginx -s reload']},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'}],
   after:'`nginx -t` проверил конфигурацию. `reload` применил её без полной остановки. Только запрос к `shop.lab` подтвердил, что посетителю теперь отвечает приложение.'},
  {title:'Кто к нам пришёл?',say:'Приложение записывает каждое обращение. Найди последний запрос главной страницы через Nginx.',
   do:[{cmd:checkVisit,out:'Dec 29 14:56:59 linux-01 python3[71]: 127.0.0.1 - - [29/Dec/2026 14:56:59] "GET / HTTP/1.0" 200 -'}],
   after:'В нашем примере Nginx передал запрос `GET /` по HTTP/1.0. При прямом запросе curl использует HTTP/1.1. Адрес `127.0.0.1` одинаковый, потому что и клиент, и Nginx на этом сервере. В `X-Real-IP` прокси записывает адрес подключившегося к нему клиента. Доверять заголовку можно только от своего настроенного прокси.'},
  {title:'Устрой ошибку 502',say:'В тренажёре останови службу явно. В отличие от сбоя, после `stop` автоматического запуска не будет. Посмотри ответ магазина и последнюю запись журнала Nginx.',
   do:[{cmd:'systemctl stop orders'},{cmd:'curl http://shop.lab',out:bad502,trip:'user nginx !'},
    {cmd:'tail -n 1 /var/log/nginx/error.log',out:upstreamError('14:56:59',7)}],
   after:'Nginx вернул 502. `upstream` в журнале — адрес приложения. `Connection refused` означает отказ в соединении с ним. Здесь остановлена служба. Такой же отказ возможен, если прокси обращается к пустому порту.'},
  {title:'Подними по памяти',recall:true,say:'Запусти службу и проверь сайт глазами покупателя.',
   do:[{cmd:'systemctl start orders',alt:['systemctl restart orders']},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'}],
   after:'Nginx мы не перезапускали: он сам попробовал снова при следующем запросе и нашёл приложение на месте.'},
  {title:'Какая ошибка о чём',say:'В нашем магазине Nginx ждёт ответ приложения до минуты. Сопоставь каждое событие с кодом HTTP, который увидит покупатель.',
   play:'sort',with:{ask:'Какая это ошибка?',back:'Вернёмся к этому в конце.',bins:[['500','500','сервер сообщил о внутренней ошибке'],['502','502','прокси не получил корректного ответа'],['504','504','истекло время ожидания']],items:[
     ['Служба остановлена, подключение отклонено','502','Соединение с приложением установить не удалось.'],
     ['Приложение перехватило ошибку деления на ноль и вернуло «Internal Server Error»','500','Здесь приложение само вернуло статус 500. Неперехваченное исключение может просто оборвать соединение.'],
     ['За минуту ожидания Nginx не получил от приложения ни байта','504','У этого прокси истекло время ожидания ответа.'],
     ['Nginx обращается к закрытому порту','502','Приложение работает на другом порту, а здесь соединение отклонено.']]},
   after:'В этих примерах 500 вернуло приложение, 502 выдал прокси без корректного ответа, а 504 означает, что истекло время ожидания. Причину подтверждай по журналам.'},
  {title:'Что видит Амина?',recall:true,independent:true,checksFrom:0,setup:{envPort:8001,pid:143,process:{port:8001,key:true},lastError:upstreamError('15:04:11',12)},say:'После обновления заказы снова пропали. Сопоставь ответ сайта, состояние orders и адрес работающего процесса. Начни с любой проверки.',
   do:[{cmd:'curl http://shop.lab',out:bad502,fact:'Магазин вернул 502.',hint:'Запроси главную страницу магазина. Что получил покупатель?',trip:'user nginx !'},{cmd:'systemctl is-active orders',out:'active',fact:'Служба orders активна.',hint:'Спросить о состоянии службы можно через `systemctl`. Нужна служба `orders`.'},
    {cmd:'ss -tlnp',out:listeners(8001,143),fact:'python3 слушает порт 8001.',hint:'Найди слушающий TCP-порт и имя программы. В начале урока для этого была команда `ss`.'}],
   after:'Служба работает, а сайт не отвечает как надо. В таблице найди адрес python3. Сравни его с тем, куда передаёт запрос Nginx.'},
  {title:'Найди расхождение',recall:true,independent:true,checksFrom:0,say:'Узнай цель прокси и порт из файла настроек. Не выводи на экран весь файл с ключом. Для сверки достаточно двух строк.',
   do:[{cmd:'grep proxy_pass '+site,out:'        proxy_pass http://127.0.0.1:8000;',fact:'Nginx передаёт запросы на порт 8000.',hint:'Отбери через `grep` только строку с именем директивы пересылки.'},
    {cmd:readPort,alt:['grep PORT '+settings],out:'PORT=8001',fact:'В файле указан порт 8001.',hint:'Отбери строку по её началу. В шаблоне `grep` знак `^` перед `PORT=` означает начало строки.'}],
   after:'Теперь есть три наблюдения — адрес в правиле, порт из файла и порт работающего процесса. По договорённости правило Nginx должно остаться прежним.'},
  {title:'Верни заказы самостоятельно',recall:true,independent:true,checksFrom:2,say:'Амина просит сохранить правило Nginx. Исправь только порт в настройках orders, примени изменение, проверь ответ сайта и автозапуск обеих служб.',
   do:[{cmd:fixPort,resume:'В файле уже PORT=8000.',alt:["sed -i 's|PORT=8001|PORT=8000|' "+settings,"sed -i 's/PORT=8001/PORT=8000/' "+settings],
      hint:'Вспомни `sed -i`. В кавычках укажи замену `s|старое|новое|`. Меняй строку PORT в файле настроек на порт из proxy_pass.'},
    {cmd:'systemctl restart orders',hint:'Программа получает PORT при запуске. Сам файл службы остался прежним.'},
    {cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'},
    {cmd:checkBoth,alt:['systemctl is-enabled nginx orders'],out:'enabled\nenabled',fact:'Автозапуск обеих служб включён.'}],
   after:'Магазин снова отвечает через Nginx. Покупатель подключается к порту 80, а прокси передаёт запрос на `127.0.0.1:8000`. Две строки `enabled` подтверждают автозапуск обеих служб.'}],
 can:['Связать Nginx с учебным HTTP-приложением','Различить 500, 502 и 504 по ответу и журналу','Найти поломку, даже когда служба активна'],
 free:'Сайт показал 502, а ты проверяешь службу, сравниваешь порты и чинишь.',
 book:[['nginx -t','проверить правила перед `reload`'],['systemctl reload nginx','перечитать правила без полной остановки'],['tail -n 20 /var/log/nginx/error.log','сверь время, причину и адрес `upstream`. После починки старые записи остаются'],['ss -tlnp','кто на каком порту ждёт'],['500','внутренняя ошибка сервера. По журналам выясни, кто вернул статус'],['502','прокси не получил корректный ответ. При `Connection refused` проверь службу и порт'],['504','прокси не дождался ответа вовремя']],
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
    ['!В DAYMAYR пропали ночные заказы. Помоги Амине найти причину. Открой учебный код и найди адрес и порт. В тренажёре ты работаешь под root.'],
    ['!В первом окне запусти приложение. Процесс займёт это окно и будет ждать запросов.','!Проверь ответ на порту 8000 из второго окна того же сервера. Здесь `localhost` ведёт на `127.0.0.1`.'],
    ['Программист закрыл первое окно. Повтори запрос во втором и сравни ответ с предыдущим.'],
    null,
    ['!Заведи для службы отдельного системного пользователя orders. Приложению не нужны права администратора.','Прочитай файл /etc/systemd/system/orders.service. Найди, под кем запустится программа и что случится при сбое.'],
    ['!Попроси systemd перечитать файлы служб. Так он увидит новую инструкцию.','!Включи автозапуск orders и запусти её сразу.','Проверь, вернулся ли приём заказов на порту 8000.','!Покажи состояние службы orders. Сравни строки Loaded и Active.'],
    ['!Только в тренажёре прерви процесс orders сигналом KILL. Проверим, сработает ли автоматическое восстановление.','Прошло две учебные секунды. Проверь страницу заказов через тот же порт.','Посмотри состояние службы. Сравни Main PID с прежним номером 970.'],
    ['Ночью учебный сервер перезагрузили. Никто ещё не запускал приложение вручную. Узнай одним словом состояние службы orders.','Проверь ответ на порту 8000 после загрузки.'],
    ['Коллега правил файл службы. Заказы перестали приходить. Начни с подробного статуса orders.','!Покажи три последние записи журнала этой службы. Ищи причину отказа.'],
    null,
    ['Верни службу orders в работу. Код остаётся в `/opt/orders/`, файл службы — `/etc/systemd/system/orders.service`. Проверь ответ на порту 8000.']
  ],
  [
    ['!Амина собирается передать код DAYMAYR подрядчику. Проверь, попадёт ли к нему ключ оплаты. Найди PAY_KEY и номер строки. Все значения учебные.'],
    null,
    ['Аслан обновил службу. Найди `environ` в `/opt/orders/app.py`. Так программа читает переменные окружения, переданные при запуске.','!Служба orders слушает порт 8000. В первом окне запусти вторую копию программы с временным значением PORT.','Из второго окна обратись к временному процессу на порту 9000. Служба продолжает отвечать на 8000.'],
    null,
    ['Посмотри владельца и права /etc/orders.env. Не выводи настоящие ключи на экран.','!В этом опыте в файле только учебная заглушка. Проверь, видит ли её пользователь `www-data`.','!Оставь чтение и запись /etc/orders.env только владельцу root.','Повтори попытку чтения от лица www-data. Ожидается отказ.'],
    null,
    ['Аслан добавил `EnvironmentFile` в `/etc/systemd/system/orders.service`. Найди эту строку и сверь путь.','Попроси systemd перечитать изменённое описание службы.','Проверь `/pay` на порту 8000. Видит ли ключ уже запущенная программа?'],
    ['Программа получает переменные при запуске. Обнови окружение службы orders, сохранив её настройки.','Повтори запрос к `/pay` и сравни ответ с «Нет ключа оплаты».'],
    ['После уборки в `/etc` Амина просит обновить настройки оплаты. Перезапусти orders и посмотри, что произойдёт.','В тренажёре запроси последние четыре записи журнала orders. Что помешало запуску?','Найди в `/etc` имена, которые начинаются с order. Звёздочка подходит к любому окончанию.'],
    ['Служба ждёт `/etc/orders.env`, а на диске остался `/etc/order.env`. Верни оплату без потери настроек. Докажи, что приложение на порту 8000 получило ключ.',
     'Файл `/etc/orders.env` на месте. Запусти службу orders, чтобы она получила настройки.',
     'Служба orders запущена. Докажи, что приложение на порту 8000 получило ключ оплаты.'],
    null
  ],
  [
    ['!Приложение DAYMAYR работает, а Амина видит другую страницу. Проверь заголовок `http://shop.lab`. Это имя ведёт на наш учебный сервер.','!Найди процессы, которые ждут запросов на портах 80 и 8000. Сравни адреса в столбце Local Address:Port.'],
    null,
    ['Покажи правило /etc/nginx/conf.d/orders.conf. Найди адрес приложения после proxy_pass.','!Проверь синтаксис до применения. Если Nginx пожалуется на строку ниже, посмотри и на предыдущую.'],
    null,
    ['Программист вернул точку с запятой. Проверь синтаксис Nginx ещё раз.','!Перечитай правила Nginx без полной остановки.','Открой http://shop.lab как покупатель. Убедись, что отвечает приложение заказов.'],
    ['Покажи последнюю запись журнала orders после запроса главной страницы через Nginx. Сверь путь и версию HTTP.'],
    ['!Только в тренажёре останови orders. При явной остановке `Restart=always` оставит службу выключенной.','Запроси http://shop.lab и найди номер ошибки в ответе.','!Прочитай последнюю строку /var/log/nginx/error.log. Найди адрес, с которым нет связи.'],
    ['Верни службу приёма заказов в работу.','Повтори запрос к магазину и проверь ответ.'],
    null,
    ['После обновления заказы на `http://shop.lab` снова пропали. Сверь ответ магазина, состояние `orders` и порт процесса. Порядок проверок выбираешь ты.'],
    ['Сравни правило в `/etc/nginx/conf.d/orders.conf` и настройку в `/etc/orders.env` с портом процесса. Покажи две нужные строки в любом порядке. Не выводи ключ оплаты.'],
    ['Верни заказы на `http://shop.lab`. В `/etc/orders.env` сохрани ключ, правило Nginx оставь прежним. Проверь магазин и автозапуск обеих служб.']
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
  m.lastGet=''
  if(ready)m.pid=pid
  m.process=ready?{port:m.loadedEnv?m.envPort:8000,key:!!m.loadedEnv}:null
}

// Предыдущие шаги дают исходную конфигурацию. Если ученик дополнительно
// проверил другой адрес, в журнале того же процесса остаётся его запрос.
function serverAt(lesson,state){
  const {id,steps}=lesson,env=id===3?settings:''
  const m={code:id===1?app:id===2&&state.step===0?archivedApp:appWithSettings,
    unitPath:file,loadedPath:id===1?'':file,unitEnv:env,loadedEnv:env,
    envName:env,envPort:8000,mode:600,manual:0,enabled:id!==1,nginx:id===3,phase:id===1?'inactive':'active',
    process:id===1?null:{port:8000,key:true},pid:71,valid:false,tested:false,target:0,lastGet:'',lastError:''}
  for(let i=0;i<=state.step;i++){
    const step=steps[i]
    if(step.setup?.pid||step.setup?.process)m.lastGet=''
    Object.assign(m,step.setup)
    if(i===state.step&&m.process&&isVisit(state.priorVisit))m.lastGet=visits[state.priorVisit]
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
        case 'curl http://shop.lab':
          if(m.target===m.process?.port)m.lastGet='/ HTTP/1.0'
          else if(!m.lastError)m.lastError=upstreamError('14:56:59',7)
          break
        case 'curl localhost:8000':
        case 'curl localhost:8000/pay':
          if(m.process?.port===8000)m.lastGet=(beat.cmd.endsWith('/pay')?'/pay':'/')+' HTTP/1.1'
          break
        case fixPort:m.envPort=8000;break
      }
    }
  }
  Object.assign(m,state.service)
  if(state.visit)m.lastGet=visits[state.visit]
  return m
}

// Дополнительное обращение к службе попадает в журнал даже без зачёта.
// В закладке только код последнего обращения, произвольные пути не сохраняем.
const visits={
  direct:'/ HTTP/1.1',directPay:'/pay HTTP/1.1',directSlash:'/pay/ HTTP/1.1',directOther:'/… HTTP/1.1',
  proxy:'/ HTTP/1.0',proxyPay:'/pay HTTP/1.0',proxySlash:'/pay/ HTTP/1.0',proxyOther:'/… HTTP/1.0'
}
const isVisit=move=>typeof move==='string'&&Object.hasOwn(visits,move)
function continueApp(lesson,previous,next){
  if(!previous.visit&&!previous.priorVisit)return next
  const before=serverAt(lesson,previous),after=serverAt(lesson,next)
  if(!before.process||!after.process||before.pid!==after.pid||before.lastGet===after.lastGet)return next
  const priorVisit=Object.keys(visits).find(key=>visits[key]===before.lastGet)
  return priorVisit?{...next,priorVisit}:next
}
function withVisit(s,visit){
  const moves=(s.moves||[]).filter(move=>!isVisit(move))
  if(visit)moves.push(visit)
  return {...s,visit,moves}
}

function requestTo(m,host,port,path){
  // В /etc/hosts имя shop.lab ведёт на 127.0.0.1. По порту приложения
  // запрос проходит мимо прокси, даже если в URL указано имя магазина.
  if(m.nginx&&port===80){
    if(host!=='shop.lab'||!m.target)return welcome
    if(m.target!==m.process?.port)return bad502
  }else if(port!==m.process?.port&&(!m.manual||port!==m.manual))
    return refused.replace('localhost',host).replace('8000',port)
  if(path==='/pay'&&m.code!==app)return port!==m.manual&&m.process?.key?paid:unpaid
  return ok
}

// Короткий вывод curl -i. При отказе соединения ответа HTTP ещё нет.
function withHeaders(body,nginx){
  if(body.startsWith('curl: (7)'))return body
  const status=body===bad502?'502 Bad Gateway':'200 OK'
  const server=nginx?'nginx/1.24.0 (Ubuntu)':'BaseHTTP/0.6 Python/3.12.3'
  return (nginx?'HTTP/1.1 ':'HTTP/1.0 ')+status+'\nServer: '+server+'\n\n'+body
}

function readServer(m,cmd){
  if(cmd==='cat '+file)return m.code
  const search=/^grep (-n )?(PAY_KEY|environ|PORT) \/opt\/orders\/app\.py$/.exec(cmd)
  if(search)return grepCode(m.code,search[2],!!search[1])
  if(cmd==='ls /etc/order*')return m.envName||"ls: cannot access '/etc/order*': No such file or directory"
  if(cmd==='cat '+note)return (m.unitEnv?unitWithSettings:unit).replace(file,m.unitPath)
  if(cmd==='grep EnvironmentFile '+note)return m.unitEnv?'EnvironmentFile='+m.unitEnv:''
  if(!m.nginx&&(cmd==='cat '+site||cmd==='grep proxy_pass '+site))return site+': No such file or directory'
  if(cmd==='cat '+site)return m.valid?proxy:brokenProxy
  if(cmd==='grep proxy_pass '+site)return readServer(m,'cat '+site).split('\n').find(line=>line.includes('proxy_pass'))
  if(cmd==='systemctl is-active orders')return m.phase
  if(cmd==='systemctl is-enabled orders')return m.enabled?'enabled':'disabled'
  if(m.nginx){
    if(cmd==='nginx -t')return m.valid?validProxy:invalidProxy
    if(/^tail (?:-n ?1|-1) \/var\/log\/nginx\/error\.log$/.test(cmd))return m.lastError
    if(cmd==='systemctl is-active nginx')return 'active'
    if(cmd==='systemctl status nginx')return '● nginx.service - A high performance web server and a reverse proxy server\n     Loaded: loaded (enabled)\n     Active: active (running)\n   Main PID: 131 (nginx)'
    if(cmd==='systemctl is-enabled nginx')return 'enabled'
    if(cmd===checkBoth)return (m.enabled?'enabled':'disabled')+'\nenabled'
  }
  if(cmd===readPort)cmd='grep PORT '+settings
  const read=/^(ls -l|cat|sudo -u www-data cat|grep PORT) (\/etc\/orders?\.env)$/.exec(cmd)
  if(!read)return
  const [,how,name]=read
  if(name!==m.envName)return name+': No such file or directory'
  if(how==='ls -l')return (m.mode===600?'-rw-------':'-rw-r--r--')+' 1 root root 31 Dec 29 14:56 '+name
  if(how==='sudo -u www-data cat'&&m.mode===600)return 'cat: '+name+': Permission denied'
  if(how==='grep PORT')return 'PORT='+m.envPort
  return envText.replace('8000',m.envPort)
}

// Короткий срез журнала по событиям урока. Переименование файла не
// отменяет сбой предыдущего запуска. У нового процесса уже свой PID.
function recentOrders(lesson,m,cmd){
  if(!cmd.startsWith('journalctl '))return
  const flags=cmd.replace(/ --no-pager(?= |$)/g,'').replace(/ --unit[ =]/,' -u ').replace(/ --lines[ =]/,' -n ')
  const matched=/^journalctl (?:-u ?orders(?:\.service)? -n ?([1-9]\d*)|-n ?([1-9]\d*) -u ?orders(?:\.service)?)$/.exec(flags)
  if(!matched)return
  const count=Number(matched[1]||matched[2])
  let lines
  if(m.phase==='activating'||m.phase==='failed')lines=lesson.steps[8].do[1].out.split('\n')
  else if(!m.process)lines=m.enabled?['systemd[1]: Stopped orders.service - Orders of the shop.']:['-- No entries --']
  else{
    const process='python3['+m.pid+']: '
    lines=['systemd[1]: Started orders.service - Orders of the shop.',process+'Жду запросы на порту '+m.process.port]
    if(m.lastGet)lines.push(process+'127.0.0.1 - - "GET '+m.lastGet+'" 200 -')
  }
  return lines.slice(-count).join('\n')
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
  const literal=from.replaceAll('\\.','.')
  if(want!==fixPath||path!==note||!/^[/\w.]+$/.test(literal)||!/^[/\w.]+$/.test(to))return false
  const original=readServer(m,'cat '+note)
  return original.split('\n').map(line=>parts[2]?line.replaceAll(literal,to):line.replace(literal,to)).join('\n')===unit
}

const pendingAction=(step,s)=>step.do?.find((_,i)=>!s.done.includes(i))

// В закладке только номера принятых действий и коды частей составных целей.
// Команды, введённые учеником, и содержимое файлов туда не попадают.
const partial={
  enable:'systemctl enable orders',start:'systemctl start orders',stop:'systemctl stop orders',
  restart:'systemctl restart orders',orders:'systemctl is-enabled orders',nginx:'systemctl is-enabled nginx'
}
// И при клике, и при восстановлении проверяем номер ответа по текущему заданию.
// В закладке нет готового зачёта, содержимого карточек или следующего ответа.
function appChoice(step,s,index){
  if(s.won||!Number.isInteger(index)||index<0)return s
  if(step.pick&&index<step.pick.length){
    const won=index===step.right
    return {...s,won,wrong:won?null:index,moves:[index]}
  }
  if(step.play==='order'){
    const n=s.placed||0
    if(index<n||!step.with.show.includes(index))return s
    const placed=index===n?n+1:n
    return {...s,placed,won:placed===step.with.lines.length,miss:index!==n,
      moves:(s.moves||[]).slice(0,n).concat(index)}
  }
  if(step.play==='sort'&&index<step.with.bins.length){
    const {items,bins}=step.with,queue=s.queue||items.map((_,i)=>i)
    const [current,...rest]=queue,bin=bins[index][0],right=items[current][1]===bin
    const next=right?rest:rest.concat(current),moves=(s.moves||[]).concat(index)
    let misses=right?0:(s.misses||0)+1
    // Полный круг ошибок не меняет очередь. Оставляем последнюю попытку с разбором.
    if(misses>queue.length){moves.splice(-misses,queue.length);misses=1}
    return {...s,queue:next,lastChoice:{right,bin,current},misses,moves,won:!next.length}
  }
  return s
}
function replayApp(lesson,initial,moves,match){
  const step=lesson.steps[initial.step]
  if(!step||!Array.isArray(moves)||moves.length>64)return initial
  const both=step.do?.findIndex(b=>b.cmd===checkBoth)
  let s=initial,carried=false
  for(const move of moves){
    if(!step.do){
      const next=appChoice(step,s,move)
      if(next===s)return initial
      s=next
      continue
    }
    if(isVisit(move)){
      const m=serverAt(lesson,s)
      if(s.won||!m.process||move.startsWith('proxy')&&m.process.port!==m.target)return initial
      s=withVisit(s,move)
      continue
    }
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
  let visit
  const record=entry=>({...visit?withVisit(state,visit):state,log:state.log.concat({cmd:raw,at:beat.at||'',...entry}).slice(-24)})
  const reject=out=>record({slip:true,out})
  const line=raw.trim().replace(/\s+/g,' ')
  if(/\bPAY_KEY\s*=/.test(line))return record({cmd:'[ввод скрыт]',slip:true,out:'Не вводи ключ оплаты в терминал. В уроке уже есть учебная заглушка. Для проверки достаточно ответа на /pay.'})
  if(/^sudo sudo(?: |$)/.test(line))return reject('Достаточно одного sudo. Убери повтор и проверь команду.')
  if(/[\r\n]/.test(raw.trim()))return reject('Вводи одну команду в одной строке. Посмотри на результат перед следующим действием.')
  if(/^(?:sudo )*ip (?:netns |-[nN] )/.test(line))
    return reject('Оба окна работают на одном сервере. Тренажёр переключит окно сам. Введи только команду для текущего окна.')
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
  const accepted=(next,move=next.done.at(-1))=>{
    // Зачтённый запрос и запуск нового процесса уже учитываются в serverAt.
    const replace=visit||/^systemctl (?:restart|start|stop|kill) /.test(cmd)
    if(replace)next=withVisit(next)
    return {...next,moves:(next.moves||[]).concat(move)}
  }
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
      cmd=word==='PORT'?readPort:'grep '+word+' '+name
      if(grep[1]&&(name!==settings||name===m.envName)&&(name!==site||m.nginx))shown=grepCode(readServer(m,'cat '+name),word)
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
    const url=/^curl ((?:(?:-[sSiI]+|--include|--head) )*)(['"]?)(?:http:\/\/)?(shop\.lab|localhost|127\.0\.0\.1)(?::(\d+))?(\/[^\s'"]*)?\2( *\| *grep title)?$/.exec(cmd)
    if(!url)return reject('Проверь имя, порт и путь. Здесь доступен один учебный адрес по HTTP.')
    const [,options,,host,number,path='/',filter]=url,port=Number(number||80)
    const flags=options.replaceAll('--include','i').replaceAll('--head','I')
    if(flags.includes('I'))return reject('Ключ -I задаёт запрос HEAD без тела ответа. Здесь нужен GET. Убери -I или используй строчную -i, чтобы увидеть и заголовки, и тело.')
    if(!port||port>65535)return reject('Укажи порт приложения от 1 до 65535.')
    if(host==='shop.lab'&&lesson.id!==3)return reject('Здесь приложение доступно на этом же сервере. Сверь адрес и порт.')
    out=requestTo(m,host,port,path)
    if(m.process&&(port===m.process.port||port===80&&host==='shop.lab'&&m.target===m.process.port))
      visit=(port===80?'proxy':'direct')+(path==='/'?'':path==='/pay'?'Pay':path==='/pay/'?'Slash':'Other')
    if(out.startsWith('curl: (7)')&&flags.includes('s')&&!flags.includes('S'))
      return reject('С ключом -s сообщение об ошибке скрыто. Повтори запрос без него или добавь -S.')
    if(flags.includes('i'))shown=withHeaders(out,m.nginx&&port===80)
    if(beat.out===refused&&host==='127.0.0.1'&&port===8000&&out.startsWith('curl: (7)')){
      shown=out
      out=refused
    }
    if(filter){
      shown=out.split('\n').filter(row=>row.includes('title')).join('\n')
      if(!shown)return reject('В ответе нет строки с title. Убери фильтр, чтобы увидеть сам ответ.')
    }
    if(path!=='/'&&path!=='/pay')return reject((shown??out)+'\nПуть проверяется целиком.'+(lesson.id===2?' Только точный /pay показывает состояние оплаты.':' Сверь путь с заданием.'))
    if(beat.cmd===checkVisit&&visit==='proxy')return record({out:shown??out,note:true})
    cmd='curl '+(host==='shop.lab'?'http://shop.lab'+(port===80?'':':'+port):'localhost:'+port)+(path==='/'?'':path)
    if(cmd==='curl http://shop.lab'&&!m.target){
      cmd+=' | grep title'
      shown??=out
      out=welcomeTitle
    }
  }
  if(/^ss(?: -[lntp]+)+$/.test(cmd)&&['l','n','t','p'].every(flag=>cmd.includes(flag))){
    cmd='ss -tlnp'
    out=listeners(m.process?.port,m.pid,m.nginx,m.manual)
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
  const observation=out??readServer(m,hit?beat.cmd:cmd)??
    (!hit&&!beat.cmd.startsWith('journalctl ')?recentOrders(lesson,m,cmd):undefined)
  if(hit){
    if(beat.cmd===checkVisit&&state.visit){
      const line=recentOrders(lesson,m,checkVisit)
      if(state.visit!=='proxy')return reject(line+'\nПоследний запрос изменился. Открой главную страницу http://shop.lab через Nginx и снова посмотри журнал.')
      shown=line
    }
    if(beat.cmd===enableNow&&m.enabled)shown=''
    if(beat.cmd==='systemctl status orders'&&m.lastGet)
      shown=beat.out.replace('"GET / HTTP/1.1"','"GET '+m.lastGet+'"')
    if(observation!==undefined&&observation!==beat.out)
      return reject(observation+'\nРезультат отличается от ожидаемого. Проверь файл и состояние службы.')
    const entry=next.log.at(-1)
    return accepted({...next,service:beat.cmd===enableNow?undefined:state.service,
      log:next.log.slice(0,-1).concat({...entry,cmd:raw,out:shown??observation??entry.out})})
  }
  if(observation!==undefined){
    if(m.nginx&&cmd.startsWith('curl ')&&out===ok&&/:\d+$/.test(cmd))
      return reject((shown??out)+'\nЭто ответ приложения напрямую. Проверь магазин через Nginx по имени сайта на порту 80.')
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
    (m.process?' (running)\n   Main PID: '+m.pid+' (python3)':active==='activating'?' (auto-restart)':'')
}

function appScheme(lesson,s){
  const m=serverAt(lesson,s),{nodes,links}=lesson.scheme
  if(lesson.id===2&&m.manual)return {
    nodes:[{id:'app',name:'Служба orders',ns:'порт '+m.process.port},
      {id:'manual',name:'Временный процесс',ns:'порт '+m.manual}],
    links:[{a:'app',b:'manual',at:Infinity}]
  }
  const port=m.manual||m.process?.port
  const inspected=lesson.id!==3||(s.step!==0||s.done.includes(1))&&(s.step!==9||s.done.includes(2))
  const labels={
    conf:lesson.id===2&&s.step===8&&!s.done.includes(2)?'имя ?':
      m.envName?m.envName.split('/').at(-1)+(s.step>4||s.done.length?' · '+m.mode:''):'файла нет',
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
  if(beat?.cmd===checkVisit&&s.visit&&s.visit!=='proxy')
    return {cmd:'curl http://shop.lab',goal:'Последний запрос в журнале изменился. Снова открой главную страницу `http://shop.lab` через Nginx.',
      hint:'Обратись к имени магазина по HTTP без номера порта приложения.'}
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
  lesson.choose=(s,index)=>appChoice(lesson.steps[s.step],s,index)
  lesson.run=(s,raw,match)=>appCommand(lesson,s,raw,match)
  lesson.advance=(s,next)=>continueApp(lesson,s,next)
  lesson.replay=(s,moves,match,priorVisit)=>replayApp(lesson,isVisit(priorVisit)?{...s,priorVisit}:s,moves,match)
  lesson.schemeAt=s=>appScheme(lesson,s)
}
