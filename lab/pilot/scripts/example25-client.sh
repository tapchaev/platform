set -eu
sudo -n apt-get update
sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends smbclient
umask 077
mkdir "$HOME/.daymayr-smb"
for role in manager designer1 accountant; do
 printf 'username = %s\npassword = %s\n' "$role" "${!role}" >"$HOME/.daymayr-smb/$role"
done
