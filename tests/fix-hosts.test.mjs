// Весь ввод остаётся строками для учебных моделей.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter06} from '../school/workshops/06.mjs'
import {chapter07} from '../school/workshops/07.mjs'
import {chapter08} from '../school/workshops/08.mjs'
import {workEnter,workRun,workState} from '../school/workshops/engine.mjs'

const models={...chapter06(),...chapter07(),...chapter08()}
const ids=[23,45,6,37,48,7,5,10,21,47]
const lesson=no=>models[ids[no-20]]
const at=(no,n)=>workState(lesson(no),n-1)
const panels=(no,s)=>lesson(no).panels(s).flatMap(([,rows])=>rows.map(r=>r[1])).join('\n')
function enter(no,n,line,expected,s=at(no,n)){
  const model=lesson(no)
  const before=JSON.stringify(s)
  const result=workRun(model,n-1,s,line??model.steps[n-1].cmd)
  assert.equal(JSON.stringify(s),before)
  assert.equal(result.passed,expected,[no,n,line,result.out,result.advice].join(' · '))
  if(!expected)assert.ok(result.advice)
  return result
}
const ok=(no,n,line,s)=>enter(no,n,line,true,s)
const miss=(no,n,line,s)=>enter(no,n,line,false,s)

test('20–29 · штатный путь по одной команде, формы, ограничения подсказок и окон',()=>{
  for(const [i,id] of ids.entries()){
    const l=models[id]
    assert.ok(l.steps.filter(t=>t.help==='show').length<l.steps.length/2)
    assert.ok(l.steps.filter(t=>t.help==='alone').length>=2)
    assert.equal(l.steps.at(-1).help,'alone')
    let s=workEnter(l,0,l.start)
    for(const [j,t] of l.steps.entries()){
      assert.ok(t.text.length<=215&&t.text.length,t.name)
      assert.ok(t.help==='show'?t.parts?.length:t.hint,t.name)
      assert.ok(!t.pass(s,''),t.name)
      const commands=t.form?[t.cmd]:t.cmd.split(' && ')
      if(t.form)assert.equal(t.cmd.split('|').length,t.form.length,t.name)
      for(const [k,line] of commands.entries()){
        assert.ok(line.length<=160,line)
        s=enter(i+20,j+1,line,k===commands.length-1,s).state
        const pair=l.panels(s)
        assert.equal(pair.length,2)
        for(const [,rows] of pair){
          assert.ok(rows.length>=2&&rows.length<=5,t.name)
          for(const [key,value] of rows)assert.ok(key&&typeof value==='string'&&!value.includes('undefined'),t.name)
        }
      }
      s=workEnter(l,j+1,s)
    }
    assert.deepEqual(s,workState(l,l.steps.length))
  }
})

test('20–29 · контрольное чтение после && сохраняет результат, ошибка или порча данных отменяет его',()=>{
  for(const [no,n,after] of [
    [20,6,'cat /etc/bind/zones/db.192.168.56'],
    [21,11,'getent hosts portal.game.test'],
    [21,16,'cat /etc/hosts'],
    [22,7,'cat /etc/nginx/sites-available/default'],
    [22,7,'ls /run/php/'],
    [23,17,'sudo ufw status'],
    [24,23,'sudo fail2ban-client status sshd'],
    [25,19,'smbclient //192.168.56.53/design -U designer1 -c ls'],
    [26,12,lesson(26).steps[12].cmd],
    [26,15,lesson(26).steps[15].cmd],
    [27,13,'crontab -l'],
    [28,17,'sudo mysql saad_store_restore -e "SHOW TABLES"'],
    [29,11,'cat /tmp/my_report.txt'],
    [29,12,'systemctl is-active ssh']
  ]){
    const cmd=lesson(no).steps[n-1].cmd
    const checked=ok(no,n,cmd+' && '+after)
    assert.deepEqual(checked.state,ok(no,n,cmd).state)
    assert.ok(checked.out.length)
    miss(no,n,cmd+' && неизвестная_команда')
  }
  const read=lesson(25).steps[18].cmd,replace=lesson(25).steps[15].cmd
  assert.equal(miss(25,19,read+' && '+replace).state.files.design.source,'plan.txt')
  assert.equal(miss(26,15,lesson(26).steps[14].cmd+' && tar -tzf reserve/none.tar.gz').state.code,2)
})

test('20 · цепочка засчитывает проверки одной версии до первой пропущенной операции или смены машины',()=>{
  const l=lesson(20)
  const [config,a,ptr,reload]=l.steps.slice(4,8).map(t=>t.cmd)
  const status='systemctl is-active named'
  for(const [from,commands,to] of [
    [5,[config],6],[5,[config,ptr],6],[5,[config,a],7],
    [5,[config,a,ptr],8],[5,[ptr,a,config],8],[5,[config,a,ptr,reload],9],
    [6,[a,ptr,reload],9],[7,[ptr,reload],9],[13,[l.steps[12].cmd],14],[13,[l.steps[12].cmd,reload],15]
  ]){
    for(const tail of [[],[status]]){
      const line=[...commands,...tail].join(' && ')
      const r=ok(20,from,line)
      assert.equal(r.next,to===from+1?undefined:to-1,line)
      assert.ok(l.steps.slice(from,to-1).every(t=>!t.set&&!t.form),line)
      const arrived=workEnter(l,to-1,r.state)
      const expected=at(20,to)
      if(tail.length)expected.namedSeen=true
      if(to===6&&commands.includes(ptr))expected.reverse=true
      assert.deepEqual(arrived,expected,line)
      ok(20,to,null,arrived)
    }
  }
  for(const line of [[a,ptr,status],[config,ptr,reload],[config,a,ptr,reload.slice(5)]]){
    const r=miss(20,5,line.join(' && '))
    assert.equal(r.next,undefined)
    assert.deepEqual(r.state.live,at(20,5).live)
  }
})

test('20 · правка сбрасывает проверки обеих зон, статус не заменяет проверку или публикацию',()=>{
  const l=lesson(20),[config,a,ptr,reload]=l.steps.slice(4,8).map(t=>t.cmd)
  const checked=ok(20,5,[config,a,ptr].join(' && ')).state
  for(const field of [0,2]){
    const edited=ok(20,4,l.steps[3].cmd.split('|').with(field,'9').join('|'),checked).state
    assert.deepEqual([edited.config,edited.forward,edited.reverse],[false,false,false])
    const partial=miss(20,5,[config,a,reload].join(' && '),edited)
    assert.equal(partial.next,undefined)
    assert.deepEqual(partial.state.live,checked.live)
    const fixed=ok(20,5,[ptr,reload,'systemctl is-active named'].join(' && '),partial.state)
    assert.equal(fixed.next,8)
    assert.deepEqual(fixed.state.live,edited.disk)
  }
  for(const error of ['ошибка','nslookup game1.game.test 192.168.56.53']){
    const broken=miss(20,5,[config,a,ptr,reload,error].join(' && '))
    assert.equal(broken.next,undefined)
    assert.deepEqual(broken.state.live,broken.state.disk)
    assert.equal(ok(20,5,'systemctl is-active named',broken.state).next,8)
  }
})

test('20 · SOA требует видимого aa без rd, обратное имя остаётся у редактора',()=>{
  const soa='dig @192.168.56.53 game.test SOA'
  const rd=miss(20,9,soa)
  assert.match(rd.out,/qr aa rd/)
  assert.match(rd.advice,/rd/)
  miss(20,9,soa+' +norecurse +short')
  assert.match(ok(20,9,soa+' +norecurse').out,/flags: qr aa;/)
  assert.doesNotMatch(panels(20,at(20,3)),/ns\.game\.test\./)
  assert.match(panels(20,at(20,4)),/ns\.game\.test\. → 192\.168\.56\.53/)
  assert.match(lesson(20).steps[3].text,/10\.56\.168\.192\.in-addr\.arpa/)
  miss(20,11,'dig @192.168.56.53 -x 10.56.168.192.in-addr.arpa.')
  ok(20,11,'dig @192.168.56.53 10.56.168.192.in-addr.arpa. PTR')
  assert.match(panels(20,at(20,12)),/192\.168\.56\.10 → portal\.game\.test\./)
  miss(20,15,'dig @192.168.56.53 game1.game.test A +short')
  ok(20,15,'dig +tcp @192.168.56.53 game1.game.test A +short')
  ok(20,14,'sudo systemctl reload named.service')
})

