// Весь ввод получает только JS-модель урока. Оболочка, сеть и ВМ не нужны.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workEnter,workExample,workRun,workState} from '../school/workshops/engine.mjs'

const ids=chapters.flatMap(c=>c.ids)
const models={...workshops[12](),...workshops[13](),...workshops[14](),...workshops[15]()}
const lesson=no=>models[ids[no-1]]
const cmd=(no,n)=>lesson(no).steps[n-1].cmd
const run=(no,n,line,s=workState(lesson(no),n-1))=>workRun(lesson(no),n-1,s,line??cmd(no,n))
const resume=r=>JSON.parse(JSON.stringify(r.state))
function finish(no,n,result){
  for(;;){
    assert.ok(result.passed,no+' · '+n+' · '+result.advice)
    const next=(result.next??n)+1
    assert.ok(next>n)
    if(next>lesson(no).steps.length)return result.state
    n=next
    result=run(no,n,null,workEnter(lesson(no),n-1,resume(result)))
  }
}

test('№42 · после обрыва монтирование подтверждается чтением носителя, права проверяются отдельно',()=>{
  const first=run(42,10,'lsblk')
  assert.match(first.out,/sr1.*rom/)
  assert.doesNotMatch(first.out,/\/mnt/)
  assert.ok(!first.passed)
  const interrupted=run(42,10,cmd(42,10)+' && ошибка')
  assert.ok(interrupted.state.mounted&&!interrupted.passed)
  const repeat=run(42,10,null,resume(interrupted))
  assert.ok(!repeat.passed&&repeat.bad)
  assert.match(repeat.advice,/less \/mnt\/setup\.sh/)
  assert.ok(!run(42,10,'hostname',repeat.state).passed)
  const review=run(42,10,'cat /mnt/setup.sh',repeat.state)
  assert.ok(review.passed&&review.state.reviewed&&!review.state.approved)
  assert.equal(review.next,11)
  assert.ok(!run(42,11,cmd(42,13),review.state).state.ssh)
  assert.ok(finish(42,10,review).spaceChecked)
  const linked=run(42,13,cmd(42,13)+' && ошибка')
  assert.ok(linked.state.ssh&&!linked.passed)
  assert.ok(!run(42,13,'systemctl is-active ssh.service').passed)
  assert.ok(run(42,13,'systemctl is-active ssh.service',resume(linked)).passed)
})

test('№42 · единицы отделяются пробелом от числа, разорванные цифры не складываются',()=>{
  assert.ok(run(42,5,'/home|10 GiB|/var|40 ГиБ').passed)
  for(const size of ['1 0','1 0 ГиБ','10 Г иБ']){
    const bad=run(42,5,'/home|'+size+'|/var|40')
    assert.ok(!bad.passed&&!bad.state.data)
    assert.equal(bad.field,'home')
  }
})

test('№42 и №46 · заголовки curl с разделёнными флагами, тем же адресом и без тела',()=>{
  for(const [no,n,url] of [[42,18,'http://127.0.0.1/'],[46,7,'http://localhost:8846/']]){
    for(const flags of ['-sSI','-4 -I -sS','--head --silent --show-error']){
      const r=run(no,n,'curl '+url+' '+flags)
      assert.ok(r.passed,flags)
      assert.match(r.out,/HTTP\/1\.1 200/)
    }
    for(const wrong of ['-i','-sS','-I -L','-I '+url])assert.ok(!run(no,n,'curl '+wrong+' '+url).passed)
    assert.ok(!run(no,n,'curl -I http://localhost:9999/').passed)
  }
})

test('№43 · выход в конце строки оставляет терминал доступным до возврата на приложение',()=>{
  for(const n of [12,13,16])for(const exit of ['exit','logout']){
    const left=run(43,n,cmd(43,n)+' && '+exit)
    assert.equal(left.state.side,'db')
    assert.ok(!left.passed)
    assert.match(left.advice,/ssh student@/)
    assert.ok(!run(43,n,'hostname',resume(left)).passed)
    const back=run(43,n,'ssh student@10.10.10.2',resume(left))
    assert.ok(!back.passed&&back.state.side==='ssh')
    assert.ok(!run(43,n,'hostname',back.state).passed)
    const proof=({12:'sudo cat /root/network_test.txt',13:cmd(43,13),16:cmd(43,18)})[n]
    const done=finish(43,n,run(43,n,proof,back.state))
    assert.equal(done.side,'db')
    assert.ok(done.backup['contact.html'])
  }
})

test('№43 · контакты добавляются после первого архива, ранний ввод не меняет снимок',()=>{
  for(const n of [14,15]){
    const early=run(43,n,cmd(43,17))
    assert.ok(!early.passed&&!early.state.pages['contact.html'])
    assert.equal(early.field,'file')
    assert.ok(run(43,n,null,resume(early)).passed)
  }
  const first=run(43,16,"tar -zcvf /tmp/blog_backup.tar.gz -C /var/www/blog .")
  assert.ok(first.passed)
  assert.match(first.out,/index\.html/)
  assert.doesNotMatch(first.out,/contact\.html/)
  assert.ok(!run(43,16,cmd(43,16).replace('-czf','-cfz')).passed)
})

