dev=/dev/vg_daymayr/lv_app_logs; p=/mnt/app_logs
# Два loop-устройства в vg_daymayr
( asroot pvs --noheadings -o vg_name,pv_name | awk '$1=="vg_daymayr"&&$2~/^\/dev\/loop/{n++}END{exit n!=2}' ) >/dev/null 2>&1 && echo pv
# Том lv_app_logs вырос до 300 МиБ
( [[ $(asroot blockdev --getsize64 "$dev") == 314572800 ]] ) >/dev/null 2>&1 && echo lv
# Том смонтирован в /mnt/app_logs
( [[ $(mountdev "$p") -ef $dev && $(findmnt -rn -o FSTYPE --mountpoint "$p") == ext4 ]] ) >/dev/null 2>&1 && echo mounted
# Файловая система расширена вместе с томом
( [[ $(mountdev "$p") -ef $dev ]] && df -B1 --output=size "$p" | awk 'NR==2{exit $1<275000000 || $1>314572800}' ) >/dev/null 2>&1 && echo expanded
exit 0