test('20 · класс IN по умолчанию одинаков для A и PTR, ответ клиента следует за reload',()=>{
  const step=lesson(20).steps[3]
  assert.ok(step.parts.some(([key,text])=>key==='IN'&&/Internet/.test(text)&&/по умолчанию/.test(text)))
  const record=step.cmd.replaceAll(' IN ',' ')
  const s=ok(20,4,record).state
  assert.deepEqual(s.disk,ok(20,4).state.disk)
  miss(20,4,record.replace(' A ',' CH A '))
  miss(20,4,record.replace(' PTR ',' CH PTR '))
  const ask='dig @192.168.56.53 portal.game.test'
  assert.match(miss(20,5,ask,s).out,/NXDOMAIN/)
  const published=ok(20,8).state
  assert.match(ok(20,10,ask,published).out,/ANSWER SECTION:[\s\S]*IN A 192\.168\.56\.10/)
})

test('20 · редактор считает версии независимо, повторные проверки относятся к новым файлам',()=>{
  const pair='4|portal IN A 192.168.56.10|8|10 IN PTR portal.game.test.'
  assert.match(miss(20,4,pair.slice(0,-1)).advice,/точк/)
  const l=lesson(20)
  let state=at(20,4)
  for(let n=4;n<=11;n++)state=workEnter(l,n,ok(20,n,n===4?pair:null,state).state)
  assert.deepEqual([state.live.a,state.live.r],[4,8])
  const another=l.steps[11].cmd
  const stale='3|game1 IN A 192.168.56.21|3|21 IN PTR game1.game.test.'
  miss(20,12,stale,state)
  const edited=ok(20,12,another,state).state
  assert.deepEqual([edited.disk.a,edited.disk.r],[5,9])
  assert.deepEqual(ok(20,12,stale.replace('3|','5|').replace('|3|','|9|'),state).state,edited)
  assert.equal(edited.live.game1,undefined)
  miss(20,13,'sudo systemctl reload named',edited)
  const checked=ok(20,13,null,edited).state
  assert.deepEqual(ok(20,14,null,checked).state.live,edited.disk)
})

test('21 · удаление привязки, системный поиск и HTTP дают три разных наблюдения',()=>{
  const request='curl -I http://portal.game.test/'
  const stale=miss(21,8,request)
  assert.match(stale.out,/Failed to connect/)
  assert.doesNotMatch(panels(21,stale.state),/HTTP 200/)
  const edited=ok(21,9).state
  assert.match(panels(21,edited),/HTTP не проверен/)
  assert.doesNotMatch(panels(21,edited),/192\.168\.56\.10|HTTP 200/)
  const dns=miss(21,10,'dig @192.168.56.53 portal.game.test',edited)
  assert.doesNotMatch(panels(21,dns.state),/HTTP 200/)
  const lookup='getent ahostsv4 portal.game.test'
  const resolved=ok(21,10,lookup,dns.state).state
  assert.match(panels(21,resolved),/192\.168\.56\.10/)
  assert.doesNotMatch(panels(21,resolved),/HTTP 200/)
  const failed=miss(21,11,'curl -I http://другой/',resolved)
  assert.doesNotMatch(panels(21,failed.state),/HTTP 200/)
  for(const r of [ok(21,11,request,failed.state),ok(21,10,lookup+' && '+request,edited)]){
    assert.match(r.out,/HTTP\/1\.1 200 OK/)
    assert.match(panels(21,r.state),/HTTP 200/)
  }
  ok(21,16,'ping 10.0.2.2 -c3')
  miss(21,16,'ping 10.0.2.2 -c2')
})

test('21 · шлюз и полнота сводки видны, случайную перезапись можно исправить',()=>{
  ok(21,2,'ip -4 r')
  ok(21,2,'ip r list')
  miss(21,16,'ping -c 2 10.0.2.2')
  const s=ok(21,16,'ping -4 -c3 10.0.2.2').state
  assert.match(panels(21,s),/3 received/)
  const path=' /tmp/network_summary.txt'
  let r=miss(21,20,'ip -4 addr show >'+path)
  assert.match(r.advice,/заменил/)
  miss(21,20,'cat'+path,r.state)
  r=miss(21,20,'ip r >>'+path+' && ss -tlnp >>'+path,r.state)
  assert.match(r.advice,/sudo/)
  miss(21,20,'cat'+path,r.state)
  const fixed=ok(21,20,'sudo ss -tlnp >>'+path+' && cat'+path,r.state)
  for(const key of ['192.168.56.20','default via 10.0.2.2','LISTEN']){
    assert.ok(panels(21,fixed.state).includes(key)&&fixed.out.includes(key))
  }
})

test('22 · два пути сокетов и отдельная проверка Nginx с правами',()=>{
  const paths=panels(22,at(22,6))
  assert.doesNotMatch(panels(22,at(22,4)),/php8\.3-fpm\.sock/)
  for(const path of ['/run/php/php8.2-fpm.sock','/run/php/php8.3-fpm.sock'])assert.ok(paths.includes(path))
  assert.equal(miss(22,6,'/var/www/html|index.php index.html|unix:/run/php/php8.2-fpm.sock').field,'field2')
  assert.match(miss(22,7,'nginx -t').out,/Permission denied/)
  miss(22,7,'sudo systemctl reload nginx')
  const r=ok(22,7,'sudo nginx -t')
  assert.ok(!r.state.live)
  assert.ok(ok(22,8,'sudo systemctl reload nginx',r.state).state.live)
})

test('22 · index сохраняет оба исходных файла по порядку, cat показывает применённые значения',()=>{
  const read='cat /etc/nginx/sites-available/default'
  assert.match(miss(22,5,read).out,/index index\.php index\.html;/)
  const step=lesson(22).steps[5],state=at(22,6)
  for(const index of ['index.php','index.html','index.php index.htm','index.html index.php','index.php index.php','index.php index.html index.htm']){
    const rejected=miss(22,6,step.cmd.replace('index.php index.html',index),state)
    assert.equal(rejected.field,step.form[1][0])
    assert.match(rejected.advice,/index\.php.*index\.html/)
    assert.deepEqual(rejected.state,state)
  }
  for(const root of ['/var/www/html','/var/www/html/']){
    const saved=ok(22,6,root+'|index.php   index.html;|unix:/run/php/php8.3-fpm.sock')
    const config=miss(22,7,read,saved.state)
    assert.ok(config.out.includes('root '+root+';\n  index index.php index.html;'))
    assert.match(config.out,/fastcgi_pass unix:\/run\/php\/php8\.3-fpm\.sock;/)
    const checked=ok(22,7,'sudo nginx -t -c /etc/nginx/nginx.conf',config.state)
    ok(22,8,null,checked.state)
  }
})

test('22 · два разных 404, исправляем ссылку на опубликованную новость без правки текстов',()=>{
  const url='http://127.0.0.1:48021/?p='
  const draft=ok(22,13,'17|Эспрессо|Дегустация в 10|черновик').state
  assert.ok(panels(22,draft).includes(url+17))
  miss(22,14,'curl -I '+url+17,draft)
  const hidden=ok(22,14,'curl -i '+url+17,draft).state
  assert.match(panels(22,hidden),/404 Not Found\nСтраница не найдена/)
  const opened=ok(22,15,null,hidden).state
  const head=miss(22,16,'curl -I '+url+17,opened)
  assert.doesNotMatch(head.out,/Эспрессо/)
  const article=ok(22,16,"curl '"+url+"17'",head.state)
  assert.match(panels(22,article.state),/200 OK\nЭспрессо · Дегустация в 10/)
  const incoming=workEnter(lesson(22),16,article.state)
  assert.ok(panels(22,incoming).includes(url+81))
  const live=miss(22,17,'curl -i '+url+18,incoming)
  assert.ok(live.out.includes(incoming.incoming.body))
  for(const line of ['curl -I '+url+81,'curl -i '+url+82,'curl '+url+81])miss(22,17,line,incoming)
  const broken=ok(22,17,'curl -i '+url+81,live.state)
  assert.match(broken.out,/404 Not Found[\s\S]*Страница не найдена/)
  assert.match(panels(22,broken.state),/404 Not Found/)
  for(const wrong of ['17|исправить ссылку','81|исправить ссылку','18|опубликовать','18|черновик']){
    assert.deepEqual(miss(22,18,wrong,broken.state).state,broken.state)
  }
  const fixed=ok(22,18,'18|исправить ссылку',broken.state).state
  assert.doesNotMatch(panels(22,fixed),/\?p=81/)
  assert.equal(fixed.news[17].body,'Дегустация в 10')
  assert.deepEqual(fixed.incoming,incoming.incoming)
  assert.match(miss(22,19,'curl -i'+url+18,fixed).advice,/пробел/)
  for(const line of ['curl -I '+url+18,'curl -i '+url+17,'curl --include'+url+18,'curl -i '+url+81,'curl -I -sS '+url+18])miss(22,19,line,fixed)
  assert.ok(ok(22,19,'curl -sS -i '+url+18,fixed).out.includes(fixed.incoming.body))
  ok(22,19,'curl -i --silent '+url+18,fixed)
})