test('№43 · обратная проба и самопроверка одинаково понимают -4 и десятичный счётчик',()=>{
  for(const flags of ['-c4 -4','-c 4 -4','-4 -c4']){
    const r=run(43,4,'ping '+flags+' 10.10.10.3')
    assert.ok(r.passed,flags)
    assert.match(r.out,/4 received/)
  }
  for(const count of ['4e0','4.0','0x4','0','3','6'])assert.ok(!run(43,4,'ping -c '+count+' 10.10.10.3').passed,count)
  assert.ok(!run(43,4,'ping -c 4 -4 10.10.10.2').passed)
})

test('№44 · после обрыва перезапуска нужен ответ работающей АТС, допустим --no-pager до глагола',()=>{
  const changed=run(44,8,cmd(44,8)+' && опечатка')
  assert.ok(changed.state.loaded&&!changed.passed)
  const repeat=run(44,8,null,resume(changed))
  assert.ok(!repeat.passed&&repeat.bad)
  assert.match(repeat.advice,/systemctl status asterisk/)
  assert.ok(!run(44,8,'sudo apt update',repeat.state).passed)
  const checked=run(44,8,'systemctl --no-pager status asterisk.service',repeat.state)
  assert.equal(checked.next,9)
  assert.match(checked.out,/active \(running\)/)
  assert.ok(finish(44,8,checked).mail)
  assert.ok(!run(44,8,'systemctl status asterisk').passed)
})

test('№44 · ввод профиля соседнего телефона не занимает порт и не снимает регистрацию кассы',()=>{
  for(const [n,wrong] of [[13,15],[15,13],[15,20]]){
    const before=workState(lesson(44),n-1)
    const mixed=run(44,n,cmd(44,wrong).replace('5091','5100'),before)
    assert.ok(!mixed.passed)
    assert.equal(mixed.field,'user')
    assert.deepEqual(mixed.state.contacts,before.contacts)
    assert.ok(run(44,n,null,resume(mixed)).passed)
  }
  const busy=run(44,17,cmd(44,24))
  assert.equal(busy.state.call,'102→101')
  const reset=run(44,17,'||Отбой',resume(busy))
  assert.ok(!reset.passed&&!reset.state.call)
  assert.ok(run(44,17,null,reset.state).passed)
})

test('№45 · после обрыва смены пояса проверяем часы без повторной остановки АТС',()=>{
  const applied=run(45,7,cmd(45,7)+' && ошибка')
  assert.ok(applied.state.local&&applied.state.restart&&!applied.passed)
  const repeat=run(45,7,'sudo fwconsole restart',resume(applied))
  assert.ok(!repeat.passed&&repeat.bad)
  assert.doesNotMatch(repeat.out,/shutdown/)
  assert.match(repeat.advice,/timedatectl/)
  const clock=run(45,7,'timedatectl status',repeat.state)
  assert.match(clock.out,/Europe\/Moscow/)
  assert.equal(finish(45,7,clock).applied,'hours')
  assert.ok(!run(45,7,'sudo timedatectl set-timezone Europe/Moscow && timedatectl').passed)
})

test('№45 · пробы фиксируют фактический маршрут на обеих границах и различают день недели',()=>{
  for(const [day,time,key,answer,route] of [
    ['mon','09:59','нет','нет',/почта 201/],['пн','10:00','1','нет',/почта 202/],
    ['sat','19:59','2','да',/203.*ответ/],['сб','20:00','нет','нет',/почта 201/],
    ['вс','12:00','нет','нет',/почта 201/]
  ]){
    const r=run(45,24,[day,time,key,answer].join('|'))
    assert.match(r.state.last,route)
    assert.equal(r.passed,day==='sat')
  }
  assert.ok(!run(45,21,'Submit').passed)
  assert.ok(!run(45,22,'пн|20:00|1|да').passed)
})

test('№46 и №49 · ss принимает группу и разделённые флаги, нужны слушающие TCP-порты и процессы',()=>{
  for(const [no,n,needle] of [[46,4,'stalwart'],[49,3,'mariadbd']]){
    const state=no===49?run(no,n,cmd(no,n).split(' && ')[0]).state:workState(lesson(no),n-1)
    const ask=flags=>run(no,n,'sudo ss '+flags+" | grep '"+needle+"'",state)
    for(const flags of ['-lntp','-t -l -n -p','-np -lt']){
      const r=ask(flags)
      assert.ok(r.passed,flags)
      assert.match(r.out,/users:/)
    }
    for(const flags of ['-lnp','-nl -t','-ltp','-ntupl','-t -n -p'])assert.ok(!ask(flags).passed,flags)
    assert.ok(!run(no,n,'ss -lntp | grep '+needle,state).passed)
  }
})

test('№46 · каталог отчётов остаётся у student, обрыв требует проверки именно этого каталога',()=>{
  const denied=run(46,18,'sudo '+cmd(46,18))
  assert.ok(!denied.passed&&!denied.state.dir)
  assert.match(denied.advice,/student/)
  const saved=run(46,18,cmd(46,18)+' && ошибка')
  assert.ok(saved.state.dir&&!saved.passed)
  assert.ok(!run(46,18,'hostname',saved.state).passed)
  assert.ok(run(46,18,'ls -lt ~/audit',saved.state).passed)
})

