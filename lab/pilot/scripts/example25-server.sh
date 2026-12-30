set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends samba
if [[ -f /etc/samba/smb.conf.before-daymayr ]] || grep -Eiq '^\[(public|contracts|design)\]' /etc/samba/smb.conf || [ -e /srv/samba ]; then exit 40; fi
for role in manager designer1 accountant; do if id "$role" >/dev/null 2>&1; then exit 40; fi; done
getent group designers >/dev/null || groupadd designers
useradd -m -G users manager
useradd -m -G designers -s /usr/sbin/nologin designer1
useradd -m -U accountant
for role in manager designer1 accountant; do
 printf '%s\n%s\n' "${!role}" "${!role}" | smbpasswd -s -a "$role"
done
install -d -o root -g users -m775 /srv/samba/public
install -d -o root -g designers -m2770 /srv/samba/design
install -d -o accountant -g accountant -m700 /srv/samba/contracts
cp -p /etc/samba/smb.conf /etc/samba/smb.conf.before-daymayr
cat >>/etc/samba/smb.conf <<'CONF'

[public]
path = /srv/samba/public
read only = yes
guest ok = yes
write list = manager

[design]
path = /srv/samba/design
valid users = @designers
read only = no
force group = designers
create mask = 0660
directory mask = 2770

[contracts]
path = /srv/samba/contracts
valid users = accountant
browseable = no
read only = no
CONF
testparm -s >/dev/null
systemctl enable --now smbd
systemctl restart smbd
