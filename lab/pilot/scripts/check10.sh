cd /var/www/daymayr-project || exit 0
# У проекта и галереи владелец lena, группа web-team и режим 775
( [[ $(perms .) == lena:web-team:775 && $(perms gallery) == lena:web-team:775 && $(perms index.html) == lena:web-team:664 ]] ) >/dev/null 2>&1 && echo base
# www-data состоит в web-team и может писать в gallery
( member www-data web-team && asroot -u www-data test -w gallery && asroot -u www-data test -x gallery ) >/dev/null 2>&1 && echo gallery
# settings.php доступен только владельцу
( [[ $(perms settings.php) == lena:web-team:600 ]] && ! asroot -u www-data test -r settings.php ) >/dev/null 2>&1 && echo private
# backup.sh исполняется владельцем и группой, но не остальными
( [[ $(perms backup.sh) =~ ^lena:web-team:[57][57][0246]$ ]] && asroot -u lena test -x backup.sh && asroot -u www-data test -x backup.sh ) >/dev/null 2>&1 && echo exec
exit 0
