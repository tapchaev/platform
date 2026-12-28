systemctl is-active --quiet named && echo bind
sudo -n named-checkconf -z >/dev/null 2>&1 && echo syntax
exit 0
