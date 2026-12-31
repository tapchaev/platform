// Команды — только ввод моделей в памяти Node.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter12} from '../school/workshops/12.mjs'
import {chapter13} from '../school/workshops/13.mjs'
import {chapter14} from '../school/workshops/14.mjs'
import {chapter15} from '../school/workshops/15.mjs'
import {business} from '../school/homework/business.mjs'
import {workEnter,workRun,workState} from '../school/workshops/engine.mjs'

const models={...chapter12(),...chapter13(),...chapter14(),...chapter15()}
const ids={42:39,43:16,44:8,45:9,46:30,47:14,48:15,49:49}
function exercise(no,name){
  const lesson=models[ids[no]]
  const i=lesson.steps.findIndex(t=>t.name===name)
  assert.notEqual(i,-1,no+' · '+name)
  const step=lesson.steps[i],start=workState(lesson,i)
  function attempt(pass,line=step.cmd,state=start){
    const saved=structuredClone(state)
    const result=workRun(lesson,i,state,line)
    assert.deepEqual(state,saved,'Изменён входной объект')
    assert.equal(result.passed,pass,no+' · '+name+' · '+line+' · '+result.advice)
    if(!pass)assert.ok(result.advice,line)
    return result
  }
  return {step,start,yes:(...args)=>attempt(true,...args),no:(...args)=>attempt(false,...args),
    next:r=>workEnter(lesson,i+1,r.state),view:(s=start)=>lesson.panels(s).map(([,rows])=>rows.map(row=>row[1]).join('\n')).join('\n')}
}

for(const [no,id] of Object.entries(ids))test(no+' · полный проход, возврат к шагу и ввод по частям',()=>{
  const lesson=models[id]
  assert.ok(lesson.steps.filter(t=>t.help==='show').length<lesson.steps.length/2)
  assert.ok(lesson.steps.filter(t=>t.help==='alone').length>=2)
  assert.equal(lesson.steps.at(-1).help,'alone')
  let state=workEnter(lesson,0,lesson.start)
  for(const [i,t] of lesson.steps.entries()){
    const label=no+' · '+(i+1)+' · '+t.name
    assert.deepEqual(state,workState(lesson,i),label)
    assert.ok(t.text.length<=215&&(t.help==='show'?t.parts?.length:t.hint),label)
    assert.ok(!t.pass(state,''),label)
    if(t.form)assert.equal(t.cmd.split('|').length,t.form.length,label)
    const pair=lesson.panels(state)
    assert.equal(pair.length,2,label)
    for(const [,rows] of pair){
      assert.ok(rows.length>=2&&rows.length<=5,label)
      for(const [,value] of rows)assert.ok(typeof value==='string'&&!value.includes('undefined'),label)
    }
    for(const wrong of ['неверно','неверно && '+t.cmd,'__proto__']){
      const r=workRun(lesson,i,state,wrong)
      assert.ok(!r.passed&&r.advice,label)
    }
    const whole=workRun(lesson,i,state,t.cmd)
    assert.ok(whole.passed,label+' · '+whole.advice)
    const commands=t.form?[t.cmd]:t.cmd.split(' && ')
    for(const [j,line] of commands.entries()){
      assert.ok(line.length<=160,label)
      const r=workRun(lesson,i,state,line)
      assert.equal(r.passed,j===commands.length-1,label+' · '+r.advice)
      state=r.state
    }
    assert.deepEqual(state,whole.state,label)
    state=workEnter(lesson,i+1,state)
  }
  assert.deepEqual(state,workState(lesson,lesson.steps.length))
})

// Состояние перед формой включает все её предпосылки. Проверяем тот же ввод
// в консоли даже для серий форм, между которыми нет командной строки.
for(const [no,id] of Object.entries(ids))test(no+' · редактор не открывается из командной строки, в том числе после &&',()=>{
  const lesson=models[id],{steps}=lesson
  const read=({44:'systemctl is-active asterisk',45:'cat /etc/debian_version'})[no]||'hostname'
  for(const [i,t] of steps.entries()){
    if(!t.form)continue
    const state=workState(lesson,i)
    const n=steps[i-1]&&!steps[i-1].form?i-1:steps.findIndex(s=>!s.form)
    for(const input of [t.cmd,read+' && '+t.cmd]){
      const r=workRun(lesson,n,state,input)
      assert.deepEqual(r.state,state,t.name+' · '+input)
      assert.ok(!r.passed&&r.advice,t.name+' · '+input)
    }
    if(n===i-1){
      const start=workState(lesson,n),cmd=steps[n].cmd
      const first=workRun(lesson,n,start,cmd)
      const combined=workRun(lesson,n,start,cmd+' && '+t.cmd)
      assert.deepEqual(combined.state,first.state,t.name+' · после команды предыдущего шага')
      assert.equal(combined.next,undefined,t.name)
      // A host-key question stops the shell line before the interactive answer.
      if(first.state.challenge)assert.deepEqual(combined,first)
      else if(!first.bad)assert.ok(!combined.passed&&combined.advice,t.name)
    }
  }
})
test('42–49 · редактор не выполняет постороннюю команду консоли',()=>{
  for(const [no,name,command] of [
    [42,'Ответ фотографу','hostname'],
    [43,'Новое поручение','exit'],
    [44,'Локальные телефоны','systemctl status asterisk'],
    [45,'Учебная установка','uname -m'],
    [46,'Три ящика','nproc'],
    [46,'Скрипт аудита','hostname'],
    [47,'Какую границу нарушили',exercise(47,'Новый риск для базы').step.cmd],
    [48,'Связь в обе стороны',exercise(48,'Собственный ключ').step.cmd],
    [49,'Проверь исправление',exercise(49,'Первый визит с проверкой').step.cmd]
  ]){
    const t=exercise(no,name),r=t.no(command)
    assert.deepEqual(r.state,t.start,name)
    assert.equal(r.out,'',name)
  }
})
test('43–49 · конвейеры, выражение grep и вложенная команда UserParameter остаются в консоли',()=>{
  for(const [no,name] of [[43,'Оставь записку'],[46,'Только местные порты'],[47,'Кого пускает агент'],
    [48,'Фотографии не появились'],[48,'Успевает ли обработчик'],[48,'Проверь счётчик вручную'],[48,'Собственный ключ'],
    [49,'Три службы'],[49,'Драйвер базы'],[49,'Исправь местное имя']]){
    const t=exercise(no,name)
    assert.ok(!t.step.form&&t.step.cmd.includes('|'))
    assert.ok(t.yes().out,name)
  }
  const queue=exercise(48,'Успевает ли обработчик')
  assert.equal(queue.yes('ls -1 /var/photostock/queue/|wc --lines').out,'12')
  assert.match(exercise(48,'Фотографии не появились').yes('pgrep -fa image_processor.py').out,/python3/)
})
for(const [no,name,units] of [
  [42,'Обнови индекс',['nginx']],[42,'Подготовь витрину',['nginx']],
  [47,'Сервер, за которым следим',['zabbix-agent','mariadb']],
  [49,'Подготовь Ubuntu',['nginx','mariadb','php8.3-fpm']]
])test(no+' · '+name+' · is-active не диагностирует отсутствие пакета',()=>{
  const task=exercise(no,name)
  for(const unit of units){
    for(const suffix of ['','.service']){
      const r=task.no('systemctl is-active '+unit+suffix+' && '+task.step.cmd)
      assert.equal(r.out,'inactive')
      assert.ok(r.bad)
      assert.match(r.advice,/inactive/)
      assert.deepEqual(r.state,task.start)
    }
    if(no!==49){
      const status=task.no('systemctl status '+unit)
      assert.equal(status.out,'Unit '+unit+'.service could not be found.')
      assert.deepEqual(status.state,task.start)
    }
    assert.deepEqual(task.no('sudo systemctl start '+unit).state,task.start)
  }
  assert.equal(task.no('systemctl is-active unknown.service').out,'')
})
test('42, 47, 49 · установленная служба бывает остановлена, смешанный запрос сохраняет порядок',()=>{
  const stock=exercise(42,'Другая машина').yes('systemctl is-active nginx.service')
  assert.equal(stock.out,'inactive')
  assert.ok(stock.bad)
  assert.equal(exercise(42,'Разметка в Linux').no('systemctl is-active nginx').out,'active')
  const db=exercise(47,'Имя настоящего процесса')
  assert.equal(db.no('systemctl is-active mariadb').out,'active')
  assert.equal(db.no('systemctl is-active zabbix-agent').out,'inactive')
  assert.equal(exercise(47,'Проверь службу').yes().out,'active')
  const ubuntu=exercise(49,'Подготовь Ubuntu'),services=exercise(49,'Три службы')
  const line='systemctl is-active php8.3-fpm.service nginx mariadb'
  assert.equal(services.no(line).out,'inactive\ninactive\ninactive')
  const partial=ubuntu.no('sudo apt update && sudo apt install nginx && sudo systemctl start nginx')
  const mixed=ubuntu.no(line+' && hostname',partial.state)
  assert.equal(mixed.out,'inactive\nactive\ninactive\nfinal-01')
  assert.equal(mixed.bad,false)
  assert.equal(exercise(49,'Чья это страница').no(line).out,'active\nactive\nactive')
})
test('42 · обновление индекса и оба пакета одной строкой закрывают два шага',()=>{
  const update=exercise(42,'Обнови индекс'),install=exercise(42,'Подготовь витрину')
  const lesson=models[39]
  for(const line of ['sudo apt update && sudo apt install nginx htop','sudo apt-get update && sudo apt-get install -y htop && sudo apt install nginx']){
    const done=update.yes(line)
    assert.equal(lesson.steps[done.next]?.name,'Разметка в Linux')
    assert.deepEqual(workEnter(lesson,done.next,done.state),workState(lesson,15))
    install.no('whoami',done.state)
    update.no(line+' && неизвестно')
  }
  const partial=update.yes('sudo apt update && sudo apt install nginx')
  assert.equal(partial.next,undefined)
  const pending=update.next(partial)
  install.no('whoami',pending)
  install.yes('sudo apt install htop',pending)
})
test('42 · число без суффикса читается только в единицах поля',()=>{
  const boot=exercise(42,'Два раздела загрузки'),data=exercise(42,'Отдели данные'),swap=exercise(42,'Заверши черновик')
  assert.match(boot.step.form[1][1],/МиБ/)
  for(const i of [1,3])assert.match(data.step.form[i][1],/ГиБ/)
  assert.match(swap.step.form[1][1],/ГиБ/)
  boot.yes('ESP|512|ext4|537 MB')
  boot.no('ESP|537|ext4|512')
  for(const line of ['/home|10|/var|40','/home|10240 МиБ|/var|40960 MiB','/home|10737 МБ|/var|42950 МБ']){
    assert.match(data.view(data.yes(line).state),/\/home 10 ГиБ · \/var 40 ГиБ/)
  }
  for(const line of ['/home|10240|/var|40960','/home|10737|/var|42950','/home|10 МБ|/var|40 ГиБ']){
    assert.ok(!data.no(line).state.data)
  }
  swap.no('swap|2048|/|остаток')
  swap.yes('swap|2147 МБ|/|остаток')
  exercise(42,'Обнови индекс').yes('sudo apt-get update')
  exercise(42,'Реальный запас').yes('df --human-readable')
})
test('42 · объяснение зависит от того, какой каталог остался на корне',()=>{
  const data=exercise(42,'Отдели данные')
  for(const [picked,left] of [['/var/www','/var/log'],['/var/log','/var/www']]){
    const r=data.no('/home|10|'+picked+'|40')
    assert.equal(r.field,'service')
    assert.ok(r.advice.includes(left),r.advice)
    assert.deepEqual(r.state,data.start)
    data.yes(undefined,r.state)
  }
})
test('42 · df с типами сохраняет набор устройств и область замера',()=>{
  const all=exercise(42,'Реальный запас'),site=exercise(42,'Поместится ли коллекция')
  const rows=all.yes().out.split('\n').map(line=>line.split(/\s+/))
  for(const flags of ['-hT','-Th','-h -T','-T -h','--human-readable --print-type']){
    const table=all.yes('df '+flags).out.split('\n').map(line=>line.split(/\s+/))
    assert.deepEqual(table.map(row=>row.splice(1,1)[0]),['Type','ext4','vfat','ext4','ext4','ext4','iso9660'])
    assert.deepEqual(table,rows)
  }
  for(const wrong of ['df -T','df -hTx','df -hT /home /var/www'])assert.equal(all.no(wrong).out,'')
  assert.ok(!site.no('df -Th /var').state.spaceChecked)
  const result=site.yes('df -hT /var/www/')
  assert.equal(result.out.split('\n').length,2)
  assert.match(result.out,/sda4\s+ext4\s+40G.*7\.0G.*\/var$/)
  assert.ok(result.state.spaceChecked)
})
test('42 · разделы до записи, отказ сохраняет черновик',()=>{
  const t=exercise(42,'Проверка перед записью')
  for(const part of ['ESP','/boot','/home','/var','swap','/ ≈ 27'])assert.ok(t.view().includes(part))
  assert.ok(models[39].panels(t.start)[1][1].length<=3)
  assert.deepEqual(t.no('install-01|нет').state,t.start)
  assert.ok(!t.no('stock-02|да').state.written)
  assert.ok(t.yes().state.written)
})
test('42 · отдельно прочитать, определить узкое право и подключить панель',()=>{
  const review=exercise(42,'Что получит права'),right=exercise(42,'Границы доступа'),launch=exercise(42,'Свяжи с панелью')
  const read='cat /mnt/setup.sh',execute=launch.step.cmd
  assert.match(review.step.parts[0][1],/автоматически/)
  const preview=review.yes()
  assert.match(right.no('q',review.next(preview)).advice,/закрыт/)
  for(const line of [execute,read+' && '+execute,read+' && выключение && '+execute]){
    const r=review.no(line)
    assert.ok(!r.state.ssh&&!r.state.approved)
  }
  const inspected=review.yes(read)
  assert.match(inspected.out,/NOPASSWD: .*poweroff --no-block/)
  assert.match(right.view(),/NOPASSWD[\s\S]+poweroff/)
  for(const wrong of ['любые команды','перезагрузка','да',execute])assert.ok(!right.no(wrong).state.ssh)
  const allowed=right.yes('poweroff',review.next(inspected))
  assert.ok(allowed.state.approved&&!allowed.state.ssh)
  launch.no('whoami')
  assert.ok(launch.yes(execute,right.next(allowed)).state.ssh)
})
test('42 · столбцы диска и решение о месте по замеру',()=>{
  const tree=exercise(42,'Разметка в Linux')
  const short=tree.no('lsblk')
  assert.doesNotMatch(short.out,/ext4|FSTYPE/)
  assert.match(short.advice,/FSTYPE/)
  const keys=['NAME','SIZE','FSTYPE','MOUNTPOINTS']
  for(const key of keys)assert.ok(tree.no('lsblk -o '+keys.filter(v=>v!==key).join(',')).advice.includes(key))
  const out=tree.yes('lsblk --output=FSTYPE,NAME,SIZE,TYPE,MOUNTPOINT').out
  assert.match(out,/^FSTYPE.*NAME.*SIZE.*TYPE.*MOUNTPOINT/)
  assert.match(out,/swap.*sda5.*2G.*\[SWAP\]/)
  assert.match(tree.yes('lsblk -o +FSTYPE').out,/MAJ:MIN.*FSTYPE/)
  assert.doesNotMatch(tree.yes(tree.step.cmd+' /dev/sda').out,/sr1/)
  const stock=exercise(42,'Другая машина'),restore=exercise(42,'Восстанови ответ')
  const down=stock.yes()
  assert.equal(down.out,'inactive')
  const [start,http]=restore.step.cmd.split(' && ')
  assert.match(restore.no(http,stock.next(down)).out,/Connection refused/)
  const early=stock.no('df -h /var/www')
  const observed=stock.yes('systemctl status nginx',early.state)
  assert.ok(restore.yes(undefined,stock.next(observed)).state.active)
  const live=restore.no(start,stock.next(down))
  restore.no('systemctl is-active nginx',live.state)
  assert.match(restore.yes(http,live.state).out,/200 OK/)
  const space=exercise(42,'Поместится ли коллекция'),reply=exercise(42,'Ответ фотографу')
  space.no('df -h')
  space.no('df -h /var')
  const measured=space.yes('df --human-readable /var/www/')
  assert.match(measured.out,/7\.0G/)
  reply.no('да')
  reply.no('нет',{...reply.start,spaceChecked:false})
  reply.yes('нет',space.next(measured))
})

