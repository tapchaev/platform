d=$(lsblk -brdno NAME,SIZE,TYPE |awk '$2==5368709120&&$3=="disk"{print "/dev/"$1;exit}')
[[ -b $d ]] || exit 0
# На дополнительном диске таблица GPT
( [[ $(asroot blkid -s PTTYPE -o value "$d") == gpt ]] ) >/dev/null 2>&1 && echo gpt
# Ровно два раздела
( [[ $(lsblk -rno TYPE "$d" | grep -cx part) == 2 ]] ) >/dev/null 2>&1 && echo parts
# Первый раздел около 2 ГиБ
( s=$(lsblk -bndo SIZE "$d"1) && ((s>=2100000000 && s<=2200000000)) ) >/dev/null 2>&1 && echo first
# Второй раздел занимает оставшиеся 3 ГиБ
( s=$(lsblk -bndo SIZE "$d"2) && ((s>=3150000000 && s<=3230000000)) ) >/dev/null 2>&1 && echo second
# На обоих разделах ext4
( [[ $(asroot blkid -s TYPE -o value "$d"1) == ext4 && $(asroot blkid -s TYPE -o value "$d"2) == ext4 ]] ) >/dev/null 2>&1 && echo ext
exit 0
