cd "$HOME/project_catalog" || exit 0
# Стили и скрипт находятся в css и js
( [[ -f css/style.css && -f js/script.js ]] ) >/dev/null 2>&1 && echo assets
# В images находятся три исходных снимка
( [[ -f images/photo1.jpg && -f images/photo2.png && -f images/photo3.gif ]] ) >/dev/null 2>&1 && echo photos
# В catalog находятся три страницы
( [[ -f catalog/index.html && -f catalog/about.html && -f catalog/contacts.html ]] ) >/dev/null 2>&1 && echo html
# Предпросмотр совпадает с photo1.jpg и является отдельным файлом
( [[ -f catalog/preview.jpg && ! -L catalog/preview.jpg && ! catalog/preview.jpg -ef images/photo1.jpg ]] && cmp -s images/photo1.jpg catalog/preview.jpg ) >/dev/null 2>&1 && echo copy
# Все восемь файлов перемещены из корня
( [[ -f css/style.css && -f js/script.js && -f images/photo1.jpg && -f images/photo2.png && -f images/photo3.gif && -f catalog/index.html && -f catalog/about.html && -f catalog/contacts.html ]] && ! ls -d style.css script.js photo1.jpg photo2.png photo3.gif index.html about.html contacts.html 2>/dev/null | grep -q . ) >/dev/null 2>&1 && echo moved
exit 0
