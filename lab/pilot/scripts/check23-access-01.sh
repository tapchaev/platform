# Администратор в sudo, разработчик только в рабочей группе
( member test_admin sudo && member test_dev test_webapp && ! member test_dev sudo ) >/dev/null 2>&1 && echo roles
# Папка принадлежит test_dev:test_webapp с режимом 775
( [[ $(perms /var/www/test_daymayr) == test_dev:test_webapp:775 ]] ) >/dev/null 2>&1 && echo dir
# UFW включён при старте и блокирует входящие по умолчанию
( enabled ufw && asroot ufw status verbose | grep -q 'Default: deny (incoming)' && asroot ufw status | grep -q 'Status: active' ) >/dev/null 2>&1 && echo firewall
# Разрешены SSH, 80 и 443 по TCP
( u=$(asroot ufw status); for p in 'OpenSSH|22' 80 443; do grep -Eq "^($p)(/tcp)? +ALLOW" <<<"$u" || exit 1;done ) >/dev/null 2>&1 && echo ports
exit 0
