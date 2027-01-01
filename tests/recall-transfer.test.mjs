// GRADE-05. Hand-picked inputs that could change the outcome while looking
// almost right. They are data for the JS learner model. Never run as commands.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {first} from '../school/recall-first.mjs'
import {changes,createChecker,practiceResponse,matchesPractice} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'

const order=chapters.flatMap(c=>c.ids)
const begin=createChecker(Object.fromEntries(Object.entries(first).map(([k,t])=>[1000+Number(k),t])))
const end=createChecker(changes)
test('№35 · проверка формата без данных и вывод UUID дают одинаковый результат',()=>{
  const {command,output}=familiar[32]
  for(const flag of ['-o ','--output ','--output=']){
    for(const field of ['MOUNTPOINTS','MOUNTPOINT']){
      const line='lsblk '+flag+'NAME,FSTYPE,UUID,'+field
      assert.equal(matchesPractice(32,line,command),true)
      const shown=practiceResponse(32,line,command,output)
      assert.deepEqual(shown.match(/[\da-f-]{36}/g),output.match(/[\da-f-]{36}/g))
      assert.ok(shown.split('\n')[0].endsWith(field))
      assert.equal(practiceResponse(32,line,command,'NAME FSTYPE'),null)
      assert.equal(matchesPractice(32,line.replace('FSTYPE,',''),command),false)
    }
  }
})
test('№46 · при запросе другого имени напомнить о почтовом узле из заявки',()=>{
  for(const line of ['host daymayr.test','nslookup daymayr.test','host mail.test','dig +short daymayr.test']){
    const r=end(30,line)
    assert.ok(!r.ok)
    assert.match(r.error,/имя.*почтов|почтов.*имя/i)
    assert.doesNotMatch(r.error,/не выполняется|192\.0\.2\.46/)
  }
  assert.ok(end(30,'host mail.daymayr.test').ok)
})
test('№49 · одного перечитывания недостаточно, вторая часть зависит от успеха первой',()=>{
  for(const line of ['sudo systemctl reload nginx','sudo nginx -s reload','sudo service nginx reload']){
    const r=begin(1049,line)
    assert.ok(!r.ok)
    assert.match(r.error,/проверк|проверь/i)
    assert.doesNotMatch(r.error,/не выполняется|sudo nginx -t/)
  }
  for(const sep of [';','||','|']){
    const r=begin(1049,'sudo nginx -t '+sep+' sudo systemctl reload nginx')
    assert.ok(!r.ok)
    assert.match(r.error,/успех|успеш/i)
  }
  assert.match(begin(1049,'sudo nginx -t').error,/перечит/i)
  assert.ok(begin(1049,'sudo nginx -t && sudo systemctl reload nginx').ok)
})
// Number on screen, then three nearby mistakes for each half of the self-check.
const cases=[
[3,['mkdir fonts','mkdir assets/font','touch assets/fonts'],['ls','ls fonts','ls asset']],
[4,['cp photo3.gif images/','mv photo2.png images/','mv photo3.gif image'],['ls','ls image','ls photo3.gif']],
[5,['touch env_vars','mkdir .env_vars','touch .env_var'],['ls','ls -l','ls -a projects']],
[6,['ln ../winter/coat.jpg images/coat.jpg','ln -s winter/coat.jpg images/coat.jpg','ln -s ../autumn/coat.jpg images/coat.jpg'],['ls images','ls -ld images','ls -l winter']],
[7,['find /srv -type d -name sizes.pdf','find /srv -name sizes.png','find /tmp -name sizes.pdf'],['which cover','which make_cover','ls make-cover']],
[8,['sudo usermod -G sudo intern','sudo usermod -aG sudo trainee','sudo usermod -aG photos intern'],['groups','groups student','id -u intern']],
[9,['sudo usermod -G developers zarina.r','sudo usermod -aG managers zarina.r','sudo usermod -aG developers zarina'],['groups','groups zarina','id -u zarina.r']],
[10,['chmod 664 index.html','chmod 640 index.html','chmod 644 main.html'],['ls index.html','ls -l index.htm','ls -l main.html']],
[11,['sudo chmod u+s /srv/project_alpha','sudo chmod g-s /srv/project_alpha','sudo chmod g+s /srv/project_beta'],['umask 022','umask -n','mask']],
[12,['sudo chown designers /srv/daymayr/design','sudo chown root:design /srv/daymayr/design','sudo chown root:designers /srv/daymayr'],['ls -la /srv','ls -a /srv/daymayr/','ls -la /srv/daymayr/design']],
[13,['apt update','sudo apt upgrade','sudo apt update curl'],['apt show curl2','apt search curl','apt list curl']],
[14,['sudo apt purge exim4-base exim4-config','sudo apt remove exim4-base exim4-config exim4-daemon-light','sudo apt purge exim4-config'],['dpkg -l | grep nginx','dpkg -l | grep exim44','dpkg -l | grep exim4-base']],
[15,['sudo systemctl start nginx','sudo systemctl disable nginx','sudo systemctl enable apache2'],['systemctl is-active nginx','systemctl is-enabled apache2','systemctl is-enabled']],
[16,['sudo cp /etc/nginx/nginx.conf.bak /etc/nginx/nginx.conf','sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.bak','sudo mv /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak'],['nginx -t','sudo nginx -v','sudo nginx -t -c /etc/nginx/demo.conf']],
[17,['sudo grep "WARN" access.log > ~/errors.log','sudo grep "ERROR" errors.log > ~/errors.log','sudo grep "ERROR" access.log > ~/error.log'],['sudo wc -c access.log','sudo wc -l errors.log','sudo wc -w access.log']],
[18,['grep "EvilBot" ~/project/access.log','grep "EvilBot" ~/project/access.log > ~/project/bots.txt','grep "Bot" ~/project/access.log > ~/project/bot.txt'],["grep ' 40[34] ' ~/project/access.log","grep '404' ~/project/access.log","grep '\" 40[45] ' ~/project/access.log"]],
[19,['grep ERROR data/raw/events.log','grep ERROR data/events.log > errors.txt','grep WARN data/raw/events.log > errors.txt'],['grep ERROR data/raw/events.log','grep -c WARN data/raw/events.log','grep -c ERROR data/events.log']],
[20,['sudo systemctl restart bind9','systemctl reload bind9','sudo systemctl reload nginx'],['nslookup git.office.local','nslookup git.office.local 10.0.1.21','nslookup web.office.local 10.0.1.10']],
[21,['ping -c 2 10.10.10.1','ping -c 3 10.10.10.10','ping 10.10.10.1'],['ip addr show','ip link show','ip route get 10.10.10.1']],
[22,['sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.old','sudo cp /etc/nginx/nginx.conf.bak /etc/nginx/nginx.conf','sudo mv /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak'],["curl -i 'http://127.0.0.1:48021/?p=63'","curl -I 'http://127.0.0.1:48021/?p=36'","curl -i 'http://127.0.0.1:48012/?p=36'"]],
[23,['sudo adduser dev-user','sudo addgroup dev_user','sudo useradd -M dev_user'],['sudo ufw enable','sudo ufw allow 22/udp','sudo ufw deny 22/tcp']],
[24,['sudo ufw allow 22/tcp','sudo ufw allow 2222/udp','sudo ufw allow 2222'],['ufw status verbose','sudo ufw status','sudo ufw status numbered']],
[25,['sudo systemctl start smbd','sudo systemctl restart ssh','sudo systemctl stop smbd'],["smbclient //192.168.56.53/design -U designer2 -c 'put update.txt coat.txt'","smbclient //192.168.56.53/design -U designer1 -c 'put update.txt scarf.txt'","smbclient //192.168.56.53/design -U designer2 -c 'get update.txt scarf.txt'"]],
[26,['bash ~/backup.sh prices copies','bash ~/backup.sh copies prices photos','bash ~/backup.sh prices prices copies'],['chmod -x ~/backup.sh','chmod g+x ~/backup.sh','chmod +x ~/backups.sh']],
[27,['0 3 * * * /home/student/backup.sh','2 0 * * * /home/student/backup.sh','0 2 * * 1 /home/student/backup.sh'],['sudo crontab -l','crontab -e','sudo crontab -u root -l']],
[28,['tar -czf /tmp/site.tar.gz /var/www/blog','tar -czf /tmp/blog.tar.gz /var/www/istore','tar -tf /tmp/site.tar.gz'],['tar -xzf /var/backups/istore-backup-$(date +%F).tar.gz','tar -tzf /var/backups/istore-backup-$(date +%D).tar.gz','tar -tzf /tmp/site.tar.gz']],
[29,['bash ~/istore/server_monitor.sh','bash -n ~/server_monitor.sh','sh ~/istore/server_monitor.sh'],['~/istore/server_monitor.sh --help','grep help ~/server_monitor.sh','grep -c help ~/istore/server_monitor.sh']],
[30,['kill 2410','kill -9 2140','kill -0 2140'],['ps aux --sort=-%cpu | head -n 6','ps aux --sort=%mem | head -n 6','ps aux --sort=-%mem | head -n 5']],
[31,['renice 10 123','renice 5 1234','renice 1234 10'],['nice 10','renice','nice -n 10']],
[32,['sudo ionice -c 2 -n 0 -p 42','sudo ionice -c 2 -n 7 -p 24','sudo ionice -c 3 -p 42'],['ionice -p 24','ionice','ionice -c 2 -p 42']],
[33,['ldconfig','sudo ldconfig -p','sudo ldconfig -N'],['ldconfig','ldconfig -v','ldd -p']],
[34,['sudo systemctl disable lighttpd','sudo systemctl stop lighttpd','sudo systemctl disable --now nginx'],['dpkg -S /usr/bin/wget','dpkg -l curl','dpkg -s curl']],
[35,['sudo mkfs.ext4 /dev/vda1','sudo mkfs.ext4 /dev/vdb','sudo mkfs.xfs /dev/vdb1'],['lsblk','lsblk -o NAME,SIZE,TYPE','lsblk -d']],
[36,['sudo mount /dev/sdb1 /var/log/apache2','sudo mount /dev/sdb /var/log/nginx','sudo mount /dev/sdb2 /var/log/nginx'],['df -h | grep /dev/sdb2','df -h | grep /dev/sda1','df -h /var/log/apache2']],
[37,['lsblk','lsblk -d','lsblk -o NAME,SIZE'],['sudo fsck -n /dev/sdb1','sudo e2fsck -y /dev/sdb1','sudo e2fsck -p /dev/vda1']],
[38,['journalctl -b -1 | grep -i failed','journalctl -b | grep failed','journalctl -b | grep -i started'],['systemctl list-units','systemctl get','systemctl is-active multi-user.target']],
[39,['sudo mdadm --create /dev/md0 --level=0 --raid-devices=2 /dev/vdb1 /dev/vdc1','sudo mdadm --create /dev/md0 --level=1 --raid-devices=2 /dev/vdb1 /dev/vdb1','sudo mdadm --create /dev/md1 --level=1 --raid-devices=2 /dev/vdb1 /dev/vdc1'],['cat /proc/stat','sudo mdadm --detail /dev/md1','cat /proc/mdstat1']],
[40,['sudo lvcreate -n data -L 20M vg0','sudo lvcreate -n data -L 20G vg1','sudo lvcreate -n dev -L 20G vg0'],['pvs','vgs','lvcreate']],
[41,['sudo mount /dev/vg_storage/lv_data /mnt','sudo mount /dev/vg_storage/lv_cache /mnt/lvm_data','sudo mount /dev/vg_storage /mnt/lvm_data'],['df -h /mnt','df -h /mnt/lvm_data2','du -h /mnt/lvm_data']],
[42,['/dev/sda4 да','/dev/sda6 нет','нет'],['df -h /','du -h','df -i']],
[43,['ip route','ip link','ip -6 addr'],['ping -c 4 10.20.5.14','ping -c 3 10.20.5.21','ping 10.20.5.21']],
[44,['sudo asterisk -rx "pjsip show endpoints"','sudo asterisk -rx "core show channels"','sudo asterisk -rx pjsip show contacts'],['systemctl status nginx','systemctl is-enabled asterisk','systemctl status asteriks']],
[45,['почта 202','меню','203'],['fwconsole reload','fwconsole','fwconsole -v']],
[46,['sales Отправленные','manager Входящие','director Sent'],['nslookup daymayr.test','nslookup mail.daymayr.local','nslookup mail.test']],
[47,['ping -c 4 192.168.56.41','zabbix_get -s 192.168.56.40 -k agent.ping','zabbix_get -s 192.168.56.41 -k agent.version'],['systemctl is-enabled zabbix-agent','systemctl is-active zabbix-server','systemctl is-active agent']],
[48,['pgrep -f video_converter.py','ps aux | grep image_process.py','ps aux | grep video_converter.py'],['grep -F coat-09.jpg /var/log/photostock.log','grep ERROR /var/log/photostock.log','ls /var/photostock/queue | wc -l']],
[49,['sudo nginx -t','sudo nginx -t ; sudo systemctl reload nginx','sudo nginx -t && sudo systemctl reload apache2'],['curl -I http://daymayr.test','curl -k https://daymayr.test/index.php','curl --cacert /etc/ssl/certs/daymayr.crt https://daymayr.test/']]
]

