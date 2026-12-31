d=$(lsblk -rno NAME,TYPE |awk '$2=="raid1"{print $1;exit}')
[[ $d =~ ^md[0-9]+$ ]] || exit 0
sys=/sys/block/$d/md; dev=/dev/$d
# Зеркало RAID 1 с двумя дисками
( [[ $(cat "$sys/level") == raid1 && $(cat "$sys/raid_disks") == 2 ]] && [[ $(lsblk -brsno TYPE,SIZE "$dev" | awk '$1=="disk"&&$2==2147483648{n++}END{print n}') == 2 ]] ) >/dev/null 2>&1 && echo raid
# Оба участника исправны, синхронизация завершена
( [[ $(cat "$sys/degraded") == 0 && $(cat "$sys/sync_action") == idle ]] && [[ $(grep -hl in_sync "$sys"/dev-*/state | wc -l) == 2 ]] ) >/dev/null 2>&1 && echo sync
# Массив ext4 смонтирован в /srv/backup
( [[ $(mountdev /srv/backup) -ef $dev && $(asroot blkid -s TYPE -o value "$dev") == ext4 ]] ) >/dev/null 2>&1 && echo mounted
# One active definition for this array. Other arrays and comments do not count.
( uuid=$(asroot mdadm --detail --export "$dev"|sed -n 's/^MD_UUID=//p') && [[ -n $uuid ]] &&
  asroot awk -v uuid="$uuid" '
    { sub(/#.*/, "") }
    toupper($1)=="ARRAY" {
      for (i=2;i<=NF;i++) if (tolower($i)=="uuid=" tolower(uuid)) found++
    }
    END { exit !(found==1) }
  ' /etc/mdadm/mdadm.conf ) >/dev/null 2>&1 && echo config
# UUID ext4 в fstab
( mountuuid /srv/backup "$dev" && findmnt --fstab -nr -o OPTIONS --mountpoint /srv/backup |
    awk '$0~/(^|,)noauto(,|$)/{bad=1} END{exit !(NR==1&&!bad)}' ) >/dev/null 2>&1 && echo auto
exit 0
