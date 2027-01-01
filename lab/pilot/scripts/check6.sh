cd /srv/data || exit 0
# Исходный скрипт исполняемый и проходит проверку синтаксиса
( test -x /usr/local/bin/backup_script && test -s /usr/local/bin/backup_script && bash -n /usr/local/bin/backup_script ) >/dev/null 2>&1 && echo script
# Ссылка backup ведёт к backup_script
( [[ -L backup && backup -ef /usr/local/bin/backup_script ]] ) >/dev/null 2>&1 && echo soft
# В data.conf заданы каталог и срок хранения
( grep -qx 'backup_dir=/var/backups' data.conf && grep -qx 'retention_days=7' data.conf ) >/dev/null 2>&1 && echo data
# У двух обычных файлов совпадают устройство и inode
( [[ -f data.conf && ! -L data.conf && ! -L data.conf.backup && data.conf -ef data.conf.backup ]] ) >/dev/null 2>&1 && echo hard
# Копия имеет собственный inode и те же данные на момент сдачи.
( [[ -f data.conf && -f data.conf.bak && ! -L data.conf.bak && ! data.conf -ef data.conf.bak ]] && cmp -s data.conf data.conf.bak ) >/dev/null 2>&1 && echo copy
exit 0