test('23 · test_dev пишет как владелец, для команды нужен отдельный бит группы',()=>{
  const path='/var/www/test_daymayr'
  const touch='sudo -u test_dev touch '+path+'/price.txt'
  assert.match(ok(23,9,touch).out,/Permission denied/)
  const owner=miss(23,10,'sudo chown test_dev:test_webapp '+path)
  assert.match(owner.advice,/755/)
  const created=miss(23,10,touch,owner.state)
  assert.ok(created.state.price&&!created.state.writable)
  assert.match(created.advice,/владелец/)
  assert.match(miss(23,10,'ls -ld '+path,created.state).out,/drwxr-xr-x/)
  miss(23,10,'sudo chmod 777 '+path,created.state)
  const shared=ok(23,10,'sudo chmod g+w '+path,created.state)
  assert.match(ok(23,11,'ls -ld '+path,shared.state).out,/drwxrwxr-x/)
  miss(23,6,'sudo usermod -aG sudo test_dev')
  assert.equal(ok(23,4,'sudo useradd -m test_dev').out,'')
  assert.match(ok(23,4,'sudo adduser test_dev').out,/Adding user/)
})

test('23 · политика UFW и удалённая команда без фиктивной оболочки',()=>{
  assert.match(panels(23,at(23,16)),/Фильтр не действует/)
  miss(23,13,'sudo ufw enable')
  miss(23,17,'sudo ufw status')
  const status=ok(23,17,'sudo ufw status verbose')
  assert.match(status.out,/Default: deny \(incoming\)/)
  assert.match(panels(23,status.state),/Status: active[\s\S]+22\/tcp, 80\/tcp, 443\/tcp/)
  const ssh='ssh student@192.168.56.23'
  const text=lesson(23).steps[18].text
  assert.match(text,/ключ student.*вход/i)
  assert.match(text,/сервер.*отпечатку.*хешу.*открытого ключа/i)
  assert.match(text,/команду после адреса/)
  assert.match(miss(23,4,'sudo useradd test_dev').advice,/домашнюю папку.*-m/)
  const incomplete=miss(23,19,ssh)
  assert.doesNotMatch(incomplete.out,/access-01:~\$/)
  assert.match(incomplete.advice,/whoami/)
  miss(23,19,'whoami',incomplete.state)
  assert.equal(ok(23,19,ssh+' whoami').out,'student')
  ok(23,19,'ssh -p 22 student@192.168.56.23 whoami')
})

test('24 · пароль исключён, права подтверждены именно на новом порту, раннее удаление запрещено',()=>{
  const remove='sudo ufw delete allow 22/tcp'
  for(const a of ['allow in 2222/tcp','allow proto tcp to any port 2222'])ok(24,5,'sudo ufw '+a)
  miss(24,5,'sudo ufw allow 2222')
  miss(24,5,remove)
  miss(24,6,'2222|no|3|no|no')
  const key='-i ~/.ssh/daymayr_lab -p 2222 secadmin@192.168.56.24'
  const partial=miss(24,10,'ssh '+key)
  assert.match(partial.advice,/BatchMode/)
  assert.equal(partial.state.session,0)
  miss(24,10,'ssh -o BatchMode=yes '+key+' whoami')
  const session=ok(24,10,'ssh -oBatchMode=yes '+key)
  const admin=workEnter(lesson(24),10,session.state)
  assert.doesNotMatch(panels(24,admin),/whoami → root/)
  miss(24,11,'whoami',admin)
  const sudo=ok(24,11,'sudo whoami',admin)
  assert.match(panels(24,sudo.state),/root/)
  miss(24,12,'2222|no|3|yes|no')
  ok(24,12,'2222|no|3|no|no')
  miss(24,14,remove)
  const before=at(24,15)
  miss(24,15,'ssh -p 22 student@192.168.56.24 whoami',before)
  miss(24,16,remove,{...at(24,16),reconnected:false})
  miss(24,16,remove,{...at(24,16),sudoOK:false})
  const after=ok(24,16,remove)
  assert.deepEqual(after.state.ports,[80,443,2222])
  miss(24,19,'sshd|2222|3|10m|10m|ufw')
  ok(24,19,'sshd|2222|3|10m|60m|ufw')
  ok(24,19,'sshd|2222|3|600|1h|ufw')
})

test('24 · статус и действие нужны от одной работающей секции в любом порядке',()=>{
  ok(24,5,'sudo ufw allow to any port 2222 proto tcp')
  assert.match(miss(24,19,'sshd|2222|3|600|3600|ошибка').advice,/banaction/)
  const [status,actions]=lesson(24).steps[21].cmd.split(' && ')
  for(const [a,b] of [[actions,status],[status,actions]]){
    const first=miss(24,22,a)
    assert.match(first.out,a===actions?/ufw/:/Status for the jail: sshd/)
    assert.match(first.advice,a===actions?/статус/i:/действ/i)
    miss(24,22,a,first.state)
    miss(24,22,b.replace('sshd','другая'),first.state)
    ok(24,22,b,first.state)
    ok(24,22,a+' && '+b+' && sudo fail2ban-client get sshd bantime')
    const restarted=miss(24,22,'sudo systemctl restart fail2ban',first.state)
    const fresh=miss(24,22,b,restarted.state)
    ok(24,22,a,fresh.state)
  }
})

test('25 · остановленная smbd прерывает && до перезапуска, после запуска обе проверки успешны',()=>{
  const restart=lesson(25).steps[9].cmd,before=at(25,10)
  for(const check of ['systemctl is-active smbd','sudo systemctl status smbd.service']){
    const blocked=miss(25,10,check+' && '+restart,before)
    assert.equal(blocked.bad,true)
    assert.match(blocked.out,/inactive/)
    assert.match(blocked.advice,/&&/)
    assert.deepEqual(blocked.state,before)
    assert.match(panels(25,blocked.state),/Остановлена/)
    const started=ok(25,10,restart,blocked.state)
    assert.match(ok(25,11,check,started.state).out,/^active|Active: active/)
    const repeated=ok(25,10,restart+' && '+check,before)
    assert.equal(repeated.bad,false)
    assert.deepEqual(repeated.state,started.state)
  }
})

test('25 · testparm показывает секции, перезапуск не заменяет проверку клиента',()=>{
  miss(25,7,'sudo service smbd restart')
  assert.doesNotMatch(panels(25,at(25,7)),/Loaded services file OK/)
  const config=ok(25,7,'sudo testparm -s')
  assert.match(panels(25,config.state),/Loaded services file OK\n\[public\] \[design\] \[contracts\]/)
  ok(25,10,'sudo service smbd restart')
  ok(25,11,'sudo systemctl is-active smbd.service')
  assert.match(ok(25,11,'systemctl status smbd').out,/active \(running\)/)
  const attempt='smbclient //192.168.56.53/contracts -U designer1 -c '
  for(const method of ['ls','dir',"'get plan.txt -'","'get deal.txt'","'put deal.txt'"]){
    const denied=miss(25,22,attempt+method)
    assert.match(denied.out,/NT_STATUS_ACCESS_DENIED/)
    assert.match(denied.advice,/до работы с файлом/)
  }
  const read=attempt+"'get deal.txt -'"
  assert.match(miss(25,22,read.replace('-U','-N -U')).out,/LOGON_FAILURE/)
  assert.match(ok(25,22,read).out,/NT_STATUS_ACCESS_DENIED/)
  const altered=miss(25,22,"smbclient //192.168.56.53/design -U designer1 -c 'put plan.txt'")
  miss(25,22,read,altered.state)
})

test('25 · отдельный файл учётки клиента закрыт до чтения через -A',()=>{
  const [mode,read]=lesson(25).steps[22].cmd.split(' && ')
  assert.match(miss(25,23,read).advice,/владельцу/)
  miss(25,23,mode.replace('600','644'))
  const locked=miss(25,23,mode)
  miss(25,23,read.replace('-A ~/.smb-demo/designer2','-U designer2'),locked.state)
  miss(25,23,read.replace('-A','-N -A'),locked.state)
  assert.match(ok(25,23,read,locked.state).out,/версия 2/)
})

test('25 · тильда в кавычках остаётся буквальной и не открывает файл учётки',()=>{
  const [mode,read]=lesson(25).steps[22].cmd.split(' && ')
  const locked=miss(25,23,mode).state
  for(const q of ['"',"'"]){
    const path=q+'~/.smb-demo/designer2'+q
    const wrong=miss(25,23,mode.replace('~/.smb-demo/designer2',path))
    assert.ok(!wrong.state.privateFile)
    assert.match(wrong.advice,/кавычк/)
    const request='smbclient //192.168.56.53/design -A '+path+' -c "get plan.txt -"'
    for(const line of [request,request.replace('-A','--authentication-file'),mode+' && '+request]){
      const error=miss(25,23,line,locked)
      assert.ok(error.bad)
      assert.match(error.advice,/кавычк/)
      assert.doesNotMatch(error.out,/версия 2/)
      assert.deepEqual(error.state,locked)
    }
    for(const prefix of ['/home/student/','./','']){
      const valid=q+prefix+'.smb-demo/designer2'+q
      const secured=miss(25,23,mode.replace('~/.smb-demo/designer2',valid)).state
      assert.match(ok(25,23,request.replace(path,valid),secured).out,/версия 2/)
    }
  }
  miss(25,23,read.replace('designer2','designer1'),locked)
  ok(25,23,read,locked)
})

