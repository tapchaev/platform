import test from 'node:test'
import assert from 'node:assert/strict'
import {createLabCards} from '../school/review/lab-cards.mjs'

// Номер работы, постоянный ID урока и признаки правильного разбора каждого отказа.
const cases=[
  [3,3,{
    dirs:['ls ~/daymayr_store','db','config','logs','scripts','mkdir'],
    dbdirs:['ls ~/daymayr_store/db','backup','current','рядом'],
    init:['ls -l ~/daymayr_store/scripts/init.sh','размер 0','touch не стирает','mv','создай пустой'],
    dump:['database_dump.sql','mv','~/daymayr_store/db/backup','cat','-- MySQL dump for daymayr_store'],
    copy:['~/config.example','~/daymayr_store/config/config.prod','cp','DB_HOST=localhost','всего файла','ссылка'],
    logs:['~/daymayr_store/logs/config','config.prod','cp -r','diff -r config logs/config']
  }],
  [4,4,{
    assets:['css','style.css','js','script.js'],
    photos:['images','photo1.jpg','photo2.png','photo3.gif'],
    html:['catalog','index.html','about.html','contacts.html'],
    moved:['project_catalog','остались','cp','mv'],
    copy:['cmp images/photo1.jpg catalog/preview.jpg','-ef','Ссылка','переименуй preview.jpg']
  }],
  [12,43,{
    groups:['developers','designers','dev_anna','dev_boris','design_vera','intern_max'],
    code:['root:developers','code (770)','intern_max нет доступа к code'],
    design:['root:designers','design (775)'],
    shared:['shared (775)','docs (755)','root:developers'],
    mask:['intern_max','.bashrc','.profile','027'],
    files:['code/app.py','code/main.py','design/mockup.psd','design/review.txt','dev_boris','dev_anna','design_vera']
  }],
  [15,12,{
    enabled:['systemctl is-enabled learning.service'],
    active:['systemctl is-active learning.service','MainPID','ExecStart','python3 -m http.server 8080','ps -o euser','www-data','/proc/PID/cwd','/var/www/html'],
    http:['http://127.0.0.1:8080/','/var/www/html/index.html','тело ответа'],
    report:['learning_report.txt','learning.service','is-enabled','free -h','uptime']
  }],
  [19,42,{
    structure:['logs','scripts/analyze.sh','reports/daily_report.txt','scripts/config.env','LOG_LEVEL=debug','OUTPUT_DIR=./reports'],
    raw:['metrics.txt','cpu','mem','disk','100','events.log','[INFO]','[WARNING]','[ERROR]'],
    archive:['metrics_2024-01-15.txt','events_2024-01-15.log','cmp'],
    errors:['grep "^\\[ERROR\\]" ~/filemaster/data/raw/events.log','reports/errors.txt','три строки','исходном порядке'],
    issues:['grep -E "^\\[(ERROR|WARNING)\\]" ~/filemaster/data/raw/events.log','reports/issues.txt','исходном порядке'],
    sort:['sort -t= -k2 -nr','data/raw/metrics.txt','data/processed/metrics_sorted.txt']
  }],
  [24,48,{
    admin:['secadmin','sudo','whoami','authorized_keys','600'],
    client:['client-01','guard-01','secadmin','2222 доступен',' 22 закрыт','192.168.56.20','отпечаток ключа'],
    sshd:['sshd -T','permitrootlogin no','passwordauthentication no','maxauthtries 3'],
    port:['ss -ltnp','слушает 2222',' 22 закрыт'],
    firewall:['ufw status verbose','по умолчанию','IPv4','80','443','2222','TCP'],
    jail:['fail2ban-client status sshd','ufw','три попытки','на час']
  }],
  [27,10,{
    site:['/var/www/daymayr-blog','index.html','style.css','app.js'],
    script:['bash -n','daymayr-blog','/opt/backups'],
    archive:['дату','tar -tf','исходным каталогом']
  }],
  [28,21,{
    mysql:['SHOW TABLES FROM saad_store_db','таблиц'],
    dump:['CREATE TABLE','INSERT','REPLACE','saad_store_db','строки'],
    script:['bash -n backup.sh','mysqldump','-name','saad_store-backup-*.tar.gz','-mtime +7'],
    age:['/var/backups/saad_store','saad_store-backup-*.tar.gz','-mtime +7','-print'],
    files:['index.html','config.php','tar -xOzf','cmp'],
    restore:['saad_store_restore','saad_store_db','столбц','строки']
  }],
  [36,34,{
    mount:['findmnt','/var/log/apache2','первый раздел','5 ГиБ'],
    type:['FSTYPE','ext4'],
    persist:['UUID','lsblk -f','/var/log/apache2','/etc/fstab'],
    auto:['/var/log/apache2','nofail','noauto','findmnt --fstab']
  }],
  [47,14,{
    maria:['systemctl is-active mariadb','SELECT 1'],
    agent:['db-01','zabbix-agent','автозапуск'],
    zabbix:['monitor-01','zabbix-server'],
    probe:['zabbix_get -s 192.168.56.40 -k agent.ping','ответ 1'],
    host:['192.168.56.40','10050'],
    template:['Linux by Zabbix agent'],
    item:['proc.num[mariadbd]','proc.num[mysqld]','15 секунд'],
    fresh:['трёх минут','больше нуля'],
    trigger:['High','last','равно 0','тот же элемент']
  }]
]

for(const [number,id,reasons] of cases){
  const checks=Object.fromEntries(Object.keys(reasons).map(key=>[key,false]))
  for(const [key,expected] of Object.entries(reasons)){
    test('№'+number+' — '+key,()=>{
      const [card]=createLabCards([{id,checks}])
      assert.equal(card.id,'lab-'+id)
      assert.equal(card.lesson,id)
      const topic=card.topics.find(topic=>topic.keys.includes(key))
      assert.ok(topic,key)
      for(const part of expected)assert.ok(topic.answer.includes(part),key+' — нет «'+part+'»')
      if(key==='enabled')assert.match(topic.question,/автозапуск/i)
      if(key==='active'){
        assert.match(topic.question,/владел|чьего имени/i)
        assert.match(topic.question,/каталог/i)
        assert.doesNotMatch(topic.question+' '+topic.answer,/автозапуск|is-enabled/i)
      }
      if(key==='errors')assert.doesNotMatch(topic.question+' '+topic.answer,/WARN|предупрежден|issues\.txt/i)
      if(key==='issues')assert.match(topic.question,/предупрежден/i)
    })
  }
}
