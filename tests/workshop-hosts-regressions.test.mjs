// Проверяем только учебные модели. Все строки передаются в workRun.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {chapter06} from '../school/workshops/06.mjs'
import {chapter07} from '../school/workshops/07.mjs'
import {chapter08} from '../school/workshops/08.mjs'
import {workEnter,workRun,workState} from '../school/workshops/engine.mjs'

const models={...chapter06(),...chapter07(),...chapter08()}
const order=chapters.flatMap(c=>c.ids)
const lesson=no=>models[order[no-1]]
const at=(no,n)=>workState(lesson(no),n-1)
const step=(no,n)=>lesson(no).steps[n-1]
const run=(no,n,cmd,s=at(no,n))=>workRun(lesson(no),n-1,s,cmd)

for(const [no,n,reload] of [
  [20,7,'sudo rndc reload'],
  [20,13,'sudo systemctl reload bind9'],
  [22,7,'sudo systemctl reload nginx']
])test(no+' · проверка на шаге '+n+' и применение той же версии в одной строке',()=>{
  const current=at(no,n),check=step(no,n).cmd
  const early=run(no,n,reload,current)
  assert.equal(early.passed,false)
  assert.deepEqual(early.state,current)
  const checked=run(no,n,check,current)
  assert.equal(checked.passed,true)
  assert.equal(checked.next,undefined)
  const combined=run(no,n,check+' && '+reload,current)
  assert.equal(combined.passed,true)
  assert.equal(combined.next,n+1) // Индекс следующего шага с нуля.
  const next=workEnter(lesson(no),combined.next,combined.state)
  assert.deepEqual(next,at(no,n+2))
  assert.equal(run(no,n+2,step(no,n+2).cmd,next).passed,true)
  const failed=run(no,n,check+' && '+reload.replace('sudo ',''))
  assert.equal(failed.passed,false)
  assert.equal(failed.next,undefined)
  assert.deepEqual(failed.state,checked.state)
})

test('20 и 22 · новая правка отменяет проверку предыдущей версии',()=>{
  const dns=run(20,13,step(20,13).cmd).state
  const edited=run(20,12,'5|game1 A 192.168.56.21|8|21 PTR game1.game.test.',dns)
  assert.equal(edited.passed,true)
  const partial=run(20,13,step(20,5).cmd+' && '+step(20,6).cmd,edited.state)
  assert.equal(partial.passed,false)
  const early=run(20,13,step(20,14).cmd,partial.state)
  assert.equal(early.passed,false)
  assert.deepEqual(early.state.live,dns.live)
  const done=run(20,13,step(20,7).cmd+' && '+step(20,14).cmd,early.state)
  assert.equal(done.next,14)
  assert.deepEqual(done.state.live,edited.state.disk)

  const old=run(22,5,'sudo nginx -t && '+step(22,5).cmd).state
  assert.equal(old.tested,true)
  const fixed=run(22,6,step(22,6).cmd,old)
  assert.equal(fixed.passed,true)
  assert.equal(fixed.state.tested,false)
  assert.equal(run(22,7,step(22,8).cmd,fixed.state).passed,false)
})

test('21 · комментарий остаётся в hosts, но больше не участвует в разрешении имени',()=>{
  for(const action of ['закомментировать','#','удалить']){
    const edit=run(21,9,'portal.game.test|'+action)
    assert.equal(edit.passed,true)
    const file=run(21,10,'cat /etc/hosts',edit.state)
    assert.equal(file.out,edit.out)
    assert.match(file.out,/^127\.0\.0\.1 localhost/)
    const comment='# 192.168.56.9 portal.game.test'
    assert.equal(file.out.includes(comment),action!=='удалить')
    assert.match(run(21,10,'getent hosts portal.game.test',file.state).out,/^192\.168\.56\.10 /)
    const local=run(21,17,'testapp.local|127.0.0.1',edit.state)
    const updated=run(21,18,'cat /etc/hosts',local.state)
    assert.equal(updated.out.includes(comment),action!=='удалить')
    assert.match(updated.out,/127\.0\.0\.1 testapp\.local/)
  }
})

test('22 · три разных службы можно проверить частями, в том числе после возврата',()=>{
  const ask='systemctl is-active '
  const twice=run(22,2,ask+'nginx nginx.service')
  assert.equal(twice.passed,false)
  const pair=run(22,2,ask+'php8.3-fpm',twice.state)
  assert.equal(pair.passed,false)
  assert.match(pair.advice,/mariadb/)
  const bad=run(22,2,ask+'php8.2-fpm',pair.state)
  assert.deepEqual(bad.state,pair.state)
  assert.equal(run(22,2,ask+'mariadb.service',JSON.parse(JSON.stringify(bad.state))).passed,true)
  const chain=run(22,2,ask+'mariadb && '+ask+'nginx && '+ask+'php8.3-fpm')
  assert.equal(chain.out,'active\nactive\nactive')
  assert.equal(chain.passed,true)
})

test('22 · редактор показывает содержимое файла, исправляется один сокет',()=>{
  const s=at(22,6),editor=step(22,6)
  const values=editor.values(s)
  assert.deepEqual(values,['/var/www/html','index.php index.html','unix:/run/php/php8.2-fpm.sock'])
  assert.equal(run(22,6,values.join('|'),s).field,editor.form[2][0])
  const fixed=run(22,6,values.with(2,'unix:/run/php/php8.3-fpm.sock').join('|'),s)
  assert.equal(fixed.passed,true)
  assert.equal(fixed.state.live,false)
  assert.match(run(22,7,'cat /etc/nginx/sites-available/default',fixed.state).out,/index index\.php index\.html;/)
  assert.equal(editor.values(s)[2],values[2])
})

