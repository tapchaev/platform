# Check effective permission and a guest-local record of the student's own login.
# Only boolean signals leave this VM. Do not read private keys or initiate a login.
keys=/home/secadmin/.ssh/authorized_keys
admin_ok(){
  member secadmin sudo &&
    asroot test -f "$keys" && ! asroot test -L "$keys" &&
    [[ $(asroot stat -c '%U:%a' "$keys") == secadmin:600 ]] &&
    asroot -u secadmin test -r "$keys" &&
    asroot -l -U secadmin /usr/bin/whoami >/dev/null &&
    asroot -u secadmin ssh-keygen -l -E sha256 -f "$keys" >/dev/null
}
login_seen(){
  local ids
  ids=$(asroot -u secadmin ssh-keygen -l -E sha256 -f "$keys" | awk '$2~/^SHA256:/ {print $2}')
  [[ -n $ids ]] || return 1
  asroot journalctl --no-pager -o cat -u ssh.service -n 1000 |
    awk -v ids="$ids" '
      BEGIN {n=split(ids,a,"\n"); for(i=1;i<=n;i++) trusted[a[i]]=1}
      $1=="Accepted" && $2=="publickey" && $3=="for" && $4=="secadmin" &&
        $5=="from" && $6=="192.168.56.20" && ($NF in trusted) {ok=1}
      END {exit !ok}'
}
admin_ok && echo admin
login_seen && echo login-confirmed
# Эффективный конфиг запрещает root и вход по паролю, допускает три попытки
( cfg=$(asroot /usr/sbin/sshd -T) && grep -qx 'permitrootlogin no' <<<"$cfg" && grep -qx 'maxauthtries 3' <<<"$cfg" && grep -qx 'passwordauthentication no' <<<"$cfg" ) >/dev/null 2>&1 && echo sshd
# sshd слушает 2222, порт 22 закрыт
( listen 2222 && ! listen 22 ) >/dev/null 2>&1 && echo port
# UFW активен, разрешены 2222, 80 и 443
( u=$(asroot ufw status);grep -q 'Status: active' <<<"$u" || exit 1;for p in 2222 80 443;do allowed "$p" "$u" || exit 1;done ) >/dev/null 2>&1 && echo firewall
# Активен jail sshd с тремя попытками и блокировкой на час
( active fail2ban && asroot fail2ban-client status sshd && [[ $(asroot fail2ban-client get sshd maxretry) == 3 && $(asroot fail2ban-client get sshd bantime) == 3600 ]] && asroot fail2ban-client get sshd actions | grep -Eq '(^|[[:space:]])ufw([[:space:]]|$)' ) >/dev/null 2>&1 && echo jail
exit 0