test('43 · потеря пакетов и восстановление связи с соседом',()=>{
  const probe=exercise(43,'Почему нет ответа')
  probe.no('ping -c 4 10.10.10.2')
  const lost=probe.yes()
  assert.match(lost.out,/4 packets transmitted, 0 received, 100% packet loss/)
  assert.match(probe.view(probe.next(lost)),/0 из 4 · потери 100%/)
  assert.match(probe.view(exercise(43,'Повтори пробу').yes().state),/4 из 4 · потери 0%/)
  const addr=exercise(43,'Адрес приложения')
  assert.equal(addr.yes('hostname -I').out,'10.10.10.2')
  assert.match(addr.yes('ip -4 addr show dev ens19').out,/inet 10\.10\.10\.2\/24/)
  assert.match(addr.yes('ip -br addr').out,/ens19\s+UP/)
})
test('43 · после отказа от SSH панель переживает обновление и отличает закрытый запрос от нового',()=>{
  const t=exercise(43,'Узнай сервер')
  const cancelled=JSON.parse(JSON.stringify(t.no('no').state))
  assert.match(t.view(cancelled),/вход отменён/i)
  assert.match(t.view(cancelled),/запрос закрыт/i)
  assert.match(t.view(cancelled),/ssh student@10\.10\.10\.2/)
  assert.deepEqual(t.no('yes',cancelled).state,cancelled)
  const again=t.no('ssh student@10.10.10.2',cancelled)
  assert.doesNotMatch(t.view(again.state),/отменён|закрыт/i)
  assert.equal(t.view(again.state),t.view())
  assert.equal(t.yes('yes',again.state).state.side,'ssh')
})
test('43 · exit и logout завершают удалённую строку без исполнения хвоста в db-server',()=>{
  const leave=exercise(43,'Вернись на базу'),read=exercise(43,'Чтение с другой машины')
  for(const exit of ['exit','logout']){
    const earlier=leave.yes(exit+' && '+read.step.cmd)
    assert.equal(earlier.next,undefined)
    assert.doesNotMatch(earlier.out,/Сеть работает/)
    const session=read.no('ssh student@10.10.10.2',leave.next(earlier))
    assert.equal(session.state.side,'ssh')
    const onlyExit=read.no(exit+'&&'+read.step.cmd.replaceAll("'",'"'),session.state)
    assert.equal(earlier.bad,false)
    assert.equal(onlyExit.bad,false)
    assert.equal(onlyExit.state.side,'db')
    assert.match(onlyExit.out,/Connection .* closed/)
    assert.doesNotMatch(onlyExit.out,/Сеть работает/)
    assert.match(onlyExit.advice,/отдельн|новой строк/i)
    assert.equal(read.yes(undefined,onlyExit.state).out,'Сеть работает!')
  }
})
test('43 · SSH останавливает цепочку, повторный вход и возврат восстанавливают оба отпечатка',()=>{
  const login=exercise(43,'Первый вход'),verify=exercise(43,'Узнай сервер')
  const prompt=login.yes(login.step.cmd+' && yes')
  assert.equal(prompt.bad,false)
  assert.ok(prompt.state.challenge&&!prompt.state.known)
  assert.deepEqual(login.next(prompt),verify.start)
  const hashes=models[16].panels(verify.start)[0][1].map(row=>row[1]).join('\n').match(/SHA256:\S+/g)
  assert.equal(hashes.length,2)
  assert.equal(hashes[0],hashes[1])
  verify.no('hostname')
  assert.ok(!verify.no('yes',{...verify.start,trustedKey:'SHA256:other'}).state.known)
  const cancel=verify.no('no')
  assert.match(cancel.advice,/повтори .*ssh/i)
  assert.match(verify.no('yes',cancel.state).advice,/ssh student@/)
  const chain=verify.no(login.step.cmd+' && yes',cancel.state)
  assert.ok(!chain.state.known)
  const retry=verify.no(login.step.cmd,cancel.state)
  assert.ok(retry.state.challenge&&!retry.state.known)
  assert.equal(verify.yes(hashes[0],retry.state).state.side,'ssh')
  assert.ok(verify.yes('yes').state.known)
})
test('43 · интерактивный ответ SSH целиком принадлежит клиенту',()=>{
  const login=exercise(43,'Первый вход'),verify=exercise(43,'Узнай сервер')
  const waiting=login.next(login.yes())
  for(const input of ['yes && hostname','yes&&hostname','no && hostname',waiting.trustedKey+' && hostname']){
    const r=verify.no(input,waiting)
    assert.deepEqual(r.state,waiting)
    assert.doesNotMatch(r.out,/Welcome|app-server/)
    assert.match(r.advice,/отдельн/)
    assert.equal(verify.yes('yes',r.state).state.side,'ssh')
  }
})
test('43 · удалённое чтение подтверждает записку и актуальный архив',()=>{
  const pack=exercise(43,'Обнови копию'),list='tar -tf /tmp/blog_backup.tar.gz'
  assert.doesNotMatch(pack.no(list).out,/contact\.html/)
  const fresh=pack.no('tar -czf /tmp/blog_backup.tar.gz -C /var/www blog')
  assert.match(pack.yes(list,fresh.state).out,/blog\/contact\.html/)
  const t=exercise(43,'Чтение с другой машины')
  assert.match(t.step.text,/sudo -n.*отказ/)
  t.no('hostname')
  t.no(t.step.cmd,{...t.start,backup:{}})
  assert.equal(t.yes().out,'Сеть работает!')
})

