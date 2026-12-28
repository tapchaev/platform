p=/var/backups/saad_store
a=$(asroot find "$p" -maxdepth 1 -type f -name 'saad_store-backup-????-??-??.tar.gz' | sort | tail -1)
# MySQL отвечает, база saad_store_db содержит таблицу
( active mysql && sql saad_store_db 'SHOW TABLES' | grep -q . ) >/dev/null 2>&1 && echo mysql
# В сценарии есть дамп и правило ротации старше семи дней
( bash -n backup.sh && grep -q 'mysqldump' backup.sh && grep -Eq '\-mtime[ =]+\+7' backup.sh ) >/dev/null 2>&1 && echo script
# В датированном архиве есть index.html и config.php
( test -n "$a" && archive_has "$a" 'index\.html' 'config\.php' ) >/dev/null 2>&1 && echo files
# Внутри архива есть SQL с определением таблицы
( f=$(asroot tar -tzf "$a" | grep -E '\.sql$' | head -1);[[ -n $f && $f != -* ]] && asroot tar -xOzf "$a" -- "$f" | grep -Eiq 'CREATE TABLE' ) >/dev/null 2>&1 && echo dump
# Нет просроченных копий в каталоге учебного сайта
( test -n "$a" && [[ -z $(asroot find "$p" -name 'saad_store-backup-*.tar.gz' -mtime +7 -print -quit) ]] ) >/dev/null 2>&1 && echo age
exit 0
