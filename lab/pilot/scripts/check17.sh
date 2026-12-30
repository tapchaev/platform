p=/var/log/nginx
a=$p/archived_logs.tar.gz
# Every night the system renames access.log to access.log.1, later packs it. Yesterday's correct
# work must survive that, so look for the same lines in each generation of the journal.
warnings(){
  local f
  grep -q 'slow response' warnings.log && grep -q timeout warnings.log || return 1
  for f in $(asroot ls "$p" | grep -E '^access\.log(\.[0-9]+(\.gz)?)?$'); do
    asroot gzip -dcf "$p/$f" | grep WARNING | cmp -s - warnings.log && return
  done
  return 1
}
# Предупреждения совпадают с выборкой из access.log
( test -s warnings.log && warnings ) >/dev/null 2>&1 && echo warnings
# Архив содержит оба access.log и error.log в формате gz
( archive_has "$a" 'access\.log\.1\.gz' 'access\.log\.2\.gz' 'error\.log\.1\.gz' ) >/dev/null 2>&1 && echo archive
# A rotated journal may take the old name again. Only the same bytes mean a file left behind.
left(){
  local member
  asroot test -e "$p/$1" || return 1
  member=$(asroot tar -tzf "$a" | awk -F/ -v n="$1" '$NF==n {print; exit}')
  [[ -n $member ]] || return 0
  asroot tar -xOzf "$a" -- "$member" | asroot cmp -s - "$p/$1"
}
# Нет временной папки и исходных трёх gz рядом с архивом
( asroot test -s "$a" && ! asroot test -e "$p/old_logs" && for f in access.log.1.gz access.log.2.gz error.log.1.gz; do ! left "$f" || exit 1; done ) >/dev/null 2>&1 && echo clean
exit 0
