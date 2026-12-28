set -euo pipefail
umask 077
export DEBIAN_FRONTEND=noninteractive
systemctl enable --now mariadb
if [[ ! -e /root/.daymayr-db ]]; then
 if mariadb -Nse 'SHOW DATABASES' |grep -Fxq zabbix || [ -e /etc/zabbix/web/zabbix.conf.php ]; then echo "Existing configuration"; exit 40; fi
 openssl rand -hex 24 > /root/.daymayr-db
fi
pw=$(cat /root/.daymayr-db)
mariadb <<SQL
CREATE DATABASE IF NOT EXISTS zabbix CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER IF NOT EXISTS 'zabbix'@'localhost' IDENTIFIED BY '$pw';
GRANT ALL ON zabbix.* TO 'zabbix'@'localhost';
SQL
if ! mariadb zabbix -Nse 'SELECT COUNT(*) FROM users' >/dev/null 2>&1; then
 zcat /usr/share/zabbix-sql-scripts/mysql/server.sql.gz | mariadb --default-character-set=utf8mb4 zabbix
fi
if [ ! -e /etc/zabbix/zabbix_server.d/daymayr.conf ]; then
 printf 'DBPassword=%s\nCacheUpdateFrequency=10\n' "$pw" >/etc/zabbix/zabbix_server.d/daymayr.conf
 chown root:zabbix /etc/zabbix/zabbix_server.d/daymayr.conf
 chmod 640 /etc/zabbix/zabbix_server.d/daymayr.conf
fi
if [[ ! -e /etc/zabbix/web/zabbix.conf.php ]]; then
 sed "/^\\\$DB\\['PASSWORD'\\]/s/= '';/= '$pw';/" /usr/share/zabbix/conf/zabbix.conf.php.example > /etc/zabbix/web/zabbix.conf.php
 chown root:www-data /etc/zabbix/web/zabbix.conf.php
 chmod 640 /etc/zabbix/web/zabbix.conf.php
fi
if [[ ! -e /root/.daymayr-init ]]; then
 secret=$(openssl rand -hex 14)
 hash=$(printf '%s' "$secret" | php -r 'echo password_hash(stream_get_contents(STDIN),PASSWORD_BCRYPT);')
 mariadb zabbix -e "UPDATE users SET passwd='$hash' WHERE username='Admin'"
 printf '%s\n' "$secret" | sudo -u student sh -c 'umask 077; cat > /home/student/.daymayr-zabbix'
 touch /root/.daymayr-init
fi
systemctl enable --now zabbix-server apache2
systemctl restart zabbix-server apache2

