# Работает SSH
( active ssh && pgrep -x sshd ) >/dev/null 2>&1 && echo ssh
# oneshot завершился успешно и оставил запись
( [[ $(systemctl show -p Type --value serverwatch.service) == oneshot && $(systemctl show -p Result --value serverwatch.service) == success ]] && has heartbeat: /var/log/serverwatch.log ) >/dev/null 2>&1 && echo unit
# Cron активен и сценарий назначен каждые пять минут
run='((/usr)?/bin/(ba)?sh[[:space:]]+)?/usr/local/bin/server_check\.sh([[:space:]]|$)'
every='^\*/5([[:space:]]+\*){4}[[:space:]]+'
# Root's crontab and a file in /etc/cron.d are equally good places.
( active cron && asroot test -x /usr/local/bin/server_check.sh &&
  { asroot crontab -l | grep -Eq "$every$run" || asroot cat /etc/cron.d/* | grep -Eq "${every}root[[:space:]]+$run"; } ) >/dev/null 2>&1 && echo cron
# Журнал содержит минимум два запуска и метрики
( [[ $(asroot grep -c 'Server Check:' /var/log/server_check.log) -ge 2 ]] && for s in 'Load average:' 'Memory:' 'Disk:';do has "$s" /var/log/server_check.log || exit 1;done ) >/dev/null 2>&1 && echo log
exit 0
