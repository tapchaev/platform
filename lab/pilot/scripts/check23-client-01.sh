# С клиента доступен SSH на access-01
( port 192.168.56.23 22 ) >/dev/null 2>&1 && echo ssh
exit 0
