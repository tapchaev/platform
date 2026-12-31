// Проверки только для учебных моделей. Никаких процессов, дисков или ВМ.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workState,workEnter,workExample} from '../school/workshops/engine.mjs'

const ids=chapters.flatMap(c=>c.ids)
const models={...workshops[9](),...workshops[10](),...workshops[11]()}
const lesson=no=>models[ids[no-1]]
const cmd=(no,n)=>lesson(no).steps[n-1].cmd
const run=(no,n,line,s=workState(lesson(no),n-1))=>workRun(lesson(no),n-1,s,line??cmd(no,n))
const resume=r=>JSON.parse(JSON.stringify(r.state))
function interrupted(no,n){
  const r=run(no,n,cmd(no,n)+' && опечатка')
  assert.ok(!r.passed&&r.bad&&!r.next,no+'.'+n)
  return resume(r)
}
function verify(no,n,unrelated,correct){
  const state=interrupted(no,n)
  assert.ok(!run(no,n,unrelated,state).passed,no+'.'+n+' · '+unrelated)
  const result=run(no,n,correct,state)
  assert.ok(result.passed,no+'.'+n+' · '+correct+' · '+result.advice)
  return result
}

test('№30 · после сигнала сверяют исчезновение своего PID, посторонняя служба его не подтверждает',()=>{
  const read=cmd(30,8)
  const result=verify(30,7,'systemctl status ssh',read)
  assert.ok(result.bad) // У ps нет совпадений, ненулевой код обрывает &&.
  assert.doesNotMatch(result.out,/sleep/)
  const both=run(30,6,cmd(30,6)+' && '+cmd(30,7))
  assert.ok(both.passed&&both.state.stopped)
  assert.equal(both.next,7)
  const typo=run(30,6,cmd(30,6)+' && '+cmd(30,7)+' && опечатка')
  assert.ok(!run(30,6,'ps -p 731',resume(typo)).passed)
  assert.ok(run(30,6,read,resume(typo)).passed)
  assert.match(run(30,7,null,resume(typo)).advice,/ps -p 3186/)
})

test('№30–31 · правку службы и режим файла подтверждают по назначению',()=>{
  verify(30,11,'systemctl status ssh',cmd(30,12))
  verify(31,6,'nice',cmd(31,5))
  assert.ok(!run(31,6,cmd(31,5)).passed)
})

test('№31 · два NI можно проверить до сигнала в одной строке и отдельно вспомнить nice',()=>{
  const line=cmd(31,11)+' && '+cmd(31,13)
  const sent=run(31,11,line)
  assert.ok(sent.passed&&sent.state.verified&&sent.state.done)
  assert.ok(!sent.next)
  const shell=run(31,12,'nice',resume(sent))
  assert.ok(shell.passed)
  assert.ok(run(31,13,'ps -p 3210,3260',shell.state).passed)
  const typo=run(31,11,line+' && опечатка')
  assert.ok(!run(31,11,'nice',resume(typo)).passed)
  assert.ok(run(31,11,'ps -p 3210,3260',resume(typo)).passed)
})

test('№32 · чтение idle и назначение нового класса подряд не требуют возвращать старый',()=>{
  const change=cmd(32,10)
  const both=run(32,9,cmd(32,9)+' && '+change)
  assert.ok(both.passed)
  assert.equal(both.next,10)
  assert.equal(both.state.io,'best-effort')
  assert.ok(!run(32,9,change).passed)
  const typo=run(32,9,cmd(32,9)+' && '+change+' && опечатка')
  const read=run(32,9,'ionice -p 4381',resume(typo))
  assert.ok(read.passed)
  assert.equal(read.next,10)
  assert.match(read.out,/prio 7/)
  verify(32,10,cmd(32,7),'ionice -p 4381')
  verify(32,15,cmd(32,7),'ps -p 4381')
  assert.match(run(32,15,null,interrupted(32,15)).advice,/ps -p 4381/)
})

