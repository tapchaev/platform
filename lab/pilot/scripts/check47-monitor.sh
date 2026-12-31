systemctl is-active --quiet zabbix-server && echo zabbix
timeout 4 zabbix_get -s 192.168.56.40 -k agent.ping 2>/dev/null | grep -qx 1 && echo probe
sql(){ sudo -n mariadb -N -B zabbix -e "$1" 2>/dev/null; }
h=$(sql "SELECT h.hostid FROM hosts h JOIN interface i ON i.hostid=h.hostid WHERE h.status=0 AND i.type=1 AND i.ip='192.168.56.40' AND i.port='10050' AND i.main=1 AND i.useip=1 LIMIT 1")
[[ "$h" =~ ^[0-9]+$ ]] || exit 0
echo host
sql "SELECT t.host FROM hosts_templates x JOIN hosts t ON x.templateid=t.hostid WHERE x.hostid=$h" | grep -Fxq 'Linux by Zabbix agent' && echo template
# Choose one item. A fresh value from mariadbd cannot confirm a trigger on mysqld.
best=-1
chosen=()
for proc in mariadbd mysqld; do
 read -r i interval < <(sql "SELECT itemid,delay FROM items WHERE hostid=$h AND key_='proc.num[$proc]' AND type=0 AND status=0 AND value_type=3 LIMIT 1")
 [[ "$i" =~ ^[0-9]+$ ]] || continue
 score=0
 case "$interval" in
   15|15s) signals=(item); score=3 ;;
   *) signals=(wrong-interval) ;;
 esac
 sql "SELECT value FROM history_uint WHERE itemid=$i AND clock BETWEEN UNIX_TIMESTAMP()-180 AND UNIX_TIMESTAMP()+5 ORDER BY clock DESC,ns DESC LIMIT 1" |grep -Eq '^[1-9][0-9]*$' && { signals+=(fresh); score=$((score+2)); }
 sql "SELECT t.expression,f.functionid FROM triggers t JOIN functions f ON t.triggerid=f.triggerid WHERE f.itemid=$i AND t.priority=4 AND t.status=0 AND f.name='last'" |awk '
   {id=$NF; $NF=""; expr=$0; gsub(/[[:space:]()]/,"",expr)
    if(expr=="{"id"}=0"||expr=="{"id"}<1")ok=1}
   END{exit !ok}' &&
   { signals+=(trigger); score=$((score+2)); }
 if ((score>best)); then
   chosen=("${signals[@]}")
   best=$score
 fi
 ((best==7)) && break
done
if ((best>=0)); then printf '%s\n' "${chosen[@]}"; fi
exit 0
