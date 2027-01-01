import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {checkResult} from '../lab/pilot/grading.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
const read=n=>readFileSync(new URL('../lab/pilot/scripts/check'+n+'.sh',import.meta.url),'utf8')
function run(t,script,setup='',env={}){
 const cwd=mkdtempSync(join(tmpdir(),'course-audit-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 setup&&setup(cwd)
 return execFileSync('/bin/bash',['--noprofile','--norc'],{cwd,input:script,encoding:'utf8',env:{...process.env,...env,HOME:cwd}}).trim().split('\n')
}
test('15 · действующий процесс, рабочий каталог и полученная страница',t=>{
 const probe=(user,folder,page)=>run(t,`
 enabled(){ :; }; active(){ :; }; web(){ echo "$PAGE"; }
 systemctl(){ case "$*" in *MainPID*) echo 715;; *ExecStart*) echo 'python3 -m http.server 8080';; esac; }
 ps(){ echo "$WHO"; }
 asroot(){ if [[ $1 = readlink ]];then echo "$HOME$DIR";else "$@";fi; }
 `+read(15).replaceAll('/var/www/html','$HOME/site'),cwd=>{
  mkdirSync(join(cwd,'site'));writeFileSync(join(cwd,'site','index.html'),'shop\n')
 },{WHO:user,DIR:folder,PAGE:page})
 assert.ok(probe('www-data','/site','shop').includes('active'))
 assert.ok(probe('www-data','/site','shop').includes('http'))
 assert.ok(!probe('root','/','shop').includes('active'))
 assert.ok(!probe('www-data','/','shop').includes('active'))
 assert.ok(!probe('www-data','/','wrong').includes('http'))
})
test('16 · кодировка HTTP имеет приоритет над meta, голая страница не проходит',t=>{
 const check=(body,content='text/html')=>run(t,`
 active(){ return 1; }; has(){ return 1; }
 web(){ printf 'HTTP/1.1 200 OK\\r\\nContent-Type: %s\\r\\n\\r\\n%s' "$CONTENT" "$BODY"; }
 `+read(16),'',{BODY:body,CONTENT:content}).includes('page')
 const msg='Сайт клиента работает!'
 assert.ok(!check(msg))
 assert.ok(!check('<meta charset=UTF-8>'+msg,'text/html; charset=windows-1251'))
 assert.ok(!check('<!-- <meta charset=UTF-8> -->'+msg))
 assert.ok(check('<meta charset="UTF-8"><h1>'+msg+'</h1>'))
 assert.ok(check(msg,'text/html; charset=utf-8'))
 assert.ok(!check('<meta charset="UTF-8">Другая страница'))
})
test('29 · не запускаем чужой файл и замечаем ложное предупреждение при работающем SSH',t=>{
 const top='\nТоп-5\nuser 24 bash 1.2%\nuser 28 top 1.0%\nroot 12 sshd 0.4%\nroot 13 cron 0.1%\nroot 1 init 0.1%\n'
 const report=msg=>run(t,`
 asroot(){ [[ $1 == awk ]] && "$@"; }; active(){ [[ $1 == ssh ]]; }
 has(){ grep -E -- "$1" "$2" >/dev/null; }
 `+read(29).replaceAll('/tmp/my_report.txt','my_report.txt'),cwd=>writeFileSync(join(cwd,'my_report.txt'),'Проверка дисков\n/: 20%\nПроверка памяти\nRAM: 30%\nCPU\nLoad average: 0.01\nПроверка сервисов\n'+msg+top)).includes('report')
 const cron='\n[OK] cron — активен (active)'
 assert.ok(!report('[ВНИМАНИЕ] sshd — НЕ активен'+cron))
 assert.ok(!report('[ВНИМАНИЕ] ssh — остановлен (inactive)'+cron))
 assert.ok(report('[OK] ssh — активен (active)'+cron))
 assert.ok(report('[OK] ssh — активен\n[ВНИМАНИЕ] cron — остановлен (inactive)'))
})
test('43 · опечатка в contact.html подсказывает путь, не добавляя критериев',async()=>{
 const l=lessons.find(x=>x.n===43)
 const result=await checkResult(l,async m=>m.id==='app-server'?'link\nnano\ndata\nmissing:contact\nmissing:garbage':'reverse\nkey')
 assert.equal(result.passed.length,5)
 assert.match(result.details.pages,/\/var\/www\/blog\/contact\.html/)
 assert.match(result.details.archive,/\/tmp\/blog_backup\.tar\.gz/)
 assert.doesNotMatch(JSON.stringify(result),/garbage/)
})
test('49 · сайт продолжает диагностироваться при потере имени',async()=>{
 const l=lessons.find(x=>x.n===49)
 const keys=Object.keys(l.checks)
 const probe=async(extra='')=>checkResult(l,async()=>keys.join('\n')+'\n'+extra)
 const noDNS=await probe()
 assert.ok(!noDNS.passed.includes('redirect')&&noDNS.passed.includes('shop'))
 assert.match(noDNS.details.redirect,/daymayr\.test/)
 assert.deepEqual((await probe('domain-ok')).passed,keys)
})
test('5 и 49 · настройки cloud-init ограничены нужными ВМ',async()=>{
 const api=await import('../lab/pilot/vbox.mjs')
 assert.match(api.guestDefaults('final-01'),/manage_etc_hosts: localhost/)
 assert.match(api.guestDefaults('linux-01'),/packages: \[tree\]/)
 assert.equal(api.guestDefaults('web-01'),'manage_etc_hosts: true')
 assert.doesNotMatch(api.guestDefaults('final-01'),/daymayr\.test|tree/)
})
test('5 · на уже созданной linux-01 подготовка ставит tree только при необходимости',async()=>{
 const api=await import('../lab/pilot/prepare.mjs')
 let commands=[]
 const run=async(m,s)=>{commands.push([m.id,s]);return 'ready'}
 await api.ensureTools({id:'web-01'},()=>{},run)
 assert.equal(commands.length,0)
 await api.ensureTools({id:'linux-01'},()=>{},run)
 assert.equal(commands.length,1)
 assert.doesNotMatch(commands[0][1],/apt/)
 await api.ensureTools({id:'linux-01'},()=>{},async(m,s)=>{commands.push([m.id,s]);return s.includes('apt-get')?'ready':''})
 assert.match(commands.at(-1)[1],/apt-get.*install.*tree/)
})
test('49 · перенос записи старого cloud-init не трогает новые ВМ и не придумывает домен',async t=>{
 const {preserveLessonName}=await import('../lab/pilot/prepare.mjs')
 const old=mkdtempSync(join(tmpdir(),'course-old-image-'))
 t.after(()=>rmSync(old,{recursive:true,force:true}))
 const put=(f,text)=>writeFileSync(join(old,f),text+'\n')
 const get=f=>readFileSync(join(old,f),'utf8')
 const insert=async(m,script)=>{
   assert.equal(m.id,'final-01')
   // All file operations use disposable local fixtures. There is no real sudo.
   const guest=script.replaceAll('/var/lib/cloud/instance/cloud-config.txt','seed')
    .replaceAll('/etc/cloud/templates/hosts.debian.tmpl','template').replaceAll('/etc/hosts','hosts')
   assert.doesNotMatch(guest,/\/(?:etc|var)\//)
   execFileSync('/bin/bash',['--noprofile','--norc','-s'],{cwd:old,input:'sudo(){ shift; "$@"; }\n'+guest})
 }
 const persist=()=>preserveLessonName({id:'final-01'},insert)
 await preserveLessonName({id:'web-01'},()=>assert.fail())
 const mapping='127.0.0.1 daymayr.test'
 const template='127.0.0.1 localhost\n# daymayr.test'
 put('template',template)
 put('hosts',mapping)
 put('seed','manage_etc_hosts: localhost')
 await persist()
 assert.equal(get('template'),template+'\n')
 put('seed','manage_etc_hosts: true')
 put('hosts','192.0.2.49 daymayr.test')
 await persist()
 assert.equal(get('template'),template+'\n')
 put('hosts',mapping)
 await persist()
 await persist()
 assert.equal(get('template').split(mapping).length,2)
 assert.equal(get('template.before-daymayr'),template+'\n')
 assert.equal(get('hosts'),mapping+'\n')
})
test('22 · DNS клиента не подсказывается и сохраняется отдельно от имени магазина',async t=>{
 const {guestDefaults}=await import('../lab/pilot/vbox.mjs')
 assert.equal(guestDefaults('client-01'),'manage_etc_hosts: localhost')
 assert.equal(guestDefaults('net-01'),'manage_etc_hosts: true')
 const {preserveLessonName}=await import('../lab/pilot/prepare.mjs')
 const old=mkdtempSync(join(tmpdir(),'course-client-image-'))
 t.after(()=>rmSync(old,{recursive:true,force:true}))
 const put=(name,data)=>writeFileSync(join(old,name),data+'\n')
 const template=()=>readFileSync(join(old,'template'),'utf8')
 const run=()=>preserveLessonName({id:'client-01'},async(m,script)=>{
   assert.doesNotMatch(script,/daymayr\.test/)
   const guest=script.replaceAll('/var/lib/cloud/instance/cloud-config.txt','seed')
    .replaceAll('/etc/cloud/templates/hosts.debian.tmpl','template').replaceAll('/etc/hosts','hosts')
   assert.doesNotMatch(guest,/\/(?:etc|var)\//)
   execFileSync('/bin/bash',['--noprofile','--norc','-s'],{cwd:old,input:'sudo(){ shift; "$@"; }\n'+guest})
 })
 put('seed','manage_etc_hosts: true')
 put('template','127.0.0.1 localhost')
 put('hosts','127.0.0.1 daymayr.test\n# 127.0.0.1 testapp.local\n127.0.0.1 testappXlocal')
 await run()
 assert.equal(template(),'127.0.0.1 localhost\n')
 put('hosts','127.0.0.1 testapp.local')
 await run()
 await run()
 assert.equal(template().split('127.0.0.1 testapp.local').length,2)
})