test('26 · подсказка отличает повтор номера источника от ошибки скобок',()=>{
  const t=step(26,5),fields=t.cmd.split('|')
  for(const i of [1,2]){
    const wrong=run(26,5,fields.with(i,fields[3-i]).join('|'))
    assert.equal(wrong.field,t.form[i][0])
    assert.ok(wrong.advice.includes('$'+i))
    assert.ok(wrong.advice.includes('$'+(3-i)))
    assert.equal(run(26,5,t.cmd,wrong.state).passed,true)
  }
})

for(const [no,n,date] of [[26,13,'29'],[26,16,'29'],[27,8,'29'],[27,15,'30'],[28,2,'28'],[28,3,'28'],[28,9,'29'],[28,10,'29'],[28,12,'29']]){
  test(no+' · путь к архиву на шаге '+n+' допускает кавычки без подмены имени',()=>{
    const cmd=step(no,n).cmd,file=cmd.split(' ')[2]
    const reference=run(no,n,cmd)
    assert.equal(reference.passed,true)
    for(const quote of ['"',"'"]){
      const literal=run(no,n,cmd.replace(file,quote+file+quote))
      assert.deepEqual(literal,reference)
    }
    const dynamic=file.replace('2026-12-'+date,'$(date +%F)')
    if(date!=='28')assert.deepEqual(run(no,n,cmd.replace(file,'"'+dynamic+'"')),reference)
    assert.equal(run(no,n,cmd.replace(file,"'"+dynamic+"'")).passed,false)
    assert.equal(run(no,n,cmd.replace(file,'"'+file+' extra"')).passed,false)
  })
}

test('26 и 28 · кавычки вокруг тильды не дают доступ к домашнему каталогу',()=>{
  const relative='reserve/backup_2026-12-29.tar.gz'
  const list='tar -tzf '
  assert.equal(run(26,16,list+'"/home/student/saad_store_backups/'+relative+'"').passed,true)
  assert.equal(run(26,16,list+'"~/saad_store_backups/'+relative+'"').passed,false)
  assert.equal(run(26,16,list+'~/saad_store_backups/"'+relative+'"').passed,true)
  const create='tar -czf ~/site.tar.gz -C /var/www/ saad_store/'
  assert.equal(run(28,4,create).passed,true)
  assert.equal(run(28,4,create.replace('~/site.tar.gz','"~/site.tar.gz"')).passed,false)
  assert.equal(run(28,4,create.replace('~/site.tar.gz','"/home/student/site.tar.gz"')).passed,true)
  const extract=step(28,12).cmd
  assert.equal(run(28,12,extract.replace('~/restore','"~/restore"')).passed,false)
  assert.equal(run(28,12,extract.replace('~/restore','"/var/www"')).passed,false)
})

test('27 · неподдерживаемый формат даты не выдаёт ошибку одинарных кавычек',()=>{
  const cmd=step(27,8).cmd.replace('2026-12-29','$(date +%D)')
  const result=run(27,8,cmd)
  assert.equal(result.passed,false)
  assert.doesNotMatch(result.advice,/одинарных кавычках/i)
  assert.match(result.advice,/%F/)
})

test('Редактор · имя директивы вместе со значением остаётся ошибкой первого поля',()=>{
  for(const [no,n,wrong] of [[20,4,'serial 2'],[22,6,'root /var/www/html'],[24,6,'Port 22 2222'],[25,5,'path = /srv/samba/design'],[27,6,'site = /var/www/daymayr-blog']]){
    const form=step(no,n),s=at(no,n)
    const result=run(no,n,form.cmd.split('|').with(0,wrong).join('|'),s)
    assert.equal(result.field,form.form[0][0],no+'.'+n)
    assert.deepEqual(result.state,s)
  }
})

for(const [no,n,line] of [
  [20,3,'cat /etc/bind/zones/db.game.test | grep SOA'],
  [21,7,'cat /etc/hosts | grep portal'],
  [21,16,'ip route | grep default'],
  [22,3,'cat /etc/nginx/sites-available/default | grep fastcgi_pass'],
  [24,9,'sudo ss -tlnp | grep 2222'],
  [25,7,'testparm -s | grep design'],
  [25,7,'testparm | grep design'],
  [26,4,'cat ~/backup.sh | grep tar'],
  [27,12,'crontab -l | grep backup.sh'],
  [28,9,step(28,9).cmd+' | grep orders.sql'],
  [29,14,'cat /tmp/evening.txt | grep Память']
])test(no+' · шаг '+n+' · конвейер не попадает в редактор · '+line,()=>{
  for(const cmd of [line,line.replace(' | ','|')]){
    const s=at(no,n),result=run(no,n,cmd,s)
    assert.equal(result.passed,false)
    assert.equal(result.bad,true)
    assert.equal(result.field,undefined)
    assert.match(result.advice,/конвейер|тренажёр/i)
    if(no===25)assert.match(result.advice,/testparm -s/)
    assert.deepEqual(result.state,s)
    assert.equal(run(no,n,step(no,n).cmd,result.state).passed,true)
  }
})
