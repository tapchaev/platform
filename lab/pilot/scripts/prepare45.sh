set -eu
export DEBIAN_FRONTEND=noninteractive
dir=/var/lib/daymayr-pbx
unit=/etc/systemd/system/daymayr-pbx.service
home=/home/student
# The host rechecks its budget after this script returns, before activation.
if test -f "$unit"; then exit 0; fi
[ ! -e "$home/pbx" ] || exit 40
command -v qemu-system-x86_64 && command -v cloud-localds && command -v qemu-img || {
 apt-get -o Acquire::Retries=2 update
 apt-get -y --no-install-recommends install qemu-system-x86 qemu-utils cloud-image-utils
}
getent passwd dm-pbx >/dev/null || useradd -r -M -s /usr/sbin/nologin dm-pbx
install -d -m750 -o root -g dm-pbx "$dir"
cd "$dir"
if [ ! -f debian.qcow2 ]; then
 install -m600 "$1" staging.qcow2
 echo 'f06282cbd7cff52406d93e1bf205ec41c0d841bbac9664fc32044b148bb96033fff736655b5dff045f887927c41973ba7a697198af8ed6a6bca4ff38872f9ef9  staging.qcow2' | sha512sum -c
 qemu-img resize staging.qcow2 26G
 mv staging.qcow2 debian.qcow2
fi
chown dm-pbx:dm-pbx debian.qcow2
key=$home/.ssh/daymayr-pbx
[ -f "$key" ] || sudo -Hu student ssh-keygen -q -t ed25519 -N '' -f "$key"
cat >user-data <<EOF
#cloud-config
hostname: freepbx
manage_etc_hosts: true
ssh_pwauth: false
users:
  - name: student
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    lock_passwd: true
    shell: /bin/bash
    ssh_authorized_keys:
      - $(cat "$key.pub")
EOF
echo 'instance-id: daymayr-pbx-45' >meta-data
cloud-localds seed.iso user-data meta-data
chmod 644 seed.iso
cat >client <<'SH'
#!/bin/bash
exec ssh -F /dev/null -i "$HOME/.ssh/daymayr-pbx" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -p 2245 student@127.0.0.1 "$@"
SH
install -m755 -o student -g student client "$home/pbx"
cat >"$unit" <<'UNIT'
[Unit]
Description=DAYMAYR FreePBX Debian 12 amd64
Wants=network-online.target
After=network-online.target
[Service]
User=dm-pbx
Group=dm-pbx
WorkingDirectory=/var/lib/daymayr-pbx
ExecStart=/usr/bin/qemu-system-x86_64 -accel tcg,thread=multi -cpu max -smp 2 -m 3100 -display none -serial stdio -drive file=debian.qcow2,if=virtio -drive file=seed.iso,media=cdrom,readonly=on -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:2245-:22,hostfwd=tcp:10.0.2.15:8045-:80
Restart=on-failure
RestartSec=10
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