test('№46 · ранний второй отчёт не мешает прочитать исходный и пройти до передачи смены',()=>{
  const start='~/audit/audit.sh'
  const both=run(46,22,[start,cmd(46,23),cmd(46,24),start].join(' && '))
  assert.ok(!both.passed&&both.state.reports.length===2)
  const second=both.state.reports[1]
  assert.ok(!run(46,22,'cat ~/audit/audit_report_'+second.stamp+'.txt',both.state).passed)
  const read=run(46,22,'cat ~/audit/audit_report_*.txt',resume(both))
  assert.ok(read.passed)
  assert.match(read.out,/mail-01\nEtc\/UTC/)
  let s=read.state
  for(const n of [23,24]){
    const r=run(46,n,null,s)
    assert.ok(r.passed)
    s=r.state
  }
  const retry=run(46,25,null,s)
  assert.ok(!retry.passed&&retry.bad)
  assert.match(retry.advice,/ls -lt/)
  const listed=run(46,25,'ls -t -l ~/audit/audit_report_*.txt',retry.state)
  assert.match(listed.out,/11-30-02\.txt[\s\S]+08-30-00\.txt/)
  assert.equal(finish(46,25,listed).reports.length,2)
  const cut=run(46,25,cmd(46,25)+' && опечатка')
  assert.ok(!cut.passed&&run(46,25,'ls -lt ~/audit',resume(cut)).passed)
})

test('№47–48 · после сорванной строки статус подтверждает фактическую службу на нужной машине',()=>{
  for(const [no,n,unit,active] of [[47,16,'mariadb',false],[47,18,'mariadb',true],[48,21,'video-converter',false],[48,23,'video-converter',true]]){
    const interrupted=run(no,n,cmd(no,n)+' && ошибка')
    assert.ok(!interrupted.passed)
    assert.equal(no===47?interrupted.state.maria:interrupted.state.live,active)
    const repeat=run(no,n,null,resume(interrupted))
    if(!repeat.passed)assert.match(repeat.advice,new RegExp('systemctl (?:status|is-active) '+unit))
    assert.ok(!run(no,n,'hostname',interrupted.state).passed)
    assert.ok(!run(no,n,'systemctl status zabbix-agent',interrupted.state).passed)
    const status=run(no,n,'systemctl is-active '+unit+'.service',resume(interrupted))
    assert.equal(status.out,active?'active':'inactive')
    assert.ok(status.passed)
    const done=finish(no,n,status)
    assert.equal(no===47?done.risk:done.review,no===47?'мало места на /':'video_103.mp4')
  }
})

test('№47 и №48 · команды после обрыва должны относиться к действию на экране',()=>{
  for(const [no,n] of [[47,2],[47,4],[47,9],[48,7],[48,10],[48,13],[48,14]]){
    const result=run(no,n,cmd(no,n)+' && опечатка')
    assert.ok(!result.passed&&result.bad)
    assert.ok(!run(no,n,'hostname',resume(result)).passed,no+' · '+n)
    assert.ok(run(no,n,null,resume(result)).passed,no+' · '+n)
  }
  assert.ok(!run(47,15,'hostname && sudo systemctl stop mariadb').passed)
  assert.ok(run(47,15,'hostname && sudo systemctl stop mariadb').state.maria)
  assert.ok(!run(47,16,'systemctl status mariadb').passed)
  assert.ok(!run(48,21,'systemctl is-active video-converter').passed)
})

test('№47–48 · развёрнутые ключи опроса сохраняют адрес, порт и вид метрики',()=>{
  for(const [no,n,ip] of [[47,10,'192.168.56.40'],[48,15,'192.168.56.10']]){
    const query='zabbix_get --key=agent.ping --host='+ip+' --port=10050'
    const result=run(no,n,query)
    assert.equal(result.out,'1')
    assert.equal(result.passed,no===47)
    if(no===48)assert.ok(run(no,n,cmd(no,n).split(' && ')[1],result.state).passed)
    for(const bad of [query.replace('10050','10051'),query.replace(ip,'192.168.56.30'),query+' -k agent.ping']){
      const r=run(no,n,bad)
      assert.ok(!r.passed&&r.bad)
      assert.equal(r.out,'')
    }
  }
})

test('№48 · флаги pgrep можно разделить, а доступ к файлу не равен чтению строки ошибки',()=>{
  for(const flags of ['-f -a','-a -f']){
    const found=run(48,1,'pgrep '+flags+' image_processor.py')
    assert.ok(found.passed)
    assert.match(found.out,/^812 python3 .*image_processor\.py$/)
    assert.ok(!run(48,1,'pgrep '+flags+' video_converter.py').passed)
  }
  const access=run(48,24,'sudo -u zabbix test -r /var/log/video_converter_errors.log')
  assert.ok(!access.passed&&!access.state.incident)
  assert.match(access.advice,/tail/)
  const incident=run(48,24,null,resume(access))
  assert.equal(incident.state.incident,'video_103.mp4')
  assert.equal(finish(48,24,incident).review,'video_103.mp4')
})

test('№49 · действия с файлами и пакетами требуют подтверждения, имя сервера не заменяет проверку',()=>{
  for(const n of [2,11,12,17,19,27]){
    const cut=run(49,n,cmd(49,n)+' && опечатка')
    assert.ok(!cut.passed&&cut.bad)
    assert.ok(!run(49,n,'hostname',resume(cut)).passed,'шаг '+n)
    const verify=({
      11:'ls -ld /var/www/daymayr',
      12:'sudo ls -l /var/www/daymayr/index.php',
      17:cmd(49,18),19:cmd(49,18),
      27:'grep fastcgi_pass /etc/nginx/sites-available/daymayr.bak'
    })[n]
    const confirmed=run(49,n,verify,cut.state)
    assert.ok(confirmed.passed,'шаг '+n)
    if(n===12)assert.ok(!run(49,n,'ls -ld /var/www/daymayr',cut.state).passed)
    if(n===27)assert.match(confirmed.out,/php8\.1-fpm\.sock/)
    assert.equal(finish(49,n,confirmed).compared,3)
  }
  assert.ok(!run(49,11,cmd(49,11)+' -o').passed)
})

