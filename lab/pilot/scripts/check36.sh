d=$(lsblk -brdno NAME,SIZE,TYPE |awk '$2==5368709120&&$3=="disk"{print "/dev/"$1"1";exit}')
p=/var/log/apache2
[[ -b $d ]] || exit 0
# Смонтирован первый раздел учебного диска
( [[ $(mountdev "$p") -ef $d ]] ) >/dev/null 2>&1 && echo mount
# Точка монтирования использует ext4
( [[ $(findmnt -rn -o FSTYPE --mountpoint "$p") == ext4 ]] ) >/dev/null 2>&1 && echo type
# В fstab указан UUID первого раздела
( mountuuid "$p" "$d" ) >/dev/null 2>&1 && echo persist
# Check nofail on the same unique entry that will mount the disk.
( mountuuid "$p" "$d" && findmnt --fstab -nr -o OPTIONS --mountpoint "$p" |
    awk '$0~/(^|,)nofail(,|$)/&&$0!~/(^|,)noauto(,|$)/{ok=1} END{exit !(NR==1&&ok)}' ) >/dev/null 2>&1 && echo auto
exit 0
