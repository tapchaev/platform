# Есть три файла блога
site=/var/www/daymayr-blog
( for name in index.html style.css app.js; do test -f "$site/$name" || exit 1; done ) >/dev/null 2>&1 && echo site
# Check the script as text. Never execute it or source it.
for f in blog_backup.sh backup.sh; do
 if [[ -f $f ]] && bash -n "$f" &&
   awk '!/^[[:space:]]*#/ {
     sub(/[[:space:]]+#.*/, "")
     if (index($0, "/var/www")) dir=1
     if (index($0, "daymayr-blog")) blog=1
     if (index($0, "/opt/backups")) target=1
   } END {exit !(dir&&blog&&target)}' "$f"; then
  echo script
  break
 fi
done
# Use the guest's date. Stream members to cmp without unpacking to the filesystem.
backup=/opt/backups/daymayr_blog_backup_$(date +%F).tar.gz
current_backup(){
  local list name entry
  [[ -f $backup && ! -L $backup ]] || return 1
  set -o pipefail
  list=$(timeout 6 tar -tzf "$backup" | head -n 501) || return 1
  [[ $(printf '%s\n' "$list" | wc -l) -le 500 ]] || return 1
  for name in index.html style.css app.js; do
    entry=$(printf '%s\n' "$list" | awk -F/ -v n="$name" '$NF==n {print}')
    [[ -n $entry && $entry != *$'\n'* && $entry != /* && /$entry != */../* ]] || return 1
    timeout 6 tar -tvzf "$backup" -- "$entry" | grep -q '^-' || return 1
    timeout 6 tar -xOzf "$backup" -- "$entry" | cmp -s - "$site/$name" || return 1
  done
}
( current_backup ) >/dev/null 2>&1 && echo archive
exit 0
