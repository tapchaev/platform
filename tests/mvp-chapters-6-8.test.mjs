// Строки исполняет только учебная модель. Сеть и оболочка не используются.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workState,workEnter} from '../school/workshops/engine.mjs'
import {first} from '../school/recall-first.mjs'
import {changes,createChecker} from '../school/recall.mjs'

const ids=chapters.flatMap(c=>c.ids)
const models={...workshops[6](),...workshops[7](),...workshops[8]()}
const lesson=no=>models[ids[no-1]]
const cmd=(no,n)=>lesson(no).steps[n-1].cmd
const run=(no,n,line,s=workState(lesson(no),n-1))=>workRun(lesson(no),n-1,s,line??cmd(no,n))
const resume=r=>JSON.parse(JSON.stringify(r.state))

test('№20 · ключи запросов различают регистр, полные имена и типы записей допускают разные варианты',()=>{
  const dns='192.168.56.53'
  const wrong=run(20,11,'dig @'+dns+' -X 192.168.56.10')
  assert.ok(!wrong.passed&&wrong.bad)
  assert.ok(!run(20,11,'host -t A 192.168.56.10 '+dns).passed)
  for(const query of ['dig -t A @'+dns+' GAME1.GAME.TEST. +tcp','host -T -t A game1.game.test '+dns]){
    const result=run(20,15,query)
    assert.ok(result.passed,query)
    assert.match(result.out,/192\.168\.56\.21/)
  }
  assert.ok(!run(20,15,'host -t A game1.game.test '+dns).passed)
  assert.ok(!run(20,15,'host -T -t A game1.game.test 192.168.56.10').passed)
})

test('№21 и №24 · ss принимает раздельные ключи, в отчёте по-прежнему нужны процессы',()=>{
  const short=run(21,15,'ss -lntp')
  assert.ok(!short.passed)
  assert.match(short.advice,/sudo/)
  const hidden=run(21,15,'sudo ss -t -ln')
  assert.ok(!hidden.passed)
  assert.match(hidden.advice,/-p/)
  for(const no of [21,24]){
    const n=no===21?15:9
    for(const flags of ['-t -l -n -p','-ln -tp','-ntlp']){
      const result=run(no,n,'sudo ss '+flags)
      assert.ok(result.passed)
      assert.match(result.out,/users:/)
    }
    for(const flags of ['-l -n -p','-nt -p','-t -l','-n -l tp'])assert.ok(!run(no,n,'sudo ss '+flags).passed)
  }
  const both=run(21,10,'getent hosts portal.game.test && curl -sSI http://portal.game.test/')
  assert.equal(both.next,11)
  assert.match(both.out,/192\.168\.56\.10[\s\S]*HTTP\/1\.1 200/)
  assert.ok(!run(21,10,'curl --head http://portal.game.test/').passed)
})

test('№22 · проверка гостя принимает флаги curl после адреса и не путает -i с -I',()=>{
  const url="'http://127.0.0.1:48021/?p=81'"
  for(const flags of ['-sSi','--include --silent','-4 -i']){
    const result=run(22,17,'curl '+url+' '+flags)
    assert.ok(result.passed)
    assert.match(result.out,/404 Not Found[\s\S]*Страница не найдена/)
  }
  for(const tail of ['-I','-sS','-i --head','-4 -i '+url])assert.ok(!run(22,17,'curl '+url+' '+tail).passed)
})

test('№23 · после досрочного включения можно прочесть фактический статус и пройти до конца',()=>{
  const active=run(23,1,'sudo ufw allow 22/tcp && sudo ufw enable')
  assert.ok(!active.passed&&active.state.active)
  for(const command of ['sudo ufw status','sudo ufw status verbose']){
    const status=run(23,1,command,resume(active))
    assert.ok(status.passed)
    assert.match(status.out,/Status: active/)
    assert.doesNotMatch(status.out,/inactive/)
    assert.ok(!run(23,1,'sudo ufw show added',resume(active)).passed)
    let s=status.state
    for(let i=1;i<lesson(23).steps.length;i++){
      const r=run(23,i+1,null,workEnter(lesson(23),i,s))
      assert.ok(r.passed,cmd(23,i+1))
      s=r.state
    }
  }
  assert.ok(run(23,13,'sudo ufw allow ssh/tcp').passed)
  assert.ok(!run(23,13,'sudo ufw allow ssh/udp').passed)
  assert.ok(run(24,17,'sudo /usr/sbin/ufw status verbose').passed)
})

