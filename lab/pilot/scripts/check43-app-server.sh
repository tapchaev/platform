# app-server видит db-server
( ping -c 2 -W 2 10.10.10.3 ) >/dev/null 2>&1 && echo link
# На app-server установлен nano
( pkg nano ) >/dev/null 2>&1 && echo nano
# На app-server есть результат сетевого теста
( asroot grep -Fxq 'Сеть работает!' /root/network_test.txt ) >/dev/null 2>&1 && echo data
# На трёх страницах блога есть заголовки
pages=true
for f in index about contact; do
  file="/var/www/blog/$f.html"
  if [[ ! -f $file ]]; then
    echo "missing:$f"
    pages=false
  elif ! grep -Eiq '<h[1-6][^>]*>[^<]+</h[1-6]>' "$file"; then
    echo "heading:$f"
    pages=false
  fi
done
if [[ $pages == true ]]; then echo pages; fi
# Архив содержит три страницы
( archive_has /tmp/blog_backup.tar.gz 'index\.html' 'about\.html' 'contact\.html' ) >/dev/null 2>&1 && echo archive
exit 0