test('№33 · установка и настройка доверенных библиотек требуют относящегося к ним подтверждения',()=>{
  const check=cmd(33,2)
  verify(33,7,check,cmd(33,7))
  verify(33,8,check,cmd(33,12))
  verify(33,9,check,'cat /etc/ld.so.conf.d/missing-libs.conf')
  const premature=run(33,1,[7,8,9,10].map(n=>cmd(33,n)).join(' && '))
  assert.ok(!premature.passed&&!premature.state.cache.length)
  assert.ok(run(33,1,null,resume(premature)).passed)
  assert.ok(run(33,6,'ls -l ./libmissing2.so.2 ./libmissing1.so.1').passed)
  assert.ok(!run(33,6,'ls -l ./libmissing1.so.1 ./libmissing1.so.1').passed)
})

test('№34 · просмотр старого сервера до его остановки остаётся доказательством при обрыве',()=>{
  const replace=cmd(34,5)+' && '+cmd(34,6)
  const both=run(34,5,replace)
  assert.ok(both.passed&&both.state.sawLight&&!both.state.light)
  assert.equal(both.next,6)
  const typo=run(34,5,replace+' && опечатка')
  assert.ok(!typo.passed)
  assert.ok(!run(34,5,'df -h /var/www/html',resume(typo)).passed)
  const check=run(34,5,'systemctl is-active lighttpd',resume(typo))
  assert.ok(check.passed&&check.state.sawLight)
  assert.equal(check.out,'inactive')
  const stillRunning=run(34,5,'systemctl is-active lighttpd')
  assert.ok(!stillRunning.passed)
  assert.equal(stillRunning.out,'active')
  assert.ok(!run(34,5,cmd(34,6)).passed)
})

test('№34 · перенос навыка ss и curl на запасную витрину',()=>{
  for(const flags of ['-t -l -n -p','-ln -tp','-ptnl']){
    const ports=run(34,21,'sudo ss '+flags)
    assert.ok(ports.passed)
    assert.match(ports.out,/:80.*apache2/)
  }
  for(const flags of ['-l -n -p','-t -l -p','-t -n -l','-l -u -n -p','-l -tn p'])assert.ok(!run(34,21,'sudo ss '+flags).passed)
  assert.ok(!run(34,21,'ss -l -t -n -p').passed)
  assert.ok(run(34,8,'curl -sSI http://localhost/').passed)
  assert.ok(run(34,9,'curl -sS http://localhost/').passed)
  assert.ok(!run(34,9,'curl -sSI http://localhost/').passed)
  const active=run(34,23,'sudo systemctl start nginx')
  assert.ok(run(34,23,'curl --silent --head http://127.0.0.1/',active.state).passed)
  assert.ok(!run(34,23,'curl -sS http://127.0.0.1/',active.state).passed)
})

test('№35 и №41 · ввод в интерактивном fdisk заканчивает строку, просмотр не записывает таблицу',()=>{
  for(const [no,n,save] of [[35,3,8],[41,5,7]]){
    const opened=run(no,n,cmd(no,n)+' && опечатка')
    assert.ok(opened.passed&&opened.state.edit&&!opened.bad)
    const preview=run(no,save,'p && w')
    assert.ok(!preview.passed&&preview.state.edit&&!preview.state.written)
    const written=run(no,save,'w && опечатка',resume(preview))
    assert.ok(written.passed&&written.state.written&&!written.state.edit)
    assert.ok(!run(no,save,'sudo pvs',written.state).passed)
  }
  const both=run(35,2,[2,3].map(n=>cmd(35,n)).join(' && '))
  assert.ok(both.passed&&both.state.edit)
  assert.equal(both.next,3)
})

test('№35 · после создания ext4 вывод границ не заменяет проверку типа',()=>{
  for(const n of [10,12]){
    const state=interrupted(35,n)
    assert.ok(!run(35,n,cmd(35,2),state).passed)
    assert.ok(!run(35,n,cmd(35,9),state).passed)
    const attempt=run(35,n,null,state)
    assert.ok(!attempt.passed&&attempt.bad)
    assert.match(attempt.advice,/lsblk -f/)
    assert.equal(run(35,n,'lsblk -f /dev/vdb',state).next,n+1)
  }
})