test('№49 · связка создания, сверки ссылок и отключения default сохраняет доказательство по порядку',()=>{
  const [link,list,unlink]=[17,18,19].map(n=>cmd(49,n))
  const blocked=run(49,17,link+' && '+unlink)
  assert.ok(!blocked.passed&&blocked.state.standard&&!blocked.state.seenDefault)
  const seen=run(49,17,link+' && '+list)
  assert.equal(seen.next,18)
  assert.ok(seen.state.standard&&seen.state.seenDefault)
  const together=run(49,17,[link,list,unlink].join(' && '))
  assert.match(together.out,/daymayr -> .*daymayr[\s\S]*default -> .*default/)
  assert.equal(together.next,19)
  assert.equal(finish(49,17,together).visits,3)
  for(const n of [17,18,19]){
    const cut=run(49,n,[...([link,list,unlink].slice(n-17)),'опечатка'].join(' && '))
    assert.ok(!cut.passed&&!cut.state.standard&&cut.state.seenDefault)
    const again=run(49,n,unlink,resume(cut))
    assert.ok(!again.passed&&again.bad)
    assert.match(again.advice,/ls -l .*sites-enabled/)
    const current=run(49,n,list,again.state)
    assert.ok(current.passed)
    assert.doesNotMatch(current.out,/default/)
    assert.equal((current.next??n)+1,20)
  }
})

test('№49 · досрочная таблица подтверждается её реальной схемой в той же базе',()=>{
  const early=run(49,4,cmd(49,5))
  assert.ok(!early.passed&&early.state.demo)
  const page=run(49,4,null,resume(early))
  const repeat=run(49,5,null,page.state)
  assert.ok(!repeat.passed&&repeat.bad)
  assert.match(repeat.advice,/DESCRIBE bookings/)
  for(const line of ["sudo mysql -e 'DESC bookings;' fitting_demo","sudo mariadb fitting_demo -e 'SHOW COLUMNS FROM bookings'"]){
    const checked=run(49,5,line,repeat.state)
    assert.ok(checked.passed)
    assert.match(checked.out,/room.*varchar\(40\)/)
    assert.ok(!run(49,5,line).passed)
    assert.ok(!run(49,5,line.replace('bookings','BOOKINGS'),repeat.state).passed)
    assert.ok(!run(49,5,line.replace('fitting_demo','daymayr_db'),repeat.state).passed)
  }
})

test('№49 · дополнительные HTTP-запросы оставляют след двух GET доступным в расширенном журнале',()=>{
  const redirect=cmd(49,36)
  const extra=run(49,34,Array(7).fill(redirect).join(' && '))
  assert.ok(!extra.passed)
  assert.equal(extra.state.visits,2)
  const short=run(49,34,null,resume(extra))
  assert.ok(!short.passed&&!short.state.logged)
  assert.match(short.advice,/tail -n/)
  for(const option of ['-n 10','-n10','-10','--lines=10']){
    const logs=run(49,34,cmd(49,34).replace('-n 2',option),short.state)
    assert.ok(logs.passed,option)
    assert.equal(logs.out.match(/"GET \/ HTTP\/1\.1" 200/g)?.length,2)
    assert.equal(finish(49,34,logs).visits,3)
  }
  assert.ok(!run(49,34,cmd(49,34).replace('-n 2','-n 8'),short.state).passed)
})

test('№49 · закладка до перезагрузки не заменяет главную, путь для возврата указан явно',()=>{
  const wrong=run(49,32,cmd(49,37))
  assert.ok(!wrong.passed&&!wrong.state.compared)
  const count=run(49,32,null,resume(wrong))
  assert.ok(!count.passed)
  assert.match(count.advice,/https:\/\/daymayr\.test\/(?!index\.php)/)
  const correct=run(49,32,cmd(49,33),count.state)
  assert.ok(correct.passed&&correct.state.compared===1)
  const final=finish(49,32,correct)
  assert.equal(final.path,'/index.php')
  assert.equal(final.compared,3)
  const hosts=run(49,1,cmd(49,23))
  assert.ok(!hosts.passed&&!hosts.state.hosts)
  assert.match(hosts.advice,/Сначала.*адрес/)
  const existing=run(49,23,null,{...workState(lesson(49),22),hosts:true})
  assert.ok(!existing.passed)
  assert.match(existing.advice,/getent/)
  assert.ok(run(49,23,'getent ahostsv4 daymayr.test',existing.state).passed)
})

test('№42–43 · после возвращения на приложение подсказка оставляет ученика в правильной консоли',()=>{
  const stock=run(42,19,'systemctl --no-pager status nginx.service')
  assert.ok(stock.passed)
  assert.match(stock.out,/inactive/)
  for(const n of [12,13,16,18,19]){
    const left=run(43,n,'exit')
    const back=run(43,n,cmd(43,10),left.state)
    assert.equal(back.state.side,'ssh')
    assert.doesNotMatch(back.advice,/exit/)
    assert.match(back.advice,/app-server/)
    assert.ok(run(43,n,null,resume(back)).passed)
  }
  const missing=run(43,13,'ls /var/www/blog')
  assert.ok(missing.bad&&!missing.passed)
  assert.match(missing.out,/No such file/)
})

