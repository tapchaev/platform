// № 28. Build the walkthrough and the final example from the very same lines.
const day='2024-05-24'
const name='technosfera-backup-'+day+'.tar.gz'
const base='DATE=$(date +%Y-%m-%d)'
const destination='BACKUP_DIR="/var/backups"'
const temp=`umask 077
WORK=$(mktemp -d "$BACKUP_DIR/.technosfera.XXXXXXXX") || exit 1
DB_DUMP_FILE="$WORK/technosfera_db.sql"
STAGED="$WORK/technosfera-backup-$DATE.tar.gz"
trap 'rm -f -- "$DB_DUMP_FILE" "$STAGED"; rmdir -- "$WORK"' EXIT
mysqldump technosfera_db > "$DB_DUMP_FILE" || exit 1`
const pack='tar -czf "$STAGED" -C / var/www/technosfera -C "$WORK" technosfera_db.sql || exit 1'
const rotate='find "$BACKUP_DIR" -maxdepth 1 -type f -name "technosfera-backup-*.tar.gz" -mtime +7 -delete'
const backup=[ '#!/bin/bash',base,destination,'mkdir -p "$BACKUP_DIR" || exit 1',temp,pack,
  'mv -- "$STAGED" "$BACKUP_DIR/" || exit 1',rotate].join('\n')
const cron='00 03 * * * /bin/bash /root/backup.sh'
const archive='/var/backups/technosfera-backup-$(date +%F).tar.gz'
const check=`ls -l /tmp/backup_test/var/www/technosfera/{index.php,cart.php,css/style.css}
test -s /tmp/backup_test/technosfera_db.sql && echo "Дамп не пуст"`
const block=s=>'PLAINTEXT\n'+s+'\n📋'

export function shopBackup(turns){
  const put=(n,code)=>{
    const parts=turns[n].text.split('\n\n')
    parts[1]=block(code)
    turns[n].text=parts.join('\n\n')
  }
  if(!turns[5].text.includes('sudo apt install mysql-server'))throw Error('Missing MySQL command in lesson 21')
  turns[5].text=turns[5].text.replace('Нам нужна MySQL. Если её ещё нет, поставь','Нам нужны MySQL и распаковщик `unzip`. Если их ещё нет, поставь').replace('sudo apt install mysql-server','sudo apt install mysql-server unzip')
  turns[12].text='Вывод:\ncart.php  catalog  css  images  index.php  js'
  turns[19].text='Вывод: 44K /var/www/technosfera'
  turns[21].text='Вывод:\nTables_in_technosfera_db\ncategories\norder_items\norders\nproducts\nreviews\nusers'
  put(29,'* * * * * /bin/date >> /tmp/cron_test.log')
  put(46,temp.replace('$BACKUP_DIR/','/tmp/').replace('STAGED="$WORK/technosfera-backup-$DATE.tar.gz"','STAGED="$WORK/backup.tar.gz"'))
  turns[57].text='Вывод: '+day
  put(60,base)
  put(62,pack)
  put(66,'mkdir -p /var/backups')
  turns[70].text=[turns[70].text.split('\n')[0],block(backup),turns[70].text.split('\n').at(-1)].join('\n\n')
  put(72,rotate)
  turns[79].text='Вывод: -rw------- 1 root root 8456 May 24 02:30 '+name
  put(80,'tar -tzf '+archive)
  turns[81].text='Вывод:\nvar/www/technosfera/\nvar/www/technosfera/index.php\nvar/www/technosfera/cart.php\nvar/www/technosfera/css/\nvar/www/technosfera/css/style.css\n…\ntechnosfera_db.sql'
  put(84,'find /var/backups -maxdepth 1 -type d -name ".technosfera.*"')
  turns[85].text='Ничего не вывелось. Снова вижу командную строку.'
  put(92,cron)
  turns[97].text='Вывод:\n'+cron
  turns[105].text='Вывод:\n-rw------- 1 root root 8456 May 24 03:01 '+name
  put(111,'mkdir -p /tmp/backup_test')
  put(113,'tar -xzf '+archive+' -C /tmp/backup_test')
  put(115,check)
  turns[116].text=`Вывод:
-rw-r--r-- 1 root root 518 May 24 03:00 /tmp/backup_test/var/www/technosfera/cart.php
-rw-r--r-- 1 root root 146 May 24 03:00 /tmp/backup_test/var/www/technosfera/css/style.css
-rw-r--r-- 1 root root 676 May 24 03:00 /tmp/backup_test/var/www/technosfera/index.php
Дамп не пуст`
  turns[120].text='Вывод:\n'+rotate
}