test('25 · автор обновления и его читатель проверяются независимо',()=>{
  const read=lesson(25).steps[18].cmd,update=lesson(25).steps[17].cmd
  const wrong=miss(25,19,read.replace('designer1','designer2'))
  assert.match(wrong.out,/версия 2/)
  assert.match(wrong.advice,/designer1/)
  assert.doesNotMatch(wrong.advice,/update\.txt/)
  ok(25,19,read,wrong.state)
  const overwritten=miss(25,19,update.replace('designer2','designer1'))
  const retry=miss(25,19,read,overwritten.state)
  assert.match(retry.advice,/designer2/)
  ok(25,19,update+' && '+read,retry.state)
})

test('26 · меняется только бит владельца, число путей и позиции имеют значение',()=>{
  for(const mode of ['+x','a+x','755','700'])assert.ok(!miss(26,2,'chmod '+mode+' ~/backup.sh').state.exec)
  for(const mode of ['u+x','0744'])assert.ok(ok(26,2,'chmod '+mode+' ~/backup.sh').state.exec)
  for(const n of [3,9]){
    const wrong=n===9?[' other images',' images projects']:[' projects images reserve']
    for(const args of ['',' projects',' a b c d',...wrong])assert.equal(miss(26,n,'~/backup.sh'+args).state.code,1)
  }
  miss(26,3,'~/backup.sh projects backups')
  ok(26,3,'~/backup.sh "projects" images backups')
  ok(26,9,"bash ~/backup.sh projects 'images'")
  assert.match(panels(26,at(26,5)),/\[ "\$#" -ne 2 \][\s\S]*tar -czf "\$archive" "\$1" \|\| exit 1/)
  assert.doesNotMatch(panels(26,at(26,6)),/2026-12-29/)
  assert.match(panels(26,at(26,7)),/2026-12-29/)
  miss(26,5,'3|[ ! -d "$1" ]|[ ! -d "$1" ]|exit 1')
  miss(26,5,'3|[ ! -d "$1" ]|[ ! -d "$2" ]|exit 0')
  miss(26,7,'"$3/backup_$(date +%F).tar.gz"|tar -czf "$archive" "$1"')
})

test('26 · test, [ ] и [[ ]] работают отдельно, ошибку нельзя скрыть пересборкой текста',()=>{
  const base=lesson(26).steps[4].cmd.split('|')
  const checks=s=>lesson(26).panels(s)[0][1].find(([name])=>name==='Проверки')[1]
  assert.equal(checks(at(26,5)),'[ "$#" -ne 2 ]\n[ ! -d "$1" ]\n[ ! -d "$2" ]\nexit 1')
  assert.equal(checks(at(26,6)),'[ "$#" -ne 3 ]\n[ ! -d "$1" ]\n[ ! -d "$2" ]\n[ ! -d "$3" ]\nexit 1')
  for(const i of [1,2]){
    const expr='! -d "$'+i+'"'
    for(const bad of ['test [ '+expr+' ]','test [[ '+expr+' ]]','[ [ '+expr+' ] ]',expr,'test '+expr+' ]','[ '+expr,'[ ! -d $'+i+' ]']){
      const r=miss(26,5,base.with(i,bad).join('|'))
      assert.deepEqual(r.state,at(26,5))
      assert.match(r.advice,new RegExp('№'+i))
    }
    for(const valid of ['test '+expr,'[ '+expr+' ]','[[ '+expr+' ]]']){
      const r=ok(26,5,base.with(i,valid).join('|'))
      assert.ok(miss(26,6,'cat ~/backup.sh',r.state).out.includes('if '+valid+'; then'))
      assert.ok(panels(26,r.state).includes(valid))
    }
  }
})

test('26 · копия запускается после сохранения и собирает свой архив в reserve',()=>{
  const run='~/backup26.sh promo covers reserve'
  assert.match(miss(26,14,run).out,/No such file/)
  const saved=ok(26,14,'cp -p ~/backup.sh ~/backup26.sh').state
  const packed=ok(26,7,'"$3/backup_$(date +%Y-%m-%d).tar.gz"|tar -zcvf "$archive" "$1" "$2"').state
  assert.match(miss(26,8,'cat ~/backup.sh',packed).out,/date \+%Y-%m-%d\)\.tar\.gz"\ntar -zcvf/)
  const checked=ok(26,8,null,packed).state
  assert.match(ok(26,12,null,checked).out,/images\/image2\.png/)
  const text=miss(26,15,'cat ~/backup26.sh',saved)
  assert.equal(text.out,miss(26,15,'cat ~/backup.sh',saved).out)
  assert.ok(!miss(26,15,run.replace('covers','cover'),saved).state.copies.reserve)
  miss(26,15,run.replace('backup26','backup27'),saved)
  for(const line of [run,'bash '+run,run.replace('~/','/home/student/')]){
    const done=ok(26,15,line,saved)
    assert.equal(done.out,'reserve/backup_2026-12-29.tar.gz')
    assert.deepEqual(done.state.copies.backups,saved.copies.backups)
    assert.match(ok(26,16,null,done.state).out,/promo\/sale\.html[\s\S]*covers\/coat\.jpg/)
  }
})

test('26 · кавычки сохраняют один аргумент, зачёт только за заданную ошибку',()=>{
  const correct=miss(26,11,'~/backup.sh projects "images" backups')
  assert.doesNotMatch(correct.out,/Нет папки/)
  assert.ok(correct.state.copies.backups)
  miss(26,11,'~/backup.sh projects "image" backups')
  miss(26,11,'~/backup.sh projects imagess reserve')
  assert.match(miss(26,11,'~/backup.sh projects "my images" backups').out,/Нет папки my images/)
  ok(26,11,'~/backup.sh projects "imagess" backups')
  const s=ok(26,12,"~/backup.sh 'projects' \"images\" ./backups").state
  ok(26,12,'~/backup.sh ./projects ./"images" backups')
  miss(26,12,'~/backup.sh projects "images"backups')
  assert.match(ok(26,13,'tar -tzf backups/backup_$(date +%Y-%m-%d).tar.gz',s).out,/images\/image1\.jpg\nimages\/image2\.png/)
  ok(26,15,'~/backup.sh "promo" "covers" "reserve"')
})

test('26 · $? принадлежит последней исполненной команде, включая ошибку tar и сам echo',()=>{
  const tar=miss(26,10,'tar -tzf backups/nosuch.tar.gz')
  assert.match(tar.out,/Cannot open/)
  assert.equal(miss(26,10,'echo $?',tar.state).out,'2')
  const wrong=miss(26,10,'~/backup.sh',tar.state)
  assert.equal(miss(26,10,'echo $?',wrong.state).out,'1')
  assert.equal(miss(26,10,"echo '$?'").out,'$?')
  assert.equal(miss(26,10,'ls && echo $?').out.split('\n').at(-1),'0')
  const rerun=miss(26,10,'~/backup.sh projects images',wrong.state)
  const read=ok(26,10,'echo "$?"',rerun.state)
  assert.equal(read.out,'1')
  assert.equal(miss(26,10,'echo $?',read.state).out,'0')
  const rejected=miss(26,10,'незнакомый_ввод')
  assert.equal(ok(26,10,'echo $?',rejected.state).out,'1')
})

test('26 и 29 · успешное чтение после clear или echo заменяет источник нулевого кода',()=>{
  for(const [no,n,read] of [[26,10,'cat ~/backup.sh'],[29,8,'systemctl is-active ssh']]){
    const cleared=workRun(lesson(no),n-1,at(no,n),'clear')
    assert.ok(cleared.cleared)
    const echo=miss(no,n,'echo $?',cleared.state)
    assert.match(echo.advice,/clear/)
    for(const s of [cleared.state,echo.state]){
      const observed=miss(no,n,read,s)
      const result=miss(no,n,'echo $?',observed.state)
      assert.equal(result.out,'0')
      assert.doesNotMatch(result.advice,/clear|echo|не нашла файл/)
      assert.match(result.advice,/последн|cat|systemctl/i)
    }
  }
})