const other={
  8:'id -Gn intern',10:'ls -l ./index.html',11:'umask -S',13:'sudo apt show curl',
  24:'sudo /usr/sbin/ufw status verbose',
  27:'sudo -u student crontab -l',31:'/usr/bin/nice',
  32:'ionice --pid 42',33:'/sbin/ldconfig -p',35:'lsblk --fs',
  38:'sudo systemctl get-default',39:'sudo mdadm --detail /dev/md0',40:'sudo lvs',
  45:'sudo fwconsole -V',47:'systemctl status zabbix-agent.service',
  49:'curl --cacert /etc/ssl/certs/daymayr.crt https://daymayr.test/index.php'
}
test('для всех 94 проверок есть эталон, другой верный способ и три содержательные ошибки',()=>{
  assert.deepEqual(cases.map(([n])=>n),order.slice(2).map((_,i)=>i+3))
  const failures=[]
  for(const [number,...parts] of cases){
    const id=order[number-1]
    for(const [i,errors] of parts.entries()){
      const task=i?changes[id]||familiar[id]:first[id]
      const accepted=line=>i===0?begin(1000+id,line).ok:changes[id]?end(id,line).ok:practiceResponse(id,line,task.command,task.output)!==null
      const alt=(i===0&&number===11?'sudo chmod g+s /srv/project_alpha/':i&&other[number])||
        [...task.also||[],...Object.keys(task.other||{})].find(cmd=>cmd!==task.command)
      const label='№'+number+' · '+(i+1)
      assert.ok(alt&&alt!==task.command,label)
      assert.equal(new Set(errors).size,3,label)
      for(const line of [task.command,alt])if(!accepted(line))failures.push(label+' отклонено '+line)
      for(const line of errors)if(accepted(line))failures.push(label+' засчитано '+line)
    }
  }
  assert.deepEqual(failures,[])
})

