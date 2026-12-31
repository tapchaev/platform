// Строки команд попадают только в модели. Ни процессов, ни настоящих дисков.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter09} from '../school/workshops/09.mjs'
import {chapter10} from '../school/workshops/10.mjs'
import {chapter11} from '../school/workshops/11.mjs'
import {workEnter,workRun,workState} from '../school/workshops/engine.mjs'

const models={...chapter09(),...chapter10(),...chapter11()}
const ids=[44,18,19,40,38,32,34,33,13,22,25,46]
const lesson=no=>models[ids[no-30]]
const before=(no,n)=>workState(lesson(no),n-1)
const step=(no,n)=>lesson(no).steps[n-1]
const board=(no,s)=>lesson(no).panels(s).flatMap(([,rows])=>rows.map(([k,v])=>k+' '+v)).join('\n')
function attempt(ok,no,n,line=step(no,n).cmd,s=before(no,n)){
  const old=JSON.stringify(s)
  const r=workRun(lesson(no),n-1,s,line)
  const label=no+'.'+n+' '+line+' '+r.advice
  assert.equal(!!r.passed,ok,label)
  if(!ok)assert.ok(r.advice,label)
  assert.equal(JSON.stringify(s),old,label)
  return r
}
const yes=(...args)=>attempt(true,...args)
const no=(...args)=>attempt(false,...args)
function blocked(num,n,line,reason,s=before(num,n)){
  const r=no(num,n,line,s)
  assert.deepEqual(r.state,s,line)
  if(reason)assert.match(r.advice,reason)
  return r
}
function wrongField(num,n,key,value,reason){
  const {form,cmd}=step(num,n)
  const index=form.findIndex(([id])=>id===key)
  assert.notEqual(index,-1,key)
  const fields=cmd.split('|')
  fields[index]=value
  const line=fields.join('|')
  const r=blocked(num,n,line,reason)
  assert.equal(r.field,key,num+'.'+n+' '+line)
}

for(let num=30;num<=41;num++)test('№'+num+' · проход по одной команде, восстановление и границы урока',()=>{
  const l=lesson(num)
  assert.ok(l.steps.filter(t=>t.help==='show').length*2<l.steps.length)
  assert.ok(l.steps.filter(t=>t.help==='alone').length>=2)
  assert.equal(l.steps.at(-1).help,'alone')
  let s=l.start
  for(const [i,t] of l.steps.entries()){
    const n=i+1
    s=workEnter(l,i,s)
    assert.deepEqual(s,before(num,n))
    assert.ok(!t.pass(s,''),t.name)
    assert.ok(t.text.length<=215&&t.text.length,t.name)
    assert.ok(t.help==='show'?t.parts?.length:t.hint,t.name)
    if(t.form)assert.equal(t.cmd.split('|').length,t.form.length)
    const lines=t.form?[t.cmd]:t.cmd.split(' && ')
    const joint=yes(num,n,t.cmd,s)
    blocked(num,n,'не та команда && '+t.cmd,null,s)
    for(const [j,line] of lines.entries()){
      assert.ok(line.length<=160,line)
      s=attempt(j===lines.length-1,num,n,line,s).state
      const panels=l.panels(s)
      assert.equal(panels.length,2)
      for(const [,rows] of panels){
        assert.ok(rows.length>=2&&rows.length<=5)
        for(const [,v] of rows){
          assert.equal(typeof v,'string')
          assert.doesNotMatch(v,/undefined|\[object Object\]/)
        }
      }
    }
    assert.deepEqual(joint.state,s,t.name)
  }
  assert.deepEqual(s,workState(l,l.steps.length))
})

test('Терминал не применяет поля редактора напрямую или после && при том же состоянии',()=>{
  let forms=0
  for(let num=30;num<=41;num++)for(const [i,t] of lesson(num).steps.entries()){
    if(!t.form)continue
    forms++
    let prev=i
    while(step(num,prev).form)prev--
    const ready=before(num,i+1)
    // Даже при уже открытом диалоге источник ввода определяет текущий шаг.
    const rejected=blocked(num,prev,t.cmd,null,ready)
    assert.ok(rejected.bad)
    assert.equal(rejected.out,'')
    assert.ok(blocked(num,prev,t.cmd).bad)
    // Для && нужна успешная команда оболочки. В fdisk управление уже у редактора,
    // а статус неисправной службы на 30.9 остановил бы цепочку на первом вводе.
    const shell=num===35?2:num===41&&prev===5?4:prev
    const prefix=num===30&&prev===9?'systemctl status ssh':step(num,shell).cmd
    const only=workRun(lesson(num),shell-1,before(num,shell),prefix)
    assert.equal(only.bad,false)
    const joined=no(num,shell,prefix+' && '+t.cmd)
    assert.ok(joined.bad)
    assert.deepEqual(joined.state,only.state,num+'.'+(i+1))
    assert.equal(joined.out,only.out)
    yes(num,i+1,t.cmd,JSON.parse(JSON.stringify(ready)))
  }
  assert.equal(forms,14)
})

test('Редактор не исполняет введённые в поле команды терминала',()=>{
  for(const [num,n,line] of [
    [30,10,'sleep 600 &'],[30,15,'sudo systemctl daemon-reload'],[30,17,'sudo crontab -l'],
    [32,5,'ionice -c 3 ~/backup_full.sh &'],[34,16,'sudo apt install git'],
    [35,5,'q'],[35,6,'q'],[36,6,'lsblk -f'],[36,13,'sudo mkdir -p /var/log/apache2'],
    [38,6,'cat /etc/fstab'],[38,9,'sudo mkdir -p /data'],
    [39,10,'echo DAYMAYR-39 | sudo tee /srv/backup/order.txt'],[41,6,'q'],[41,13,'sudo systemctl daemon-reload']
  ]){
    const r=blocked(num,n,line)
    assert.ok(r.bad,num+'.'+n)
    assert.equal(r.out,'')
    yes(num,n,undefined,r.state)
  }
})

test('Командные конвейеры и вертикальная черта в шаблоне grep остаются доступны',()=>{
  yes(30,1,'ps aux --sort=-pmem | head -6')
  yes(33,15,'sudo ldconfig && ldconfig -p | grep -F libmissing')
  yes(34,19,"grep -E '^(nginx|tree)' ~/installed_packages.txt")
  yes(36,10,'df --human-readable | grep /dev/sdb1')
  yes(38,3,'journalctl -b | grep -i failed')
  for(const [num,n] of [[33,9],[38,12],[39,8],[39,12],[40,13],[41,11]]){
    assert.match(step(num,n).cmd,/\| sudo tee /)
    yes(num,n)
  }
})

test('36, 38, 39 и 41 · ответы редактора не редактируют fstab из терминала',()=>{
  for(const [num,n] of [[36,6],[36,13],[38,6],[38,9],[39,10],[41,13]]){
    const value=step(num,n).cmd
    const initial=num===36&&n===13?no(num,n-1,'sudo mkdir -p /var/log/apache2').state:before(num,n-1)
    assert.ok(blocked(num,n-1,value,null,initial).bad)
    const previous=yes(num,n-1,undefined,initial)
    const ready=workEnter(lesson(num),n-1,previous.state)
    const saved=yes(num,n,value,JSON.parse(JSON.stringify(ready)))
    const after=workEnter(lesson(num),n,saved.state)
    assert.ok(blocked(num,n+1,value,null,after).bad)
    yes(num,n+1,undefined,after)
  }
})

test('36, 39 и 41 · ошибка fstab указывает на источник, папку с типом или опции',()=>{
  const root=yes(36,5).out.split(' ')[0]
  for(const [num,n] of [[36,13],[39,10],[41,13]]){
    wrongField(num,n,'source',root,/UUID/)
    wrongField(num,n,'target','/tmp ext4',/папк/i)
    wrongField(num,n,'target',step(num,n).cmd.split('|')[1].split(' ')[0],/тип/i)
    wrongField(num,n,'flags','defaults,nofail 1 2',/dump/)
    wrongField(num,n,'flags','defaults, nofail 0 2',/nofail/)
  }
})

test('35 и 41 · поля разметки нельзя отправить из приглашения fdisk вместо действия',()=>{
  for(const [num,n] of [[35,5],[41,6]]){
    const initial=yes(num,n-1).state
    blocked(num,n-1,step(num,n).cmd,null,initial)
    const saved=yes(num,n,undefined,workEnter(lesson(num),n-1,initial))
    assert.ok(saved.state.edit)
    blocked(num,7,step(num,6).cmd)
  }
})

test('35 и 41 · неверное действие или сектор указывает на конкретное поле fdisk',()=>{
  for(const [key,value] of [['label','o'],['new','p'],['number','2'],['first','2049'],['last','+200M'],['print','w']])
    wrongField(41,6,key,value,key==='last'?/последн.*сектор.*Enter/i:undefined)
  for(const [key,value] of [['action','g'],['number','2'],['start','0'],['end','+5G']])wrongField(35,5,key,value)
  wrongField(35,6,'end','+3G')
})

test('30, 32, 34, 36 и 38 · неверное значение возвращает ключ из формы',()=>{
  for(const args of [
    [30,10,'field0','simple'],[30,10,'field1','/old/heartbeat.sh'],
    [30,15,'field0','5 * * * *'],[30,15,'field1','server_check.sh'],
    [30,17,'field0','11:55'],[30,17,'field1','да'],
    [32,5,'field0','0 22 * * *'],[32,5,'field1','/usr/bin/nice'],
    [34,16,'choice','No'],[36,6,'type','ext44'],[36,6,'type','xfs'],
    [38,6,'uuid','UUID=00000000-0000-0000-0000-000000000000'],[38,6,'uuid','UUID=bad'],
    [38,9,'opts','defualts,loop,nofail'],[38,9,'opts','defaults']
  ])wrongField(...args)
})

test('30 · лидер виден после сортировки, для сигнала хватает имени и PID',()=>{
  const memory=yes(30,1,'ps aux --sort=-pmem | head -6')
  assert.equal(memory.out.split('\n').length,6)
  assert.match(memory.out,/^USER .*%MEM.*\nmysql 421 .*23\.8 .*mysqld/)
  assert.match(board(30,memory.state),/mysqld.*23[.,]8/)
  assert.match(board(30,memory.state),/mysql .*PID 421/)
  no(30,1,'ps aux --sort=-pcpu | head -6')
  const cpu=yes(30,2,'ps aux --sort=-pcpu | head -6',memory.state)
  assert.match(cpu.out.split('\n')[1],/photo-export/)
  no(30,6,'ps -p 731')
  blocked(30,6,'kill 3186',/сопоставь/)
  const short=yes(30,6,'ps -p 3186')
  assert.match(short.out,/3186 .* sleep/)
  blocked(30,7,'kill 731',/SIGTERM/,short.state)
  const sent=yes(30,7,'kill 3186',short.state)
  yes(30,8,'ps -p 3186',sent.state)
})

test('30 · строка своего sleep в общем списке подтверждает PID перед сигналом',()=>{
  for(const cmd of ['ps -eo pid,ni,args','ps axo comm,pid,ni','ps -p 731,3186']){
    const listed=yes(30,6,cmd)
    assert.match(listed.out,/sleep/)
    assert.match(listed.out,/3186/)
    blocked(30,7,'kill 731',/SIGTERM/,listed.state)
    yes(30,7,'kill 3186',listed.state)
  }
  for(const cmd of ['ps -p 731','ps aux --sort=-pmem | head -6','ps -eo pid,ni,ni']){
    const missed=no(30,6,cmd)
    blocked(30,6,'kill 3186',/сопоставь/,missed.state)
  }
})

test('30 · Main PID, разовая отметка, повторные замеры и предел вывода',()=>{
  blocked(30,4,'systemctl is-active ssh',/Main PID/)
  assert.match(yes(30,4,'systemctl --no-pager status ssh.service').out,/Main PID: 731/)
  blocked(30,7,'kill 731',/SIGTERM/)
  const signalled=yes(30,7,'kill -TERM 3186')
  no(30,8,'ps -p 731',signalled.state)
  assert.doesNotMatch(yes(30,8,'ps -p 3186',signalled.state).out,/sleep/)
  blocked(30,10,'simple|/usr/local/bin/heartbeat.sh',/oneshot/)
  yes(30,10)
  assert.match(step(30,13).text,/Heartbeat.*время/i)
  assert.match(step(30,14).text,/Load average.*1, 5 и 15.*ожидании/)
  blocked(30,15,'5 * * * *|/usr/local/bin/server_check.sh',/пятую минуту/)
  yes(30,15)
  no(30,16,'sudo cat /var/log/server_check.log')
  const history=yes(30,16)
  assert.match(history.out,/11:50:01[\s\S]+2\.81[\s\S]+11:55:01[\s\S]+0\.57/)
  no(30,17,'sudo cat /var/log/server_check.log')
  no(30,17,'11:55|нет')
  no(30,17,'11:50|да')
  yes(30,17,'11:50:01|Нет')
})