test('№36 · пустоту проверяют до подключения, случайное чтение таблицы не подтверждает mount',()=>{
  const both=run(36,2,cmd(36,2)+' && '+cmd(36,3))
  assert.ok(both.passed&&both.state.empty&&both.state.mounted)
  assert.equal(both.next,3)
  const typo=run(36,2,cmd(36,2)+' && '+cmd(36,3)+' && опечатка')
  assert.ok(!run(36,2,'cat /etc/fstab',resume(typo)).passed)
  const read=run(36,2,'findmnt -M /var/log/nginx',resume(typo))
  assert.ok(read.passed&&read.state.empty&&read.state.mounted)
  assert.match(read.out,/sdb1/)
  assert.match(run(36,3,null,resume(typo)).advice,/findmnt/)
  verify(36,3,'cat /etc/fstab',cmd(36,4))
  assert.ok(run(36,4,'df -h | grep -F /dev/sdb1').passed)
  assert.ok(!run(36,4,'df -h | grep -F /dev/sdb2').passed)
})

test('№36 · проверенная копия установлена, нужно перечитать настройки без дублирования записи',()=>{
  const combined=run(36,7,cmd(36,7)+' && '+cmd(36,8))
  assert.ok(combined.passed&&combined.state.reloaded)
  assert.equal(combined.next,8)
  for(const n of [8,14]){
    const state=interrupted(36,n)
    assert.ok(state.saved)
    assert.ok(!run(36,n,'sudo blkid '+(n===8?'/dev/sdb1':'/dev/vdb1'),state).passed)
    const repeat=run(36,n,null,state)
    assert.ok(!repeat.passed&&repeat.bad)
    assert.match(repeat.advice,/daemon-reload/)
    assert.ok(run(36,n,'sudo systemctl daemon-reload',resume(repeat)).passed)
  }
})

test('№37 · чтение заказа не подтверждается просмотром цели загрузки после обрыва',()=>{
  for(const [n,order] of [[8,'DAYMAYR-1042'],[15,'DAYMAYR-37']]){
    const read=n===8?9:17
    const checked=verify(37,n,'systemctl get-default',cmd(37,read))
    assert.match(checked.out,new RegExp(order))
    verify(37,read,'systemctl get-default',cmd(37,read))
  }
})

test('№38 · после досрочного добавления строки подтверждается одна запись, повтор заблокирован',()=>{
  const table=cmd(38,11),[write,reload]=cmd(38,12).split(' && ')
  const both=run(38,11,table+' && '+write)
  assert.ok(both.passed&&both.state.installed&&!both.state.reload)
  const typo=run(38,11,table+' && '+write+' && опечатка')
  const retry=run(38,11,table,resume(typo))
  assert.ok(retry.passed&&retry.state.inspected)
  assert.equal(retry.out.match(/38\.img/g).length,1)
  const duplicate=run(38,12,write,resume(retry))
  assert.ok(!duplicate.passed&&duplicate.bad)
  assert.match(duplicate.advice,/daemon-reload/)
  assert.ok(run(38,12,reload,resume(duplicate)).passed)
  verify(38,12,'systemctl get-default',reload)
  assert.ok(run(38,3,'journalctl -b --grep=failed').passed)
  assert.ok(!run(38,3,'journalctl -b --grep=started').passed)
})

test('№34 · просмотр места не подтверждает изменения пакетов после ошибки в конце строки',()=>{
  for(const n of [1,2,3,6,7,10,11,12,13,14,18])verify(34,n,cmd(34,20),cmd(34,n))
})

test('№37 · подтверждение исправления относится к тому же носителю',()=>{
  for(const n of [7,13,14,16])verify(37,n,'systemctl get-default',cmd(37,n))
  const inactive=run(37,16,'systemctl is-active emergency.target',interrupted(37,16))
  assert.ok(!inactive.passed&&inactive.bad)
})

