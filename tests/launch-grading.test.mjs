// Real probe bodies, controlled local files. Never execute a student's solution.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync,copyFileSync,utimesSync,chmodSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {runInNewContext} from 'node:vm'
import {lessons} from '../lab/pilot/lessons.mjs'

const read=file=>readFileSync(new URL('../lab/pilot/'+file,import.meta.url),'utf8')
function sandbox(t,n){
 const cwd=mkdtempSync(join(tmpdir(),'obarg-grade-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const put=(name,data)=>{
   const file=join(cwd,name)
   mkdirSync(dirname(file),{recursive:true})
   writeFileSync(file,data,{mode:0o700})
 }
 const probe=(setup='',change=s=>s,env={})=>{
   const body=change(read('scripts/check'+n+'.sh'))
   const result=execFileSync('/bin/bash',['--noprofile','--norc'],{
     input:setup+'\n'+body,cwd,timeout:6000,encoding:'utf8',
     env:{PATH:process.env.PATH,HOME:cwd,LC_ALL:'C',...env}
   })
   return result.trim().split('\n').filter(Boolean)
 }
 return {cwd,put,probe}
}

test('19 · CPU должен быть числом, десятая запись может заканчиваться без перевода строки',t=>{
 const {put,probe,cwd}=sandbox(t,19)
 const file=(path,data)=>put('filemaster/data/'+path,data)
 const metrics=[9,82,87,0,9,10,5,21,34,2].map((v,i)=>'2024-01-15 1'+i+':00 cpu='+v+' mem=71 disk=75')
 file('raw/events.log',Array(10).fill('[INFO] Open').join('\n'))
 file('raw/metrics.txt',metrics.join('\n'))
 const sorted=[...metrics].sort((a,b)=>parseInt(b.split('=')[1])-parseInt(a.split('=')[1]))
 file('processed/metrics_sorted.txt',sorted.join('\n')+'\n')
 const checks=()=>probe('same(){ cmp -s "$1" "$2"; }')
 assert.ok(checks().includes('raw'))
 assert.ok(checks().includes('sort'))
 file('processed/metrics_sorted.txt',metrics.join('\n'))
 assert.ok(!checks().includes('sort'))
 for(const bad of ['absent','2024-01-15 08:00 cpu=xx mem=49 disk=10']){
  file('raw/metrics.txt',Array(10).fill(bad).join('\n')+'\n')
  copyFileSync(join(cwd,'filemaster/data/raw/metrics.txt'),join(cwd,'filemaster/data/processed/metrics_sorted.txt'))
  assert.ok(!checks().includes('raw'))
  assert.ok(!checks().includes('sort'))
 }
})

test('27 · дата, содержимое и имя каждого файла обязательны, вложенная папка разрешена',t=>{
 const {put,probe,cwd}=sandbox(t,27)
 const names=['index.html','app.js','style.css']
 for(const name of names)put('blog/'+name,'one\n')
 put('blog_backup.sh','# /var/www/daymayr-blog /opt/backups\n')
 const check=()=>probe(`recent(){ printf "%s\\n" "$12026-01-01.tar.gz"; }
timeout(){ shift; "$@"; }`,s=>s.replace('site=/var/www/daymayr-blog','site="$HOME/blog"').replace('recent /opt/backups/','recent "$HOME"/'))
 const pack=(date,members)=>execFileSync('tar',['-czf','daymayr_blog_backup_'+date+'.tar.gz',...members],{cwd,env:{PATH:process.env.PATH,COPYFILE_DISABLE:'1'}})
 pack('2000-01-01',['blog'])
 assert.deepEqual(check(),['site'])
 put('blog_backup.sh','cd /var/www\ntar -czf /opt/backups/blog.tar.gz daymayr-blog\n')
 assert.deepEqual(check(),['site','script'])
 pack('2026-01-01',['blog'])
 assert.deepEqual(check(),['site','script','archive'])
 put('blog/app.js','two\n')
 assert.ok(!check().includes('archive'))
 pack('2026-01-01',['blog/app.js','blog/index.html'])
 assert.ok(!check().includes('archive'))
 pack('2026-01-01',['blog','blog/app.js'])
 assert.ok(!check().includes('archive'))
 pack('2026-01-01',['-C','blog',...names])
 assert.ok(check().includes('archive'))
 put('backup.sh','cd /var/www\\ntar -czf /opt/backups/website.tar.gz daymayr-blog\\n')
 put('blog_backup.sh','# obsolete\\n')
 assert.ok(check().includes('script'))
})

test('28 · дата MySQL-копии, работающий сценарий и файлы соответствуют заданию',t=>{
 const {put,probe,cwd}=sandbox(t,28)
 const check=()=>probe(`recent(){ printf "%s\\n" "$12026-01-02.tar.gz"; }
asroot(){ "$@"; }
active(){ return 0; }
timeout(){ shift; "$@"; }
sql(){ [[ $1 == saad_store_db || -f restored ]] || return 1; case $2 in *EXISTS*) [[ $1 == saad_store_db ]] && { [[ ! -f nothing ]]; echo $((1-$?)); } || cat restored;; *) echo skus;; esac; }`,s=>s.replace('/var/backups/saad_store','copies').replace('/var/www/saad_store','site'))
 for(const name of ['index.html','config.php']) put('site/'+name,'one\n')
 put('backup.sh','# mysqldump\n# find -mtime +7\n')
 put('site/test.sql','-- CREATE TABLE example (name INT);\n')
 mkdirSync(join(cwd,'copies'))
 const pack=date=>execFileSync('tar',['-czf','copies/saad_store-backup-'+date+'.tar.gz','site'],{cwd})
 pack('2000-01-01')
 assert.deepEqual(check(),['mysql'])
 pack('2026-01-02')
 assert.deepEqual(check(),['mysql','files','age'])
 const row="INSERT INTO `skus` VALUES (1,'go into town');\n"
 put('site/test.sql','-- Comment\nCREATE TABLE `skus` (id INT);\n'+row)
 put('backup.sh','mysqldump saad_store_db > store.sql\nfind copies -type f \\\n  -name "saad_store-backup-*" -mtime +7 -delete\n')
 pack('2026-01-02')
 assert.deepEqual(check(),['mysql','script','files','dump','age'])
 put('restored','1\n')
 assert.deepEqual(check(),['mysql','restore','script','files','dump','age'])
 // The tables came back, the orders did not.
 put('restored','0\n')
 assert.deepEqual(check(),['mysql','empty-restore','script','files','dump','age'])
 put('site/test.sql','CREATE TABLE `skus` (id INT);\n')
 pack('2026-01-02')
 assert.deepEqual(check(),['mysql','empty-restore','script','files','empty-dump','age'])
 // An empty live table has nothing to lose.
 put('nothing','')
 assert.deepEqual(check(),['mysql','restore','script','files','dump','age'])
 rmSync(join(cwd,'nothing'))
 put('site/test.sql','CREATE TABLE `skus` (id INT);\n'+row)
 pack('2026-01-02')
 rmSync(join(cwd,'restored'))
 // Without a name the command would delete everybody's old copies.
 put('backup.sh','mysqldump saad_store_db > store.sql\nfind /var/backups -mtime +7 -delete\n')
 assert.deepEqual(check(),['mysql','loose-rotation','files','dump','age'])
 put('site/test.sql','CREATE TABLE products (id INT);\n')
 put('backup.sh','mysqldump saad_store_db > store.sql\nfind copies -mtime +7 -print\nrm store.sql\n')
 pack('2026-01-02')
 assert.deepEqual(check(),['mysql','files','age'])
 put('site/test.sql','CREATE TABLE IF NOT EXISTS `skus` (id INT);\n'+row)
 put('backup.sh','mysqldump saad_store_db > store.sql\nfind "$DIR" -name "$NAME-*.tar.gz" -mtime "+7" -exec rm {} +\n')
 pack('2026-01-02')
 assert.deepEqual(check(),['mysql','script','files','dump','age'])
 put('site/config.php','two\n')
 assert.ok(!check().includes('files'))
})

test('29 · комментарии и пять заголовков не подтверждают рабочий монитор',t=>{
 const {put,probe}=sandbox(t,29)
 put('istore/server_monitor.sh','# --disk --mem --output --help\n')
 put('istore/file_stats.sh','#!/bin/bash\n# empty\n')
 put('my_report.txt','дисков\nпамяти\nCPU\nсервисов\nТоп-5\n')
 const check=()=>probe(`asroot(){ "$@"; }; has(){ grep -Eq -- "$1" "$2"; }; active(){ return 0; }`,s=>s.replaceAll('/tmp/my_report.txt','my_report.txt'))
 assert.deepEqual(check(),[])
 put('istore/server_monitor.sh','echo "--disk --mem --output --help"\n')
 put('istore/file_stats.sh','wc -l "$1"\n')
 assert.deepEqual(check(),['script','options','stats'])
 put('my_report.txt','Проверка дисков\n/: 20%\nПроверка памяти\nRAM: 70%\nCPU\nLoad average (1 мин): 0.4\nПроверка сервисов\n[OK] ssh — активен\nТоп-5\nstudent 41 1.2 bash\n')
 assert.deepEqual(check(),['script','options','report','stats'])
 put('my_report.txt','Проверка дисков\n/: 20%\nПроверка памяти\nRAM: 70%\nCPU\nКоличество ядер: 2\nПроверка сервисов\n[OK] ssh — активен\nТоп-5\nИТОГО: 2 предупреждения!\n')
 assert.ok(!check().includes('report'))
})

test('46 · нужны два замера, включая данные ЦП даже без model name на ARM',t=>{
 const {put,probe,cwd}=sandbox(t,46)
 const name=s=>'audit/audit_report_2026-12-15_20-51-0'+s+'.txt'
 const check=()=>probe('hostname(){ echo mail.daymayr.test; };timedatectl(){ echo Europe/Moscow; }')
 put('audit/audit.sh','#TODO\n')
 const fields=['Имя хоста','IP-адреса','Версия ОС','Процессор','Оперативная память','Дисковое пространство','Uptime и нагрузка']
 const empty=fields.join('\n')+'\nmail.daymayr.test Europe/Moscow\n'
 put(name(1),empty);put(name(2),empty)
 assert.deepEqual(check(),['reports','hostname','tz'])
 put('audit/audit.sh','hostname -I\nuptime\n')
 const data=['mail.daymayr.test\nEurope/Moscow','192.168.56.46','Ubuntu 24.04','Количество ядер: 2','Mem: 1.9Gi','/dev/sda 6G','up 5 min']
 const full=fields.map((f,i)=>f+'\n'+data[i]).join('\n')
 put(name(2),full)
 assert.ok(!check().includes('sections'))
 put(name(1),full.replace('mail.daymayr.test','mail-01').replace('Europe/Moscow','UTC'))
 const complete=['script','reports','hostname','tz','sections','final']
 const recency=(n,time)=>utimesSync(join(cwd,name(n)),time,time)
 recency(1,100); recency(2,101)
 assert.deepEqual(check(),complete)
 // Earlier local time, later actual report. A note in another section does not count.
 put(name(1),full.replace('Europe/Moscow','Часовой пояс — Europe/Moscow'))
 put(name(2),full.replace('mail.daymayr.test','mail-01').replace('Europe/Moscow','UTC')+'\nmail.daymayr.test Europe/Moscow\n')
 recency(1,101);recency(2,100)
 assert.deepEqual(check(),complete)
 recency(2,102)
 assert(!check().includes('final'))
})

test('47 · интервал, последнее значение и триггер должны относиться к одной метрике',t=>{
 const {probe}=sandbox(t,'47-monitor')
 const setup=`systemctl(){ :; }
timeout(){ echo 1; }
sudo(){ case "$*" in
 *"FROM hosts h"*) echo 401 ;;
 *"FROM hosts_templates"*) echo 'Linux by Zabbix agent' ;;
 *"itemid,delay"*"mariadbd"*) echo "100 15s" ;;
 *"itemid,delay"*"mysqld"*) echo "200 $SECOND" ;;
 *"history_uint"*"itemid=100"*) echo 1 ;;
 *"history_uint"*"itemid=200"*) echo "$FRESH" ;;
 *"triggers"*"f.itemid=200"*) echo '{9}=0 9' ;;
 esac; }`
 const check=(SECOND,FRESH)=>probe(setup,s=>s,{SECOND,FRESH})
 assert.deepEqual(check('60s','0'),['zabbix','probe','host','template','item','fresh'])
 assert.ok(!check('15s','0').includes('trigger'))
 assert.ok(check('15s','1').includes('trigger'))
 for(const condition of ['{9} = 0','({9}=0)','(({9}) < 1)']){
  assert.ok(probe(setup.replace('{9}=0',condition),s=>s,{SECOND:'15s',FRESH:'1'}).includes('trigger'))
 }
 assert(!probe(setup.replace('{9}=0','{9}=0 or {9}=1'),s=>s,{SECOND:'15s',FRESH:'1'}).includes('trigger'))
})

const app=read('app.js')
const notify=app.slice(app.indexOf("function notifyCourse("),app.indexOf("if(embedded){\n window.addEventListener"))
for(const n of [36,38,39,49])test(n+' · явная повторная проверка передаёт ошибку после рестарта без ложного зачёта',()=>{
 const lesson=lessons.find(x=>x.n===n),keys=Object.keys(lesson.checks)
 const action=n===49?'verify-shop':'verify-restart'
 function receive({passed=keys.slice(1),verified=false,serial=11,ready=true,ok=true,submitted=true,time=104}={}){
  const report={passed,verified,installing:false,time}
  const data={checks:{[n]:report},examples:[],notice:{serial,action,n,ok}}
  let msg
  runInNewContext(notify+'\nnotifyCourse()',{
    courseOrigin:'mock-course',data,online:true,sending:false,inLesson:true,lockedLesson:n,
    submitted:submitted?{serial:11,action,at:101}:null,current:()=>lesson,get:()=>({ready}),
    rememberCheck(){},parent:{postMessage:m=>msg=m}
  })
  return JSON.parse(JSON.stringify(msg.result))
 }
 assert.deepEqual(receive().failed,[keys[0]])
 assert.equal(receive({passed:keys,verified:true}).verified,true)
 for(const options of [{passed:keys},{ready:false},{serial:14},{submitted:false},{ok:false},{time:100}]){
   assert.equal(receive(options),null)
 }
})


test('12 · отдел, фактическое право и конечное значение umask проверяются независимо',t=>{
 const {put,probe}=sandbox(t,12)
 const state=(group,write)=>{
  const setup=`member(){ [[ $1 != intern_max || $GROUP == yes ]]; }
asroot(){
  if [[ $1 == -u ]]; then
    if [[ $2 == intern_max && $3 == test && $4 == -w ]]; then [[ $WRITE == yes ]];return;fi
    shift 2
  fi
  "$@"
}
perms(){ if [[ $1 == design ]];then echo root:designers:775;fi; }`
  return probe(setup,s=>s.replace('cd /srv/daymayr','cd "$HOME"').replaceAll('/home/intern_max/','./'),{GROUP:group,WRITE:write})
 }
 put('design/qa','sample')
 put('.bashrc','# umask 027\n')
 put('.profile','umask 0270\n')
 assert.deepEqual(state('no','no'),[])
 put('.profile','umask 0027 # the intended mask\n')
 assert.deepEqual(state('yes','no'),['groups','mask'])
 assert.deepEqual(state('yes','yes'),['groups','design','mask'])
 put('.profile','umask 027\numask 022\n')
 assert(!state('yes','yes').includes('mask'))
 put('.profile','umask 022\numask 027\n')
 assert(state('yes','yes').includes('mask'))
})

test('26 · $# перед -d не начинает комментарий, аргументы из комментария не считаются',t=>{
 const {put,probe}=sandbox(t,26)
 const actual='if [ "$#" -ne 3 ] || [ ! -d "$1" ] || [ ! -d "$2" ] || [ ! -d "${3}" ];then exit 1;fi\n'
 put('backup26.sh',actual)
 assert.deepEqual(probe(),['script','args'])
 put('backup26.sh','echo "$1 $2 $3"\nif [ -d "$1" ];then echo hi;fi\n')
 assert.deepEqual(probe(),['script'])
 put('saad_store_backups/backups/backup_2000-01-01.tar.gz','test')
 const dated=()=>probe(`archive_has(){ return 0; };recent(){ printf "%s\\n" "$12026-01-05.tar.gz"; }`)
 assert(!dated().includes('archive'))
 put('saad_store_backups/backups/backup_2026-01-05.tar.gz','test')
 assert(dated().includes('archive'))
 put('backup26.sh','# '+actual+'echo "$1" # "$2" "$3" -d folder\n')
 assert.deepEqual(probe(),['script'])
})

test('36 и 39 · noauto и конфликтующие записи не подтверждают автозагрузку',t=>{
 for(const n of [36,39]){
  const {probe}=sandbox(t,n)
  const check=options=>probe('mountuuid(){ return 0; }\nfindmnt(){ printf "%s\\n" "$OPTS"; }',
   s=>s.slice(s.lastIndexOf('( mountuuid ')),{OPTS:options}).includes('auto')
  assert.equal(check('defaults,nofail'),true)
  assert.equal(check('defaults'),n===39)
  assert.equal(check('defaults,noauto,nofail'),false)
  assert.equal(check('defaults,nofail\ndefaults,nofail'),false)
 }
})

test('38 · одна верная запись и одна конфликтующая не дают зачёт',t=>{
 const {put,probe}=sandbox(t,38)
 const entry='/var/lib/daymayr/38.img /data ext4 defaults,loop,nofail 0 0\n'
 const actual=data=>{
   put('testfile',data)
   return probe('',s=>s.split('# В fstab')[0].replace('/var/lib/daymayr/fstab.38','testfile')+'\nexit 0')
 }
 assert.deepEqual(actual(entry+'# '+entry),['sample'])
 assert.deepEqual(actual(entry+entry.replace('defaults','defualts')),[])
 assert.deepEqual(actual(entry+entry.replace('/38.img','/37.img')),[])
})

test('24 · наличие файла не доказывает разрешение sudo, вход по ключу или действие ufw',t=>{
 const {probe}=sandbox(t,'24-guard-01')
 const setup=`member(){ :; }
active(){ :; }
listen(){ return 1; }
asroot(){
  case "$1 $2 $3" in
   "stat -c %U:%a") echo "$OWNER:600" ;;
   "test -f "*) return 0 ;;
   "test -L "*) return 1 ;;
   "-l -U secadmin") [[ $CAN == yes ]] ;;
   "-u secadmin test") return 0 ;;
   "/usr/sbin/sshd -T ") printf '%s\n' 'permitrootlogin no' 'maxauthtries 3' "passwordauthentication $PASSWORD" ;;
   "-u secadmin ssh-keygen") echo '256 SHA256:allow student (ED25519)' ;;
   "journalctl "*) printf '%s\n' "$RECORD" ;;
   "fail2ban-client status sshd") return 0 ;;
   "fail2ban-client get sshd") case "$4" in
      maxretry) echo 3;; bantime) echo 3600;; actions) echo "$ACT";; esac ;;
   *) return 1 ;;
  esac
}`
 const RECORD='Accepted publickey for secadmin from 192.168.56.20 port 50000 ssh2: ED25519 SHA256:allow'
 const grade=vars=>probe(setup,s=>s,{CAN:'yes',ACT:'ufw',OWNER:'secadmin',PASSWORD:'no',RECORD,...vars})
 assert.deepEqual(grade({}),['admin','login-confirmed','sshd','jail'])
 assert(!grade({PASSWORD:'yes'}).includes('sshd'))
 assert(!grade({CAN:'no'}).includes('admin'))
 assert(!grade({OWNER:'other'}).includes('admin'))
 assert(!grade({ACT:'test'}).includes('jail'))
 for(const row of ['',RECORD.replace('Accepted','Failed'),RECORD.replace('allow','wrong'),RECORD.replace('.20 ','.14 '),RECORD.replace('secadmin','student')]){
   assert(!grade({RECORD:row}).includes('login-confirmed'))
 }
})
test('24 · автоматическая проверка требует и маршрута с клиента, и реального входа из журнала',async()=>{
 const {checkResult}=await import('../lab/pilot/grading.mjs')
 const lesson=lessons.find(x=>x.n===24)
 const run=(guard,client)=>checkResult(lesson,async m=>m.id==='client-01'?client:guard)
 const result=await run('admin','client')
 assert.deepEqual(result.passed,['admin'])
 assert.match(result.details.client,/повтори вход/)
 assert.deepEqual((await run('login-confirmed','')).passed,[])
 assert.deepEqual((await run('login-confirmed','client')).passed,['client'])
})


test('11 · SGID без лишнего доступа, итоговая маска в сценарии профиля',t=>{
 const {put,probe,cwd}=sandbox(t,11)
 // «sudo -u agent001 cat mask.sh»: the guest answers for both agents, only reading is asked for.
 const check=(mode,reads=1)=>probe('perms(){ echo "root:secret_agents:$MODE"; }; member(){ return 1; }; asroot(){ [[ $1 == -u && $READS == 1 && $4$5 == *mask.sh* ]] || return 1; shift 2; "$@"; }',
   s=>s.replace('/etc/profile.d/secret_agents_umask.sh','mask.sh'),{MODE:mode,READS:String(reads)})
 put('mask.sh','umask 0027\numask 022\n')
 assert.deepEqual(check('2777'),[])
 put('mask.sh','umask 0022\numask 027 # group\n')
 assert.deepEqual(check('2770'),['sgid','mask'])
 chmodSync(join(cwd,'mask.sh'),0o644)
 assert.deepEqual(check('2770'),['sgid','mask'],'право на запуск не нужно')
 assert.deepEqual(check('2770',0),['sgid'],'агенты не читают файл')
 put('mask.sh','')
 assert.deepEqual(check('2770'),['sgid'])
})

test('12 · четыре файла созданы сотрудниками из задания',t=>{
 const {probe}=sandbox(t,12)
 const state=name=>probe(`
   asroot(){ [[ "$1" == test && "$2" == '-f' && $3 != /home/* ]]; }
   member(){ return 1; }
   perms(){
    case $1 in
      code/app.py) echo "$name:developers:644";;
      code/main.py|design/review.txt) echo dev_anna:developers:644;;
      design/mockup.psd) echo design_vera:designers:644;;
    esac
   }
 `,s=>s.replace('cd /srv/daymayr','cd "$HOME"'),{name})
 assert(state('dev_boris').includes('files'))
 assert(!state('dev_anna').includes('files'))
})

test('19 · отсутствие последнего перевода строки допустимо, неверное время нет',t=>{
 const {put,probe}=sandbox(t,19)
 const events=['ERROR','INFO','WARNING','ERROR','INFO','ERROR','INFO','INFO','INFO','WARNING'].map(s=>'['+s+'] item')
 const metrics=time=>Array(10).fill('2026-01-11 '+time+' cpu=1 mem=2 disk=3').join('\n')
 put('filemaster/data/raw/events.log',events.join('\n'))
 put('filemaster/data/raw/metrics.txt',metrics('88:99'))
 put('filemaster/reports/errors.txt',events.filter(e=>e.includes('ERROR')).join('\n'))
 put('filemaster/reports/issues.txt',events.filter(e=>!e.includes('INFO')).join('\n'))
 assert.deepEqual(probe(),['errors','issues'])
 put('filemaster/data/raw/metrics.txt',metrics('12:50'))
 assert.deepEqual(probe(),['raw','errors','issues'])
})

test('38 · один путь не может иметь две конфликтующие записи с разным завершающим слешем',t=>{
 const {put,probe}=sandbox(t,38)
 const row='/var/lib/daymayr/38.img /data ext4 defaults,loop,nofail 0 0\n'
 const check=()=>probe('mountdev(){ return 1; };asroot(){ return 1; }',s=>s.replace('/etc/fstab','table'))
 put('table',row)
 assert(check().includes('fstab'))
 put('table',row+'/other.img /data/ ext4 defaults 0 0\n')
 assert(!check().includes('fstab'))
})

test('3 · резервная копия и образец не должны указывать на один и тот же файл',t=>{
 const {put,probe}=sandbox(t,3)
 put('config.example','DB_HOST=localhost\n')
 put('daymayr_store/config/config.prod','DB_HOST=localhost\n')
 const run=setup=>probe(setup,s=>s.replace('cd /home/student','cd "$HOME"'))
 const status=setup=>run(setup).filter(k=>['copy','logs'].includes(k))
 assert.deepEqual(status('mkdir daymayr_store/logs; cp -R daymayr_store/config daymayr_store/logs/'),['copy','logs'])
 let step=0
 const setup=cmd=>'cd daymayr_store; mv logs/config old-example-'+(++step)+'; '+cmd+'; cd ..'
 assert.deepEqual(status(setup('ln -s ../config logs/config')),['copy'])
 assert.deepEqual(status(setup('mkdir logs/config; ln config/config.prod logs/config/config.prod')),['copy'])
 assert.deepEqual(status(setup('mkdir logs/config; ln -s ../../config/config.prod logs/config/config.prod')),['copy'])
 assert.deepEqual(status(setup('mkdir logs/config; ln ../config.example logs/config/config.prod')),['copy'])
 assert.deepEqual(status(setup('mv config/config.prod original; ln ../config.example config/config.prod; mkdir logs/config; cp ../config.example logs/config/config.prod')),['logs'])
 assert.deepEqual(status(setup('mv config/config.prod earlier; ln -s ../../config.example config/config.prod; mkdir logs/config; cp ../config.example logs/config/config.prod')),[])
 assert.deepEqual(status(setup('mv config/config.prod earlier2; cp ../config.example config/config.prod; cp -R config logs/')),['copy','logs'])
})

// The shared probes run for real, only the guest's answers are supplied.
const shared=read('scripts/common.sh').replace(/^cd "\$HOME".*$/m,'').replace(/^exec 2>.*$/m,'').replace(/^export PATH.*$/m,'')
const ask=(script,env={})=>{
 try{return execFileSync('/bin/bash',['--noprofile','--norc'],{input:shared+'\n'+script,encoding:'utf8',timeout:6000,env:{PATH:process.env.PATH,...env}}).trim()}
 catch(e){return 'exit '+e.status}
}

test('fstab · строка от blkid с кавычками и путь со слешем в конце верны, чужой UUID и комментарий нет',t=>{
 const {put,cwd}=sandbox(t,36)
 const ok=line=>{
  put('fstab',line+'\n')
  return ask('asroot(){ echo abc-1; }\nmountuuid /srv/backup /dev/sdb1 && echo yes',{FSTAB:join(cwd,'fstab')})==='yes'
 }
 for(const line of ['UUID=abc-1 /srv/backup ext4 defaults 0 2','UUID="abc-1" /srv/backup ext4 defaults 0 2','UUID="abc-1"\t/srv/backup/\text4 defaults,nofail 0 2'])assert.equal(ok(line),true,line)
 for(const line of ['UUID=zzz /srv/backup ext4 defaults 0 2','# UUID=abc-1 /srv/backup ext4 defaults 0 2','UUID=abc-1 /srv/other ext4 defaults 0 2','UUID=abc-1 /srv/backup xfs defaults 0 2'])assert.equal(ok(line),false,line)
})

test('ufw · список портов и limit засчитываются, запрет и чужой порт нет',()=>{
 const ok=(port,rule)=>ask(`allowed '${port}' "$RULE" && echo yes`,{RULE:'Status: active\n\n'+rule})==='yes'
 for(const [port,rule] of [['80','80/tcp                     ALLOW       Anywhere'],['443','80,443/tcp                 ALLOW       Anywhere'],['80','80,443/tcp ALLOW Anywhere'],['2222','2222/tcp                   LIMIT       Anywhere'],['OpenSSH|22','OpenSSH ALLOW Anywhere'],['OpenSSH|22','22/tcp LIMIT Anywhere']])assert.equal(ok(port,rule),true,rule)
 for(const [port,rule] of [['80','8080/tcp ALLOW Anywhere'],['22','2222/tcp ALLOW Anywhere'],['80','80/tcp DENY Anywhere'],['443','80,8443/tcp ALLOW Anywhere']])assert.equal(ok(port,rule),false,rule)
})

test('архив · вчерашний и позавчерашний годятся, старый и переименованный нет',t=>{
 const {put,cwd}=sandbox(t,26)
 // GNU date and stat of the guest, reduced to what the probe asks for.
 const setup=`asroot(){ if [[ $1 == stat ]];then echo "$MADE";else "$@";fi; }
date(){ case "$2" in "-0 day") echo 2026-01-05;; "-1 day") echo 2026-01-04;; "-2 day") echo 2026-01-03;; @*) echo "$MADE";; *) echo 2026-01-05;; esac; }`
 const found=(name,made)=>{put(name,'x');const out=ask(setup+'\nrecent "'+cwd+'/a_"',{MADE:made});rmSync(join(cwd,name));return out===join(cwd,name)}
 assert.equal(found('a_2026-01-05.tar.gz','2026-01-05'),true)
 assert.equal(found('a_2026-01-04.tar.gz','2026-01-04'),true)
 assert.equal(found('a_2026-01-03.tar.gz','2026-01-03'),true)
 assert.equal(found('a_2026-01-02.tar.gz','2026-01-02'),false)
 assert.equal(found('a_2026-01-04.tar.gz','2026-01-05'),false)
})

test('15 · отчёт на русском и вывод команд равноценны, пустые слова без службы нет',t=>{
 const {put,probe}=sandbox(t,15)
 const ok=text=>{put('learning_report.txt',text);return probe('enabled(){ return 1; }; active(){ return 1; }; systemctl(){ :; }; web(){ return 1; }').includes('report')}
 assert.equal(ok('learning.service активна\nАвтозапуск включён\nПамять 1 ГБ\nСредняя нагрузка 0.02\n'),true)
 assert.equal(ok('learning.service enabled\nMem: 957\nload average: 0.02\n'),true)
 assert.equal(ok('Автозапуск включён\nПамять 1 ГБ\nНагрузка 0.02\n'),false)
 assert.equal(ok('learning.service активна\nПамять 1 ГБ\nНагрузка 0.02\n'),false)
})

test('33 · cron.d и запуск через bash выполняют условие, другой интервал нет',t=>{
 const {probe}=sandbox(t,33)
 const cron=(tab,dir='')=>probe('active(){ return 0; }; pgrep(){ :; }; systemctl(){ :; }; has(){ return 1; }\nasroot(){ case "$1" in crontab) echo "$TAB";; cat) echo "$DIR";; test) return 0;; *) return 1;; esac; }',s=>s,{TAB:tab,DIR:dir}).includes('cron')
 assert.equal(cron('*/5 * * * * /usr/local/bin/server_check.sh'),true)
 assert.equal(cron('*/5 * * * * /bin/bash /usr/local/bin/server_check.sh >/dev/null'),true)
 assert.equal(cron('','*/5 * * * * root /usr/local/bin/server_check.sh'),true)
 assert.equal(cron('','*/5 * * * * student /usr/local/bin/server_check.sh'),false)
 assert.equal(cron('*/15 * * * * /usr/local/bin/server_check.sh'),false)
 assert.equal(cron('# */5 * * * * /usr/local/bin/server_check.sh'),false)
})

test('7 · числа в отчёте сверяются с сервером, а не придумываются',t=>{
 const {put,probe}=sandbox(t,7)
 const report=(c,l)=>put('checklist.txt','Шаг 1: ping\nШаг 2: nginx\nШаг 3: найдено '+c+' файлов .conf\nШаг 4: за 3 дня найдено '+l+' файлов в /var/log\n')
 const check=()=>probe(`asroot(){ case "$1" in locate) seq 400;; find) seq 20;; *) "$@";; esac; }; pkg(){ return 1; }`,s=>s.replaceAll('/home/testuser/checklist.txt','checklist.txt'))
 report(400,20);assert.deepEqual(check().filter(k=>['index','logs'].includes(k)),['index','logs'])
 report(370,22);assert.deepEqual(check().filter(k=>['index','logs'].includes(k)),['index','logs'])
 report(1,0);assert.deepEqual(check().filter(k=>['index','logs'].includes(k)),[])
 report('много','пара');assert.deepEqual(check().filter(k=>['index','logs'].includes(k)),[])
})

test('9 · блокировка нужна настоящая: был пароль, он закрыт, срок учётки вышел',t=>{
 const {put,probe}=sandbox(t,9)
 const line=(hash,until='')=>put('shadow','root:*:1::::::\nvasiliy.k:'+hash+':20000:0:99999:7::'+until+':\n')
 const check=()=>probe('asroot(){ "$@"; }; member(){ return 1; }',s=>s,{SHADOW:'shadow'})
 for(const [hash,until,want] of [['!','','no-password'],['*','1','no-password'],['$y$j9T$abc','','password-open'],['!$y$j9T$abc','','account-open'],['!$y$j9T$abc','99999','account-open'],['!$y$j9T$abc','1','locked'],['!!$6$abc','0','locked']]){
  line(hash,until);assert.deepEqual(check(),[want],hash+' '+until)
 }
 put('shadow','root:*:1::::::\n');assert.deepEqual(check(),[])
})

test('49 · пароль из примера и открытый файл не проходят, свой пароль с правами 640 проходит',async()=>{
 const script=readFileSync(new URL('../lab/pilot/scripts/check49.sh',import.meta.url),'utf8')
 const part=script.slice(script.indexOf('app=/var/www'),script.indexOf('# Есть журналы'))
 const run=(example,nobody,write,web,folder=0)=>execFileSync('/bin/bash',['--noprofile','--norc'],{encoding:'utf8',input:`
asroot(){ case "$*" in
 'test -f '*) return 0;;
 'grep '*) return ${example?0:1};;
 '-u nobody '*) return ${nobody?0:1};;
 '-u www-data test -w /var/www/daymayr') return ${folder?0:1};;
 '-u www-data test -w '*) return ${write?0:1};;
 '-u www-data test -r '*) return ${web?0:1};;
esac; return 1; }
`+part}).trim()
 assert.equal(run(1,0,0,1),'default-password')
 assert.equal(run(0,1,0,1),'open-password')
 assert.equal(run(0,0,1,1),'open-password')
 assert.equal(run(0,0,0,0),'')
 assert.equal(run(0,0,0,1),'secret')
 assert.equal(run(0,0,0,1,1),'open-folder')
 const {checkResult}=await import('../lab/pilot/grading.mjs'),lesson=lessons.find(x=>x.n===49)
 const hint=async line=>(await checkResult(lesson,async()=>line+'\ndomain-ok')).details?.secret
 assert.match(await hint('default-password'),/пароль из примера/)
 assert.match(await hint('open-password'),/права 640/)
 assert.match(await hint('open-folder'),/правами 750/)
 assert.equal(await hint('secret'),undefined)
})

const hints=async(n,lines)=>{
 const {checkResult}=await import('../lab/pilot/grading.mjs')
 return checkResult(lessons.find(x=>x.n===n),async()=>lines)
}

test('16 · listen с адресом 0.0.0.0 и звёздочкой это тот же порт 80, старый конфиг нет',t=>{
 const {put,probe}=sandbox(t,16)
 const ok=(listen,root='/var/www/client/html')=>{
  put('client.conf','server {\n  '+listen+'\n  root '+root+';\n}\n')
  return probe('has(){ grep -Eq -- "$1" "$2"; }; active(){ return 1; }; web(){ :; }',s=>s.replace('f=/etc/nginx/sites-enabled/client.conf','f=client.conf')).includes('port')
 }
 for(const line of ['listen 80;','listen 80 default_server;','listen 0.0.0.0:80;','listen *:80;','listen\t80;'])assert.equal(ok(line),true,line)
 assert.equal(ok('listen 80;','/var/www/client/html/'),true)
 for(const line of ['listen 8081;','listen 8080;','# listen 80;','listen 0.0.0.0:8080;','listen 127.0.0.1:80;',''])assert.equal(ok(line),false,line)
 assert.equal(ok('listen 80;','/var/www/html/old'),false)
})

test('17 · ночная ротация журналов не портит верную работу, оставленный файл виден',t=>{
 const {put,probe,cwd}=sandbox(t,17)
 const helpers=shared.slice(shared.indexOf('archive_has()'))
 const run=()=>probe('asroot(){ "$@"; }\n'+helpers,s=>s.replace('p=/var/log/nginx','p=nginx'))
 const sh=cmd=>execFileSync('/bin/bash',['-c',cmd],{cwd})
 const log='a GET / 200\nb GET /shop WARNING slow response\nc GET /about WARNING timeout\n'
 put('nginx/access.log',log)
 assert.deepEqual(run(),[],'ничего не сделано')
 for(const [i,f] of ['access.log.1.gz','access.log.2.gz','error.log.1.gz'].entries())sh(`echo "old log data ${i}" | gzip > nginx/${f}`)
 put('warnings.log',log.split('\n').slice(1,3).join('\n')+'\n')
 sh('tar -czf nginx/archived_logs.tar.gz -C nginx access.log.1.gz access.log.2.gz error.log.1.gz')
 assert.deepEqual(run(),['warnings','archive'],'исходные журналы остались рядом')
 sh('rm nginx/*.log.*.gz')
 assert.deepEqual(run(),['warnings','archive','clean'])
 // First night: access.log.1. Second night: it is packed and takes the name of an archived file.
 sh('mv nginx/access.log nginx/access.log.1; : > nginx/access.log')
 assert.deepEqual(run(),['warnings','archive','clean'],'первая ночь')
 sh('gzip -c nginx/access.log.1 > nginx/access.log.2.gz; rm nginx/access.log.1; echo x | gzip > nginx/error.log.1.gz')
 assert.deepEqual(run(),['warnings','archive','clean'],'вторая ночь')
 put('warnings.log','придумано WARNING slow response\nпридумано WARNING timeout\n')
 assert.ok(!run().includes('warnings'))
 put('warnings.log','')
 assert.ok(!run().includes('warnings'))
 sh('mkdir nginx/old_logs')
 assert.ok(!run().includes('clean'))
})

test('22 · шлюз в сводке можно назвать словом default или адресом',t=>{
 const {put,probe}=sandbox(t,'22-client-01')
 const ok=text=>{
  put('summary.txt',text)
  return probe('ip(){ echo "default via 10.0.2.2 dev enp0s3"; }; getent(){ :; }; dig(){ :; }',s=>s.replaceAll('/tmp/network_summary.txt','summary.txt')).includes('summary')
 }
 assert.equal(ok('192.168.56.20/24\ndefault via 10.0.2.2\nLISTEN 0 128\n'),true)
 assert.equal(ok('192.168.56.20/24\nШлюз 10.0.2.2\nLISTEN 0 128\n'),true)
 assert.equal(ok('192.168.56.20/24\nLISTEN 0 128\n'),false)
 assert.equal(ok('default via 10.0.2.2\nLISTEN 0 128\n'),false)
 assert.equal(ok(''),false)
})

test('25 · прежние 770 засчитаны с советом, 2770 с масками без совета, чужие права нет',async t=>{
 const {probe}=sandbox(t,'25-server')
 const run=(mode,mask,group,inherit='No')=>probe(`sudo(){ shift; case "$*" in
  *parameter-name=path*) for a in "$@";do case $a in --section-name=*) echo "/srv/samba/\${a#*=}";; esac;done;;
  *"create mask"*) echo "$MASK";; *"force create mode"*) echo 0000;; *"force group"*) echo "$GROUP";; *"inherit permissions"*) echo "$INHERIT";;
  *browseable*) echo No;; "stat -c %a "*) echo "$MODE";;
  *stat*design) echo "root:designers:$MODE";; *stat*public) echo root:users:775;; *stat*contracts) echo accountant:accountant:700;;
 esac; }; systemctl(){ return 0; }`,s=>s,{MODE:mode,MASK:mask,GROUP:group,INHERIT:inherit})
 assert.deepEqual(run('770','0744',''),['smbd','public','design','own-files','contracts'])
 assert.deepEqual(run('2770','0744',''),['smbd','public','design','own-files','contracts'])
 assert.deepEqual(run('2770','0660','designers'),['smbd','public','design','contracts'])
 assert.deepEqual(run('770','0660','designers'),['smbd','public','design','contracts'])
 assert.deepEqual(run('2770','0744','','Yes'),['smbd','public','design','contracts'])
 for(const mode of ['777','2777','755','700'])assert.ok(!run(mode,'0660','designers').includes('design'),mode)
 const old=await hints(25,'design\nown-files')
 assert.ok(old.passed.includes('design'))
 assert.match(old.details.design,/^Засчитано.*2770/)
 assert.equal((await hints(25,'design')).details,undefined)
 assert.equal((await hints(25,'own-files')).details,undefined)
})

test('26 · скрипт, который только сообщает об ошибке и идёт дальше, не проходит',async t=>{
 const {put,probe}=sandbox(t,26)
 const run=body=>{put('backup26.sh','#!/bin/bash\n'+body);return probe('archive_has(){ return 1; }; recent(){ echo none; }')}
 const tar='\ntar -czvf "$3/backup.tar.gz" "$1" "$2" || exit 1\necho "Готово; $3"\nexit 0\n'
 const good=['script','args'],bad=['script','no-stop']
 const count='if [ $# -ne 3 ]; then\n  echo "Нужно три пути; порядок ниже"\n  exit 1\nfi\n'
 for(const [body,want] of [
  [count+'for d in "$1" "$2"; do\n if [ ! -d "$d" ]; then echo "нет $d"; exit 1; fi\ndone'+tar,good],
  ['[ $# -eq 3 ] || { echo "порядок"; exit 1; }\n[ -d "$1" ] && [ -d "$2" ] || { echo "нет папки"; exit 2; }'+tar,good],
  ['die(){ echo "$1" >&2; exit 1; }\n[ $# -eq 3 ] || die "порядок"\n[ -d "$1" ] || die a\n[ -d "$2" ] || die b'+tar,good],
  ['if [ $# -ne 3 ]; then\n echo "порядок"\nelif [ ! -d "$1" ] || [ ! -d "$2" ]; then\n echo "нет папки"\nelse\n tar -czvf "$3/b.tar.gz" "$1" "$2"\nfi\n',good],
  [count+'bad=0\nfor d in "$1" "$2"; do [ -d "$d" ] || { echo "нет $d"; bad=1; }; done\n[ $bad = 0 ] || exit 1'+tar,good],
  [count+'OUT="$3"\n[ -d "$1" ] || exit 1\n[ -d "$2" ] || exit 1\nif [ ! -d "$OUT" ]; then echo "создам папку"; fi\nmkdir -p "$OUT"'+tar,good],
  ['if [ $# -ne 3 ]; then\n echo "порядок"\nfi\n[ -d "$1" ] || echo "нет"\n[ -d "$2" ] || echo "нет"'+tar,bad],
  [count+'if [ ! -d "$1" ]; then echo "нет"; exit 1; fi\nif [ ! -d "$2" ]; then echo "нет"; fi'+tar,bad],
  ['usage(){ echo "порядок"; }\nif [ $# -ne 3 ]; then usage; fi\n[ -d "$1" ] || exit 1\n[ -d "$2" ] || exit 1'+tar,bad],
  ['mkdir -p /tmp/backups'+tar,['script']]
 ])assert.deepEqual(run(body),want,body)
 assert.match((await hints(26,'script\nno-stop')).details.args,/exit 1/)
})

test('32 · библиотеки пользователя засчитаны с советом, у root без совета, без файлов ничего',async t=>{
 const {probe}=sandbox(t,32)
 const run=(owner,elf='DYN')=>probe('readelf(){ echo "$ELF"; }; ldconfig(){ :; }; stat(){ echo "$OWNER"; }',s=>s,{OWNER:owner,ELF:elf})
 assert.deepEqual(run('student'),['libs','loose-libs'])
 assert.deepEqual(run('root'),['libs'])
 assert.ok(!run('root','').includes('libs'))
 assert.match((await hints(32,'libs\nloose-libs')).details.libs,/^Засчитано.*root/)
 assert.equal((await hints(32,'loose-libs')).details,undefined)
})

test('37 · пункт про обычный режим зеленеет только после ремонта',t=>{
 const {probe}=sandbox(t,37)
 const run=(state,mounted)=>probe('asroot(){ case "$1" in tune2fs) echo "Filesystem state:         $STATE";; *) return 1;; esac; }; mountdev(){ echo "$DEV"; }; active(){ [[ $1 == multi-user.target ]]; }',s=>s,{STATE:state,DEV:mounted}).includes('boot')
 assert.equal(run('not clean',''),false)
 assert.equal(run('clean',''),false)
 assert.equal(run('clean','/dev/loop0'),true)
})

test('45 · расписание по UTC засчитано, но с подсказкой про пояс',async()=>{
 assert.match((await hints(45,'debian\nhours\nutc-clock')).details.hours,/часовой пояс/)
 assert.equal((await hints(45,'debian\nhours')).details,undefined)
 const zone=read('scripts/check45.sh').split('\n').filter(l=>/^zone=|utc-clock/.test(l)).join('\n')
 const run=(own,system)=>ask('query(){ echo "$OWN"; }; timedatectl(){ echo "$SYSTEM"; }; tc=1\n'+zone,{OWN:own,SYSTEM:system})
 for(const system of ['UTC','Etc/UTC'])assert.equal(run('default',system),'utc-clock')
 assert.equal(run('','Etc/UTC'),'utc-clock')
 assert.equal(run('Europe/Moscow','Etc/UTC').includes('utc-clock'),false)
 assert.equal(run('default','Europe/Moscow').includes('utc-clock'),false)
})

test('45 · конец дня 19:59 и 20:00 одинаково верны, другое время получает подсказку',async()=>{
 const sql=read('scripts/check45.sh').match(/LOWER\(g\.time\) REGEXP '([^']+)'/)[1]
 const ok=time=>new RegExp(sql).test(time)
 assert.ok(ok('10:00-19:59|mon-sat|*|*'))
 assert.ok(ok('10:00-20:00|mon-sat|*|*'))
 for(const time of ['10:00-20:59|mon-sat|*|*','09:00-19:59|mon-sat|*|*','10:00-19:59|mon-fri|*|*'])assert.ok(!ok(time),time)
 assert.match((await hints(45,'debian\nivr')).details.hours,/19:59/)
 assert.equal((await hints(45,'debian')).details,undefined)
})

