// «Своё приложение на сервере»: three lessons for people who write code.
// One small Python program goes all the way: a systemd service, settings and
// secrets outside the code, Nginx in front of it.
// The output was recorded on Ubuntu 24.04 with systemd and Nginx.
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

export const lessons=[
{id:1,title:'Приложение, которое не падает',minutes:20,layer:[],
 goal:'Отдашь своё приложение системе. Она запустит его после перезагрузки и поднимет после сбоя.',
 request:'Программист сделал приём заказов и запустил его вечером. Утром заказов ноль: он закрыл ноутбук, и всё остановилось. Так будет каждую ночь?',
 scheme:{nodes:[{id:'user',name:'Покупатель',ns:'curl'},{id:'app',name:'Приложение',ns:'порт 8000',at:1}],links:[{a:'user',b:'app',at:1,ok:2,bad:[3,6,9,11]}]},
 steps:[
  {title:'Программа, которая ждёт',say:'Это приём заказов, десять строк на Python. Программа открывает порт и ждёт. На любой запрос отвечает одной фразой. У тебя может быть Flask, Django или Node. Для сервера разницы нет: это программа, которая сама не заканчивается.\n\nВ тренажёре ты работаешь от имени root. На своём сервере перед командами, которые что-то меняют, пиши `sudo`.',
   terms:[['Порт','номер окошка, по которому обращаются к программе'],['`127.0.0.1`','адрес «этот же компьютер». Из интернета по нему не попасть'],['root','главный пользователь Linux, ему можно всё. `sudo` выполняет одну команду с его правами']],
   do:[{cmd:'cat '+file,out:app}],
   after:'Самое важное в последней строке: адрес `127.0.0.1` и порт `8000`. По ним мы и постучимся.'},
  {title:'Запусти руками',say:'У тебя открыты два окна терминала, оба подключены к одному серверу. В первом запусти приложение: оно займёт окно и будет ждать. Во втором обратись к нему, как это сделал бы браузер.',
   do:[{at:one,cmd:'python3 '+file,out:'Жду запросы на порту 8000'},{at:two,cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Отвечает. Программист вчера увидел то же самое и пошёл домой.'},
  {title:'Ноутбук закрыли',say:'Рабочий день кончился, программист закрыл первое окно. Обратись к приложению ещё раз.',
   do:[{at:two,cmd:'curl localhost:8000',out:refused,trip:'user !'}],
   after:'Отвечать некому. Программа жила внутри окна. Окно закрылось, и система завершила программу вместе с ним.'},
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
  {title:'Включи службу',say:'Новую записку systemd сам не заметит, поэтому попроси его перечитать файлы. Потом включи службу. `enable` ставит её в автозапуск, а `--now` добавляет: и запусти прямо сейчас.',
   do:[{cmd:'systemctl daemon-reload'},
    {cmd:'systemctl enable --now orders',alters:true,out:'Created symlink /etc/systemd/system/multi-user.target.wants/orders.service → /etc/systemd/system/orders.service.'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user'},
    {cmd:'systemctl status orders',out:running(970,'14:56:12','1s','20ms','Dec 29 14:56:12 linux-01 systemd[1]: Started orders.service - Orders of the shop.\nDec 29 14:56:12 linux-01 python3[970]: Жду запросы на порту 8000\nDec 29 14:56:13 linux-01 python3[970]: 127.0.0.1 - - [29/Dec/2026 14:56:13] "GET / HTTP/1.1" 200 -')}],
   after:'Найди в ответе два слова. `enabled` значит: включится вместе с сервером. `active (running)` значит: программа запущена. Это разные вещи, и одно без другого встречается часто. А отвечает ли программа, показывает только `curl`.'},
  {title:'Сломай нарочно',say:'Проверим обещание `Restart=always`. Убей приложение, как это сделала бы нехватка памяти. Подожди пару секунд и обратись к нему снова.',
   do:[{cmd:'systemctl kill -s KILL orders'},
    {cmd:'curl localhost:8000',out:ok,trip:'user app user'},
    {cmd:'systemctl status orders',out:running(978,'14:56:15','880ms','41ms','Dec 29 14:56:15 linux-01 systemd[1]: orders.service: Scheduled restart job, restart counter is at 1.\nDec 29 14:56:15 linux-01 systemd[1]: Started orders.service - Orders of the shop.\nDec 29 14:56:15 linux-01 python3[978]: Жду запросы на порту 8000\nDec 29 14:56:16 linux-01 python3[978]: 127.0.0.1 - - [29/Dec/2026 14:56:16] "GET / HTTP/1.1" 200 -')}],
   after:'Номер процесса, `Main PID`, был 970, а стал 978. Значит, это новый запуск. Systemd поднял приложение раньше, чем кто-нибудь успел взять телефон.'},
  {title:'Сервер перезагрузили',say:'Ночью Аслан обновил систему и перезагрузил сервер. После этого никто не входил и ничего не запускал. Проверь заказы.',
   do:[{cmd:'systemctl is-active orders',out:'active'},{cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Приложение поднялось вместе с сервером, потому что служба `enabled`. Проверь перезагрузку днём, пока все на месте. Иначе её проверит ночное обновление.'},
  {title:'Чужая правка',say:'Коллега навёл порядок в записке, и заказы пропали. Не гадай. Сначала спроси, жива ли служба. Потом спроси, что она сказала перед остановкой.',
   do:[{cmd:'systemctl status orders',out:`● orders.service - Orders of the shop
     Loaded: loaded (/etc/systemd/system/orders.service; enabled; preset: enabled)
     Active: activating (auto-restart) (Result: exit-code) since Tue 2026-12-29 14:56:16 UTC; 1s ago
    Process: 1000 ExecStart=/usr/bin/python3 /opt/order/app.py (code=exited, status=2)
   Main PID: 1000 (code=exited, status=2)
        CPU: 10ms

Dec 29 14:56:16 linux-01 systemd[1]: orders.service: Failed with result 'exit-code'.`},
    {cmd:'journalctl -u orders -n 3',out:`Dec 29 14:56:16 linux-01 python3[1000]: /usr/bin/python3: can't open file '/opt/order/app.py': [Errno 2] No such file or directory
Dec 29 14:56:16 linux-01 systemd[1]: orders.service: Main process exited, code=exited, status=2/INVALIDARGUMENT
Dec 29 14:56:16 linux-01 systemd[1]: orders.service: Failed with result 'exit-code'.`}],
   after:'Слово `activating (auto-restart)` обманчиво. Это не «почти запустилась», а «падает, и её снова поднимают, по кругу». Причину ищи в журнале.'},
  {title:'Прочитай причину',say:'В журнале одна строка от самого Python: `can\'t open file \'/opt/order/app.py\'`. Остальные строки пишет systemd, они только сообщают, что программа вышла.',
   ask:'Что сломал коллега?',pick:['Код приложения','Путь к приложению в записке','Порт 8000'],right:1,no:'Вспомни, какой файл мы читали в начале урока, и сравни его путь с этим.',
   after:'Приложение лежит в `/opt/orders`, а в записке потерялась буква `s`. Код здесь ни при чём: до него дело не дошло.'},
  {title:'Подними по памяти',recall:true,say:'Букву в записке Аслан уже вернул. Но служба всё равно падает: systemd помнит старую записку. Сделай то, что нужно после любой правки unit-файла: пусть systemd перечитает файлы, а служба запустится заново. Перезапуск — это `systemctl restart` и имя службы. Потом проверь заказы.',
   do:[{cmd:'systemctl daemon-reload'},{cmd:'systemctl restart orders'},{cmd:'curl localhost:8000',out:ok,trip:'user app user'}],
   after:'Заказы снова идут. Если забудешь `daemon-reload`, `systemctl` предупредит словами `changed on disk`. Эту строку легко проглядеть, а служба тем временем работает по старой записке.'}],
 can:['Запустить приложение как службу','Проверить, поднимется ли оно после сбоя и перезагрузки','По журналу понять, почему служба не стартует'],
 free:'Ты закрываешь ноутбук, и приложение работает дальше. За ним следит система.',
 book:[['useradd --system orders','завести приложению своего пользователя, один раз'],['systemctl daemon-reload','после каждой правки unit-файла'],['systemctl enable --now orders','запустить сейчас и включать вместе с сервером'],['systemctl status orders','`active` работает сейчас, `enabled` включится сам, `auto-restart` падает по кругу'],['journalctl -u orders -n 20','что служба написала перед остановкой'],['systemctl restart orders','перезапустить'],['systemctl reset-failed orders','если в журнале `start-limit-hit`: служба падала слишком часто, и systemd перестал её поднимать. Исправь причину, выполни эту команду и запусти снова']],
 home:{task:'Подними это приложение на своём сервере. Подойдёт `linux-01` из DAYMAYR Lab или любой сервер с Ubuntu 24.04.',
  first:'sudo mkdir -p /opt/orders\nsudo useradd --system orders',
  files:[[file,app],[note,unit]],
  then:'Теперь включи службу. Если приложение ещё работает в другом окне, сначала останови его там клавишами Ctrl+C, иначе порт будет занят. Если `status` открылся на весь экран, выйди клавишей `q`.',
  run:'sudo systemctl daemon-reload\nsudo systemctl enable --now orders\nsystemctl status orders',
  show:'Перезагрузи сервер командой `sudo reboot`, войди снова и сразу набери `curl localhost:8000`. Приложение ответит, хотя его никто не запускал.',
  mine:'Получилось? Возьми своё приложение. Положи его в `/opt`, а не в домашнюю папку: туда пользователь `orders` не войдёт. В `ExecStart=` укажи программу целиком. Так выглядит раздел для Flask, у которого библиотеки лежат в папке `venv`. Для Node строка будет `ExecStart=/usr/bin/node /opt/myapp/server.js`.',
  sample:'[Service]\nUser=orders\nWorkingDirectory=/opt/myapp\nExecStart=/opt/myapp/venv/bin/gunicorn --bind 127.0.0.1:8000 app:app\nRestart=always\nRestartSec=2'}},

{id:2,title:'Секреты и настройки отдельно от кода',minutes:20,layer:[],
 goal:'Уберёшь пароли из кода, закроешь их от чужих глаз и передашь приложению.',
 request:'Программист прислал мне архив с кодом, чтобы другой мастер посмотрел. А внутри ключ от оплаты! Это же как отдать ключ от кассы вместе с чертежом магазина?',
 scheme:{nodes:[{id:'conf',name:'Файл настроек',ns:'orders.env',at:4},{id:'app',name:'Приложение',ns:'порт 8000'}],links:[{a:'conf',b:'app',at:6,ok:8,bad:[9,10]}]},
 steps:[
  {title:'Ключ лежит в коде',say:'Приложение научилось принимать оплату. Для этого ему нужен секретный ключ от платёжного сервиса. Найди, где он лежит.',
   do:[{cmd:'grep -n PAY_KEY '+file,out:'5:PAY_KEY = "pay-7c1f2e90"\n11:            text = "Оплата включена\\n" if PAY_KEY else "Нет ключа оплаты\\n"'}],
   after:'Пятая строка. Этот ключ видит каждый, кому попал код: вся команда, подрядчик, другой мастер, которому Амина чуть не переслала архив.'},
  {title:'Стереть и забыть?',say:'Программист стёр ключ из файла и сделал новый коммит в Git. Говорит: «Всё, убрал».',
   ask:'Ключ теперь в безопасности?',pick:['Да, в коде его больше нет','Нет, он остался в старых коммитах'],right:1,no:'Вспомни, зачем вообще нужен Git: он хранит всё, что было раньше.',
   after:'Старый коммит откроет любой, у кого есть репозиторий. Ключ уже считается чужим, его меняют на новый.'},
  {title:'Настройка приходит снаружи',say:'Хороший код не хранит ключи, а спрашивает их при запуске. Для этого есть переменные окружения: пары «имя и значение», которые программа получает на старте. Аслан поправил код и перезапустил службу. Посмотри на две главные строки, а потом запусти то же приложение на другом порту, не трогая код.',
   terms:[['Переменная окружения','имя и значение, которые программе передают при запуске, например `PORT=9000`']],
   do:[{cmd:'grep -n environ '+file,out:'4:PORT = int(os.environ.get("PORT", 8000))\n5:PAY_KEY = os.environ.get("PAY_KEY")'},
    {at:one,cmd:'PORT=9000 python3 '+file,out:'Жду запросы на порту 9000'},{at:two,cmd:'curl localhost:9000',out:ok}],
   after:'Код не тронули, а порт другой. На ноутбуке программиста будет 9000, на сервере 8000, и править файл ради этого не нужно.'},
  {title:'Что куда положить',say:'Простая проверка: можно ли показать это чужому человеку? И одинаково ли это на ноутбуке и на сервере? Если на оба вопроса «да», перед тобой код. Если хоть раз «нет» — настройка.',
   play:'sort',with:{ask:'Куда это?',back:'Вернёмся к этому в конце.',bins:[['code','В код','одинаково везде, можно показать'],['env','В настройки','секрет или своё на каждом сервере']],items:[
     ['Пароль от базы данных','env','С ним любой прочитает заказы.'],
     ['Текст «Заказы принимаем»','code','Он одинаков везде, и это не секрет.'],
     ['Адрес базы данных','env','На ноутбуке база одна, на сервере другая.'],
     ['Как считать скидку','code','Скидка считается одинаково на любом сервере, и покупатель видит её в чеке.'],
     ['Ключ от оплаты','env','Этим ключом можно списывать деньги.']]},
   after:'Теперь архив с кодом Амина может отправить другому мастеру. Файл с настройками останется на сервере.'},
  {title:'Файл для секретов',say:'Аслан получил новый ключ и положил его в отдельный файл, подальше от кода. Посмотри на права. А потом попробуй прочитать файл от имени `www-data`: под ним работает веб-сервер Nginx из следующего урока, и ключ от оплаты ему ни к чему.',
   do:[{cmd:'ls -l '+settings,out:'-rw-r--r-- 1 root root 31 Dec 29 14:56 /etc/orders.env'},{cmd:'sudo -u www-data cat '+settings,out:'PORT=8000\nPAY_KEY=pay-3b9d51aa'},
    {cmd:'chmod 600 '+settings},{cmd:'sudo -u www-data cat '+settings,out:'cat: /etc/orders.env: Permission denied'}],
   after:'`rw-r--r--` — это три тройки: владелец, его группа, все остальные. `r` — читать, `w` — писать. Последняя тройка пускала читать всех. В `600` цифры о тех же троих: `6` — читать и писать, `0` — ничего. Теперь файл открыт только владельцу, а это root.'},
  {title:'А как же приложение?',say:'Приложение работает от имени `orders`. Файл оно тоже не откроет.',
   ask:'Как ключ попадёт в приложение?',pick:['Придётся вернуть права всем','Файл прочитает systemd и передаст приложению готовые переменные','Приложению надо дать права root'],right:1,no:'Кто запускает приложение? У него прав хватает на любой файл.',
   after:'Systemd работает от имени root. Он читает файл, кладёт пары в окружение и только потом запускает приложение от имени `orders`.'},
  {title:'Отдай файл службе',say:'В записке для systemd появилась новая строка, `EnvironmentFile=`. Найди её. Попроси systemd перечитать записку и спроси приложение про оплату.',
   do:[{cmd:'grep EnvironmentFile '+note,out:'EnvironmentFile=/etc/orders.env'},{cmd:'systemctl daemon-reload'},{cmd:'curl localhost:8000/pay',out:'Нет ключа оплаты'}],
   after:'Записка верная, файл на месте, а ключа приложение не видит. Подумай, когда оно в последний раз запускалось.'},
  {title:'Чего не хватило',recall:true,say:'Переменные программа получает один раз, на старте. Наше приложение запустили ещё до появления файла, вот оно и живёт со старыми настройками. Сделай одно действие со службой и спроси про оплату снова.',
   do:[{cmd:'systemctl restart orders'},{cmd:'curl localhost:8000/pay',out:'Оплата включена'}],
   after:'После перезапуска программа прочитала новые переменные. Сам ключ она не показывает никому, только говорит, есть он или нет.'},
  {title:'Служба не стартует',say:'Коллега что-то переименовал в папке `/etc`. Перезапусти службу и найди причину поломки.',
   do:[{cmd:'systemctl restart orders',alters:true,out:'Job for orders.service failed because of unavailable resources or another system error.\nSee "systemctl status orders.service" and "journalctl -xeu orders.service" for details.'},
    {cmd:'journalctl -u orders -n 4',out:`Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed to load environment files: No such file or directory
Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed to spawn 'start' task: No such file or directory
Dec 29 14:56:53 linux-01 systemd[1]: orders.service: Failed with result 'resources'.
Dec 29 14:56:53 linux-01 systemd[1]: Failed to start orders.service - Orders of the shop.`},{cmd:'ls /etc/order*',out:'/etc/order.env'}],
   after:'`Failed to load environment files`: systemd не нашёл файл настроек и запускать не стал. Имени он не назвал, зато его видно в папке. И хорошо, что не запустил: работай приложение без ключа, Амина узнала бы об этом вечером, по пустой кассе.'},
  {title:'Верни имя',recall:true,say:'Файл называется `/etc/order.env`, а в записке — `/etc/orders.env`. Переименуй его обратно командой `mv`: сначала старое имя, потом новое. Перезапусти службу и проверь оплату.',
   do:[{cmd:'mv /etc/order.env '+settings},{cmd:'systemctl restart orders'},{cmd:'curl localhost:8000/pay',out:'Оплата включена'}],
   after:'Оплата снова включена. `daemon-reload` здесь не понадобился: записку мы не трогали, поменялось только имя файла рядом.'},
  {title:'Ключ утёк. По порядку',say:'Старый ключ побывал в архиве, его надо заменить. Магазин работает, оплату надолго прерывать нельзя. Собери правильный порядок.',
   play:'order',with:{sides:['Ты','Сервис оплаты'],lines:[['>','Новый ключ','Прошу выдать второй'],['=','Новый ключ лежит в файле настроек'],['=','Служба перезапущена'],['=','Пробная оплата прошла'],['>','Старый ключ','Теперь отключите его']],show:[3,0,4,1,2],
     no:['Пока нового ключа нет, менять не на что.','Новый ключ есть, но приложение о нём не знает.','Файл новый, а программа живёт со старыми настройками.','Прежде чем отключать старый ключ, убедись, что новый работает.','Осталось сделать украденный ключ бесполезным.']},
   after:'Так оплата прервётся только на секунду перезапуска. Пробная оплата нужна: наше «Оплата включена» говорит лишь, что ключ есть, а подходит ли он, не знает. И одно исключение: если ключом уже пользуется вор, отключай старый сразу.'}],
 can:['Отличить настройку от кода','Передать приложению секрет так, чтобы его не прочитали другие','Заменить утёкший ключ почти без перерыва в работе'],
 free:'Код можно отдать другому мастеру: ключ от оплаты лежит в файле, который читает только root.',
 book:[['EnvironmentFile=/etc/orders.env','строка в разделе [Service]: откуда взять переменные'],['chmod 600 /etc/orders.env','файл читает только владелец'],['systemctl daemon-reload','если менялась сама записка, и до перезапуска'],['systemctl restart orders','после каждой правки настроек']],
 home:{task:'Продолжи с приложением из первого урока: замени код и записку, положи настройки в отдельный файл. Ключ ниже учебный. В файле настроек пиши просто: имя, знак `=`, значение. Без пробелов вокруг `=` и без слова `export`.',
  first:'sudo install -m 600 /dev/null /etc/orders.env',
  files:[[file,appWithSettings],[note,unitWithSettings],[settings,'PORT=8000\nPAY_KEY=pay-3b9d51aa']],
  then:'Первая команда создала пустой закрытый файл, поэтому ключ ни секунды не лежал открытым. Осталось применить новое:',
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
    {cmd:'ss -tlnp',out:`State   Recv-Q  Send-Q   Local Address:Port    Peer Address:Port  Process
LISTEN  0       5            127.0.0.1:8000         0.0.0.0:*      users:(("python3",pid=71,fd=3))
LISTEN  0       511            0.0.0.0:80           0.0.0.0:*      users:(("nginx",pid=132,fd=5),("nginx",pid=131,fd=5))
LISTEN  0       511               [::]:80              [::]:*      users:(("nginx",pid=132,fd=6),("nginx",pid=131,fd=6))`}],
   after:'Смотри на столбец Local Address. Приложение ждёт на `127.0.0.1:8000`, то есть слышит только свой сервер. Nginx ждёт на `0.0.0.0:80`, то есть слышит всех. Строка с `[::]` о том же, только для новых длинных адресов, IPv6. Покупатель попал к Nginx, а тот про приложение не знает.'},
  {title:'Зачем нужен посредник',say:'Можно было бы открыть всему миру и порт приложения. Но так почти никто не делает: впереди ставят Nginx, а приложение прячут за ним.',
   ask:'Что Nginx берёт на себя?',pick:['Перезапускает приложение, если оно упало','Держит HTTPS и медленные соединения','Хранит пароли и ключи приложения'],right:1,no:'Упавшее приложение поднимает systemd, а ключи лежат в файле настроек. Что осталось?',
   after:'Nginx стоит в дверях: встречает, проверяет и передаёт внутрь. Приложение занято только заказами. Такой посредник называется обратный прокси. HTTPS у нас пока не включён, это отдельная настройка.'},
  {title:'Правило для Nginx',say:'Аслан написал правило: кто пришёл на `shop.lab`, того передавай приложению. Прочитай файл и проверь его, прежде чем включать.',
   terms:[['`server_name`','для какого имени сайта это правило'],['`proxy_pass`','кому передать запрос']],
   do:[{cmd:'cat '+site,out:proxy.replace('8000;','8000')},{cmd:'nginx -t',out:'2026/12/29 14:56:58 [emerg] 1200#1200: invalid number of arguments in "proxy_pass" directive in /etc/nginx/conf.d/orders.conf:7\nnginx: configuration file /etc/nginx/nginx.conf test failed'}],
   after:'Проверка не прошла, но сайт жив. Nginx работает по старым правилам, пока ему не велят перечитать новые. Но бросать файл с ошибкой нельзя: после перезагрузки сервера Nginx с ним не запустится.'},
  {title:'Найди опечатку',say:'Nginx пишет: неверное число аргументов у `proxy_pass`, файл `orders.conf`, строка 7. Сама `proxy_pass` стоит в шестой строке. Сравни её с соседними.',
   ask:'Чего в ней не хватает?',pick:['Точки с запятой в конце','Буквы s в слове http','Имени сайта'],right:0,no:'Посмотри, чем заканчиваются строки `listen` и `server_name`.',
   after:'Без `;` Nginx решил, что строка продолжается, и споткнулся уже на седьмой. Показали на седьмую, а чинить пришлось шестую. Так бывает со всеми пропущенными `;` и скобками: смотри строкой выше.'},
  {title:'Включи правило',say:'Точка с запятой на месте. Проверь файл ещё раз, попроси Nginx перечитать правила и открой сайт.',
   do:[{cmd:'nginx -t',out:'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'},{cmd:'systemctl reload nginx'},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'}],
   after:'Амина видит свои заказы. `reload` меняет правила на ходу, и покупатели ничего не замечают. А опечатку `nginx -t` поймал раньше, чем её увидел кто-то из них.'},
  {title:'Кто к нам пришёл?',say:'Приложение записывает каждое обращение. Посмотри на последнее.',
   do:[{cmd:'journalctl -u orders -n 1',out:'Dec 29 14:56:59 linux-01 python3[1168]: 127.0.0.1 - - [29/Dec/2026 14:56:59] "GET / HTTP/1.0" 200 -'}],
   after:'Для приложения любой покупатель теперь `127.0.0.1`: с ним говорит только Nginx. Настоящий адрес Nginx передаёт в заголовке `X-Real-IP`, это восьмая строка правила. Если приложению нужен адрес покупателя, научи его читать этот заголовок.'},
  {title:'Устрой ошибку 502',say:'Останови приложение и посмотри, что увидит покупатель. А потом прочитай, что об этом написал Nginx.',
   do:[{cmd:'systemctl stop orders'},{cmd:'curl http://shop.lab',out:bad502,trip:'user nginx !'},
    {cmd:'tail -n 1 /var/log/nginx/error.log',out:'2026/12/29 14:56:59 [error] 1210#1210: *7 connect() failed (111: Connection refused) while connecting to upstream, client: 127.0.0.1, server: shop.lab, request: "GET / HTTP/1.1", upstream: "http://127.0.0.1:8000/", host: "shop.lab"'}],
   after:'`Connection refused` и `upstream`: Nginx постучался к приложению, а там никого. Словом upstream он называет того, кто стоит за ним. Значит, Nginx работает, но до приложения не достучался. Проверь два места: жива ли служба и тот ли порт в `proxy_pass`.'},
  {title:'Подними по памяти',recall:true,say:'Запусти службу и проверь сайт глазами покупателя.',
   do:[{cmd:'systemctl start orders'},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'}],
   after:'Nginx мы не перезапускали: он сам попробовал снова при следующем запросе и нашёл приложение на месте.'},
  {title:'Какая ошибка о чём',say:'Покупатель видит три цифры. Ты по ним понимаешь, куда идти. Разложи причины.',
   play:'sort',with:{ask:'Какая это ошибка?',back:'Вернёмся к этому в конце.',bins:[['500','500','приложение ответило: у меня ошибка'],['502','502','нормального ответа от приложения нет'],['504','504','приложение думало слишком долго']],items:[
     ['Служба остановлена','502','Стучаться не к кому.'],
     ['Ошибка в коде: деление на ноль','500','Приложение живо и само признаётся в ошибке. Ищи в его журнале.'],
     ['Приложение думает две минуты и молчит','504','Обычно Nginx ждёт минуту и перестаёт.'],
     ['Nginx стучится не в тот порт','502','Приложение живо, но в том порту никого нет.']]},
   after:'При 500 открывай журнал приложения. При 502 смотри службу и порт. При 504 ищи, чего приложение так долго ждёт: чаще всего это база.'},
  {title:'Снова 502, но служба жива',recall:true,say:'Амина пишет: «Опять эта ошибка!» Пройди по цепочке. Открой сайт. Спроси у systemd одним словом, работает ли служба. Потом посмотри, кто на каком порту ждёт.',
   do:[{cmd:'curl http://shop.lab',out:bad502,trip:'user nginx !'},{cmd:'systemctl is-active orders',out:'active'},
    {cmd:'ss -tlnp',out:`State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process
LISTEN  0       5            127.0.0.1:8001        0.0.0.0:*      users:(("python3",pid=143,fd=3))
LISTEN  0       511            0.0.0.0:80          0.0.0.0:*      users:(("nginx",pid=132,fd=5),("nginx",pid=131,fd=5))
LISTEN  0       511               [::]:80             [::]:*      users:(("nginx",pid=132,fd=6),("nginx",pid=131,fd=6))`}],
   after:'Служба жива, Nginx жив. Сравни порт в этой таблице с портом в правиле Nginx.'},
  {title:'Кто виноват',say:'Nginx стучится в 8000, а приложение ждёт на 8001. Код никто не менял.',
   ask:'Откуда приложение взяло порт 8001?',pick:['Из файла настроек','Из правила Nginx','Из журнала'],right:0,no:'Вспомни прошлый урок: откуда приложение узнаёт свой порт?',
   after:'Кто-то поменял `PORT` и перезапустил службу. Сразу скажет об этом журнал: «Жду запросы на порту 8001».'},
  {title:'Почини до конца',say:'Верни порт в файле настроек. Команда `sed` заменит в нём строку, хотя дома удобнее открыть файл в `nano`. Перезапусти службу, проверь сайт и убедись, что после перезагрузки всё поднимется само.',
   do:[{cmd:"sed -i 's/^PORT=.*/PORT=8000/' "+settings},{cmd:'systemctl restart orders'},{cmd:'curl http://shop.lab',out:ok,trip:'user nginx app nginx user'},{cmd:'systemctl is-enabled orders nginx',out:'enabled\nenabled'}],
   after:'Заказы идут, и после перезагрузки обе службы встанут сами. Осталось узнать, кто менял `PORT` и зачем.'}],
 can:['Поставить Nginx перед любым своим приложением','Отличить 500, 502 и 504 и сразу знать, куда смотреть','Найти поломку, даже когда служба пишет «всё работает»'],
 free:'Сайт показал 502, а ты проверяешь службу, сравниваешь порты и чинишь.',
 book:[['nginx -t','проверить правила, всегда перед `reload`'],['systemctl reload nginx','перечитать правила без остановки'],['tail -n 20 /var/log/nginx/error.log','что Nginx думает о приложении'],['ss -tlnp','кто на каком порту ждёт'],['500','ошибка внутри приложения, читай его журнал'],['502','приложение не отвечает: служба или порт'],['504','приложение отвечает слишком долго']],
 home:{task:'Открой через Nginx приложение из первых двух уроков. Последняя команда записывает имя `shop.lab` в справочник самого сервера, поэтому домен покупать не нужно.',
  first:'sudo apt update\nsudo apt install -y nginx curl\necho "127.0.0.1 shop.lab" | sudo tee -a /etc/hosts',
  files:[[site,proxy]],
  then:'Проверь правило и только потом включай. Если вместо заказов видишь «Welcome to nginx!», проверь, что набираешь именно `shop.lab`, а не адрес числами.',
  run:'sudo nginx -t\nsudo systemctl reload nginx\ncurl http://shop.lab',
  show:'`curl http://shop.lab` отвечает «Заказы принимаем». Выполни `sudo reboot`, войди снова и повтори: ответ тот же, хотя никто ничего не запускал.',
  mine:'Пока сайт виден только на самом сервере. Чтобы его открыли покупатели, нужны домен, открытые порты 80 и 443 и HTTPS. Без HTTPS оплату не принимают. Как это делают, видно в уроке 49.'}}
]
export const place=id=>lessons.findIndex(l=>l.id===id)+1
