// Keyed by the work number from path.mjs. Keep these short and public:
// searching the web edition must not download the 49 homework texts or solutions.
const topics={
 3:'tree mkdir cp mv ls touch файлы папки дерево склад каталог',
 4:'файлы каталог обложка фото папки cp mv tar архив блог html',
 5:'tree ls скрытые файлы снимок дерево /home домашняя папка',
 6:'ln ссылки мягкая символическая жёсткая inode',
 7:'поиск find locate grep which whereis отчёт',
 8:'пользователь группы root sudo пароль groups id',
 9:'пользователи группы adduser блокировка учётные записи',
 10:'права chmod chown владелец доступ скрипт',
 11:'права доступа sgid suid sticky bit sudo группы',
 12:'umask права группы рабочие папки',
 13:'apt dpkg пакеты установка Debian',
 14:'nginx http веб сервер systemctl порт 80',
 15:'systemd systemctl автозагрузка python http 8080 служба аудит',
 16:'nginx http html кодировка utf-8 systemctl журналы',
 17:'логи журналы tar grep архив nginx access.log',
 18:'логи регулярные выражения grep журналы nginx',
 19:'поиск отчёт grep файлы каталоги',
 20:'сети сеть bind bind9 dns днс зоны dig nslookup ptr',
 21:'php php-fpm wordpress вордпресс mariadb sql nginx блог',
 22:'сети сеть dns ssh ip маршруты порты ping traceroute curl',
 23:'сети сеть firewall ufw ssh доступ порты',
 24:'сети сеть ssh ключи fail2ban ufw порт 2222',
 25:'сети сеть samba smb smbclient шара общие папки',
 26:'bash скрипт архив tar аргументы backup бэкап',
 27:'bash sudo cron бэкап backup резервное копирование',
 28:'mysql sql дамп mysqldump backup бэкап архив восстановление',
 29:'bash скрипт мониторинг ssh отчёт',
 30:'cpu процессы nice renice приоритет pid',
 31:'процессы ionice nice cron приоритет pid',
 32:'библиотеки ldconfig кэш кеш',
 33:'ssh systemd systemctl oneshot cron процессы журнал',
 34:'debian apt пакеты веб сервер nginx',
 35:'диск разделы fdisk gpt lsblk mkfs ext4',
 36:'диск mount fstab uuid разделы монтирование',
 37:'диск ext4 fsck e2fsck восстановление lsblk',
 38:'диск загрузка rescue emergency fstab findmnt восстановление',
 39:'диски raid raid1 mdadm зеркало отказоустойчивость',
 40:'диски lvm тома pv vg lv loop losetup',
 41:'диски разделы lvm тома',
 42:'debian ssh ключи uefi разметка разделы установка система',
 43:'сети сеть виртуализация virtualbox proxmox ssh ключи блог tar архив',
 44:'телефония asterisk pjsip sip голосовая почта звонки',
 45:'телефония freepbx ivr голосовое меню время расписание',
 46:'почта почтовый сервер stalwart roundcube smtp imap аудит отчёт mail-lab dns',
 47:'zabbix мониторинг mariadb mysql агент триггер метрики',
 48:'zabbix мониторинг userparameter шаблон видео обработчик журнал очередь',
 49:'nginx php php-fpm mysql mariadb sql http https tls ssl сертификат daymayr финал'
}
const boundaries={
 43:['Proxmox показан в разборе. Здесь две готовые ВМ VirtualBox.','Связь в обе стороны, вход по SSH, записку, nano, страницы и архив блога.'],
 45:['Аслан разбирает другой заказ. Внутри pbx-01 открой Debian 12 amd64 и настрой FreePBX для istore.','Готовность АТС, номера, меню и маршруты в рабочее и нерабочее время. Для продаж в этой работе ждём 15 секунд.'],
 46:['Для ручной настройки почты и переписки с трёх адресов есть mail-lab. Домашку делай отдельно на mail-01.','Скрипт аудита, два отчёта, имя сервера и часовой пояс. Доставка писем в эти шесть проверок не входит.'],
 47:['В разборе ты ставишь Zabbix вручную. Здесь сервер на monitor-01 готовит кнопка «Подготовить задачу». Агент и базу на db-01 настраиваешь сам.','Связь с агентом, шаблон, метрику MariaDB с интервалом 15 секунд и настройки триггера High. Само срабатывание посмотри в Zabbix отдельно.'],
 48:['Аслан показывает обработку фотографий. На web-01 у тебя видеоконвертер, на monitor-01 — Zabbix.','Обработчик видео, агент, шаблон, очередь и мониторинг ошибок журнала.'],
 49:['«Мой магазин» показывает учебную витрину. В этой работе у тебя свой сайт на final-01.','Nginx, PHP, MariaDB, сайт, счётчик визитов, журналы и HTTPS. Корзина в демонстрационной витрине в зачёт не входит.']
}
const temporary={
 17:'Ночью web-01 переименовывает журналы Nginx. Не закончишь сегодня, завтра снова запиши строки access.log из первого шага.',
 22:'После перезапуска на client-01 могут пропасть /tmp/test_download.html и /tmp/network_summary.txt. Если их нет, снова скачай страницу и собери сводку.',
 29:'После перезапуска на linux-01 проверь /tmp/my_report.txt. Если файл пропал, ещё раз запусти свой скрипт с сохранением отчёта.',
 43:'После перезапуска на app-server проверь /tmp/blog_backup.tar.gz. Если его нет, собери архив заново из страниц в /var/www/blog.'
}
export function lessonIndex(n){
  if(!topics[n])throw Error('Missing Linux topic '+n)
  return {topics:topics[n],scope:boundaries[n],temporary:temporary[n]}
}
