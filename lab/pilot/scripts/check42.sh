within(){ local n;n=$(lsblk -bdno SIZE "$1") && ((n>$2*1048576*87/100 && n<$2*1048576*113/100)); }
# Установлена Debian 12, доступен вход student по SSH
( grep -q '^12' /etc/debian_version && [[ $(whoami) == student ]] && active ssh ) >/dev/null 2>&1 && echo debian
# Отдельный /boot около 512 МиБ и EFI
( within "$(mountdev /boot)" 512 && mountpoint -q /boot/efi ) >/dev/null 2>&1 && echo boot
# Отдельный /home около 10 ГиБ
( within "$(mountdev /home)" 10240 ) >/dev/null 2>&1 && echo home
# Отдельный /var около 40 ГиБ
( within "$(mountdev /var)" 40960 ) >/dev/null 2>&1 && echo var
# Активна подкачка около 2 ГиБ
( awk '/SwapTotal:/{exit !($2>1780000&&$2<2350000)}' /proc/meminfo ) >/dev/null 2>&1 && echo swap
# Корневой раздел занимает оставшееся место
( s=$(lsblk -bdno SIZE "$(mountdev /)") && ((s>23000000000 && s<35000000000)) ) >/dev/null 2>&1 && echo root
# Nginx и htop установлены, HTTP отвечает
( pkg nginx htop && active nginx && timeout 4 bash -c 'exec 3<>/dev/tcp/127.0.0.1/80; printf "GET / HTTP/1.0\r\n\r\n" >&3; read -r line <&3; [[ $line == *" 200 "* ]]' ) >/dev/null 2>&1 && echo tools
exit 0
