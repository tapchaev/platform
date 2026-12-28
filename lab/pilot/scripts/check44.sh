ast(){ asroot asterisk -rx "$1"; }
# Asterisk работает и отвечает на CLI
( active asterisk && ast 'core show uptime' | grep -iq uptime ) >/dev/null 2>&1 && echo service
# Транспорт coffee-udp на порту 5070
( ast 'pjsip show transports' | grep -Ei 'coffee-udp.*udp.*:5070' ) >/dev/null 2>&1 && echo transport
# Проверяем действующий диапазон, а не произвольную строку в rtp.conf
( ast 'rtp show settings' | awk '$1=="Port"&&$2=="start:"{s=$3} $1=="Port"&&$2=="end:"{e=$3} END{exit !(s==16000&&e==16011)}' ) >/dev/null 2>&1 && echo rtp
# Все три номера в coffee-internal
( for n in 101 102 103; do ast "pjsip show endpoint $n" | grep -Eq 'context[[:space:]]*:[[:space:]]*coffee-internal' || exit 1; done ) >/dev/null 2>&1 && echo pjsip
# Маршруты Dial для 101, 102, 103 на 20 секунд
( for n in 101 102 103;do ast "dialplan show $n@coffee-internal" | grep -F -e "Dial(PJSIP/$n,20)" -e 'Dial(PJSIP/${EXTEN},20)' || exit 1;done ) >/dev/null 2>&1 && echo dial
# Есть регистрации телефонов 101 и 102
( c=$(ast 'pjsip show contacts') && grep -Eq 'Contact:[[:space:]]+101/' <<<"$c" && grep -Eq 'Contact:[[:space:]]+102/' <<<"$c" ) >/dev/null 2>&1 && echo phones
exit 0