test('№23 · ошибка создания и постороннее чтение не подтверждают существующую учётку или группу',()=>{
  for(const [n,user] of [[2,'test_admin'],[4,'test_dev']]){
    const early=run(23,n,cmd(23,n)+' && опечатка')
    assert.ok(!early.passed)
    const duplicate=run(23,n,null,resume(early))
    assert.ok(!duplicate.passed&&duplicate.bad)
    assert.match(duplicate.advice,/id|groups/)
    assert.ok(!run(23,n,'sudo ufw status',duplicate.state).passed)
    assert.ok(run(23,n,'id '+user,duplicate.state).passed)
  }
  const team=run(23,5,cmd(23,6))
  assert.ok(!team.passed&&team.state.member)
  const member=run(23,5,'groups test_dev',resume(team))
  assert.ok(member.passed)
  assert.match(member.out,/test_webapp/)
  assert.equal(member.next,7)
  const duplicate=run(23,6,null,resume(team))
  assert.ok(!duplicate.passed&&duplicate.bad)
  assert.ok(!run(23,6,'sudo ufw status',duplicate.state).passed)
  assert.ok(run(23,6,'id -Gn test_dev',duplicate.state).passed)
})

test('№25 · второй дизайнер не может создать исходник вместо первого в упражнении на чужой файл',()=>{
  const early=run(25,16,cmd(25,16).replace('designer1','designer2'))
  assert.ok(!early.passed&&!early.state.files.design)
  assert.match(early.advice,/designer1/)
  const firstFile=run(25,16,null,resume(early))
  const listed=run(25,17,null,workEnter(lesson(25),16,firstFile.state))
  assert.match(listed.out,/designer1 designers/)
  const revised=run(25,18,null,workEnter(lesson(25),17,listed.state))
  assert.equal(revised.state.files.design.author,'designer1')
  assert.equal(revised.state.files.design.by,'designer2')
  assert.ok(run(25,19,null,revised.state).passed)
})

test('№26 · порядок флагов tar и оба фактических источника сохраняются в скрипте',()=>{
  for(const mode of ['-cvzf','-vczf','-vzcf','-zvcf']){
    const source=cmd(26,7).replace('-czf',mode)
    const saved=run(26,7,source)
    assert.ok(saved.passed,source)
    assert.ok(run(26,8,'cat ~/backup.sh',saved.state).out.includes(mode))
    assert.ok(!run(26,7,source.replace('"$2"','"$1"')).passed)
  }
  assert.ok(!run(26,7,cmd(26,7).replace('-czf','-cfz')).passed)
})

test('№26 и №29 · после промежуточного действия видно, какой запуск надо повторить перед чтением кода',()=>{
  for(const [no,n,replay,expected] of [[26,10,/projects images/,1],[29,8,/--disk 1.*--mem 1/,1],[29,10,/--dsk 1/,2]]){
    const changed=run(no,n,'clear')
    const stale=run(no,n,'echo $?',resume(changed))
    assert.ok(!stale.passed)
    assert.match(stale.advice,/clear/)
    assert.match(stale.advice,replay)
    const again=run(no,n,cmd(no,n-1),stale.state)
    assert.ok(!again.passed)
    assert.match(again.advice,/запуск повторён/)
    const result=run(no,n,'echo "$?"',again.state)
    assert.ok(result.passed)
    assert.equal(result.out,String(expected))
  }
})

test('№27–28 · команду после записи архива оборвала ошибка, подтвердить результат можно без перезаписи',()=>{
  for(const [no,unrelated] of [[27,'cat ~/backup.sh'],[28,'bash -n ~/backup.sh']]){
    const interrupted=run(no,7,cmd(no,7)+' && опечатка')
    assert.ok(!interrupted.passed)
    const extra=run(no,7,unrelated,resume(interrupted))
    assert.ok(!extra.passed)
    const repeat=run(no,7,null,extra.state)
    assert.ok(!repeat.passed&&repeat.bad)
    assert.match(repeat.advice,/tar/)
    const proof=run(no,7,cmd(no,no===27?8:9),repeat.state)
    assert.ok(proof.passed)
    if(no===27)assert.equal(proof.next,8)
    if(no===28)assert.ok(run(no,8,null,proof.state).passed)
  }
})