test('№39 · после проверки сигнатур создание массива не требует искать старые пустые диски',()=>{
  const joint=run(39,2,cmd(39,2)+' && '+cmd(39,3))
  assert.ok(joint.passed&&joint.state.phase==='resync')
  assert.equal(joint.next,3)
  const typo=run(39,2,cmd(39,2)+' && '+cmd(39,3)+' && опечатка')
  assert.ok(!typo.passed)
  const repeat=run(39,2,cmd(39,3),resume(typo))
  assert.ok(!repeat.passed&&repeat.bad)
  const read=run(39,2,'cat /proc/mdstat',resume(typo))
  assert.ok(read.passed)
  assert.match(read.out,/resync/)
  assert.ok(!run(39,2,'cat /proc/mdstat').passed)
  assert.ok(!run(39,2,'sudo wipefs /dev/sdb && '+cmd(39,3)).passed)
})

test('№39 · проверка после обрыва отличает массив от ext4 и сохранённой настройки',()=>{
  verify(39,3,'sudo mdadm --detail --scan','cat /proc/mdstat')
  verify(39,6,'cat /proc/mdstat','sudo blkid /dev/md0')
  verify(39,8,'cat /proc/mdstat','sudo update-initramfs -u')
  verify(39,11,'cat /proc/mdstat','sudo systemctl daemon-reload')
  verify(39,15,'lsblk','cat /proc/mdstat')
  verify(39,22,'lsblk','sudo mdadm -D /dev/md0')
})

test('№40–41 · восстановление после ошибки не предлагает создавать уже занятые файлы и привязки',()=>{
  for(const no of [40,41]){
    const all=[2,3,4,...no===41?[5]:[]].map(n=>cmd(no,n)).join(' && ')
    const done=run(no,2,all)
    assert.ok(done.passed)
    assert.equal(done.next,no===41?5:4)
    for(const n of [3,4]){
      const [a,b]=cmd(no,n).split(' && ')
      const partial=run(no,n,b)
      assert.ok(!partial.passed)
      const guide=workExample(lesson(no),n-1,resume(partial))
      assert.equal(guide.cmd.split(' && ')[0],a)
      assert.ok(!guide.cmd.includes(b))
      assert.ok(run(no,n,guide.cmd,resume(partial)).passed)
    }
  }
})

test('№40 · после подготовки обоих образов каждую операцию подтверждает свой результат',()=>{
  for(const [n,correct] of [
    [3,cmd(40,1)],[4,'sudo losetup -a'],[6,'sudo pvs'],[7,'sudo vgs'],[9,'sudo lvs'],
    [11,cmd(41,21)],[13,cmd(40,18)],[14,'sudo lvs']
  ])verify(40,n,n===6?'sudo lvs':'sudo pvs',correct)
  const partial=run(40,6,'sudo pvcreate /dev/loop10')
  const guide=workExample(lesson(40),5,resume(partial))
  assert.equal(guide.cmd,'sudo pvcreate /dev/loop11')
  assert.ok(run(40,6,guide.cmd,resume(partial)).passed)
  const ahead=run(40,8,cmd(40,8)+' && '+cmd(40,9))
  assert.ok(ahead.passed)
  assert.equal(ahead.next,9)
})

test('№40–41 · первый образ и PV не подтверждают создание ext4 на логическом томе',()=>{
  for(const [no,n] of [[40,11],[41,19]]){
    const state=interrupted(no,n)
    for(const check of ['sudo pvs','sudo lvs','lsblk /dev/loop10'])assert.ok(!run(no,n,check,state).passed)
    const listed=run(no,n,cmd(41,21),state)
    assert.ok(listed.passed)
    assert.match(listed.out,/lvm ext4/)
  }
  verify(41,9,'sudo pvs','lsblk -f /dev/loop10')
  verify(41,14,'sudo pvs','sudo systemctl daemon-reload')
  verify(41,20,'sudo pvs',cmd(41,21))
})

