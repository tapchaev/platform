p=/home/d.ivanov/catalog
# Есть d.ivanov с правильной домашней папкой
( getent passwd d.ivanov | cut -d: -f6 | grep -Fxq /home/d.ivanov ) >/dev/null 2>&1 && echo user
# Все три каталога доступны владельцу
( for d in projects styles images;do asroot -u d.ivanov test -x "$p/$d" || exit 1;done ) >/dev/null 2>&1 && echo dirs
# В site1 есть index.html, site2 пуст
( asroot test -f "$p/projects/site1/index.html" && asroot test -d "$p/projects/site2" && [[ -z $(asroot ls -A "$p/projects/site2") ]] ) >/dev/null 2>&1 && echo sites
# На месте .hidden_image.png
( asroot -u d.ivanov test -f "$p/images/.hidden_image.png" ) >/dev/null 2>&1 && echo hidden
exit 0
