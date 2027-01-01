p=/home/d.ivanov/catalog
# Есть d.ivanov с правильной домашней папкой
( getent passwd d.ivanov | cut -d: -f6 | grep -Fxq /home/d.ivanov ) >/dev/null 2>&1 && echo user
# Проверяем доступ разработчика без пробной записи в его дерево.
workdir(){
  asroot -u d.ivanov find "$1" -maxdepth 0 -type d -readable -writable -executable -print | grep -Fxq -- "$1"
}
# Пользователю d.ivanov доступны catalog, projects, images и styles
( workdir "$p" && for d in projects styles images; do workdir "$p/$d" || exit 1; done ) && echo dirs
# Обе папки сайтов доступны. В site1 есть index.html, site2 пуст
( workdir "$p/projects/site1" && asroot -u d.ivanov test -f "$p/projects/site1/index.html" &&
  workdir "$p/projects/site2" &&
  entry=$(asroot -u d.ivanov find "$p/projects/site2" -mindepth 1 -printf x -quit) && [[ -z $entry ]] ) && echo sites
# На месте .hidden_image.png
( asroot -u d.ivanov test -f "$p/images/.hidden_image.png" ) >/dev/null 2>&1 && echo hidden
exit 0
