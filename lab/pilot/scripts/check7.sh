report=$(asroot cat /home/testuser/checklist.txt)
# Пользователь testuser читает отчёт
( asroot -u testuser test -r /home/testuser/checklist.txt ) >/dev/null 2>&1 && echo owner
# В первой строке указан путь к ping
( p=$(command -v ping) && grep -F 'Шаг 1' <<<"$report" | grep -Fq "$p" ) >/dev/null 2>&1 && echo ping
# Вторая строка содержит существующий путь Nginx
( pkg nginx && grep 'Шаг 2' <<<"$report" | grep -Eq '/(etc/nginx|usr/sbin/nginx|usr/share/(doc/)?nginx)' ) >/dev/null 2>&1 && echo nginx
# Есть индекс locate и числовой результат поиска конфигураций
( asroot locate -l 1 '*.conf' | grep -q . && grep -Eq 'Шаг 3[^0-9]*[1-9][0-9]*' <<<"$report" ) >/dev/null 2>&1 && echo index
# В четвёртой строке есть числовой результат поиска журналов
( grep -Eq 'Шаг 4[^0-9]*[0-9]+.*(/var/log|файл)' <<<"$report" ) >/dev/null 2>&1 && echo logs
exit 0
