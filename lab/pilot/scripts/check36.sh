d=$(lsblk -brdno NAME,SIZE,TYPE |awk '$2==5368709120&&$3=="disk"{print "/dev/"$1"1";exit}')
p=/var/log/apache2
[[ -b $d ]] || exit 0
# Смонтирован первый раздел учебного диска
( [[ $(mountdev "$p") -ef $d ]] ) >/dev/null 2>&1 && echo mount
# Точка монтирования использует ext4
( [[ $(findmnt -rn -o FSTYPE --mountpoint "$p") == ext4 ]] ) >/dev/null 2>&1 && echo type
# В fstab указан UUID первого раздела
( mountuuid "$p" "$d" ) >/dev/null 2>&1 && echo persist
# Автоматическое монтирование включено
( mountuuid "$p" "$d" && findmnt --fstab -nr -o OPTIONS --mountpoint "$p" | grep -Ev '(^|,)noauto(,|$)' | grep -q . ) >/dev/null 2>&1 && echo auto
exit 0
