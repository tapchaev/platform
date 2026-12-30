# На клиенте есть шлюз по умолчанию и маршрут к DNS
( ip -4 route | grep -q '^default via' && ip route get 192.168.56.53 | grep -q 'src 192.168.56.20' ) >/dev/null 2>&1 && echo route
# testapp.local разрешается локально
( getent ahostsv4 testapp.local | grep -q '^127.0.0.1 ' ) >/dev/null 2>&1 && echo hosts
# В /tmp сохранена страница Example Domain
( grep -qi 'Example Domain' /tmp/test_download.html ) >/dev/null 2>&1 && echo download
# В сводке есть адрес клиента, шлюз и открытые порты
( f=/tmp/network_summary.txt; gate=$(ip -4 route | awk '$1=="default" {print $3; exit}')
  grep -Fq 192.168.56.20 "$f" && grep -Fq LISTEN "$f" && { grep -Fqw default "$f" || { [[ -n $gate ]] && grep -Fqw "$gate" "$f"; }; } ) >/dev/null 2>&1 && echo summary
# Клиент получил A и обратный PTR
( dig +time=2 +tries=1 +short @192.168.56.53 portal.game.test | grep -Fxq 192.168.56.10 && dig +time=2 +tries=1 +short @192.168.56.53 -x 192.168.56.10 | grep -Fxiq portal.game.test. ) >/dev/null 2>&1 && echo dns
exit 0
