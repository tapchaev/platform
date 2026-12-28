systemctl is-active --quiet mariadb && sudo -n mariadb -Nse 'SELECT 1' 2>/dev/null |grep -qx 1 && echo maria
if systemctl is-active --quiet zabbix-agent && systemctl is-enabled --quiet zabbix-agent; then echo agent; fi
exit 0
