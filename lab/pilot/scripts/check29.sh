p=$HOME/istore; [[ -f $p/server_monitor.sh ]] || p=/root/istore
f=$p/server_monitor.sh
# Run a syntax check, never the student's programs.
program(){
  asroot test -f "$1" && asroot test -x "$1" && asroot bash -n "$1" &&
    asroot grep -Eq '^[[:space:]]*[^#[:space:]]' "$1"
}
program "$f" && echo script
(
  for s in --help --disk --mem --output; do
    asroot grep -Ev '^[[:space:]]*#' "$f" | grep -Eq -- "$s([^[:alnum:]_-]|$)" || exit 1
  done
) >/dev/null 2>&1 && echo options
# Require readings, not just section names. Ignore the numbers inside "Топ-5" and "1 мин".
(
  report=/tmp/my_report.txt
  for s in 'дисков' 'памяти' 'CPU' 'сервисов' 'Топ-5'; do has "$s" "$report" || exit 1; done
  if active ssh && has '^\[ВНИМАНИЕ\][[:space:]]+sshd?(\.service)?([[:space:]]|:|$)' "$report"; then
    echo ssh-false-alarm
    exit 1
  fi
  asroot awk '
    /дисков/ {part=1}
    /памяти/ {part=2}
    /CPU/ && !/%CPU/ {part=3}
    /сервисов/ {part=4}
    /Топ-5/ {part=5;next}
    (part==1||part==2) && /[0-9][0-9.,]*[[:space:]]*%/ {ok[part]=1}
    part==3 && /[Ll]oad|[Зз]агрузка|[Нн]агрузка|CPU/ && /[=:[:space:]][[:space:]]*[0-9]+([.,][0-9]+)?[[:space:]%]*$/ {ok[3]=1}
    part==4 && /ssh(d)?([[:space:]:.]|$)/ {ok[4]=1}
    part==5 && NF>=3 && ($2~/^[0-9]+$/||$1~/^[0-9]+$/) {ok[5]=1}
    END{for(i=1;i<=5;i++) if(!ok[i])exit 1}
  ' "$report"
) && echo report
program "$p/file_stats.sh" && echo stats
exit 0