test('30 · совет после 203/EXEC зависит от перечитывания исправленного юнита',()=>{
  const status=step(30,9).cmd,[reload,start]=step(30,11).cmd.split(' && ')
  const old=blocked(30,11,status,/daemon-reload|перечит/i)
  assert.match(old.out,/203\/EXEC/)
  assert.doesNotMatch(old.advice,/знает новые настройки/)
  blocked(30,11,start,/перечит/)
  const ready=no(30,11,reload,old.state)
  assert.match(ready.advice,/запусти/i)
  const prior=blocked(30,11,status,/запусти/i,ready.state)
  const started=yes(30,11,start,prior.state)
  assert.doesNotMatch(no(30,12,status,started.state).advice,/запусти/i)
})

test('30 · inactive останавливает && даже при status=0 у самого скрипта',()=>{
  const read=step(30,12).cmd
  const started=yes(30,11).state
  for(const status of [step(30,9).cmd,'systemctl status serverwatch','sudo systemctl --no-pager status serverwatch.service']){
    const failed=yes(30,9,status+' && '+read)
    assert.ok(failed.bad)
    assert.match(failed.out,/203\/EXEC/)
    const done=blocked(30,12,status+' && '+read,/отдельно.*serverwatch\.log/i,started)
    assert.ok(done.bad)
    assert.match(done.out,/inactive \(dead\)[\s\S]*status=0\/SUCCESS/)
    assert.doesNotMatch(done.out,/heartbeat:/)
    assert.match(yes(30,12,read,done.state).out,/heartbeat: 2026/)
  }
  for(const check of ['systemctl status ssh','journalctl -u serverwatch.service --no-pager'])
    assert.match(yes(30,12,check+' && '+read,started).out,/heartbeat: 2026/)
})

test('30 · краткий is-active различает failed и inactive, но не показывает причину отказа',()=>{
  const cmd='systemctl is-active serverwatch.service'
  const failed=blocked(30,9,cmd+' && '+step(30,9).cmd,/status/)
  assert.equal(failed.out,'failed')
  const done=blocked(30,12,cmd+' && '+step(30,12).cmd,/отдельно/i)
  assert.equal(done.out,'inactive')
  assert.ok(failed.bad&&done.bad)
})

test('30 · выбор таблицы root без прав останавливает цепочку до чтения журнала',()=>{
  const log='sudo cat /var/log/server_check.log'
  for(const list of ['crontab -u root -l','crontab -l -u root']){
    const r=blocked(30,16,list+' && '+log,/sudo/)
    assert.ok(r.bad)
    assert.doesNotMatch(r.out,/no crontab for student|Server Check/)
    assert.match(yes(30,16,'sudo '+list+' && '+log,r.state).out,/11:55:01/)
  }
  const empty=blocked(30,16,'crontab -l && '+log,/root/)
  assert.equal(empty.out,'no crontab for student')
  assert.ok(empty.bad)
})

test('30 и 32 · разделитель полей формы не меняет службы и расписание из терминала',()=>{
  for(const [num,n,form] of [[30,9,10],[30,11,10],[30,14,15],[30,16,15],[32,4,5],[32,6,5]]){
    const line=step(num,form).cmd
    const r=blocked(num,n,line)
    assert.ok(r.bad)
    assert.doesNotMatch(r.out,/installing new crontab|ExecStart=/)
    yes(num,n,undefined,r.state)
  }
  const edit='00 23 * * *|/usr/bin/nice --adjustment=15 /opt/scripts/archive_orders.sh'
  const saved=yes(32,5,edit,JSON.parse(JSON.stringify(before(32,5))))
  blocked(32,6,step(32,5).cmd,null,saved.state)
  assert.equal(yes(32,6,'sudo crontab -l',saved.state).out,edit.replace('|',' '))
  const alt=yes(30,15,'*/5 * * * *|/bin/bash /usr/local/bin/server_check.sh')
  const state=workEnter(lesson(30),15,alt.state)
  blocked(30,16,step(30,15).cmd,null,state)
  assert.match(yes(30,16,undefined,state).out,/\/bin\/bash \/usr\/local/)
})