test('№43 · краткий адрес интерфейса и ограниченный ping в обоих заданиях на память',async()=>{
  const {first}=await import('../school/recall-first.mjs')
  const {changes,createChecker}=await import('../school/recall.mjs')
  const firstStep=createChecker({1016:first[16]}),secondStep=createChecker({16:changes[16]})
  for(const addr of ['ip -br -4 addr show','ip -brief -4 a']){
    const result=run(43,1,addr)
    assert.ok(result.passed)
    assert.match(result.out,/ens19 +UP +10\.10\.10\.2\/24/)
    assert.ok(firstStep(1016,addr).ok)
    assert.ok(!firstStep(1016,addr.replace('-4','-6')).ok)
  }
  for(const ping of ['ping 10.10.10.3 -c4','ping -4 10.10.10.3 -c 4']){
    assert.ok(run(43,4,ping).passed)
    assert.ok(!secondStep(16,ping).ok,'Адрес из разбора относится к другой паре машин')
    assert.ok(secondStep(16,ping.replace('10.10.10.3','10.20.5.21')).ok)
    assert.ok(!secondStep(16,ping.replace('10.10.10.3','10.20.5.14')).ok)
  }
})

test('№46 · DNS допускает абсолютное имя, регистр домена независим от имени команды',()=>{
  for(const line of ['nslookup MAIL.DAYMAYR.TEST.','dig +short Mail.Daymayr.TEST.','host mail.daymayr.test.']){
    const r=run(46,2,line)
    assert.ok(r.passed,line)
    assert.match(r.out,/192\.0\.2\.46/)
    assert.ok(!run(46,2,line.toUpperCase()).passed)
    assert.ok(!run(46,2,line+'.').passed)
  }
})

test('№48 · смена прав не подменяет чтение владельца и группы',()=>{
  const early=run(48,9,cmd(48,10))
  assert.ok(!early.passed&&!early.state.readable)
  assert.match(early.advice,/права журнала/)
  const rights=run(48,9,null,early.state)
  assert.ok(rights.passed)
  assert.match(rights.out,/^-rw------- .*converter zabbix/)
  assert.ok(!run(48,10,'hostname',rights.state).passed)
  assert.ok(!run(48,10,cmd(48,8),rights.state).passed)
  const changed=run(48,10,null,rights.state)
  assert.ok(changed.passed&&changed.state.readable)
  assert.match(run(48,9,null,changed.state).out,/^-rw-r----- .*converter zabbix/)
  assert.ok(run(48,10,cmd(48,8),changed.state).passed)
  for(const flags of ['--full --list-full','--list-full --full','--full']){
    const r=run(48,1,'pgrep '+flags+' image_processor.py')
    assert.ok(r.passed)
    if(flags==='--full')assert.equal(r.out,'812')
    else assert.match(r.out,/812 python3/)
  }
})

test('№49 · длинные параметры curl перед и после адреса сохраняют проверку доверия',()=>{
  const get='curl --ipv4 https://daymayr.test/ --silent --show-error --cacert /etc/ssl/certs/daymayr.crt'
  const first=run(49,31,get)
  assert.ok(first.passed&&first.state.certChecked)
  assert.match(first.out,/Всего визитов: 1/)
  for(const option of ['--head','--insecure','--resolve daymayr.test:443:127.0.0.1','--cacert /tmp/other.crt']){
    assert.ok(!run(49,31,get.replace('curl ','curl '+option+' ')).passed,option)
  }
})

test('№42–43 · перед передачей прав и ключа есть проверка доверенного источника в самой практике',async()=>{
  const {homework}=await import('../school/homework/index.mjs')
  const install=homework[39].steps.flat().join(' ')
  assert.match(install,/install-01.*пуст.*диск/i)
  assert.match(install,/доверенн.*less \/mnt\/setup\.sh.*sudo bash \/mnt\/setup\.sh/i)
  const network=homework[16].steps.flat().join(' ')
  assert.match(network,/ssh-keygen -lf \/etc\/ssh\/ssh_host_ed25519_key\.pub/)
  assert.match(network,/при несовпадении.*no/i)
  assert.match(network,/перезапис.*останов/i)
})

test('№44–49 · после смены стенда практика сохраняет адресата и способ проверки результата',async()=>{
  const {business}=await import('../school/homework/business.mjs')
  const contents=id=>business[id].steps.flat().join(' ')
  assert.match(contents(8),/регистраци.*голос/i)
  assert.match(contents(9),/09:59.*10:00.*19:59.*20:00/)
  assert.match(contents(30),/bash -n .*audit\.sh/)
  assert.match(contents(14),/Hostname=saad_store DB Backup/)
  assert.match(contents(15),/Zabbix agent \(active\).*Log/)
  assert.match(contents(15),/sudo -u zabbix.*video_converter_errors\.log/)
  assert.match(contents(49),/getent ahostsv4 daymayr\.test/)
  assert.match(contents(49),/daymayr_access\.log/)
})

