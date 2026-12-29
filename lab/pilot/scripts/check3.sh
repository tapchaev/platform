cd /home/student || exit 1
D=daymayr_store
[[ -d $D && -d $D/logs && -d $D/config && -d $D/scripts ]] && echo dirs
[[ -d $D/db/backup && -d $D/db/current ]] && echo dbdirs
[[ -f $D/scripts/init.sh && ! -s $D/scripts/init.sh ]] && echo init
[[ ! -e database_dump.sql && -f $D/db/backup/database_dump.sql ]] && grep -Fxq -- '-- MySQL dump for daymayr_store' "$D/db/backup/database_dump.sql" && echo dump
original=config.example
copy=$D/config/config.prod
saved=$D/logs/config/config.prod
# An additional name for the same file cannot protect the original.
if [[ -f $original && -f $copy ]]; then
 if [[ -L $original || -L $D/config || -L $copy || $original -ef $copy ]]; then
  echo linked-config
 elif grep -Fxq 'DB_HOST=localhost' "$original" && cmp -s "$original" "$copy"; then
  echo copy
 fi
fi
if [[ -f $copy && -f $saved ]]; then
 if [[ -L $copy || -L $D/logs || -L $D/logs/config || -L $saved || $copy -ef $saved || $original -ef $saved ]]; then
  echo linked-logs
 elif diff -qr "$D/config" "$D/logs/config" >/dev/null; then
  echo logs
 fi
fi
exit 0
