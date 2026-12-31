report=$(asroot cat /home/testuser/checklist.txt)
# Пользователь testuser читает отчёт
( asroot -u testuser test -r /home/testuser/checklist.txt ) >/dev/null 2>&1 && echo owner
row(){ sed -nE "${1}s/^[[:space:]]*Шаг[[:space:]]+$1[[:space:]:]+//p" <<<"$report"; }
paths(){ row "$1" | tr '[:space:],;' '\n' | sed -E 's|[./]$||'; }
# Сверяем полные пути со списком на этой машине.
( p=$(command -v ping) && paths 1 | grep -Fxq "$p" ) >/dev/null 2>&1 && echo ping
( pkg nginx && whereis nginx | tr ' ' '\n' | grep '^/' | grep -Fxf - <(paths 2) ) >/dev/null 2>&1 && echo nginx
# Есть индекс locate и числовой результат поиска конфигураций
# The student's number is compared with the server, with room for files that changed since.
found(){
  local n d
  # Count alone or next to «найдено» / «файл». A time range is not a result.
  n=$(row "$1" | sed -nE 's/^(.*[[:space:]])?([0-9]{1,9})([[:space:]]+файл.*|[[:space:]]*)$/\2/p')
  [[ $n =~ ^[0-9]{1,9}$ ]] || return 1
  n=$((10#$n))
  d=$(( n>$2 ? n-$2 : $2-n ))
  (( n==$2 || (n>0 && $2>0 && d*10<=$2*2+50) ))
}
confs=$(asroot locate '*.conf' | wc -l)
( ((confs>0)) && found 3 "$confs" ) >/dev/null 2>&1 && echo index
# В четвёртой строке есть числовой результат поиска журналов
( row 4 | grep -Eq '/var/log|файл' && found 4 "$(asroot find /var/log -type f -mtime -3 | wc -l)" ) >/dev/null 2>&1 && echo logs
exit 0