test('№28 · только действительная таблица примерок подтверждает создание после оборванной строки',()=>{
  const make=cmd(28,18),show='sudo mysql fitting_demo -e "SHOW TABLES"'
  assert.ok(!run(28,18,show).passed)
  const interrupted=run(28,18,make+' && опечатка')
  assert.ok(!interrupted.passed&&interrupted.state.slots)
  const duplicate=run(28,18,make,resume(interrupted))
  assert.ok(!duplicate.passed)
  assert.match(duplicate.advice,/SHOW TABLES/)
  assert.ok(!run(28,18,'sudo mysql saad_store_db -e "SHOW TABLES"',duplicate.state).passed)
  const verified=run(28,18,show,duplicate.state)
  assert.ok(verified.passed)
  assert.match(verified.out,/slots/)
  assert.ok(run(28,19,null,verified.state).passed)
  assert.ok(!run(28,18,make.replace('slots','SLOTS')).passed)
  assert.ok(!run(28,15,cmd(28,15).replace('saad_store_restore','SAAD_STORE_RESTORE')).passed)
  assert.ok(!run(28,17,cmd(28,17).replace('orders','ORDERS')).passed)
})

test('№20, 24, 27, 28 · верные формы из разбора доступны в самопроверке',()=>{
  const begin=createChecker(Object.fromEntries(Object.entries(first).map(([id,t])=>[1000+Number(id),t])))
  const end=createChecker(changes)
  for(const [no,part,line,wrong] of [
    [20,1,'sudo service named reload','sudo service named restart'],
    [20,2,'host -t A git.office.local 10.0.1.10','host -t PTR git.office.local 10.0.1.10'],
    [24,1,'sudo /usr/sbin/ufw allow 2222/tcp','sudo /usr/sbin/ufw allow 2222/udp'],
    [27,1,'0 2 * * * /usr/bin/bash /home/student/backup.sh','0 2 * * * /usr/bin/bash /home/student/backup26.sh'],
    [28,1,'tar -cvzf /tmp/site.tar.gz /var/www/istore','tar -cvzf /tmp/site.tar.gz /var/www/blog']
  ]){
    const id=ids[no-1],check=s=>part===1?begin(1000+id,s):end(id,s)
    assert.ok(check(line).ok,line)
    assert.ok(!check(wrong).ok,wrong)
  }
})

test('№20 и №22 · ответ DNS или HTTP с ошибкой не означает, что dig или curl прервали &&',()=>{
  for(const [no,n,line] of [[20,1,'dig @192.168.56.53 portal.game.test'],[22,1,cmd(22,1)],[22,14,cmd(22,14)],[22,17,cmd(22,17)]]){
    const read=run(no,n,line)
    assert.ok(read.passed&&!read.bad,line)
    assert.match(read.out,/NXDOMAIN|404 Not Found|502 Bad Gateway/)
    const typo=run(no,n,line+' && опечатка')
    assert.ok(!typo.passed&&typo.bad)
    assert.match(typo.advice,/раскладку/)
  }
  const nslookup=run(20,1,cmd(20,1)+' && опечатка')
  assert.ok(nslookup.passed&&nslookup.bad)
})

test('№27 · обе версии можно перечислить в другом порядке, права относятся к своему файлу',()=>{
  const edited=run(27,2,'chmod 700 backup.sh')
  const result=run(27,1,'ls -l backup.sh ./backup26.sh',edited.state)
  assert.ok(result.passed)
  assert.match(result.out,/-rwx------ .* backup\.sh/m)
  assert.match(result.out,/-rwxr--r-- .* \.\/backup26\.sh/m)
  assert.ok(!run(27,1,'ls -l backup.sh backup.sh').passed)
})

test('№29 · кавычки вокруг целого значения сохраняют один аргумент монитора',()=>{
  const monitor='~/istore/server_monitor.sh'
  const warning=run(29,7,monitor+' --disk "1" --mem \'1\'')
  assert.ok(warning.passed)
  assert.equal(warning.state.code,1)
  assert.ok(run(29,11,monitor+' --output "/tmp/my_report.txt"').passed)
  for(const args of ['--disk "1 --mem 1"','--disk "1 " --mem 1','--disk "1 1" --mem 1','--disk "1" --mem 2'])
    assert.ok(!run(29,7,monitor+' '+args).passed)
})
