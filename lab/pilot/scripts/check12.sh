cd /srv/daymayr || exit 0
# Пользователи распределены по отделам, Анна в обеих группах
( member dev_anna developers && member dev_anna designers && member dev_boris developers && member design_vera designers && member intern_max designers ) >/dev/null 2>&1 && echo groups
# SGID from the previous lesson is welcome on every team folder.
# Проверяем отказ внутри test. Сбой sudo сам по себе не доказывает запрет.
intern_limited(){
  ! member intern_max developers &&
    asroot -u intern_max test ! -r code &&
    asroot -u intern_max test ! -w code &&
    asroot -u intern_max test ! -x code
}
if [[ $(perms code) =~ ^root:developers:2?770$ ]] &&
   asroot -u dev_boris test -w code && asroot -u design_vera test ! -w code; then
  if intern_limited; then echo code; else echo intern-code; fi
fi
# В design могут писать Вера, Анна и Максим
( [[ $(perms design) =~ ^root:designers:2?775$ ]] && asroot -u design_vera test -w design && asroot -u dev_anna test -w design && asroot -u intern_max test -w design && asroot -u intern_max test -x design ) >/dev/null 2>&1 && echo design
# shared и docs имеют заданных владельца и права
( [[ $(perms shared) =~ ^root:developers:2?775$ && $(perms docs) =~ ^root:developers:2?755$ ]] ) >/dev/null 2>&1 && echo shared
# В профиле стажёра задана маска 027
# Inspect the last explicit setting per profile. Never source student code.
profile_mask(){
  local f
  for f in /home/intern_max/.bashrc /home/intern_max/.profile; do
    if asroot -u intern_max test -f "$f"; then
      asroot -u intern_max awk '
        /^[[:space:]]*umask[[:space:]]+/ {
          defined=1
          ok=($0 ~ /^[[:space:]]*umask[[:space:]]+0?027[[:space:]]*;?[[:space:]]*($|[[:space:]]#)/)
        }
        END {if (defined) print ok+0}' "$f" || return 1
    fi
  done
}
( masks=$(profile_mask) && [[ $masks == 1 || $masks == $'1\n1' ]] ) >/dev/null 2>&1 && echo mask
# Созданы четыре файла проверки ролей
owns(){
  asroot test -f "$1" && ! asroot test -L "$1" && [[ $(perms "$1") == "$2":* ]]
}
( owns code/app.py dev_boris && owns code/main.py dev_anna &&
  owns design/mockup.psd design_vera && owns design/review.txt dev_anna ) >/dev/null 2>&1 && echo files
exit 0
