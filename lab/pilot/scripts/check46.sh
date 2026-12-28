# Файл audit.sh исполняемый, синтаксис Bash корректен
( [[ -s audit/audit.sh && -x audit/audit.sh ]] && bash -n audit/audit.sh ) >/dev/null 2>&1 && echo script
shopt -s nullglob
files=(audit/audit_report_*.txt)
# Есть два непустых отчёта
( [[ ${#files[@]} -ge 2 && -s ${files[-1]} && -s ${files[-2]} ]] ) >/dev/null 2>&1 && echo reports
# Задано имя mail.daymayr.test
( [[ $(hostname) == mail.daymayr.test ]] ) >/dev/null 2>&1 && echo hostname
# Часовой пояс Europe/Moscow
( [[ $(timedatectl show -p Timezone --value) == Europe/Moscow ]] ) >/dev/null 2>&1 && echo tz
((${#files[@]}>=2)) || exit 0
# Все семь разделов в обоих отчётах
( for f in "${files[-1]}" "${files[-2]}"; do for h in 'Имя хоста' 'IP-адреса' 'Версия ОС' 'Процессор' 'Оперативная память' 'Дисковое пространство' 'Uptime и нагрузка';do grep -Fq "$h" "$f" || exit 1;done; done ) >/dev/null 2>&1 && echo sections
# Последний отчёт отражает новые настройки
( grep -Fq mail.daymayr.test "${files[-1]}" && grep -Fq Europe/Moscow "${files[-1]}" ) >/dev/null 2>&1 && echo final
exit 0