test('43 · архив по примеру урока 4 содержит пути без начального слеша',()=>{
  const draft=exercise(43,'Пробный архив'),fresh=exercise(43,'Обнови копию')
  const make='tar -czf /tmp/blog_backup.tar.gz /var/www/blog/',list='tar -tzf /tmp/blog_backup.tar.gz'
  const first=draft.yes(make)
  assert.match(first.out,/Removing leading/)
  assert.doesNotMatch(fresh.no(list,first.state).out,/contact\.html/)
  fresh.no(make.replace('/blog/','/'))
  fresh.no(make.replace('/blog/','/blog/other'))
  const saved=fresh.no(make)
  assert.deepEqual(fresh.yes(list,saved.state).out.split('\n'),['var/www/blog/','var/www/blog/index.html','var/www/blog/about.html','var/www/blog/contact.html'])
  fresh.yes(make+' && '+list)
})
test('43 · sudo не может завершить текущую оболочку SSH',()=>{
  const leave=exercise(43,'Вернись на базу'),read=exercise(43,'Чтение с другой машины')
  for(const exit of ['exit','logout']){
    const wrong=leave.no('sudo '+exit+' && hostname')
    assert.deepEqual(wrong.state,leave.start)
    assert.match(wrong.advice,/оболоч/)
    assert.doesNotMatch(wrong.out,/logout|closed|db-server/)
    read.no(undefined,wrong.state)
    const done=leave.yes(exit,wrong.state)
    assert.equal(done.state.side,'db')
    read.yes(undefined,leave.next(done))
  }
})
test('44 · is-active сообщает только состояние, отсутствие юнита устанавливает status',()=>{
  const t=exercise(44,'Есть ли станция')
  for(const cmd of ['systemctl is-active asterisk.service','sudo systemctl is-active asterisk']){
    const short=t.no(cmd)
    assert.equal(short.out,'inactive')
    assert.match(short.advice,/status/)
    assert.deepEqual(short.state,t.start)
    assert.match(t.yes('systemctl status asterisk.service --no-pager',short.state).out,/could not be found/)
  }
  const install=exercise(44,'Установи АТС')
  const started=install.no('sudo apt update && sudo apt install asterisk && systemctl is-active asterisk')
  assert.match(started.out,/\nactive$/)
  install.yes('systemctl status asterisk',started.state)
})
test('44 · компактные настройки SIP, RTP, NAT и плана набора',()=>{
  const wrong=['coffee-udp|0.0.0.0:5060|127.0.0.1','16000|16012','yes|yes',
    'coffee-internal|101,103,102',models[8].steps[6].cmd.replace(',20)',',30)')]
  const config=models[8].steps.slice(2,7)
  assert.ok(config.filter(t=>t.help==='show').length<=3)
  for(const [i,t] of config.entries()){
    const task=exercise(44,t.name)
    assert.ok(t.form.length<=3)
    task.no(wrong[i])
    task.yes()
  }
  const status=exercise(44,'Проверь службу')
  status.no('systemctl status nginx')
  assert.match(status.yes('systemctl status asterisk').out,/active \(running\)/)
  assert.match(status.yes('systemctl status asterisk --no-pager').out,/active \(running\)/)
})
test('44 · статус засчитывается в той же строке только после перезапуска',()=>{
  const t=exercise(44,'Примени изменения'),restart=t.step.cmd
  const status='sudo systemctl status asterisk.service --no-pager'
  const done=t.yes(restart+' && '+status)
  assert.match(done.out,/active \(running\)/)
  assert.equal(models[8].steps[done.next]?.name,'Проверь порты')
  for(const line of [restart,status+' && '+restart,restart+' && systemctl is-active asterisk']){
    assert.equal(t.yes(line).next,undefined)
  }
  assert.equal(t.no(restart+' && '+status+' && неизвестно').next,undefined)
})
test('44 · обе проверки обязательны в любом порядке, по одной и в цепочке',()=>{
  for(const name of ['Проверь порты','Кто может звонить']){
    const t=exercise(44,name),pair=t.step.cmd.split(' && ')
    for(const [a,b] of [pair,[...pair].reverse()]){
      const partial=t.no(a)
      t.no(a,partial.state)
      const complete=t.yes(b,partial.state)
      assert.deepEqual(t.yes(a+' && '+b).state,complete.state)
    }
  }
  const routes=exercise(44,'Кто может звонить')
  routes.no(routes.step.cmd.replace('show coffee-internal','show 101@coffee-internal'))
})
test('44 · состояние профилей совпадает с обоими плечами до и после отбоя',()=>{
  const ring=exercise(44,'Передай заказ'),live=exercise(44,'Два канала'),idle=exercise(44,'После отбоя')
  const endpoints='sudo asterisk -rx "pjsip show endpoints"'
  const conversation=live.yes(endpoints+' && '+live.step.cmd,ring.next(ring.yes()))
  assert.match(conversation.out,/101 +In use\nEndpoint: +102 +In use\nEndpoint: +103 +Unavailable/)
  assert.match(conversation.out,/2 active channels\n1 active call/)
  const hung=idle.yes(endpoints+' && '+idle.step.cmd,live.next(conversation))
  assert.equal(hung.out.match(/Not in use/g).length,2)
  assert.match(hung.out,/0 active channels/)
  const reverse=exercise(44,'Подтверди разговор')
  assert.match(reverse.yes(reverse.step.cmd+' && '+endpoints).out,/102 +In use/)
  assert.ok(!ring.no('constructor|102|Ответить').state.call)
})
test('44 · видны контакты обоих клиентов, занятый порт не даёт регистрацию',()=>{
  const second=exercise(44,'Второй софтфон')
  assert.match(second.view(),/101\/sip:101@127\.0\.0\.1:5091/)
  assert.doesNotMatch(second.view(),/102\/sip:/)
  for(const port of [5070,5091,16000,16011])assert.deepEqual(second.no('102|127.0.0.1:5070|'+port).state.contacts,{101:5091})
  const contacts=exercise(44,'Два контакта')
  const r=contacts.yes(undefined,second.yes('102|127.0.0.1:5070|5095').state)
  assert.match(r.out,/Contact:  102\/sip:102@127\.0\.0\.1:5095/)
  assert.match(contacts.view(contacts.next(r)),/101\/sip:.*\n102\/sip:.*5095/)
})
test('44 · после ошибочного звонка можно дать отбой и исправиться без сброса',()=>{
  for(const [name,wrong] of [['Передай заказ','102|101|Ответить'],['Пропущенный вызов','101|103|Ответить'],['Обратный вызов','101|102|Ответить']]){
    const t=exercise(44,name)
    assert.match(t.step.form.at(-1)[1],/Отбой/)
    const r=t.no(wrong)
    assert.ok(r.state.call)
    assert.match(t.no(t.step.cmd,r.state).advice,/Отбой/)
    const hung=t.no('||Отбой',r.state)
    assert.equal(hung.state.call,'')
    t.yes(undefined,hung.state)
  }
  const finish=exercise(44,'Освободи линию')
  finish.no('Ответить')
  const r=finish.yes()
  assert.equal(r.state.call,'')
  assert.deepEqual(r.state.contacts,finish.start.contacts)
})
test('45 · обе панели применения требуют действие панели, команды остаются в консоли',()=>{
  for(const [name,target] of [['Сохрани и примени','ivr'],['Включи новую схему','hours']]){
    const t=exercise(45,name)
    for(const input of ['fwconsole reload','sudo fwconsole reload']){
      const r=t.no(input)
      assert.equal(r.field,'action')
      assert.match(r.advice,/Apply Config/)
      assert.doesNotMatch(r.advice,/sudo/)
      assert.deepEqual(r.state,t.start)
    }
    assert.equal(t.yes('Apply Config').state.applied,target)
    const cli=models[9].run(t.start,'sudo fwconsole reload',false)
    assert.equal(cli.patch.applied,target)
    assert.match(cli.out,/Reload Complete/)
    assert.ok(!models[9].run(t.start,'fwconsole reload',false).patch)
  }
})
test('45 · запуск SSH и проверка cloud-init выполняются в разных оболочках',()=>{
  const login=exercise(45,'Внутренняя машина'),check=exercise(45,'Проверь платформу')
  assert.equal(login.step.cmd,'~/pbx')
  assert.match(models[9].prompt(login.start),/@pbx-01/)
  for(const line of ['cloud-init status --wait','~/pbx && cloud-init status --wait','/home/student/pbx&&cloud-init status --wait']){
    const r=login.no(line)
    assert.ok(!r.state.initialized&&!r.state.guest)
    assert.doesNotMatch(r.out,/status: done/)
    assert.match(r.advice,/Ubuntu/)
  }
  const guest=login.next(login.yes())
  assert.match(models[9].prompt(guest),/@debian-pbx/)
  assert.ok(guest.guest&&!guest.initialized)
  const ready=check.no('cloud-init status --wait',guest)
  assert.ok(ready.state.initialized)
  assert.match(ready.out,/status: done/)
  check.yes('uname -m && cat /etc/debian_version',ready.state)
})
test('45 · инициализация, версия и архитектура обязательны, допустим любой порядок проверок платформы',()=>{
  const t=exercise(45,'Проверь платформу')
  const ready=t.no('cloud-init status --wait')
  const arch=t.no('uname -m',ready.state),version=t.no('cat /etc/debian_version',ready.state)
  assert.match(arch.advice,/версию/)
  assert.match(version.advice,/архитектуру/)
  t.no('uname -m && uname -m',ready.state)
  t.no('cat /etc/debian_version && uname -m')
  exercise(45,'Учебная установка').no(undefined,arch.state)
  t.yes('cat /etc/debian_version',arch.state)
  t.yes('dpkg --print-architecture',version.state)
  assert.equal(exercise(45,'Какая версия').yes('fwconsole -V').out,'FW Console 17.0.19')
})
test('45 · подписи отделов закреплены за номерами и видны на пути звонка',()=>{
  for(const [name,wrong] of [['Менеджер','201|Продажи|Enabled|15'],['Продажи','202|Доставка|Enabled|15'],['Доставка','203|Продажи|Enabled|15']]){
    const t=exercise(45,name),bad=t.no(wrong)
    assert.deepEqual(bad.state,t.start)
    assert.match(bad.advice,/подпис/i)
    assert.ok(t.view(t.yes(undefined,bad.state).state).includes(name))
  }
  const sales=exercise(45,'Продажи не ответили'),shipping=exercise(45,'Другой отдел')
  assert.match(sales.yes().state.last,/202.*Продажи.*15 с.*почта 202/)
  assert.match(shipping.yes().state.last,/203.*Доставка.*ответ/)
  const evening=exercise(45,'Вечерняя ошибка')
  const state=evening.next(evening.yes())
  assert.match(models[9].panels(state)[0][1][0][1],/20:00.*IVR/)
  assert.match(exercise(45,'После закрытия').step.text,/20:00.*меню/)
  const closed=exercise(45,'Повтори вечерний тест')
  assert.match(closed.no('пт|09:59|нет|нет').state.last,/почта 201.*Менеджер/)
  assert.match(closed.no('пт|10:00|1|да').state.last,/202.*Продажи/)
})
test('45 · язык АТС и записи видны вместе, обе ветки и граничная минута различаются',()=>{
  const audio=exercise(45,'Верни записи')
  assert.match(audio.view(),/ищет en · файлы только ru/)
  audio.no('welcome|closed|ru')
  assert.match(audio.view(audio.yes().state),/файлы ru и en/)
  const hours=exercise(45,'Последняя минута')
  hours.no('График|пн|сб|10:00|20:00')
  hours.yes()
  exercise(45,'Другой отдел').yes('сб|19:59|2|да')
  const evening=exercise(45,'Повтори вечерний тест')
  evening.no('пн|19:59|нет|нет')
  evening.no('пн|20:00|2|нет')
  assert.match(evening.yes().state.last,/почта 201/)
  const off=exercise(45,'Выходной')
  for(const wrong of ['вс|12:00|1|да','вс|12:00|1|нет','вс|12:00|нет|да','сб|12:00|нет|нет','вс|12:01|нет|нет'])off.no(wrong)
  assert.match(off.yes('sun|12:00|no|no').state.last,/Объявление → почта 201/)
})
test('46 · логин каждого ящика должен соответствовать подписи в редакторе',()=>{
  const t=exercise(46,'Три ящика')
  for(const [field,input] of [['one','manager|sales|director'],['two','director|manager|sales'],['three','director|sales|sales']]){
    const r=t.no('daymayr.test|'+input)
    assert.equal(r.field,field)
    assert.deepEqual(r.state,t.start)
    assert.ok(t.yes(undefined,r.state).state.accounts)
  }
})
test('46 · вопрос в черновике не заменяет проверку адресата и смысла',()=>{
  const t=exercise(46,'Запрос разрешения')
  const ask=text=>t.step.cmd.replace(/[^|]+$/,text)
  for(const text of ['Можно уже публиковать витрину?','Можно ли уже опубликовать витрину?']){
    assert.equal(t.yes(ask(text)).state.messages.at(-1).body,text)
  }
  const draft=t.step.values(t.start)
  assert.match(draft[3],/^Можно .*витрину\?$/)
  t.no(draft.join('|'))
  for(const text of ['Можно уже не публиковать витрину?','Можно уже публиковать витрину? Нет.','Можно уже публиковать цены?']){
    const r=t.no(ask(text))
    assert.equal(r.field,'message')
    assert.doesNotMatch(r.advice,/знаком «\?»/)
    assert.deepEqual(r.state,t.start)
  }
  assert.match(t.no(ask('Можно публиковать витрину')).advice,/\?/)
})
test('46 · весь каталог аудита включает исполняемый скрипт, маска выбирает только отчёты',()=>{
  const grant=exercise(46,'Разреши запуск'),shot=exercise(46,'Второй снимок')
  const mode=grant.yes(grant.step.cmd.replace('u+x','700'))
  const inspect=exercise(46,'Снимок до изменений')
  const early=inspect.no('ls -lt ~/audit/',grant.next(mode))
  assert.match(early.out,/-rwx------.*audit\.sh$/)
  const result=shot.yes(shot.step.cmd.replace('audit_report_*.txt',''))
  const files=result.out.split('\n')
  assert.match(files[0],/11-30-02\.txt$/)
  assert.match(files[1],/08-30-00\.txt$/)
  assert.match(files[2],/^-rwxr--r--.*audit\.sh$/)
  assert.doesNotMatch(shot.yes().out,/audit\.sh/)
  assert.equal(shot.yes('ls -lt /home/student/audit',result.state).out,result.out)
})
test('46 · добавление права запуска не выдаёт чтение, старые сохранения открываются',()=>{
  const grant=exercise(46,'Разреши запуск'),inspect=exercise(46,'Снимок до изменений')
  const listing=state=>inspect.no('ls -lt ~/audit/',state).out
  assert.match(listing(grant.start),/^-rw-r--r-- .*audit\.sh$/)
  for(const [mode,rights] of [['700','rwx--x--x'],['750','rwxr-x--x'],['755','rwxr-xr-x']]){
    const first=grant.yes(grant.step.cmd.replace('u+x',mode))
    const result=grant.yes('chmod +x ~/audit/audit.sh',first.state)
    assert.equal(listing(grant.next(result)).slice(1,10),rights)
  }
  const old={...inspect.start}
  delete old.scriptMode
  assert.match(listing(old),/^-rwxr--r-- .*audit\.sh$/)
})
test('46 · запросы по шаблону не принимают утверждения и запреты',()=>{
  const cases=[
    ['Вопрос директора','К пятнице не готовы.', 'Готовы к пятнице?'],
    ['Запрос на склад','Размеров нет.', 'Какие размеры остались?'],
    ['Запрос разрешения','Витрину не публикуйте.', 'Можно ли публиковать витрину?']
  ]
  for(const [name,bad,good] of cases){
    const t=exercise(46,name),address=t.step.cmd.slice(0,t.step.cmd.lastIndexOf('|')+1)
    for(const text of [bad,bad+'?',bad+' '+good,good+' Отмена.']){
      const r=t.no(address+text)
      assert.deepEqual(r.state.messages,t.start.messages)
      assert.match(r.advice,/вопрос/i)
    }
    assert.equal(t.yes(address+good).state.messages.at(-1).body,good)
  }
})
test('46 · ответ из входящего письма сохраняет адресата и тему, требует верного ящика',()=>{
  for(const name of ['Ответ отдела','Ответ менеджера','Подтверждение времени']){
    const t=exercise(46,name),source=t.start.messages.at(-1)
    assert.equal(t.step.form.length,2)
    assert.ok(t.view().includes(source.body))
    const text=t.step.cmd.split('|')[1]
    for(const sender of [source.from,source.to.replace('daymayr','other')]){
      assert.deepEqual(t.no(sender+'|'+text).state.messages,t.start.messages)
    }
    t.no(undefined,{...t.start,opened:''})
    const result=t.yes(source.to+'|'+text).state.messages.at(-1)
    assert.equal(result.from,source.to)
    assert.equal(result.to,source.from)
    assert.equal(result.topic,'Re: '+source.topic)
  }
})
test('46 · решение нельзя подменить совпадением дня и часа',()=>{
  const t=exercise(46,'Подтверждение времени')
  const prefix=t.step.cmd.slice(0,t.step.cmd.lastIndexOf('|')+1)
  for(const body of ['Запрещаю публикацию в пятницу в 10:00','Не разрешаю публикацию в пятницу в 10:00',
    'Публикуем в пятницу в 10:00?','Публикуем в пятницу в 10:00. Отмена.','Публикуем в пятницу в 11:00.','Публикуем в субботу в 10:00.']){
    assert.deepEqual(t.no(prefix+body).state.messages,t.start.messages)
  }
  const sent=t.yes(prefix+'Разрешаю публикацию в пятницу в 10:00.')
  const read=exercise(46,'Сверь у получателя')
  read.no('director@daymayr.test|Отправленные|Re: Витрина готова',sent.state)
  const inbox=read.yes(undefined,sent.state)
  const state=read.next(inbox),choice=exercise(46,'Что передать смене')
  assert.ok(!state.audit)
  assert.match(choice.view(state),/Разрешаю публикацию в пятницу в 10:00/)
  choice.no('разрешено|10:00',sent.state)
  choice.no('запрещено|10:00',state)
  choice.no('разрешено|10:01',state)
  const confirmed=choice.next(choice.yes('Разрешено|10:00',state))
  assert.ok(confirmed.confirmed&&!confirmed.audit)
  const readings=exercise(46,'Откуда взять замеры')
  const partial=readings.no('nproc && nproc && hostname -I',confirmed)
  assert.match(partial.advice,/версия системы/)
  const complete=readings.yes('cat /etc/os-release',partial.state)
  assert.ok(readings.next(complete).audit)
})
test('46 · ответы продавцов и менеджера сохраняют смысл',()=>{
  for(const [name,wrong] of [['Ответ отдела','К пятнице не готовы.'],['Ответ менеджера','Нет M и L.']]){
    const t=exercise(46,name)
    t.no(t.step.cmd.replace(/[^|]+$/,wrong))
    t.yes()
  }
  assert.equal(exercise(46,'Проверь имя сервера').yes('dig mail.daymayr.test +short').out,'192.0.2.46')
})
test('46 · формат %F из практики сохраняется в скрипте и даёт те же два имени',()=>{
  const script=exercise(46,'Скрипт аудита'),model=models[30]
  const short='%F_%H-%M-%S'
  const first=script.yes('~/audit/audit.sh|'+short)
  script.no('~/audit/audit.sh|%F_%H-%M')
  const source=exercise(46,'Что соберёт скрипт')
  assert.ok(source.yes(undefined,script.next(first)).out.includes('date +'+short))
  let s=script.next(first)
  for(const name of ['Что соберёт скрипт','Разреши запуск','Снимок до изменений','Часы сервера','Имя почтового узла','Второй снимок']){
    const t=exercise(46,name)
    s=t.next(t.yes(undefined,s))
  }
  assert.deepEqual(s.reports,exercise(46,'Сверь изменения').start.reports)
  assert.deepEqual(s.reports.map(r=>r.stamp),['2026-12-29_08-30-00','2026-12-29_11-30-02'])
  assert.match(model.panels(s)[1][1][0][1],/2 из 2/)
})
test('46 · Bash читает файл 644, для прямого запуска всё ещё требуется x',()=>{
  const t=exercise(46,'Разреши запуск'),shot=exercise(46,'Снимок до изменений')
  const [check,grant]=t.step.cmd.split(' && '),file='~/audit/audit.sh'
  assert.match(t.no('ls -lt ~/audit/').out,/^-rw-r--r--/)
  const ready=t.no(check)
  const direct=t.no(file,ready.state)
  assert.match(direct.out,/Permission denied/)
  assert.equal(direct.state.reports.length,0)
  assert.match(t.view(ready.state),/прямого запуска нужен x/)
  const via=t.no('bash '+file,direct.state)
  assert.doesNotMatch(via.out,/Permission denied/)
  assert.match(via.advice,/Bash.*чит.*chmod u\+x/i)
  assert.ok(!via.state.executable)
  assert.equal(via.state.reports.length,1)
  t.no('cat ~/audit/audit_report_*.txt',via.state)
  const allowed=t.yes(grant,via.state)
  const next=t.next(allowed)
  assert.equal(shot.yes('cat ~/audit/audit_report_*.txt',next).state.reports.length,1)
  assert.deepEqual(shot.yes(undefined,next).state.reports,shot.yes().state.reports)
})
test('46 · проверка Bash предшествует chmod, итог требует двух разных отчётов',()=>{
  const t=exercise(46,'Разреши запуск')
  const [check,grant]=t.step.cmd.split(' && ')
  const reversed=t.no(grant+' && '+check)
  assert.ok(!reversed.state.syntax&&!reversed.state.executable)
  const valid=t.no(check,reversed.state)
  assert.ok(valid.state.syntax&&!valid.state.executable)
  assert.ok(t.yes(grant,valid.state).state.executable)
  const final=exercise(46,'Сверь изменения')
  final.no('ls -lt ~/audit/audit_report_*.txt')
  final.no(undefined,{...final.start,reports:[final.start.reports[0]]})
  assert.match(final.yes().out,/mail-01\nEtc\/UTC[\s\S]+mail\.daymayr\.test\nEurope\/Moscow/)
})
test('46 · после cat и diff смене нужны оба значения именно из нового отчёта',()=>{
  const read=exercise(46,'Сверь изменения'),handover=exercise(46,'Данные для смены')
  handover.no(undefined,read.start)
  const [before,after]=read.start.reports.map(r=>'cat ~/audit/audit_report_'+r.stamp+'.txt')
  for(const [a,b] of [[before,after],[after,before]]){
    const only=read.no(a)
    read.no(a,only.state)
    handover.no(undefined,only.state)
    handover.yes(undefined,read.next(read.yes(b,only.state)))
  }
  for(const command of [read.step.cmd,'diff -u ~/audit/audit_report_*.txt','diff ~/audit/audit_report_*.txt']){
    const state=read.next(read.yes(command))
    assert.match(handover.view(state),/mail\.daymayr\.test · Europe\/Moscow/)
    for(const wrong of ['mail-01|Europe/Moscow','mail.daymayr.test|Etc/UTC','mail-01|Etc/UTC',command])handover.no(wrong,state)
    handover.yes('mail.daymayr.test|Europe/Moscow',state)
  }
})

