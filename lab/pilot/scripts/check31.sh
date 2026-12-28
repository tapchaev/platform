pid=$(pgrep -n -f '^([^ ]*/)?(ba)?sh +([^ ]*/)?backup_full\.sh( |$)')
# Фоновый backup_full.sh запущен
( test -n "$pid" && ps -p "$pid" ) >/dev/null 2>&1 && echo running
# Тот же PID имеет класс best-effort с приоритетом 7
( test -n "$pid" && asroot ionice -p "$pid" | grep -Eq 'best-effort.*7' ) >/dev/null 2>&1 && echo io
# Значение NI этого процесса равно 19
( test -n "$pid" && [[ $(ps -o ni= -p "$pid" | tr -d ' ') == 19 ]] ) >/dev/null 2>&1 && echo nice
exit 0
