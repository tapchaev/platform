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
    function services(line, fields,n,i,j,unit) {
      gsub(/[=:;,()|]|—|–/," ",line)
      n=split(tolower(line),fields)
      for(i=1;i<=n;i++) {
        unit=fields[i]
        sub(/[.]service$/,"",unit)
        if(unit=="sshd") unit="ssh"
        if(unit!="ssh" && unit!="cron") continue
        j=i+1
        while(fields[j]~/^(-|is|state|status|статус|состояние|юнит)$/) j++
        if(fields[j]~/^(active|inactive|failed|activating|deactivating|reloading|maintenance|not-found|unknown|masked|running|stopped|dead|ok|активен|неактивен|остановлен|запущен|работает|отключен|сбой|ошибка)$/ ||
           (fields[j]~/^(не|НЕ)$/ && fields[j+1]~/^(активен|найден|запущен|работает)$/)) status[unit]=1
      }
    }
    function share(value) {
      sub(/%$/,"",value)
      sub(/,/,".",value)
      return value~/^[0-9]+([.][0-9]+)?$/ && value+0<=100
    }
    # Read named columns when supplied. Without a header allow the short
    # PID / share / name (or name / share) rows, an optional user, or ps aux.
    function processRow(i,col,pid,mem,name) {
      if($1!~/^[0-9]+$/ && $2!~/^[0-9]+$/ && /(^|[[:space:]])[Pp][Ii][Dd]([[:space:]]|$)/) {
        idCol=memCol=nameCol=0
        for(i=1;i<=NF;i++) {
          col=toupper($i)
          if(col=="PID") idCol=i
          if(col~/^%?(MEM|RAM)%?$/) memCol=i
          if(col~/^(COMMAND|CMD|COMM|NAME|ARGS|Имя|имя|ИМЯ|Команда|команда|КОМАНДА)$/) nameCol=i
        }
        return
      }
      if(idCol) {
        if(!memCol || !nameCol) return
        pid=$idCol; mem=$memCol; name=$nameCol
      } else if(NF>=11 && $2~/^[0-9]+$/ && $5~/^[0-9]+$/ && $6~/^[0-9]+$/) {
        pid=$2; mem=$4; name=$11
      } else {
        i=($1~/^[0-9]+$/ ? 1 : 2)
        pid=$i
        if(share($(i+1))) {mem=$(i+1); name=$(i+2)}
        else {name=$(i+1); mem=$(i+2)}
      }
      if(pid~/^[0-9]+$/ && pid+0>0 && share(mem) &&
         name~/[^[:digit:][:punct:][:space:]]/ && !seen[pid+0]++) total++
    }
    /Топ-5/ {part=5;next}
    part==5 && ($1~/^[0-9]+$/ || $2~/^[0-9]+$/ || /[Pp][Ii][Dd]/ || (idCol && $idCol~/^[0-9]+$/)) {processRow();next}
    /дисков/ {part=1}
    /памяти/ {part=2}
    /CPU/ && !/%CPU/ {part=3}
    /сервисов/ {part=4}
    (part==1||part==2) && /[0-9][0-9.,]*[[:space:]]*%/ {ok[part]=1}
    part==3 && /[Ll]oad|[Зз]агрузка|[Нн]агрузка|CPU/ && /[=:[:space:]][[:space:]]*[0-9]+([.,][0-9]+)?[[:space:]%]*$/ {ok[3]=1}
    part==4 {services($0)}
    END{if(!ok[1] || !ok[2] || !ok[3] || !status["ssh"] || !status["cron"] || total<5) exit 1}
  ' "$report"
) && echo report
program "$p/file_stats.sh" && echo stats
exit 0