test('№30–41 · после опечатки в конце строки помощь предлагает достижимое продолжение',()=>{
  const failures=[]
  for(let no=30;no<=41;no++){
    const l=lesson(no)
    for(const [i,t] of l.steps.entries()){
      if(t.form)continue
      const start=workState(l,i),r=workRun(l,i,start,t.cmd+' && опечатка')
      if(r.passed||r.state===start)continue
      const state=resume(r)
      const guide=workExample(l,i,state)
      assert.deepEqual(state,r.state)
      if(!guide.cmd||!workRun(l,i,state,guide.cmd).passed)failures.push(no+'.'+(i+1)+' '+t.name)
    }
  }
  assert.deepEqual(failures,[])
})

test('№30–32 · вывод о производительности ограничен измеренными величинами',()=>{
  assert.match(lesson(30).steps[1].text,/время жизни|с момента запуска/)
  assert.match(lesson(31).end[1],/скорост|время ответа/)
  assert.match(lesson(32).end[1],/удал[еёи]|убра/)
  assert.doesNotMatch(lesson(32).end[1],/убери его временный файл/)
  for(const [n,correct] of [[13,cmd(32,13)],[14,cmd(32,14)]]){
    verify(32,n,cmd(32,7),correct)
  }
})

test('№33 · просмотр сборок сохраняет вид путей из домашней папки',()=>{
  const listing=run(33,6)
  assert.match(listing.out,/\/home\/student\/libmissing1\.so\.1/)
  assert.match(listing.out,/\/home\/student\/libmissing2\.so\.2/)
  assert.match(run(33,6,'ls -l ./libmissing1.so.1 ./libmissing2.so.2').out,/\.\/libmissing2\.so\.2/)
})

test('№35–41 · длинная запись --output= у lsblk даёт те же столбцы, что и -o',()=>{
  const sizes='NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS',types='NAME,FSTYPE,UUID,MOUNTPOINTS'
  for(const [no,n,fields] of [[35,1,sizes],[35,14,sizes],[36,1,types],[37,3,types],[39,1,sizes],[41,8,sizes],[41,21,sizes]]){
    const ref=run(no,n,'lsblk -o '+fields)
    const alt=run(no,n,'lsblk --output='+fields)
    assert.ok(ref.passed&&alt.passed,no+'.'+n)
    assert.equal(ref.out,alt.out)
    assert.ok(!run(no,n,'lsblk --output=='+fields).passed)
  }
})

test('№36 · после повторного подключения достаточно прочитать источник по папке',()=>{
  const s=interrupted(36,9),g=workExample(lesson(36),8,s)
  assert.match(g.cmd,/^findmnt/)
  assert.ok(run(36,9,g.cmd,s).passed)
  assert.ok(!run(36,9,'cat /etc/fstab',s).passed)
  assert.ok(run(36,10,'df -h /dev/sdb1').passed)
  assert.ok(!run(36,10,'df -h /dev/sdb2').passed)
})

test('№39 · после пустого вывода wipefs видна проверка каждого выделенного диска',()=>{
  const labels=s=>lesson(39).panels(s).flatMap(([,rows])=>rows).flat().join(' ')
  const one=run(39,2,'sudo wipefs -n /dev/sdb')
  assert.ok(!one.passed&&!one.bad)
  assert.match(labels(one.state),/1 из 2/)
  const pair=run(39,2,'sudo wipefs /dev/sdc',one.state)
  assert.ok(pair.passed)
  assert.match(labels(pair.state),/2 из 2/)
  assert.doesNotMatch(labels(run(39,3,null,pair.state).state),/нет сигнатур/i)
})

test('№40 · резерв места и точный размер экстента проверяются до записи',()=>{
  const sparse=run(40,3,'truncate -s 200M /tmp/disk1.img')
  assert.ok(sparse.bad&&!sparse.state.files.length)
  assert.match(sparse.advice,/разреженн|выделени/)
  for(const size of ['','-s 4M ']){
    const rounded=run(40,7,'sudo vgcreate '+size+'vg_daymayr /dev/loop10 /dev/loop11')
    assert.ok(!rounded.passed&&!rounded.state.vg)
    assert.match(rounded.advice,/152/)
  }
  assert.ok(run(40,7,'sudo vgcreate --physicalextentsize=2m vg_daymayr /dev/loop11 /dev/loop10').passed)
  assert.ok(run(41,17,cmd(41,17)).passed)
})

