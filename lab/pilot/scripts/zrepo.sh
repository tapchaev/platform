#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
if ! dpkg-query -W zabbix-release >/dev/null 2>&1; then
  f=$(mktemp)
  trap 'rm -f "$f"' EXIT
  case "$(dpkg --print-architecture)" in
    amd64) repo=ubuntu; digest=4f206504c2bc1cff36edf762e2274d0686b0e796b772533c95d04bbe265654de ;;
    arm64) repo=ubuntu-arm64; digest=0bda33ecb9ceb47afe0da42097ad257f1f3a318ae5956a10ad3436a8558e4285 ;;
    *) exit 1 ;;
  esac
  curl -fsSL --retry 3 "https://repo.zabbix.com/zabbix/7.0/$repo/pool/main/z/zabbix-release/zabbix-release_7.0-5%2Bubuntu24.04_all.deb" > "$f"
  echo "$digest  $f" | sha256sum -c -
  dpkg -i "$f"
fi
apt-get -o Acquire::Retries=2 update
if [[ $1 == repo-only ]]; then exit 0; fi
if [[ $1 == monitor-01 ]]; then
 apt-get -o DPkg::Lock::Timeout=90 -y --no-install-recommends install zabbix-server-mysql zabbix-frontend-php zabbix-apache-conf zabbix-sql-scripts zabbix-get mariadb-server apache2 php-mysql
else
 apt-get -o DPkg::Lock::Timeout=90 -y --no-install-recommends install zabbix-agent mariadb-server
fi