test('27 · из домашней папки работают короткие пути, ls отражает выбранный режим',()=>{
  const list='ls -l backup26.sh backup.sh'
  miss(27,1,'ls -l backup.sh')
  ok(27,1,list)
  ok(27,1,'ls -l ./backup26.sh /home/student/backup.sh')
  miss(27,2,'chmod 700 backup26.sh')
  for(const [mode,expected] of [['700','-rwx------'],['750','-rwxr-x---'],['u+x','-rwxr--r--'],['a+x','-rwxr-xr-x']]){
    const s=ok(27,2,'chmod '+mode+' backup.sh').state
    assert.ok(ok(27,1,list,s).out.split('\n')[1].startsWith(expected))
  }
  const restricted=ok(27,2,'chmod 700 backup.sh').state
  for(const [op,mode] of [['u+x','700'],['a+x','711']])assert.equal(ok(27,2,'chmod '+op+' backup.sh',restricted).state.mode,mode)
  miss(27,14,'mkdir blog')
  ok(27,14,'mkdir restore-blog')
  ok(27,14,'mkdir -m 700 ./restore-blog')
})

test('27 · подсказка следует за bash -n, список блога и crontab доступны в панелях',()=>{
  assert.match(panels(27,at(27,6)),/app\.js, index\.html, style\.css/)
  const before=miss(27,7,'ls /opt/backups')
  assert.match(before.advice,/bash -n/)
  assert.doesNotMatch(before.advice,/Синтаксис проверен/)
  miss(27,7,'~/backup.sh',before.state)
  const checked=miss(27,7,'bash -n backup.sh',before.state)
  assert.match(checked.advice,/Синтаксис проверен/)
  const after=miss(27,7,'ls /opt/backups',checked.state)
  assert.match(after.advice,/запусти файл/)
  ok(27,7,'./backup.sh',after.state)
  assert.match(panels(27,at(27,10)),/no crontab for student/)
  miss(27,10,'0 2 * * *|/home/student/backup.sh')
  assert.match(panels(27,at(27,11)),/0 3 \* \* \* \/home\/student/)
  assert.match(miss(27,9,'sudo crontab -l').advice,/root.*student/)
})

test('27 · перенос меняет единственное задание student и время ночной копии',()=>{
  assert.equal(lesson(27).steps[10].help,'alone')
  const command='/home/student/backup.sh'
  const old=at(27,11)
  for(const bad of ['0 3 * * *','4 15 * * *','15 4 * * 1','15 4 * * * student']){
    assert.deepEqual(miss(27,11,bad+'|'+command,old).state,old)
  }
  for(const path of ['~/backup.sh',command.replace('.sh','26.sh'),'sudo '+command])miss(27,11,'15 4 * * *|'+path,old)
  for(const time of ['15 4','15 04']){
    const changed=ok(27,11,time+' * * *|'+command,old).state
    assert.match(miss(27,12,'sudo crontab -l',changed).advice,/root/)
    const table=ok(27,12,'crontab -l',changed)
    assert.equal(table.out,time+' * * * '+command)
    for(const line of ['sudo -u student crontab -l','sudo crontab -l -u student','sudo crontab -u student -l'])
      assert.equal(ok(27,12,line,changed).out,table.out)
    for(const line of ['sudo -u root crontab -l','sudo -u student crontab -u root -l','crontab -l -u student'])
      assert.deepEqual(miss(27,12,line,changed).state,changed)
    assert.doesNotMatch(panels(27,changed),/0 3 \* \* \*/)
    const night=workEnter(lesson(27),12,table.state)
    const listing=ok(27,13,'ls -l /opt/backups',night)
    assert.match(listing.out,/29 16:40 .*2026-12-29.*\n.*30 04:15 .*2026-12-30/)
  }
})

test('27 · вчерашний файл не годится, стороны diff следуют аргументам',()=>{
  const night=lesson(27).steps[14].cmd.replace('~/restore-blog','restore-blog')
  const stale=miss(27,15,night.replace('12-30','12-29')).state
  const site='/var/www/daymayr-blog/app.js',copy='restore-blog/app.js'
  for(const option of ['diff ','diff -s ']){
    assert.match(miss(27,16,option+site+' '+copy,stale).out,/< const version = 2\n---\n> const version = 1/)
    assert.match(miss(27,16,option+copy+' '+site,stale).out,/< const version = 1\n---\n> const version = 2/)
  }
  const fresh=ok(27,15,night,stale).state
  assert.equal(ok(27,16,'diff -s '+site+' '+copy,fresh).out,'Files '+site+' and '+copy+' are identical')
  assert.equal(ok(27,16,'diff ~/'+copy+' '+site,fresh).out,'')
  assert.equal(ok(27,16,'cmp '+copy+' '+site,fresh).out,'')
  miss(27,16,'diff '+site+' '+site,fresh)
})

test('28 · предварительный отбор оставляет одну свою копию, импорт изолирован',()=>{
  const find=lesson(28).steps[4].cmd
  const form=lesson(28).steps[5].cmd
  miss(28,5,find.replace('-print','-delete'))
  miss(28,5,find.replace('saad_store-backup-*','*'))
  assert.doesNotMatch(panels(28,at(28,5)),/2026-12-18/)
  const preview=ok(28,5,find)
  assert.match(panels(28,preview.state),/saad_store-backup-2026-12-18\.tar\.gz/)
  assert.match(lesson(28).steps[5].form[2][1],/2026-12-18/)
  miss(28,6,form,at(28,5))
  miss(28,6,form.replace('saad_store-backup-*','*'))
  miss(28,6,form.replace('--single-transaction','--no-data'))
  ok(28,6,form)
  const files=ok(28,8).out
  assert.match(files,/blog-2026-12-12/)
  assert.doesNotMatch(files,/saad_store-backup-2026-12-18/)
  miss(28,16,'sudo mysql saad_store_db < ~/restore/orders.sql')
  ok(28,16)
  miss(28,17,'sudo mysql saad_store_restore -e "SHOW TABLES"')
  assert.match(ok(28,17).out,/Пальто\n2\tШарф/)
})

test('28 · пробелы у < не влияют на проверку файла и тестовой базы',()=>{
  const state=at(28,16),loaded=ok(28,16).state
  for(const op of ['<',' <','< ',' < ']){
    for(const path of ['/home/student/restore/orders.sql','~/restore/orders.sql','restore/orders.sql','./restore/orders.sql']){
      const line='sudo mysql saad_store_restore'+op+path
      assert.deepEqual(ok(28,16,line,state).state,loaded)
      for(const wrong of [line.replace('saad_store_restore','saad_store_db'),line.replace('orders.sql','old.sql'),line.slice(5)])
        assert.deepEqual(miss(28,16,wrong,state).state,state)
    }
  }
})

test('28 · заказ, принятый после снимка InnoDB, есть только в рабочей базе',()=>{
  const task=lesson(28).steps[5]
  assert.ok(task.parts.some(([key,text])=>key==='--single-transaction'&&/InnoDB.*№3/.test(text)))
  const command=task.cmd.replace('--single-transaction','mysqldump --single-transaction saad_store_db')
  assert.match(miss(28,6,command.replace('--single-transaction ','')).advice,/блокирует/)
  assert.deepEqual(ok(28,6,command).state,ok(28,6).state)
  const initial=ok(28,1)
  const ready=ok(28,7)
  assert.match(panels(28,ready.state),/№3 принят/)
  const live=miss(28,8,lesson(28).steps[0].cmd,ready.state)
  assert.equal(live.out,initial.out+'\n3\tПерчатки')
  const dump=ok(28,10,null,ready.state)
  assert.match(dump.out,/INSERT INTO orders.*Пальто.*Шарф/)
  assert.doesNotMatch(dump.out,/Перчатки/)
  const restored=ok(28,17)
  assert.equal(restored.out,initial.out)
  assert.equal(miss(28,17,lesson(28).steps[0].cmd,restored.state).out,live.out)
})

test('28 · флаги tar, выбранный источник, подробный вывод и изолированное извлечение',()=>{
  const fresh='/var/backups/saad_store/saad_store-backup-2026-12-29.tar.gz'
  const create='tar -czvf ~/site.tar.gz -C /var/www saad_store'
  miss(28,4,create.replace('saad_store','daymayr-blog'))
  miss(28,4,create.replace('-czvf','-tzvf'))
  miss(28,4,create.replace('-czvf','-cvf'))
  assert.match(ok(28,4,create).out,/saad_store\/index\.html/)
  assert.equal(ok(28,4).out,'')
  const dynamic=fresh.replace('2026-12-29','$(date +%Y-%m-%d)')
  assert.match(ok(28,9,'tar -tvzf '+dynamic).out,/orders\.sql/)
  ok(28,9,'tar --list --gzip --file '+fresh)
  for(const flags of ['-xOzf @','-zxOf @','-xzf @ -O','-x -z -O -f @','--extract --file @ --to-stdout']){
    const r=ok(28,10,'tar '+flags.replace('@',fresh)+' orders.sql')
    assert.match(r.out,/INSERT INTO orders/)
    assert.equal(r.state.extracted,false)
  }
  for(const flags of ['-xzf @','-tzf @ -O','-xztf @ -O','-xzf @ -C /var/www'])miss(28,10,'tar '+flags.replace('@',fresh)+' orders.sql')
  miss(28,10,'tar -xzf '+fresh.replace('12-29','12-28')+' -O orders.sql')
  miss(28,12,'tar -xzf '+fresh+' -C /var/www')
  assert.match(ok(28,12,'tar -xzvf '+fresh+' -C ~/restore').out,/orders\.sql/)
  ok(28,7,'bash -n backup.sh && ./backup.sh')
  ok(28,11,'mkdir -m 700 restore')
  ok(28,12,'tar -xzf '+fresh+' -C ./restore')
  ok(28,13,'cmp restore/saad_store/index.html /var/www/saad_store/index.html')
  for(const [n,file] of [[13,'index.html'],[14,'config.php']]){
    const pair='/var/www/saad_store/'+file+' restore/saad_store/'+file
    assert.equal(ok(28,n,'diff '+pair).out,'')
    assert.equal(ok(28,n,'diff -s '+pair).out,'Files '+pair.replace(' ',' and ')+' are identical')
    miss(28,n,'diff '+pair.replace('restore/','/var/www/'))
  }
  ok(28,16,'sudo mysql saad_store_restore < restore/orders.sql')
})

