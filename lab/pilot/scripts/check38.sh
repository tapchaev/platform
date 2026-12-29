f=/var/lib/daymayr/38.img
valid(){ awk -v f="$f" '
  /^[[:space:]]*#/ {next}
  {sub(/\/+$/,"",$2)}
  $1==f||$2=="/data" {entries++}
  $1==f&&$2=="/data"&&$3=="ext4"&&$4~/(^|,)defaults(,|$)/&&$4~/(^|,)loop(,|$)/&&$4~/(^|,)nofail(,|$)/&&$4!~/defualts|defauts|noauto/ {ok++}
  END {exit !(ok==1&&entries==1)}' "$1"; }
# Ошибка исправлена в учебной копии
( valid /var/lib/daymayr/fstab.38 ) >/dev/null 2>&1 && echo sample
# В fstab есть запись для образа 38
( valid /etc/fstab ) >/dev/null 2>&1 && echo fstab
# Образ 38 смонтирован в /data
( dev=$(mountdev /data) && asroot losetup -j "$f" | cut -d: -f1 | grep -Fxq "$dev" ) >/dev/null 2>&1 && echo mounted
# Содержимое образа доступно
( asroot grep -Fxq DAYMAYR-38 /data/order.txt && active multi-user.target ) >/dev/null 2>&1 && echo data
exit 0
