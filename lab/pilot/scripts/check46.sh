# Inspect the files only. A report generator is never run by the grader.
if [[ -f audit/audit.sh && -s audit/audit.sh && -x audit/audit.sh ]] &&
   bash -n audit/audit.sh && grep -Eq '^[[:space:]]*[^#[:space:]]' audit/audit.sh; then
  echo script
fi
# The time zone may change between reports. Use filesystem times, not
# filename order. A filename is a tie-breaker on coarse filesystems.
shopt -s nullglob
latest=
previous=
newer(){
  [[ -z $2 || $1 -nt $2 || ( ! $2 -nt $1 && $1 > $2 ) ]]
}
for f in audit/audit_report_*.txt; do
  [[ -f $f && -s $f && ! -L $f ]] || continue
  stamp=$(printf '%s' "$f" | tr -cd '0-9')
  [[ $stamp =~ ^[0-9]{14}$ ]] || continue
  if newer "$f" "$latest"; then
    previous=$latest
    latest=$f
  elif newer "$f" "$previous"; then
    previous=$f
  fi
done
[[ -n $previous ]] && echo reports
[[ $(hostname) == mail.daymayr.test ]] && echo hostname
[[ $(timedatectl show -p Timezone --value) == Europe/Moscow ]] && echo tz
[[ -n $previous ]] || exit 0
# Check for readings in each section, allowing the ARM guest to omit model name.
readings(){
  awk '
    /Имя хоста/ {part=1}
    /IP-адреса/ {part=2}
    /Версия ОС/ {part=3}
    /Процессор/ {part=4}
    /Оперативная память/ {part=5}
    /Дисковое пространство/ {part=6}
    /Uptime и нагрузка/ {part=7}
    part==1 && ($0~/^[[:alnum:]][[:alnum:]._-]*$/ || $0~/Имя хоста[ :]+[[:alnum:]]/) {ok[1]=1}
    part==2 && ($0~/[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+/ || $0~/[a-fA-F0-9]+::[a-fA-F0-9]+/) {ok[2]=1}
    part==3 && /[0-9]/ {ok[3]=1}
    part==4 && /[1-9]/ {ok[4]=1}
    part==5 && /[0-9]/ {ok[5]=1}
    part==6 && /[0-9]/ {ok[6]=1}
    part==7 && /[0-9]/ {ok[7]=1}
    END{for(i=1;i<=7;i++) if(!ok[i])exit 1}
  ' "$1"
}
readings "$previous" && readings "$latest" && echo sections
awk '
  /Имя хоста/ {part=1}
  /IP-адреса|Версия ОС|Процессор|Оперативная память|Дисковое пространство|Uptime и нагрузка/ {part=0}
  part && /^[[:space:]]*(Имя хоста[[:space:]]*(:|=|—|-)[[:space:]]*)?mail[.]daymayr[.]test[[:space:]]*$/ {host=1}
  part && /^[[:space:]]*((Часовой пояс|Time zone|Timezone)[[:space:]]*(:|=|—|-)[[:space:]]*)?Europe\/Moscow[[:space:]]*$/ {zone=1}
  END {exit !(host&&zone)}
' "$latest" && echo final
exit 0
