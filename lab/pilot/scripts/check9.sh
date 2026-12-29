# zarema.m состоит в developers
( member zarema.m developers ) >/dev/null 2>&1 && echo dev
# timur.a состоит в interns
( member timur.a interns ) >/dev/null 2>&1 && echo intern
# У vasiliy.k был пароль, он заблокирован, и срок учётки вышел.
# A new account without a password already looks locked, so ask for the hash behind «!».
lock=$(asroot awk -F: -v today="$(( $(date +%s)/86400 ))" '$1=="vasiliy.k" {
  if ($2 !~ /\$/) print "no-password"
  else if ($2 !~ /^!/) print "password-open"
  else if ($8=="" || $8>today) print "account-open"
  else print "locked"}' "${SHADOW:-/etc/shadow}")
[[ -n $lock ]] && echo "$lock"
# Отчёт содержит имена, обе группы и блокировку
( for s in zarema.m timur.a developers interns vasiliy.k заблокирован;do grep -Fq "$s" new_hr_report.txt || exit 1;done ) >/dev/null 2>&1 && echo report
exit 0