const monitor='~/istore/server_monitor.sh',stats='~/istore/file_stats.sh'
const morning='/tmp/my_report.txt',evening='/tmp/evening.txt'
test('29 · служба и обе тревоги различимы, порог включителен',()=>{
  ok(29,1,'bash -n istore/server_monitor.sh')
  ok(29,2,'./istore/server_monitor.sh --help')
  assert.match(ok(29,2,'bash istore/server_monitor.sh -h').out,/--disk/)
  assert.equal(lesson(29).prompt,'student@linux-01:~')
  assert.doesNotMatch(panels(29,at(29,4)),/ssh · active/)
  miss(29,4,'systemctl is-active sshd')
  assert.match(panels(29,ok(29,4).state),/ssh · active/)
  miss(29,5,'ssh|-gt|80')
  ok(29,5,'ssh.service|-ge|80')
  assert.match(lesson(29).steps[5].text,/Load average/)
  const exact=miss(29,7,monitor+' --disk 70 --mem 58')
  assert.equal(exact.out.match(/ВНИМАНИЕ/g)?.length,2)
  assert.match(panels(29,exact.state),/Диск, Память/)
  const over=miss(29,7,monitor+' --disk 71 --mem 59')
  assert.equal(over.state.code,0)
  assert.doesNotMatch(over.out,/ВНИМАНИЕ/)
  ok(29,7)
  const night=ok(29,14)
  assert.match(night.out,/ВНИМАНИЕ.*91%/)
  assert.match(panels(29,night.state),/Память\n0/)
})

test('29 · код предупреждения и ошибка ключа не переносятся через cat, другой сбой или echo',()=>{
  const absent=miss(29,8,'cat '+evening)
  assert.equal(miss(29,8,'echo $?',absent.state).out,'1')
  assert.equal(ok(29,8,'echo $?').out,'1')
  const cat=miss(29,10,'cat '+evening)
  assert.match(cat.out,/No such file/)
  assert.equal(miss(29,10,'echo $?',cat.state).out,'1')
  for(const bad of ['--disk 0','--mem','--another 1','--dsk 9','--mem 1 --mem 2']){
    const r=miss(29,10,monitor+' '+bad)
    assert.equal(miss(29,10,'echo $?',r.state).out,'2')
  }
  const retried=miss(29,10,'bash '+monitor+' --dsk 1',cat.state)
  const status=ok(29,10,'echo "$?"',retried.state)
  assert.equal(status.out,'2')
  assert.equal(miss(29,10,'echo $?',status.state).out,'0')
  miss(29,12,'bash cat '+morning)
  assert.match(ok(29,12,'cat '+morning).out,/\[OK\] ssh: active/)
  ok(29,2,'bash '+monitor+' -h')
})

test('29 · статистика требует два правильных замера даже после перезаписи',()=>{
  const initial=at(29,16),check='bash '+stats+' '+morning+' /nonexistent '+evening
  miss(29,16,stats+' '+morning+' '+evening)
  miss(29,16,check.replace('/nonexistent',evening))
  const blocked=miss(29,16,monitor+' --output '+morning)
  assert.deepEqual(blocked.state.reports,initial.reports)
  for(const flag of ['--mem 100','--disk 75','--mem 81']){
    const corrupted=miss(29,16,monitor+' '+flag+' --output '+evening)
    const result=miss(29,16,check,corrupted.state)
    assert.match(result.advice,/Заново сохрани/)
    const fixed=miss(29,16,monitor+' --output '+evening,result.state)
    assert.match(ok(29,16,check,fixed.state).out,/файл не найден/)
  }
  for(const [path,key,num] of [[morning,'mem',90],[morning,'code',1],[evening,'code',0],[evening,'used',58]]){
    const changed=structuredClone(initial)
    changed.reports[path][key]=num
    miss(29,16,check,changed)
  }
  ok(29,16,check)
})

test('20 · черновик отдельной зоны требует верный тип, путь, A и все три проверки',()=>{
  const studio=lesson(20).steps[16].cmd
  for(const wrong of [studio.replace('primary','secondary'),studio.replace('db.studio','db.game'),studio.replace('ns IN A','ns IN NS'),studio.replace('.53','.10')]){
    assert.ok(!miss(20,17,wrong).state.studio)
  }
  const state=ok(20,17,studio.replace('primary','master')).state
  assert.match(miss(20,18,'cat /etc/bind/zones/db.studio.test',state).out,/ns IN A 192\.168\.56\.53/)
  const checks=lesson(20).steps[17].cmd.split(' && ')
  for(const omit of [0,1,2])miss(20,18,checks.filter((_,i)=>i!==omit).join(' && '),state)
  miss(20,18,'sudo systemctl reload named',state)
  const done=ok(20,18,checks.toReversed().join(' && '),state)
  assert.match(done.out,/zone studio.test\/IN: loaded serial 1/)
  assert.deepEqual(done.state.live,state.live)
})

test('24 · в заявке для другого пользователя допустим только публичный ключ с добавлением',()=>{
  const plan=lesson(24).steps[24].cmd
  miss(24,25,plan.replace('.pub',''))
  miss(24,25,plan.replace('/editor/','/secadmin/'))
  miss(24,25,plan.replace('добавить','заменить'))
  assert.match(panels(24,at(24,25)),/Черновик/)
  assert.match(panels(24,ok(24,25,plan.replace('добавить','дописать')).state),/Добавить открытый ключ/)
})

test('28 · новая таблица и одна строка в отдельной базе, запрос до вставки пуст',()=>{
  const create=lesson(28).steps[17].cmd
  miss(28,18,create.replace('fitting_demo','saad_store_db'))
  miss(28,18,create.replace(' PRIMARY KEY',''))
  const s=ok(28,18,create).state
  assert.match(panels(28,s),/slots · нет строк/)
  const [insert,read]=lesson(28).steps[18].cmd.split(' && ')
  assert.equal(miss(28,19,read,s).out,'')
  miss(28,19,insert.replace('(7)','(8)'),s)
  const added=miss(28,19,insert,s)
  assert.match(panels(28,added.state),/примерка №7/)
  assert.match(added.advice,/Прочти номер/)
  miss(28,19,insert,added.state)
  assert.equal(ok(28,19,read,added.state).out,'id\n7')
  const both='sudo mysql fitting_demo -e "INSERT INTO slots VALUES (7); SELECT id FROM slots"'
  for(const line of [both,both.replace('slots VALUES','slots (id) VALUES').replace('; SELECT id FROM slots',';SELECT * FROM slots;')]){
    const r=ok(28,19,line,s)
    assert.deepEqual(r.state,added.state)
    assert.equal(r.out,'id\n7')
    assert.match(miss(28,19,line,r.state).advice,/уже занят/)
    assert.equal(ok(28,19,read,r.state).out,'id\n7')
  }
  for(const bad of [both.replace('fitting_demo','saad_store_db'),both.replace('(7)','(8)'),both.replace('FROM slots','FROM orders'),both.replace('SELECT','SELECT id FROM slots; SELECT'),both.replace('SELECT id FROM slots','SHOW TABLES'),both.replace('sudo ','')]){
    assert.deepEqual(miss(28,19,bad,s).state,s)
  }
})