test('№20 · варианты DNS из разбора работают и в новой задаче',()=>{
  for(const line of ['dig @10.0.1.10 git.office.local +tcp','dig @10.0.1.10 GIT.office.local. A','dig @10.0.1.10 git.office.local A +tcp']){
    const result=end(23,line)
    assert.ok(result.ok,line)
    assert.match(result.output,/10\.0\.1\.21/)
  }
  for(const bad of ['dig @10.0.1.20 git.office.local A','dig @10.0.1.10 git.office.local AAAA'])assert.ok(!end(23,bad).ok)
})

test('№20–21 · флаги запроса могут идти до адреса сервера или после',()=>{
  assert.ok(end(23,'dig +tcp @10.0.1.10 git.office.local A').ok)
  assert.ok(begin(1045,'ping -c 3 -4 10.10.10.1').ok)
  assert.ok(!begin(1045,'ping -c -4 3 10.10.10.1').ok)
})

test('№26 · в самостоятельной задаче два новых источника и отдельное место назначения',()=>{
  assert.ok(begin(1005,'bash ~/backup.sh prices photos copies').ok)
  for(const args of ['prices photos copies/','./prices ./photos ./copies','photos/ prices/ copies/'])
    assert.ok(begin(1005,'bash ~/backup.sh '+args).ok)
  for(const cmd of ['bash ~/backup.sh prices photos','bash ~/backup.sh prices photos photos','bash ~/backup.sh prices prices copies','date +%F'])
    assert.equal(begin(1005,cmd).ok,false,cmd)
})

test('№28 · есть объяснение -C и расширенный список с датой',()=>{
  assert.match(first[21].success,/-C/)
  const list=end(21,'tar -tvzf /var/backups/istore-backup-$(date +%Y-%m-%d).tar.gz')
  assert.ok(list.ok)
  assert.match(list.output,/-rw-.*istore_db.sql/)
  assert.match(list.output,/var\/www\/istore\/index.html/)
  assert.equal(end(21,'tar -xvzf /var/backups/istore-backup-$(date +%F).tar.gz').ok,false)
})
