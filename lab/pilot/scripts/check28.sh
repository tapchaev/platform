p=/var/backups/saad_store
a=$(recent "$p/saad_store-backup-")
# MySQL отвечает, база saad_store_db содержит таблицу
tables=$(sql saad_store_db 'SHOW TABLES') || tables=
( active mysql && [[ -n $tables ]] ) >/dev/null 2>&1 && echo mysql
# A copy counts only after it has been restored once, next to the live database.
restored=$(sql saad_store_restore 'SHOW TABLES') || restored=
[[ -n $tables && $restored == "$tables" ]] && echo restore
# Read the student's script without running it. Ignore examples in comment lines.
if [[ -f backup.sh ]] && bash -n backup.sh &&
   sed -e ':a' -e '/\\$/{N;s/\\\n/ /;ta' -e '}' backup.sh | awk '!/^[[:space:]]*#/ {
     sub(/[[:space:]]+#.*/, "")
     if ($0 ~ /(^|[[:space:]\/;&|])mysqldump([[:space:]]|$)/) dump=1
     gsub(/["\047]/,"")
     # The name must be in the same command: age alone would also delete the copies of others.
     if ($0 ~ /-mtime[ =]+[+]7([[:space:];]|$)/ &&
         $0 ~ /-delete([[:space:];]|$)|(-exec(dir)?|xargs)[[:space:]]+([^;]*[ \/])?rm[[:space:]]/) {
       if ($0 ~ /-i?name[[:space:]]+[^[:space:]]*(saad_store|[$])/) rotation=1
       else loose=1
     }
   } END {if(loose)print "loose-rotation"; exit !(dump && rotation && !loose)}'; then
  echo script
fi
# Accept both a flat archive and a nested site, but read only today's regular file.
current(){
  asroot test -f "$a" && ! asroot test -L "$a"
}
files_match(){
  local name member
  for name in index.html config.php; do
    member=$(printf '%s\n' "$list" | awk -F/ -v n="$name" '$NF==n {print}')
    [[ -n $member && $member != *$'\n'* && /$member != */../* ]] || return 1
    asroot timeout 6 tar -xOzf "$a" -- "$member" | asroot cmp -s - "/var/www/saad_store/$name" || return 1
  done
}
# No archiving, unpacking to disk or SQL import is performed by this probe.
if current && list=$(set -o pipefail; asroot timeout 6 tar -tzf "$a" | head -n 501) &&
   [[ $(printf '%s\n' "$list" | wc -l) -le 500 ]]; then
  ( set -o pipefail; files_match ) >/dev/null 2>&1 && echo files
  # Compare table names with this live database, without executing SQL from the archive.
  schema_matches(){
    awk -v expected="$tables" '
      BEGIN {n=split(expected,names,"\n")}
      toupper($0) ~ /^[[:space:]]*CREATE[[:space:]]+TABLE[[:space:]]+/ {
        line=$0
        sub(/^[[:space:]]*[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]+/,"",line)
        if(toupper(line)~/^IF[[:space:]]+NOT[[:space:]]+EXISTS[[:space:]]+/)
          sub(/^[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]+/,"",line)
        sub(/[[:space:](].*$/,"",line)
        gsub(/`/,"",line)
        sub(/^saad_store_db[.]/,"",line)
        if(line!="")seen[line]=1
      }
      END {if(!n)exit 1;for(k=1;k<=n;k++)if(!seen[names[k]])exit 1}
    '
  }
  while IFS= read -r f; do
    [[ $f == *.sql && $f != /* && /$f != */../* ]] || continue
    if ( set -o pipefail; asroot timeout 6 tar -xOzf "$a" -- "$f" | schema_matches ); then
      echo dump
      break
    fi
  done <<< "$list"
  old=$(asroot find "$p" -maxdepth 1 -type f -name 'saad_store-backup-*.tar.gz' -mtime +7 -print -quit) && [[ -z $old ]] && echo age
fi
exit 0