test('№45 · проба по соседнему времени показывает реальный путь и даёт ориентир для повтора',()=>{
  const early=run(45,23,'пн|09:59|нет|нет')
  assert.ok(!early.passed)
  assert.match(early.state.last,/почта 201/)
  assert.match(early.advice,/09:59/)
  assert.match(early.advice,/график/)
  const after=run(45,23,'пн|10:00|1|да',early.state)
  assert.ok(!after.passed)
  assert.match(after.state.last,/202.*ответ/)
  assert.match(after.advice,/ответ/)
  assert.ok(run(45,23,null,resume(after)).passed)
})

test('№46 · разные показания не означают ошибку diff, отчёты видны в порядке сравнения',()=>{
  const r=run(46,26,'diff -u ~/audit/audit_report_*.txt')
  assert.ok(r.passed&&r.bad)
  assert.match(r.out,/-Etc\/UTC[\s\S]+\+Europe\/Moscow/)
  assert.match(lesson(46).steps[25].hint,/diff.*код 1/)
  assert.match(lesson(46).steps[19].text,/set -eu/)
})

test('№47–48 · обратная связь отличает связь с агентом от замера нужного сервиса',()=>{
  const process=run(47,17,cmd(47,12))
  assert.ok(!process.passed)
  assert.equal(process.out,'0')
  assert.match(process.advice,/agent\.ping/)
  assert.ok(run(47,17,null,process.state).passed)
  const wrong=run(48,22,cmd(48,20))
  assert.equal(wrong.out,'0')
  assert.ok(!wrong.passed)
  assert.match(wrong.advice,/очеред/)
  assert.equal(run(48,22,null,wrong.state).out,'51')
})

function grouped(no,n,...indices){
  const step=lesson(no).steps[n-1]
  assert.deepEqual(step.groups?.map(g=>g[0]),indices,no+' · '+step.name)
  for(const [i,title] of step.groups)assert.ok(step.form[i]&&title.trim())
}
function initial(no,n){
  const step=lesson(no).steps[n-1]
  const values=typeof step.values==='function'?step.values(workState(lesson(no),n-1)):step.values
  assert.equal(values?.length,step.form.length,no+' · '+step.name)
  assert.ok(!run(no,n,values.join('|')).passed,'Готовые значения не решают задание '+no+' · '+n)
  return values
}

test('№42 · пары разделов различимы, согласие на запись и точки монтирования остаются ученику',()=>{
  for(const n of [4,5,6])grouped(42,n,0,2)
  assert.deepEqual(initial(42,4),['','512','','512'])
  assert.deepEqual(initial(42,5),['','10','','40'])
  assert.deepEqual(initial(42,6),['','2','','остаток'])
  assert.ok(!lesson(42).steps[6].values?.[1])
  assert.ok(!run(42,7,'stock-02|да').passed)
  assert.ok(!run(42,7,'install-01|нет').state.written)
  assert.ok(run(42,7,'install-01|да').state.written)
})

test('№43 · отдельные роли двух ключей и перенос проверки архива на удалённый сервер',()=>{
  const state=workState(lesson(43),8)
  const panel=JSON.stringify(lesson(43).panels(state))
  assert.match(panel,/Ключ хоста/)
  assert.match(panel,/Ключ student/)
  assert.deepEqual(initial(43,9),['~/.ssh/id_ed25519.pub','',''])
  const request="ssh student@10.10.10.2 'tar -tf /tmp/blog_backup.tar.gz'"
  const early=run(43,21,request)
  assert.ok(!early.passed)
  for(const wrong of [cmd(43,21),cmd(43,18),'hostname',request.replace('10.10.10.2','10.10.10.3'),request.replace('-tf','-cf')]){
    assert.ok(!run(43,22,wrong).passed,wrong)
  }
  for(const read of [request,request.replaceAll("'",''),request.replace('-tf','-ztf').replaceAll("'",'"')]){
    const result=run(43,22,read)
    assert.ok(result.passed,read)
    assert.match(result.out,/index\.html[\s\S]*about\.html[\s\S]*contact\.html/)
    assert.equal(result.state.side,'db')
    assert.ok(!run(43,22,read,{...result.state,backup:{...result.state.backup,'contact.html':'другой заголовок'}}).passed)
  }
  const interrupted=run(43,22,request+' && ошибка')
  assert.ok(!interrupted.passed&&run(43,22,null,resume(interrupted)).passed)
})

test('№44 · раздельная проверка назначения параметров NAT после двустороннего звонка',()=>{
  const keys=['rewrite_contact','force_rport','rtp_symmetric']
  grouped(44,27,0,2)
  for(const [i,needle] of [/Contact/i,/SIP/,/RTP/].entries()){
    const wrong=[...keys]
    wrong[i]=keys[(i+1)%3]
    const result=run(44,27,wrong.join('|'))
    assert.ok(!result.passed)
    assert.equal(result.field,lesson(44).steps[26].form[i][0])
    assert.match(result.advice,needle)
    assert.ok(run(44,27,keys.join('|'),resume(result)).passed)
  }
  assert.ok(!run(44,27,cmd(44,5)).passed)
  assert.ok(!run(44,5,keys.join('|')).passed)
  const [sip,rtp]=cmd(44,10).split(' && ')
  const first=run(44,10,rtp)
  assert.ok(!first.passed)
  assert.match(first.advice,/SIP/)
  assert.ok(run(44,10,sip,resume(first)).passed)
})

