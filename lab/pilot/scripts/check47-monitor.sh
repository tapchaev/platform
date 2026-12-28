systemctl is-active --quiet zabbix-server && echo zabbix
timeout 4 zabbix_get -s 192.168.56.40 -k agent.ping 2>/dev/null | grep -qx 1 && echo probe
sql(){ sudo -n mariadb -N -B zabbix -e "$1" 2>/dev/null; }
h=$(sql "SELECT h.hostid FROM hosts h JOIN interface i ON i.hostid=h.hostid WHERE h.status=0 AND i.type=1 AND i.ip='192.168.56.40' AND i.port='10050' AND i.main=1 AND i.useip=1 LIMIT 1")
[[ "$h" =~ ^[0-9]+$ ]] || exit 0
echo host
sql "SELECT t.host FROM hosts_templates x JOIN hosts t ON x.templateid=t.hostid WHERE x.hostid=$h" | grep -Fxq 'Linux by Zabbix agent' && echo template
for proc in mariadbd mysqld; do
 read -r i interval < <(sql "SELECT itemid,delay FROM items WHERE hostid=$h AND key_='proc.num[$proc]' AND type=0 AND status=0 AND value_type=3 LIMIT 1")
 [[ "$i" =~ ^[0-9]+$ ]] || continue
 case "$interval" in 15|15s) echo item ;; *) echo wrong-interval ;; esac
 sql "SELECT value FROM history_uint WHERE itemid=$i AND clock BETWEEN UNIX_TIMESTAMP()-180 AND UNIX_TIMESTAMP()+5 ORDER BY clock DESC LIMIT 1" |grep -Eq '^[1-9][0-9]*$' && echo fresh
 sql "SELECT t.expression,f.functionid FROM triggers t JOIN functions f ON t.triggerid=f.triggerid WHERE f.itemid=$i AND t.priority=4 AND t.status=0 AND f.name='last'" |awk '{expr=$1; if(expr=="{"$2"}=0"||expr=="{"$2"}<1")print "trigger"}'
done
exit 0