test('47 · запуск с проверкой агента сразу переводит на monitor-01',()=>{
  const t=exercise(47,'Запусти агента'),lesson=models[14]
  for(const [start,query] of [[t.step.cmd,'is-active zabbix-agent'],['sudo systemctl enable zabbix-agent.service --now','status zabbix-agent.service --no-pager']]){
    const done=t.yes(start+' && systemctl '+query)
    assert.equal(lesson.steps[done.next]?.name,'Доступ с другой машины')
    assert.equal(workEnter(lesson,done.next,done.state).node,'monitor-01')
  }
  for(const query of ['is-enabled zabbix-agent','status mariadb']){
    assert.equal(t.yes(t.step.cmd+' && systemctl '+query).next,undefined)
  }
  t.no('sudo systemctl start zabbix-agent && systemctl is-active zabbix-agent')
  t.no(t.step.cmd+' && systemctl is-active zabbix-agent && неизвестно')
})
test('47 · ранние разовые замеры не подменяют триггер и не решают задание дежурного',()=>{
  const process=exercise(47,'Процесс MariaDB'),item=exercise(47,'Регулярный замер')
  const trigger=exercise(47,'Когда объявить проблему'),risk=exercise(47,'Какую границу нарушили')
  const space=exercise(47,'Новый риск для базы'),load=exercise(47,'Проверь вторую причину')
  for(const [query,out] of [[space.step.cmd,'17.8'],[load.step.cmd,'0.340000'],[space.step.cmd+' && '+load.step.cmd,'17.8\n0.340000']]){
    const early=process.no(query)
    assert.equal(early.out,out)
    assert.deepEqual(early.state,process.start)
    const observed=process.yes(undefined,early.state)
    const configured=item.yes(undefined,process.next(observed))
    const ready=item.next(configured)
    trigger.no(risk.step.cmd,ready)
    assert.ok(trigger.yes(undefined,ready).state.rule)
  }
  const bookmark={...trigger.start,free:17.8,load:0.34}
  assert.match(models[14].panels(bookmark)[0][0],/резервная база/)
  assert.ok(trigger.yes(undefined,bookmark).state.rule)
  const sql=exercise(47,'Проверь ответ базы')
  const fresh=sql.next(sql.yes(undefined,{...sql.start,free:17.8,load:0.34}))
  assert.equal(fresh.free,null)
  assert.equal(fresh.load,null)
  risk.no(trigger.step.cmd,fresh)
  risk.no(undefined,fresh)
  risk.no(undefined,space.yes(undefined,fresh).state)
})
test('47 · два разных замера после восстановления засчитываются вместе в любом порядке',()=>{
  const free=exercise(47,'Новый риск для базы'),load=exercise(47,'Проверь вторую причину'),risk=exercise(47,'Какую границу нарушили')
  const disk=free.step.cmd,cpu=load.step.cmd
  for(const pair of [disk+' && '+cpu,cpu+' && '+disk]){
    const both=free.yes(pair)
    assert.equal(models[14].steps[both.next]?.name,risk.step.name)
    assert.deepEqual(both.state,risk.start)
    risk.yes(undefined,both.state)
    assert.equal(free.no(pair+' && неизвестно').next,undefined)
  }
  const diskOnly=free.yes(disk+' && '+disk)
  assert.equal(diskOnly.next,undefined)
  load.no(disk,free.next(diskOnly))
  free.no(cpu+' && '+cpu)
  const cpuFirst=free.no(cpu)
  assert.equal(free.yes(disk,cpuFirst.state).next,models[14].steps.indexOf(risk.step))
  assert.equal(free.no('hostname',risk.start).next,undefined)
})
test('47 · сначала сверка узла, остановка только на копии и только после неё',()=>{
  const node=exercise(47,'Проверь адресата опыта'),halt=exercise(47,'Короткая остановка')
  const stop=halt.step.cmd
  assert.ok(node.no(stop).state.maria)
  assert.ok(node.no('hostname && '+stop).state.maria)
  assert.ok(halt.no(stop,{...halt.start,node:'monitor-01'}).state.maria)
  const ready=node.next(node.yes('hostname'))
  assert.ok(halt.no('hostname',ready).state.maria)
  assert.ok(!halt.yes(stop,ready).state.maria)
  const enable=exercise(47,'Запусти агента')
  enable.no('sudo systemctl enable zabbix-agent')
  enable.yes('sudo systemctl --now enable zabbix-agent')
  exercise(47,'Проверь службу').yes('systemctl status zabbix-agent')
})
test('47 · до и после остановки видны соседние замеры, сверка требует свежих данных',()=>{
  const halt=exercise(47,'Короткая остановка'),r=halt.yes()
  assert.match(halt.view(r.state),/остановлена[\s\S]*10:00:15 · процессов 1/)
  const history=halt.view(halt.next(r))
  assert.match(history,/10:00:15 · процессов 1 · OK\n10:00:30 · процессов 0\nPROBLEM · High/)
  const check=exercise(47,'Проверь ответ базы')
  assert.match(check.view(),/10:00:45 · процессов 1[\s\S]*10:00:50/)
  check.yes(undefined,{...check.start,now:45+180})
  check.no(undefined,{...check.start,now:45+181})
  check.no(undefined,{...check.start,now:44})
  for(const cmd of ["SUDO mariadb -Nse 'SELECT 1'","sudo MariaDB -Nse 'SELECT 1'","sudo mariadb -nse 'SELECT 1'","sudo mariadb -Nse 'SELECT 2'"]){
    assert.equal(check.no(cmd).out,'')
  }
  assert.equal(check.yes("sudo mysql -Nse 'select 1;'").out,'1')
  assert.match(check.yes(check.step.cmd+' && hostname').out,/1\ndb-01/)
})
test('47 · восстановление после опроса и выбор риска по двум показаниям',()=>{
  const t=exercise(47,'Верни резервную базу')
  t.no('hostname')
  const start=t.yes()
  assert.match(t.view(start.state),/10:00:30 · процессов 0\nPROBLEM/)
  const history=t.view(t.next(start))
  assert.match(history,/10:00:30 · процессов 0 · PROBLEM\n10:00:45 · процессов 1\nOK · закрыто/)
  const risk=exercise(47,'Какую границу нарушили')
  assert.match(risk.view(),/^17\.8% .*20%\n0\.34 .*2/)
  risk.no('system.cpu.load[percpu,avg5]|>2')
  risk.no('vfs.fs.size[/,pfree]|>20')
  risk.no(undefined,{...risk.start,load:null})
  assert.equal(risk.yes().state.risk,'мало места на /')
})
test('48 · каждая числовая форма сохраняет только правило из своего задания',()=>{
  const process=exercise(48,'Исчез процесс'),queue=exercise(48,'Очередь задержалась')
  const early=process.no(queue.step.cmd)
  assert.equal(early.field,'field0')
  assert.deepEqual(early.state,process.start)
  assert.match(early.advice,/процесс|proc\.num/)
  const after=process.next(process.yes(undefined,early.state))
  assert.match(queue.view(after),/1 из 3/)
  for(const state of [after,{...after,limit:true}]){
    const repeat=queue.no(process.step.cmd,state)
    assert.equal(repeat.field,'field0')
    assert.match(repeat.advice,/очеред/)
    assert.deepEqual(repeat.state,state)
    assert.match(queue.view(queue.yes('videoarchive.incoming.size|>=51',repeat.state).state),/2 из 3/)
  }
})
test('48 · один и тот же ответ агента подсказывает следующий замер по текущему заданию',()=>{
  const earlier=exercise(48,'Сравни два числа'),t=exercise(48,'Ровно на границе')
  const [ping,files]=earlier.step.cmd.split(' && ')
  assert.match(earlier.no(ping).advice,/очеред/)
  assert.match(earlier.no(files).advice,/agent\.ping/)
  for(const [command,answer] of [[ping,'1'],[files,'50'],[ping+' && '+files,'1\n50']]){
    const r=t.no(command)
    assert.equal(r.out,answer)
    assert.match(r.advice,/proc\.num\[python3,,,video_converter\.py\]/)
    assert.doesNotMatch(r.advice,/запроси .*очеред/i)
    assert.equal(t.yes(undefined,r.state).out,'1')
  }
})
test('48 · журнал и оба варианта точки у фото и видео',()=>{
  const ps=exercise(48,'Фотографии не появились')
  assert.match(ps.yes("ps aux | grep 'image_processor\\.py'").out,/photo .*python3 .*image_processor\.py$/)
  for(const flags of ['-F','-i','-Fi','--fixed-strings']){
    const cmd='ps -ef | grep '+flags+' /opt/photostock/image_processor.py'
    assert.match(ps.yes(cmd).out,/photo .*812 .*image_processor\.py/)
    ps.no(cmd.replace('image_processor','video_converter'))
  }
  ps.no("ps aux | grep -F 'image_processor\\.py'")
  assert.match(ps.yes('pgrep -af image_processor.py').out,/^812 python3/)
  ps.no('pgrep -f video_converter.py')
  assert.equal(ps.yes('pgrep -f image_processor.py').out,'812')
  const files=exercise(48,'Успевает ли обработчик')
  files.no('ls .//var/photostock/queue | wc -l')
  assert.equal(files.yes().out,'12')
  const photo=exercise(48,'Шаблон для фотографий'),video=exercise(48,'Исчез процесс')
  assert.match(photo.view(),/CRITICAL.*image_103\.jpg/)
  for(const t of [photo,video])assert.match(t.step.text,/регулярное выражение/)
  for(const dot of ['.','\\.']){
    photo.yes('proc.num[python3,,,image_processor'+dot+'py]|>100|CRITICAL')
    const key='proc.num[python3,,,video_converter'+dot+'py]'
    video.yes(key+'|<1')
    video.no(key+'|>0')
    assert.equal(exercise(48,'Ровно на границе').yes("zabbix_get -s 192.168.56.10 -k '"+key+"'").out,'1')
  }
  photo.no('proc.num[python3,,image_processor.py]|>100|CRITICAL')
  video.no('proc.num[python3,,,video_converterXpy]|<1')
})
test('48 · UserParameter сохраняет внутренний конвейер и не подменяет основной файл',()=>{
  const t=exercise(48,'Собственный ключ')
  for(const wrong of [t.step.cmd.replace("'",''),t.step.cmd.replace(" -l'"," -l"),t.step.cmd.replace('incoming | wc','incoming && wc'),
    t.step.cmd.replace('zabbix_agentd.d/video.conf','zabbix_agentd.conf')]){
    assert.ok(!t.no(wrong).state.parameter)
  }
  assert.equal(t.yes().out,'UserParameter=videoarchive.incoming.size,ls /var/videoarchive/incoming | wc -l')
})
test('48 · ручной и удалённый замеры, граница 50 и обе тревоги при 51',()=>{
  const read=exercise(48,'Сравни два числа')
  const [ping,query]=read.step.cmd.split(' && ')
  const first=read.no(query)
  read.no(query,first.state)
  read.yes(ping,first.state)
  read.yes(query+' && '+ping)
  const agent=read.no(ping)
  const measured=read.yes(query,agent.state)
  assert.match(read.view(read.next(measured)),/^вручную 50 · агент 50/)
  const limit=exercise(48,'Очередь задержалась')
  limit.no('videoarchive.incoming.size|>=50')
  limit.yes('videoarchive.incoming.size|>=51')
  const n=exercise(48,'Ровно на границе'),alarm=exercise(48,'Ещё один ролик')
  assert.match(n.view(),/\n50\nнет открытых/)
  const firstRows=models[15].panels(alarm.start)[1][1].slice(0,2).map(r=>r[1])
  assert.deepEqual(firstRows,['50 → 51','процесс, очередь'])
  alarm.no(ping)
  assert.equal(alarm.yes().out,'51')
  assert.equal(alarm.yes(alarm.step.cmd+' && '+ping).out,'51\n1')
  const finish=exercise(48,'Передай смену')
  assert.match(finish.view(),/11:09 · процессов 1 · файлов 12/)
  finish.no('video_103.mp4|опубликовать')
  finish.no('video_102.mp4|проверить')
  assert.equal(finish.yes().state.review,'video_103.mp4')
})

