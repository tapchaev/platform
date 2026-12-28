set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends bind9 bind9-utils
cd /etc/bind
if [ ! -e daymayr-zones.conf ]; then
 if grep -q 'game.test\|56.168.192' named.conf.local || [ -e db.daymayr-game ] || [ -e db.daymayr-rev ]; then exit 40; fi
 cat >db.daymayr-game <<'ZONE'
$TTL 60
@ IN SOA ns.game.test. admin.game.test. ( 1 600 60 86400 60 )
@ IN NS ns.game.test.
ns IN A 192.168.56.53
portal IN A 192.168.56.10
game1 IN A 192.168.56.21
ZONE
 cat >db.daymayr-rev <<'ZONE'
$TTL 60
@ IN SOA ns.game.test. admin.game.test. ( 1 600 60 86400 60 )
@ IN NS ns.game.test.
10 IN PTR portal.game.test.
21 IN PTR game1.game.test.
ZONE
 cat >daymayr-zones.conf <<'ZONE'
zone "game.test" {type primary; file "/etc/bind/db.daymayr-game";};
zone "56.168.192.in-addr.arpa" {type primary; file "/etc/bind/db.daymayr-rev";};
ZONE
 cp -p named.conf.local named.conf.local.before-daymayr
 printf '\ninclude "/etc/bind/daymayr-zones.conf";\n' >> named.conf.local
fi
named-checkconf -z
systemctl enable --now named
systemctl restart named
