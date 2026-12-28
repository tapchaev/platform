set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -o DPkg::Lock::Timeout=90 install -y --no-install-recommends nginx htop
systemctl enable --now nginx
