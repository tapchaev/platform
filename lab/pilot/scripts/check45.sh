active daymayr-pbx || exit 0
timeout 70 ssh -F /dev/null -i "$HOME/.ssh/daymayr-pbx" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=6 -p 2245 student@127.0.0.1 'sudo -n bash -s' <<'PBX'
export PATH=/usr/local/sbin:/usr/sbin:/usr/bin:/bin
query(){ mariadb -N -B asterisk -e "$1"; }
# Debian 12 amd64 отвечает по SSH
( [[ $(uname -m) == x86_64 ]] && grep -q '^12' /etc/debian_version ) >/dev/null 2>&1 && echo debian
# Do not launch fwconsole or query a half-initialized database during installation.
if pgrep -f '(^|/)(freepbx17\.postinst|freepbx_installer)( |$)|[s]ng_freepbx_debian_install\.sh|[i]nstaller\.sh --opensourceonly' >/dev/null; then
 echo installing-freepbx
 exit 0
fi
# Установлен FreePBX, Asterisk активен
( fwconsole --version && asterisk -rx 'core show uptime' | grep -iq uptime ) >/dev/null 2>&1 && echo pbx
# Есть три номера с голосовой почтой и вызовом 15 секунд
( [[ $(query "SELECT COUNT(DISTINCT extension) FROM users WHERE extension IN ('201','202','203') AND ringtimer=15 AND voicemail NOT IN ('','novm','disabled')") == 3 ]] ) >/dev/null 2>&1 && echo numbers
# A recording in the GUI can exist only for a different channel language.
language=$(asterisk -rx 'core show settings' | awk '/Default language:/ {print $NF; exit}')
recording_ready(){
 local part dir f ok
 local -a parts
 [[ $language =~ ^[a-zA-Z0-9_-]+$ && -n $1 ]] || return 1
 IFS='&' read -r -a parts <<< "$1"
 for part in "${parts[@]}"; do
  [[ -n $part && $part != /* && $part != *..* ]] || return 1
  ok=
  for dir in "$language" "${language%%_*}" .; do
   for f in "/var/lib/asterisk/sounds/$dir/$part".{wav,WAV,gsm,alaw,ulaw,sln,sln16,g722,wav16}; do
    if [[ -f $f && -s $f ]] && runuser -u asterisk -- test -r "$f"; then ok=1; break 2; fi
   done
  done
  [[ $ok ]] || return 1
 done
 [[ ${#parts[@]} -gt 0 ]]
}
menu=$(query "SELECT i.id FROM ivr_details i JOIN ivr_entries a ON a.ivr_id=i.id JOIN ivr_entries b ON b.ivr_id=i.id WHERE i.announcement>0 AND a.selection='1' AND a.dest LIKE '%,202,%' AND b.selection='2' AND b.dest LIKE '%,203,%' LIMIT 1")
[[ $menu =~ ^[0-9]+$ ]] || exit 0
# Меню ведёт на 202 и 203, приветствие доступно для языка Asterisk
recording_ready "$(query "SELECT r.filename FROM ivr_details i JOIN recordings r ON r.id=i.announcement WHERE i.id=$menu")" && echo ivr
tc=$(query "SELECT c.timeconditions_id FROM timeconditions c JOIN timegroups_details g ON g.timegroupid=c.time WHERE c.truegoto LIKE 'ivr-$menu,%' AND LOWER(g.time) REGEXP '^10:00-(19:59|20:00)[|]mon-sat[|]' LIMIT 1")
# The last minute belongs to the interval, so 19:59 is what the lesson teaches. 20:00 stays valid.
# Рабочее расписание направляет звонок в IVR
( [[ $tc =~ ^[0-9]+$ ]] ) >/dev/null 2>&1 && echo hours
[[ $tc =~ ^[0-9]+$ ]] || exit 0
# 10:00-20:00 means nothing until we know whose hours these are.
zone=$(query "SELECT timezone FROM timeconditions WHERE timeconditions_id=$tc" 2>/dev/null)
[[ ( -z $zone || $zone == default ) && $(timedatectl show -p Timezone --value) =~ ^(Etc/)?(UTC|GMT|Universal|Zulu)$ ]] && echo utc-clock
# Входящий маршрут связан с расписанием, изменения применены через Apply Config
( [[ $(query "SELECT value FROM admin WHERE variable='need_reload'") == false ]] && query "SELECT destination FROM incoming WHERE destination='timeconditions,$tc,1'" | grep -q . ) >/dev/null 2>&1 && echo route
# Запись о закрытии доступна для языка Asterisk, затем вызов идёт на почту 201
recording_ready "$(query "SELECT r.filename FROM timeconditions c JOIN announcement a ON c.falsegoto=CONCAT('app-announcement-',a.announcement_id,',s,1') JOIN recordings r ON r.id=a.recording_id WHERE c.timeconditions_id=$tc AND a.post_dest REGEXP '(^|,)(vm[bus]?201|voicemail[^0-9]*201)(,|$)'")" && echo off
PBX
exit 0
