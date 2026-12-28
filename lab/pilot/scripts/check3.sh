cd /home/student || exit 1
D=daymayr_store
[[ -d $D && -d $D/logs && -d $D/config && -d $D/scripts ]] && echo dirs
[[ -d $D/db/backup && -d $D/db/current ]] && echo dbdirs
[[ -f $D/scripts/init.sh && ! -s $D/scripts/init.sh ]] && echo init
[[ ! -e database_dump.sql && -f $D/db/backup/database_dump.sql ]] && grep -Fxq -- '-- MySQL dump for daymayr_store' "$D/db/backup/database_dump.sql" && echo dump
[[ -f config.example && -f $D/config/config.prod ]] && grep -Fxq 'DB_HOST=localhost' config.example && cmp -s config.example "$D/config/config.prod" && echo copy
[[ -f $D/logs/config/config.prod ]] && diff -qr "$D/config" "$D/logs/config" >/dev/null && echo logs
exit 0
