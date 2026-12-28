cd /srv/daymayr || exit 0
# Пользователи распределены по отделам, Анна в обеих группах
( member dev_anna developers && member dev_anna designers && member dev_boris developers && member design_vera designers && id intern_max ) >/dev/null 2>&1 && echo groups
# Код доступен разработчику, запись дизайнеру запрещена
( [[ $(perms code) == root:developers:770 ]] && asroot -u dev_boris test -w code && ! asroot -u design_vera test -w code ) >/dev/null 2>&1 && echo code
# В design могут писать Вера и Анна
( [[ $(perms design) == root:designers:775 ]] && asroot -u design_vera test -w design && asroot -u dev_anna test -w design ) >/dev/null 2>&1 && echo design
# shared и docs имеют заданных владельца и права
( [[ $(perms shared) == root:developers:775 && $(perms docs) == root:developers:755 ]] ) >/dev/null 2>&1 && echo shared
# В профиле стажёра задана маска 027
( asroot grep -Eq '^[[:space:]]*umask +0?027' /home/intern_max/.bashrc /home/intern_max/.profile ) >/dev/null 2>&1 && echo mask
# Созданы четыре файла проверки ролей
( asroot test -f code/app.py && asroot test -f code/main.py && test -f design/mockup.psd && test -f design/review.txt ) >/dev/null 2>&1 && echo files
exit 0