test('49 · видимая практика создаёт таблицу до выдачи ограниченных прав',()=>{
  const db=business[49].steps[2]
  const table=db.findIndex(v=>Array.isArray(v)&&v[0]===62)
  assert.ok(table>0)
  assert.deepEqual(db.filter(Array.isArray),[[49,50],[62,71]])
  const grant=db.findIndex(v=>v.code?.includes('GRANT SELECT, INSERT ON daymayr_db.visitors'))
  assert.ok(grant>table)
  assert.match(db[grant].code,/TO 'daymayr_user'@'localhost';/)
  assert.match(db[grant].code,/SHOW GRANTS FOR 'daymayr_user'@'localhost'/)
  assert.doesNotMatch(db[grant].code,/ALL PRIVILEGES|daymayr_db\.\*/)
})
test('49 · в задании совпадают SAN, условный выпуск и сверка обоих визитов с SQL',()=>{
  const steps=business[49].steps
  const code=i=>steps[i-1].flatMap(v=>v.code?[v.code]:[])
  const release=exercise(49,'Примени конфигурацию').step.cmd
  for(const i of [6,7])assert.ok(code(i).includes(release))
  const cert=code(7).find(v=>v.includes('openssl req'))
  assert.match(cert,/-addext ['"]subjectAltName=DNS:daymayr\.test['"]/)
  assert.match(cert,/-keyout \/etc\/ssl\/private\/daymayr\.key/)
  assert.match(cert,/-out \/etc\/ssl\/certs\/daymayr\.crt/)
  const count=exercise(49,'Сними исходное число').step.cmd
  const pair=exercise(49,'Повторный посетитель').step.cmd
  assert.ok(code(8).includes(count)&&code(8).indexOf(count)<code(8).indexOf(pair))
  assert.ok(code(9).includes(pair))
  assert.ok(code(9).includes(exercise(49,'Контрольный визит').step.cmd))
  for(const part of steps.slice(5).flat()){
    if(typeof part==='number')assert.notEqual(part,266)
    if(Array.isArray(part))assert.ok(![188,200,245,266,295].some(n=>part[0]<=n&&part[1]>=n))
    if(part.code)assert.doesNotMatch(part.code,/curl -\w*k|--insecure/)
  }
})
test('49 · стандартная страница, порт базы, схема и отдельный секрет',()=>{
  const units=exercise(49,'Три службы'),[start,port]=units.step.cmd.split(' && ')
  const live=units.no(start)
  units.no(port.replace('sudo ',''),live.state)
  assert.match(units.yes(port,live.state).out,/127\.0\.0\.1:3306/)
  const welcome=exercise(49,'Чья это страница')
  welcome.no('curl -I http://127.0.0.1/')
  assert.match(welcome.view(welcome.next(welcome.yes())),/Welcome to nginx!/)
  const demo=exercise(49,'Пробная таблица')
  demo.no(demo.step.cmd.slice(0,-1))
  demo.no(demo.step.cmd.replace('bookings','BOOKINGS'))
  demo.no(demo.step.cmd.replace('AUTO_INCREMENT ',''))
  assert.ok(demo.yes().state.demo)
  const rights=exercise(49,'Доступ примерочной')
  rights.no('INSERT, SELECT|общий|тот же')
  rights.no('INSERT, DELETE|свой|тот же')
  assert.match(rights.no('INSERT, SELECT|свой|другой').advice,/отклонит вход/)
  rights.yes('insert,select|отдельный|тот же')
  const shop=exercise(49,'Хранилище визитов')
  shop.no(shop.step.cmd.replace('SELECT','DELETE'))
  assert.ok(shop.yes().state.uniqueSecret)
})
test('49 · защита каталога, синтаксис PHP и имя сертификата',()=>{
  const dir=exercise(49,'Защити папку'),file=exercise(49,'Размести приложение')
  dir.no(dir.step.cmd.replace('750','770'))
  file.no(file.step.cmd.replace('640','644'))
  file.no(file.step.cmd.replace('640','660'))
  file.yes(file.step.cmd,dir.yes().state)
  const lint=exercise(49,'Проверь файл PHP')
  lint.no(lint.step.cmd.slice(5))
  assert.ok(lint.yes().state.linted)
  lint.yes(lint.step.cmd+' && php -m | grep pdo_mysql')
  const cert=exercise(49,'Сертификат примерочной')
  cert.no(cert.step.cmd.replace('DNS:preview.test','DNS:localhost'))
  cert.no(cert.step.cmd.replace('preview.crt','preview.key'))
  cert.yes()
  const site=exercise(49,'Параметры сайта')
  site.no(site.step.cmd.replace(/\|daymayr.test$/,'|localhost'))
  site.yes()
})
test('49 · сценарий выпуска требует условной связки, повторная правка делает тест устаревшим',()=>{
  for(const name of ['Примени конфигурацию','Проверь исправление']){
    const t=exercise(49,name)
    assert.equal(t.step.form.length,1)
    assert.match(t.step.cmd,/ -t && /)
    assert.ok(!t.start.tested)
    const [check,reload]=t.step.cmd.split(' && ')
    const tested=t.no(check)
    assert.match(tested.advice,/&&/)
    assert.match(t.view(tested.state),/nginx -t · syntax is ok\nещё не применено/)
    assert.doesNotMatch(t.view(),/syntax is ok/)
    assert.equal(t.no(reload,tested.state).state.loaded,t.start.loaded)
    for(const bad of [reload+' && '+check,check+' ; '+reload,check+' || '+reload,check+' && '+reload.slice(5),check+' && hostname && '+reload]){
      assert.equal(t.no(bad).state.loaded,t.start.loaded)
    }
    for(const pair of [t.step.cmd,check+'&&sudo nginx -s reload',check+' && sudo systemctl reload nginx.service',check+' && sudo service nginx reload']){
      const r=t.yes(pair)
      assert.ok(r.state.tested&&r.state.disk===r.state.loaded)
      assert.match(r.out,/syntax is ok[\s\S]+test is successful/)
      const [,status,bad]=models[49].panels(t.next(r))[0][1].find(([name])=>name==='Nginx')
      assert.match(status,/nginx -t · syntax is ok\nreload · настройки применены/)
      assert.equal(bad,false)
    }
  }
})
test('49 · синтаксис Nginx, активный сокет и последний ответ PHP различимы',()=>{
  const first=exercise(49,'Примени конфигурацию'),edit=exercise(49,'Исправь связь с PHP'),release=exercise(49,'Проверь исправление')
  const original=first.yes().state
  assert.match(original.loaded,/php8\.1-fpm\.sock/)
  const draft=edit.next(edit.yes())
  assert.equal(draft.loaded,original.loaded)
  assert.match(release.view(draft),/правка на диске[\s\S]+последний ответ 502/)
  const tested=release.no('sudo nginx -t && systemctl reload nginx',draft)
  assert.equal(tested.state.loaded,original.loaded)
  assert.match(release.view(tested.state),/ещё не применено/)
  const changed=release.next(release.yes(undefined,tested.state))
  assert.match(changed.loaded,/php8\.3-fpm\.sock/)
  assert.match(release.view(changed),/до правки 502 · ждём визит/)
  assert.equal(changed.visits,0)
  const page=exercise(49,'Первый визит с проверкой')
  assert.doesNotMatch(page.view(page.yes().state),/502/)
})
test('49 · запуск по частям и автозапуск каждой службы перед загрузкой',()=>{
  const units=exercise(49,'Три службы'),start=units.no('sudo systemctl enable --now mariadb')
  const port=units.no('sudo ss -ltnp | grep :3306',start.state)
  units.yes('sudo systemctl enable --now nginx php8.3-fpm && systemctl is-active nginx',port.state)
  const ready=exercise(49,'Готовность к перезагрузке')
  const one=ready.no('systemctl is-enabled mariadb.service')
  assert.match(one.advice,/nginx, php8.3-fpm/)
  const two=ready.no('systemctl is-enabled nginx mariadb',one.state)
  assert.match(two.advice,/php8.3-fpm/)
  assert.ok(!two.state.startup)
  ready.no('systemctl is-active php8.3-fpm',two.state)
  const all=ready.yes('systemctl is-enabled php8.3-fpm',two.state)
  const reboot=ready.next(all)
  assert.match(ready.view(reboot),/до загрузки 2 · нет нового замера/)
  assert.equal(reboot.lastSQL,null)
})
test('49 · путь к учебному сертификату допускает парные кавычки без ослабления проверки',()=>{
  const first=exercise(49,'Первый визит с проверкой'),last=exercise(49,'Контрольный визит')
  const cert='/etc/ssl/certs/daymayr.crt'
  for(const t of [first,last]){
    for(const quote of ['"',"'"]){
      const line=t.step.cmd.replace(cert,quote+cert+quote)
      assert.deepEqual(t.yes(line).state,t.yes().state)
      const wrong=t.no(line.replace(cert,'/etc/ssl/private/daymayr.key'))
      assert.match(wrong.out,/\(77\)/)
      assert.deepEqual(wrong.state,t.start)
      t.no(line.replace('-4sS','-4ksS'))
    }
  }
})
test('49 · HEAD доходит до PHP и меняет число в SQL, но не показывает счётчик',()=>{
  const t=exercise(49,'Повторный посетитель'),[get,sql]=t.step.cmd.split(' && ')
  const head=get.replace('-4sS','-I')
  const result=t.no(head)
  assert.match(result.out,/200 OK/)
  assert.doesNotMatch(result.out,/Всего визитов|Boutique/)
  assert.equal(result.state.visits,2)
  assert.equal(result.state.displayed,null)
  assert.match(result.state.access.at(-1),/HEAD \/ HTTP\/1\.1" 200 0 /)
  assert.match(t.view(result.state),/HEAD/)
  for(const r of [result,t.no(sql,result.state),t.no(head+' && '+sql)]){
    assert.match(r.advice,/HEAD/)
    assert.match(r.advice,/тело|тела/)
    assert.equal(r.state.compared,1)
  }
  const database=t.no(sql,result.state)
  assert.equal(database.out,'2')
  assert.equal(database.state.lastSQL,2)
  assert.equal(t.yes(undefined,database.state).state.visits,3)
  const redirect=exercise(49,'После загрузки'),last=exercise(49,'Контрольный визит')
  assert.equal(redirect.yes().state.visits,2)
  const headers=last.no(last.step.cmd.replace('-4sS','--head'))
  assert.match(headers.out,/\n3$/)
  assert.doesNotMatch(last.view(headers.state),/10 из 10/)
})
test('49 · две сверки в одной цепочке доводят до журнала без третьего визита',()=>{
  const first=exercise(49,'Первый визит с проверкой'),count=exercise(49,'Сверь первую запись')
  const pair=exercise(49,'Повторный посетитель').step.cmd,logs=exercise(49,'След двух запросов')
  for(const r of [first.yes(pair+' && '+pair),count.yes(count.step.cmd+' && '+pair+' && hostname')]){
    assert.equal(models[49].steps[r.next]?.name,logs.step.name)
    assert.deepEqual(workEnter(models[49],r.next,r.state),logs.start)
  }
})
test('49 · чтение журнала после SQL сохраняет сверку и частичную проверку автозапуска',()=>{
  const again=exercise(49,'Повторный посетитель'),logs=exercise(49,'След двух запросов')
  const ready=exercise(49,'Готовность к перезагрузке')
  const line=again.step.cmd+' && '+logs.step.cmd
  const r=again.yes(line)
  assert.equal(r.state.compared,2)
  assert.equal(r.out.match(/GET \/ HTTP.*200/g).length,2)
  assert.equal(models[49].steps[r.next]?.name,ready.step.name)
  assert.deepEqual(workEnter(models[49],r.next,r.state),ready.start)
  const part=again.yes(line+' && systemctl is-enabled mariadb.service')
  assert.equal(part.next,r.next)
  assert.deepEqual(part.state.checked,['mariadb'])
  assert.equal(ready.yes('systemctl is-enabled nginx php8.3-fpm',part.state).state.savedVisits,2)
})
test('49 · журнал и проверка автозапуска вместе ведут к загрузке с тем же счётчиком',()=>{
  const logs=exercise(49,'След двух запросов'),ready=exercise(49,'Готовность к перезагрузке')
  const first=exercise(49,'Первый визит с проверкой'),pair=exercise(49,'Повторный посетитель').step.cmd
  const reboot=exercise(49,'После загрузки'),line=logs.step.cmd+' && '+ready.step.cmd
  for(const r of [logs.yes(line),first.yes(pair+' && '+pair+' && '+line),
    logs.yes(logs.step.cmd+' && systemctl is-enabled nginx && systemctl is-enabled php8.3-fpm.service mariadb && hostname')]){
    assert.equal(models[49].steps[r.next]?.name,reboot.step.name)
    assert.equal(r.state.savedVisits,2)
    const rebooted=workEnter(models[49],r.next,r.state)
    assert.deepEqual({...rebooted,checked:[...rebooted.checked].sort()},{...reboot.start,checked:[...reboot.start.checked].sort()})
  }
  const part=logs.yes(logs.step.cmd+' && systemctl is-enabled nginx')
  assert.equal(part.next,undefined)
  assert.equal(part.state.savedVisits,null)
})
test('49 · повтор HTTP HEAD после контрольной сверки оставляет три визита',()=>{
  const redirect=exercise(49,'После загрузки'),last=exercise(49,'Контрольный визит')
  const line=last.step.cmd+' && '+redirect.step.cmd
  const r=last.yes(line)
  assert.match(r.out,/Всего визитов: 3[\s\S]*\n3\nHTTP\/1\.1 301 Moved/)
  assert.equal(r.state.visits,3)
  assert.equal(r.state.lastSQL,3)
  assert.equal(r.state.requests,last.start.requests+2)
  assert.match(last.view(r.state),/до загрузки 2 · сейчас 3/)
  assert.equal(redirect.yes(redirect.step.cmd+' && '+line).next,models[49].steps.length)
})
test('49 · новая запись, ошибка и неверная цель после сверки исключают зачёт по старому результату',()=>{
  const logs=exercise(49,'След двух запросов'),ready=exercise(49,'Готовность к перезагрузке')
  for(const name of ['Повторный посетитель','Контрольный визит']){
    const t=exercise(49,name),[get,sql]=t.step.cmd.split(' && ')
    const head='curl -I http://daymayr.test/'+(t.start.reboot?'':'index.php')
    const wrongPath=t.start.reboot?get.replace('index.php',''):get+'index.php'
    for(const tail of [get,get.replace('-4sS','-4IsS'),get.replace('-4sS','-4ksS')+' && '+sql,
      get.replace('--cacert','--resolve daymayr.test:443:127.0.0.1 --cacert')+' && '+sql,
      head,wrongPath+' && '+sql,
      'неизвестно','tail -n 2 /var/log/nginx/daymayr_access.log']){
      assert.equal(t.no(t.step.cmd+' && '+tail).next,undefined)
    }
  }
  logs.no(logs.step.cmd.replace('-n 2','-n 1')+' && '+ready.step.cmd)
  const visit=exercise(49,'Первый визит с проверкой').step.cmd
  for(const tail of [visit,visit.replace('-4sS','-4IsS'),'неизвестно']){
    logs.no(logs.step.cmd+' && '+ready.step.cmd+' && '+tail)
  }
})
test('49 · переход, GET по закладке и сверка завершают урок ровно с тремя визитами',()=>{
  const redirect=exercise(49,'После загрузки'),last=exercise(49,'Контрольный визит')
  const http=redirect.step.cmd,[get,sql]=last.step.cmd.split(' && ')
  const all=http+' && '+last.step.cmd
  const done=redirect.yes(all)
  assert.match(done.out,/301 Moved[\s\S]+Location: https:\/\/daymayr\.test\/index\.php[\s\S]+Всего визитов: 3[\s\S]*\n3$/)
  assert.equal(done.next,models[49].steps.length)
  assert.deepEqual(done.state,last.yes().state)
  assert.equal(done.state.visits,3)
  assert.match(last.view(done.state),/10 из 10/)
  const partial=redirect.yes(http+' && '+get)
  assert.equal(partial.next,undefined)
  assert.deepEqual(last.yes(sql,redirect.next(partial)).state,done.state)
  assert.equal(redirect.yes(all+' && hostname').next,done.next)
  assert.equal(redirect.yes(all+' && '+get).next,undefined)
  for(const line of [all.replace('http://daymayr.test/index.php','http://daymayr.test/'),all.replace('-4sS','-4ksS'),
    all.replace('-4sS','-4IsS'),all.replace('https://daymayr.test/index.php','https://daymayr.test/'),all+' && неизвестно']){
    assert.equal(redirect.no(line).next,undefined)
  }
  const early=redirect.yes(last.step.cmd+' && '+http)
  assert.equal(early.next,undefined)
  assert.doesNotMatch(last.view(early.state),/10 из 10/)
  last.no(sql,redirect.next(early))
})
test('49 · старый журнал и проверка служб не подтверждают изменившийся счётчик',()=>{
  const ready=exercise(49,'Готовность к перезагрузке'),logs=exercise(49,'След двух запросов')
  const pair=exercise(49,'Повторный посетитель').step.cmd
  const changed=ready.no('systemctl is-enabled nginx && '+pair+' && '+ready.step.cmd)
  assert.equal(changed.state.visits,3)
  assert.equal(changed.state.logged,false)
  assert.deepEqual(changed.state.checked,[])
  assert.match(changed.advice,/журнал/)
  const fresh=ready.yes(logs.step.cmd+' && '+ready.step.cmd,changed.state)
  assert.equal(fresh.state.savedVisits,3)
  const reboot=ready.next(fresh)
  assert.equal(reboot.savedVisits,3)
  assert.ok(reboot.reboot)
})
test('49 · от исходного замера до загрузки любой разрыв строки оставляет первый невыполненный шаг',()=>{
  const lesson=models[49],cmd=n=>lesson.steps[n-1].cmd
  const lines=[cmd(30),cmd(31),cmd(32),cmd(31),cmd(32),cmd(34),cmd(35)]
  const expected=[31,32,33,33,34,35,36]
  const start=workState(lesson,29),reboot=workState(lesson,35)
  // У семи команд шесть промежутков. В каждом возможны Enter или &&.
  for(let mask=0;mask<64;mask++){
    let state=start,n=29,from=0
    for(const [i,target] of expected.entries()){
      if(i+1<lines.length&&!(mask&(1<<i)))continue
      const line=lines.slice(from,i+1).join(' && ')
      const r=workRun(lesson,n,state,line)
      assert.ok(!r.bad,line)
      if(r.passed)n=r.next??n+1
      assert.equal(n+1,target,line)
      state=r.passed?workEnter(lesson,n,r.state):r.state
      from=i+1
    }
    assert.deepEqual(state,reboot)
  }
  const late=exercise(49,'Сними исходное число').yes(cmd(33))
  assert.equal(late.state.compared,0)
  assert.equal(late.next,undefined)
})
test('49 · после доверенного GET до и после загрузки наставник оставляет только SQL',()=>{
  for(const name of ['Повторный посетитель','Контрольный визит']){
    const t=exercise(49,name),[get,sql]=t.step.cmd.split(' && ')
    const page=t.no(get)
    assert.match(page.advice,/остал.*SQL/i)
    assert.doesNotMatch(t.no(get.replace('-4sS','-4ksS')).advice,/остал.*SQL/i)
    const result=t.yes(sql,page.state)
    assert.equal(result.state.visits,t.start.visits+1)
    assert.equal(result.state.lastSQL,result.state.visits)
  }
})
test('49 · только доверенный визит с последующим SQL закрывает сразу две задачи',()=>{
  const first=exercise(49,'Первый визит с проверкой'),again=exercise(49,'Повторный посетитель')
  const [get,sql]=again.step.cmd.split(' && ')
  assert.equal(first.yes(get).next,undefined)
  assert.equal(first.yes(sql+' && '+get).next,undefined)
  for(const wrong of [get.replace('-4sS','-4ksS'),get.replace('-4sS','-4IsS'),get+'index.php',get.replace('--cacert','--resolve daymayr.test:443:127.0.0.1 --cacert')]){
    assert.equal(first.no(wrong+' && '+sql).next,undefined)
  }
  for(const suffix of [' && неизвестно',' && '+get.replace('-4sS','-4ksS')]){
    assert.equal(first.no(again.step.cmd+suffix).next,undefined)
  }
  for(const pair of [again.step.cmd,get+' && '+sql.replace('mariadb','mysql')+' && hostname']){
    const done=first.yes(pair)
    assert.equal(models[49].steps[done.next]?.name,again.step.name)
    const next=workEnter(models[49],done.next,done.state)
    assert.deepEqual(next,again.start)
    again.no(sql,next)
    assert.equal(again.yes(undefined,next).state.compared,2)
  }
})
test('49 · терминал показывает результат nginx -t без изменения сценария выпуска',()=>{
  for(const name of ['Примени конфигурацию','Проверь исправление']){
    const t=exercise(49,name),consoleStep=exercise(49,'Проверь переход')
    const r=consoleStep.no('hostname && '+t.step.cmd,t.start)
    assert.match(r.out,/syntax is ok/)
    assert.deepEqual(r.state,t.start)
    assert.ok(t.yes(undefined,r.state).state.tested)
  }
})
test('49 · визит и сверка по частям, в одной строке и с повторным чтением',()=>{
  const visit=exercise(49,'Первый визит с проверкой'),verify=exercise(49,'Сверь первую запись'),again=exercise(49,'Повторный посетитель')
  const [get,sql]=again.step.cmd.split(' && ')
  const early=visit.yes(get+' && '+sql)
  assert.equal(early.state.compared,1)
  const repeat=verify.yes(sql,visit.next(early))
  assert.equal(repeat.state.compared,1)
  const page=again.no(get,verify.next(repeat))
  for(const bad of [sql.replace('visitors','VISITORS'),sql.replace('sudo','SUDO'),sql.replace('mariadb','mariadb daymayr_db')]){
    assert.equal(again.no(bad,page.state).state.lastSQL,1)
  }
  const counted=again.yes(sql+' && '+sql+' && hostname',page.state)
  assert.equal(counted.state.compared,2)
  assert.equal(counted.state.visits,2)
  again.no(sql,counted.state)
  const last=exercise(49,'Контрольный визит')
  const next=last.no(get+'index.php')
  assert.match(last.view(next.state),/до загрузки 2 · нет нового замера/)
  const done=last.yes(sql.replace('mariadb','mysql').replace('SELECT COUNT','select count'),next.state)
  assert.match(last.view(done.state),/10 из 10/)
})
test('49 · подстановка проверяет имя и порт запроса до обращения к Nginx',()=>{
  const t=exercise(49,'Отдели имя от сервера')
  const cmd='curl -ks --resolve daymayr.test:443:127.0.0.1 https://daymayr.test/'
  for(const bad of [cmd.replace('https://daymayr.test','https://localhost'),cmd.replace('https://daymayr.test','https://127.0.0.1'),
    cmd.replace(':443:',':80:'),cmd.replace('test/','test:80/'),cmd.replace('127.0.0.1','127.0.0.2'),cmd.replace('daymayr.test:','localhost:')]){
    const r=t.no(bad)
    assert.ok(!r.state.resolved&&!r.state.failure)
    assert.equal(r.state.requests,t.start.requests)
    assert.doesNotMatch(r.out,/502/)
  }
  t.no('curl -ks https://localhost/')
  for(const correct of [cmd,cmd.replace('test/','test:443/'),cmd.replace('--resolve ','--resolve=')]){
    const r=t.yes(correct)
    assert.match(r.out,/502 Bad Gateway/)
    assert.ok(r.state.resolved&&!r.state.hosts)
  }
  const redirect=exercise(49,'Проверь переход')
  redirect.no('curl -I http://127.0.0.1/')
  assert.match(redirect.yes('curl -4I http://daymayr.test').out,/Location: https:\/\/daymayr\.test\//)
})
test('49 · новый визит, два GET и автозапуск обязательны',()=>{
  const visitors=exercise(49,'Повторный посетитель')
  const [get,sql]=visitors.step.cmd.split(' && ')
  visitors.no(sql)
  visitors.no(get.replace('-4sS','-4ksS')+' && '+sql)
  visitors.no(get.replace('-4sS','-4IsS')+' && '+sql)
  const r=visitors.yes()
  assert.equal(r.state.compared,2)
  assert.doesNotMatch(visitors.view(r.state),/10 из 10/)
  const logs=exercise(49,'След двух запросов')
  logs.no(logs.step.cmd.replace('-n 2','-n 1'))
  assert.equal(logs.yes().out.match(/GET \/ HTTP.*200/g).length,2)
  logs.yes(logs.step.cmd+' && '+exercise(49,'Почему 502').step.cmd)
  const startup=exercise(49,'Готовность к перезагрузке')
  startup.no('systemctl is-enabled nginx')
  startup.no(startup.step.cmd,{...startup.start,logged:false})
  startup.yes()
})
test('49 · после перезагрузки требуется новый проверенный визит именно по пути закладки',()=>{
  const redirect=exercise(49,'После загрузки'),last=exercise(49,'Контрольный визит')
  redirect.no('curl -I http://daymayr.test/')
  assert.match(redirect.yes().out,/Location: https:\/\/daymayr\.test\/index\.php/)
  const [visit,sql]=last.step.cmd.split(' && ')
  assert.equal(last.start.savedVisits,last.start.visits)
  assert.ok(last.start.savedVisits>=2)
  last.no(undefined,{...last.start,visits:0,lastSQL:0})
  for(const bad of [sql,sql+' && '+sql,visit.replace('index.php','')+' && '+sql,visit.replace('-4sS','-4ksS')+' && '+sql,
    visit.replace('-4sS','-4IsS')+' && '+sql,visit.replace('-4sS','-4sS --resolve daymayr.test:443:127.0.0.1')+' && '+sql]){
    const r=last.no(bad)
    assert.doesNotMatch(last.view(r.state),/10 из 10/)
    last.yes(undefined,r.state)
  }
  for(const key of ['resolved','dbPort','linted','driver','columns','logged','faultSeen','uniqueSecret','startup']){
    const r=last.no(undefined,{...last.start,[key]:false})
    assert.doesNotMatch(last.view(r.state),/10 из 10/,key)
  }
  const r=last.yes()
  assert.equal(r.state.visits,last.start.visits+1)
  assert.equal(r.state.lastSQL,r.state.displayed)
  assert.match(last.view(r.state),/до загрузки 2 · сейчас 3/)
  assert.match(last.view(r.state),/10 из 10/)
  last.no(sql,r.state)
})

test('43 · открытый ключ и повторный вход сохраняют ход работы',()=>{
  const back=exercise(43,'Проверь обратный путь'),pair=exercise(43,'Учебная пара')
  const early=back.no(pair.step.cmd)
  const ready=back.next(back.yes(undefined,early.state))
  assert.match(pair.no(undefined,ready).advice,/\.pub/)
  pair.yes('cat ~/.ssh/id_ed25519.pub',ready)
  const note=exercise(43,'Оставь записку')
  const left=note.no('exit')
  assert.match(left.advice,/ssh student@/)
  note.yes(undefined,note.no('ssh student@10.10.10.2',left.state).state)
})
test('44–46 · ввод из соседней формы не заменяет профиль, маршрут или письмо',()=>{
  const call=exercise(44,'Передай заказ')
  assert.deepEqual(call.no(exercise(44,'Поменяй профиль').step.cmd).state.contacts,call.start.contacts)
  const second=exercise(44,'Поменяй профиль')
  assert.equal(second.no(call.step.cmd).state.call,'')
  const day=exercise(45,'Выходной')
  const wrong=day.no(exercise(45,'Менеджер').step.cmd)
  assert.ok(!wrong.state.pending)
  day.yes(undefined,wrong.state)
  const first=exercise(46,'Вопрос директора')
  const early=first.no(exercise(46,'Запрос на склад').step.cmd)
  assert.equal(early.state.messages.length,0)
  first.yes(undefined,early.state)
})
test('48 · повтор прежнего UserParameter не лишает работающий агент метрики',()=>{
  const halt=exercise(48,'Контрольный сбой'),probe=exercise(48,'Ещё один ролик')
  const unchanged=halt.no(exercise(48,'Собственный ключ').step.cmd)
  assert.ok(unchanged.state.loaded)
  assert.equal(probe.yes(undefined,halt.next(halt.yes(undefined,unchanged.state))).out,'51')
})
test('49 · подготовленный параметр, порядок записи и чтения, путь и два журнала',()=>{
  const insert=exercise(49,'Одна бронь')
  insert.no(insert.step.cmd.replace('?',"'room'"))
  insert.no(insert.step.cmd.split('|').reverse().join('|'))
  insert.no(insert.step.cmd.replace('COUNT(*)','COUNT(room)'))
  assert.equal(insert.yes().state.bookings,1)
  const logs=exercise(49,'Переход и журналы')
  logs.no(logs.step.cmd.replace('$request_uri','/'))
  logs.no(logs.step.cmd.replace('preview_error','preview_access'))
  assert.ok(logs.yes().state.previewConfig)
})
test('49 · раннее добавление имени и повторная установка того же файла исправимы',()=>{
  const address=exercise(49,'Исправь местное имя'),probe=exercise(49,'Проверка по адресу')
  const early=probe.no(address.step.cmd)
  probe.no('curl -ks https://localhost/',early.state)
  probe.yes(undefined,early.state)
  const duplicate=address.no(undefined,{...address.start,hosts:true})
  assert.match(duplicate.advice,/getent/)
  address.yes('getent ahostsv4 daymayr.test',duplicate.state)
  const ready=exercise(49,'Готовность к перезагрузке')
  const reinstalled=ready.no(exercise(49,'Размести приложение').step.cmd)
  ready.yes(undefined,reinstalled.state)
})

test('49 · install различает имя файла и каталог назначения',()=>{
  const dir=exercise(49,'Защити папку'),deploy=exercise(49,'Размести приложение')
  const app='/var/www/daymayr/index.php',source='~/release/index.php',cmd=deploy.step.cmd
  const prepared=dir.yes(dir.step.cmd+'/').state
  for(const path of [source,app]){
    const bad=deploy.no(cmd.replace(path,path+'/'),prepared)
    assert.match(bad.advice,/каталог/)
    assert.deepEqual(bad.state,prepared)
    assert.ok(!bad.state.file)
    assert.ok(deploy.yes(cmd,bad.state).state.file)
  }
  for(const to of [app,'/var/www/daymayr','/var/www/daymayr/']){
    const result=deploy.yes(cmd.replace(app,to),prepared)
    assert.ok(result.state.file)
    assert.match(deploy.view(result.state),/750 \/ 640/)
  }
})

test('49 · student видит права папки, но без sudo не проходит к index.php',()=>{
  const t=exercise(49,'Проверь файл PHP'),dir='/var/www/daymayr',app=dir+'/index.php'
  assert.match(t.no('ls -ld '+dir).out,/drwxr-x--- .*root www-data/)
  for(const line of ['ls -l '+app,'ls -ld '+app,'ls -ld '+dir+' '+app]){
    const denied=t.no(line)
    assert.match(denied.out,/Permission denied/)
    assert.doesNotMatch(denied.out,/-rw-r-----/)
    assert.match(denied.advice,/sudo/)
    assert.deepEqual(denied.state,t.start)
    assert.match(t.no('sudo '+line).out,/-rw-r----- .*root www-data/)
  }
  t.no('php -l '+app)
  t.yes()
})

function wrongField(no,name,key,line){
  const t=exercise(no,name),result=t.no(line)
  assert.ok(t.step.form.some(([id])=>id===key),name+' · '+key)
  assert.equal(result.field,key,name+' · '+line+' · '+result.advice)
  return result
}

test('49 · мастер указывает ошибочное поле и открывает старый сокет для исправления',()=>{
  wrongField(49,'Доступ примерочной','field2','SELECT, INSERT|новый|другой')
  wrongField(49,'Одна бронь','field1','INSERT INTO bookings (room) VALUES (?)|SELECT COUNT(room) FROM bookings')
  wrongField(49,'Хранилище визитов','field1','daymayr_db|root|visitors|SELECT, INSERT')
  wrongField(49,'Переход и журналы','field2','301 https://preview.test$request_uri|/var/log/nginx/preview_access.log|/var/log/nginx/preview_access.log')
  wrongField(49,'Параметры сайта','field0','daymayr|/var/www/daymayr|301|daymayr.test')
  wrongField(49,'Параметры сайта','field3','daymayr.test|/var/www/daymayr|301|localhost')
  const t=exercise(49,'Исправь связь с PHP'),values=t.step.values(t.start)
  assert.deepEqual(values,['fastcgi_pass','unix:'+t.start.disk])
  const failed=wrongField(49,t.step.name,'field1',values.join('|'))
  assert.deepEqual(failed.state,t.start)
  assert.equal(t.yes('fastcgi_pass|unix:/run/php/php-fpm.sock;',failed.state).state.disk,'/run/php/php-fpm.sock')
  for(const name of ['Примени конфигурацию','Проверь исправление']){
    wrongField(49,name,'field0','sudo nginx -t && systemctl reload nginx')
    wrongField(49,name,'field0','sudo systemctl reload nginx')
    wrongField(49,name,'field0','sudo nginx -t')
    wrongField(49,name,'field0','nginx -t')
    wrongField(49,name,'field0','sudo nginx -t ; sudo systemctl reload nginx')
  }
})

test('46 · вопрос про остатки допускает «ещё», но по-прежнему требует вопрос по теме',()=>{
  const t=exercise(46,'Запрос на склад')
  const ask=text=>t.step.cmd.replace(/[^|]+$/,text)
  for(const text of ['Какие размеры ещё есть?','Какие размеры еще остались?','Какие размеры ещё в наличии?']){
    const result=t.yes(ask(text))
    assert.equal(result.state.messages.at(-1).body,text)
  }
  for(const text of ['Какие размеры ещё есть','Какие размеры ещё не поступили?','Какие размеры ещё есть? Отмена.']){
    assert.deepEqual(wrongField(46,t.step.name,'message',ask(text)).state,t.start)
  }
})
test('46 · ошибки почты адресованы полям ящика, подключения, решения и отчёта',()=>{
  const config=exercise(46,'Свяжи Roundcube со Stalwart').step.cmd
  wrongField(46,'Три ящика','three','daymayr.test|director|sales|sales')
  wrongField(46,'Свяжи Roundcube со Stalwart','out',config.replace('587','993'))
  wrongField(46,'Свяжи Roundcube со Stalwart','verify',config.replace('да','нет'))
  wrongField(46,'Сверь у получателя','subject','manager@daymayr.test|Входящие|Витрина готова')
  wrongField(46,'Подтверждение времени','from','sales|Публикуем в пятницу в 10:00.')
  wrongField(46,'Что передать смене','decision','запрещено|10:00')
  wrongField(46,'Что передать смене','time','разрешено|10:01')
  wrongField(46,'Скрипт аудита','date','~/audit/audit.sh|%Y-%m-%d')
  wrongField(46,'Данные для смены','host','mail-01|Europe/Moscow')
})
test('46 · два отчёта по явным путям, порядок cat и знаки diff',()=>{
  const t=exercise(46,'Сверь изменения'),handover=exercise(46,'Данные для смены')
  const [a,b]=t.start.reports.map(r=>'~/audit/audit_report_'+r.stamp+'.txt')
  const both=t.yes('cat '+a+' '+b)
  assert.equal(both.out,t.yes().out)
  assert.match(t.yes('cat '+b+' '+a).out,/mail\.daymayr\.test\nEurope\/Moscow[\s\S]+mail-01\nEtc\/UTC/)
  assert.match(t.yes('diff -u '+b+' '+a).out,/-mail\.daymayr\.test\n-Europe\/Moscow\n\+mail-01\n\+Etc\/UTC/)
  assert.match(t.yes('diff '+a+' '+b.replace('~','/home/student')).out,/< mail-01[\s\S]+> mail\.daymayr\.test/)
  for(const op of ['cat','diff','diff -u']){
    t.no(op+' '+a+' '+a)
    const missing=t.no(op+' '+a+' '+b+'.old')
    assert.deepEqual(missing.state.readReports,[])
    handover.yes(undefined,t.next(t.yes(op+' '+a+' '+b,missing.state)))
  }
})

test('42 · разметка и доступ указывают точное поле, замер требует путь к каталогу сайта',()=>{
  for(const [name,key,line] of [
    ['Старт с образа','nic','Install|2|DHCP'],
    ['Доступ через sudo','root','install-01|нет пароля|student'],
    ['Сверь объём','disk','manual|80 ГБ'],
    ['Два раздела загрузки','bsize','ESP|512|ext4|511'],
    ['Отдели данные','service','/home|10|/var/log|40'],
    ['Заверши черновик','size','swap|3|/|остаток'],
    ['Проверка перед записью','machine','stock-02|да'],
    ['Сервер без рабочего стола','gui','SSH|standard|да'],
    ['Первый вход','media','student|пропустить'],
    ['Границы доступа','right','перезагрузка'],
    ['Ответ фотографу','fits','да']
  ])wrongField(42,name,key,line)
  assert.match(exercise(42,'Границы доступа').step.text,/NOPASSWD.*poweroff --no-block/)
  const site=exercise(42,'Поместится ли коллекция')
  assert.match(site.step.text,/передай.*\/var\/www/i)
  assert.ok(!site.no('df -h /var').state.spaceChecked)
  assert.ok(site.yes('df -h /var/www').state.spaceChecked)
})
test('43 · повторный вход SSH не подменяет согласие, форма поясняет смену режима',()=>{
  const t=exercise(43,'Узнай сервер')
  const cancelled=wrongField(43,t.step.name,'answer','no')
  assert.match(cancelled.advice,/поле/)
  assert.equal(cancelled.state.challenge,false)
  const retry=t.no('ssh student@10.10.10.2',cancelled.state)
  assert.match(retry.advice,/отпечатк/)
  assert.ok(retry.state.challenge&&!retry.state.known)
  assert.ok(t.yes('yes',retry.state).state.known)
  wrongField(43,'Исправь сеть','bridge','db-server|vmbr2')
  wrongField(43,'Сохрани доступ панели','mode','~/.ssh/id_ed25519.pub|~/.ssh/authorized_keys|заменить')
  wrongField(43,'Новое поручение','tag','contact.html|title|Контакты')
  wrongField(43,'Новое поручение','title','contact.html|h1|')
})

test('44 · отвеченный вызов менеджеру требует отбоя и новой попытки без ответа',()=>{
  const t=exercise(44,'Пропущенный вызов')
  const call=wrongField(44,t.step.name,'answer','101|103|Ответить')
  assert.match(call.advice,/поднял трубку/)
  assert.doesNotMatch(call.advice,/кто кому|направлен/)
  assert.ok(call.state.call&&!call.state.mail)
  const hung=t.no('||Отбой',call.state)
  assert.match(hung.advice,/ответ/i)
  assert.equal(hung.state.call,'')
  assert.ok(t.yes(undefined,hung.state).state.mail)
})
test('44 · поля регистрации и переноса сохраняют фактический порт второго телефона',()=>{
  wrongField(44,'Сигнализация SIP','bind','coffee-udp|0.0.0.0:5060|127.0.0.1')
  wrongField(44,'Путь голоса','hi','16000|16010')
  wrongField(44,'Три абонента','numbers','coffee-internal|101,103,102')
  wrongField(44,'Второй софтфон','server','102|0.0.0.0:5070|5092')
  wrongField(44,'Второй софтфон','port','102|127.0.0.1:5070|5091')
  const kitchen=exercise(44,'Поменяй профиль'),manager=exercise(44,'Верни кухню')
  const custom={...kitchen.start,contacts:{101:5091,102:5123}}
  assert.deepEqual(kitchen.step.values(custom),['102','127.0.0.1:5070','5123'])
  const unchanged=kitchen.no(kitchen.step.values(custom).join('|'),custom)
  assert.equal(unchanged.field,'user')
  assert.deepEqual(unchanged.state.contacts,custom.contacts)
  const switched=kitchen.yes('103|127.0.0.1:5070|5123',custom)
  assert.deepEqual(manager.step.values(switched.state),['103','127.0.0.1:5070','5123'])
})
test('45 · ошибки в маршруте и пробе звонка указывают на нужное поле',()=>{
  wrongField(45,'Продажи','label','202|Доставка|Enabled|15')
  wrongField(45,'Меню IVR','two','Магазин|welcome|202|201')
  wrongField(45,'Последняя минута','finish','График|пн|сб|10:00|20:00')
  wrongField(45,'Две ветки','else','График|Магазин|Магазин')
  const change=exercise(45,'Исправь входящий')
  assert.deepEqual(change.step.values(change.start),['Вход','IVR','Магазин'])
  wrongField(45,'Исправь входящий','type','Вход|IVR|Магазин')
  wrongField(45,'Включи новую схему','action','Submit')
  const apply=exercise(45,'Включи новую схему')
  assert.equal(apply.yes('применить изменения').state.applied,'hours')
  wrongField(45,'Повтори вечерний тест','key','пн|20:00|2|нет')
  wrongField(45,'Другой отдел','time','сб|19:60|2|да')
  wrongField(45,'Выходной','day','воскрес|12:00|нет|нет')
  wrongField(45,'Выходной','answer','вс|12:00|нет|да')
})

test('47 · поля опроса, ожидаемые значения из файла и выбор порога',()=>{
  const t=exercise(47,'Настройки на db-01')
  assert.deepEqual(t.step.values(t.start),['127.0.0.1','127.0.0.1','Zabbix server'])
  const changed=t.yes('192.168.56.30|192.168.56.30:10051|DAYMAYR DB Backup')
  assert.match(exercise(47,'Примени изменения').no('cat /etc/zabbix/zabbix_agentd.conf',changed.state).out,/ServerActive=192\.168\.56\.30:10051/)
  wrongField(47,t.step.name,'field0',t.step.values(t.start).join('|'))
  wrongField(47,t.step.name,'field1',t.step.cmd.replace('30|192.168.56.30','30|192.168.56.40'))
  wrongField(47,'Добавь хост','field2',exercise(47,'Добавь хост').step.cmd.replace('10050','10051'))
  wrongField(47,'Регулярный замер','field1','Zabbix agent|proc.num[mysqld]|15s')
  wrongField(47,'Когда объявить проблему','field1','High|last(/DAYMAYR DB Backup/proc.num[mariadbd])=1')
  wrongField(47,'Какую границу нарушили','field0','system.cpu.load[percpu,avg5]|>2')
  wrongField(47,'Какую границу нарушили','field1','vfs.fs.size[/,pfree]|>20')
})
test('48 · тихий test -r оставляет пустой вывод, код отказа виден до исправления',()=>{
  const check=exercise(48,'Что видит агент'),rights=exercise(48,'Чья группа'),grant=exercise(48,'Верни чтение')
  const cmd='sudo -u zabbix test -r /var/log/video_converter_errors.log'
  const result=check.yes(cmd)
  assert.equal(result.out,'')
  assert.ok(result.bad)
  assert.match(rights.view(check.next(result)),/test -r.*код 1.*нет прав/)
  assert.match(check.yes().out,/Permission denied/)
  const observed=rights.yes(undefined,check.next(result))
  const fixed=grant.yes('sudo chmod g+r /var/log/video_converter_errors.log',rights.next(observed))
  assert.doesNotMatch(grant.view(fixed.state),/код 1|нет прав/)
  const readable=check.yes(cmd,fixed.state)
  assert.ok(!readable.bad)
  assert.match(check.view(readable.state),/test -r.*код 0.*доступен/)
})
test('48 · форма различает ключ, сравнение, окно и решение о публикации',()=>{
  wrongField(48,'Шаблон для фотографий','field1','proc.num[python3,,,image_processor.py]|>=100|CRITICAL')
  wrongField(48,'Свяжи шаблон с узлом','field1','VideoConverter Monitor|db-01|192.168.56.10|10050')
  wrongField(48,'Исчез процесс','field1','proc.num[python3,,,video_converter.py]|>0')
  wrongField(48,'Очередь задержалась','field1','videoarchive.incoming.size|>=50')
  const log=exercise(48,'Ошибки с автозакрытием').step
  wrongField(48,log.name,'field1',log.cmd.replace('log[','logs['))
  wrongField(48,log.name,'field3',log.cmd.replace('5m','15m'))
  wrongField(48,'Передай смену','field0','video_102.mp4|проверить')
  wrongField(48,'Передай смену','field1','video_103.mp4|опубликовать')
})

test('42 · подключение носителя в VirtualBox предшествует монтированию в Debian',()=>{
  const attach=exercise(42,'Первый вход'),mount=exercise(42,'Подключи носитель')
  assert.match(attach.step.text,/VirtualBox.*\/dev\/sr1/)
  assert.match(mount.step.text,/Debian.*\/dev\/sr1.*\/mnt/)
  assert.ok(!mount.no(undefined,attach.start).state.mounted)
  const disk=attach.next(attach.yes())
  assert.ok(disk.media&&!disk.mounted)
  assert.ok(mount.yes(undefined,disk).state.mounted)
})

test('42–49 · пустое обязательное поле возвращает собственный ключ, начальные значения не решают задание',()=>{
  const issues=[]
  for(const [no,id] of Object.entries(ids)){
    const lesson=models[id]
    for(const [i,t] of lesson.steps.entries()){
      if(!t.form)continue
      const start=workState(lesson,i),label=no+'.'+(i+1)+' · '+t.name
      if(t.values){
        const initial=t.values(start)
        assert.equal(initial.length,t.form.length,label)
        assert.ok(initial.every(v=>typeof v==='string'),label)
        assert.ok(!workRun(lesson,i,start,initial.join('|')).passed,label)
      }
      for(const [j,[key]] of t.form.entries()){
        const fields=t.cmd.split('|')
        // Пустой пароль root в установщике Debian предусмотрен заданием.
        if(id===39&&key==='root'&&t.name==='Доступ через sudo'){
          assert.ok(workRun(lesson,i,start,'install-01||student').passed,label)
          continue
        }
        // Пустую строку в одиночном поле отсекает общий движок до вызова модели.
        fields[j]=fields.length===1?'ошибка':''
        const r=workRun(lesson,i,start,fields.join('|'))
        if(r.passed||r.field!==key)issues.push([label,key,r.field,r.advice])
      }
    }
  }
  assert.deepEqual(issues,[])
})
