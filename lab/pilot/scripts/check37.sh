f=/var/lib/daymayr/37.img; p=/data/backup
# ext4 исправлена и отмечена clean
( asroot tune2fs -l "$f" | grep -Eq '^Filesystem state:[[:space:]]+clean$' ) >/dev/null 2>&1 && echo clean
# Подключён именно учебный образ 37
( dev=$(mountdev "$p") && asroot losetup -j "$f" | cut -d: -f1 | grep -Fxq "$dev" ) >/dev/null 2>&1 && echo mounted
# Данные в /data/backup сохранены
( asroot grep -Fxq DAYMAYR-37 "$p/order.txt" ) >/dev/null 2>&1 && echo data
# Система в обычном режиме
# It is always so on a fresh guest. Count it only after the repair, as its last step.
( [[ $(mountdev "$p") ]] && asroot tune2fs -l "$f" | grep -Eq '^Filesystem state:[[:space:]]+clean$' && active multi-user.target && ! active emergency.target && ! active rescue.target ) >/dev/null 2>&1 && echo boot
exit 0
