report=$(asroot cat /home/testuser/checklist.txt)
# Пользователь testuser читает отчёт
( asroot -u testuser test -r /home/testuser/checklist.txt ) >/dev/null 2>&1 && echo owner
# В первой строке указан путь к ping
( p=$(command -v ping) && grep -F 'Шаг 1' <<<"$report" | grep -Fq "$p" ) >/dev/null 2>&1 && echo ping
# Вторая строка содержит существующий путь Nginx
( pkg nginx && grep 'Шаг 2' <<<"$report" | grep -Eq '/(etc/nginx|usr/sbin/nginx|usr/share/(doc/)?nginx)' ) >/dev/null 2>&1 && echo nginx
# Есть индекс locate и числовой результат поиска конфигураций
# The student's number is compared with the server, with room for files that changed since.
near(){ local d=$(( $1>$2 ? $1-$2 : $2-$1 )); (( $1>0 && d*10<=$2*2+50 )); }
found(){ local n; for n in $(grep -F "$1" <<<"$report" | sed "s/.*$1//" | grep -oE '[0-9]+'); do near "$((10#$n))" "$2" && return 0; done; return 1; }
confs=$(asroot locate '*.conf' | wc -l)
( ((confs>0)) && found 'Шаг 3' "$confs" ) >/dev/null 2>&1 && echo index
# В четвёртой строке есть числовой результат поиска журналов
( grep 'Шаг 4' <<<"$report" | grep -Eq '/var/log|файл' && found 'Шаг 4' "$(asroot find /var/log -type f -mtime -3 | wc -l)" ) >/dev/null 2>&1 && echo logs
exit 0
