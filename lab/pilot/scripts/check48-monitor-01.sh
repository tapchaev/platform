z(){ asroot mariadb -N -B zabbix -e "$1"; }
ip=192.168.56.10
# Сервер Zabbix работает и получает agent.ping
( active zabbix-server && timeout 4 zabbix_get -s "$ip" -k agent.ping | grep -Fxq 1 ) >/dev/null 2>&1 && echo server
# Агент возвращает число файлов в очереди
( timeout 4 zabbix_get -s "$ip" -k videoarchive.incoming.size | grep -Eq '^[0-9]+$' ) >/dev/null 2>&1 && echo queue
h=$(z "SELECT h.hostid FROM hosts h JOIN interface i ON i.hostid=h.hostid JOIN hosts_templates l ON l.hostid=h.hostid JOIN hosts t ON t.hostid=l.templateid WHERE t.host='VideoConverter Monitor' AND h.status=0 AND i.type=1 AND i.ip='$ip' AND i.useip=1 LIMIT 1")
# На узле .10 привязан VideoConverter Monitor
( [[ $h =~ ^[0-9]+$ ]] ) >/dev/null 2>&1 && echo template
[[ $h =~ ^[0-9]+$ ]] || exit 0
item(){ z "SELECT itemid FROM items WHERE hostid=$h AND templateid IS NOT NULL AND status=0 AND $1 LIMIT 1"; }
trigger(){ [[ $1 =~ ^[0-9]+$ ]] && z "SELECT REPLACE(t.expression,' ',''),f.functionid,f.name,f.parameter FROM triggers t JOIN functions f ON t.triggerid=f.triggerid WHERE f.itemid=$1 AND t.status=0"; }
# A literal dot may be escaped in the process pattern. Avoid SQL mode
# differences in the handling of backslashes.
p=$(item "key_ IN ('proc.num[python3,,,video_converter.py]',CONCAT('proc.num[python3,,,video_converter',CHAR(92),'.py]'))")
q=$(item "key_='videoarchive.incoming.size'")
e=$(item "type=7 AND key_ LIKE 'log[/var/log/video_converter_errors.log,%'")
# Триггер срабатывает на отсутствие процесса
( trigger "$p" | awk '$3=="last"&&($1=="{"$2"}=0"||$1=="{"$2"}<1"){ok=1}END{exit !ok}' ) >/dev/null 2>&1 && echo process
# Триггер срабатывает при очереди больше 50
( trigger "$q" | awk '$3=="last"&&($1=="{"$2"}>50"||$1=="{"$2"}>=51"){ok=1}END{exit !ok}' ) >/dev/null 2>&1 && echo limit
# Есть активная метрика лога и триггер на ERROR
ekey=$([[ $e =~ ^[0-9]+$ ]] && z "SELECT key_ FROM items WHERE itemid=$e")
# «and nodata(...)=0» closes the alarm when errors stop. It is a better trigger, not a wrong one.
( trigger "$e" | awk -v key="$ekey" '
    {expr[NR]=$1; id=$2; gsub(/[()]|\\[nrt]/,"",expr[NR])}
    $3=="find"&&/ERROR/ {find[id]=1}
    $3=="nodata" {quiet[id]=1}
    END {
      # The key already keeps only ERROR lines, so «something arrived» is the same alarm.
      if (key~/,.*ERROR/) for (i=1;i<=NR;i++) for (q in quiet) if (expr[i]=="{" q "}=0") ok=1
      for (i=1;i<=NR;i++) for (f in find) {
        hit="{" f "}=1"
        if (expr[i]==hit) ok=1
        for (q in quiet) { calm="{" q "}=0"; if (expr[i]==hit "and" calm || expr[i]==calm "and" hit) ok=1 }
      }
      exit !ok
    }' ) >/dev/null 2>&1 && echo error
# Обе числовые метрики обновились за 3 минуты
( [[ $p =~ ^[0-9]+$ && $q =~ ^[0-9]+$ && $(z "SELECT COUNT(DISTINCT itemid) FROM history_uint WHERE itemid IN ($p,$q) AND clock BETWEEN UNIX_TIMESTAMP()-180 AND UNIX_TIMESTAMP()+5") == 2 ]] ) >/dev/null 2>&1 && echo fresh
exit 0