// Exercise future commands too, including a stop midway through a multi-step
// line. Deduplicate identical checkpoints before walking the rest of the lesson.
test('№30–41 · после ранней команды можно закончить урок по одному действию без сброса',t=>{
  let probes=0,states=0
  for(let no=30;no<=41;no++){
    const l=lesson(no),seen=new Set()
    for(const [i,step] of l.steps.entries()){
      if(step.form)continue
      const start=workState(l,i),commands=new Set([step.cmd+' && опечатка'])
      for(const later of l.steps.slice(i+1)){
        if(later.form)continue
        for(const line of [later.cmd,...later.cmd.split(' && ')])if(line!==step.cmd)commands.add(line)
      }
      const chain=[]
      for(const adjacent of l.steps.slice(i,i+5)){
        if(adjacent.form||adjacent!==step&&adjacent.set)break
        for(const piece of adjacent.cmd.split(' && ')){
          if(chain.length===8)break
          chain.push(piece)
          const line=chain.join(' && ')
          if(line===step.cmd)continue
          if(chain.length>1)commands.add(line)
          if(chain.length<8)commands.add(line+' && опечатка')
        }
      }
      for(const line of commands){
        probes++
        const first=workRun(l,i,start,line)
        if(!first.passed&&JSON.stringify(first.state)===JSON.stringify(start))continue
        let j=first.passed?first.next??i+1:i
        let state=first.passed?workEnter(l,j,resume(first)):resume(first)
        const key=j+JSON.stringify(state)
        if(seen.has(key))continue
        seen.add(key)
        states++
        while(j<l.steps.length){
          const guide=workExample(l,j,state)
          const label=no+'.'+(i+1)+' · '+line+' → '+(j+1)
          assert.ok(guide.cmd,label+' · '+guide.recovery)
          let result
          for(const input of guide.form?[guide.cmd]:guide.cmd.split(' && ')){
            result=workRun(l,j,state,input)
            state=result.state
            if(result.passed||result.bad)break
          }
          assert.ok(result.passed,label+' · '+result.advice)
          const next=result.next??j+1
          assert.ok(next>j&&next<=l.steps.length,label)
          state=workEnter(l,next,state)
          j=next
        }
      }
    }
  }
  t.diagnostic(probes+' входов, '+states+' различных продолжений')
})

test('№39 · после добавления замены проверяют её в массиве без повторного поиска пустого диска',()=>{
  const add=cmd(39,17).split(' && ')[0],line=cmd(39,16)+' && '+add
  const joined=run(39,16,line)
  assert.ok(joined.passed&&joined.state.phase==='recovery')
  assert.ok(!joined.next)
  const interrupted=run(39,16,line+' && опечатка')
  assert.ok(!interrupted.passed)
  const guide=workExample(lesson(39),15,resume(interrupted))
  assert.equal(guide.cmd,'cat /proc/mdstat')
  const view=run(39,16,guide.cmd,resume(interrupted))
  assert.ok(view.passed)
  assert.match(view.out,/recovery/)
  assert.equal(view.next,17)
  assert.ok(!run(39,16,'cat /proc/mdstat').passed)
})

test('№31 и №32 · опережающая правка с неверным приоритетом остаётся поправимой',()=>{
  for(const ni of [4,18]){
    const launched=run(31,10,'nice -n '+ni+' /opt/scripts/cleaner.sh &')
    const guide=workExample(lesson(31),9,resume(launched))
    assert.ok(guide.cmd.startsWith('ps -p 3260'))
    assert.equal(guide.cmd.includes('sudo'),ni>15)
    assert.ok(run(31,10,guide.cmd,resume(launched)).passed)
  }
  const changed=run(32,9,cmd(32,9)+' && ionice -c2 -n6 -p4381')
  const guide=workExample(lesson(32),8,resume(changed))
  assert.ok(guide.cmd)
  const fixed=run(32,9,guide.cmd,resume(changed))
  assert.ok(fixed.passed)
  assert.equal(fixed.state.level,7)
})
