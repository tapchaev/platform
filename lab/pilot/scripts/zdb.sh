set -euo pipefail
systemctl enable --now mariadb
if [ ! -e /etc/zabbix/zabbix_agentd.conf.daymayr-original ]; then
 grep -qx 'Server=127.0.0.1' /etc/zabbix/zabbix_agentd.conf || exit 40
 cp -p /etc/zabbix/zabbix_agentd.conf /etc/zabbix/zabbix_agentd.conf.daymayr-original
 sed -i -e 's/^Server=.*/Server=192.168.56.30/' -e 's/^ServerActive=.*/ServerActive=192.168.56.30/' -e 's/^Hostname=.*/Hostname=saad_store DB Backup/' /etc/zabbix/zabbix_agentd.conf
fi
systemctl enable --now zabbix-agent
systemctl restart zabbix-agent
