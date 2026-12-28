# Есть junior с домашним каталогом
( id junior && asroot test -d /home/junior ) >/dev/null 2>&1 && echo account
# Локальный пароль junior установлен
( asroot passwd -S junior | grep -q '^junior P ' ) >/dev/null 2>&1 && echo password
# junior состоит в sudo
( member junior sudo ) >/dev/null 2>&1 && echo group
# Политика sudo разрешает junior запустить whoami от root
( asroot sudo -n -l -U junior /usr/bin/whoami ) >/dev/null 2>&1 && echo policy
exit 0
