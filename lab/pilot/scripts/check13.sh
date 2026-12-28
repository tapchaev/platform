# Установлена Debian 12
( grep -q '^12' /etc/debian_version && grep -q '^ID=debian' /etc/os-release ) >/dev/null 2>&1 && echo debian
# Пакет Lighttpd установлен, служба работает
( pkg lighttpd && active lighttpd ) >/dev/null 2>&1 && echo light
# Установлен atop
( pkg atop && command -v atop ) >/dev/null 2>&1 && echo tools
# Нет установленных пакетов nano и остатков конфигурации
( ! dpkg-query -W -f='${db:Status-Abbrev}' nano | grep -Eq '^(ii|rc)' ) >/dev/null 2>&1 && echo removed
# Список apt отражает конечное состояние
( test -s my_packages.txt && grep -q '^atop/' my_packages.txt && grep -q '^lighttpd/' my_packages.txt && ! grep -q '^nano/' my_packages.txt ) >/dev/null 2>&1 && echo report
# Lighttpd отвечает по HTTP
( web -I http://127.0.0.1/ | grep -iq '^Server: lighttpd' ) >/dev/null 2>&1 && echo http
exit 0