test('48 · тревога по ERROR с nodata() закрывается сама и засчитывается, чужое условие нет',t=>{
 const {probe}=sandbox(t,'48-monitor-01')
 const ok=(rows,key='log[/var/log/video_converter_errors.log,ERROR]')=>probe(`active(){ return 1; }; timeout(){ return 1; }
asroot(){ case "$*" in *"FROM hosts h"*) echo 1;; *key_=*) echo 5;; *"type=7"*) echo 7;; *"SELECT key_"*) echo "$KEY";; *"f.itemid=7"*) printf '%b' "$ROWS";; esac; }`,s=>s,{ROWS:rows,KEY:key}).includes('error')
 const find='\\tfind\\t$,,"like","ERROR"\\n',nodata='\\tnodata\\t$,5m\\n'
 const pair=e=>e+'\\t10'+find+e+'\\t11'+nodata
 assert.equal(ok('{10}=1\\t10'+find),true)
 for(const e of ['{10}=1and{11}=0','{11}=0and{10}=1','({10}=1)and({11}=0)','{10}=1\\\\nand{11}=0'])assert.equal(ok(pair(e)),true,e)
 assert.equal(ok('{11}=0\\t11'+nodata),true,'ключ уже отбирает ERROR')
 assert.equal(ok('{11}=0\\t11'+nodata,'log[/var/log/video_converter_errors.log,]'),false)
 for(const e of ['{10}=1and{11}=1','{10}=0and{11}=0','{10}=0','{10}=1and{12}=0'])assert.equal(ok(pair(e)),false,e)
 assert.equal(ok(''),false)
})
