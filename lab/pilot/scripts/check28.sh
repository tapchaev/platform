p=/var/backups/saad_store
a=$(recent "$p/saad_store-backup-")
# MySQL отвечает, база saad_store_db содержит таблицу
tables=$(sql saad_store_db 'SHOW TABLES') || tables=
( active mysql && [[ -n $tables ]] ) >/dev/null 2>&1 && echo mysql
# A copy counts only after it has been restored once, next to the live database.
restored=$(sql saad_store_restore 'SHOW TABLES') || restored=
# Tables without rows bring back an empty shop. Names alone prove nothing.
filled(){
  local t
  while IFS= read -r t; do
    [[ -n $t && $(sql "$1" "SELECT EXISTS(SELECT 1 FROM \`$t\`)") == 1 ]] && printf '%s\n' "$t"
  done <<< "$(sql "$1" "SELECT table_name FROM information_schema.tables WHERE table_schema='$1' AND table_type='BASE TABLE'")"
}
live=$(filled saad_store_db)
if [[ -n $tables && $restored == "$tables" ]]; then
  back=$(filled saad_store_restore)
  # Only tables that hold rows now must hold rows in the copy.
  if [[ -z $(comm -23 <(sort <<< "$live") <(sort <<< "$back")) ]]; then echo restore; else echo empty-restore; fi
fi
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
    awk -v expected="$tables" -v filled="$live" '
      BEGIN {n=split(expected,names,"\n");m=split(filled,full,"\n")}
      toupper(substr($0,1,40)) ~ /^[[:space:]]*(INSERT|REPLACE)[[:space:]]/ {
        line=substr($0,1,300)
        if(!match(tolower(line),/[[:space:]]into[[:space:]]+/))next
        line=substr(line,RSTART+RLENGTH)
        sub(/[[:space:](].*$/,"",line)
        gsub(/`/,"",line)
        sub(/^saad_store_db[.]/,"",line)
        rows[line]=1
      }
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
      END {if(!n)exit 1;for(k=1;k<=n;k++)if(!seen[names[k]])exit 1;for(k=1;k<=m;k++)if(!rows[full[k]])exit 3}
    '
  }
  while IFS= read -r f; do
    [[ $f == *.sql && $f != /* && /$f != */../* ]] || continue
    ( set -o pipefail; asroot timeout 6 tar -xOzf "$a" -- "$f" | schema_matches )
    case $? in 0) echo dump; break;; 3) echo empty-dump;; esac
  done <<< "$list"
  old=$(asroot find "$p" -maxdepth 1 -type f -name 'saad_store-backup-*.tar.gz' -mtime +7 -print -quit) && [[ -z $old ]] && echo age
fi
exit 0
