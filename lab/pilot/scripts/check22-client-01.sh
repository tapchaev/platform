# На клиенте есть шлюз по умолчанию и маршрут к DNS
( ip -4 route | grep -q '^default via' && ip route get 192.168.56.53 | grep -Eq '(^|[[:space:]])src 192\.168\.56\.20([[:space:]]|$)' ) >/dev/null 2>&1 && echo route
# testapp.local разрешается локально
( getent ahostsv4 testapp.local | grep -q '^127.0.0.1 ' ) >/dev/null 2>&1 && echo hosts
# В /tmp сохранена страница Example Domain
( grep -qi 'Example Domain' /tmp/test_download.html ) >/dev/null 2>&1 && echo download
# В сводке есть адрес клиента, шлюз и открытые порты
( f=/tmp/network_summary.txt; gate=$(ip -4 route | awk '$1=="default" && $2=="via" {print $3; exit}')
  [[ -n $gate && -f $f ]] && awk -v gate="$gate" '
    {
      count=split($0, ip, /[^0-9.]+/)
      for (i=1; i<=count; i++) {
        if (ip[i]=="192.168.56.20") client=1
        if (ip[i]==gate) gateway=1
      }
      # ss prints local endpoint after the two queues. Ignore the peer port.
      for (i=1; i<=NF; i++) if ($i=="LISTEN" && i+3<=NF) {
        addr=$(i+3)
        if (addr ~ /.:([0-9]+)$/) {
          sub(/^.*:/, "", addr)
          if (addr+0>0 && addr+0<=65535) listener=1
        }
      }
    }
    END {exit !(client && gateway && listener)}
  ' "$f" ) >/dev/null 2>&1 && echo summary
# Клиент получил A и обратный PTR
( dig +time=2 +tries=1 +short @192.168.56.53 portal.game.test | grep -Fxq 192.168.56.10 && dig +time=2 +tries=1 +short @192.168.56.53 -x 192.168.56.10 | grep -Fxiq portal.game.test. ) >/dev/null 2>&1 && echo dns
exit 0
