// Keys are stable course IDs, not the numbers displayed after chapter ordering.
// Only the brief changes in independent mode. The agent owns both execution and grading.
const exams=new Map([
  [4,[
    'Разложи восемь файлов в ~/project_catalog под учётной записью student. Сохрани оригинал images/photo1.jpg и сделай отдельную обложку catalog/preview.jpg.'
  ]],
  [36,[
    'На linux-01 нужны testuser, nginx, iputils-ping и plocate со свежим индексом.',
    'В /home/testuser/checklist.txt оставь четыре строки с подписями «Шаг 1» – «Шаг 4». Укажи путь к ping, пути Nginx, число файлов .conf в индексе и число файлов в /var/log, изменённых за последние три дня. Считай через sudo, иначе часть папок не видна. В последней строке укажи /var/log после числа.'
  ]],
  [43,[
    'В developers входят dev_anna и dev_boris. В designers входят design_vera, dev_anna и intern_max. Проверь, что стажёр может сохранять файлы в design. Для intern_max нужна постоянная маска 027.',
    'В /srv/daymayr создай папки code, shared и docs с владельцем root и группой developers. Права по порядку — 770, 775, 755. Для design нужны root, designers и 775.',
    'Проверь доступ от имени сотрудников. Файлы создай от их имени: app.py — Борис, main.py в code и review.txt в design — Анна, mockup.psd в design — Вера. Вера не должна иметь права записи в code.'
  ]],
  [12,[
    'Страница /var/www/html/index.html должна открываться на порту 8080 после перезагрузки ВМ. Служба learning.service запускает Python 3 http.server под www-data из /var/www/html.',
    'Сохрани в ~/learning_report.txt имя и состояние службы, статус автозапуска, данные о памяти и средней нагрузке.',
    'Когда все пункты станут зелёными, нажми «Перезапустить и проверить». Lab перезагрузит ВМ и посмотрит, поднялась ли служба сама.'
  ]],
  [42,[
    'В ~/filemaster нужны logs, scripts/analyze.sh, reports/daily_report.txt и scripts/config.env с LOG_LEVEL=debug и OUTPUT_DIR=./reports. Данные для data/raw возьми ниже.',
    'В reports/errors.txt оставь строки ERROR, в reports/issues.txt — ERROR и WARNING в исходном порядке. В data/processed/metrics_sorted.txt сохрани метрики по убыванию CPU.',
    'В data/archive сделай отдельные копии исходников под именами metrics_2024-01-15.txt и events_2024-01-15.log. Если изменишь исходник, копия должна остаться прежней.'
  ]],
  [45,[
    'Нужны net-01 с BIND из урока 20 и client-01 с traceroute. Проверь обе сетевые карты, шлюз NAT и записи A и PTR для portal.game.test (192.168.56.10) на DNS 192.168.56.53.',
    'На клиенте testapp.local должен вести на 127.0.0.1. Сохрани страницу example.com в /tmp/test_download.html, адрес клиента, маршрут по умолчанию и слушающие порты — в /tmp/network_summary.txt.',
    'Для страницы нужен интернет. Звёздочки в traceroute не ошибка: VirtualBox скрывает часть пути.'
  ]],
  [48,[
    'Работай только на учебной guard-01. До изменений сделай снимок выключенной ВМ. Сохрани ключ и текущий сеанс student. Проверь новый вход с client-01 на 192.168.56.24 до закрытия порта 22.',
    'У secadmin нужны права sudo и вход по ключу. Запрети вход root и вход по паролю. Ограничь число попыток SSH до трёх. В UFW открой только 2222, 80 и 443. Fail2ban должен после трёх неудачных попыток закрывать адрес через ufw на час. Перед проверкой войди с client-01 по ключу под secadmin через 2222 и проверь sudo. Лаборатория сверит факт входа в журнале guard-01.'
  ]],
  [10,[
    'Сохрани работу из урока 26 в ~/backup26.sh. Для нового скрипта используй ~/backup.sh или ~/blog_backup.sh.',
    'В /var/www/daymayr-blog нужны index.html, style.css и app.js. Скрипт должен сохранить все три файла в /opt/backups/daymayr_blog_backup_ГГГГ-ММ-ДД.tar.gz с текущей датой.'
  ]],
  [44,[
    'Проверь работу sshd. Однократная служба serverwatch.service должна записать heartbeat: в /var/log/serverwatch.log.',
    'Каждые пять минут cron от root запускает /usr/local/bin/server_check.sh. Нужны минимум две записи в /var/log/server_check.log с полями Server Check:, Load average:, Memory: и Disk:.'
  ]],
  [34,[
    'Используй только готовый раздел ext4 на 2 ГиБ из урока 35. Не форматируй диск. Точка монтирования — /var/log/apache2. Для постоянного подключения нужны UUID и nofail.',
    'Проверь fstab до перезагрузки ВМ. Потом убедись, что раздел подключается автоматически.'
  ]],
  [13,[
    'Если образ из урока 37 всё ещё подключён, размонтируй /data/backup. Нажми «Подготовить задачу». Исправь ошибку только в учебной копии /var/lib/daymayr/fstab.38, сохрани loop и nofail.',
    'В /etc/fstab нужна одна проверенная запись для образа 38. После перезагрузки его данные должны быть доступны в /data. Не меняй системные разделы.'
  ]],
  [39,[
    'Работай только в окне VirtualBox с пустым диском install-01 на 80 ГиБ. Нужны UEFI, DHCP на первом адаптере, SSH, системные утилиты и пользователь student с sudo. Пароль root оставь пустым. Для 2 ГиБ ОЗУ выбери установку без графической среды.',
    'Разметка — EFI и /boot по 512 МиБ, /home 10 ГиБ, /var 40 ГиБ, swap 2 ГиБ. Остальное выдели под /. На готовую систему поставь nginx и htop, страница Nginx должна открываться. После установки подключи диск с ключом по инструкции в панели ВМ. Скрипт с диска прочитай до запуска. До этого терминал SSH недоступен.'
  ]]
])
const projects=new Set([6,7,21,47,22,46,16,8,9,30,14,15,49])

export function practiceTask({id,n,no,title,workTitle,ids,projectIds,checks,goal,steps,command,topics,scope,temporary}){
  const conditions=exams.get(id)
  const kind=conditions?'exam':projects.has(id)?'project':'train'
  return {id,n,no,title,workTitle,ids,projectIds,topics,scope,temporary,goal,kind,conditions,
    count:Object.keys(checks).length,
    guide:[35,36,37,38,42,43].includes(n)?{goal,steps,command}:undefined}
}
