p=/var/log/nginx
# Предупреждения совпадают с выборкой из access.log
( test -s warnings.log && asroot grep WARNING "$p/access.log" | cmp -s - warnings.log && grep -q 'slow response' warnings.log && grep -q timeout warnings.log ) >/dev/null 2>&1 && echo warnings
# Архив содержит оба access.log и error.log в формате gz
( archive_has "$p/archived_logs.tar.gz" 'access\.log\.1\.gz' 'access\.log\.2\.gz' 'error\.log\.1\.gz' ) >/dev/null 2>&1 && echo archive
# Нет временной папки и исходных трёх gz рядом с архивом
( asroot test -s "$p/archived_logs.tar.gz" && for f in old_logs access.log.1.gz access.log.2.gz error.log.1.gz; do ! asroot test -e "$p/$f" || exit 1;done ) >/dev/null 2>&1 && echo clean
exit 0