test('29 · сначала ветка case и сдвиг пары, потом граница тревоги и неверный ключ',()=>{
  const start=at(29,17)
  assert.match(panels(29,start),/case "\$1" in[\s\S]*Лимит не задан/)
  assert.doesNotMatch(panels(29,start),/\$2|shift 2|exit 2/)
  for(const wrong of ['$1|2','"$2|2',"'$2'|2",'6|2','$2|1','$2|3','$2|1|2'])miss(29,17,wrong,start)
  for(const arg of ['$2','"$2"','${2}','"${2}"']){
    const option=ok(29,17,arg+'|2',start)
    assert.ok(panels(29,option.state).includes('limit='+arg+'; shift 2 ;;'))
    assert.doesNotMatch(panels(29,option.state),/код [012]/)
    for(const wrong of ['1|1|2','0|0|2','0|2|1','0|1|1']){
      assert.deepEqual(miss(29,18,wrong,option.state).state,option.state)
    }
    const done=ok(29,18,'0|1|2',option.state)
    assert.deepEqual(done.state.reports,start.reports)
    const [branch,queue]=lesson(29).panels(done.state)
    assert.match(branch[1][1][1],/\*\) exit 2 ;;/)
    assert.deepEqual(queue[1],[['Лимит','6'],['5 заказов','Норма · код 0'],['6 заказов','Предупреждение · код 1'],['Незнакомый ключ','Ошибка вызова · код 2']])
  }
})

test('22, 23, 28 · заранее созданные база и группа не вынуждают начинать заново',()=>{
  const blog='sudo mariadb -e "CREATE DATABASE wordpress_db"'
  const started=miss(22,2,blog)
  const again=miss(22,10,blog,started.state)
  assert.match(again.advice,/IF NOT EXISTS/)
  ok(22,10,null,again.state)
  const [group,join]=lesson(23).steps[5].cmd.split(' && ')
  const team=miss(23,6,group)
  const exists=miss(23,6,group,team.state)
  assert.match(exists.advice,/уже есть/)
  ok(23,6,join,exists.state)
  const create='sudo mysql -e "CREATE DATABASE saad_store_restore"'
  const tables='sudo mysql saad_store_restore -e "SHOW TABLES"'
  const db=ok(28,15,create)
  const duplicate=miss(28,15,create,db.state)
  assert.match(duplicate.advice,/SHOW TABLES/)
  assert.equal(ok(28,15,tables,duplicate.state).out,'')
  miss(28,16,tables,db.state)
  const loaded=ok(28,16,null,db.state)
  miss(28,16,null,loaded.state)
  assert.match(ok(28,16,tables,loaded.state).out,/orders/)
  miss(28,17,tables,loaded.state)
})

test('25 · перезаписанный эскиз можно исправить на последнем шаге',()=>{
  const [,read]=lesson(25).steps[22].cmd.split(' && ')
  const old=miss(25,23,lesson(25).steps[15].cmd)
  const locked=miss(25,23,'chmod 600 ~/.smb-demo/designer2',old.state)
  const stale=miss(25,23,read,locked.state)
  assert.match(stale.advice,/update\.txt/)
  const repaired=miss(25,23,lesson(25).steps[17].cmd,stale.state)
  ok(25,23,read,repaired.state)
})

test('20–29 · консоль не принимает ни одну из форм, редактор не выполняет команды',()=>{
  const commands=['sudo named-checkconf -z','ip route','curl -I http://127.0.0.1:48021/',null,
    'sudo whoami','sudo testparm -s','echo $?','bash -n ~/backup.sh','bash -n ~/backup.sh','echo $?']
  for(const [i,id] of ids.entries()){
    const l=models[id]
    for(const [n,step] of l.steps.entries()){
      if(!step.form)continue
      const s=workState(l,n),no=i+20
      const rejected=miss(no,1,step.cmd,s)
      assert.ok(rejected.bad)
      assert.equal(rejected.field,undefined)
      assert.deepEqual(rejected.state,s)
      const cmd=s.machine==='blog-01'?'sudo nginx -t':s.keyRequest?l.steps[n-1].cmd:commands[i]
      for(const line of [cmd,cmd+' && '+cmd]){
        const command=miss(no,n+1,line,s)
        assert.ok(command.bad)
        assert.equal(command.out,'')
        assert.deepEqual(command.state,s)
      }
      ok(no,n+1,step.cmd,s)
    }
  }
})

test('20–29 · ввод полей после && сохраняет только уже выполненные команды',()=>{
  for(const [no,n,fields,command] of [
    [20,3,4],[21,8,9],[22,17,18,'curl -I http://127.0.0.1:48021/'],[24,11,12],[25,3,4],
    [26,4,5],[27,9,10,'systemctl is-active cron'],[28,7,6,'bash -n ~/backup.sh'],[29,4,5]
  ]){
    const l=lesson(no),step=l.steps[n-1],s=at(no,n)
    const values=no===21?'portal.game.test|закомментировать':l.steps[fields-1].cmd
    const prefix=command||step.cmd
    const first=workRun(l,n-1,s,prefix)
    assert.equal(first.bad,false,prefix)
    const rejected=miss(no,n,prefix+' && '+values+' && '+step.cmd,s)
    assert.ok(rejected.bad)
    assert.deepEqual(rejected.state,first.state)
    assert.equal(rejected.out,first.out)
    const again=miss(no,n,values,first.state)
    assert.ok(again.bad)
    assert.deepEqual(again.state,first.state)
    const done=ok(no,n,no===28?'~/backup.sh':null,again.state)
    if(fields===n+1)ok(no,fields,values,workEnter(l,n,done.state))
    if(no===20)assert.doesNotMatch(done.out,/portal/)
    if(no===22)assert.match(done.out,/404 Not Found/)
    if(no===24)assert.equal(done.state.draft,'dual')
    if(no===26)assert.match(done.out,/-ne 2/)
    if(no===27)assert.equal(done.out,'no crontab for student')
    if(no===29)assert.match(miss(29,4,l.steps[2].cmd,again.state).out,/sshd: unit not found/)
  }
})

test('20–29 · каждое поле возвращает свой ключ, отказ не меняет модель, исправление проходит',()=>{
  for(const [i,id] of ids.entries()){
    const l=models[id]
    for(const [n,step] of l.steps.entries()){
      if(!step.form)continue
      const state=workState(l,n),values=step.cmd.split('|')
      for(const [j,[key]] of step.form.entries()){
        for(const wrong of ['','???']){
          const line=values.with(j,wrong).join('|'),label=[i+20,n+1,key,line].join(' · ')
          const before=structuredClone(state)
          const rejected=l.run(state,line,true)
          assert.equal(rejected.field,key,label)
          assert.ok(rejected.error,label)
          assert.equal(rejected.patch,undefined,label)
          assert.deepEqual(state,before,label)
          const result=miss(i+20,n+1,line,state)
          assert.equal(result.field,key,label)
          assert.equal(result.advice,rejected.error,label)
          assert.deepEqual(result.state,before,label)
        }
      }
      ok(i+20,n+1,step.cmd,state)
    }
  }
})

test('20–22 · разный адрес, версия зоны и неверный узел базы ведут в нужные поля',()=>{
  const dns=lesson(20),form=dns.steps[3].cmd.split('|')
  for(const [i,value] of ['1','portal A 192.168.56.11','1','10 PTR portal.game.test'].entries()){
    const r=dns.run(at(20,4),form.with(i,value).join('|'),true)
    assert.equal(r.field,dns.steps[3].form[i][0])
  }
  const stale=miss(21,9,'testapp.local|127.0.0.1')
  assert.ok(stale.state.stale&&!stale.state.local)
  assert.match(lesson(21).steps[16].hint,/127\.0\.0\.1\/8/)
  const blog=lesson(22),setup=blog.steps[11]
  const typo=blog.run(at(22,12),setup.cmd.replace('localhost','127.0.0.1'),true)
  assert.equal(typo.field,setup.form[2][0])
  assert.match(typo.error,/localhost/)
  assert.match(typo.out,/database connection/)
})

test('21 · подсказка о сводке называет недостающий раздел и меняется после перезаписи',()=>{
  const [addr,route,ports]=lesson(21).steps[18].cmd.split(' && ')
  const partial=miss(21,19,addr+' && '+ports)
  assert.match(partial.advice,/маршрут/)
  assert.doesNotMatch(partial.advice,/sudo|ключ p|сокет/)
  const read=miss(21,19,'cat /tmp/network_summary.txt',partial.state)
  assert.match(read.advice,/маршрут/)
  const overwritten=miss(21,19,route.replace('>>','>'),read.state)
  assert.match(overwritten.advice,/заменил.*адреса.*процесс/)
  assert.doesNotMatch(overwritten.advice,/маршрут/)
  const fixed=ok(21,19,route,partial.state)
  assert.match(ok(21,20,null,fixed.state).out,/LISTEN[\s\S]*default via/)
})

test('22 · сохранённый сокет не становится действующим до reload',()=>{
  const path=s=>lesson(22).panels(s)[0][1].find(([name])=>name==='Сокет Nginx')[1]
  const edited=ok(22,6).state
  for(const s of [edited,ok(22,7,null,edited).state]){
    assert.match(path(s),/В файле .*8\.3-fpm\.sock\nВ работе .*8\.2-fpm\.sock/)
    assert.match(panels(22,s),/502 Bad Gateway/)
  }
  const live=ok(22,8).state
  assert.match(path(live),/в работе .*8\.3-fpm\.sock/)
  assert.doesNotMatch(path(live),/8\.2/)
})

