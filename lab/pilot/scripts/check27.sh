f=blog_backup.sh; test -f "$f" || f=backup.sh
# Есть три файла блога
( for f in index.html style.css app.js;do test -f "/var/www/daymayr-blog/$f" || exit 1;done ) >/dev/null 2>&1 && echo site
# Скрипт прошёл bash -n и содержит путь к блогу
( bash -n "$f" && grep -q '/var/www/daymayr-blog' "$f" && grep -q /opt/backups "$f" ) >/dev/null 2>&1 && echo script
# Архив daymayr_blog_backup с датой содержит HTML, CSS и JS
( for a in /opt/backups/daymayr_blog_backup_????-??-??.tar.gz;do archive_has "$a" 'index\.html' 'style\.css' 'app\.js' && exit 0;done;exit 1 ) >/dev/null 2>&1 && echo archive
exit 0
