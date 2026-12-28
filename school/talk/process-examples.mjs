// Isolated examples. Only the monitor starts during setup. These IDs are
// illustrations in the transcript, never literal targets of renice.
const block=s=>'PLAINTEXT\n'+s+'\n📋'
const attach=(t,code)=>{t.text=t.text.split('\n\n')[0]+'\n\n'+block(code)}
const scripts=`sudo mkdir -p /opt/scripts
sudo tee /opt/scripts/monitor.sh >/dev/null <<'EOF'
#!/bin/bash
for i in {1..120}; do
  uptime >/dev/null
  sleep 5
done
EOF
sudo tee /opt/scripts/backup.sh >/dev/null <<'EOF'
#!/bin/bash
for i in {1..120}; do
  tar -cf /dev/null -C /opt/scripts monitor.sh
  sleep 5
done
EOF
sudo chmod +x /opt/scripts/monitor.sh /opt/scripts/backup.sh`

export function priorities(turns){
  const ticket=turns[7].text.split('Вывод: ')[1]
  const log='/home/student/tickets/ticket-01.txt'
  const setup=`mkdir -p /home/student/tickets
cat > `+log+` <<'TICKET'
`+ticket+`
TICKET`
  turns[4].text+='\n\n'+[setup,scripts,'/opt/scripts/monitor.sh &\nMONITOR_PID=$!'].map(block).join('\n\n')
  for(const i of [24,34])attach(turns[i],'ps -o pid,ni,pri,comm -p "$MONITOR_PID"')
  turns[25].text='Вывод:\n  PID  NI PRI COMMAND\n12345   0  19 monitor.sh'
  attach(turns[30],'sudo renice -n -10 -p "$MONITOR_PID"')
  turns[35].text='Вывод:\n  PID  NI PRI COMMAND\n12345 -10  29 monitor.sh'
  attach(turns[44],'nice -n 19 /opt/scripts/backup.sh &\nBACKUP_PID=$!')
  const status='ps -o pid,ni,comm -p "$MONITOR_PID,$BACKUP_PID"'
  attach(turns[56],status)
  turns[57].text='Вывод:\n  PID  NI COMMAND\n12345 -10 monitor.sh\n18765  19 backup.sh'
  attach(turns[63],status+' >> '+log)
  turns[65].text=turns[65].text.replace('отчёт','две строки из `ps`')
  turns[66].text='Сверху жалоба istore, внизу — имена скриптов, номера и оба значения `NI`.'
}

const orders=`sudo mkdir -p /opt/scripts /var/log/archives
sudo touch /var/log/archives/orders_archive.log
sudo chmod 640 /var/log/archives/orders_archive.log
sudo tee /opt/scripts/archive_orders.sh >/dev/null <<'EOF'
#!/bin/bash
umask 077
WORK=$(mktemp -d) || exit 1
trap 'rm -f -- "$WORK/orders.json" "$WORK/orders.tar.gz"; rmdir -- "$WORK"' EXIT
printf '%s\\n' '[{"order_id":1},{"order_id":2}]' > "$WORK/orders.json" || exit 1
echo "$(date) PID=$$" >> /var/log/archives/orders_archive.log
for i in {1..120}; do
  tar -czf "$WORK/orders.tar.gz" -C "$WORK" orders.json || exit 1
  sleep 5
done
EOF
sudo chmod 755 /opt/scripts/archive_orders.sh`
export function orderPriority(turns){
  const job='/opt/scripts/archive_orders.sh'
  turns[3].text+='\n\n'+block(orders)+'\n\n'+block('sudo -v\nsudo '+job+' &')
  const rows=`Вывод:
root 8321 0.1 0.2 10120 3452 pts/0 S 21:10 0:00 /bin/bash `+job+`
student 8355 0.0 0.0 6432 720 pts/1 S+ 21:23 0:00 grep --color=auto archive_orders.sh`
  for(const i of [28,35])turns[i].text=rows
  const pid="pgrep -fx '/bin/bash /opt/scripts/archive_orders[.]sh'"
  attach(turns[30],pid)
  attach(turns[37],'ARCHIVE_PID=$('+pid+')\nprintf "%s\\n" "$ARCHIVE_PID"')
  attach(turns[47],'sudo renice -n 15 -p "$ARCHIVE_PID"')
  attach(turns[49],'top -p "$ARCHIVE_PID"')
  attach(turns[63],'nice -n 10 sleep 60 &\nSLEEP_PID=$!')
  attach(turns[65],'ps -o pid,ni,comm -p "$SLEEP_PID"')
  attach(turns[70],'sudo crontab -e')
  const cron='0 23 * * * /usr/bin/nice -n 15 '+job
  turns[72].text+='\n\n'+block('0 23 * * * '+job)+'\n\nВот строка, которую оставляем в расписании.\n\n'+block(cron)
  attach(turns[78],'sudo crontab -l')
  turns[79].text='Вывод:\n'+cron
}
