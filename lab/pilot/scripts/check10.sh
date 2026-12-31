cd /var/www/daymayr-project || exit 0
# Existing credits stay in the profile. A new attempt always uses the current rules.
gallery_group=$(perms gallery)
[[ -d gallery && ! -L gallery && -f index.html && ! -L index.html &&
   $(perms .) == lena:web-team:775 && $(perms index.html) == lena:web-team:664 &&
   $gallery_group =~ ^lena:(uploads|web-team):775$ ]] && echo base
if member www-data web-team; then
  echo editor-service
elif [[ $gallery_group == lena:uploads:775 && -d gallery && ! -L gallery ]] && member www-data uploads &&
     asroot -u www-data test -w gallery && asroot -u www-data test -x gallery &&
     ! asroot -u www-data test -w . && ! asroot -u www-data test -w index.html; then
  echo gallery
fi
( [[ -f backup.sh && ! -L backup.sh && $(perms backup.sh) =~ ^lena:web-team:[57][57][04]$ ]] &&
  asroot -u lena test -x backup.sh && ! asroot -u www-data test -x backup.sh &&
  ! asroot -u www-data test -w backup.sh ) >/dev/null 2>&1 && echo exec
( [[ -f settings.php && ! -L settings.php && $(perms settings.php) == lena:web-team:600 ]] &&
  ! asroot -u www-data test -r settings.php ) >/dev/null 2>&1 && echo private
exit 0