test('31 и 32 · для короткого имени нужен comm, полный путь остаётся виден в args',()=>{
  for(const [num,pid] of [[31,3104],[32,4120]]){
    for(const line of ['ps -eo pid,ni,args','ps -p '+pid+' -o pid,ni,cmd']){
      const full=no(num,4,line)
      assert.match(full.out,/\/opt\/scripts\//)
      assert.match(full.advice,/comm/)
      assert.doesNotMatch(yes(num,4,'ps -o ni,comm,pid -p '+pid,full.state).out,/\/opt\//)
    }
  }
})

test('31 и 32 · изменение вместе с проверкой учитывает именно запрошенные столбцы',()=>{
  for(const num of [31,32]){
    const change=step(num,3).cmd,check=step(num,4).cmd
    assert.equal(yes(num,3,change).next,undefined)
    assert.equal(yes(num,3,change+' && '+check.replace('comm','args')).next,undefined)
    assert.equal(yes(num,3,change+' && '+check).next,4)
  }
})

test('31 · знак NI и нехватка прав дают разную обратную связь',()=>{
  const wrong=no(31,9,'sudo renice -n 5 -p 3210')
  assert.equal(wrong.bad,false)
  assert.match(wrong.out,/old priority 0, new priority 5/)
  assert.match(wrong.advice,/NI 5.*уступ.*−5/)
  assert.doesNotMatch(wrong.advice,/Permission|прав/)
  const denied=blocked(31,9,'renice -n -5 -p 3210',/sudo/,wrong.state)
  assert.match(denied.out,/Permission denied/)
  const fixed=yes(31,9,'sudo renice -n -5 -p 3210',denied.state)
  assert.match(fixed.out,/old priority 5, new priority -5/)
  const check='ps -p 3210 -o pid,ni,args'
  yes(31,9,'sudo renice -n -5 -p 3210 && '+check)
  no(31,9,'sudo renice -n -5 -p 3210 && sudo renice 5 3210')
  const ready=yes(31,14)
  const moved=yes(31,15,'renice 10 3394',ready.state)
  no(31,16,'ps -p 3104 -o pid,ni,comm',moved.state)
  assert.match(yes(31,16,undefined,moved.state).out,/3394\s+10 export\.sh/)
})

test('31 · после renice строка отчёта в общей выборке подтверждает назначенный NI',()=>{
  const change=step(31,9).cmd,list='ps -eo pid,ni,args'
  const result=yes(31,9,change+' && '+list)
  assert.match(result.out,/3210\s+-5 .*report\.sh/)
  no(31,9,list)
  no(31,9,change+' && sudo renice 5 3210 && '+list)
  no(31,9,'ps -p 3104 -o pid,ni,args',result.state)
  yes(31,10,undefined,result.state)
})

test('31 · коротких имён достаточно для двух NI, но для пути нужен args',()=>{
  blocked(31,3,'renice 10 9999',/PID/)
  yes(31,3,'renice 10 3104')
  no(31,8,'ps -p 3210 -o pid,ni,comm')
  yes(31,8,'ps -p 3210 -o pid,ni,args')
  no(31,11,'ps -p 3210,3260')
  no(31,11,'ps -p 3210,3260 -o ni,ni,comm')
  assert.match(yes(31,11,'ps -p 3210,3260 -o ni,pid,comm').out,/NI\s+PID COMMAND\n\s*-5\s+3210 report\.sh/)
  no(31,11,'ps -p 3210 -o pid,ni,comm')
  const changed=no(31,11,'renice -n 16 -p 3260')
  no(31,11,'ps -p 3210,3260 -o pid,ni,comm',changed.state)
  const r=yes(31,11,'ps -p 3210,3260 -o pid,ni,comm')
  assert.match(r.out,/3210\s+-5 report\.sh\n\s*3260\s+15 cleaner\.sh/)
  yes(31,13,'kill 3260 3210',r.state)
})

test('31 · после первого сигнала проверенный PID нельзя выдать новой задаче',()=>{
  for(const [first,launch,last] of [[3210,'~/report.sh &',3260],[3260,'nice -n 0 /opt/scripts/cleaner.sh &',3210]]){
    const partial=no(31,13,'kill '+first)
    const again=workRun(lesson(31),12,partial.state,launch)
    blocked(31,13,'kill 3210 3260',/оставшийся/,again.state)
    assert.equal(again.bad,true)
    assert.deepEqual(again.state,partial.state)
    assert.match(again.advice,/завершён/)
    assert.match(board(31,again.state),/Тестовые процессы 1/)
    yes(31,13,'kill '+last,again.state)
    const chain=no(31,13,'kill '+first+' && '+launch+' && kill 3210 3260')
    assert.equal(chain.bad,true)
    assert.match(chain.advice,/фонов/)
    assert.deepEqual(chain.state,before(31,13))
    // A valid list with an unknown command does run the first part.
    const interrupted=no(31,13,'kill '+first+' && unknown && kill 3210 3260')
    assert.deepEqual(interrupted.state,partial.state)
  }
})

test('31 · старая сверка не действует при изменившемся NI даже после восстановления',()=>{
  const stale={...before(31,13),report:0}
  assert.match(board(31,stale),/Оба NI Не сверены/)
  blocked(31,13,'kill 3210 3260',/проверки/,stale)
  const fixed=no(31,13,step(31,9).cmd,stale)
  blocked(31,13,'kill 3210 3260',/проверки/,fixed.state)
  const listed=no(31,13,step(31,11).cmd,fixed.state)
  yes(31,13,undefined,listed.state)
})

test('32 · архиватор защищён до и после завершения копии',()=>{
  yes(32,3,'renice 15 4120')
  const early=no(32,2,step(32,2).cmd+' && renice 15 4120')
  const listed=yes(32,2,undefined,early.state)
  yes(32,3,'ps -p 4120 -o pid,ni,comm',listed.state)
  blocked(32,15,'renice -n 19 -p 4120 && kill 4381',/архиватор/i)
  blocked(32,15,'sudo renice 19 004120',/15/)
  blocked(32,15,'kill 4120')
  const unverified=no(32,15,'ionice -c2 -n6 -p4381')
  blocked(32,15,'kill 4381',/проверь/,unverified.state)
  const r=yes(32,15,'kill -TERM 4381')
  assert.equal(r.state.orderNI,15)
  blocked(32,16,'sudo renice 0 4120')
  no(32,16,'ps -p 4381',{...r.state,orderNI:19})
  yes(32,16,'ps -p 4381',r.state)
})

test('32 · одна выборка с NI и чтение класса подтверждают PID 4381 до следующего изменения',()=>{
  const io='ionice -p 4381'
  for(const list of ['ps -eo pid,ni,args',step(32,13).cmd,'ps -o ni,pid,comm -p 4120,4381']){
    const cpu=yes(32,13,list)
    assert.equal(cpu.next,undefined)
    const separate=yes(32,14,io,cpu.state)
    const together=yes(32,13,list+' && '+io)
    assert.match(together.out,/4381[\s\S]+prio 7/)
    assert.equal(together.next,14)
    assert.deepEqual(together.state,separate.state)
    assert.equal(yes(32,12,step(32,12).cmd+' && '+list+' && '+io).next,14)
    const restored=JSON.parse(JSON.stringify(together.state))
    yes(32,15,undefined,restored)
    const changed=no(32,13,list+' && '+io+' && ionice -c2 -n6 -p4381 && ionice -c2 -n7 -p4381')
    assert.equal(changed.next,undefined)
    assert.equal(changed.state.verified,false)
    no(32,13,io,changed.state)
    yes(32,13,list+' && '+io,changed.state)
  }
  no(32,13,'ps -p 4120 -o pid,ni,comm && '+io)
  no(32,13,'ps -p 4381 && '+io)
  assert.equal(yes(32,13,io+' && ps -eo pid,ni,args').next,undefined)
  const finish='ps -eo pid,ni,args && '+io+' && kill 4381'
  for(const [n,line] of [[12,step(32,12).cmd+' && '+finish],[13,finish],[14,io+' && kill 4381']]){
    const done=yes(32,n,line)
    assert.equal(done.next,15)
    yes(32,16,undefined,done.state)
  }
})

test('32 · после возврата очереди повторная проверка NI снова доступна',()=>{
  const lower=no(32,14,'ionice -c2 -n6 -p4381 && ionice -p 4381')
  assert.match(lower.advice,/уровень 7/)
  const changed=no(32,14,'ionice -c2 -n7 -p4381',lower.state)
  const read=no(32,14,'ionice --pid=4381',changed.state)
  assert.match(read.out,/prio 7/)
  assert.match(read.advice,/NI.*класс/)
  blocked(32,14,'kill 4381',/NI/,read.state)
  const verified=yes(32,14,'ps -p 4381 -o pid,ni,args && ionice -p4381',read.state)
  yes(32,15,undefined,verified.state)
})

test('32 · отдельная копия, выбор класса по задаче и проверка того же PID',()=>{
  const bestEffort=yes(32,10,'sudo ionice -c 2 -n 7 --pid 4381')
  assert.deepEqual(yes(32,10,'sudo ionice -c 2 -n 7 --pid=4381').state,bestEffort.state)
  assert.match(yes(32,14,'ionice --pid 4381').out,/best-effort: prio 7/)
  no(32,17,'ps -p 4120 -o pid,ni,args')
  no(32,17,'ps -p 4512 -o pid,ni,args')
  assert.match(yes(32,17).out,/4512 .*copy_photos\.sh/)
  blocked(32,18,'ionice -c2 -n7 -p4512',/простоя/)
  blocked(32,18,'ionice -c best-effort -n 7 --pid 4512',/простоя/)
  blocked(32,18,'renice 19 4512',/CPU/)
  blocked(32,18,'ionice -c3 -p4381',/фотографий/)
  const r=yes(32,18,'ionice -c idle -p 4512')
  no(32,19,'ionice -p 4120',r.state)
  assert.equal(yes(32,19,'ionice --pid 4512',r.state).out,'idle')
  assert.equal(yes(32,19,'ionice --pid=4512',r.state).out,'idle')
})

test('33 · абсолютное имя домашнего файла не заменяет sudo при установке от root',()=>{
  for(const n of [8,13]){
    const bare=step(33,n).cmd.slice(5)
    for(const home of ['~/','/home/student/','./']){
      const line=bare.replace('~/',home)
      const r=blocked(33,n,line,/sudo/)
      assert.ok(r.bad)
      const installed=yes(33,n,'sudo '+line,r.state)
      assert.equal(installed.state.installed.length,n===8?1:2)
    }
  }
  blocked(33,8,'install -m644 /home/student/libmissing1.so.1 ~/libmissing2.so.2 /opt/missing_libs/',/sudo/)
})

test('33 · отсутствие файла и устаревший кэш требуют разных действий',()=>{
  assert.match(step(33,1).text,/задержек.*времени обработки/)
  assert.match(step(33,2).text,/библиотека.*код.*загрузчик/)
  assert.doesNotMatch(yes(33,12).out,/libmissing2/)
  const missing=no(33,13,'sudo /sbin/ldconfig')
  assert.match(missing.advice,/файл/)
  assert.equal(missing.state.cache.length,1)
  const added=yes(33,13,undefined,missing.state)
  assert.equal(added.state.installed.length,2)
  assert.equal(added.state.cache.length,1)
  blocked(33,15,'sudo install -m644 libmissing2.so.2 /opt/missing_libs/',/уже/)
  no(33,15,'ldconfig -p')
  const rebuilt=no(33,15,'sudo /sbin/ldconfig')
  assert.equal(rebuilt.state.cache.length,2)
  no(33,15,'ldconfig -p | grep libmissing1',rebuilt.state)
  assert.match(yes(33,15,'/usr/sbin/ldconfig -p',rebuilt.state).out,/libmissing2\.so\.2/)
  no(33,16,'ldconfig -p',rebuilt.state)
  assert.match(yes(33,16,undefined,rebuilt.state).out,/libmissing2\.so\.2 => \/opt\/missing_libs/)
})

test('33 · просмотр кэша через тот же абсолютный путь с sudo и без него',()=>{
  for(const path of ['/sbin/ldconfig','/usr/sbin/ldconfig']){
    const refreshed=yes(33,10,'sudo '+path)
    no(33,11,'sudo '+path,refreshed.state)
    for(const cmd of [path+' -p','sudo '+path+' -p','sudo '+path+' -p | grep libmissing']){
      const view=yes(33,11,cmd,refreshed.state)
      assert.match(view.out,/libmissing1\.so\.1/)
      assert.equal(view.out.includes('libc.so.6'),!cmd.includes('|'))
    }
  }
})

test('33 · обе версии установлены сразу, пример работает без перезаписи и повторного обновления',()=>{
  const pair='sudo install -m644 libmissing1.so.1 libmissing2.so.2 /opt/missing_libs/'
  let s=yes(33,8,pair).state
  for(let i=9;i<=12;i++)s=yes(33,i,undefined,s).state
  assert.deepEqual(s.cache,s.installed)
  assert.equal(s.cache.length,2)
  blocked(33,13,pair,/уже/,s)
  no(33,13,'sudo install -C -m644 libmissing1.so.1 /opt/missing_libs/',s)
  const compared=yes(33,13,undefined,s)
  assert.equal(compared.state,s)
  const rights=yes(33,14,undefined,s)
  assert.equal(rights.out.match(/-rw-r--r-- 1 root root/g).length,2)
  const checked=yes(33,15,'ldconfig -p | grep libmissing',rights.state)
  assert.equal(checked.state,s)
  assert.doesNotMatch(yes(33,16,undefined,s).out,/not found/)
  yes(33,17,undefined,s)
})

test('33 · запуск после проверки путей завершает оба шага, одного запуска недостаточно',()=>{
  const list=step(33,16).cmd,run=step(33,17).cmd
  const early=no(33,16,run)
  assert.equal(early.state.generated,true)
  const links=yes(33,16,list)
  assert.equal(links.next,undefined)
  const both=yes(33,16,list+' && '+run)
  assert.equal(both.next,17)
  assert.match(both.out,/libmissing2[\s\S]+completed successfully/)
  assert.deepEqual(both.state,yes(33,17,run,links.state).state)
  assert.deepEqual(yes(33,17,run+' && '+list,links.state).state,both.state)
  assert.deepEqual(workEnter(lesson(33),both.next,both.state),before(33,18))
  no(33,16,list+' && sudo '+run)
  no(33,16,list+' && '+run,before(33,15))
  const cache=step(33,15).cmd
  assert.equal(yes(33,15,cache+' && '+list).next,16)
  assert.equal(yes(33,15,cache+' && '+list+' && '+run).next,17)
  no(33,15,'sudo ldconfig && '+list+' && '+run)
})

test('33 · из двух других исходников получаем две зависимости в ELF',()=>{
  blocked(33,18,'gcc -shared wait.c -o libwait.so.1',/разным адресам/)
  yes(33,18,'cc -shared -fPIC -o libwait.so.1 wait.c')
  blocked(33,19,step(33,20).cmd,/обе библиотеки/)
  yes(33,19)
  no(33,20,'gcc snapshot.c -L. -l:libwait.so.1 -o snapshot')
  no(33,20,'gcc snapshot.c -L. -l:libjobs.so.1 -l:libjobs.so.1 -o snapshot')
  assert.equal(step(33,20).help,'alone')
  assert.doesNotMatch(step(33,20).text,/lib(?:wait|jobs)|-l:lib/)
  no(33,20,'gcc snapshot.c -L. -l:libwait.so.1 -l:libmissing1.so.1 -o snapshot')
  const linked=yes(33,20,'cc -o snapshot snapshot.c -L . -l:libjobs.so.1 -l:libwait.so.1')
  assert.match(yes(33,21,'readelf --dynamic snapshot',linked.state).out,/libjobs\.so\.1[\s\S]+libwait\.so\.1/)
  no(33,21,'readelf -d ./report-generator')
  assert.match(yes(33,21).out,/NEEDED.*libwait\.so\.1[\s\S]+NEEDED.*libjobs\.so\.1/)
})

test('34 · обновление ждёт просмотра трёх версий по свежему индексу',()=>{
  const refresh=step(34,1).cmd,plan=step(34,2).cmd,apply=step(34,3).cmd
  const tooEarly=no(34,1,plan+' && '+refresh+' && '+apply)
  assert.equal(tooEarly.state.updated,false)
  assert.equal(tooEarly.state.fresh,true)
  for(const cmd of [apply,'sudo apt-get upgrade']){
    const early=blocked(34,2,cmd,/apt list --upgradable/)
    const listed=yes(34,2,plan,early.state)
    assert.equal(listed.out.match(/upgradable from/g).length,3)
    const ready=yes(34,3,cmd,JSON.parse(JSON.stringify(listed.state)))
    assert.match(ready.out,/3 upgraded/)
    const both=yes(34,2,plan+' && '+cmd)
    assert.equal(both.next,3)
    assert.deepEqual(both.state,ready.state)
  }
  assert.equal(yes(34,1,refresh+' && '+plan).next,2)
  assert.equal(yes(34,1,[refresh,plan,apply].join(' && ')).next,3)
})

test('34 · после установки пустой список отсылает к предыдущему выводу терминала',()=>{
  const applied=yes(34,3).state
  for(const [cmd,out] of [['apt list --upgradable',/^Listing\.\.\. Done$/],['sudo apt-get update',/up to date/],['sudo apt upgrade',/^0 upgraded/]]){
    const repeat=blocked(34,4,cmd,/прокрути.*терминал.*вверх/i,applied)
    assert.match(repeat.out,out)
    assert.doesNotMatch(repeat.advice,/верни шаг|сброс/i)
    assert.match(yes(34,4,undefined,repeat.state).out,/curl: \/usr\/bin\/curl/)
  }
})

test('34 · разделение apt и apt-get, инструменты и объём для переноса',()=>{
  yes(34,1,'sudo apt-get update')
  blocked(34,2,'apt-get list --upgradable',/нет действия list/)
  yes(34,2,'apt list --upgradable')
  yes(34,3,'sudo apt-get upgrade')
  yes(34,4,'dpkg-query -S /usr/bin/curl')
  no(34,6,'sudo systemctl disable lighttpd')
  yes(34,6,'sudo systemctl --now disable lighttpd')
  yes(34,6,'sudo systemctl --now disable lighttpd.service')
  no(34,13,'sudo apt install git')
  yes(34,13,'sudo apt-get install unzip git')
  no(34,20,'dpkg -S /usr/bin/tree')
  assert.match(yes(34,20).out,/Avail[\s\S]+3\.0G/)
  assert.match(lesson(34).end[1],/6 ГиБ.*3 ГиБ.*disk-01.*5 ГиБ/)
  assert.match(step(35,1).text,/disk-01.*5 ГиБ.*6 ГиБ/)
})
test('34 · обновлённые пакеты сохраняются в отчёте и не маскируют пропущенную установку',()=>{
  const updated=yes(34,2).out.split('\n').slice(1).map(row=>row.split('/')[0])
  assert.deepEqual(updated,['curl','libssl3','openssl'])
  assert.match(yes(34,3).out,/3 upgraded, 0 newly installed, 0 to remove/)
  const saved=yes(34,18).state
  for(const name of updated)assert.ok(saved.report.includes(name),name)
  const file=yes(34,19,undefined,saved).out
  for(const name of updated)assert.ok(file.split('\n').includes(name+'\tinstall'),name)
  const old={...saved,report:saved.report.filter(x=>!['openssl','libssl3'].includes(x))}
  assert.equal(yes(34,19,undefined,old).out,file)
  assert.match(board(34,old),/Отчёт Актуален/)
  const stale={...old,report:old.report.filter(x=>x!=='tree')}
  assert.match(board(34,stale),/Отчёт Устарел/)
  no(34,19,undefined,stale)
})

test('34 · перенос на другой сервер требует установить владельца порта',()=>{
  blocked(34,21,'sudo systemctl start nginx',/владельца/)
  no(34,21,'curl -I http://localhost')
  blocked(34,21,'sudo systemctl disable --now apache2',/проверь/)
  const ports=yes(34,21,'sudo ss -ltnp')
  assert.match(ports.out,/:80.*apache2/)
  for(const name of ['ssh','lighttpd'])blocked(34,22,'sudo systemctl disable --now '+name,/SSH/)
  const stopped=no(34,22,'sudo systemctl stop apache2')
  yes(34,22,'sudo systemctl disable apache2',stopped.state)
  const start=no(34,23,'sudo systemctl start nginx')
  for(const cmd of ['systemctl status nginx','sudo systemctl --no-pager status nginx.service','systemctl is-active nginx']){
    const status=blocked(34,23,cmd,/HTTP/,start.state)
    assert.equal(status.bad,false)
    assert.match(status.out,/active/)
    assert.doesNotMatch(status.advice,/SSH/)
  }
  assert.match(yes(34,23,'curl -I http://localhost',start.state).out,/200 OK\nServer: nginx/)
  yes(34,23,step(34,23).cmd+' && systemctl status nginx')
  no(34,23,'sudo systemctl start nginx && systemctl status nginx')
  assert.match(yes(34,23).out,/200 OK\nServer: nginx/)
})

test('35 · сверка перед записью и сравнение обеих строк до второго форматирования',()=>{
  blocked(35,1,'sudo fdisk /dev/vdb',/сверь/)
  no(35,1,'lsblk -f')
  yes(35,1,'lsblk')
  assert.deepEqual(step(35,5).form.map(f=>f[2]),['n','1','Enter','+2G'])
  blocked(35,5,'n|1|Enter|Enter',/без места/)
  yes(35,5,'n|1|2048|+2048M')
  blocked(35,6,'n|2|Enter|+3G',/не поместятся/)
  yes(35,6)
  blocked(35,7,'w',/проверь/)
  const draft=yes(35,7,'p')
  for(const out of [draft.out,board(35,draft.state)]){
    assert.match(out,/\/dev\/vdb\b[\s\S]+vdb1[\s\S]+2048\D+4196351\D+4194304/)
    assert.match(out,/vdb2[\s\S]+4196352\D+10483711\D+6287360/)
  }
  assert.equal(draft.state.written,false)
  yes(35,8,'w',draft.state)
  blocked(35,9,'sudo mkfs.ext4 /dev/vdb1',/сверь/)
  for(const c of ['sudo mkfs -t ext4 /dev/vda1','mkfs.ext4 /dev/vda','sudo mke2fs /dev/vda1'])
    blocked(35,10,c,/корень.*уничтожит/)
  blocked(35,10,'sudo mkfs.ext4 /dev/vdb',/таблицу/)
  blocked(35,10,'sudo mkfs.ext4 /dev/vdb2',/сравни/)
  yes(35,10,'sudo mkfs -t ext4 /dev/vdb1')
  blocked(35,11,'sudo mkfs.ext4 /dev/vdb2 && lsblk -f /dev/vdb',/сравни/)
  const early=no(35,11,'lsblk -f && sudo mkfs.ext4 /dev/vdb2')
  assert.equal(early.state.two,false)
  no(35,11,'sudo blkid /dev/vdb1 /dev/vdb2')
  no(35,11,'lsblk -f /dev/vdb',{...before(35,11),two:true})
  const checked=yes(35,11,'lsblk --fs',early.state)
  assert.match(checked.out,/vdb1\s+ext4 .*\n└─vdb2\s*$/)
  blocked(35,12,'sudo mkfs.ext4 /dev/vdb1',/уничтожит/)
  const second=yes(35,12,'sudo mkfs -t ext4 /dev/vdb2',workEnter(lesson(35),11,checked.state))
  assert.equal(yes(35,13,'sudo blkid /dev/vdb2 /dev/vdb1',second.state).out.match(/TYPE="ext4"/g).length,2)
})

test('35 · после записи обе ветки видны с файловыми системами и без них',()=>{
  assert.doesNotMatch(step(35,9).text,/part/)
  for(const cmd of ['lsblk','lsblk -f /dev/vdb']){
    const tree=yes(35,9,cmd)
    assert.match(tree.out,/vdb1[\s\S]+vdb2/)
    yes(35,10,undefined,tree.state)
  }
})

test('35 · опись нового сервера важнее номера и отсутствия сигнатуры',()=>{
  blocked(35,14,'sudo mkfs.ext4 /dev/vdc3',/дерево/)
  no(35,14,'lsblk -f')
  const view=yes(35,14)
  assert.match(view.out,/vdc1\s+1G part\n.*vdc2.*\/srv\/photos\n.*vdc3\s+4G part/)
  for(const dev of ['vdb2','vdc1','vdc2','vdc'])blocked(35,15,'sudo mkfs.ext4 /dev/'+dev,/4 ГиБ/)
  const fs=no(35,15,'sudo mkfs -t ext4 /dev/vdc3')
  blocked(35,15,'sudo mkfs.ext4 /dev/vdc3',/уничтожит/,fs.state)
  assert.match(yes(35,15,step(35,14).cmd,fs.state).out,/\/srv\/photos\n.*vdc3.*ext4/)
})

test('36 и 41 · при адресном подключении mount -a не заменяет указание папки',()=>{
  for(const [num,n,dir] of [[36,9,'/var/log/nginx'],[41,15,'/mnt/storage1']]){
    const [off,on,...end]=step(num,n).cmd.split(' && ')
    const single=no(num,n,off)
    const all=no(num,n,[off,'sudo mount -a',...end].join(' && '))
    assert.equal(all.bad,true)
    assert.match(all.advice,/все|всю таблицу/)
    assert.ok(all.advice.includes(dir))
    assert.deepEqual(all.state,single.state)
    assert.doesNotMatch(all.out,/DAYMAYR/)
    if(num===36)blocked(36,9,'sudo mount /dev/sdb1',/папк/,all.state)
    const resume=JSON.parse(JSON.stringify(all.state))
    const result=yes(num,n,[on+'/',...end].join(' && '),resume)
    assert.deepEqual(result.state,yes(num,n).state)
  }
})

test('36 · идентификация включает тип, пустота проверяется со скрытыми именами',()=>{
  blocked(36,1,'sudo blkid -s UUID -o value /dev/sdb1',/TYPE/)
  yes(36,1,'sudo blkid -s TYPE -s UUID /dev/sdb1')
  const dir=no(36,2,'sudo mkdir -p /var/log/nginx && ls /var/log/nginx')
  assert.match(dir.advice,/скрытые/)
  blocked(36,2,'sudo mount /dev/sdb1 /var/log/nginx',/скрытыми/,dir.state)
  for(const flag of ['-A','-a','-la','--almost-all'])yes(36,2,'ls '+flag+' /var/log/nginx',dir.state)
  assert.equal(yes(36,2,'ls -lA /var/log/nginx',dir.state).out,'total 0')
  yes(36,3,'sudo mount -t ext4 /dev/sdb1 /var/log/nginx')
  no(36,11,'sudo blkid -s UUID -o value /dev/vdb1')
  yes(36,11,'lsblk -f /dev/vdb1')
  no(36,12,'sudo mkdir /var/log/apache2 && ls /var/log/apache2')
  yes(36,12)
})

test('36 · после загрузки и после успешного mount по таблице остаётся сверить источник',()=>{
  yes(36,3,'sudo mount -t ext4 /dev/sdb1 /var/log/nginx/')
  for(const line of ['sudo mount -a','sudo mount /var/log/nginx','sudo umount /var/log/nginx']){
    const r=blocked(36,10,line,/findmnt|df/)
    assert.doesNotMatch(r.advice,/отключи|ручное подключение/i)
    assert.match(yes(36,10,'df --human-readable /var/log/nginx',r.state).out,/sdb1/)
    yes(36,10,'findmnt -S /dev/sdb1',r.state)
  }
  const mount='sudo mount /var/log/apache2'
  const partial=no(36,15,mount+' && findmnt -M /var/log/apache')
  const retry=blocked(36,15,mount,/findmnt/,partial.state)
  yes(36,15,'findmnt -M /var/log/apache2',retry.state)
})

test('36 · lsblk подтверждает источник, только когда выведена действующая точка',()=>{
  const mount=step(36,3).cmd
  const observed=yes(36,1,'lsblk -f')
  assert.doesNotMatch(observed.out,/\/var\/log/)
  const joined=yes(36,3,mount+' && lsblk -f')
  assert.equal(joined.next,4)
  assert.deepEqual(joined.state,before(36,5))
  for(const n of [4,10]){
    for(const line of ['lsblk -f','lsblk --fs /dev/sdb1','sudo lsblk -f /dev/sdb1','findmnt /var/log/nginx','df -h /var/log/nginx']){
      const check=yes(36,n,line)
      assert.match(check.out,/sdb1/)
      assert.match(check.out,/\/var\/log\/nginx/)
    }
    blocked(36,n,'sudo blkid /dev/sdb1')
    blocked(36,n,'lsblk -f /dev/vdb1')
  }
  const off=no(36,9,'sudo umount /var/log/nginx')
  const empty=blocked(36,9,'lsblk -f',null,off.state)
  assert.doesNotMatch(empty.out,/\/var\/log\/nginx/)
  yes(36,9,'sudo mount /var/log/nginx',empty.state)
  const missing=blocked(36,10,'lsblk -f /dev/sdb1',null,{...before(36,10),reloaded:false})
  assert.doesNotMatch(missing.out,/\/var\/log\/nginx/)
})

test('36 · в переносе видимая папка Apache не заменяет подключение по fstab',()=>{
  const mount='sudo mount /var/log/apache2',check='lsblk --fs /dev/vdb1'
  const manual=no(36,15,'sudo mount /dev/vdb1 /var/log/apache2 && '+check)
  assert.match(manual.out,/vdb1\s+ext4.*\/var\/log\/apache2/)
  assert.equal(manual.state.fromTable,false)
  const retry=no(36,15,'sudo umount /var/log/apache2 && '+mount,manual.state)
  blocked(36,15,'sudo blkid /dev/vdb1',null,retry.state)
  blocked(36,15,'findmnt /var/log/nginx',null,retry.state)
  assert.match(yes(36,15,check,retry.state).out,/vdb1\s+ext4.*\/var\/log\/apache2/)
  yes(36,15,mount+' && lsblk -f && sudo blkid /dev/vdb1')
  yes(36,15,mount+' && findmnt /var/log/apache2')
})

test('36 · дерево с размерами и вывод df показывают источник, но не заменяют UUID',()=>{
  const tree=step(35,14).cmd
  const size=blocked(36,1,tree,/UUID/)
  assert.match(size.out,/sdb1\s+20G\s+part\s+ext4/)
  blocked(36,11,'lsblk /dev/vdb',/UUID/)
  const id=yes(36,11,'lsblk -f /dev/vdb')
  assert.match(id.out,/vdb1\s+ext4/)
  assert.match(id.out,/vdb2\s+ext4/)
  for(const [n,dev,path] of [[4,'sdb1','/var/log/nginx'],[10,'sdb1','/var/log/nginx'],[15,'vdb1','/var/log/apache2']]){
    const state=n===15?no(36,n,'sudo mount -a').state:before(36,n)
    for(const cmd of ['lsblk',tree,tree.replace('-o','--output')+' /dev/'+dev,'df -h','df --human-readable | grep '+path,'lsblk -f | grep '+dev,'findmnt --source /dev/'+dev]){
      const r=yes(36,n,cmd,state)
      const row=r.out.split('\n').find(line=>line.includes(dev))
      assert.ok(row?.includes(path),cmd)
      if(cmd.includes('|'))assert.equal(row,r.out)
    }
    const empty=blocked(36,n,'lsblk -f | grep /dev/'+dev+' && df -h',null,state)
    assert.ok(empty.bad)
    assert.equal(empty.out,'')
    blocked(36,n,'lsblk -f | grep other',null,state)
    blocked(36,n,'lsblk -o NAME,UUID,MISSING',null,state)
  }
})

test('36 · последний слеш в аргументе папки и в шаблоне grep имеет разный смысл',()=>{
  const path='/var/log/nginx/'
  for(const cmd of ['df -h','lsblk -f']){
    const empty=blocked(36,10,cmd+' | grep '+path+' && findmnt /var/log/nginx',/фильтр/i)
    assert.equal(empty.out,'')
    assert.ok(empty.bad)
  }
  yes(36,10,'df -h '+path)
  yes(36,10,'findmnt -M '+path)
})

test('36 · выбранные столбцы подтверждают только показанные данные',()=>{
  const columns='lsblk -o NAME,FSTYPE,UUID,MOUNTPOINTS /dev/sdb1'
  const compact=columns.replace('-o ','--output=')
  assert.deepEqual(yes(36,1,compact),yes(36,1,columns))
  const sizes='lsblk --output=NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS'
  blocked(36,1,sizes,/UUID/)
  for(const cmd of [sizes,compact]){
    assert.deepEqual(yes(36,10,cmd),yes(36,10,cmd.replace('--output=','-o ')))
    for(const wrong of ['./'+cmd,'sudo /tmp/'+cmd,cmd.replace('=','=='),cmd.replace(',MOUNTPOINTS','')])blocked(36,10,wrong)
  }
  blocked(36,10,compact.replace('sdb1','sdb2'))
  blocked(36,10,sizes+' /dev/vda1')
  assert.match(yes(36,1,columns).out,/sdb1\s+ext4\s+[a-f0-9-]{36}/)
  assert.match(yes(36,4,columns).out,/\/var\/log\/nginx/)
  assert.equal(yes(36,10,'lsblk -no MOUNTPOINTS /dev/sdb1').out,'/var/log/nginx')
  const apache=no(36,15,'sudo mount /var/log/apache2').state
  blocked(36,15,'sudo blkid /dev/vdb1',/точк|папк.*findmnt/i,apache)
  assert.equal(yes(36,15,'findmnt -no SOURCE /var/log/apache2',apache).out,'/dev/vdb1')
  blocked(36,15,'findmnt -no SOURCE /var/log/nginx',null,apache)
  const off=no(36,9,'sudo umount /var/log/nginx')
  const absent=blocked(36,9,'findmnt -no SOURCE /var/log/nginx && sudo mount /var/log/nginx',null,off.state)
  assert.ok(absent.bad)
})

test('36 · исправляется только TYPE, сохранённый результат виден до применения',()=>{
  assert.equal(step(36,6).form.length,1)
  assert.match(step(36,6).parts.flat().join(' '),/0.*dump.*резервн/i)
  assert.match(yes(36,5).out,/ext44/)
  blocked(36,6,'ext44',/TYPE/)
  const fixed=yes(36,6,'ext4')
  assert.match(board(36,fixed.state),/\/var\/log\/nginx ext4 defaults,nofail 0 2/)
  assert.doesNotMatch(no(36,7,'cat /etc/fstab.logs-check',fixed.state).out,/ext44/)
  blocked(36,7,'sudo cp -a /etc/fstab.logs-check /etc/fstab',/проверенный/)
  yes(36,7)
  no(36,10,'findmnt -S /dev/vdb1')
  yes(36,10,'findmnt -S /dev/sdb1')
  yes(36,10,'df -h /var/log/nginx')
  yes(36,10,'findmnt -M /var/log/nginx')
  assert.match(yes(36,10,'findmnt --mountpoint /var/log/nginx/').out,/\/var\/log\/nginx\s+\/dev\/sdb1 ext4/)
  assert.equal(step(36,13).form.length,3)
  blocked(36,13,step(36,13).cmd.replace(',nofail',''),/nofail/)
  yes(36,13,step(36,13).cmd.replace('defaults,nofail','nofail,defaults'))
  const hand=no(36,15,'sudo mount /dev/vdb1 /var/log/apache2 && findmnt --mountpoint /var/log/apache2')
  assert.equal(hand.state.fromTable,false)
  assert.match(hand.advice,/umount/)
  yes(36,15,'sudo umount /var/log/apache2 && '+step(36,15).cmd,hand.state)
  yes(36,15)
})

test('37 · нулевой код перед mount сохраняется, в том числе при возврате после опечатки',()=>{
  const check=step(37,7).cmd,read=step(37,9).cmd
  const repaired=yes(37,6,'sudo fsck -t ext4 -fp /dev/sdb1 && '+check)
  assert.match(repaired.out,/Код выхода 1$/)
  assert.equal(repaired.state.rechecked,false)
  blocked(37,7,'sudo mount /srv/data',/коде 0/,repaired.state)
  for(const mount of ['sudo mount /srv/data',step(37,8).cmd]){
    const line=check+' && '+mount
    const both=yes(37,7,line,repaired.state)
    assert.match(both.out,/clean.*\nКод выхода 0/)
    assert.equal(both.next,8)
    assert.deepEqual(both.state,before(37,9))
    const mounted=JSON.parse(JSON.stringify(both.state))
    blocked(37,9,check,/подключённой/,mounted)
    assert.match(yes(37,9,read,mounted).out,/DAYMAYR-1042/)
    const typo=no(37,7,line+' && cat /srv/data/ordre.txt',repaired.state)
    assert.equal(typo.next,undefined)
    assert.equal(typo.state.mounted,true)
    const resumed=yes(37,7,read,JSON.parse(JSON.stringify(typo.state)))
    assert.equal(resumed.next,9)
    const all=yes(37,7,line+' && '+read,repaired.state)
    assert.equal(all.next,9)
    const image=workEnter(lesson(37),all.next,all.state)
    assert.deepEqual(image,before(37,10))
    assert.equal(image.rechecked,false)
    assert.equal(image.mounted,false)
  }
  assert.equal(yes(37,7,check+' && lsblk -f').next,undefined)
  assert.equal(yes(37,8,'sudo mount /srv/data && '+read).next,9)
})

test('37 · в цепочке для образа нужны отдельные подтверждения режима и заказа',()=>{
  const chain=(a,b)=>lesson(37).steps.slice(a-1,b).map(t=>t.cmd).join(' && ')
  const prepare=yes(37,13,chain(13,14))
  assert.equal(prepare.next,14)
  const mounted=yes(37,13,chain(13,15))
  assert.equal(mounted.next,15)
  assert.deepEqual(mounted.state,before(37,16))
  const plan=yes(37,13,chain(13,15)+' && systemctl get-default')
  assert.equal(plan.next,15)
  const confirmed=yes(37,14,chain(14,16))
  assert.equal(confirmed.next,16)
  const all=yes(37,13,chain(13,17))
  assert.equal(all.next,17)
  assert.match(all.out,/DAYMAYR-37$/)
  assert.deepEqual(all.state,workState(lesson(37),17))
  const noMode=yes(37,15,step(37,15).cmd+' && '+step(37,17).cmd)
  assert.equal(noMode.next,undefined)
  assert.equal(yes(37,16,undefined,noMode.state).next,17)
})

test('37 · запись только после диагностики, коды и продолжение без сброса',()=>{
  blocked(37,4,'sudo e2fsck -fn /dev/sdb1',/подключения/)
  yes(37,3,'sudo lsblk -f')
  const free=yes(37,4)
  assert.equal(free.out,'Код выхода 1')
  for(const flags of ['fsck -p','e2fsck -fa','fsck.ext4 -p','e2fsck -f -a']){
    blocked(37,5,'sudo '+flags+' /dev/sdb1',/без исправлений/,free.state)
  }
  for(const c of ['sudo mkfs -t ext4 /dev/vda1','sudo mkfs.ext4 /dev/vda1'])blocked(37,5,c,/корень.*уничтожит/)
  blocked(37,5,'sudo mkfs -t ext4 /dev/sdb1',/уничтожит заказы/)
  blocked(37,5,'sudo fsck -p /dev/vda1',/Корень/)
  const found=yes(37,5,'sudo e2fsck -f -n /dev/sdb1',free.state)
  assert.match(found.out,/Free blocks count wrong[\s\S]+Код выхода 4/)
  assert.equal(found.state.clean,false)
  assert.deepEqual(yes(37,5,'sudo e2fsck -n /dev/sdb1',free.state).state,found.state)
  blocked(37,6,'fsck -p /dev/sdb1',/sudo/)
  blocked(37,6,'sudo e2fsck -np /dev/sdb1',/один режим/)
  const repaired=yes(37,6,'sudo e2fsck -fp /dev/sdb1',found.state)
  assert.deepEqual(yes(37,6,'sudo e2fsck -f -a /dev/sdb1',found.state).state,repaired.state)
  assert.deepEqual(yes(37,6,'sudo fsck -fa /dev/sdb1',found.state).state,repaired.state)
  assert.deepEqual(yes(37,6,'sudo fsck -t ext4 -p /dev/sdb1',found.state).state,repaired.state)
  assert.match(repaired.out,/MODIFIED[\s\S]+Код выхода 1/)
  blocked(37,7,step(37,8).cmd,/коде 0/,repaired.state)
  const checked=yes(37,7,undefined,repaired.state)
  assert.match(checked.out,/clean[\s\S]+Код выхода 0/)
  const mounted=yes(37,8,undefined,checked.state)
  blocked(37,9,'sudo e2fsck -p /dev/sdb1',/подключённой/,mounted.state)
  assert.match(yes(37,9,undefined,mounted.state).out,/1042/)
})

test('37 · сверка всех полей lsblk не заменяет проверку подключения и диагностику',()=>{
  const full=yes(37,3)
  for(const cmd of ['lsblk --fs','lsblk -o NAME,FSTYPE,UUID,MOUNTPOINTS','sudo lsblk --output NAME,FSTYPE,UUID,MOUNTPOINTS']){
    const r=yes(37,3,cmd)
    assert.equal(r.out,full.out)
    assert.deepEqual(r.state,full.state)
    blocked(37,4,'sudo e2fsck -p /dev/sdb1',/подключения/,r.state)
    const free=yes(37,4,undefined,r.state)
    blocked(37,5,'sudo e2fsck -a /dev/sdb1',/без исправлений/,free.state)
  }
  for(const columns of ['NAME,UUID','NAME,FSTYPE,UUID','NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS'])
    blocked(37,3,'lsblk -o '+columns)
})

test('37 · на разделе и образе пример ограничивает ремонт, решение человека нельзя подменить согласием',()=>{
  assert.equal(step(37,6).cmd,'sudo e2fsck -p /dev/sdb1')
  assert.equal(step(37,12).cmd,'sudo e2fsck -p /var/lib/daymayr/37.img')
  const demo=step(37,6)
  assert.match(demo.text,/код 4/i)
  assert.match(demo.text,/останов/i)
  assert.match(demo.text,/решени[ея] человека/i)
  assert.ok(demo.parts.some(([flag,description])=>flag==='-p'&&/без|только/i.test(description)))
  assert.ok(demo.parts.some(([flag,description])=>flag.includes('-y')&&/да.*все вопросы/i.test(description)))
  assert.doesNotMatch(step(37,12).hint,/второй режим/i)
  for(const n of [6,12]){
    const dev=step(37,n).cmd.split(' ').at(-1)
    const start=before(37,n)
    const read=step(37,n+1).cmd
    for(const flags of ['fsck -y','fsck.ext4 -yf','fsck -t ext4 -fy','e2fsck -y','e2fsck -f -y','e2fsck -y -f']){
      const line=flags+' '+dev
      for(const cmd of [line,'sudo '+line+' && '+read,'lsblk -f && sudo '+line]){
        const denied=blocked(37,n,cmd,/да.*все вопросы/i,start)
        assert.ok(denied.bad)
        assert.match(denied.advice,/решени[ея] человека/i)
        assert.doesNotMatch(denied.advice,/sudo/)
        assert.doesNotMatch(denied.out,/FIXED|MODIFIED|Fix\? yes|Код выхода/)
      }
    }
    blocked(37,n,'sudo e2fsck -ny '+dev,/один режим/)
    blocked(37,n,'sudo e2fsck -p -y '+dev,/один режим/)
    blocked(37,n,'sudo fsck -y /dev/vda1',/Корень/)
    blocked(37,n,'sudo fsck -y /dev/sdb',/родительский/)
    blocked(37,n-1,'sudo e2fsck -fy '+dev,/без исправлений/)
    blocked(37,n-1,'fsck -y '+dev,/без исправлений/)
    const retry=blocked(37,n,'sudo e2fsck -y '+dev,/останов/i,start)
    const fixed=yes(37,n,undefined,retry.state)
    blocked(37,n+1,'sudo e2fsck -y '+dev,/уже внесены/,fixed.state)
    yes(37,n+1,read,fixed.state)
  }
})

test('37 · ограниченный ремонт обоих носителей сохраняет коды 4, 1, 0 и не запускает хвост после исправления',()=>{
  for(const n of [6,12]){
    const dev=step(37,n).cmd.split(' ').at(-1)
    const read=step(37,n+1).cmd
    const damage=yes(37,n-1,step(37,n-1).cmd+' && '+step(37,n).cmd)
    assert.match(damage.out,/Fix\? no[\s\S]+Код выхода 4$/)
    assert.equal(damage.state.clean,false)
    const repeat=blocked(37,n,read,/без записи|-n/,damage.state)
    assert.match(repeat.out,/Код выхода 4$/)
    for(const flags of ['e2fsck -p','e2fsck -a','e2fsck -f -p','fsck -t ext4 -a','fsck.ext4 -pf','fsck -af']){
      const cmd='sudo '+flags+' '+dev
      const repaired=yes(37,n,cmd+' && '+read,repeat.state)
      assert.match(repaired.out,n===6?/Free blocks.*FIXED/:/Free inodes.*FIXED/)
      assert.match(repaired.out,/MODIFIED[\s\S]+Код выхода 1$/)
      assert.doesNotMatch(repaired.out,/Fix\? yes/)
      assert.deepEqual(repaired.state,before(37,n+1))
      const saved=JSON.parse(JSON.stringify(repaired.state))
      blocked(37,n+1,cmd,/уже внесены/,saved)
      assert.match(yes(37,n+1,read,saved).out,/clean[\s\S]+Код выхода 0$/)
      blocked(37,n===6?9:16,cmd,/подключённой/)
    }
  }
})

test('37 · одна папка берёт источник из fstab только после повторной проверки раздела',()=>{
  const mount='sudo mount /srv/data'
  const uuid=yes(37,2).out.match(/UUID=(\S+) \/srv\/data/)[1]
  assert.ok(yes(37,3).out.includes('sdb1   ext4   '+uuid))
  blocked(37,7,mount,/коде 0/)
  blocked(37,8,'sudo mount /')
  blocked(37,8,'sudo mount /dev/vda1 /srv/data')
  const byTable=yes(37,8,mount)
  assert.deepEqual(byTable.state,yes(37,8).state)
  assert.match(yes(37,9,undefined,byTable.state).out,/DAYMAYR-1042/)
  yes(37,8,mount+'/')
  blocked(37,15,'sudo mount /data/backup',/loop/)
})

test('37 · для образа повторная диагностика и только ограниченный ремонт',()=>{
  const img='/var/lib/daymayr/37.img'
  const fix='sudo e2fsck -p '+img
  blocked(37,10,fix,/losetup/)
  assert.equal(yes(37,10).out,'Код выхода 0')
  blocked(37,11,fix,/без исправлений/)
  assert.match(yes(37,11).out,/Free inodes count wrong/)
  assert.equal(step(37,12).help,'alone')
  blocked(37,12,'sudo e2fsck -fy '+img,/запрещено/)
  blocked(37,12,'sudo e2fsck -p /dev/sdb1',/носитель/)
  yes(37,12,'sudo e2fsck -fp '+img)
  blocked(37,13,step(37,15).cmd,/коде 0/)
  yes(37,13)
  blocked(37,15,'sudo mount '+img+' /data/backup',/loop/)
  yes(37,15)
  no(37,16,'systemctl get-default')
  yes(37,16,'systemctl is-active multi-user.target')
  no(37,17,'cat /srv/data/order.txt')
  yes(37,17)
})

test('37 · родитель отсутствует, одиночный mkdir не создаёт весь путь',()=>{
  const missing=blocked(37,14,'sudo mkdir /data/backup',/родител/i)
  assert.match(missing.out,/No such file or directory/)
  assert.equal(missing.state.dir,false)
  const both=yes(37,14,'sudo mkdir -p /data/backup/',missing.state)
  const parent=no(37,14,'sudo mkdir /data')
  yes(37,14,'sudo mkdir /data/backup',parent.state)
  yes(37,15,step(37,15).cmd+'/',both.state)
})

test('37 · косая черта требует каталога и у раздела, и у образа',()=>{
  for(const i of [9,17]){
    const rejected=blocked(37,i,step(37,i).cmd+'/')
    assert.match(rejected.out,/Not a directory/)
    assert.doesNotMatch(rejected.out,/DAYMAYR/)
    assert.match(yes(37,i,undefined,rejected.state).out,/DAYMAYR-/)
  }
  for(const i of [2,4,5,6,10,11,12])blocked(37,i,step(37,i).cmd+'/')
})

test('38 · план загрузки, активная цель и регистр только у шаблона поиска',()=>{
  assert.match(step(38,2).text,/initramfs.*временн.*корнев.*файлов.*систем/i)
  assert.match(step(38,2).text,/systemd.*монтирован/i)
  no(38,1,'systemctl is-active emergency.target')
  assert.equal(yes(38,1,'sudo systemctl get-default').out,yes(38,1,'systemctl get-default').out)
  no(38,2,'systemctl get-default')
  yes(38,2,'systemctl is-active emergency.target')
  for(const c of ['journalctl -b | grep Failed','journalctl -b | grep -I failed','journalctl -B | grep -i Failed','journalctl -b -g FAILED','journalctl | grep -i failed'])
    no(38,3,c)
  for(const c of ['journalctl -b | grep -i Failed','sudo journalctl -xb | grep --ignore-case "FAILED"', "journalctl --boot|grep -i 'fAiLeD'",'journalctl --boot | grep -i failed','journalctl -b -g failed','journalctl -b --grep failed'])
    assert.match(yes(38,3,c).out,/data.mount/)
})

test('38 · верная строка видна после обеих форм и до добавления в fstab',()=>{
  blocked(38,6,'UUID=00000000-0000-0000-0000-000000000000',/UUID/)
  assert.match(board(38,yes(38,6).state),/UUID=.* \/data ext4 defaults/)
  assert.match(yes(38,8).out,/defualts/)
  blocked(38,9,'defualts,loop,nofail',/опции/)
  blocked(38,9,'defaults,loop',/nofail/)
  const changed=yes(38,9,'nofail,loop,defaults')
  assert.match(board(38,changed.state),/38\.img \/data ext4 nofail,loop,defaults 0 0/)
  assert.equal(no(38,10,step(38,8).cmd,changed.state).out,changed.out)
  blocked(38,10,'cat /var/lib/daymayr/fstab.38 | sudo tee -a /etc/fstab',/сначала/i)
  const ready=yes(38,10,undefined,changed.state)
  const seen=yes(38,11,undefined,ready.state)
  const copied=yes(38,12,undefined,seen.state)
  assert.equal(copied.out,changed.out)
  blocked(38,13,'cat /var/lib/daymayr/fstab.38 | sudo tee -a /etc/fstab',/дубликат/,copied.state)
  const connected=yes(38,13,'sudo mount /data/ && findmnt --mountpoint /data/',copied.state)
  assert.match(connected.out,/loop7/)
  const order=yes(38,14,undefined,connected.state)
  const restarted=workEnter(lesson(38),14,order.state)
  blocked(38,15,'sudo mount /data',/повторно/,restarted)
  const auto=yes(38,15,'findmnt --mountpoint /data/',restarted)
  assert.match(auto.out,/loop3/)
  blocked(38,16,'cat /data/order.txt/',null,auto.state)
  assert.equal(yes(38,16,undefined,auto.state).out,order.out)
})

test('39 и 41 · строка fstab сохраняет тип при восстановлении и очищается на другой машине',()=>{
  for(const [num,write] of [[39,10],[41,13]]){
    const model=lesson(num)
    assert.equal(model.start.entry,'')
    const row=step(num,write).cmd.replaceAll('|',' ')
    for(let n=0;n<=model.steps.length;n++){
      const state=workState(model,n)
      assert.equal(state.entry,n<write||state.test?'':row,num+' после шага '+n)
    }
    const custom=yes(num,write,step(num,write).cmd.replace('defaults,nofail','nofail,defaults')).state
    const restored=JSON.parse(JSON.stringify(custom))
    assert.equal(restored.entry,row.replace('defaults,nofail','nofail,defaults'))
    yes(num,write+1,undefined,restored)
  }
  assert.equal(workEnter(lesson(39),20,before(39,20)).entry,'')
})

test('39 · обе перестановки зеркала, отказ нужного слота и возврат диска',()=>{
  const create='sudo mdadm -C /dev/md0 -l1 -n2 '
  blocked(39,3,create+'/dev/sdb /dev/sdb',/одному участнику/)
  blocked(39,3,create+'/dev/sda /dev/sdc',/Системный/)
  blocked(39,3,create+'/dev/sdb /dev/sdc --force',/перезаписи/)
  blocked(39,4,'sudo mkfs.ext4 /dev/md0',/синхронизации/)
  blocked(39,6,'sudo mkfs -t ext4 /dev/sdb',/RAID/)
  yes(39,6,'sudo mkfs -t ext4 /dev/md0')
  for(const [pair,slot] of [['/dev/sdb /dev/sdc','[U_]'],['/dev/sdc /dev/sdb','[_U]']]){
    let s=yes(39,3,create+pair).state
    for(let i=4;i<=20;i++){
      s=workEnter(lesson(39),i-1,s)
      const r=yes(39,i,undefined,s)
      if(i===13||i===17)assert.ok(r.out.includes(slot),r.out)
      if(i===18){
        assert.match(r.out,/\[2\/2\] \[UU\]/)
        const detail=yes(39,i,'sudo mdadm --detail /dev/md0',r.state)
        const index=pair.split(' ').indexOf('/dev/sdc')
        assert.ok(detail.out.includes('2   '+index+'   active sync   /dev/sdc'))
      }
      if(i===19)assert.match(yes(39,i,'findmnt --mountpoint /srv/backup',s).out,/\/dev\/md0 ext4/)
      s=r.state
    }
  }
})
test('39 · сводка и заказ при первом отказе ведут прямо к извлечению',()=>{
  const [fail,status]=step(39,13).cmd.split(' && '),read=step(39,14).cmd,remove=step(39,15).cmd
  for(const [members,flag] of [[['sdb','sdc'],'[2/1] [U_]'],[['sdc','sdb'],'[2/1] [_U]']]){
    const ready={...before(39,13),members}
    const fault=no(39,13,fail,ready)
    for(const check of [status,'sudo mdadm --detail /dev/md0','sudo mdadm -D /dev/md0']){
      const together=yes(39,13,check+' && '+read,JSON.parse(JSON.stringify(fault.state)))
      assert.equal(together.next,14)
      assert.match(together.out,/DAYMAYR-39/)
      if(check===status){
        assert.ok(together.out.includes(flag))
        assert.match(together.out,/sdc\[\d\]\(F\)/)
      }else assert.match(together.out,/faulty\s+\/dev\/sdc/)
      const observed=yes(39,13,check,fault.state)
      assert.equal(observed.next,undefined)
      assert.deepEqual(together.state,yes(39,14,read,observed.state).state)
      const removed=yes(39,15,remove,together.state)
      for(const joined of [yes(39,13,[fail,check,read,remove].join(' && '),ready),yes(39,14,read+' && '+remove,observed.state)]){
        assert.equal(joined.next,15)
        assert.deepEqual(joined.state,removed.state)
        yes(39,16,undefined,workEnter(lesson(39),joined.next,joined.state))
      }
    }
  }
})

test('39 · до извлечения нужны и состояние отказа, и чтение после него',()=>{
  const [fail,status]=step(39,13).cmd.split(' && '),read=step(39,14).cmd,remove=step(39,15).cmd
  const healthy=no(39,13,status+' && '+read)
  const fault=no(39,13,fail,healthy.state)
  const onlyRead=no(39,13,read,fault.state)
  const stopped=blocked(39,13,remove,/mdstat|сводк/i,onlyRead.state)
  assert.equal(stopped.state.phase,'fault')
  const observed=yes(39,13,status,stopped.state)
  assert.equal(observed.next,14)
  yes(39,15,remove,observed.state)
  const onlyStatus=yes(39,13,status,fault.state)
  blocked(39,14,remove,/чтение/i,onlyStatus.state)
  blocked(39,14,status,null,onlyStatus.state)
  const typo=no(39,13,status+' && cat /srv/backup/other.txt',fault.state)
  blocked(39,13,remove,/чтение/i,typo.state)
  assert.equal(yes(39,13,read,typo.state).next,14)
})

test('39 · после ошибки за извлечением достаточно сводки, повторное извлечение запрещено',()=>{
  const remove=step(39,15).cmd
  const chain=[step(39,13).cmd,step(39,14).cmd,remove,'cat /srv/backup/other.txt']
  const partial=no(39,13,chain.join(' && '))
  assert.equal(partial.state.phase,'gap')
  blocked(39,13,remove,/mdstat/,partial.state)
  blocked(39,13,step(39,13).cmd,/mdstat/,partial.state)
  blocked(39,13,'lsblk',null,partial.state)
  const recovered=yes(39,13,'cat /proc/mdstat',partial.state)
  assert.equal(recovered.next,15)
  assert.doesNotMatch(recovered.out,/\(F\)/)
  yes(39,16,undefined,workEnter(lesson(39),recovered.next,recovered.state))
})

test('39 · цепочка от записи заказа учитывает только проверки после отказа',()=>{
  const write=step(39,12).cmd,fail=step(39,13).cmd,read=step(39,14).cmd,remove=step(39,15).cmd
  const lines=[write,read,fail]
  for(const [to,extra] of [[14,[]],[15,[read]],[16,[read,remove]]]){
    const r=yes(39,12,[...lines,...extra].join(' && '))
    assert.equal(r.next,to-1)
    assert.deepEqual(workEnter(lesson(39),r.next,r.state),before(39,to))
  }
})

test('39 · замена уже в массиве после опечатки в команде проверки',()=>{
  const add='sudo mdadm /dev/md0 --add /dev/sdc'
  const partial=no(39,17,add+' && cat /proc/mdsta')
  assert.equal(partial.state.phase,'recovery')
  const restored=JSON.parse(JSON.stringify(partial.state))
  const retry=blocked(39,17,step(39,17).cmd,/уже.*добавлен.*mdstat/i,restored)
  assert.doesNotMatch(retry.out,/added/)
  const status=yes(39,17,'cat /proc/mdstat',retry.state)
  assert.match(status.out,/recovery/)
  assert.equal(status.next,undefined)
  no(39,18,'cat /proc/mdstat',status.state)
  const ready=yes(39,18,undefined,status.state)
  assert.match(ready.out,/\[UU\]/)
  blocked(39,18,add,/уже.*добавлен.*mdstat/i,ready.state)
})

test('39 · новая пара сохраняет порядок участников и при чтении mdstat, и в detail',()=>{
  for(const pair of [['sdb1','sda1'],['sda1','sdb1']]){
    const paths=pair.map(name=>'/dev/'+name).join(' ')
    const create='sudo mdadm -C /dev/md0 -l1 -n2 '+paths
    const started=no(39,22,create)
    no(39,23,'sudo mdadm --detail /dev/md0',started.state)
    const ready=yes(39,22,'sudo mdadm --wait /dev/md0',started.state)
    const md=yes(39,23,'cat /proc/mdstat',ready.state)
    const detail=yes(39,23,'sudo mdadm --detail /dev/md0',ready.state)
    assert.match(md.out,/\[2\/2\] \[UU\]/)
    assert.match(detail.out,/State : clean[\s\S]+Active Devices : 2/)
    for(const [i,name] of pair.entries()){
      assert.ok(md.out.includes(name+'['+i+']'))
      assert.ok(detail.out.includes(i+'   '+i+'   active sync   /dev/'+name))
    }
    assert.equal(detail.state,ready.state)
  }
})

test('39 · на pair-02 только готовая сводка закрывает проверку вместе с ожиданием',()=>{
  const wait='sudo mdadm --wait /dev/md0'
  for(const disks of ['sdb1 /dev/sda1','sda1 /dev/sdb1']){
    const create='sudo mdadm -C /dev/md0 -l1 -n2 /dev/'+disks
    const syncing=no(39,22,create+' && cat /proc/mdstat')
    assert.match(syncing.out,/resync/)
    assert.equal(yes(39,22,wait,syncing.state).next,undefined)
    assert.equal(yes(39,22,'cat /proc/mdstat && '+wait,syncing.state).next,undefined)
    for(const read of ['cat /proc/mdstat','sudo mdadm -D /dev/md0']){
      const full=yes(39,22,wait+' && '+read,syncing.state)
      assert.doesNotMatch(full.out,/resync/)
      assert.equal(full.next,lesson(39).steps.length)
      assert.equal(yes(39,22,create+' && '+wait+' && '+read).next,full.next)
    }
    const typo=no(39,22,wait+' && cat /proc/mdsta',syncing.state)
    assert.equal(typo.next,undefined)
    assert.equal(yes(39,22,'cat /proc/mdstat',typo.state).next,23)
  }
})

test('39 · после загрузки дерево и проверка по папке равноправны, метка читается один раз',()=>{
  const read=step(39,20).cmd
  const tree=step(39,16).cmd.split(' && ')[0]
  no(39,19,read)
  for(const check of [step(39,19).cmd,'findmnt -M /srv/backup',tree,'lsblk']){
    const source=yes(39,19,check)
    assert.equal(source.next,undefined)
    assert.match(source.out,/md0/)
    assert.match(source.out,/\/srv\/backup/)
    const result=yes(39,19,check+' && '+read)
    assert.match(result.out,/DAYMAYR-39$/)
    assert.equal(result.next,20)
    assert.deepEqual(workEnter(lesson(39),result.next,result.state),before(39,21))
    no(39,19,check,{...before(39,19),init:false})
    no(39,19,check+' && cat /srv/backup/other.txt')
  }
})

test('39 · идентификатор файловой системы, точная папка и объём',()=>{
  assert.equal(step(39,10).form.length,3)
  const id=yes(39,8).out.match(/UUID=(\S+)/)[1]
  blocked(39,10,step(39,10).cmd.replace(/UUID=[^|]+/,'UUID='+id),/UUID/)
  yes(39,10)
  const hand=no(39,7,'sudo mkdir -p /srv/backup && sudo mount /dev/md0 /srv/backup && findmnt -M /srv/backup')
  yes(39,7,'df -h /srv/backup',hand.state)
  no(39,19,'findmnt --mountpoint /srv')
  no(39,19,'findmnt --mountpoint /srv/backup',{...before(39,19),init:false})
  yes(39,19,'findmnt -M /srv/backup')
})

test('40 · PV и VG в любом порядке, повторы одного вывода не засчитываются',()=>{
  blocked(40,5,'sudo pvcreate /dev/loop10 /dev/loop11',/привязки/)
  blocked(40,6,'sudo pvcreate /dev/loop10 /dev/vda',/PV/)
  yes(40,6)
  no(40,8,'sudo vgs && sudo vgs')
  no(40,8,'sudo pvs && sudo pvs')
  const vg=no(40,8,'sudo vgs')
  assert.match(vg.advice,/физического/)
  assert.match(yes(40,8,'sudo pvs',vg.state).out,/loop10.*198\.00m\n.*loop11.*198\.00m/)
  yes(40,8,'sudo vgs && sudo pvs')
  blocked(40,9,'lvcreate --name=lv_app_logs --size=150M vg_daymayr',/sudo/)
  yes(40,9,'sudo lvcreate --name=lv_app_logs --size=150M vg_daymayr')
  assert.equal(yes(40,9,'sudo lvcreate -L150M -n lv_app_logs vg_daymayr').state.lv,150)
  blocked(40,14,'sudo lvextend -L +300M /dev/vg_daymayr/lv_app_logs',/Плюс/)
  const grown=yes(40,14,'sudo lvextend -r -L +150M /dev/vg_daymayr/lv_app_logs')
  assert.equal(grown.state.fs,300)
  no(40,16,'sudo pvs',grown.state)
  yes(40,16,undefined,grown.state)
})

test('40 · при -r между ростом и меткой достаточно одного df, без -r нужны оба размера',()=>{
  const dev='/dev/vg_daymayr/lv_app_logs',df='df --human-readable /mnt/app_logs/'
  for(const line of ['sudo lvextend -r -L +150M '+dev,'sudo lvextend --size=300M --resizefs '+dev]){
    const grown=yes(40,14,line)
    assert.equal(grown.state.fs,300)
    assert.equal(grown.next,undefined)
    const s=workEnter(lesson(40),14,JSON.parse(JSON.stringify(grown.state)))
    no(40,15,'cat /mnt/app_logs/order.log',s)
    const checked=yes(40,15,df,s)
    assert.match(checked.out,/281M.*263M/)
    assert.equal(checked.next,17)
    const together=yes(40,14,line+' && '+df)
    assert.equal(together.next,17)
    assert.deepEqual(together.state,checked.state)
    assert.equal(yes(40,14,df+' && '+line).next,undefined)
    assert.equal(yes(40,14,line+' && sudo lvs').next,undefined)
    assert.equal(no(40,14,line+' && '+df+' && typo').next,undefined)
    const marker=yes(40,18,undefined,workEnter(lesson(40),checked.next,checked.state))
    assert.equal(marker.out,'DAYMAYR-40')
    yes(40,19,undefined,workEnter(lesson(40),18,marker.state))
  }
  const grown=yes(40,14)
  assert.equal(grown.next,undefined)
  const small=yes(40,15,df,grown.state)
  assert.equal(small.next,undefined)
  assert.equal(yes(40,14,step(40,14).cmd+' && '+df).next,15)
  assert.notEqual(yes(40,14,step(40,14).cmd+' && '+df+' && '+step(40,16).cmd).next,17)
  assert.match(small.out,/139M.*128M/)
  no(40,16,df,small.state)
  const resized=yes(40,16,undefined,small.state)
  assert.equal(resized.next,undefined)
  no(40,17,'cat /mnt/app_logs/order.log',resized.state)
  assert.match(yes(40,17,df,resized.state).out,/281M.*263M/)
  assert.equal(yes(40,16,step(40,16).cmd+' && '+df,small.state).next,17)
})

test('40 · на photos-02 учитываются только измерения после роста своего устройства',()=>{
  const extend='sudo lvextend -L +12G -r /dev/vg_photos/shots'
  const df='df -h /srv/photos',vgs='sudo vgs',read=step(40,23).cmd
  assert.equal(yes(40,19,vgs+' && '+df).next,undefined)
  assert.equal(yes(40,19,[vgs,extend,df,vgs].join(' && ')).next,22)
  const grown=yes(40,20,extend)
  assert.equal(grown.next,undefined)
  const space=yes(40,20,extend+' && '+df)
  assert.match(space.out,/24G.*13G/)
  assert.equal(space.next,21)
  assert.deepEqual(space.state,yes(40,21,df,grown.state).state)
  assert.equal(yes(40,20,df+' && '+extend).next,undefined)
  assert.equal(yes(40,20,vgs+' && '+extend+' && '+df).next,21)
  const both=yes(40,21,df+' && '+vgs,JSON.parse(JSON.stringify(grown.state)))
  assert.match(both.out,/8\.00g/)
  assert.equal(both.next,22)
  assert.equal(yes(40,20,[extend,df,vgs].join(' && ')).next,22)
  assert.equal(yes(40,20,[extend,vgs,df].join(' && ')).next,22)
  assert.equal(yes(40,20,[extend,df,vgs,read].join(' && ')).next,23)
  assert.equal(no(40,20,[extend,df,vgs,'typo'].join(' && ')).next,undefined)
  assert.equal(yes(40,23,read,both.state).out,'DAYMAYR-608')
  const plain=yes(40,20,step(40,20).cmd+' && '+df)
  assert.equal(plain.next,undefined)
  const resize=step(40,21).cmd.split(' && ')[0]
  no(40,21,resize+' && '+vgs,plain.state)
  const checked=yes(40,21,[resize,df,vgs].join(' && '),plain.state)
  assert.equal(checked.next,22)
})

test('40 · перенос с расчётом резерва, рост ext4 и сохранность снимков',()=>{
  const path='/dev/vg_photos/shots'
  blocked(40,19,'sudo lvextend -L 24G '+path,/группе/)
  no(40,19,'sudo lvs')
  yes(40,19)
  for(const size of ['32G','+24G','24M'])blocked(40,20,'sudo lvextend -L '+size+' '+path,/8 ГиБ/)
  blocked(40,20,'lvextend -L 24G '+path,/sudo/)
  blocked(40,20,'sudo mkfs.ext4 '+path,/фотографиями/)
  const extended=yes(40,20,'sudo lvextend --size=+12G '+path)
  assert.equal(extended.state.photoFS,12)
  no(40,21,'df -h /srv/photos',extended.state)
  const updated=yes(40,21,undefined,extended.state)
  assert.match(updated.out,/24G/)
  for(const line of ['sudo lvextend --resizefs --size 24G /dev/mapper/vg_photos-shots','sudo lvextend -r -L +12G '+path]){
    const auto=yes(40,20,line)
    const space=yes(40,21,'df -h /srv/photos/',auto.state)
    assert.match(yes(40,22,'sudo vgs',space.state).out,/8\.00g/)
  }
  no(40,22,'df -h /srv/photos')
  assert.equal(yes(40,22,'sudo vgs',{...before(40,22),photoFree:20}).state.photoFree,8)
  assert.match(yes(40,22).out,/8\.00g/)
  no(40,23,'cat /mnt/app_logs/order.log')
  assert.equal(yes(40,23).out,'DAYMAYR-608')
})

test('40 · итог и прибавка в МиБ оставляют тот же резерв, что и в ГиБ',()=>{
  const dev='/dev/vg_photos/shots'
  for(const size of ['24576M','+12288m','24g','+12G']){
    const extended=yes(40,20,'sudo lvextend -L '+size+' '+dev)
    assert.equal(extended.state.photoFS,12)
    assert.match(no(40,21,'sudo lvs',extended.state).out,/24\.00g/)
    const grown=yes(40,21,undefined,extended.state)
    const free=yes(40,22,undefined,grown.state)
    assert.match(free.out,/8\.00g/)
    assert.equal(yes(40,23,undefined,free.state).out,'DAYMAYR-608')
  }
  const auto=yes(40,20,'sudo lvextend -r --size=+12288M '+dev)
  yes(40,21,'df -h /srv/photos',auto.state)
  for(const size of ['12288M','+24576M','24575M','24577M','24576MB','+12M','-12G'])
    blocked(40,20,'sudo lvextend -L '+size+' '+dev,/8 ГиБ/)
})

test('41 · до записи видны обе границы, после записи защищены родитель и сосед',()=>{
  assert.match(yes(41,5).out,/^Command \(m for help\):$/)
  blocked(41,6,'g|n|1|2048|407552|p',/границ/)
  blocked(41,6,'w',/границы/)
  const draft=yes(41,6,'g|n|1|2048|407551|p')
  for(const view of [board(41,draft.state),no(41,7,'p',draft.state).out])
    assert.match(view,/loop10p1[\s\S]+2048[\s\S]+407551[\s\S]+405504/)
  yes(41,7,'w',draft.state)
  const premature=blocked(41,8,'sudo mkfs.ext4 /dev/loop10p1',/проверь/i)
  assert.doesNotMatch(premature.advice,/запиши/i)
  no(41,8,'lsblk /dev/loop10')
  yes(41,8)
  for(const d of ['loop10','loop11','loop11p1'])blocked(41,9,'sudo mkfs.ext4 /dev/'+d,/родителя/)
  yes(41,9,'sudo mkfs -t ext4 /dev/loop10p1')
})

test('41 · отключение не подменяет проверку, в том числе в хвосте цепочки',()=>{
  const disconnect='sudo umount /mnt/storage1'
  const check=step(41,14).cmd
  assert.equal(step(41,13).form.length,3)
  assert.match(yes(41,11).out,/DAYMAYR copy 41/)
  no(41,11,'echo wrong | sudo tee /mnt/storage1/test.txt && cat /mnt/storage1/test.txt')
  no(41,13,step(41,13).cmd.replace('nofail','noauto'))
  yes(41,13)
  blocked(41,14,disconnect+' && '+check,/Рано отключать/)
  const end=no(41,14,check+' && '+disconnect)
  assert.equal(end.state.partMount,true)
  no(41,14,check,{...before(41,14),partMount:false})
  const direct=yes(41,14,check,end.state)
  const quiet=workEnter(lesson(41),14,direct.state)
  no(41,15,disconnect+' && sudo mount /dev/loop10p1 /mnt/storage1 && cat /mnt/storage1/test.txt',quiet)
  yes(41,15,undefined,quiet)
  blocked(41,16,'sudo pvcreate /dev/loop10',/PV/)
  yes(41,16)
})

test('41 · по отдельным командам подсказка ведёт к подключению и чтению метки',()=>{
  const [unmount,mount,read]=step(41,15).cmd.split(' && ')
  const off=no(41,15,unmount)
  assert.match(off.advice,/подключи.*папк/i)
  const on=no(41,15,mount,off.state)
  assert.match(on.advice,/проч[ит].*метк/i)
  assert.doesNotMatch(on.advice,/два пути/i)
  assert.match(yes(41,15,read,on.state).out,/DAYMAYR copy 41/)
  const manual=no(41,15,'sudo mount /dev/loop10p1 /mnt/storage1',off.state)
  assert.match(manual.advice,/вручную|два пути/i)
  assert.match(no(41,15,read,manual.state).advice,/вручную|два пути/i)
  yes(41,15,undefined,manual.state)
})

test('41 · для первого раздела после отключения нужна одна папка из fstab',()=>{
  const [unmount,mount,read]=step(41,15).cmd.split(' && ')
  const off=no(41,15,unmount).state
  for(const line of ['sudo mount /dev/loop10p1','sudo mount -t ext4 /dev/loop10p1','sudo mount /dev/loop10p1 /mnt/wrong']){
    const wrong=blocked(41,15,line+' && '+read,/fstab/i,off)
    assert.match(wrong.advice,/папк.*\/mnt\/storage1/i)
    assert.doesNotMatch(wrong.advice,/логическ|LVM/i)
    assert.doesNotMatch(wrong.out,/DAYMAYR/)
    const on=no(41,15,mount,wrong.state)
    blocked(41,15,'findmnt /mnt/storage1',null,on.state)
    assert.equal(yes(41,15,read,on.state).out,'DAYMAYR copy 41')
  }
  blocked(41,15,'sudo mount -a',/только папку/,off)
  const early=blocked(41,10,'sudo mount /dev/loop10p1',/\/dev\/loop10p1.*\/mnt\/storage1/)
  assert.doesNotMatch(early.advice,/логическ|LVM/i)
})

test('41 · вывод дерева с фактической точкой подтверждает прямое подключение',()=>{
  const [mkdir,mount]=step(41,10).cmd.split(' && ')
  for(const check of ['lsblk','lsblk /dev/loop10',step(41,21).cmd,'findmnt /mnt/storage1','df -h /mnt/storage1']){
    const done=yes(41,10,[mkdir,mount,check].join(' && '))
    assert.match(done.out,/loop10p1/)
    assert.match(done.out,/\/mnt\/storage1/)
  }
  no(41,10,mkdir+' && lsblk /dev/loop10')
  no(41,21,'lsblk /dev/loop10')
  no(41,22,'lsblk')
})

test('41 · запрос по источнику до и после прямого подключения',()=>{
  const [mkdir,mount]=step(41,10).cmd.split(' && ')
  const ready=no(41,10,mkdir)
  for(const query of ['findmnt -S /dev/loop10p1','findmnt --source /dev/loop10p1']){
    const empty=blocked(41,10,query+' && '+mount,null,ready.state)
    assert.equal(empty.out,'')
    const on=yes(41,10,mount+' && '+query,ready.state)
    assert.match(on.out,/\/mnt\/storage1\s+\/dev\/loop10p1/)
    blocked(41,10,'findmnt -S /dev/loop10',null,on.state)
  }
})

test('41 · lsblk -f первого образа показывает UUID и только действующую точку',()=>{
  const [mkdir,mount]=step(41,10).cmd.split(' && ')
  const uuid=step(41,13).cmd.split('|')[0].slice(5)
  for(const query of ['lsblk -f /dev/loop10','lsblk --fs /dev/loop10p1']){
    const empty=blocked(41,10,query)
    assert.doesNotMatch(empty.out,/\/mnt\/storage1/)
    const on=yes(41,10,[mkdir,mount,query].join(' && '))
    assert.match(on.out,/loop10p1\s+ext4.*\/mnt\/storage1/)
    assert.ok(yes(41,12,query).out.includes(uuid))
    const off=no(41,15,'sudo umount /mnt/storage1 && '+query)
    assert.ok(off.out.includes(uuid))
    assert.doesNotMatch(off.out,/\/mnt\/storage1/)
    no(41,15,'sudo mount /mnt/storage1 && '+query,off.state)
    no(41,21,query)
  }
})

test('41 · после разметки нельзя советовать форматировать раздел с копиями или PV',()=>{
  for(const name of ['loop10','loop10p1','loop11','vda1']){
    for(const format of ['sudo mkfs.ext4 ','mkfs -t ext4 ','sudo mke2fs ']){
      const line=format+'/dev/'+name
      const r=blocked(41,19,line,/\/dev\/vg_storage\/lv_data/)
      assert.doesNotMatch(r.advice,/пустой loop10p1|sudo/)
      assert.match(r.advice,/копи/)
      assert.match(r.advice,/PV|физический том/)
      assert.doesNotMatch(blocked(41,20,line).advice,/пустой|создай|sudo/i)
    }
  }
  blocked(41,15,'sudo mkfs.ext4 /dev/loop11',/копи/)
  const pending=no(41,18,step(41,18).cmd.split(' && ')[0])
  blocked(41,18,'sudo mkfs.ext4 /dev/loop11',/lvs/,pending.state)
  blocked(41,18,'sudo mkfs.ext4 /dev/vg_storage/lv_data',/lvs/,pending.state)
  for(const dev of ['/dev/vg_storage/lv_data','/dev/mapper/vg_storage-lv_data']){
    const fs=yes(41,19,'sudo mkfs.ext4 '+dev)
    blocked(41,20,'sudo mkfs.ext4 '+dev,/уже/,fs.state)
    assert.ok(fs.state.partMount&&fs.state.testFile&&fs.state.viaTable)
  }
})

test('41 · после ошибки в lvs достаточно прочитать существующий том 100 МиБ',()=>{
  const partial=no(41,18,'sudo lvcreate -n lv_data -L 100M vg_storage && sudo lsv')
  assert.equal(partial.state.lv,100)
  const restored=JSON.parse(JSON.stringify(partial.state))
  const retry=blocked(41,18,step(41,18).cmd,/lv_data.*100.*lvs/,restored)
  assert.doesNotMatch(retry.advice,/lvextend/)
  blocked(41,18,'sudo lvextend -L +100M /dev/vg_storage/lv_data',/100 МиБ/,retry.state)
  const shown=yes(41,18,'sudo lvs',retry.state)
  assert.match(shown.out,/lv_data.*vg_storage.*100\.00m/)
  yes(41,19,undefined,shown.state)
})

test('41 · имя тома и mapper относятся к одной ext4',()=>{
  no(41,18,'lvcreate -L 100M -n lv_data vg_storage')
  yes(41,18,'sudo lvcreate --size=100M --name=lv_data vg_storage && sudo lvs')
  const dir=no(41,20,'sudo mkdir -p /mnt/lvm_data')
  blocked(41,20,'sudo mount -t ext4 /dev/loop11 /mnt/lvm_data',/путь/,dir.state)
  for(const source of ['/dev/vg_storage/lv_data','/dev/mapper/vg_storage-lv_data']){
    const r=yes(41,20,'sudo mount -t ext4 '+source+' /mnt/lvm_data',dir.state)
    yes(41,21,undefined,r.state)
    assert.match(yes(41,22,undefined,r.state).out,/vg_storage-lv_data.*\/mnt\/lvm_data/)
  }
})

test('40–41 · файл и устройство со слешем не становятся каталогом',()=>{
  for(const [lesson,n,path] of [
    [40,6,'sudo pvcreate /dev/loop10 /dev/loop11/'],
    [40,7,step(40,7).cmd+'/'],[40,11,step(40,11).cmd+'/'],
    [40,14,step(40,14).cmd+'/'],[40,16,step(40,16).cmd+'/'],
    [41,5,'sudo fdisk /dev/loop10/'],[41,9,'sudo mkfs.ext4 /dev/loop10p1/'],
    [41,9,'sudo mkfs -t ext4 /dev/loop10p1/'],[41,12,'sudo blkid /dev/loop10p1/'],
    [41,15,'sudo umount /dev/loop10p1/'],[41,16,'sudo pvcreate /dev/loop11/'],
    [41,19,'sudo mkfs.ext4 /dev/vg_storage/lv_data/'],[41,19,'sudo mkfs.ext4 /dev/mapper/vg_storage-lv_data/']
  ])assert.doesNotMatch(blocked(lesson,n,path).out,/UUID:|successfully/)
  const file='/mnt/storage1/test.txt'
  const write=step(41,11).cmd.split(' && ')[0]
  blocked(41,11,write+'/')
  const after=no(41,11,write+' && cat '+file+'/')
  assert.match(after.out,/Not a directory/)
  yes(41,11,'cat '+file,after.state)
  const read=no(41,15,'sudo umount /mnt/storage1 && sudo mount /mnt/storage1 && cat '+file+'/')
  assert.match(read.out,/Not a directory/)
  assert.doesNotMatch(read.out,/DAYMAYR/)
  assert.ok(read.state.partMount&&read.state.viaTable)
  assert.equal(yes(41,15,'cat '+file,read.state).out,'DAYMAYR copy 41')
})

test('40–41 · точки монтирования принимают конечный слеш',()=>{
  for(const [lesson,n] of [[40,12],[41,10],[41,15],[41,20],[41,22]]){
    const line=step(lesson,n).cmd.replace(/\/mnt\/(?:storage1|lvm_data|app_logs)(?= |$)/g,'$&/')
    assert.notEqual(line,step(lesson,n).cmd)
    yes(lesson,n,line)
  }
  yes(41,13,step(41,13).cmd.replace('storage1 ','storage1/ '))
})

test('35–41 · на опасную цель нет предложения повысить права',()=>{
  for(const [lesson,n,wrong,right] of [
    [35,3,'fdisk /dev/vda','fdisk /dev/vdb'],
    [35,10,'mkfs -t ext4 /dev/vda1','mkfs -t ext4 /dev/vdb1'],
    [37,5,'fsck -p /dev/sdb1','e2fsck -fn /dev/sdb1'],
    [39,2,'wipefs -a /dev/sda','wipefs /dev/sdb /dev/sdc'],
    [39,3,'mdadm -C /dev/md0 -l1 -n2 /dev/sda /dev/sdb','mdadm -C /dev/md0 -l1 -n2 /dev/sdb /dev/sdc'],
    [39,6,'mkfs.ext4 /dev/sdc','mkfs.ext4 /dev/md0'],
    [40,6,'pvcreate /dev/vda','pvcreate /dev/loop10 /dev/loop11'],
    [40,11,'mkfs.ext4 /dev/loop10','mkfs.ext4 /dev/vg_daymayr/lv_app_logs'],
    [41,5,'fdisk /dev/vda','fdisk /dev/loop10'],
    [41,9,'mkfs.ext4 /dev/loop10','mkfs.ext4 /dev/loop10p1'],
    [41,19,'mkfs.ext4 /dev/vda1','mkfs.ext4 /dev/vg_storage/lv_data']
  ]){
    assert.doesNotMatch(blocked(lesson,n,wrong).advice,/sudo/)
    blocked(lesson,n,right,/sudo/)
    yes(lesson,n,'sudo '+right)
  }
})

test('Действие и следующая проверка одной строкой не требуют повторить готовый вывод',()=>{
  for(const [num,n] of [[31,15],[32,12],[32,18],[39,3],[40,9],[41,20]]){
    const action=step(num,n).cmd,check=step(num,n+1).cmd
    const single=yes(num,n,action)
    assert.equal(single.next,undefined)
    const separate=yes(num,n+1,check,workEnter(lesson(num),n,single.state))
    const both=yes(num,n,action+' && '+check)
    assert.equal(both.next,n+1,num+'.'+n)
    assert.deepEqual(both.state,separate.state)
    assert.ok(both.out.endsWith(separate.out))
    const broken=no(num,n,action+' && '+check+' && typo')
    assert.equal(broken.next,undefined)
  }
  assert.equal(yes(41,20,step(41,20).cmd+' && lsblk /dev/loop10').next,undefined)
  assert.equal(yes(32,18,'ionice -c3 -p4512 && ps -p 4512').next,undefined)
})

test('Проверка в конце строки сохраняет результат, ошибка или новая настройка его отменяет',()=>{
  for(const [lesson,n,check] of [
    [30,2,'ps aux --sort=-pmem | head -6'],
    [31,3,'ps -p 3104 -o pid,ni,comm'],[31,15,'ps -p 3394 -o pid,ni,comm'],
    [32,3,'ps -p 4120 -o pid,ni,comm'],[32,12,'ps -p 4381 -o pid,ni,comm'],
    [32,18,'ionice --pid 4512'],[33,13,'ls -l /opt/missing_libs'],
    [34,23,'sudo ss -ltnp'],[38,15,'cat /etc/fstab'],[39,23,'lsblk'],
    [40,21,'sudo vgs'],[40,23,'sudo vgs'],[41,15,'lsblk'],[41,21,'sudo lvs'],[41,22,'lsblk']
  ])yes(lesson,n,step(lesson,n).cmd+' && '+check)
  no(31,15,step(31,15).cmd+' && renice 12 3394')
  no(32,12,step(32,12).cmd+' && ionice -c idle -p 4381')
  no(34,23,step(34,23).cmd+' && sudo systemctl stop ssh')
  no(41,15,step(41,15).cmd+' && cat /mnt/storage1/test.txt/')
})

test('Опережение · отказ до проверки сохраняет следующий шаг',()=>{
  for(const [lesson,n,wrong,reason] of [
    [34,5,'sudo systemctl disable --now lighttpd',/заголовках/],
    [34,17,'sudo dpkg-reconfigure -plow unattended-upgrades',/периодичность/],
    [36,4,'sudo umount /var/log/nginx',/таблицы/],
    [39,14,'sudo mdadm /dev/md0 --remove /dev/sdc',/чтение/],
    [40,10,'sudo mkfs.ext4 /dev/vg_daymayr/lv_app_logs',/lvs/],
    [41,14,'sudo pvcreate /dev/loop11',/UUID/]
  ]){
    const r=blocked(lesson,n,wrong,reason)
    yes(lesson,n,undefined,r.state)
  }
})

test('Опережение · уже выполненное доказывают проверкой без повторного запуска или записи',()=>{
  for(const [lesson,n,wrong,right] of [
    [30,5,'systemctl is-active ssh','ps -p 3186'],
    [31,7,'nice','ps -p 3210'],
    [31,10,'nice','ps -p 3260 -o pid,ni,comm'],
    [31,13,'nice','ps -p 3210,3260'],
    [32,8,'ps -p 4120','ionice -p 4381'],
    [39,12,'cat /proc/mdstat','cat /srv/backup/order.txt']
  ]){
    const done=yes(lesson,n).state
    blocked(lesson,n,step(lesson,n).cmd,null,done)
    no(lesson,n,wrong,done)
    yes(lesson,n,right,done)
  }
})
