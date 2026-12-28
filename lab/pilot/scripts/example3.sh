set -eu
cd /home/student
mkdir -p daymayr_store/{db/{current,backup},config,logs,scripts}
touch daymayr_store/scripts/init.sh
if [ ! -e daymayr_store/db/backup/database_dump.sql ]; then
  [ -e database_dump.sql ] && exit 40
  echo '-- MySQL dump for daymayr_store' >database_dump.sql
  mv database_dump.sql daymayr_store/db/backup/
fi
[ -e config.example ] || echo DB_HOST=localhost >config.example
cp -n config.example daymayr_store/config/config.prod
cp -Rn daymayr_store/config daymayr_store/logs/
