proc=$(ps -eo ni=,args=)
# У обоих файлов есть разрешение на запуск
( { test -x "$HOME/report.sh" || asroot test -x /root/report.sh; } && test -x /opt/scripts/cleaner.sh ) >/dev/null 2>&1 && echo scripts
# Живой процесс report.sh имеет nice −5
( grep -Eq '^ *-5 +([^ ]*/)?(ba)?sh +([^ ]*/)?report\.sh( |$)' <<<"$proc" ) >/dev/null 2>&1 && echo report
# Живой процесс cleaner.sh имеет nice 15
( grep -Eq '^ *15 +([^ ]*/)?(ba)?sh +([^ ]*/)?cleaner\.sh( |$)' <<<"$proc" ) >/dev/null 2>&1 && echo clean
exit 0