test('23 · длинный вывод самого каталога допускает оба порядка ключей ls',()=>{
  const dir='/var/www/test_daymayr'
  for(const flags of ['-dl','-ld','-l -d','-d -l']){
    assert.equal(ok(23,11,'ls '+flags+' '+dir+'/').out,ok(23,11).out)
  }
  for(const bad of ['ls -l '+dir,'ls -d '+dir,'ls -dl '+dir+'/price.txt'])miss(23,11,bad)
})

test('24 · редактор открывает текущие параметры, whoami подтверждает повторный вход только после проверки sudo',()=>{
  const l=lesson(24),state=at(24,12),step=l.steps[11]
  const values=step.values(state)
  assert.deepEqual(values,['22 2222','no','3','yes','no'])
  assert.equal(l.run(state,values.join('|'),true).field,step.form[0][0])
  values[0]='2222'
  assert.equal(l.run(state,values.join('|'),true).field,step.form[3][0])
  values[3]='no'
  const draft=ok(24,12,values.join('|'),state).state
  assert.equal(draft.draft,'key')
  assert.equal(draft.running,'dual')
  assert.equal(step.values(state)[0],'22 2222')
  const who=l.steps[14].cmd+' whoami'
  miss(24,10,who)
  const repeated=ok(24,15,who)
  assert.equal(repeated.out,'secadmin')
  assert.ok(repeated.state.reconnected)
  ok(24,16,null,workEnter(l,15,repeated.state))
  miss(24,15,who.replace('2222','22'))
  miss(24,15,who.replace('daymayr_lab','daymayr_lab.pub'))
  miss(24,15,who,{...at(24,15),sudoOK:false})
})

test('25 · снятие чтения группы с 640 даёт 600 только для нужного файла',()=>{
  const [mode,read]=lesson(25).steps[22].cmd.split(' && ')
  for(const change of ['g-r','go-r','go-rwx','g=']){
    const result=ok(25,23,mode.replace('600',change)+' && '+read)
    assert.match(result.out,/версия 2/)
    assert.match(panels(25,result.state),/600 · только владелец/)
  }
  for(const change of ['g-w','o-r','u-r','go+r','g+r','644']){
    const wrong=miss(25,23,mode.replace('600',change))
    assert.ok(!wrong.state.privateFile)
    miss(25,23,read,wrong.state)
  }
  miss(25,23,'chmod g-r ~/.smb-demo/designer1')
})

test('26 · порядок tar сохраняется в обеих копиях, источники нужны по одному разу',()=>{
  const l=lesson(26),[archive,tar]=l.steps[6].cmd.split('|')
  const reversed=tar.replace('"$1" "$2"','"$2" "$1"')
  for(const args of ['"$1" "$1"','"$2" "$2"','"$2" "$3"','"$1" "$2" "$1"']){
    const bad=archive+'|'+tar.replace('"$1" "$2"',args)
    assert.equal(l.run(at(26,7),bad,true).field,l.steps[6].form[1][0])
    assert.equal(miss(26,7,bad).state.packed,false)
  }
  const edited=ok(26,7,archive+'|'+reversed).state
  assert.ok(miss(26,8,'cat ~/backup.sh',edited).out.includes(reversed))
  const checked=ok(26,8,null,edited).state
  const packed=ok(26,12,'~/backup.sh ./projects images backups',checked).state
  assert.match(ok(26,13,null,packed).out,/^images\/[\s\S]*\.\/projects\/index.html/)
  const saved=ok(26,14,null,packed).state
  const promo=ok(26,15,null,saved).state
  assert.match(ok(26,16,null,promo).out,/^covers\/[\s\S]*promo\/sale.html/)
  assert.deepEqual(promo.copies.backups,packed.copies.backups)
  const swapped=ok(26,15,'~/backup26.sh covers promo reserve',saved)
  assert.match(ok(26,16,null,swapped.state).out,/^promo\/[\s\S]*covers\/coat.jpg/)
  miss(26,15,'~/backup26.sh promo promo reserve',saved)
  miss(26,15,'~/backup26.sh promo covers backups',saved)
})

test('27 · редактор сохраняет прежнюю команду с интерпретатором и раздельные поля времени',()=>{
  const l=lesson(27),step=l.steps[10]
  for(const command of ['/home/student/backup.sh','/bin/bash /home/student/backup.sh','/usr/bin/bash /home/student/backup.sh']){
    const state=workEnter(l,10,ok(27,10,'00 03 * * *|'+command).state)
    const values=step.values(state)
    assert.deepEqual(values,['00 03 * * *',command])
    assert.equal(l.run(state,values.join('|'),true).field,step.form[0][0])
    values[0]='15 4 * * *'
    const changed=ok(27,11,values.join('|'),state)
    assert.equal(ok(27,12,null,changed.state).out,'15 4 * * * '+command)
    assert.equal(step.values(state)[0],'00 03 * * *')
  }
})

test('27 · список и извлечение из ночного архива одинаково разрешают дату стенда',()=>{
  const path='/opt/backups/daymayr_blog_backup_'
  for(const date of ['$(date +%F)','$(date +%Y-%m-%d)']){
    const file=path+date+'.tar.gz'
    assert.match(ok(27,8,'tar -tf '+file).out,/app\.js/)
    const listed=miss(27,15,'tar -tf '+file)
    assert.match(listed.out,/app\.js/)
    const command='tar -xzf '+file+' -C ~/restore-blog ./app.js'
    const fresh=ok(27,15,command,listed.state)
    assert.equal(fresh.state.restored,'2026-12-30')
    ok(27,16,null,fresh.state)
    miss(27,15,command.replace('~/restore-blog','/var/www/daymayr-blog'))
    miss(27,15,command.replace('./app.js','./config.php'))
  }
})

test('28 · в форме меняется только ключ дампа, в панели видна полная команда',()=>{
  const l=lesson(28),step=l.steps[5]
  const state=at(28,6)
  assert.ok(state.siteOnly&&state.preview)
  assert.deepEqual(step.values,['--no-data','/var/www/saad_store','saad_store-backup-*.tar.gz'])
  assert.equal(miss(28,6,step.values.join('|'),state).field,'field0')
  const repaired=step.values.with(0,'--single-transaction')
  assert.deepEqual(ok(28,6,repaired.join('|'),state).state,ok(28,6).state)
  for(const [field,value] of [[1,''],[1,'/var/www'],[1,'/var/www/daymayr-blog'],[2,''],[2,'*.tar.gz'],[2,'saad_store-backup-2026-12-18.tar.gz']]){
    const invalid=miss(28,6,repaired.with(field,value).join('|'),state)
    assert.equal(invalid.field,step.form[field][0])
    assert.deepEqual(invalid.state,state)
  }
  assert.equal(step.cmd.split('|')[0],'--single-transaction')
  for(const option of ['--no-data','--single-transaction --no-data','mysqldump --single-transaction other_db']){
    const bad=step.cmd.split('|').with(0,option).join('|')
    assert.equal(l.run(at(28,6),bad,true).field,step.form[0][0])
    assert.equal(miss(28,6,bad).state.configured,false)
  }
  assert.match(panels(28,ok(28,6).state),/mysqldump --single-transaction saad_store_db/)
})

test('29 · единица от cat получает пояснение об источнике статуса и не заменяет проверку замера',()=>{
  const absent=miss(29,8,'cat '+evening)
  const wrong=miss(29,8,'echo $?',absent.state)
  assert.equal(wrong.out,'1')
  assert.match(wrong.advice,/код команды cat/)
  assert.match(miss(29,8,'echo $?',wrong.state).advice,/echo/)
  const repeat=miss(29,8,monitor+' --mem 1 --disk 1',wrong.state)
  assert.equal(ok(29,8,'echo "$?"',repeat.state).out,'1')
})

test('№24 · проверка и применение одной строкой учитывают обе цели для последнего сохранения',()=>{
  const model=lesson(24)
  for(const n of [7,13,20]){
    const check=model.steps[n-1].cmd,apply=model.steps[n].cmd
    const combined=enter(24,n,check+' && '+apply,true)
    assert.equal(combined.next,n+1)
    assert.equal(model.steps[n].pass(combined.state,''),true)
    const only=enter(24,n,check,true)
    assert.equal(only.next,undefined)
    assert.equal(model.steps[n].pass(only.state,''),false)
    const negative=enter(24,n,n===20?apply:check.split(' && ')[0]+' && '+apply,false)
    assert.equal(negative.next,undefined)
    assert.equal(model.steps[n].pass(negative.state,''),false)
  }
})
