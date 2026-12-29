export const practice = [
  {
    n: 4,
    title: "Сборка каталога",
    ids: ["linux-01"],
    goal: "Амина выбрала первый снимок на обложку. Оригинал нужен дизайнеру, так что обложку сделай из копии.",
    steps: ["Ты работаешь под student. Начни в /home/student. Возьми восемь файлов из задания и разложи их в ~/project_catalog.", "Внутри проекта создай css для style.css, js для script.js, images для трёх снимков и catalog для трёх HTML-страниц. Перенеси файлы из корня в эти папки.", "Скопируй images/photo1.jpg в catalog/preview.jpg. Проверь, что исходный снимок по-прежнему в images."],
    command: "cd ~/project_catalog && ls -R",
    checks: {"assets":"Стили и скрипт находятся в css и js","photos":"В images находятся три исходных снимка","html":"В catalog находятся три страницы","copy":"Предпросмотр совпадает с photo1.jpg и является отдельным файлом","moved":"Все восемь файлов перемещены из корня"},
    scripts: ["check4"]
  },
  {
    n: 5,
    title: "Скрытый снимок",
    ids: ["linux-01"],
    goal: "Разработчик зайдёт под d.ivanov. Подготовь ему папки для двух сайтов и проверь, виден ли скрытый снимок.",
    steps: ["Начни под student в /home/student. Если учётки d.ivanov ещё нет, создай её. Переключись на d.ivanov, как в первом шаге домашки. Теперь твоя домашняя папка — /home/d.ivanov.", "Создай /home/d.ivanov/catalog, а в ней projects, images и styles. В projects заведи site1 с файлом index.html и пустую site2.", "В images создай .hidden_image.png с точкой в начале имени. Проверь дерево и вернись к student."],
    command: "sudo -u d.ivanov ls -la /home/d.ivanov/catalog/images",
    checks: {"user":"Есть d.ivanov с правильной домашней папкой","dirs":"Все три каталога доступны владельцу","sites":"В site1 есть index.html, site2 пуст","hidden":"На месте .hidden_image.png"},
    scripts: ["check5"]
  },
  {
    n: 6,
    title: "Ссылки на скрипт и данные",
    ids: ["linux-01"],
    goal: "Подключи скрипт и второй путь к конфигурации.",
    steps: ["Подготовь исполняемый /usr/local/bin/backup_script и /srv/data/data.conf по условию урока.","В /srv/data создай символьную ссылку backup и жёсткую data.conf.backup. Обе жёсткие ссылки используют одни данные."],
    command: "ls -li /srv/data",
    checks: {"script":"Исходный скрипт исполняемый и проходит проверку синтаксиса","soft":"backup разрешается в нужный скрипт","data":"В data.conf заданы каталог и срок хранения","hard":"У двух обычных файлов совпадают устройство и inode"},
    scripts: ["check6"]
  },
  {
    n: 7,
    title: "Поиск файлов на сервере",
    ids: ["linux-01"],
    goal: "Собери для коллеги список найденных файлов.",
    steps: ["Подготовь testuser, nginx, iputils-ping и plocate. Обнови индекс поиска.","Запиши четыре строки «Шаг 1» – «Шаг 4» в /home/testuser/checklist.txt. Укажи пути к ping и Nginx и оба счётчика из урока."],
    command: "sudo cat /home/testuser/checklist.txt",
    checks: {"owner":"Пользователь testuser читает отчёт","ping":"В первой строке указан путь к ping","nginx":"Вторая строка содержит существующий путь Nginx","index":"Есть индекс locate и числовой результат поиска конфигураций","logs":"В четвёртой строке есть числовой результат поиска журналов"},
    scripts: ["check7"]
  },
  {
    n: 8,
    title: "Младший администратор",
    ids: ["linux-01"],
    goal: "Дай junior административные права через sudo.",
    steps: ["Оставь текущую сессию student открытой. Создай junior с домашним каталогом и собственным учебным паролем.","Добавь junior в sudo. В новом сеансе проверь доступ, не меняя пароль root."],
    command: "sudo -l -U junior",
    checks: {"account":"Есть junior с домашним каталогом","password":"Локальный пароль junior установлен","group":"junior состоит в sudo","policy":"Политика sudo разрешает junior запустить whoami от root"},
    scripts: ["check8"]
  },
  {
    n: 9,
    title: "Приём и увольнение сотрудников",
    ids: ["linux-01"],
    goal: "Подготовь учётные записи и отчёт для HR.",
    steps: ["Для zarema.m и timur.a запускай sudo adduser с флагом --allow-bad-names. Задай разные учебные пароли. Создай vasiliy.k для проверки блокировки. Распредели сотрудников по группам.","Заблокируй пароль vasiliy.k. В ~/new_hr_report.txt сохрани пользователей, группы и факт блокировки."],
    command: "cat ~/new_hr_report.txt",
    checks: {"dev":"zarema.m состоит в developers","intern":"timur.a состоит в interns","locked":"У vasiliy.k заблокирован пароль и закрыта сама учётка","report":"Отчёт содержит имена, обе группы и блокировку"},
    scripts: ["check9"]
  },
  {
    n: 10,
    title: "Доступ к веб-проекту",
    ids: ["web-01"],
    goal: "Назначь права так, чтобы сайт мог записывать фотографии без доступа к настройкам.",
    steps: ["Подготовь lena, web-team, www-data и дерево /var/www/daymayr-project из задания.","Настрой владельцев и базовые права. Отдельно защити settings.php и backup.sh."],
    command: "sudo ls -la /var/www/daymayr-project",
    checks: {"base":"У проекта и галереи владелец lena, группа web-team и режим 775","gallery":"www-data состоит в web-team и может писать в gallery","private":"settings.php доступен только владельцу","exec":"backup.sh исполняется владельцем и группой, но не остальными"},
    scripts: ["check10"]
  },
  {
    n: 11,
    title: "Общая папка агентов",
    ids: ["linux-01"],
    goal: "Проверь наследование группы и права нового сообщения.",
    steps: ["Добавь обоих агентов в secret_agents, настрой SGID на /srv/secret_chat и umask 0027 в профиле группы.","В новом сеансе agent001 создай message_1.txt. Проверь чтение из сеанса agent002."],
    command: "sudo stat /srv/secret_chat/message_1.txt",
    checks: {"team":"Оба агента в secret_agents","sgid":"У root и secret_agents общая папка с правами 2770","mask":"У сценария профиля есть право на запуск, последняя маска 0027","message":"Сообщение принадлежит agent001 и группе, режим 640","read":"agent002 может читать, но не изменять файл"},
    scripts: ["check11"]
  },
  {
    n: 12,
    title: "Рабочие зоны сотрудников",
    ids: ["linux-01"],
    goal: "Раздели рабочие каталоги разработчиков и дизайнеров.",
    steps: ["Создай dev_anna, dev_boris, design_vera и intern_max. Добавь стажёра в designers. Настрой группы, маску стажёра и папки в /srv/daymayr.","Проверь действия пользователей из задания, включая отказ дизайнеру в записи кода."],
    command: "ls -ld /srv/daymayr/*",
    checks: {"groups":"Пользователи распределены по отделам, Анна в обеих группах","code":"Код доступен разработчику, запись дизайнеру запрещена","design":"В design могут писать Вера, Анна и Максим","shared":"shared и docs имеют заданных владельца и права","mask":"В профиле стажёра задана маска 027","files":"app.py принадлежит Борису, main.py и review.txt Анне, mockup.psd Вере"},
    scripts: ["check12"]
  },
  {
    n: 13,
    title: "Первый сервис в Debian",
    ids: ["debian-01"],
    goal: "Установи веб-сервер и инструменты на Debian 12.",
    steps: ["Обнови пакеты, установи Lighttpd и atop. Проверь nano и удали его вместе с настройками, если он установлен. Сохрани apt list --installed в ~/my_packages.txt.","Открой сайт в браузере на своём компьютере. Для перехода к уроку 34 сначала останови Lighttpd, чтобы освободить порт 80."],
    command: "systemctl status lighttpd --no-pager",
    checks: {"debian":"Установлена Debian 12","light":"Пакет Lighttpd установлен, служба работает","tools":"Установлен atop","removed":"Пакет nano и его настройки удалены или отсутствуют","report":"В ~/my_packages.txt есть Lighttpd и atop, nano отсутствует","http":"Lighttpd отвечает по HTTP"},
    scripts: ["check13"]
  },
  {
    n: 15,
    title: "Автозапуск и аудит",
    ids: ["web-01"],
    goal: "Проверь, что учебный сервер работает после перезапуска.",
    steps: ["Подготовь страницу в /var/www/html. В learning.service задай User=www-data и WorkingDirectory=/var/www/html. Python будет слушать порт 8080.","Включи автозапуск, перезагрузи ВМ. Положи отчёт со статусами и аудитом ресурсов в ~/learning_report.txt."],
    command: "systemctl status learning.service --no-pager",
    checks: {"enabled":"learning.service включена при загрузке","active":"Python работает от www-data в /var/www/html","http":"На порту 8080 открывается /var/www/html/index.html","report":"В отчёте есть служба, автозапуск и данные о ресурсах"},
    scripts: ["check15"]
  },
  {
    n: 16,
    title: "Ремонт Nginx",
    ids: ["web-01"],
    goal: "Верни страницу клиента на стандартный порт.",
    steps: ["Сохрани прежние конфиги и создай файлы из задания. Укажи в client.conf порт 80 и корень /var/www/client/html.","Включи сайт вместо стандартного, проверь синтаксис и перечитай настройки Nginx. Открой сайт на своём компьютере и прочитай «Сайт клиента работает!». В начале index.html укажи <meta charset=\"UTF-8\">."],
    command: "sudo nginx -t",
    checks: {"config":"Активен нужный client.conf","port":"Сайт слушает порт 80 и использует каталог клиента","nginx":"Nginx запущен с корректной конфигурацией","page":"Страница в UTF-8 показывает «Сайт клиента работает!»"},
    scripts: ["check16"]
  },
  {
    n: 17,
    title: "Предупреждения и архив",
    ids: ["web-01"],
    goal: "Собери отчёт из логов и архив старых журналов.",
    steps: ["Работай в /var/log/nginx на учебной ВМ. Подготовь строки и файлы из задания. Сохрани WARNING в ~/warnings.log.","Перенеси три старых файла в old_logs, создай archived_logs.tar.gz, проверь состав и только затем убери временную папку."],
    command: "sudo tar -tzf /var/log/nginx/archived_logs.tar.gz",
    checks: {"warnings":"Предупреждения совпадают с выборкой из access.log","archive":"Архив содержит оба access.log и error.log в формате gz","clean":"Нет временной папки и исходных трёх gz рядом с архивом"},
    scripts: ["check17"]
  },
  {
    n: 18,
    title: "Анализ access.log",
    ids: ["linux-01"],
    goal: "Найди обращения к файлам и запросы робота.",
    steps: ["Создай ~/access.log из девяти строк урока. Все три результата сохрани в домашней папке.","Сохрани строки для secret.pdf, IP обращений CrawlerBot и пути .jpeg. Сохраняй порядок строк и повторные запросы."],
    command: "wc -l ~/access.log ~/secret_access.log ~/crawler_ips.txt ~/jpeg_images.txt",
    checks: {"source":"Исходный журнал содержит девять запросов","pdf":"secret_access.log содержит все три обращения","bots":"IP роботов совпадают с журналом, включая повторные запросы","images":"В jpeg_images.txt только пути к JPEG"},
    scripts: ["check18"]
  },
  {
    n: 19,
    title: "Отчёт FileMaster",
    ids: ["linux-01"],
    goal: "Собери отчёты и датированные копии проекта.",
    steps: ["Подготовь ~/filemaster, metrics.txt и events.log. Создай заглушку, конфигурацию и отчёты из урока.","Отсортируй метрики по убыванию CPU, сохрани errors.txt и issues.txt, скопируй исходники в data/archive с датой 2024-01-15."],
    command: "ls -R ~/filemaster",
    checks: {"structure":"Созданы дерево, файл конфигурации и заглушки","raw":"Есть десять строк метрик и десять событий","errors":"В отчёте три ошибки из журнала","issues":"Второй отчёт содержит ошибки и предупреждения","sort":"Метрики отсортированы по CPU численно","archive":"Датированные копии совпадают с исходниками"},
    scripts: ["check19"]
  },
  {
    n: 21,
    title: "Блог на WordPress",
    ids: ["blog-01"],
    goal: "Опубликуй запись, которую видно без входа.",
    steps: ["На отдельной Ubuntu настрой Nginx, MariaDB, PHP 8.3 FPM и WordPress из урока. База wordpress_db, стандартный префикс wp_.","Нажми «Открыть сайт» и перейди в браузер на своём компьютере. При установке используй адрес http://127.0.0.1:48021 и название john_coffee. Опубликуй свою новость с текстом."],
    command: "sudo nginx -t && systemctl is-active php8.3-fpm mariadb nginx",
    checks: {"services":"Nginx, MariaDB и PHP 8.3 FPM работают","site":"WordPress установлен, название сайта john_coffee","post":"В БД есть опубликованная запись с текстом кроме начальной","public":"Страница доступна через локальный HTTP без авторизации"},
    scripts: ["check21"]
  },
  {
    n: 22,
    title: "Диагностика сети",
    ids: ["client-01","net-01"],
    goal: "Проверь обе сетевые карты и доступность DNS из урока 20.",
    steps: ["Используй настроенный net-01 с BIND. На client-01 проверь command -v traceroute. Если пути нет, выполни sudo apt update && sudo apt install traceroute. Затем проверь шлюз NAT, добавь testapp.local для 127.0.0.1 и выполни команды урока.","На клиенте сохрани /tmp/test_download.html и /tmp/network_summary.txt. DNS-сервер сети расположен по адресу 192.168.56.53."],
    command: "cat /tmp/network_summary.txt",
    checks: {"route":"На клиенте есть шлюз по умолчанию и маршрут к DNS","hosts":"testapp.local разрешается локально","download":"В /tmp сохранена страница Example Domain","summary":"В сводке есть адрес клиента, шлюз и открытые порты","dns":"Клиент получил A и обратный PTR","bind":"На сервере работает named и открыт TCP 53"},
    scripts: ["check22-client-01","check22-net-01"]
  },
  {
    n: 23,
    title: "Брандмауэр магазина",
    ids: ["access-01","client-01"],
    goal: "Ограничь доступ к учебному серверу и проверь связь со второй машины.",
    steps: ["На access-01 создай test_admin, test_dev, test_webapp и /var/www/test_daymayr. Правила из урока применяй только к этой ВМ.","До включения UFW разреши OpenSSH. Оставь HTTP и HTTPS. С client-01 проверь SSH на 192.168.56.23."],
    command: "sudo ufw status verbose",
    checks: {"roles":"Администратор в sudo, разработчик только в рабочей группе","dir":"Папка принадлежит test_dev:test_webapp с режимом 775","firewall":"UFW включён при старте и блокирует входящие по умолчанию","ports":"Разрешены SSH, 80 и 443 по TCP","ssh":"С клиента доступен SSH на access-01"},
    scripts: ["check23-access-01","check23-client-01"]
  },
  {
    n: 24,
    title: "Защита SSH и Fail2ban",
    ids: ["guard-01","client-01"],
    goal: "Перенеси SSH на 2222, не теряя рабочую сессию.",
    steps: ["Используй отдельный guard-01 и вторую сессию с client-01. До изменений сделай снимок выключенной ВМ. Оставь ключ student для управления лабораторией.","Подготовь secadmin. Сохрани ключ управления и действующую сессию до проверки нового порта. Разреши 2222 в UFW до смены порта, проверь вход с client-01 на 192.168.56.24 и только потом закрой 22. Настрой Fail2ban. Лаборатория подключится через порт 48224 на твоём компьютере."],
    command: "sudo sshd -T ",
    checks: {"admin":"Для secadmin разрешён sudo, его файл ключей имеет права 600","sshd":"Эффективный конфиг запрещает root и допускает три попытки","port":"sshd слушает 2222, порт 22 закрыт","firewall":"UFW активен, разрешены 2222, 80 и 443","jail":"Jail sshd блокирует через ufw на час после трёх попыток","client":"С client-01 доступен только новый порт SSH, в журнале есть вход secadmin по действующему ключу"},
    scripts: ["check24-guard-01","check24-client-01"]
  },
  {
    n: 26,
    title: "Архив с параметрами",
    ids: ["linux-01"],
    goal: "Собери проекты и изображения в общий архив.",
    steps: ["В ~/saad_store_backups подготовь projects, images с image1.jpg и image2.png и каталог backups. Скрипту ~/backup.sh передавай три пути.","Обработай отсутствие аргумента и каталога. Сохрани backup_ГГГГ-ММ-ДД.tar.gz. До следующей работы сохрани скрипт как ~/backup26.sh."],
    command: "bash -n ~/backup.sh",
    checks: {"script":"Скрипт исполняемый и проходит bash -n","args":"В сценарии есть проверка числа аргументов и обеих исходных папок","source":"Оба источника и два исходных рисунка созданы","archive":"В сегодняшнем архиве есть projects и оба файла images"},
    scripts: ["check26"]
  },
  {
    n: 27,
    title: "Резервная копия блога",
    ids: ["linux-01"],
    goal: "Сделай архив сайта DAYMAYR с датой.",
    steps: ["Сначала сохрани старый ~/backup.sh как backup26.sh, не заменяя прежнюю работу. Подготовь /var/www/daymayr-blog из задания.","Для новой версии используй ~/backup.sh или ~/blog_backup.sh. Архив положи в /opt/backups, как в основном задании."],
    command: "sudo ls -lh /opt/backups/",
    checks: {"site":"Есть три файла блога","script":"Скрипт прошёл bash -n и содержит путь к блогу","archive":"Архив daymayr_blog_backup с датой содержит HTML, CSS и JS"},
    scripts: ["check27"]
  },
  {
    n: 28,
    title: "Копия сайта и MySQL",
    ids: ["mysql-01"],
    goal: "Сохрани базу данных и файлы сайта в одном архиве.",
    steps: ["Установи MySQL на отдельной учебной ВМ. Создай saad_store_db с тестовой таблицей и /var/www/saad_store по условию урока.","Сохрани сценарий в ~/backup.sh. Запусти его и проверь дамп, файлы и ротацию старше семи дней в /var/backups/saad_store."],
    command: "sudo ls -lh /var/backups/saad_store",
    checks: {"mysql":"MySQL отвечает, база saad_store_db содержит таблицу","script":"В сценарии есть дамп и удаление только своих копий старше семи дней","files":"В сегодняшнем архиве index.html и config.php совпадают с сайтом","dump":"В SQL из архива есть определения таблиц из saad_store_db","age":"Нет просроченных копий в каталоге учебного сайта","restore":"Копия восстановлена в базе saad_store_restore"},
    scripts: ["check28"]
  },
  {
    n: 29,
    title: "Отчёт мониторинга",
    ids: ["linux-01"],
    goal: "Подготовь проверку ресурсов сервера и сводку по файлам.",
    steps: ["Выполни сценарии урока в ~/istore либо /root/istore. В отчёте сверь службу ssh. Если юнит не найден, проверь имя. Проверь справку и ошибочный аргумент самостоятельно.","Запусти монитор с --output /tmp/my_report.txt. Проверь разделы отчёта. Агент читает результат и синтаксис без запуска твоих скриптов."],
    command: "bash -n ~/istore/server_monitor.sh",
    checks: {"script":"server_monitor.sh исполняемый и синтаксически корректен","options":"Определены ключи помощи, порогов и выходного файла","report":"В отчёте пять разделов, нет ложной тревоги об SSH","stats":"Второй скрипт file_stats.sh проходит bash -n"},
    scripts: ["check29"]
  },
  {
    n: 30,
    title: "Приоритеты CPU",
    ids: ["linux-01"],
    goal: "Распредели процессорное время между отчётом и уборкой.",
    steps: ["Создай report.sh и /opt/scripts/cleaner.sh. В учебной версии замени удаление журналов на вывод списка и добавь sleep 600, чтобы успеть провести проверку.","Выставь nice −5 для отчёта и 15 для уборки. Проверь оба процесса, пока они запущены. Заверши только свои тестовые процессы."],
    command: "ps -eo pid,ni,args ",
    checks: {"scripts":"У обоих файлов есть разрешение на запуск","report":"Живой процесс report.sh имеет nice −5","clean":"Живой процесс cleaner.sh имеет nice 15"},
    scripts: ["check30"]
  },
  {
    n: 31,
    title: "Приоритет диска",
    ids: ["linux-01"],
    goal: "Настрой приоритет фоновой копии внутри ВМ.",
    steps: ["В backup_full.sh оставь паузу sleep 2 на каждой итерации. Начни с класса idle, затем измени класс и nice у того же PID.","Проверь ДО остановки процесса. После проверки заверши задачу из урока и убери её тестовый файл."],
    command: "ps -eo pid,ni,args ",
    checks: {"running":"Фоновый backup_full.sh запущен","io":"Тот же PID имеет класс best-effort с приоритетом 7","nice":"Значение NI этого процесса равно 19"},
    scripts: ["check31"]
  },
  {
    n: 32,
    title: "Общие библиотеки",
    ids: ["linux-01"],
    goal: "Верни зависимости генератора отчётов.",
    steps: ["Собери учебную программу по условию. Перенеси её библиотеки в /opt/missing_libs и добавь каталог в настройки загрузчика.","Обнови кэш и проверь запуск самостоятельно. Агент сверяет ELF и системный кэш без запуска программы."],
    command: "ldconfig -p ",
    checks: {"binary":"report-generator исполняемый, обе зависимости указаны в ELF","libs":"Обе библиотеки лежат в /opt/missing_libs","config":"Конфигурация указывает на каталог библиотек","cache":"Загрузчик видит обе библиотеки по правильным путям"},
    scripts: ["check32"]
  },
  {
    n: 33,
    title: "Службы, процессы и cron",
    ids: ["linux-01"],
    goal: "Проверь однократную службу и регулярный сбор метрик.",
    steps: ["В списке процессов найди sshd, а состояние службы проверь через systemctl status ssh. Создай serverwatch.service типа oneshot и запусти её.","Настрой root crontab для server_check.sh каждые пять минут. Дождись повторной записи."],
    command: "sudo journalctl -u serverwatch.service -n 8 --no-pager",
    checks: {"ssh":"Работает SSH","unit":"oneshot завершился успешно и оставил запись","cron":"Cron активен и сценарий назначен каждые пять минут","log":"Журнал содержит минимум два запуска и метрики"},
    scripts: ["check33"]
  },
  {
    n: 34,
    title: "Обновления Debian",
    ids: ["debian-01"],
    goal: "Переведи Debian с Lighttpd на Nginx и настрой обновления.",
    steps: ["Если после №13 порт занят, останови и отключи Lighttpd. Установи пакеты, удали mc и установи локальный .deb с tree.","Настрой автоматические обновления, сохрани список пакетов в ~/installed_packages.txt. Открой сайт."],
    command: "dpkg -l nginx tree unattended-upgrades",
    checks: {"packages":"Установлены основные инструменты и tree","nginx":"Nginx запущен и отвечает вместо Lighttpd","mc":"mc удалён вместе с конфигурацией","upgrade":"Включены unattended-upgrades","export":"Список пакетов содержит установленные nginx и tree"},
    scripts: ["check34"]
  },
  {
    n: 35,
    title: "Два раздела на диске",
    ids: ["disk-01"],
    goal: "Подготовь дополнительный диск для данных.",
    steps: ["Сверь размер и точки монтирования через lsblk. Работай только с пустым диском 5 ГиБ. Имена в уроке могут отличаться.","Создай GPT, раздел 2 ГиБ и второй на остаток. Отформатируй оба в ext4. Если уже сделал это, ничего не форматируй повторно."],
    command: "lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS",
    checks: {"gpt":"На дополнительном диске таблица GPT","parts":"Ровно два раздела","first":"Первый раздел около 2 ГиБ","second":"Второй раздел занимает оставшиеся 3 ГиБ","ext":"На обоих разделах ext4"},
    scripts: ["check35"]
  },
  {
    n: 36,
    title: "Журналы на отдельном разделе",
    ids: ["disk-01"],
    goal: "Подключи первый раздел диска из урока 35.",
    steps: ["Используй уже созданный раздел ext4 на 2 ГиБ. Проверь UUID с помощью blkid. Создай /var/log/apache2.","Настрой постоянное монтирование по UUID с опцией nofail, проверь fstab и монтирование. Повтори проверку после перезагрузки."],
    command: "findmnt --mountpoint /var/log/apache2",
    checks: {"mount":"Смонтирован первый раздел учебного диска","type":"Точка монтирования использует ext4","persist":"В fstab указан UUID первого раздела","auto":"Автоматическое монтирование включено с nofail"},
    scripts: ["check36"]
  },
  {
    n: 37,
    title: "Восстановление ext4",
    ids: ["rescue-01"],
    goal: "Восстанови файловую систему на учебном образе с данными.",
    steps: ["Нажми «Подготовить задачу». Вместо повреждения системного диска стенд помечает отдельный файл 37.img как требующий проверки. Режим восстановления разбери по уроку.","Проверь, что образ не подключён через losetup -j, затем запусти e2fsck. Не запускай его на смонтированном разделе.","Создай /data/backup и смонтируй исправленный образ с -o loop. Проверь сохранность файла order.txt и состояние multi-user.target."],
    command: "sudo e2fsck -p /var/lib/daymayr/37.img",
    checks: {"clean":"ext4 исправлена и отмечена clean","mounted":"Подключён именно учебный образ 37","data":"Данные в /data/backup сохранены","boot":"Система в обычном режиме"},
    scripts: ["check37"]
  },
  {
    n: 38,
    title: "Восстановление fstab",
    ids: ["rescue-01"],
    goal: "Исправь ошибку монтирования в учебной копии fstab.",
    steps: ["Если подключён образ из урока 37, размонтируй /data/backup. Нажми «Подготовить задачу». Стенд оставляет загрузку ВМ рабочей. Аварийный режим разбери по тексту урока.","Исправь опечатку в /var/lib/daymayr/fstab.38. Сохрани loop и nofail. Проверь строку и перенеси её в /etc/fstab один раз.","Создай /data, смонтируй через fstab, проверь содержимое и перезагрузись. Убедись, что образ примонтирован снова."],
    command: "cat /var/lib/daymayr/fstab.38",
    checks: {"sample":"Ошибка исправлена в учебной копии","fstab":"В fstab есть запись для образа 38","mounted":"Образ 38 смонтирован в /data","data":"Содержимое образа доступно"},
    scripts: ["check38"]
  },
  {
    n: 39,
    title: "Дисковое зеркало RAID 1",
    ids: ["raid-01"],
    goal: "Собери зеркало из двух дополнительных дисков.",
    steps: ["Проверь lsblk. Для mdadm используй только два пустых диска по 2 ГиБ. Системный диск на 20 ГиБ оставь без изменений.","Создай RAID 1 с ext4 и смонтируй в /srv/backup. Дождись синхронизации.","Запиши конфигурацию в mdadm.conf, настрой fstab по UUID и проверь после перезагрузки."],
    command: "cat /proc/mdstat",
    checks: {"raid":"Зеркало RAID 1 с двумя дисками","sync":"Оба участника исправны, синхронизация завершена","mounted":"Массив ext4 смонтирован в /srv/backup","config":"UUID массива в mdadm.conf","auto":"UUID ext4 в fstab"},
    scripts: ["check39"]
  },
  {
    n: 40,
    title: "Расширение тома LVM",
    ids: ["volume-01"],
    goal: "Увеличь объём для журналов без потери файлов.",
    steps: ["Проверь, что два файла и loop-устройства из задания свободны. Создай два образа по 200 МиБ и собери vg_daymayr.","Создай lv_app_logs на 150 МиБ с ext4, смонтируй в /mnt/app_logs. Увеличь том и файловую систему до 300 МиБ.","Выполни проверку до необязательной очистки. Для урока 41 освободи только свои учебные loop-устройства по инструкции."],
    command: "sudo lvs -o vg_name,lv_name,lv_size,devices",
    checks: {"pv":"Два loop-устройства в vg_daymayr","lv":"Том lv_app_logs вырос до 300 МиБ","mounted":"Том смонтирован в /mnt/app_logs","expanded":"Файловая система расширена вместе с томом"},
    scripts: ["check40"]
  },
  {
    n: 41,
    title: "Раздел и логический том",
    ids: ["volume-01"],
    goal: "Подключи ext4 напрямую и через LVM.",
    steps: ["Проверь, что образы и loop из предыдущей работы освобождены. Подготовь два учебных образа по 200 МиБ.","Создай на первом раздел ext4. Подключи его в /mnt/storage1, запиши test.txt, добавь UUID и nofail в fstab.","На втором собери vg_storage и lv_data на 100 МиБ. Смонтируй ext4 в /mnt/lvm_data."],
    command: "lsblk -o NAME,TYPE,SIZE,FSTYPE,MOUNTPOINTS",
    checks: {"part":"Раздел loop с ext4 на /mnt/storage1","file":"В test.txt есть заданная строка","persist":"Задан UUID и nofail для /mnt/storage1","lv":"lv_data на 100 МиБ в vg_storage","mounted":"Логический том ext4 на /mnt/lvm_data"},
    scripts: ["check41"]
  },
  {
    n: 42,
    title: "Установка Debian с нуля",
    ids: ["install-01"],
    goal: "Установи Debian 12 с ISO в окне VirtualBox. До завершения установки терминал на панели недоступен.",
    steps: ["Выбери Install и первый сетевой адаптер с DHCP. Оставь пароль root пустым, чтобы установщик настроил sudo. Создай student с паролем. Имя admin зарезервировано.","Выбери ручную разметку пустого диска 80 ГиБ. Создай ESP для UEFI и /boot по 512 МиБ, /home 10 ГиБ, /var 40 ГиБ, swap 2 ГиБ и / на остатке. Если размеры вводятся в МБ, подойдут 537, 537, 10737, 42950 и 2147 МБ соответственно.","Пропусти сканирование дополнительных дисков. Выбери SSH server и стандартные системные утилиты. Сними отметку с графической среды, чтобы обойтись 2 ГиБ ОЗУ.","Дождись завершения установки и перезагрузки. Войди как student и нажми здесь «Подключить диск с ключом». Затем в консоли Debian выполни sudo mount /dev/sr1 /mnt && sudo bash /mnt/setup.sh. Если диск уже подключён, выполни только вторую команду.","Установи nginx и htop. Проверь разметку и HTTP. После проверки используй кнопку выключения ВМ."],
    command: "lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINTS",
    checks: {"debian":"Установлена Debian 12, доступен вход student по SSH","boot":"Отдельный /boot около 512 МиБ и EFI","home":"Отдельный /home около 10 ГиБ","var":"Отдельный /var около 40 ГиБ","swap":"Активна подкачка около 2 ГиБ","root":"Корневой раздел занимает оставшееся место","tools":"Nginx и htop установлены, HTTP отвечает"},
    scripts: ["check42"]
  },
  {
    n: 43,
    title: "Два сервера в одной сети",
    ids: ["app-server","db-server"],
    goal: "Локальный вариант задания Proxmox в VirtualBox. Здесь проверяются сеть, SSH и файлы. Интерфейс Proxmox разбирается отдельно.",
    steps: ["Запусти обе машины. Во внутренней сети app-server получил 10.10.10.2, db-server получил 10.10.10.3. Используй student с sudo.","Создай на db-server пару ключей. Перенеси только открытый ключ через терминалы в ~/.ssh/authorized_keys на app-server отдельной строкой. Сохрани ключ лаборатории. Сверь отпечаток при первом подключении.","Через SSH с db-server запиши на app-server в /root/network_test.txt строку «Сеть работает!». Установи nano.","На app-server в /var/www/blog создай index.html, about.html и contact.html. Добавь заголовок на каждую страницу. Собери /tmp/blog_backup.tar.gz. После переименования файлов обнови и архив."],
    command: "ping -c 2 10.10.10.2",
    checks: {"link":"app-server видит db-server","nano":"На app-server установлен nano","data":"На app-server есть результат сетевого теста","pages":"На трёх страницах блога есть заголовки","archive":"Архив содержит три страницы","reverse":"db-server видит app-server","key":"Вход по ключу с db-server и чтение результата по SSH"},
    scripts: ["check43-app-server","check43-db-server"]
  },
  {
    n: 44,
    title: "Звонок через Asterisk",
    ids: ["voice-01"],
    goal: "Подними PJSIP и соедини кассу с кухней.",
    steps: ["Установи Asterisk из пакетов Ubuntu. Настрой coffee-udp на 0.0.0.0:5070 и номера 101–103 в coffee-internal. В существующей секции [general] файла rtp.conf замени rtpstart на 16000, а rtpend на 16011. Секцию не дублируй.","После перезапуска Asterisk нажми «Подключить телефоны». В обоих клиентах на своём компьютере укажи сервер 127.0.0.1:5070 UDP. Не занимай локальные порты 5070 и 16000–16011. Настрой external_signaling_address и external_media_address на 127.0.0.1, для абонентов direct_media=no, rewrite_contact=yes, rtp_symmetric=yes и force_rport=yes.","Зарегистрируй 101 и 102 с разными локальными портами. Проверь вызов в обе стороны. Слышимость и содержание разговора оцени самостоятельно."],
    command: "sudo asterisk -rx \"pjsip show contacts\"",
    checks: {"service":"Asterisk работает и отвечает на CLI","transport":"Транспорт coffee-udp на порту 5070","rtp":"Asterisk использует порты RTP 16000–16011","pjsip":"Все три номера в coffee-internal","dial":"Маршруты Dial для 101, 102, 103 на 20 секунд","phones":"Есть регистрации телефонов 101 и 102"},
    scripts: ["check44"]
  },
  {
    n: 45,
    title: "Маршрутизация FreePBX",
    ids: ["pbx-01"],
    goal: "Подготовь меню и расписание магазина. На Apple Silicon гостевая Ubuntu запускает Debian x86 через QEMU. На M4 отведи на установку несколько часов. Оставь ВМ включённой до завершения скрипта.",
    steps: ["Нажми «Подготовить задачу». Откроется доступ к отдельной Debian 12 amd64 внутри pbx-01. После загрузки войди в неё через ~/pbx. Подожди завершения cloud-init status --wait.","Внутри Debian 12 amd64 выполни sudo -i и открой ссылку «Установщик FreePBX 17». Используй обычный запуск. Дополнительный флаг --opensourceonly в версии 1.15 может прервать установку на oracle_connector.","Ожидание установки — отдельный этап. На нашем M4 он занял 2 ч 32 мин. Оставь ВМ и терминал открытыми. Дождись завершения скрипта и нажми «Проверить». Должна появиться отметка «Установлен FreePBX, Asterisk активен». Если FreePBX не видит Asterisk, внутри Debian проверь systemctl status freepbx и asterisk -rx 'core show uptime'. Запуск может занять несколько минут. Открой панель и создай администратора с учебными данными.","Через веб-панель настрой номера 201–203, голосовую почту и время вызова 15 секунд. Добавь приветствие IVR и переходы 1 → 202 и 2 → 203.","Проверь Default language в выводе asterisk -rx 'core show settings'. В System Recordings добавь обе записи для этого языка. Если панель выбрала ru, а Asterisk показывает en, загрузи те же русские файлы и для English. Это влияет на поиск файла, текст остаётся русским.","Свяжи входящий маршрут с расписанием пн–сб 10:00–20:00. Вне рабочего времени отправляй вызов через объявление на почту 201. После изменений нажимай Apply Config и дождись завершения. Текст записей и звонок проверь вручную."],
    command: "~/pbx",
    checks: {"debian":"Debian 12 amd64 отвечает по SSH","pbx":"Установлен FreePBX, Asterisk активен","numbers":"Есть три номера с голосовой почтой и вызовом 15 секунд","ivr":"Меню ведёт на 202 и 203, приветствие доступно для языка Asterisk","hours":"Рабочее расписание направляет звонок в IVR","route":"Входящий маршрут связан с расписанием, изменения применены через Apply Config","off":"Запись о закрытии доступна для языка Asterisk, затем вызов идёт на почту 201"},
    scripts: ["check45"]
  },
  {
    n: 46,
    title: "Аудит почтового сервера",
    ids: ["mail-01"],
    goal: "Подготовь mail-01 для почты. Практика проверяет аудит системы до и после настройки.",
    steps: ["Создай исполняемый ~/audit/audit.sh по заданию и сохрани первый отчёт с датой и временем в имени.","Укажи Europe/Moscow и mail.daymayr.test. Запусти скрипт ещё раз с интервалом хотя бы в секунду и сравни отчёты. Отдельный почтовый стенд для этой проверки не нужен."],
    command: "ls -lt ~/audit/audit_report_*.txt",
    checks: {"script":"Файл audit.sh исполняемый, синтаксис Bash корректен","reports":"Есть два непустых отчёта","hostname":"Задано имя mail.daymayr.test","tz":"Часовой пояс Europe/Moscow","sections":"Все семь разделов в обоих отчётах","final":"Последний отчёт отражает новые настройки"},
    scripts: ["check46"]
  },
  {
    n: 48,
    title: "Мониторинг видеоконвертера",
    ids: ["monitor-01","web-01"],
    goal: "Подключи конвертер к серверу Zabbix из урока 47.",
    steps: ["Нажми «Подготовить задачу» для подключения репозитория Zabbix на web-01. На web-01 подготовь каталоги, журнал и процесс video_converter.py. Дай пользователю zabbix право читать лог и каталог очереди. Установи агент, настрой Server и ServerActive на 192.168.56.30.","Добавь UserParameter из задания. В Zabbix создай узел с адресом 192.168.56.10 и именем, совпадающим с Hostname агента. Свяжи с шаблоном VideoConverter Monitor.","В шаблоне настрой proc.num[python3,,,video_converter.py], videoarchive.incoming.size и активную проверку log[/var/log/video_converter_errors.log,ERROR]. Для процесса задай last(/VideoConverter Monitor/proc.num[python3,,,video_converter.py])=0. Для очереди поставь last()>50, для журнала — find() по ERROR. Дождись свежих значений."],
    command: "zabbix_get -s 192.168.56.10 -k videoarchive.incoming.size",
    checks: {"server":"Сервер Zabbix работает и получает agent.ping","queue":"Агент возвращает число файлов в очереди","template":"На узле .10 привязан VideoConverter Monitor","process":"Триггер следит за процессом Python через proc.num[python3,,,video_converter.py]","limit":"Триггер срабатывает при очереди больше 50","error":"Есть активная метрика лога и триггер на ERROR","fresh":"Обе числовые метрики обновились за 3 минуты","folders":"На web-01 есть каталоги и процесс конвертера","agent":"Агент на web-01 работает и читает журнал","parameter":"Задан UserParameter для каталога incoming"},
    scripts: ["check48-monitor-01","check48-web-01"]
  },
  {
    n: 49,
    title: "Запуск DAYMAYR Boutique",
    ids: ["final-01"],
    goal: "Разверни магазин с HTTPS и живым счётчиком на чистой Ubuntu.",
    steps: ["Установи и включи Nginx, MariaDB и PHP 8.3 FPM. Создай daymayr_db, таблицу visitors и пользователя приложения. Используй отдельный учебный пароль.","Размести приложение в /var/www/daymayr. Настрой daymayr.test, сертификат и перенаправление HTTP на HTTPS по уроку. Отключи лишний сайт по умолчанию.","Запусти проверку кнопкой. Она проверит имя daymayr.test, откроет две страницы и сверит новые записи БД. Получишь 9 из 9 — сохрани работу и нажми «Перезапустить и проверить». Браузер на твоём компьютере предупредит о самоподписанном сертификате. Обе команды ниже запускай внутри final-01. Первая проверит, открывается ли магазин по имени."],
    command: "curl -4ksS https://daymayr.test/",
    diagnostic: {note:"Если по имени магазин не открылся, обратись к Nginx напрямую. Здесь --resolve подставляет адрес за тебя. Видишь магазин только со второй командой? Проверь запись daymayr.test в /etc/hosts.",command:"curl -sk --resolve daymayr.test:443:127.0.0.1 https://daymayr.test/"},
    checks: {"nginx":"Nginx запущен, включён и проходит nginx -t","maria":"MariaDB запущена и слушает 3306","php":"PHP-FPM 8.3 и драйвер PDO MySQL работают","db":"В daymayr_db создана таблица visitors","redirect":"Имя daymayr.test ведёт на 127.0.0.1, HTTP 301 — на HTTPS","cert":"Действующий сертификат выдан на daymayr.test","shop":"Страница HTTPS показывает магазин и коллекцию без phpinfo","counter":"Оба запроса записались в БД, счётчик на странице растёт","logs":"Есть журналы запросов и ошибок магазина","secret":"Пароль базы свой, посторонние его не читают"},
    scripts: ["check49"]
  }
]
