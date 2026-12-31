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
# Only incoming permissions count. Keep rules, addresses and comments in the guest.
firewall(){
  local rules line to port ssh=0 http=0 https=0
  local action='^(.*[^[:space:]])[[:space:]]+(ALLOW|LIMIT)[[:space:]]+([^[:space:]]+)'
  local target='^([0-9]+(,[0-9]+)*)(/tcp)?([[:space:]]+[(][^()]+[)])*([[:space:]]+on[[:space:]]+[^[:space:]]+)?$'
  rules=$(asroot ufw status verbose) || return 1
  grep -qx 'Status: active' <<<"$rules" || return 1
  grep -Eq '^Default: (deny|reject) \(incoming\)' <<<"$rules" || { echo firewall-wide; return 1; }
  while IFS= read -r line; do
    [[ ${line%%#*} =~ $action ]] || continue
    case ${BASH_REMATCH[3]} in OUT|FWD) continue;; esac
    to=${BASH_REMATCH[1]}
    [[ $to =~ $target ]] || { echo firewall-extra; return 1; }
    # Do not let an IPv6-only allowance mask a missing rule for the IPv4 client.
    for port in ${BASH_REMATCH[1]//,/ }; do
      case $port in 80|443|2222) ;; *) echo firewall-extra; return 1;; esac
      [[ $to == *'(v6)'* ]] && continue
      case $port in 80) http=1;; 443) https=1;; 2222) ssh=1;; esac
    done
  done <<<"$rules"
  ((ssh && http && https))
}
firewall && echo firewall
# Активен jail sshd с тремя попытками и блокировкой на час
( active fail2ban && asroot fail2ban-client status sshd && [[ $(asroot fail2ban-client get sshd maxretry) == 3 && $(asroot fail2ban-client get sshd bantime) == 3600 ]] && asroot fail2ban-client get sshd actions | grep -Eq '(^|[[:space:]])ufw([[:space:]]|$)' ) >/dev/null 2>&1 && echo jail
exit 0
