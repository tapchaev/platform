const {vm,work,guide,network,sources,notes,tunnel}=data
const $=s=>document.querySelector(s),pad=n=>String(n).padStart(2,'0')
const answers=[
'Выполни tree -a ~/daymayr_store. Если tree ещё не установлен, выведи пути через find ~/daymayr_store.',
'Выполни cmp для оригинала и копии. При совпадении байтов команда завершится с кодом 0.',
'Имена, начинающиеся с точки, обычно скрыты. Проверь ls -la или tree -a.',
'Жёсткая ссылка продолжит открывать те же данные. Символьная перестанет работать, если её целевой путь исчезнет.',
'locate ищет в индексе, который мог устареть. Для проверки используй find и обнови индекс.',
'Оставь текущую сессию открытой, войди как junior в другую консоль и проверь sudo -l.',
'Выполни id timur.a и найди interns в списке групп. Для уже открытого сеанса может понадобиться новый вход.',
'Для backup.sh нужны владелец, группа web-team и режим 770. Для settings.php задай владельца lena и режим 600.',
'SGID задаёт наследование группы каталога, а umask ограничивает права новых файлов и папок.',
'Открой отдельный сеанс стажёра или запусти проверку через sudo -u с его логином. Проверь и допустимое действие, и ожидаемый отказ.',
'Проверь пакет через dpkg -s lighttpd и состояние процесса через systemctl is-active lighttpd.',
'Проверь адрес и порт через ss -ltn, затем локальный HTTP, второй адаптер и правила доступа со стороны ноутбука.',
'Выполни systemctl is-active learning.service и systemctl is-enabled learning.service. Затем проверь результат после перезагрузки.',
'Проверка синтаксиса не выбирает сайт. Сверь listen, server_name, root и фактический заголовок Host запроса.',
'Используй tar -tzf с именем файла .tar.gz. Ключ t выводит список.',
'Сначала отфильтруй строки по пути документа. В обычном combined-формате IP клиента находится в первом поле.',
'Сравни количество строк grep -c ERROR в исходнике и отчёте. Затем сверь сами строки, чтобы исключить дубли.',
'Укажи сервер явно, например dig @192.168.56.53 portal.game.test. Проверь адрес в ответе и флаг aa авторитетной зоны.',
'Проверь статус публикации, видимость и ссылку в приватном окне без учётной записи автора.',
'Проверь маршрут к IP через ip route get и доступ по адресу. Затем сравни с результатом разрешения имени через dig или getent.',
'На сервере найди порт в ss -ltn, сравни локальное подключение с удалённым и проверь правила UFW.',
'Открой вторую сессию по новому порту, проверь права sudo и доступность консоли. Только тогда закрывай прежний вход.',
'Проверь разрешения на ресурс в Samba и отдельно права Linux на весь путь. Оба уровня должны разрешать запись.',
'Проверь аргументы и существование источника. При ошибке выведи понятное сообщение и верни ненулевой код.',
'Распакуй архив в пустой каталог и сравни дерево и файлы с исходными, например через diff -r.',
'Импортируй дамп в отдельную учебную базу и сравни схему, число строк и контрольную запись.',
'Запусти отчёт и сразу сравни его с данными free, df, ps и uptime в том же госте.',
'При обычном планировании процесс с nice -5 получает больший приоритет CPU. Это не гарантирует, что он завершится первым.',
'nice управляет приоритетом CPU. Для дисковых запросов проверь ionice и поддержку класса выбранным планировщиком.',
'На своей учебной сборке запусти ldd и найди строки not found. Сверь доступные библиотеки с ldconfig -p.',
'oneshot выполняет одно действие и может завершиться штатно. Проверь Result, код выхода и журнал запуска.',
'Проверь статус пакета в dpkg -l. Состояние rc означает, что остались конфигурационные файлы.',
'Сравни размер и идентификатор VDI в настройках с lsblk -f внутри ВМ. Найди диск с корневой файловой системой и исключи его.',
'Порядок обнаружения дисков может измениться. UUID позволяет найти нужную файловую систему независимо от имени устройства.',
'Проверь все точки монтирования раздела через lsblk и findmnt. Размонтируй нужную учебную копию и проверь ещё раз.',
'Используй окно ВМ в VirtualBox. Если обычный вход недоступен, загрузись с подготовленного rescue ISO.',
'Нет. Оба виртуальных диска зависят от одного ноутбука. Для такого случая нужна отдельная резервная копия.',
'Сравни lvs и df -h. После расширения логического тома может потребоваться отдельно увеличить файловую систему.',
'Обязательная запись в fstab может задержать или сорвать загрузку. До перезапуска убери временные записи для loop.',
'Отключи ISO и перезапусти гостя. Проверь findmnt /, lsblk -f, df -h и swapon --show.',
'ping использует ICMP. Для SSH нужны работающий сервер, доступный TCP-порт и успешная аутентификация.',
'Регистрация проверяет сигнализацию SIP. Для звука проверь RTP, адреса в SDP и правила пропуска медиапотоков.',
'В тестовом маршруте активируй нерабочий интервал, позвони, проверь сообщение и верни обычное расписание.',
'У ноутбука и гостя разные адреса обратной петли. SSH-туннель связывает локальный порт 18046 с портом 8846 внутри гостя.',
'Открой Latest data именно у резервной базы и проверь число процессов mariadbd или mysqld. Для проверки работы с запросами дополнительно выполни SELECT 1 на тестовой БД.',
'Сравни наличие процесса Python с длиной очереди во времени и свежими ошибками. Процесс может быть запущен, пока очередь растёт.',
'После запроса на странице меняется счётчик, а в таблице визитов появляется строка с ожидаемым временем. Сопоставь её с журналом Nginx.'
]
if(answers.length!==47)throw Error('Проверь карточки')
const paths={
lab:'M3 4h18v13H3zM7 21h10M12 17v4M7 9l2 2-2 2m5 0h4',
rack:'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1',
net:'M9 2h6v6H9zM3 16h6v6H3zM15 16h6v6h-6zM12 8v4M6 16v-4h12v4',
book:'M12 6Q6 3 2 5v15q4-2 10 1 6-3 10-1V5q-5-2-10 1v15',
left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',arrow:'M3 12h17M14 6l6 6-6 6',copy:'M9 9h11v12H9zM5 16H3V3h12v2',tick:'M4 13l5 5L20 6',
eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',laptop:'M4 5h16v13H4zM1 20h22M8 9l2 2-2 2m5 0h3',spark:'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z'
}
const icon=(k,s=18)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const rack=`<svg class="rack" width="44" height="44" viewBox="0 0 48 48" fill="none" stroke="#76e5bd" stroke-width="1.45" stroke-linejoin="round" aria-hidden="true"><path fill="#183c35" d="M5 12 24 3l19 9-19 10z"/><path fill="#12302c" d="m5 12 19 10 19-10v24L24 45 5 36z"/><path d="M24 22v23M5 20l19 10 19-10M5 28l19 10 19-10M10 19l4 2m-4 6 4 2m-4 6 4 2"/><path stroke-width="3" stroke-linecap="round" d="M38 19h0m0 8h0m0 8h0"/></svg>`
const memkey='cyborg.virtualbox.plan.v1'
let done=new Set(),timer,selected=3,storage=true
try{done=new Set(JSON.parse(localStorage.getItem(memkey)||'[]').filter(n=>work.some(w=>w.n===n)))}catch{storage=false}
function toast(t){clearTimeout(timer);$('#msg').textContent=t;timer=setTimeout(()=>$('#msg').textContent='',2400)}
function showStats(){document.querySelectorAll('.stat').forEach(e=>e.textContent=done.size+' / 47');$('.meter div').style.width=(done.size/47*100)+'%'}
function list(center=false){
 const el=$('#rail'),q=$('#query').value.toLowerCase().trim()
 const matches=work.filter(w=>!q||[w.n,pad(w.n),w.title,w.chapter,w.start,w.link,w.check,...[...w.keys+(w.n===47?'w':'')].map(k=>vm[k]?.name||'Proxmox')].join(' ').toLowerCase().includes(q))
 let h='',chapter=''
 for(const w of matches){
 if(chapter!==w.chapter){h+=`<h3>${pad(w.section)} · ${w.chapter}</h3>`;chapter=w.chapter}
 h+=`<button data-to="${w.n}" ${selected===w.n?'aria-current="page"':''}><span class="num">${pad(w.n)}</span><span>${w.title}</span>${done.has(w.n)?icon('tick',15):''}</button>`
 }
 el.innerHTML=h||'<p style="padding:10px">Совпадений нет. Введи номер урока или имя машины.</p>'
 const a=el.querySelector('[aria-current]')
 if(center&&a)el.scrollTop=a.offsetTop-el.offsetTop-el.clientHeight*.42
}
const label=(s,k='')=>`<span class="badge ${k}">${s}</span>`
function card(m,task,mode='',registry=false){
 const isnew=m.first===task
 const instruction=registry?'С урока '+pad(m.first):mode||(isnew?(m.k==='p'?'Импорт':'Создать'):'Включить')
 return `<article class="machine"><div class="row">${rack}<div><h3>${m.name}</h3><div class="role">${m.role}</div></div>${label(instruction,instruction==='Создать'||instruction==='Импорт'?'new':'')}</div><div class="ip row split">${m.ip}<button data-copy="${m.ip}" title="Копировать IP" aria-label="Скопировать адрес ${m.name}">${icon('copy',16)}</button></div><p>${m.os} ${m.disk?' · '+m.ram+' ГиБ ОЗУ · '+m.disk+' ГиБ VDI':''}</p>${registry?'<div class="chips">'+m.lessons.map(n=>`<a href="#${n}" title="Урок ${n}">${pad(n)}</a>`).join('')+'</div>':''}</article>`
}
const flows={13:'Браузер|HTTP · 80|Lighttpd',14:'Браузер|HTTP · 80|Nginx',15:'Браузер|HTTP · 8080|learning.service',16:'Браузер|HTTP · 80|Сайт клиента',17:'Запрос|Nginx|Журнал',20:'client-01|DNS · 53|net-01',21:'Браузер|Nginx и PHP|MariaDB',22:'client-01|DNS и маршруты|net-01',23:'client-01|UFW · 22, 80, 443|net-01',24:'client-01|SSH · 22 → 2222|net-01',25:'client-01|SMB · TCP 445|net-01',28:'Скрипт|MySQL|Дамп',34:'Браузер|HTTP · 80|Nginx',35:'Пустой VDI|GPT|Два раздела ext4',36:'UUID|fstab|/var/log/apache2',37:'Консоль|Резервный VDI|/data/backup',38:'Консоль|fstab|/data',39:'Два VDI|RAID 1|/srv/backup',40:'Два образа|LVM|150 → 300 МиБ',41:'Два образа|Раздел и LVM',42:'ISO Debian|Установка|Диск 80 ГиБ',43:'app-server ↔ db-server · SSH и ping',44:'Софтфон 101|Asterisk|Софтфон 102',45:'Вызов|IVR|202 или 203',46:'Браузер · 18046|SSH|Roundcube · 8846',47:'monitor-01|Агент · TCP 10050|db-01',48:'web-01|Активные проверки · 10051|monitor-01',49:'Браузер|HTTPS · 443|daymayr.test'}
function diagram(w,phase){
 const n=w.n,ext=n===43
 const hosts=ext?[{name:'app-server',ip:'10.10.10.2',role:'Приложение',os:'Гость Proxmox'},{name:'db-server',ip:'10.10.10.3',role:'База данных',os:'Гость Proxmox'}]:[...(n===47&&phase?'zw':w.keys==='nc'?'cn':w.keys)].map(k=>vm[k])
 const flow=(phase?'monitor-01|Агент · TCP 10050|web-01':flows[n]||'Консоль VirtualBox|'+hosts[0].name).split('|').join(icon('arrow',16))
 return `<div class="diagram"><div class="row split"><div class="eyebrow">${icon('net',16)}${ext?'Отдельный стенд':'Схема лаборатории'}</div><div class="tip"><a href="#network">${ext?'Как получить доступ':'Настройка сети'} ↗</a></div></div>
 <div class="laptop">${icon(ext?'rack':'laptop',32)}<div><strong>${ext?'pve-01 · Proxmox':'Мой компьютер'}</strong><small>${ext?'HTTPS · 8006':'192.168.56.1'}</small></div></div>
 <div class="wire ${hosts.length===1?'only':''}"><i></i>${hosts.length===1?'':'<b></b>'}<span>${ext?'LAN · 10.10.10.0/24':'Host-only · 192.168.56.0/24'}</span></div>
 <div class="nodes ${hosts.length===1?'one':''}">${hosts.map(m=>card(n===48&&m.k==='w'?{...m,role:'Обработчик очереди'}:m,n,ext?'Готовая ВМ':n===47&&m.k==='z'&&!phase?'Оставить':n===47&&m.k==='w'?'nginx-ok':n===48&&m.k==='w'?'Вернуть base':'')).join('')}</div>
 <div class="flow">${flow}</div></div>`
}
