cd filemaster || exit 0
# Созданы дерево, файл конфигурации и заглушки
( [[ -d logs && -f scripts/analyze.sh && -f reports/daily_report.txt ]] && grep -q LOG_LEVEL=debug scripts/config.env && grep -q OUTPUT_DIR=./reports scripts/config.env ) >/dev/null 2>&1 && echo structure
# Count records, including a final line without a newline. Require actual readings.
metrics(){
  [[ -f data/raw/metrics.txt && -r data/raw/metrics.txt ]] && awk '
    function reading(s,k){return s ~ ("^" k "=[0-9]+$") && substr(s,length(k)+2)+0<=100}
    function validDay(date, a,y,m,d,last) {
      if (date !~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/) return 0
      split(date,a,"-"); y=a[1]+0; m=a[2]+0; d=a[3]+0
      last=(m==2 ? 28+(y%4==0 && (y%100!=0 || y%400==0)) : (m==4||m==6||m==9||m==11 ? 30 : 31))
      return y>0 && m>=1 && m<=12 && d>=1 && d<=last
    }
    NF!=5 || !validDay($1) || $2 !~ /^([01][0-9]|2[0-3]):[0-5][0-9]$/ ||
      !reading($3,"cpu") || !reading($4,"mem") || !reading($5,"disk") {exit 1}
    END{if(NR!=10)exit 1}
  ' data/raw/metrics.txt
}
events(){
  [[ -f data/raw/events.log && -r data/raw/events.log ]] && awk '!/^\[(INFO|WARNING|ERROR)\][[:space:]]+[^[:space:]]/ {exit 1} END{if(NR!=10)exit 1}' data/raw/events.log
}
metrics && events && echo raw
# A final line ending does not change the report.
matches_report(){
  [[ -s $1 ]] && cmp -s - <(awk '{print}' "$1")
}
# В отчёте три ошибки из журнала
( [[ $(grep -c '^\[ERROR\]' data/raw/events.log) == 3 ]] && grep '^\[ERROR\]' data/raw/events.log | matches_report reports/errors.txt ) >/dev/null 2>&1 && echo errors
# Второй отчёт содержит ошибки и предупреждения
( grep -q '^\[WARNING\]' data/raw/events.log && grep -q '^\[ERROR\]' data/raw/events.log &&
  grep -E '^\[(ERROR|WARNING)\]' data/raw/events.log | matches_report reports/issues.txt ) >/dev/null 2>&1 && echo issues
# The rows must be a permutation of the input. Equal CPU values may appear in any order.
if [[ -f data/processed/metrics_sorted.txt && -r data/processed/metrics_sorted.txt ]] &&
   metrics && cmp -s <(sort data/raw/metrics.txt) <(sort data/processed/metrics_sorted.txt) &&
   awk -F= 'NR>1 && $2+0>last {exit 1} {last=$2+0} END{if(NR!=10)exit 1}' data/processed/metrics_sorted.txt; then
  echo sort
fi
# Изменение оригинала не должно менять датированную копию.
archived(){
  [[ -f $2 && ! -L $2 && ! $1 -ef $2 ]] && same "$1" "$2"
}
( archived data/raw/metrics.txt data/archive/metrics_2024-01-15.txt && archived data/raw/events.log data/archive/events_2024-01-15.log ) >/dev/null 2>&1 && echo archive
exit 0
