# На сервере работает named и открыт TCP 53
( active named && listen 53 ) >/dev/null 2>&1 && echo bind
exit 0