test('№45 · начальные поля не дают зачёта, новая проба проверяет маршрут при свободном выборе времени',()=>{
  for(const n of [8,9,10,13,16,22,23,24,25,26])grouped(45,n,0,2)
  grouped(45,18,0,3)
  for(const n of [9,10,13,18,19])initial(45,n)
  assert.equal(initial(45,18)[4],'')
  const first=run(45,2,'uname -m')
  const ready=run(45,2,'cloud-init status --wait',resume(first))
  assert.ok(!ready.passed)
  assert.match(ready.advice,/верси/)
  assert.doesNotMatch(ready.advice,/архитектур/)
  for(const n of [16,22,23,24,25])assert.ok(!run(45,26,cmd(45,n)).passed)
  for(const accepted of ['вт|10:00|2|нет','ср|15:42|2|нет','Fri|19:59|2|no']){
    const result=run(45,26,accepted)
    assert.ok(result.passed,accepted+' · '+result.advice)
    assert.match(result.state.last,/15 с → почта 203/)
  }
  for(const wrong of ['вт|09:59|нет|нет','вт|20:00|нет|нет','вс|13:00|нет|нет','ср|14:00|1|нет','пт|19:59|2|да'])assert.ok(!run(45,26,wrong).passed,wrong)
  const mailSales=run(45,26,'ср|14:00|1|нет')
  assert.match(mailSales.advice,/почта 202/)
  assert.ok(run(45,26,'ср|14:00|2|нет',resume(mailSales)).passed)
})

test('№46 · разные формулировки сохраняют смысл запроса и подтверждения, отрицание и подмена адресата запрещены',()=>{
  for(const n of [6,8,11,13])grouped(46,n,0,2)
  const choices=[
    [11,'Что есть в наличии по размерам?','Что не поступило по размерам?'],
    [11,'Подскажите, какие размеры есть?','Подскажите, какие размеры проданы?'],
    [13,'Разрешите опубликовать витрину?','Разрешите не публиковать витрину?'],
    [14,'В пятницу в 10:00 публикуем витрину.','В пятницу в 10:00 не публикуем витрину.'],
    [14,'В пятницу в 10:00 разрешаю публикацию.','В пятницу в 11:00 разрешаю публикацию.']
  ]
  for(const [n,good,bad] of choices){
    const pre=cmd(46,n).slice(0,cmd(46,n).lastIndexOf('|')+1)
    for(const wrong of [bad,good+' Отмена.',good+'?',good+' Не согласовано.']){
      const r=run(46,n,pre+wrong)
      assert.ok(!r.passed,wrong)
      assert.equal(r.field,'message')
    }
    const result=run(46,n,pre+good)
    assert.ok(result.passed,good)
    assert.equal(result.state.messages.at(-1).body,good)
    assert.ok(finish(46,n,result).confirmed)
  }
  const done=run(46,17,'nproc')
  assert.match(JSON.stringify(lesson(46).panels(done.state)),/процессоров.*4/)
  assert.match(done.advice,/адрес машины.*версия системы/)
  assert.ok(!done.passed)
})

test('№47 · равенство на новом замере не подменяется прежним процентом и не изменяет историю базы',()=>{
  const start=workState(lesson(47),22)
  assert.equal(start.free,17.8)
  for(const wrong of [cmd(47,12),cmd(47,17),cmd(47,21)]){
    const no=run(47,23,wrong)
    assert.ok(!no.passed)
    assert.equal(no.state.afterFree,null)
  }
  const interrupted=run(47,23,cmd(47,23)+' && ошибка')
  assert.ok(!interrupted.passed)
  assert.equal(interrupted.state.afterFree,20)
  const result=run(47,23,null,resume(interrupted))
  assert.ok(result.passed)
  assert.equal(Number(result.out),20)
  assert.equal(result.state.tick,start.tick)
  assert.equal(result.state.risk,'мало места на /')
  assert.equal(result.state.free,17.8)
  for(const [text,field] of [['OK|OK',0],['PROBLEM|PROBLEM',1],[cmd(47,22),0]]){
    const wrong=run(47,24,text)
    assert.ok(!wrong.passed)
    assert.equal(wrong.field,'field'+field)
  }
  assert.ok(!run(47,24,'PROBLEM|OK',start).passed)
  assert.ok(run(47,24,'problem|ok').passed)
  assert.ok(run(47,24,'PROBLEM|PROBLEM',{...result.state,afterFree:19.9}).passed)
  assert.ok(!run(47,24,'PROBLEM|OK',{...result.state,afterFree:19.9}).passed)
})

test('№48 · свежесть активных данных проверяется отдельно от тишины фильтра ERROR',()=>{
  grouped(48,16,0,2)
  grouped(48,19,0,2)
  initial(48,16)
  initial(48,19)
  const state=workState(lesson(48),26)
  const info=JSON.stringify(lesson(48).panels(state))
  assert.match(info,/11:09/)
  assert.match(info,/11:15/)
  for(const [text,field] of [['0|1|проверить связь',0],['1|0|проверить связь',1],['1|1|опубликовать',2]]){
    const wrong=run(48,27,text)
    assert.ok(!wrong.passed)
    assert.equal(wrong.field,'field'+field)
    assert.equal(wrong.state.review,'video_103.mp4')
  }
  assert.ok(!run(48,27,cmd(48,26)).passed)
  assert.ok(run(48,27,'1|1|проверить связь').passed)
})

