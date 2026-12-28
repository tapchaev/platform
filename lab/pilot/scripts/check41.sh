p=/mnt/storage1; dev=$(mountdev "$p"); lv=/dev/vg_storage/lv_data
# Раздел loop с ext4 на /mnt/storage1
( [[ $dev =~ ^/dev/loop[0-9]+p[0-9]+$ && $(findmnt -rn -o FSTYPE --mountpoint "$p") == ext4 ]] ) >/dev/null 2>&1 && echo part
# В test.txt есть заданная строка
( asroot grep -Fxq 'saad_store test data' "$p/test.txt" ) >/dev/null 2>&1 && echo file
# Задан UUID и nofail для /mnt/storage1
( mountuuid "$p" "$dev" && findmnt --fstab -nr -o OPTIONS --mountpoint "$p" | grep -Eq '(^|,)nofail(,|$)' ) >/dev/null 2>&1 && echo persist
# lv_data на 100 МиБ в vg_storage
( [[ $(asroot blockdev --getsize64 "$lv") == 104857600 ]] && asroot pvs --noheadings -o vg_name,pv_name | awk '$1=="vg_storage"&&$2~/^\/dev\/loop/{ok=1}END{exit !ok}' ) >/dev/null 2>&1 && echo lv
# Логический том ext4 на /mnt/lvm_data
( [[ $(mountdev /mnt/lvm_data) -ef $lv && $(findmnt -rn -o FSTYPE --mountpoint /mnt/lvm_data) == ext4 ]] ) >/dev/null 2>&1 && echo mounted
exit 0
