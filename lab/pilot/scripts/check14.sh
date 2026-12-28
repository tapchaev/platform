dpkg -s nginx 2>/dev/null | grep -q '^Status: install ok installed' && echo package
systemctl is-active --quiet nginx && echo service
sudo -n /usr/sbin/nginx -t >/dev/null 2>&1 && echo syntax
dpkg -s htop 2>/dev/null | grep -q '^Status: install ok installed' && htop --version >/dev/null && echo htop
if ! dpkg -l 'exim4*' 2>/dev/null | grep -Eq '^(ii|rc) '; then echo noexim; fi
exit 0
