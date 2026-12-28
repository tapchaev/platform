# secadmin в sudo, файл ключей непустой и имеет права 600
( member secadmin sudo && asroot test -s /home/secadmin/.ssh/authorized_keys && [[ $(asroot stat -c %a /home/secadmin/.ssh/authorized_keys) == 600 ]] ) >/dev/null 2>&1 && echo admin
# Эффективный конфиг запрещает root и допускает три попытки
( cfg=$(asroot /usr/sbin/sshd -T) && grep -qx 'permitrootlogin no' <<<"$cfg" && grep -qx 'maxauthtries 3' <<<"$cfg" ) >/dev/null 2>&1 && echo sshd
# sshd слушает 2222, порт 22 закрыт
( listen 2222 && ! listen 22 ) >/dev/null 2>&1 && echo port
# UFW активен, разрешены 2222, 80 и 443
( u=$(asroot ufw status);grep -q 'Status: active' <<<"$u" || exit 1;for p in 2222 80 443;do grep -Eq "^$p(/tcp)? +ALLOW" <<<"$u" || exit 1;done ) >/dev/null 2>&1 && echo firewall
# Активен jail sshd с тремя попытками и блокировкой на час
( active fail2ban && asroot fail2ban-client status sshd && [[ $(asroot fail2ban-client get sshd maxretry) == 3 && $(asroot fail2ban-client get sshd bantime) == 3600 ]] ) >/dev/null 2>&1 && echo jail
exit 0