test('№44–46 и №49 · примеры нескольких действий дают по одной цели и не повторяют выполненный ввод',()=>{
  for(const [no,n] of [[44,10],[44,11],[45,2],[46,17],[49,33],[49,37]]){
    const l=lesson(no),step=l.steps[n-1],parts=step.cmd.split(' && ')
    assert.ok(step.oneAtATime,no+' · '+step.name)
    let state=workState(l,n-1),previous=''
    for(const [i,input] of parts.entries()){
      const example=workExample(l,n-1,state)
      assert.equal(example.cmd,parts.slice(i).join(' && '),step.name)
      assert.ok(example.text&&example.text!==previous&&example.text.length<=215)
      const r=run(no,n,input,state)
      assert.equal(r.passed,i===parts.length-1)
      state=resume(r)
      previous=example.text
    }
    if(no!==49){
      const last=run(no,n,parts.at(-1))
      assert.ok(!last.passed)
      assert.equal(workExample(l,n-1,last.state).cmd,parts.slice(0,-1).join(' && '))
    }
  }
})

test('№49 · поля мастера дают проверяемую схему и строки файла, без секретов и без зачёта следующей проверки',()=>{
  grouped(49,8,0,2)
  grouped(49,16,0,2)
  for(const n of [8,16])initial(49,n)
  const db=run(49,8,'daymayr_db|daymayr_user@localhost|visitors|INSERT, SELECT')
  assert.match(db.out,/GRANT SELECT, INSERT ON daymayr_db\.visitors TO 'daymayr_user'@'localhost'/)
  assert.ok(!db.state.columns)
  assert.match(JSON.stringify(lesson(49).panels(db.state)),/daymayr_db\.visitors/)
  assert.ok(!run(49,9,cmd(49,30),db.state).passed)
  const web=run(49,16)
  assert.match(web.out,/server_name daymayr\.test;/)
  assert.match(web.out,/root \/var\/www\/daymayr;/)
  assert.match(web.out,/return 301 https:\/\/daymayr\.test\$request_uri;/)
  assert.match(web.out,/DNS:daymayr\.test/)
  assert.doesNotMatch(db.out+web.out,/PASSWORD|IDENTIFIED|PRIVATE KEY/i)
  assert.ok(web.state.disk&&!web.state.loaded&&!web.state.link)
  assert.match(JSON.stringify(lesson(49).panels(web.state)),/server_name/)
})

test('№49 · панель отличает старое число, другой путь, пропущенный TLS и ожидающую сверку',()=>{
  const describe=state=>JSON.stringify(lesson(49).panels(state)[0])
  const [get,sql]=cmd(49,37).split(' && ')
  const wrongPath=run(49,37,cmd(49,31))
  assert.match(describe(wrongPath.state),/нужен \/index\.php/)
  const bypass=run(49,37,get.replace('-4sS','-4ksS'))
  assert.match(describe(bypass.state),/доверие|сертификат/i)
  assert.ok(!bypass.passed)
  const newVisit=run(49,37,get)
  assert.match(describe(newVisit.state),/SQL/)
  const onlySql=run(49,37,sql)
  assert.ok(!onlySql.passed)
  assert.match(describe(onlySql.state),/новый визит/i)
  const result=run(49,37,sql,newVisit.state)
  assert.ok(result.passed)
  assert.match(describe(result.state),/совпал/i)
})

test('№46 · снимок не переписывается при повторном открытии подсказки, после настройки нужна только сверка',()=>{
  const l=lesson(46)
  for(const n of [21,22,23,24,25]){
    const i=n-1,[first,proof]=cmd(46,n).split(' && ')
    const start=workState(l,i),r=run(46,n,first+' && опечатка',start)
    assert.ok(!r.passed)
    assert.ok(l.steps[i].oneAtATime)
    const next=workExample(l,i,resume(r))
    assert.equal(next.cmd,proof,l.steps[i].name)
    assert.notEqual(next.text,workExample(l,i,start).text)
    assert.ok(next.hint||next.parts?.length)
    const done=run(46,n,proof,resume(r))
    assert.ok(done.passed)
    assert.deepEqual(done.state.reports,r.state.reports)
  }
  const state=workState(l,22)
  const comparison=JSON.stringify(l.panels(state))
  assert.match(comparison,/mail-lab.*Debian.*4/)
  assert.match(comparison,/mail-01.*Ubuntu.*2/)
})

test('№43 · при случайном входе в оболочку на последнем задании самостоятельный возврат сохраняет архив',()=>{
  const remote=run(43,22,cmd(43,10))
  assert.ok(!remote.passed&&remote.state.side==='ssh')
  assert.match(remote.advice,/терминал|базу|db-server/i)
  const local=run(43,22,'exit',resume(remote))
  assert.ok(!local.passed&&local.state.side==='db')
  assert.ok(run(43,22,null,resume(local)).passed)
  assert.deepEqual(local.state.backup,remote.state.backup)
})

test('№49 · после обрыва за уже подтверждённым числом подсказка не добавляет четвёртый визит',()=>{
  const l=lesson(49)
  for(const n of [33,37]){
    const complete=run(49,n,cmd(49,n)+' && опечатка')
    assert.ok(!complete.passed)
    assert.equal(complete.state.visits,n===33?2:3)
    const review=workExample(l,n-1,resume(complete))
    assert.ok(!review.recovery)
    assert.doesNotMatch(review.cmd,/--cacert/)
    const checked=run(49,n,review.cmd,resume(complete))
    assert.ok(checked.passed)
    assert.equal(checked.state.visits,complete.state.visits)
    assert.equal(checked.state.compared,complete.state.compared)
    assert.equal(finish(49,n,checked).visits,3)
  }
})
