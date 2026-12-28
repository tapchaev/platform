# Установлены основные инструменты и tree
( pkg curl wget git htop unzip tree && tree --version ) >/dev/null 2>&1 && echo packages
# Nginx запущен и отвечает вместо Lighttpd
( active nginx && web -I http://127.0.0.1/ | grep -iq '^Server: nginx' ) >/dev/null 2>&1 && echo nginx
# mc удалён вместе с конфигурацией
( pkg nginx && ! dpkg -l mc | grep -Eq '^(ii|rc) ' ) >/dev/null 2>&1 && echo mc
# Включены unattended-upgrades
( pkg unattended-upgrades && apt-config dump | grep -Eq 'APT::Periodic::Unattended-Upgrade +"1"' ) >/dev/null 2>&1 && echo upgrade
# Список пакетов содержит установленные nginx и tree
# dpkg --get-selections, dpkg -l, apt list --installed
awk '
  $2=="install" { seen[$1]=1 }
  $1=="ii" { sub(/:.*/, "", $2); seen[$2]=1 }
  /\[(installed|установлен)(,|\])/ {
    if (split($1, parts, "/")>1) seen[parts[1]]=1
  }
  END { exit !(seen["nginx"] && seen["tree"]) }
' installed_packages.txt && echo export
exit 0
