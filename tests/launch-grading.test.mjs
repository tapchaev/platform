// Real probe bodies, controlled local files. Never execute a student's solution.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {statSync,readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync,copyFileSync,utimesSync,chmodSync,linkSync,symlinkSync} from 'node:fs'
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

test('19 · архивные копии не должны зависеть от оригинала',t=>{
 const {put,probe,cwd}=sandbox(t,19)
 const accepted=()=>probe(read('scripts/common.sh').match(/^same\(\).*$/m)[0]).includes('archive')
 const files=['metrics.txt','events.log'].map(name=>{
  const original='filemaster/data/raw/'+name,copy='filemaster/data/archive/'+name.replace('.','_2024-01-15.')
  put(original,name)
  put(copy,name)
  return [join(cwd,original),join(cwd,copy)]
 })
 assert(accepted())
 for(const [src,dest] of files)for(const link of [linkSync,symlinkSync]){
  rmSync(dest)
  link(src,dest)
  assert(!accepted(),link.name+' '+dest)
  rmSync(dest)
  copyFileSync(src,dest)
  assert(accepted())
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
 const readings='Проверка дисков\n/: 20%\nПроверка памяти\nRAM: 70%\nCPU\nLoad average (1 мин): 0.4\nПроверка сервисов\n[OK] ssh — активен\n'
 put('my_report.txt',readings+'Топ-5\nstudent 41 1.2 bash\n')
 assert.deepEqual(check(),['script','options','stats'])
 const report=readings+'[OK] cron — активен\nТоп-5\n'
 const top='USER PID %MEM COMMAND\nstudent 41 1.2 bash\nstudent 63 0.9 top\nroot 17 0.7 sshd\nroot 11 0.3 cron\nroot 1 0.1 init\n'
 put('my_report.txt',report+top)
 assert.deepEqual(check(),['script','options','report','stats'])
 put('my_report.txt',report.replace('Load average (1 мин): 0.4','Количество ядер: 2')+top)
 assert.ok(!check().includes('report'))
 put('my_report.txt',report+'ИТОГО: 2 предупреждения!\n')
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
 // A repeat may leave several final reports. Keep looking for the original.
 put(name(3),full)
 recency(3,102)
 assert.deepEqual(check(),complete)
 put(name(1),full)
 recency(1,100)
 assert.ok(!check().includes('sections'),'две копии итоговых настроек не показывают состояние до работы')
 put(name(1),full.replace('mail.daymayr.test','mail-01'))
 recency(1,100)
 assert.ok(!check().includes('sections'),'обе записи уже по Москве')
 put(name(1),full.replace('mail.daymayr.test','mail-01').replace('Europe/Moscow','Etc/UTC'))
 recency(1,100)
 assert.deepEqual(check(),complete)
 rmSync(join(cwd,name(3)))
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

const direct26='if [ "$#" -ne 3 ] || [ ! -d "$1" ] || [ ! -d "$2" ] || [ ! -d "${3}" ];then exit 1;fi\n'
const repeat26=direct26.replace('"$2"','"$1"').replace('exit 1','echo "нет $2"; exit 1')
const printed26=repeat26.replace('нет $2','проверьте [ -d $2 ]')

test('26 · GRADE-05 · оба источника должны быть операндами -d',t=>{
 const {put,probe}=sandbox(t,26)
 const run=body=>{
  put('backup26.sh','[ "$#" -eq 3 ] || exit 1\n'+body+' || exit 1\nout=$3\n')
  return probe('recent(){ return 1; }')
 }
 for(const s of ['test -d "$2" && test -d "${1}"','[[ -d ${1} && -d $2 ]]','[ -d "$1" ] && [ -d "$2" ]'])
  assert.deepEqual(run(s),['script','args'],s)
 for(const s of ['[ -d "$2" ] && [ -d "$3" ]','[ -d "$1" ] && [ -d "${20}" ]','test -d "$1" || echo -d "$2"',"[ -d $1 ] && [ -d '$2' ]"])
  assert.deepEqual(run(s),['script'],s)
})

test('26 · количество аргументов проверяют условием, сообщение и число в дате не подходят',t=>{
 const {put,probe}=sandbox(t,26)
 const accepts=condition=>{
  put('backup26.sh',condition+'\ntest -d "$1" && test -d "$2" || exit 1\nout=$3\n')
  return probe('recent(){ return 1; }').includes('args')
 }
 for(const s of ['test "$#" -eq 3 || exit 1','if [[ ${#} -ne 3 ]]; then exit 1; fi','(( $# == 3 )) || exit 1','[ 3 = "$#" ] || exit 1'])
  assert(accepts(s),s)
 for(const s of ['echo "Путей $# из 3"','printf "%s" "$#" 3','[ "$#" -eq 2 ] || exit 1\necho 3','echo "$#"\nday=3','[ "$#" -le 3 ] || exit 1','test "$#" -eq 30 || exit 1'])
  assert(!accepts(s),s)
})

test('26 · $# перед -d не начинает комментарий, аргументы из комментария не считаются',t=>{
 const {put,probe}=sandbox(t,26)
 put('backup26.sh',direct26)
 assert.deepEqual(probe('recent(){ return 1; }'),['script','args'])
 for(const example of [repeat26,printed26,
   repeat26.replace('нет $2','нет;\n[ -d $2 ]'),
   repeat26.replace('нет $2','нет;\n[ -d $2 ]\nпроверь путь'),
   repeat26.replace('echo "нет $2"',`printf 'нет\\n\n[ -d "$2" ]\n'`),
   ...["'EOF'",'"EOF"','\\EOF','EOF2'].map(end=>repeat26+'cat <<'+end+'\n[ -d "$2" ]\n'+end.replace(/["\\']/g,'')+'\n'),
   repeat26.replace('echo "нет $2"','echo "нет" \\\n  [ -d "$2" ]'),
   repeat26.replace('нет $2','нет; [ -d $2 ]'),repeat26.replace('нет $2','нет || test -d $2'),
   repeat26.replace('echo "нет $2"',`printf 'Ошибка && [ -d $2 ]'`)]){
  put('backup26.sh',example)
  assert.deepEqual(probe('recent(){ return 1; }'),['script'])
 }
 put('backup26.sh','echo "$1 $2 $3"\nif [ -d "$1" ];then echo hi;fi\n')
 assert.deepEqual(probe('recent(){ return 1; }'),['script'])
 put('backup26.sh','# '+direct26+'echo "$1" # "$2" "$3" -d folder\n')
 assert.deepEqual(probe('recent(){ return 1; }'),['script'])
})

test('26 · реальный архив с датой машины, двумя актуальными файлами и папкой проектов',t=>{
 const {put,probe,cwd}=sandbox(t,26)
 const dir='saad_store_backups'
 const pack=(date,members=['projects','images'])=>{
   const name=dir+'/backups/backup_'+date+'.tar.gz'
   execFileSync('tar',['-czf',name,'-C',dir,...members],{cwd,env:{PATH:process.env.PATH,COPYFILE_DISABLE:'1'}})
   const stamp=new Date(date+'T12:00:00Z')
   utimesSync(join(cwd,name),stamp,stamp)
   return name
 }
 // Freeze the guest date across New Year. Adapt only OS tools, keep recent() intact.
 const helper=read('scripts/common.sh')
 const clock=`
 asroot(){ "$@"; }
 timeout(){ shift; "$@"; }
 date(){
   case "$2" in
     "-0 day") echo 2026-01-02;;
     "-1 day") echo 2026-01-01;;
     "-2 day") echo 2025-12-31;;
     @*) osday "\${2#@}";;
     *) return 1;;
   esac
 }`
 const platform=process.platform==='darwin'
  ?'stat(){ command stat -f %m "$3"; }; osday(){ command date -u -r "$1" +%F; }'
  :'osday(){ command date -u -d "@$1" +%F; }'
 const accepted=()=>probe([helper,clock,platform].join('\n')).includes('archive')
 mkdirSync(join(cwd,dir,'projects'),{recursive:true})
 mkdirSync(join(cwd,dir,'backups'),{recursive:true})
 put(dir+'/images/image1.jpg','one')
 put(dir+'/images/image2.png','two')
 pack('2000-01-01')
 assert(!accepted(),'старый архив')
 const yesterday=pack('2026-01-01')
 assert(accepted(),'сдача после полуночи')
 rmSync(join(cwd,yesterday))
 const today=pack('2026-01-02')
 utimesSync(join(cwd,today),0,0)
 assert(!accepted(),'дата в имени не совпадает с изменением файла')
 pack('2026-01-02')
 assert(accepted(),'полный архив')
 put(dir+'/images/image1.jpg','new')
 assert(!accepted(),'старое содержимое')
 pack('2026-01-02',['images'])
 assert(!accepted(),'нет папки проектов')
 pack('2026-01-02',['projects','images/image1.jpg'])
 assert(!accepted(),'пропущен файл')
 pack('2026-01-02',['projects','images','images/image1.jpg'])
 assert(!accepted(),'две записи под одним именем')
 pack('2026-01-02')
 assert(accepted(),'перепакованы обе папки')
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
 const log=lines=>put('filemaster/data/raw/events.log',lines.join('\n'))
 // A severity word inside an informational message is not a severity tag.
 log(events.map(e=>e.startsWith('[INFO]')?e+' ERROR means failure':e))
 assert.deepEqual(probe(),['raw','errors','issues'])
 const warnings=events.map(e=>e.replace('[ERROR]','[INFO]'))
 log(warnings)
 put('filemaster/reports/issues.txt',warnings.filter(e=>e.startsWith('[WARNING]')).join('\n'))
 assert.deepEqual(probe(),['raw'])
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

test('6 · резервная копия независима от обоих имён исходного файла',t=>{
 const {cwd,put,probe}=sandbox(t,6)
 const cfg=join(cwd,'data.conf'),bak=cfg+'.bak'
 put('data.conf','backup_dir=/var/backups\nretention_days=7\n')
 linkSync(cfg,cfg+'.backup')
 const check=()=>probe('',s=>s.replace('/srv/data','"$HOME"').replaceAll('/usr/local/bin/backup_script','stub'))
 assert.deepEqual(check(),['data','hard'])
 for(const link of [linkSync,symlinkSync]){
   link(cfg,bak)
   assert.deepEqual(check(),['data','hard'])
   rmSync(bak)
 }
 put('data.conf.bak','retention_days=3')
 assert.deepEqual(check(),['data','hard'])
 copyFileSync(cfg,bak)
 assert.deepEqual(check(),['data','hard','copy'])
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

test('7 · срок поиска не заменяет счётчик, путь проверяется целиком',t=>{
 const {put,probe}=sandbox(t,7)
 const check=(l,actual,path='/etc/nginx')=>{
   put('checklist.txt','Шаг 1: ping найден по пути: /usr/bin/ping-extra\nШаг 2: файлы nginx находятся в: '+path+'\nШаг 3: найдено 400 файлов .conf\nШаг 4: найдено '+l+' файлов в /var/log, изменённых за 3 дня\n')
   return probe(`asroot(){ case "$1" in locate) seq 400;; find) if ((${actual})); then seq ${actual}; fi;; *) "$@";; esac; }
     pkg(){ return 0; }; command(){ echo /usr/bin/ping; }; whereis(){ echo 'nginx: /etc/nginx /usr/sbin/nginx'; }`,
   s=>s.replaceAll('/home/testuser/checklist.txt','checklist.txt'))
 }
 for(const l of ['...',0,'-10','10x','1000000000000000000010'])assert.deepEqual(check(l,10,'/etc/nginx-dummy'),['index'],String(l))
 for(const n of [0,1,3,10])assert.deepEqual(check(n,n),['nginx','index','logs'],String(n))
 assert.deepEqual(check('010',10,'nginx: /usr/sbin/nginx /etc/nginx'),['nginx','index','logs'])
 assert.deepEqual(check('...',0,'/etc/nginx/fake'),['index'])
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

test('49 · оба числа сверяются с базой, переносы, отступы и конец строки допустимы',()=>{
 const script=read('scripts/check49.sh')
 const counter=script.slice(script.indexOf('# Оба запроса'),script.indexOf('# Пароль базы'))
 const ok=(first,second='Всего визитов: 13</p>',middle='12',after='13')=>execFileSync('/bin/bash',['--noprofile','--norc'],{
  input:counter+'\nexit 0\n',encoding:'utf8',env:{PATH:process.env.PATH,before:'11',middle,after,first,second}
 }).trim()==='counter'
 for(const html of ['Всего визитов: 12</p>','Всего визитов: 12 \n</p>','Всего визитов:\n 12','<p>Всего визитов: 12']){
  assert.ok(ok(html),html)
 }
 assert.ok(ok('Всего визитов: 12','Всего визитов: 13 \n</p>'))
 for(const bad of ['Всего визитов: 120</p>','Всего визитов: 12.5','Всего визитов: 12x','Всего визитов: 12 3</p>','12']){
  assert.equal(ok(bad),false,bad)
 }
 assert.equal(ok('Всего визитов: 12','Всего визитов: 130'),false)
 assert.equal(ok('Всего визитов: 12','Всего визитов: 12','12','12'),false)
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

test('19 и 26–28 · в подсказке видны причина, сроки сдачи и следующий шаг',async()=>{
 assert.match((await hints(19,'raw')).details.archive,/Ссылка.*cmp/)
 assert.match((await hints(26,'script')).details.args,/\$#.*условии/)
 for(const n of [26,27,28]){
  const key=n===28?'files':'archive'
  const note=(await hints(n,'')).details[key]
  assert.match(note,/два предыдущих дня/)
  if(n===26)assert.match(note,/image1\.jpg.*image2\.png/)
  assert.equal((await hints(n,key)).details?.[key],undefined)
 }
})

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

test('22 · в сводке нужны точные адреса клиента, шлюза и действительный порт LISTEN',t=>{
 const {put,probe}=sandbox(t,'22-client-01')
 const ok=text=>{
  put('summary.txt',text)
  return probe('ip(){ echo "default via 10.0.2.2 dev enp0s3"; }; getent(){ :; }; dig(){ :; }',s=>s.replaceAll('/tmp/network_summary.txt','summary.txt')).includes('summary')
 }
 const addresses='inet 192.168.56.20/24\ndefault via 10.0.2.2 dev enp0s3\n'
 const port='LISTEN 0 128 127.0.0.1:22 0.0.0.0:*\n'
 for(const local of ['[::]:443','*:8080','0.0.0.0:80','127.0.0.53%lo:53']){
  assert.equal(ok(addresses+'tcp LISTEN 0 128 '+local+' *:*\n'),true,local)
 }
 assert.equal(ok('192.168.56.20/24\nШлюз 10.0.2.2\n'+port),true)
 assert.equal(ok('192.168.56.20/24\n'+port),false)
 assert.equal(ok('default via 10.0.2.2\n'+port),false)
 for(const wrong of ['192.168.56.200','1192.168.56.20','192.168.56.2']){
  assert.equal(ok(addresses.replace('192.168.56.20',wrong)+port),false,wrong)
 }
 for(const wrong of ['10.0.2.20','10.0.2.99','110.0.2.2','']){
  assert.equal(ok(addresses.replace('10.0.2.2',wrong)+port),false,wrong)
 }
 for(const wrong of ['LISTEN','LISTEN 0 128','LISTEN 0 128 *:0 *:*','LISTEN 0 128 *:65536 *:*','NOTLISTEN 0 128 *:22 *:*','LISTEN 0 128 *:* 127.0.0.1:80']){
  assert.equal(ok(addresses+wrong),false,wrong)
 }
 assert.equal(ok(''),false)
})

test('22 и 25 · при неудаче видны проверяемые условия, при успехе замечания нет',async()=>{
 assert.match((await hints(22,'route')).details?.summary||'',/192\.168\.56\.20.*шлюз.*LISTEN/)
 assert.equal((await hints(22,'route\nsummary')).details?.summary,undefined)
 assert.match((await hints(25,'tool')).details?.credentials||'',/три.*600/)
 assert.equal((await hints(25,'tool\ncredentials')).details?.credentials,undefined)
})

test('25 · отказ в совместной записи исключает только design из новой попытки',async()=>{
 const lesson=lessons.find(x=>x.n===25),keys=Object.keys(lesson.checks)
 assert.equal(lesson.id,7)
 assert.deepEqual(keys,['smbd','public','design','contracts','tool','guest','credentials','rw1','rw2','rw3','denied'])
 const result=await hints(25,keys.join('\n')+'\nown-files')
 assert.deepEqual(result.passed,keys.filter(k=>k!=='design'))
 assert.match(result.details.design,/designers/)
 assert.doesNotMatch(result.details.design,/засчитано/i)
 for(const tags of ['', '\nteam-files\nown-files']){
  assert.deepEqual((await hints(25,keys.join('\n')+tags)).passed,result.passed)
 }
})

test('25 · старая квитанция сохраняется отдельно от нового отказа по design',async()=>{
 const {id,n,checks}=lessons.find(x=>x.n===25),keys=Object.keys(checks)
 const task={id,n,count:keys.length},data=new Map()
 const localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
 const source=readFileSync(new URL('../school/virtualbox/ui.js',import.meta.url),'utf8')
 const factory=runInNewContext(source.slice(0,source.indexOf('  function useReceipt('))+
  'return {last,passedAt,record}}\ncreateCourseLab',{localStorage,location:{},Event,window:{dispatchEvent(){}}})
 const open=()=>factory({},{},[task],[{lesson:id,checks}])
 const old={passed:keys.length,total:keys.length,example:false,time:10}
 const {passed}=await hints(25,keys.join('\n')+'\nown-files')
 const next={...old,time:20,passed:passed.length,failed:keys.filter(k=>!passed.includes(k))}
 for(const previous of [null,'last','earned']){
  data.clear()
  if(previous)data.set('cyborg.linux.vbox.'+previous+'.v1.'+id,JSON.stringify(old))
  open().record(id,task,next)
  const saved=open()
  assert.equal(saved.passedAt(id),previous?old.time:0)
  assert.deepEqual(structuredClone(saved.last(id)),{...next,review:['design']})
  const credit=data.get('cyborg.linux.vbox.earned.v1.'+id)
  assert.deepEqual(credit&&JSON.parse(credit),previous?old:undefined)
 }
})

test('25 · принимаются только обычные файлы трёх ролей с правами 600',t=>{
 const {probe,put,cwd}=sandbox(t,'25-client')
 const roles=['manager','designer1','accountant']
 const path=r=>join(cwd,'.daymayr-smb',r)
 for(const r of roles){
  put('.daymayr-smb/'+r,'fixture')
  chmodSync(path(r),0o600)
 }
 // Match GNU stat on every development host. No real share or role is used.
 const check=()=>probe(`smbclient(){ return 1; }
 stat(){
  [[ $1 == -c && $2 == %a ]] || return 1
  case "$3" in
   ${roles.map(r=>r+') echo '+(statSync(path(r)).mode&0o7777).toString(8)+';;').join(' ')}
  esac
 }
 cat(){ echo stub; }`,s=>s,{PATH:'/no-external-commands'}).includes('credentials')
 assert.equal(check(),true)
 for(const r of roles){
  chmodSync(path(r),0o644)
  assert.equal(check(),false,r)
  chmodSync(path(r),0o600)
 }
 rmSync(path('manager'))
 symlinkSync('accountant',path('manager'))
 assert.equal(check(),false)
})

test('25 · проверка прав между загрузкой и удалением по SMB, без второй учётки',async t=>{
 const {checkResult}=await import('../lab/pilot/grading.mjs')
 const lesson=lessons.find(x=>x.n===25),keys=Object.keys(lesson.checks)
 const {probe,put}=sandbox(t,'25-server')
 for(const role of ['manager','designer1','accountant'])put('.daymayr-smb/'+role,'stub')
 const good='designer1:designers:-rw-rw----',locked='designer1:designers:-rw-r-----'
 // No external commands. The client, server and cleanup share only the random name.
 const stubs=`stat(){ echo 600; }
cat(){ echo mock-uuid; }
grep(){ read -r line && [[ $line == NT_STATUS_ACCESS_DENIED ]]; }
smbclient(){
 case "$*" in
  *"public -c ls") return 0;;
  *"designer1 //192.168.56.53/contracts -c ls") echo NT_STATUS_ACCESS_DENIED;;
  *"design -c del $FILE") [[ $DELETE == yes ]];;
  *"designer1 //192.168.56.53/design -c put /etc/hostname $FILE;get $FILE /dev/null") [[ $UPLOAD == yes ]] && echo "putting file getting file";;
  *"public -c put "*";del "*|*"contracts -c put "*";del "*) echo "putting file getting file";;
  *) return 1;;
 esac
}
systemctl(){ return 0; }
sudo(){ shift; case "$*" in
  *parameter-name=path*) for a in "$@";do case $a in --section-name=*) echo "/srv/samba/\${a#*=}";; esac;done;;
  *browseable*) echo No;; "testparm -s") return 0;;
  *stat*design) echo "root:designers:$MODE";; *stat*public) echo root:users:775;; *stat*contracts) echo accountant:accountant:700;;
  "stat -c %U:%G:%A /srv/samba/design/$FILE") echo "$RIGHTS";;
  "test ! -e /srv/samba/design/plan.txt -a ! -L /srv/samba/design/plan.txt") [[ -z $PLAN ]];;
  "stat -c %U:%G:%A /srv/samba/design/plan.txt") echo "$PLAN";;
  "runuser -u student -g designers -- test -r "*' -a -w '*) [[ $ACCESS == yes ]];;
  *) return 1;;
 esac
}`
 const run=async(env={})=>{
  const calls=[]
  let name
  try{
   return await checkResult(lesson,async(m,body)=>{
    const file=body.match(/^design_file=(daymayr-test-[a-f0-9]{32}\.txt)$/m)?.[1]
    assert.ok(file)
    name??=file
    assert.equal(file,name)
    calls.push(m.id)
    if(m.id==='net-01'&&env.OFFLINE)throw Error('offline')
    return probe(stubs,()=>body.replace(/^export PATH=.*$/m,'export PATH=/no-external-commands'),
     {PATH:'/no-external-commands',FILE:name,MODE:'2770',RIGHTS:good,UPLOAD:'yes',DELETE:'yes',ACCESS:'yes',...env}).join('\n')
   })
  }finally{assert.deepEqual(calls,['client-01','net-01','client-01'])}
 }
 for(const env of [{PLAN:good},{},{MODE:'770'}]){
  const result=await run(env)
  assert.deepEqual(result.passed,keys)
  assert.equal(result.details,undefined)
 }
 for(const env of [{RIGHTS:locked},{PLAN:locked},{ACCESS:'no'},{RIGHTS:''},{RIGHTS:'designer1:staff:-rw-rw----'},
  {RIGHTS:'student:designers:-rw-rw----'},{PLAN:'designer1:designers:lrwxrwxrwx'},
  {RIGHTS:'designer1:designers:lrwxrwxrwx'},{MODE:'777'},{MODE:'2777'},{MODE:'755'},{MODE:'700'}]){
  assert.deepEqual((await run(env)).passed,keys.filter(k=>k!=='design'),JSON.stringify(env))
 }
 assert.deepEqual((await run({UPLOAD:'no',PLAN:good})).passed,keys.filter(k=>!['design','rw2','denied'].includes(k)))
 assert.deepEqual((await run({DELETE:'no'})).passed,keys.filter(k=>k!=='rw2'))
 await assert.rejects(run({OFFLINE:'yes'}),/offline/)
})

test('26 · скрипт, который только сообщает об ошибке и идёт дальше, не проходит',async t=>{
 const {put,probe}=sandbox(t,26)
 const run=body=>{put('backup26.sh','#!/bin/bash\n'+body);return probe('archive_has(){ return 1; }; recent(){ echo none; }')}
 const tar='\ntar -czvf "$3/backup.tar.gz" "$1" "$2" || exit 1\necho "Готово; $3"\nexit 0\n'
 const good=['script','args'],bad=['script','no-stop']
 const count='if [ $# -ne 3 ]; then\n  echo "Нужно три пути; порядок ниже"\n  exit 1\nfi\n'
 for(const [body,want] of [
  [count+'test -d "$1" && test -d "$2" || exit 1\narchive="$3/backup_$(date +%F).tar.gz"\ntar -czf "$archive" "$1" "$2"\n',good],
  [count+'for d in "$1" "$2"; do\n if [ ! -d "$d" ]; then echo "нет $d"; exit 1; fi\ndone'+tar,good],
  [count+'a="$1"; b=${2}; test -d "$b" && test -d "${a}" || exit 1'+tar,good],
  [count+'for dir in "$@"; do [[ -d "$dir" ]] || exit 1; done'+tar,good],
  [count+'a="$1"; b="$1"; test -d "$a" && test -d "$b" || exit 1'+tar,['script']],
  [count+'for d in "$1" "$2"; do [ -d "$1" ] || exit 1; done'+tar,['script']],
  ['[ $# -eq 3 ] || { echo "порядок"; exit 1; }\n[ -d "$1" ] && [ -d "$2" ] || { echo "нет папки"; exit 2; }'+tar,good],
  ['die(){ echo "$1" >&2; exit 1; }\n[ $# -eq 3 ] || die "порядок"\n[ -d "$1" ] || die a\n[ -d "$2" ] || die b'+tar,good],
  ['if [ $# -ne 3 ]; then\n echo "порядок"\nelif [ ! -d "$1" ] || [ ! -d "$2" ]; then\n echo "нет папки"\nelse\n tar -czvf "$3/b.tar.gz" "$1" "$2"\nfi\n',good],
  [count+'bad=0\nfor d in "$1" "$2"; do [ -d "$d" ] || { echo "нет $d"; bad=1; }; done\n[ $bad = 0 ] || exit 1'+tar,good],
  [count+'OUT="$3"\n[ -d "$1" ] || exit 1\n[ -d "$2" ] || exit 1\nif [ ! -d "$OUT" ]; then echo "создам папку"; fi\nmkdir -p "$OUT"'+tar,good],
  ['if [ $# -ne 3 ]; then\n echo "порядок"\nfi\n[ -d "$1" ] || echo "нет"\n[ -d "$2" ] || echo "нет"'+tar,bad],
  ...['echo "Для tar нужны три пути"','echo tar нужно три пути','printf "нет каталога && tar не запустится"','echo "Для\ntar нужны три пути"'].map(message=>[
    'if [ "$#" -ne 3 ]; then '+message+'; fi\ntest -d "$1" && test -d "$2" || exit 1'+tar,bad
  ]),
  [count+'if [ ! -d "$1" ]; then echo "нет"; exit 1; fi\nif [ ! -d "$2" ]; then echo "нет"; fi'+tar,bad],
  ['usage(){ echo "порядок"; }\nif [ $# -ne 3 ]; then usage; fi\n[ -d "$1" ] || exit 1\n[ -d "$2" ] || exit 1'+tar,bad],
  ['mkdir -p /tmp/backups'+tar,['script']]
 ])assert.deepEqual(run(body),want,body)
 assert.match((await hints(26,'script\nno-stop')).details.args,/exit 1/)
})

test('32 · каталог принадлежит root, обе библиотеки — обычные файлы root:root 644 типа DYN',()=>{
 // Сверяем условия по тексту. Скрипт гостевой машины здесь не запускается.
 const body=read('scripts/check32.sh')
 assert.match(body,/^dir=\/opt\/missing_libs$/m)
 const rule=body.match(/if ! find "\$dir" -maxdepth 0 -type d -uid 0 ! -perm \/([0-7]+) -executable -print \| grep -Fxq -- "\$dir"; then\s+echo loose-lib-dir/)
 assert.ok(rule)
 const mask=parseInt(rule[1],8)
 for(let mode=0;mode<=0o777;mode++)assert.equal(Boolean(mode&mask),Boolean(mode&0o022),mode.toString(8))
 assert.match(body,/for n in 1 2; do\s+file="\$dir\/libmissing\$n\.so\.\$n"/)
 assert.match(body,/if \[\[ -L \$file \|\| ! -f \$file \]\]; then\s+echo "missing-lib:\$n"/)
 assert.match(body,/elif \[\[ \$\(stat -c '%u:%g:%a' "\$file"\) != 0:0:644 \]\]; then\s+echo loose-libs/)
 assert.match(body,/elif ! readelf -h "\$file" \| grep -Eq .*Type:.*DYN.*; then\s+echo "bad-elf:\$n"/)
 assert.match(body,/else\s+continue\s+fi\s+ready=false\s+done\s+if \[\[ \$ready == true \]\]; then echo libs; fi/)
 assert.doesNotMatch(body,/\b(?:sudo|asroot|ldd|install|chmod|chown)\b|\.\/report-generator/)
})

test('32 · ошибки библиотек объясняются без зачёта libs и не влияют на три других пункта',async()=>{
 const other=['binary','config','cache']
 for(const [signal,reason] of [
  ['loose-lib-dir',/\/opt\/missing_libs.*root.*755/],
  ['loose-libs',/root:root.*644/],
  ['libs\nloose-libs',/root:root.*644/],
  ['missing-lib:1',/libmissing1\.so\.1.*обычный файл/],
  ['bad-elf:2',/libmissing2\.so\.2.*DYN/],
  ['bad-elf:1\nmissing-lib:2',/libmissing1\.so\.1.*DYN.*libmissing2\.so\.2/]
 ]){
  const result=await hints(32,[...other,signal].join('\n'))
  assert.deepEqual(result.passed,other)
  assert.match(result.details.libs,reason)
  assert.doesNotMatch(result.details.libs,/засчитано/i)
 }
 assert.match((await hints(32,'loose-libs')).details.libs,/root:root.*644/)
 assert.deepEqual((await hints(32,'libs')).passed,['libs'])
 const full=await hints(32,'binary\nlibs\nconfig\ncache')
 assert.deepEqual(full.passed,['binary','libs','config','cache'])
 assert.equal(full.details,undefined)
})

test('32 · в уроке 33 и Lab совпадают требования к каталогу и файлам, сохранены четыре пункта',async()=>{
 const lesson=lessons.find(x=>x.n===32)
 assert.deepEqual([lesson.no,lesson.id],[33,40])
 assert.deepEqual(lesson.checks,{
  binary:'report-generator исполняемый, обе зависимости указаны в ELF',
  libs:'Обе библиотеки лежат в /opt/missing_libs',
  config:'Конфигурация указывает на каталог библиотек',
  cache:'Загрузчик видит обе библиотеки по правильным путям'
 })
 const {backups}=await import('../school/homework/backups.mjs')
 const step=backups[lesson.id].steps[4]
 for(const text of [lesson.steps[0],step.filter(s=>typeof s==='string').join(' ')]){
  assert.match(text.replaceAll('`',''),/\/opt\/missing_libs.*владельцем root.*только root.*root:root.*644/)
 }
 assert.ok(step.some(part=>part.code?.includes('install -o root -g root -m 644 ~/libmissing1.so.1 ~/libmissing2.so.2 /opt/missing_libs/')))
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

test('45 · в 19:59 меню открыто, ровно в 20:00 магазин закрыт',async()=>{
 const sql=read('scripts/check45.sh').match(/LOWER\(g\.time\) REGEXP '([^']+)'/)[1]
 const ok=time=>new RegExp(sql).test(time)
 assert.ok(ok('10:00-19:59|mon-sat|*|*'))
 assert.ok(!ok('10:00-20:00|mon-sat|*|*'))
 assert.match(lessons.find(x=>x.no===45).steps.join(' '),/20:00 магазин закрыт.*19:59/)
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

test('39 · конфигурация задаёт UUID активного массива целиком и ровно один раз',t=>{
 const {put,probe}=sandbox(t,39)
 const run=text=>{
  put('mdadm.conf',text+'\n')
  // Only the real matching rule runs on this fixture. All device queries are mocked.
  const setup=`dev=fixture
asroot(){ if [[ $1 == mdadm ]];then echo MD_UUID=aa11:bb22:cc33:dd44;else "$@";fi; }`
  return probe(setup,s=>s.slice(s.indexOf('( uuid='),s.indexOf('# UUID ext4')).replace('/etc/mdadm/mdadm.conf','mdadm.conf')+'\nexit 0').includes('config')
 }
 const row='ARRAY /dev/md0 metadata=1.2 UUID=aa11:bb22:cc33:dd44'
 assert.ok(run(row))
 assert.ok(run('  '+row.toUpperCase()+' # '+row))
 assert.ok(run(row+'\nARRAY /dev/md4 UUID=abab:cccc:1234:1111'))
 for(const bad of ['# '+row,row+'00',row+'\n'+row,'ARRAY /dev/md0 # '+row,row.replace('UUID=','OLD_UUID='),'not '+row])assert.ok(!run(bad),bad)
})
test('47 · реальные условия выбора ряда на фиксированной шкале времени и двух узлах',()=>{
 // Exercise the query in a disposable, offline SQL database including equal-second values.
 const text=read('scripts/check47-monitor.sh')
 const query=needle=>text.split('\n').find(line=>line.includes(needle)).match(/sql "([^"]+)"/)[1]
 const args=[query('FROM items WHERE'),query('FROM history_uint WHERE')]
 const program=`
import sqlite3,sys
item,history=sys.argv[1:]
db=sqlite3.connect(':memory:')
db.create_function("UNIX_TIMESTAMP",0,lambda:3000)
db.execute("create table items(itemid integer, delay text, hostid integer, key_ text, type integer, status integer, value_type integer)")
for n,h in [(200,402),(101,401)]:
 db.execute("insert into items values(?, '15s', ?, 'proc.num[mariadbd]', 0,0,3)",(n,h))
lookup=item.replace('$h','401').replace('$proc','mariadbd')
i,delay=db.execute(lookup).fetchone()
assert (i,delay)==(101,'15s')
db.execute("create table history_uint(itemid integer,clock integer,ns integer,value integer)")
for offset,want in [(-181,None),(-180,1),(5,1),(6,None)]:
 db.execute("delete from history_uint")
 db.execute('insert into history_uint values(200,3000,0,99)')
 db.execute('insert into history_uint values(101,?,0,1)',(3000+offset,))
 r=db.execute(history.replace('$i',str(i))).fetchone()
 assert (r[0] if r else None)==want
db.execute("delete from history_uint")
db.executemany("insert into history_uint values(?,?,?,?)",[(101,2999,100,1),(101,3000,5,1),(101,3000,6,0),(200,3001,1,1)])
assert db.execute(history.replace('$i',str(i))).fetchone()==(0,)
`
 execFileSync('python3',['-c',program,...args],{timeout:5000})
})

test('48 · шаблон процесса с обычной и экранированной точкой относится к одному конвертеру',()=>{
 const sql=read('scripts/check48-monitor-01.sh').match(/^p=\$\(item "(.+)"\)/m)[1]
 // Evaluate the condition with fixture strings only. Same character codes as the guest query.
 const query=`import json,sqlite3,sys
db=sqlite3.connect(':memory:')
db.create_function("CONCAT",-1,lambda *s:"".join(s))
db.execute("create table items(key_ text)")
db.executemany("insert into items values (?)",[(s,) for s in json.loads(sys.argv[2])])
print(json.dumps([r[0] for r in db.execute("select key_ from items where "+sys.argv[1])]))`
 const good=['proc.num[python3,,,video_converter.py]','proc.num[python3,,,video_converter\\.py]']
 const bad=['proc.num[python3,,,video_converterXpy]','proc.num[python3,,,image_processor.py]','proc.num[,,,video_converter.py]']
 const found=execFileSync('python3',['-c',query,sql,JSON.stringify([...good,...bad])],{encoding:'utf8'})
 assert.deepEqual(JSON.parse(found),good)
})

test('48 · параметр считает строки в incoming, а не файлы из соседней папки',t=>{
 const {put,probe}=sandbox(t,'48-web-01')
 const ok=cmd=>{
   put('agent.conf','UserParameter=videoarchive.incoming.size,'+cmd+'\n')
   return probe('asroot(){ "$@"; }',s=>s.split('\n').filter(line=>line.includes('echo parameter')).join('\n').replace('/etc/zabbix','agent.conf')+'\nexit 0').includes('parameter')
 }
 for(const cmd of ['ls /var/videoarchive/incoming | wc -l','ls -1 /var/videoarchive/incoming/|wc --lines','find /var/videoarchive/incoming -type f | wc -l'])assert.ok(ok(cmd),cmd)
 for(const cmd of ['ls /var/videoarchive/incoming-old | wc -l','ls /var/videoarchive/incoming | wc -lc','ls /var/videoarchive/incoming | wc --words'])assert.ok(!ok(cmd),cmd)
})

test('38 · student видит учебную копию fstab при закрытой маске подготовки',t=>{
 const {cwd}=sandbox(t,38)
 // Only emulate fixture creation inside a private directory. No image, mount or privileges.
 const script=read('scripts/prepare38.sh').replace('d=/var/lib/daymayr','d="$PWD/fixture"')
 assert.doesNotMatch(script,/\/var\/lib\//)
 const run=()=>execFileSync('/bin/bash',['--noprofile','--norc'],{
   input:'umask 077\ntruncate(){ : > "$3"; }\nmkfs.ext4(){ :; }\n'+script,cwd,timeout:3000,
   env:{PATH:process.env.PATH,HOME:cwd,LC_ALL:'C'},encoding:'utf8'
 })
 run()
 const path=join(cwd,'fixture/fstab.38')
 assert.match(readFileSync(path,'utf8'),/defualts,loop,nofail/)
 assert.equal(statSync(path).mode&0o777,0o644)
 writeFileSync(path,'already fixed')
 assert.throws(run,e=>e.status===40)
 assert.equal(readFileSync(path,'utf8'),'already fixed')
})
