import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,developer,minutes} from '../school/path.mjs'
import {changes,createChecker,matchesPractice,practiceResponse,terminalReply} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
import {first} from '../school/recall-first.mjs'
import {corrections} from '../school/corrections.mjs'
import {talkMinutes} from '../school/talk-time.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const html=read('index.html'),order=chapters.flatMap(c=>c.ids),graded={...changes,...familiar}
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))
const tab=()=>{const m=new Map;return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const stage=(sessionStorage=tab())=>new Function('RECALL_FIRST','recallChecker','checkRecall','recallTasks','sessionStorage',read('school/recall-steps.js')+';return recallFirst')(first,createChecker,createChecker(graded),graded,sessionStorage)

test('every self-check starts with an action, including the PBX panel',()=>{
  assert.deepEqual(order.filter(id=>id>2&&!first[id]),[])
  const steps=stage()
  for(const [key,ex] of Object.entries(first)){
    const id=Number(key)
    assert.ok(ex.task&&ex.hint&&ex.more&&ex.success,id)
    assert.ok(!ex.task.includes(ex.command),id+': the answer is in the task')
    assert.notEqual(ex.command,graded[id].command)
    for(const line of [ex.command,...ex.also||[]]){
      const fresh=stage()
      assert.deepEqual([fresh.run(id,line).ok,fresh.open(id)],[true,false],id+': '+line)
    }
    assert.equal(steps.run(id,'whoami').ok,false)
    assert.ok(steps.open(id))
  }
})
test('the graded answer waits for its turn and a repeat starts from the first half',()=>{
  const steps=stage()
  assert.match(steps.run(12,graded[12].command).error,/втором задании/)
  assert.ok(steps.open(12))
  steps.run(12,first[12].command);assert.ok(!steps.open(12))
  steps.reset(12);assert.ok(steps.open(12))
})
test('a reload keeps the second assignment open until the lesson is finished',()=>{
  const memory=tab()
  stage(memory).run(12,first[12].command)
  assert.ok(!stage(memory).open(12))
  stage(memory).reset(12)
  assert.ok(stage(memory).open(12))
  assert.ok(stage({getItem:()=>'broken',setItem(){}}).open(12))
})
test('the right answer earns the lesson at once, the finish still greets it as new',()=>{
  const from=html.indexOf('case"run":case"complete":{'),to=html.indexOf('}return{data:',from)
  const Wn={history:[]};let synced=0
  const act=new Function('Wn','l','i','c','ready','fresh','sync',`let u={};const e0=[{lessons:[{id:i,command:'x'}]}],ox={[i]:{output:'ok'}},
    pilotReady=()=>ready,recallFirst={open:()=>false},checkRecall=()=>({ok:c.command==='x',output:'ok'}),recallTasks={},
    introChapter={passed:()=>true},practiceResponse=()=>'',freshCredit=fresh,schoolPath={sync};switch(l){${html.slice(from,to)}}return {data:u}`)
  const fresh=new Set(),go=(l,i,command='x',ready=true)=>act(Wn,l,i,{command},ready,fresh,()=>synced++)
  assert.ok(go('run',12,'wrong').error);assert.equal(Wn.history.length,0)
  assert.equal(go('run',12).data.credited,true)
  assert.deepEqual([Wn.history.length,synced],[1,1])
  assert.equal(go('run',12).data.credited,undefined)
  assert.equal(go('complete',12).data.xp,100)
  assert.equal(go('complete',12).data.xp,0)
  assert.equal(Wn.history.length,1)
  // The first pages have no self-check, and lesson 3 waits for its dialogue.
  go('run',1);go('run',3,'x',false);assert.equal(Wn.history.length,1)
  assert.ok(go('complete',3,'x',false).error)
  assert.equal(go('complete',1).data.xp,100)
})
test('corrected dialogues keep their length and lose the old mistakes',()=>{
  // Исправления старых разговоров живут там же, где сам старый разговор.
  const old=id=>data[id].more?.turns||data[id].dialogue
  for(const [id,edits] of Object.entries(corrections))for(const [i,,right] of edits)
    assert.ok((old(id)[i].lead||'')+old(id)[i].text,id+'/'+i+': '+right)
  const text=id=>old(id).map(t=>t.text).join('\n')
  assert.match(text(36),/sudo updatedb/)
  assert.match(text(34),/UUID=/)
  assert.match(text(22),/mdadm\.conf/)
  assert.match(text(22),/update-initramfs/)
  assert.equal(new Set(text(41).match(/^\S+:x:100\d:/gm)).size,6)
})
test('browser time is given for every lesson and adds up honestly',()=>{
  const talk=talkMinutes(data),all=order.map(id=>talk[id])
  assert.ok(all.every((n,i)=>n>=10&&n<=60&&(i<2||n%5===0)),all.join())
  const hours=all.reduce((a,b)=>a+b)/60
  // The old transcript took about 17 h. Count the actual typed exercises.
  assert.equal(Math.round(hours),21,'Проверь длительность курса после изменения разбора')
  assert.ok(html.includes('На разборы Linux заложи примерно '+Math.round(hours)+' ч'))
  assert.ok(all.every((time,i)=>time<=minutes[order[i]]),'Разбор длиннее всего урока')
})
test('the route for developers names real lessons in order',()=>{
  const ids=developer.flatMap(p=>p.ids)
  assert.equal(new Set(ids).size,18)
  assert.ok(ids.every(id=>order.includes(id)))
  assert.deepEqual(ids,[...ids].sort((a,b)=>order.indexOf(a)-order.indexOf(b)))
})
test('оболочка различает перенаправление и знак внутри кавычек',()=>{
  for(const id of [17,24,42]){
    const {command}=first[id]
    for(const literal of ['">"',"'>'",'>>','<','|']){
      assert.equal(stage().run(id,command.replace(' > ',' '+literal+' ')).ok,false,id+' '+literal)
    }
    assert.ok(stage().run(id,command.replace(' > ','>')).ok)
  }
})
test('чистка Exim требует все оставшиеся компоненты и не захватывает соседние пакеты',()=>{
  for(const names of ['exim4','exim4*','exim4-base exim4-config','exim4-base exim4-config exim4-daemon-light nginx'])
    assert.equal(stage().run(27,'sudo apt purge '+names).ok,false)
  assert.ok(stage().run(27,'sudo apt purge exim4-config exim4-base exim4-daemon-light').ok)
})

test('самопроверка отвергает чужие домашние папки и разорванные операторы',()=>{
  const gate=stage(),second=createChecker(changes)
  for(const [id,line] of [[3,'cd assets & & mkdir fonts'],[11,'touch /home/student/.env_vars'],[36,'find /srv -name sizes.pdf 2 > /dev/null']])
    assert.equal(gate.run(id,line).ok,false,line)
  for(const [id,line] of [[3,'cd assets&&mkdir fonts'],[4,'mv ./photo3.gif ./images/'],[11,'touch /home/d.ivanov/.env_vars'],[36,'find /srv -name sizes.pdf -type f']])
    assert.equal(gate.run(id,line).ok,true,line)
  assert.equal(second(11,'ls -a /home/student/').ok,false)
  assert.equal(second(11,'ls -a /home/d.ivanov/').ok,true)
  assert.match(second(4,'ls -R images').output,/photo3.gif/)
  assert.match(second(4,'pwd').error,/^\/home\/student\/project_catalog\n/)
  assert.match(second(11,'pwd').error,/^\/home\/d.ivanov\n/)
})
test('№5 · точка в конце пути сохраняет список только своей домашней папки',()=>{
  const check=createChecker(changes)
  for(const flag of ['-al','-la','-a','--all','-A']){
    const list='ls '+flag+' ',home=check(11,list+'~')
    assert.ok(home.ok)
    for(const dir of ['~/.','/home/d.ivanov/.'])assert.deepEqual(check(11,list+dir),home)
  }
  for(const line of ['ls -al /home/student/.','ls -al ~/projects/.','ls -al ~/..','ls -al ./~/.',
    'ls -al "~/."','ls -al ""~/.','ls -al ~"/."','ls -al .//home/d.ivanov/.','./ls -al ~/.','sudo ~/ls -al ~/.','ls -al ~/. /tmp'])
    assert.equal(check(11,line).ok,false,line)
})
test('самопроверка № 6 сохраняет фактическую цель ссылки, в том числе после перезагрузки',()=>{
  const memory=tab(),path='/home/student/project_catalog/winter/coat.jpg'
  assert.ok(stage(memory).run(35,'ln -s '+path+' images/coat.jpg').ok)
  const previous=stage(memory)
  assert.ok(previous.output(35,changes[35].output).includes(' -> '+path))
  previous.reset(35)
  assert.ok(previous.run(35,first[35].command).ok)
  assert.ok(stage(memory).output(35,changes[35].output).includes(' -> ../winter/coat.jpg'))
})

test('47 первых и 47 итоговых заданий · все эталоны и пять ошибочных вариантов в каждом',()=>{
  const gate=stage(),second=createChecker(changes)
  const wrongValue={'Маршрут АТС':'почта 202','Перенос':'/dev/sda4 да','Письмо':'sales Отправленные'}
  let count=0
  for(const [role,bank] of [['С1',first],['С2',graded]])for(const [key,t] of Object.entries(bank)){
    const id=Number(key),grade=line=>{
      if(role==='С1'){gate.reset(id);return gate.run(id,line).ok}
      return changes[id]?second(id,line).ok:matchesPractice(id,line,t.command)
    }
    const label='№'+(order.indexOf(id)+1)+' '+role+' '
    assert.equal(grade(t.command),true,label+t.command)
    for(const line of [...t.also||[],...Object.keys(t.other||{})])assert.equal(grade(line),true,label+line)
    for(const line of [t.command+'x',t.command+' && pwd',t.command.replace(/\w(?=\W*$)/,'_'),
      t.command+' | cat',t.editor?wrongValue[t.editor]||t.command.replace('0 2','2 0'):t.command.replace(/^\S+/,s=>s.toUpperCase())])
      assert.equal(grade(line),false,label+line)
    count++
  }
  assert.equal(count,94)
})
test('доступ, роли, фильтры, приоритеты, обслуживание диска · из слепой проверки',()=>{
  const maybe=stage(),second=createChecker(changes)
  for(const [id,line] of [[28,'usermod -aG sudo intern'],[41,'usermod -aG developers zarina.r'],[12,'systemctl enable nginx'],
    [19,'sudo renice -n 10 -p 42'],[33,'fsck -y /dev/sdb1'],[25,'lvcreate -n data -L 20G vg0']])
    assert.equal(maybe.run(id,line).ok,false,line)
  for(const [id,line] of [[20,'nginx -t'],[24,"grep -E '403|404' ~/project/access.log"],[24,"grep '40[34]' ~/project/access.log"]])
    assert.equal(second(id,line).ok,false,line)
  for(const [id,line] of [[17,'sudo grep -F ERROR access.log > ~/errors.log'],[23,'sudo systemctl reload named.service'],
    [45,'ping -4 -c 3 10.10.10.1'],[48,'sudo ufw allow in 2222/tcp'],[7,'sudo service smbd restart'],
    [21,'tar -czf /tmp/site.tar.gz -C /var/www istore'],[13,'journalctl -b | grep -i Failed'],
    [38,'sudo systemctl --now disable lighttpd'],[22,'sudo mdadm -C /dev/md0 -l1 -n2 /dev/vdc1 /dev/vdb1'],
    [33,'sudo lsblk -f'],[25,'sudo lvcreate --name=data --size=20G vg0'],
    [46,'sudo mount -t ext4 /dev/vg_storage/lv_data /mnt/lvm_data'],[14,'sudo zabbix_get --host 192.168.56.41 --key agent.ping']])
    assert.ok(stage().run(id,line).ok,line)
  for(const [id,line] of [[23,'dig @10.0.1.10 git.office.local A +short'],[45,'ip -4 r'],
    [24,"awk '$9 == 403 || $9 == 404' ~/project/access.log"],[24,"grep '\" 40[34] ' ~/project/access.log"],
    [42,'grep -cF ERROR data/raw/events.log'],[38,'dpkg-query -S /usr/bin/curl'],[34,'findmnt -S /dev/sdb1'],
    [21,'tar -tf '+graded[21].insert.replace('%F','%Y-%m-%d')],[49,'curl -sS https://daymayr.test/index.php --cacert /etc/ssl/certs/daymayr.crt']])
    assert.ok(second(id,line).ok,line)
  assert.ok(matchesPractice(28,'id -Gn intern',graded[28].command))
  assert.ok(matchesPractice(28,'id -nG intern',graded[28].command))
  assert.ok(!matchesPractice(28,'id -nG',graded[28].command))
  assert.ok(!matchesPractice(6,'nginx -t',graded[6].command))
  for(const id of [32,33]){
    const bad=stage().run(id,'sudo mkfs -t ext4 /dev/vda1')
    assert.ok(!bad.ok)
    assert.match(bad.error,/системный диск|системн.*раздел/)
    assert.doesNotMatch(bad.error,/пробовать на своём/)
  }
})
test('вывод соответствует выбранной команде, даже когда результат засчитывает то же действие',()=>{
  const out=(id,cmd)=>stage().run(id,cmd).output
  assert.match(out(21,'tar -czvf /tmp/site.tar.gz /var/www/istore'),/prices.txt/)
  assert.equal(out(21,'tar -czf /tmp/site.tar.gz -C /var/www istore'),'')
  assert.equal(out(15,'pgrep -f image_processor.py'),'812')
  assert.equal(out(16,'hostname -I'),'10.20.5.14')
  assert.match(out(16,'ip -br addr'),/^ens19 +UP/)
  assert.equal(out(37,'sudo useradd -m dev_user'),'')
  assert.match(out(37,'sudo adduser dev_user'),/Adding user/)
  assert.match(graded[48].output,/\n22\/tcp/)
  assert.match(graded[48].output,/\n2222\/tcp/)
})

test('первые задачи · разные записи пути к тому же файлу на том же стенде',()=>{
  for(const [id,line] of [[3,'cd assets && mkdir ./fonts'],[4,'mv photo3.gif ~/project_catalog/images/'],
    [35,'ln -s ~/project_catalog/winter/coat.jpg images/'],[36,'find /srv/ -type f -name sizes.pdf']])
    assert.equal(stage().run(id,line).ok,true,line)
  assert.equal(createChecker(graded)(11,'ls -A .').ok,true)
  assert.equal(stage().run(4,'mv photo3.gif ~/project_catalog/other/images/').ok,false)
})

test('ошибка в выборе диска не должна вести к совету повысить права',()=>{
  for(const [id,line] of [[32,'mkfs.ext4 /dev/vda1'],[33,'fsck -y /dev/vda1'],[22,'mdadm -C /dev/md0 -l1 -n2 /dev/vda1 /dev/vdc1']]){
    for(const prefix of ['','sudo ']){
      const answer=stage().run(id,prefix+line)
      assert.ok(!answer.ok)
      assert.match(answer.error,/системный диск/)
      assert.doesNotMatch(answer.error,/sudo/)
    }
    const without=(id===33?graded[id]:first[id]).command.replace(/^sudo /,'')
    const result=id===33?createChecker(changes)(id,without):stage().run(id,without)
    assert.match(result.error,/права администратора/)
  }
})

test('группы, автозапуск, копия и журналы · перенос и надёжные альтернативы',()=>{
  const second=createChecker(changes)
  assert.match(stage().run(28,'sudo whoami').error,/^root\n/)
  for(const [id,line] of [[20,'sudo cp -n /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak'],
    [17,'sudo cat access.log | grep ERROR > ~/errors.log'],[42,'grep ERROR ./data/raw/events.log > errors.txt']])
    assert.ok(stage().run(id,line).ok,line)
  for(const [id,line] of [[12,'sudo systemctl status nginx.service'],[27,"dpkg-query -l 'exim4*'"],
    [24,"grep -E '\" (404|403) ' ~/project/access.log"],[30,'dig mail.daymayr.test +short']])
    assert.ok(second(id,line).ok,line)
  assert.ok(!second(15,'ls .//var/photostock/queue | wc -l').ok)
  assert.ok(!second(41,'groups aslan.a').ok)
})

test('порядок участников RAID виден после проверки и после обновления страницы',()=>{
  const storage=tab(),pair=stage(storage)
  const answer=pair.run(22,'sudo mdadm -C /dev/md0 -l1 -n2 /dev/vdc1 /dev/vdb1')
  assert.ok(answer.ok)
  for(const current of [pair,stage(storage)])
    assert.match(current.output(22,graded[22].output),/vdb1\[1\] vdc1\[0\]/)
  pair.reset(22)
  assert.ok(pair.run(22,first[22].command).ok)
  assert.match(pair.output(22,graded[22].output),/vdc1\[1\] vdb1\[0\]/)
})
test('допустимые ответы в сети, cron, хранилищах и финальном проекте',()=>{
  const check=createChecker(changes)
  for(const [id,line] of [[45,'ping 10.10.10.1 -c3'],[48,'sudo ufw allow to any port 2222 proto tcp'],
    [16,'ip -4 addr show dev ens19'],[15,"ps aux | grep 'image_processor\\.py'"],[33,'lsblk --fs'],
    [25,'sudo lvcreate -L20G -n data vg0'],[13,'journalctl --boot | grep -i failed'],
    [10,'00 02 * * * /home/student/backup.sh'],[49,'sudo nginx -t && sudo service nginx reload']])
    assert.equal(stage().run(id,line).ok,true,line)
  for(const [id,line] of [[23,'dig @10.0.1.10 git.office.local'],[47,'grep -F help ~/istore/server_monitor.sh'],
    [8,'systemctl status asterisk --no-pager'],[44,'ps aux --sort=-pmem | head -6'],[34,'findmnt --mountpoint /var/log/nginx']])
    assert.ok(check(id,line).ok,line)
  for(const [id,line,original] of [[6,'sudo nginx -t -c /etc/nginx/nginx.conf','sudo nginx -t'],[7,'systemctl status smbd','systemctl is-active smbd'],
    [19,'ionice --pid 42'],[28,'id intern'],[32,'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS']])
    assert.ok(matchesPractice(id,line,original||graded[id].command),line)
  assert.match(stage().run(37,'sudo useradd dev_user').error,/домашн/)
  assert.match(terminalReply(10,'sudo crontab -l',graded[10]),/таблицу root/)
  for(const wrong of ['2 0 * * * /home/student/backup.sh','0 2 * * /home/student/backup.sh','chmod +x ~/backup.sh'])
    assert.equal(stage().run(10,wrong).ok,false)
})

test('Папка с именем ~ не подменяет домашнюю, рабочие относительные пути и подробный список остаются',()=>{
  const answers=createChecker(graded)
  for(const [id,bad,good,badList,goodList] of [
    [3,'mkdir ./~/daymayr_project/assets/fonts','mkdir -p ./assets/fonts','ls ./~/daymayr_project/assets','ls assets'],
    [4,'mv ./~/project_catalog/photo3.gif images/','mv ./photo3.gif ./images/','ls ./~/project_catalog/images','ls ./images/'],
    [11,'touch ./~/.env_vars','touch ~/.env_vars','ls -a ./~','ls -a ~'],
    [35,'ln -s ./~/project_catalog/winter/coat.jpg images/coat.jpg','ln -s ../winter/coat.jpg ./images/coat.jpg','ls -la ./~/project_catalog/images','ls -la ./images/']
  ]){
    const s=stage()
    assert.equal(s.run(id,bad).ok,false,bad)
    assert.equal(s.open(id),true)
    assert.equal(s.run(id,good).ok,true,good)
    assert.equal(answers(id,badList).ok,false,badList)
    const result=answers(id,goodList)
    assert.ok(result.ok,goodList)
    if(id===35)assert.match(result.output,/ \.\.\n.*coat.jpg -> \.\.\/winter\/coat.jpg/)
  }
})

test('№39 · подробный отчёт mdadm показывает те же роли, что mdstat',()=>{
  const read=line=>practiceResponse(22,line,graded[22].command,graded[22].output)
  const pair=stage()
  assert.ok(pair.run(22,'sudo mdadm -C /dev/md0 -l1 -n2 /dev/vdc1 /dev/vdb1').ok)
  for(const cmd of ['sudo mdadm --detail /dev/md0','sudo mdadm -D /dev/md0']){
    assert.match(read(cmd),/0 +active sync +\/dev\/vdb1/)
    assert.match(pair.output(22,read(cmd)),/0 +active sync +\/dev\/vdc1\n.*1 +active sync +\/dev\/vdb1/)
  }
  assert.equal(read('sudo mdadm --detail /dev/md1'),null)
  assert.equal(read('sudo mdadm --create /dev/md0'),null)
})

test('Проверки 8–19 принимают составные варианты с тем же результатом, различают оболочку и awk',()=>{
  const answers=createChecker(changes)
  for(const [id,line] of [[28,'sudo usermod -aG photos,sudo intern'],[41,'sudo usermod -aG managers,developers zarina.r'],
    [29,'chmod 0644 ./index.html'],[27,'sudo dpkg -P exim4-config exim4-base exim4-daemon-light'],[12,'sudo systemctl enable --now nginx.service']]){
    assert.equal(stage().run(id,line).ok,true,line)
  }
  for(const [id,line] of [[28,'sudo usermod -G sudo intern'],[41,'sudo usermod -G developers zarina.r']])
    assert.match(stage().run(id,line).error,/заменит/)
  assert.equal(stage().run(27,'sudo dpkg -r exim4-base exim4-config exim4-daemon-light').ok,false)
  assert.equal(stage().run(12,'sudo systemctl --now enable mysql.service').ok,false)
  for(const cmd of [`grep -E '" (403|404) '`,`awk '$9==403 || $9 == 404'`,`awk '$9==404||$9==403'`])
    assert.ok(answers(24,cmd+' ~/project/access.log').ok,cmd)
  for(const cmd of [`awk "$9 == 403 || $9 == 404"`,`awk '$9==403 || $9 == 403'`,`grep' 40[34] '`])
    assert.equal(answers(24,cmd+' ~/project/access.log').ok,false,cmd)
  assert.equal(answers(42,'wc -l ./errors.txt').output,'3 ./errors.txt')
  assert.equal(answers(42,'wc -l data/raw/events.log').ok,false)
})

test('№8, 17–19 · совет указывает на логин, метку, код или файл без зачёта',()=>{
  const check=createChecker(changes),gate=stage()
  for(const line of ['id student','sudo id -Gn editor','groups photoadmin','groups']){
    assert.ok(!matchesPractice(28,line,graded[28].command))
    assert.match(terminalReply(28,line,graded[28]),/intern/,line)
  }
  for(const line of ['sudo cat ./access.log | grep WARNING > ~/errors.log','sudo grep -F "INFO" ./access.log > ~/errors.log']){
    assert.match(gate.run(17,line).error,/метк.*ERROR/i,line)
    assert.ok(gate.open(17))
  }
  for(const line of ['sudo ./grep ERROR access.log','sudo cat access.log | ./grep ERROR','sudo grep ERROR .//var/log/nginx/access.log'])
    assert.equal(gate.run(17,line+' > ~/errors.log').ok,false,line)
  assert.ok(gate.run(17,'sudo cat ./access.log | grep ERROR > ~/errors.log').ok)
  for(const code of [403,404]){
    const result=check(24,`awk '$9==${code} || $9 == ${code}' ~/project/access.log`)
    assert.match(result.error,/403.*404|404.*403/)
  }
  for(const line of [`awk '$9==403||$9==404' "~/project/access.log"`,`grep '" 40[34] ' '~/project/access.log'`])
    assert.match(check(24,line).error,/тильд.*кавыч.*пут/i,line)
  assert.match(check(24,`awk '$9==403||$9==404' ~/project/shop.log`).error,/путь.*access\.log/)
  for(const line of [`./awk '$9==403||$9==404' ~/project/access.log`,`grep '" 40[34] ' .//home/student/project/access.log`])
    assert.equal(check(24,line).ok,false,line)
  for(const line of ['wc -l ./data/raw/events.log','wc --lines < data/raw/events.log'])
    assert.match(check(42,line).error,/errors\.txt/,line)
  assert.equal(check(42,'wc -l errors.txt').output,'3 errors.txt')
})
test('варианты из разбора работают и в новых обстоятельствах самопроверки',()=>{
  const answers=createChecker(changes)
  for(const [id,cmd] of [
    [17,'sudo grep ERROR ./access.log > ~/errors.log'],[24,'grep -F EvilBot ~/project/access.log > ~/project/bot.txt'],
    [42,'grep -F ERROR data/raw/events.log > errors.txt'],[23,'sudo service bind9 reload'],
    [19,'sudo ionice -c 2 -n 7 --pid 42'],[38,'sudo systemctl --now disable lighttpd.service'],
    [33,'lsblk -o NAME,FSTYPE,UUID,MOUNTPOINTS'],[13,'journalctl -b | grep --ignore-case Failed'],
    [16,'ip addr show dev ens19']
  ])assert.ok(stage().run(id,cmd).ok,cmd)
  for(const [id,cmd] of [
    [24,'awk "\\$9 == 403 || \\$9 == 404" ~/project/access.log'],[23,'nslookup git.office.local. 10.0.1.10'],
    [5,'chmod ug+x ~/backup.sh'],[21,'tar -tzf /var/backups/istore-backup-$(date +%Y-%m-%d).tar.gz'],
    [47,'grep help ./istore/server_monitor.sh'],[30,'nslookup mail.daymayr.test.']
  ])assert.ok(answers(id,cmd).ok,cmd)
  for(const [id,cmd] of [
    [17,'sudo grep -F ERROR ./access.log > ./~/errors.log'],[42,'grep -F ERRORdata/raw/events.log > errors.txt'],
    [19,'sudo ionice -c 2 -n 7 --pid 24'],[33,'sudo e2fsck -f -y /dev/vda1'],
    [13,'journalctl -b | grep failed'],[16,'ip addr show dev ens20']
  ])assert.equal(stage().run(id,cmd).ok,false,cmd)
  for(const [id,cmd] of [
    [23,'nslookup git.office.local. 10.0.1.21'],[5,'chmod go+x ~/backup.sh'],[24,'awk "$9 == 403 || \\$9 == 404" ~/project/access.log'],
    [21,"tar -tzf '/var/backups/istore-backup-$(date +%Y-%m-%d).tar.gz'"],
    [30,'nslookup mail.daymayr.test..']
  ])assert.equal(answers(id,cmd).ok,false,cmd)
})
test('чтение статуса возвращает данные именно запрошенного вида',()=>{
  const answers=createChecker(changes)
  const reply=(id,cmd)=>practiceResponse(id,cmd,graded[id].command,graded[id].output)
  assert.match(reply(14,'systemctl --no-pager status zabbix-agent'),/Active: active/)
  assert.match(reply(10,'sudo crontab -u student -l'),/^0 2 /)
  assert.equal(reply(10,'sudo crontab -u root -l'),null)
  assert.equal(reply(40,'ldconfig -p | grep libphoto.so.1'),graded[40].output.split('\n')[0])
  assert.equal(reply(40,'ldconfig -p | grep libphoto.so.2'),null)
  assert.match(reply(32,'lsblk -f'),/FSTYPE[\s\S]+vdb1\s+ext4/)
  assert.match(answers(34,'df -h /var/log/nginx').output,/Filesystem.*\n\/dev\/sdb1.*nginx/)
  assert.match(answers(34,'findmnt -M /var/log/nginx').output,/TARGET.*\n.*nginx.*sdb1.*ext4/)
  assert.match(answers(39,'df -hT').output,/Type[\s\S]+vfat.*\/boot\/efi/)
  assert.match(stage().run(44,'ps -p 2140 -o user,pid,args').error,/student\s+2140 sleep 600/)
  assert.match(terminalReply(22,'sudo mdadm --wait /dev/md0',graded[22]),/Ожидание/)
  assert.doesNotMatch(stage().run(9,'почта 202').error,/101/)
})


test('ссылка с абсолютной целью и путём, порядок флагов и уточнение поиска',()=>{
  const second=createChecker(changes)
  for(const [id,line] of [[35,'ln -s ~/project_catalog/winter/coat.jpg ~/project_catalog/images/coat.jpg'],
    [35,'ln -s ../winter/coat.jpg /home/student/project_catalog/images/'],
    [36,'find /srv -type f -name sizes.pdf 2>/dev/null'],[36,'find /srv -name sizes.pdf -type f 2> /dev/null']])
    assert.equal(stage().run(id,line).ok,true,line)
  assert.ok(!stage().run(35,'ln -s winter/coat.jpg images/coat.jpg').ok)
  assert.ok(!stage().run(35,'ln -s ~/project_catalog/winter/coat.jpg ~/images/coat.jpg').ok)
  assert.match(second(11,'ls -al .').output,/\.env_vars/)
  for(const flags of ['-li','-il'])
    assert.match(second(35,'ls '+flags+' ./images/').output,/\d+ lrwx.*coat.jpg ->/)
})

test('код сразу после запроса и тип файловой системы есть в самом ответе',()=>{
  const second=createChecker(changes)
  for(const line of ["grep ' 40[34] '","grep -E ' (404|403) '","grep -E ' 40(3|4) '"]){
    const r=second(24,line+' ~/project/access.log')
    assert.ok(!r.ok,line)
    assert.match(r.error,/200 404/)
  }
  assert.match(second(24,changes[24].command).output,/" 404 .*\n.*" 403 /)
})


test('сеть, копия и проверка скрипта принимают варианты из разбора',()=>{
  const second=createChecker(changes)
  for(const [id,line] of [[45,'ping -4 10.10.10.1 -c 3'],[48,'sudo ufw allow in proto tcp to any port 2222'],
    [21,'tar -czf /tmp/site.tar.gz -C /var/www/ istore/'],[47,'bash -n ./istore/server_monitor.sh']])
    assert.equal(stage().run(id,line).ok,true,line)
  assert.equal(second(23,'dig @10.0.1.10 git.office.local +tcp +short').output,'10.0.1.21')
  assert.ok(!stage().run(47,'bash ./istore/server_monitor.sh').ok)
  assert.ok(!stage().run(21,'tar -czf /tmp/site.tar.gz -C /var/www/ istore2/').ok)
  for(const entry of ['00 02 * * * /bin/bash /home/student/backup.sh','0 02 * * * /home/student/backup.sh']){
    const store=tab()
    assert.ok(stage(store).run(10,entry).ok)
    assert.equal(stage(store).output(10,familiar[10].output),entry)
  }
})


test('Проверки 8–19 и 36–38 согласованы со способами, доступными в разборе',()=>{
  const second=createChecker(changes)
  for(const [id,line,group] of [[28,'sudo usermod -G photos,sudo intern','photos'],[41,'sudo usermod -G managers,developers zarina.r','managers']]){
    const result=stage().run(id,line)
    assert.ok(!result.ok)
    assert.ok(result.error.includes(group+' указана'))
    assert.ok(!result.error.includes('пропадёт '+group))
  }
  for(const [id,line] of [[10,'sudo -u student crontab -l'],[29,'ls -la index.html'],[13,'sudo systemctl get-default']])
    assert.ok(matchesPractice(id,line,graded[id].command),line)
  for(const [id,line] of [[27,'dpkg -l | grep -F exim4'],[12,'systemctl --no-pager status nginx'],
    [24,"grep -E '\" 40[43] ' ~/project/access.log"],[42,'grep -c -F ERROR data/raw/events.log'],
    [42,'grep ERROR data/raw/events.log | wc --lines'],[34,'df --human-readable /var/log/nginx']])
    assert.ok(second(id,line).ok,line)
  for(const [id,line] of [[34,'sudo mount -t ext4 /dev/sdb1 /var/log/nginx/'],[33,'sudo lsblk --fs'],
    [13,'journalctl -b --grep failed']])assert.ok(stage().run(id,line).ok,line)
  const safe=second(33,'sudo e2fsck -n /dev/sdb1')
  assert.ok(!safe.ok)
  assert.match(safe.error,/не меняет/)
})


test('Одинаковые действия в разборе и самопроверке получают одинаковый результат',()=>{
  const second=createChecker(changes)
  for(const [id,line] of [[16,'ip -4 address'],[14,'zabbix_get -k agent.ping -s 192.168.56.41'],
    [15,'pgrep -fa image_processor.py'],[49,'sudo nginx -t -c /etc/nginx/nginx.conf && sudo systemctl reload nginx']])
    assert.ok(stage().run(id,line).ok,line)
  for(const [id,line] of [[11,'ls -al ~/'],[23,'dig @10.0.1.10 git.office.local A +tcp +short'],[16,'ping -4 -c4 10.20.5.21'],[8,'sudo systemctl status asterisk.service --no-pager'],
    [15,'grep --fixed-strings coat-08.jpg /var/log/photostock.log']])
    assert.ok(second(id,line).ok,line)
  for(const [id,line] of [[16,'ping -4 -c3 10.20.5.21'],[8,'sudo systemctl status ssh.service --no-pager'],[15,'ls -1 /var/photostock/queue/ | wc --bytes']])
    assert.ok(!second(id,line).ok,line)
  assert.ok(!stage().run(49,'sudo nginx -t -c /etc/nginx/demo.conf && sudo systemctl reload nginx').ok)
  const directory=second(35,'ls -li images').output.split('\n').slice(1)
  assert.equal(directory.length,5)
  for(const line of directory)assert.match(line,/^\d+ [l-]/)
  assert.equal(new Set(directory.map(s=>s.split(' ')[0])).size,5)
})


test('№14 и 18 · узкая выборка и обратный порядок альтернатив',()=>{
  const wrong=stage().run(27,"sudo apt purge 'exim4*'")
  assert.ok(!wrong.ok)
  assert.match(wrong.error,/Маска.*другие пакеты/)
  const test=createChecker(changes)
  assert.ok(test(24,"grep -E '\" 40(4|3) ' ~/project/access.log").ok)
  assert.doesNotMatch(test(24,"grep -E '\" 40(5|3) ' ~/project/access.log").error,/Одних пробелов/)
})


test('варианты из разбора проходят и в самопроверке только для нужной цели',()=>{
  for(const [id,line,wrong] of [
    [19,'sudo ionice -c 2 -n 7 --pid=42','ionice -c 2 -n 7 --pid=42'],
    [19,'sudo ionice -c2 -n7 --pid=42','sudo ionice -c2 -n7 --pid=24'],
    [33,'lsblk --fs','lsblk --tree'],
    [33,'lsblk --output NAME,FSTYPE,UUID,MOUNTPOINTS','lsblk -o NAME,UUID'],
    [13,'journalctl -bx | grep -i Failed','journalctl -x | grep -i failed'],
    [13,'sudo journalctl --boot | grep -i failed','sudo journalctl | grep -i failed'],
    [22,first[22].command.replace('level=1','level=raid1'),first[22].command.replace('level=1','level=raid0')],
    [22,first[22].command.replace('level=1','level=raid1'),first[22].command.replace('vdc1','vdb1')],
    [16,'ip -4 -brief address','ip -6 -brief address']
  ]){
    const s=stage()
    assert.equal(s.run(id,wrong).ok,false,wrong)
    const good=s.run(id,line)
    assert.ok(good.ok,line)
    if(id===16)assert.match(good.output,/^ens19\s+UP\s+10\.20\.5\.14\/24/)
  }
  const check=createChecker(changes)
  for(const [id,line,wrong,pattern] of [
    [17,'sudo wc -l ./access.log','wc -l ./access.log',/^150425 \.\/access\.log$/],
    [17,'sudo cat ./access.log | wc -l','cat ./access.log | wc -l',/^150425$/],
    [44,'ps aux --sort=-%mem | head --lines 6','ps aux --sort=-%mem | head --lines 5',/USER.*\n.*convert/],
    [34,'df -h /var/log/nginx/','df -h /var/log/',/sdb1.*nginx/],
    [34,'findmnt --mountpoint /var/log/nginx/','findmnt --mountpoint /var/log/nginx.bak/',/nginx.*sdb1/],
    [39,'df --human-readable --print-type','df --print-type',/Type[\s\S]+24K/]
  ]){
    assert.equal(check(id,wrong).ok,false,wrong)
    assert.match(check(id,line).output,pattern,line)
  }
  const run=(id,line)=>practiceResponse(id,line,graded[id].command,graded[id].output)
  for(const [id,line,wrong,pattern] of [
    [19,'sudo ionice --pid=42','sudo ionice --pid=24',/prio 7/],
    [40,'ldconfig -p | grep libphoto','ldconfig -p | grep libphoto.so.2',/^libphoto\.so\.1 [^\n]+$/],
    [32,'lsblk -f /dev/vdb','lsblk -f /dev/vda',/FSTYPE[\s\S]+vdb1\s+ext4/],
    [32,'lsblk --fs /dev/vdb1','lsblk -f /dev/vdb2',/FSTYPE.*\nvdb1\s+ext4/],
    [25,'sudo lvs -o vg_name,lv_name,lv_size,devices','sudo lvs -o vg_name',/VG.*LV.*Devices\nvg0 data 20\.00g \/dev/]
  ]){
    assert.equal(run(id,wrong),null,wrong)
    assert.match(run(id,line),pattern,line)
    if(id===32)assert.doesNotMatch(run(id,line),/vda/)
  }
})


test('№27 · выбор чужой таблицы распознаётся, зачёта нет',()=>{
  for(const user of ['root','test_dev']){
    const cmd='sudo -u '+user+' crontab -l'
    assert.equal(matchesPractice(10,cmd,'crontab -l'),false)
    assert.match(terminalReply(10,cmd,graded[10]),/-u.*пользователя.*student/)
  }
})

test('№17, 19 · ./ перед именем допустимо, лишение прав и подмена пути распознаются',()=>{
  const answers=createChecker(changes)
  for(const [id,line] of [[17,'sudo cat ./access.log | grep ERROR > ~/errors.log'],[42,'cat ./data/raw/events.log | grep ERROR > errors.txt']])
    assert.equal(stage().run(id,line).ok,true,line)
  for(const [id,line] of [[17,'cat ./access.log | grep ERROR > ~/errors.log'],[42,'cat ./data/raw/events.log | grep ./ERROR > errors.txt']])
    assert.equal(stage().run(id,line).ok,false,line)
  assert.equal(answers(42,'grep ERROR ./data/raw/events.log | wc -l').output,'3')
  assert.equal(answers(42,'grep ERROR ./data/raw/events.log | wc -w').ok,false)
  assert.equal(answers(42,'wc --lines ./errors.txt').output,'3 ./errors.txt')
  assert.equal(answers(42,'wc -l < ./errors.txt').output,'3')
  assert.match(terminalReply(10,'sudo -u student crontab -e',graded[10]),/-e.*правки.*-l/)
})

test('№48 · исправленная ошибка не мешает публикации, а пустая очередь не доказывает успех',()=>{
  const a=stage(),second=createChecker(changes)
  assert.match(a.run(15,'pgrep -af video_converter.py').error,/ролики.*image_processor/)
  assert.match(a.run(15,'pgrep -af image_processor.py').output,/812/)
  assert.match(second(15,'grep -F coat-09.jpg /var/log/photostock.log').error,/OK/)
  assert.match(second(15,'ls /var/photostock/queue | wc -l').error,/нет файлов/)
  assert.match(second(15,'grep ERROR /var/log/photostock.log').error,/исправленную/)
  assert.match(second(15,'grep -F coat-08.jpg /var/log/photostock.log').output,/ERROR coat-08/)
})

test('все разрешённые программы распознаются и при ошибке в аргументе',()=>{
  for(const [id,t] of [...Object.entries(first),...Object.entries(graded)]){
    if(t.editor)continue
    for(const c of [t.command,...t.also||[],...Object.keys(t.other||{})]){
      const verb=c.replace(/^sudo +/,'').split(' ')[0]
      assert.doesNotMatch(terminalReply(Number(id),verb+' wrong',t),/не знает команды/,c)
    }
  }
})


test('№30–40 · права на чтение, выбор диска, формат пути и эквивалентные единицы размера',()=>{
  const answers=createChecker(changes)
  for(const path of ['/sbin','/usr/sbin'])assert.ok(matchesPractice(40,'sudo '+path+'/ldconfig -p','ldconfig -p'))
  assert.ok(!matchesPractice(40,'sudo /sbin/ldconfig','ldconfig -p'))
  assert.ok(stage().run(44,'sudo kill -s TERM 2140').ok)
  assert.ok(!stage().run(44,'sudo kill -s KILL 2140').ok)
  assert.equal(answers(44,'ps aux --sort -pmem | head -6').output.split('\n').length,6)
  assert.ok(!answers(44,'ps aux --sort pmem | head -6').ok)
  const tree=practiceResponse(32,'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS /dev/vdb','lsblk -f')
  assert.match(tree,/vdb1.*ext4/)
  assert.doesNotMatch(tree,/vda/)
  for(const cmd of ['findmnt /var/log/nginx','sudo findmnt /var/log/nginx/','sudo findmnt -S /dev/sdb1','lsblk --fs /dev/sdb1']){
    const result=answers(34,cmd)
    assert.match(result.output,/sdb1/,cmd)
    assert.match(result.output,/\/var\/log\/nginx/,cmd)
  }
  assert.ok(!answers(34,'findmnt /var/log/apache2').ok)
  assert.ok(!answers(34,'lsblk --fs /dev/sda1').ok)
  assert.ok(answers(46,'sudo df --human-readable /mnt/lvm_data').ok)
  assert.match(stage().run(25,'sudo lvcreate -n data -L 20M vg0').error,/1024/)
  for(const line of ['-n data -L 20480M','-L20480m -n data','--name=data --size=20480M'])
    assert.ok(stage().run(25,'sudo lvcreate '+line+' vg0').ok,line)
  for(const value of ['2048M','20M','20480G','20481M','20480','20G 20G'])
    assert.ok(!stage().run(25,'sudo lvcreate -n data -L '+value+' vg0').ok,value)
})


test('№48 · буквальная точка и полный путь работают так же, как при разборе',()=>{
  const second=createChecker(changes)
  for(const name of ['image_processor.py','image_processor\\.py','image_processor[.]py']){
    for(const dir of ['','/opt/photostock/']){
      for(const list of ['ps -ef','ps aux']){
        const find=list+" | grep '"+dir+name+"'"
        assert.match(stage().run(15,find).output,/812 .*image_processor\.py/,find)
        assert.ok(!stage().run(15,find.replace('image_processor','video_converter')).ok)
        assert.ok(!stage().run(15,find+' archive.txt').ok)
      }
      const cmd="pgrep -af '"+dir+name+"'"
      assert.match(stage().run(15,cmd).output,/812 python3 .*image_processor\.py/,cmd)
      assert.ok(!stage().run(15,cmd.replace('image_processor','video_converter')).ok)
    }
  }
  for(const sep of ['.','\\.','[.]']){
    const cmd="grep 'coat-08"+sep+"jpg' /var/log/photostock.log"
    assert.ok(second(15,cmd).ok)
    assert.match(second(15,cmd.replace('08','09')).error,/есть OK/)
    assert.match(second(15,cmd.replace('08','10')).error,/есть OK/)
  }
  assert.match(second(15,'grep OK /var/log/photostock.log').error,/строках OK/)
  assert.match(stage().run(15,'pgrep -a image_processor.py').error,/помощью -f/)
  assert.doesNotMatch(stage().run(15,'pgrep -af /tmp/image_processor.py').error,/помощью -f/)
})

test('№48 · поиск с флагами сохраняет строку, неверные процессы, подсчёт и другие фото не подходят',()=>{
  const second=createChecker(changes),log='/var/log/photostock.log'
  for(const flags of ['-F','-i','-Fi','-F -i','--fixed-strings','--ignore-case','-E','-w','-e']){
    for(const cmd of ['ps aux','ps -ef']){
      const find=cmd+' | grep '+flags+' image_processor.py'
      assert.match(stage().run(15,find).output,/812 .*image_processor\.py/,find)
      assert.ok(!stage().run(15,find.replace('image_processor','video_converter')).ok)
    }
    const query='grep '+flags+' coat-08.jpg '+log
    assert.match(second(15,query).output,/12:03 ERROR coat-08\.jpg/,query)
    for(const other of ['09','10'])assert.ok(!second(15,query.replace('08',other)).ok)
    assert.ok(!second(15,query+' archive.log').ok)
  }
  for(const opt of ['-v','-c','-l','-FE','-q','-o']){
    assert.ok(!stage().run(15,'ps aux | grep '+opt+' image_processor.py').ok)
    assert.ok(!second(15,'grep '+opt+' coat-08.jpg '+log).ok)
  }
  const escaped='image_processor\\.py'
  assert.match(stage().run(15,'ps aux | grep -F '+escaped).output,/812/)
  assert.match(second(15,'grep -F coat-08\\.jpg '+log).output,/ERROR/)
  assert.ok(!stage().run(15,"ps aux | grep -F 'image_processor\\.py'").ok)
  assert.ok(!second(15,"grep -F 'coat-08[.]jpg' "+log).ok)
})

test('№22, 23, 25, 29 и 37 · прими самостоятельное решение, исправь ошибку по совету Аслана',()=>{
  const second=createChecker(changes)
  const verify=(id,bad,why,good)=>{
    const error=second(id,bad)
    assert.equal(error.ok,false,bad)
    assert.match(error.error,why,bad)
    assert.ok(second(id,good).ok,good)
  }
  const link='http://127.0.0.1:48021/?p=36'
  verify(6,'curl -I '+link,/Заглавная/,'curl -i '+link)
  verify(6,'curl -i '+link.replace('36','63'),/номер/,'curl -si '+link)
  verify(6,'sudo nginx -t',/гость/,'curl -sS --include '+link)
  const compact=link.replace('/?','?')
  for(const opt of ['-i','-sSi','--include']){
    assert.ok(second(6,'curl '+opt+' '+compact).ok)
    assert.ok(!second(6,'curl '+opt+' '+compact.replace('48021','48022')).ok)
    assert.ok(!second(6,'curl '+opt+' '+compact+' '+link).ok)
  }
  for(const opt of ['-i -I','-i --insecure','-i --data','-i -L http://127.0.0.1:48021/'])
    assert.ok(!second(6,'curl '+opt+' '+link).ok,opt)
  verify(37,'sudo ufw enable',/Сначала разреши SSH/,'sudo ufw allow OpenSSH')
  verify(37,'sudo ufw allow 22',/только TCP/,'sudo ufw allow 22/tcp')
  verify(37,'groups dev_user',/UFW/,'sudo ufw allow in to any port 22 proto tcp')
  for(const dir of ['','in ']){
    const rule='sudo ufw allow '+dir+'proto tcp to any port 22'
    assert.ok(second(37,rule).ok)
    for(const bad of [rule.replace('tcp','udp'),rule.replace('allow','allow out'),rule+'22'])assert.ok(!second(37,bad).ok)
  }
  const smb=changes[7].command
  verify(7,smb.replace('scarf','coat'),/только чтение/,smb)
  verify(7,smb.replace('designer2','designer1'),/коллеги/,smb)
  verify(7,smb.replace('put','get'),/скачивает/,smb)
  for(const auth of ['-U designer2','-Udesigner2','--user designer2','-A ~/.smb-demo/designer2','--authentication-file ~/.smb-demo/designer2','-A /home/student/.smb-demo/designer2']){
    const path='//192.168.56.53/design',put="-c 'put ./update.txt scarf.txt'"
    for(const parts of [[path,auth,put],[auth,path,put],[auth,put,path],[put,path,auth],[put,auth,path],[path,put,auth]]){
      const cmd='smbclient '+parts.join(' ')
      assert.ok(second(7,cmd).ok,cmd)
      for(const [from,to] of [['/design ','/print '],['designer2','designer1'],['scarf','coat'],['put ','get '],['./update','../update'],['.53/','.54/']]){
        if(cmd.includes(from))assert.ok(!second(7,cmd.replace(from,to)).ok)
      }
    }
  }
  for(const cmd of ['~/istore/server_monitor.sh --help','bash istore/server_monitor.sh -h','sh ~/istore/server_monitor.sh']){
    verify(47,cmd,/чужой код/,'grep help ./istore/server_monitor.sh')
  }
  for(const base of ['~/','/home/student/','','./']){
    const file=base+'istore/server_monitor.sh'
    for(const flags of ['','-i ','-F ','-w ','--fixed-strings ','-e ']){
      assert.ok(second(47,'grep '+flags+'help '+file).ok)
      assert.ok(!second(47,'grep '+flags+'help '+file+'.bak').ok)
    }
    assert.match(second(47,'grep -n help '+file).output,/^8:/)
    for(const flags of ['','-F ','-n ']){
      for(const command of ['~/grep','/home/student/grep','./grep']){
        for(const target of ['help','/home/student/help','~/help'])
          assert.ok(!second(47,command+' '+flags+target+' '+file).ok)
      }
      for(const token of ['~/help','/home/student/help','./help']){
        const line='grep '+flags+token+' '+file
        assert.ok(!second(47,line).ok,line)
      }
    }
  }
  for(const cmd of ['fsck -y','e2fsck -fy','fsck.ext4 -y','fsck -t ext4 -f -y']){
    const line='sudo '+cmd+' /dev/sdb1'
    assert.ok(!stage().run(33,line).ok)
    verify(33,line,/на все вопросы/,'sudo e2fsck -p /dev/sdb1')
  }
  for(const cmd of ['e2fsck -p','e2fsck -a','fsck.ext4 -fp','fsck -t ext4 -f -p','e2fsck -p -f']){
    const line='sudo '+cmd+' /dev/sdb1'
    verify(33,line.replace('sdb1','vda1'),/системный диск/,line)
    assert.ok(!second(33,line+' /dev/sdb2').ok)
  }
})

test('№18–19 · внешние кавычки не входят в шаблон, путь после > допускает ./',()=>{
  const check=createChecker(changes)
  for(const token of ["' 40[34] '",'" 40[34] "','\"404\"']){
    const wrong=check(24,'grep '+token+' ~/project/access.log')
    assert.match(wrong.error,/200 404/)
    assert.doesNotMatch(wrong.error,/кавычка запроса на месте/)
  }
  assert.match(check(24,"grep '\" 40[34] ' ~/project/bot.txt").error,/кавычка запроса на месте/)
  assert.ok(check(24,'grep "\\" 40[34] " ~/project/access.log').ok)
  for(const pattern of ["grep '\" 40[34]'","grep -E '\" (403|404)'","grep -E '\" 40(4|3)'"]){
    const query=pattern+' ~/project/access.log'
    assert.ok(check(24,query).ok,query)
    assert.ok(!check(24,query.replace('3','2')).ok)
    assert.ok(!check(24,query.replace('" ', ' ')).ok)
    assert.ok(!check(24,query.replace('access.log','shop.log')).ok)
  }
  for(const expr of ['" 403|" 404','" 404|" 403','" 404 |" 403','" 40[3-4]']){
    for(const flags of ['-E','--extended-regexp'])for(const tail of ['',' '])
      assert.ok(check(24,"grep "+flags+" '"+expr+tail+"' ~/project/access.log").ok,expr)
  }
  assert.ok(check(24,"grep '\" 40[3-4]' ~/project/access.log").ok)
  for(const wrong of ['" 403|404','" 403| 404','" 403|" 403','" 40[3-5]','" 404|" 405','40[3-4]'])
    assert.ok(!check(24,"grep -E '"+wrong+"' ~/project/access.log").ok)
  for(const src of ['data/raw/events.log','./data/raw/events.log'])
    for(const dst of ['errors.txt','./errors.txt']){
      for(const query of ['cat '+src+' | grep ERROR','grep ERROR '+src]){
        const line=query+' > '+dst
        assert.ok(stage().run(42,line).ok,line)
        assert.ok(!stage().run(42,line.replace('>','>>')).ok)
        assert.ok(!stage().run(42,line.replace('errors.txt','logs/errors.txt')).ok)
        assert.ok(!stage().run(42,line.replace('ERROR','./ERROR')).ok)
      }
    }
})
test('№36 · после загрузки в выводе видны верный раздел и точка подключения',()=>{
  const check=createChecker(changes)
  for(const fields of ['NAME,FSTYPE,UUID,MOUNTPOINTS','NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS']){
    const cmd='lsblk --output='+fields
    assert.deepEqual(check(34,cmd),check(34,'lsblk -o '+fields))
    for(const wrong of ['./'+cmd,'sudo ~/lsblk --output='+fields,cmd+' /dev/sdb2',cmd.replace('=','=='),cmd.replace(',MOUNTPOINTS','')])
      assert.equal(check(34,wrong).ok,false,wrong)
  }
  for(const cmd of ['df -h','lsblk -f','lsblk --fs','lsblk -f /dev/sdb','df -h | grep /var/log/nginx',
    'df --human-readable | grep -F /dev/sdb1','lsblk -f | grep sdb1','lsblk --fs | grep /var/log/nginx',
    'lsblk -o NAME,FSTYPE,UUID,MOUNTPOINTS','lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS',
    'lsblk --output NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS','lsblk','findmnt --source /dev/sdb1']){
    const r=check(34,cmd)
    assert.ok(r.ok,cmd)
    assert.match(r.output,/sdb1.*nginx|nginx.*sdb1/,cmd)
  }
  for(const cmd of ['df -h | grep /var/log/apache2','df -h | grep /var/log/nginx/','lsblk -f | grep /dev/sdb1',
    'lsblk -f /dev/vda1','df -h /','df -h | grep /dev/sdb2','lsblk -f | grep vda1'])
    assert.ok(!check(34,cmd).ok,cmd)
})
