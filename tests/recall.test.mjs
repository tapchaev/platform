import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {workshops} from '../school/workshops/index.mjs'
import {chapters} from '../school/path.mjs'
import {changes,createChecker,practiceResponse,matchesPractice,terminalReply} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
const check=createChecker(changes)
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))
const published=new Map([...html.matchAll(/\{id:(\d+),title:"[^"]*",task:("(?:\\.|[^"\\])*"),command:("(?:\\.|[^"\\])*")\}/g)]
  .map(([,id,task,command])=>[Number(id),[JSON.parse(task),JSON.parse(command)]]))
test('self-checks use the skill taught in the corresponding lesson or a prior one',()=>{
  const order=chapters.flatMap(c=>c.ids)
  assert.deepEqual(order.map((id,i)=>changes[id]?i+1:null).filter(Boolean),
    [3,4,5,6,7,9,12,14,15,16,17,18,19,20,21,22,23,24,25,26,28,29,30,34,36,37,41,42,43,44,46,48,49])
  for(const id of order){
    const ex=changes[id]
    if(!ex){assert.equal(check(id,''),null);continue}
    const lesson=data[id]
    assert.deepEqual(published.get(id),[ex.task,ex.command])
    assert.equal(lesson.output,ex.output)
    if(id===41){
      // Check the command on a new employee after teaching the operation.
      const lesson9=workshops[3]()[id]
      assert.ok(lesson9.steps.some(t=>t.cmd.startsWith('groups aslan.a')))
      assert.equal(ex.command,'groups zarina.r')
      for(const row of [ex.output,...Object.values(ex.other)])assert.match(row,/managers.*developers/)
      assert.ok(!lesson9.steps.some(t=>t.cmd.includes('zarina.r')))
    }else if(id===6){
      const taught=workshops[6]()[id].steps
      assert.ok(taught.some(t=>t.cmd.startsWith("curl -i 'http://127.0.0.1:48021/?p=")))
      assert.ok(!taught.some(t=>t.cmd===ex.command))
      assert.match(ex.output,/200 OK[\s\S]+Новый кофе/)
    }else if(id===37){
      assert.ok(workshops[7]()[id].steps.some(t=>t.cmd==='sudo ufw allow OpenSSH'))
      assert.match(ex.task,/SSH.*22.*TCP/)
    }else if(id===7){
      assert.ok(workshops[7]()[id].steps.some(t=>t.cmd.includes("put update.txt plan.txt")))
      assert.match(ex.sample,/-rw-r----- .*coat\.txt\n-rw-rw---- .*scarf\.txt/)
      assert.match(ex.command,/put update.txt scarf\.txt/)
    }else if(id===47){
      assert.ok(workshops[5]()[17].steps.some(t=>t.cmd.includes('grep ')))
      assert.ok(workshops[8]()[id].steps.some(t=>t.cmd.endsWith('server_monitor.sh --help')))
      assert.match(ex.command,/^grep help /)
    }else if(id===33){
      assert.equal(workshops[10]()[id].steps[5].cmd,'sudo e2fsck -p /dev/sdb1')
      assert.match(ex.output,/FIXED/)
    }else if(id===15){
      const taught=workshops[14]()[id].steps
      assert.ok(taught.some(t=>t.cmd.startsWith('grep ')))
      assert.ok(taught.some(t=>t.name==='Передай смену'))
      const last=new Map(ex.sample.split('\n').map(line=>line.split(/\s+/).slice(1).reverse()))
      assert.deepEqual([...last].filter(([,state])=>state==='ERROR').map(([name])=>name),['coat-08.jpg'])
      assert.match(ex.output,/ERROR coat-08\.jpg/)
    }else if(id===16){
      const taught=workshops[12]()[id].steps
      const probe=taught.find(t=>t.name==='Повтори пробу').cmd
      assert.equal(ex.command.split(' ').slice(0,-1).join(' '),probe.split(' ').slice(0,-1).join(' '))
      assert.notEqual(ex.command,probe)
      const target=ex.command.split(' ').at(-1)
      assert.ok(ex.task.includes(target)&&ex.output.includes(target))
      assert.ok(ex.sample.includes(target.slice(0,target.lastIndexOf('.')+1))&&!ex.sample.includes(target))
      assert.match(ex.output,/4 packets transmitted, 4 received, 0% packet loss/)
    }else if(id===49){
      const taught=workshops[15]()[id].steps
      assert.ok(taught.some(t=>t.cmd.startsWith(ex.command+' && ')))
      assert.match(ex.task,/41/)
      assert.match(ex.output,/визитов: 42/)
    }else if(id===24){
      const taught=workshops[5]()[id].steps
      assert.ok(taught.some(t=>t.cmd.includes(" 40[34] ")))
      assert.ok(taught.some(t=>t.cmd.includes("'\" [45]")))
      assert.match(ex.task,/200 404/)
      assert.ok(!taught.some(t=>t.cmd===ex.command))
    }else assert.ok([lesson.brief,...lesson.dialogue.map(t=>t.text)].some(t=>t.split('\n').includes(ex.command))||lesson.dialogue.some(t=>t.type?.includes(ex.command)),ex.command)
    assert.ok(ex.hint && ex.more && ex.success)
    assert.equal(ex.task.includes(ex.command),false)
  }
})
test('all examples and alternate answers produce their own output',()=>{
  for(const [id,ex] of Object.entries(changes)){
    const pairs=[[ex.command,ex.output],...(ex.also||[]).map(cmd=>[cmd,ex.output]),...Object.entries(ex.other||{})]
    for(const [cmd,out] of pairs){
      assert.deepEqual(check(+id,'  '+cmd+'  '),{ok:true,output:out},cmd)
      for(const suffix of [' && true','\nls','; echo foo',' | cat',' #oops']){
        assert.equal(check(+id,cmd+suffix).ok,false,cmd+suffix)
      }
    }
    const result=check(+id,'wrong')
    assert.ok(!result.ok&&result.error&&!result.error.includes(ex.command))
  }
})
test('log requires access, targeted DNS requires the specified server',()=>{
  assert.equal(check(17,'wc -l access.log').ok,false)
  for(const cmd of ['sudo wc -l access.log','sudo wc --lines access.log']){
    assert.deepEqual(check(17,cmd),{ok:true,output:'150425 access.log'})
  }
  for(const cmd of ['nslookup git.office.local 10.0.1.10','dig @10.0.1.10 git.office.local +short','host git.office.local 10.0.1.10']){
    assert.equal(check(23,cmd).ok,true)
  }
  for(const cmd of ['nslookup git.office.local','dig +short git.office.local','host git.office.local']){
    assert.match(check(23,cmd).error,/адрес сервера/)
  }
  assert.equal(check(23,'nslookup git.office.local 10.0.1.21').ok,false)
  assert.equal(check(17,'sudo wc -l error.log').ok,false)
})
test('paths, spacing, quotes and pipe syntax, including the literal archive date',()=>{
  for(const [id,line] of [[3,'ls   ./assets/'],[4,'ls "images"'],[11,'ls --all'],[24,"grep '\" 40[34] ' ~/project/access.log"],[15,"grep -F 'coat-08.jpg' /var/log/photostock.log"],[42,"grep -c 'ERROR' data/raw/events.log"],[49,'curl --cacert /etc/ssl/certs/daymayr.crt https://daymayr.test/index.php'],[12,'sudo systemctl is-enabled nginx.service']]){
    assert.equal(check(id,line).ok,true,line)
  }
  for(const [id,line] of [[42,'grep -c ./ERROR data/raw/events.log'],[42,'grep ./-c ERROR data/raw/events.log'],[49,'curl ./-I http://daymayr.test'],[23,'nslookup ./git.office.local 10.0.1.10'],[3,'ls warehouse'],[4,'ls -a project_catalog'],[3,"ls 'assets"],[42,'grep -c ERROR'],[12,'systemctl is-active nginx'],[21,"tar -tzf '"+changes[21].insert+"'"],[15,"ls /var/photostock/queue '|' wc -l"],[16,'ping 10.20.5.21'],[49,'curl -I https://daymayr.test']]){
    assert.equal(check(id,line).ok,false,line)
  }
  assert.match(check(12,'systemctl status nginx').output,/Loaded:.*; enabled;/)
  assert.match(check(12,'systemctl is-active nginx').error,/загрузк/)
  assert.equal(check(27,'dpkg -l | grep exim4').output,'')
})

test('alternate inputs preserve the requested command and show the corresponding output',()=>{
  const alternatives=[
    [31,'umask -S','u=rwx,g=rx,o=rx'],
    [31,'umask -p','umask 0022'],
    [26,'apt show "curl"'],[26,"apt show 'curl'"],
    [18,'  /usr/bin/nice '],[38,'dpkg --search /usr/bin/curl'],
    [32,'lsblk --fs'],[32,'sudo lsblk -f']
  ]
  for(const [id,line,out] of alternatives){
    const command=published.get(id)[1]
    assert.equal(matchesPractice(id,line,command),true,line)
    assert.equal(practiceResponse(id,line,command,data[id].output),out??data[id].output)
    assert.equal(matchesPractice(id,line,'another lesson'),false)
    for(const suffix of [' && pwd','; true',' | cat','\nls','x','\0']){
      assert.equal(matchesPractice(id,line+suffix,command),false,line+suffix)
    }
  }
  for(const [id,line] of [[31,'umask 0022'],[26,'apt show curl2'],[18,'nice -n 4'],[32,'lsblk -o SIZE'],[32,'lsblk'],[32,'lsblk -o NAME,SIZE,TYPE'],[32,'lsblk --output NAME,SIZE,TYPE'],[38,'dpkg -L curl']]){
    assert.equal(matchesPractice(id,line,published.get(id)[1]),false,line)
  }
  assert.match(check(34,'findmnt /dev/sdb1').output,/\/var\/log\/nginx\s+\/dev\/sdb1/)
  assert.equal(check(34,'findmnt /dev/sdb2').ok,false)
  assert.equal(check(17,'wc -l < access.log').ok,false)
  assert.equal(check(23,'dig +short git.office.local').ok,false)
})

test('у каждой самопроверки один вид терминала, свои подсказки и вывод',()=>{
  const ids=chapters.flatMap(c=>c.ids).filter(id=>id>2)
  assert.deepEqual(ids.filter(id=>!changes[id]&&!familiar[id]),[])
  assert.deepEqual(ids.filter(id=>changes[id]&&familiar[id]),[])
  for(const [id,ex] of Object.entries(familiar)){
    assert.deepEqual(published.get(+id),[ex.task,ex.command])
    assert.equal(data[id].output,ex.output)
    assert.equal(matchesPractice(+id,ex.command,ex.command),true)
    assert.ok(ex.hint&&ex.more&&ex.success)
    assert.equal(ex.hint.includes(ex.command)&&ex.command.includes(' '),false,id)
    assert.equal(/borz/.test(ex.output),false)
  }
  assert.equal(/consoleTitle",children|Сравнить с ответом/.test(html),false)
})
test('на обычную команду тренажёр отвечает, а готовую команду сам не выдаёт',()=>{
  const say=(id,line)=>terminalReply(id,line,familiar[id]||changes[id])
  assert.match(say(28,'whoami'),/^student\nАслан · /)
  assert.match(say(28,'id'),/100\(users\)/)
  assert.match(say(28,'top'),/Есть такая команда — top/)
  assert.match(say(28,'Whoami'),/маленькими/)
  assert.match(say(28,'группы'),/только команды/)
  assert.match(say(28,'gruops'),/опечатки/)
  assert.match(say(32,''),/Попробуй набрать/)
  // Another server, account or folder: do not contradict the task.
  assert.doesNotMatch(say(16,'hostname'),/^daymayr/)
  assert.doesNotMatch(say(11,'pwd'),/^\/home\/student/)
  for(const [id,ex] of Object.entries({...changes,...familiar}))if(ex.command.includes(' '))
    for(const line of ['whoami','pwd','top','qwe','привет',ex.command.split(' ')[0]])
      assert.equal(say(+id,line).includes(ex.command),false,id+' '+line)
})

test('выбор полей для проверки ext4. Ни один список без FSTYPE не подтверждает результат',()=>{
  const ex=familiar[32]
  for(const line of ['lsblk','lsblk --tree','lsblk -o NAME,SIZE,TYPE']){
    assert.ok(!matchesPractice(32,line,ex.command))
    assert.match(terminalReply(32,line,ex),/vdb1.*part[\s\S]+ext4/)
  }
  for(const fields of ['NAME,FSTYPE','NAME,SIZE,TYPE,FSTYPE','NAME,FSTYPE,MOUNTPOINT','NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS']){
    const result=practiceResponse(32,'lsblk -o '+fields,ex.command,ex.output)
    assert.equal(result.split('\n')[0].trim().split(/\s+/).join(','),fields)
    assert.match(result,/vdb1.*ext4/)
  }
})


test('для проверки закладки нужны доверенный запрос и счётчик на странице',()=>{
  const url='https://daymayr.test/index.php',cert='--cacert /etc/ssl/certs/daymayr.crt'
  for(const cmd of ['curl -4 -sS '+cert+' '+url,'curl '+url+' '+cert,'curl --silent --show-error '+cert+' "'+url+'"'])
    assert.match(check(49,cmd).output,/Boutique[\s\S]+42/)
  for(const cmd of ['curl -I http://daymayr.test/','curl -k '+cert+' '+url,'curl -I '+cert+' '+url,'curl '+url,
    'curl '+cert+' '+url+' '+url,'curl '+cert.replace('.crt','.key')+' '+url,'curl '+cert+' https://daymayr.test/'])
    assert.ok(!check(49,cmd).ok,cmd)
  assert.match(check(49,'curl -I http://daymayr.test').error,/301[\s\S]+счётчик/)
})
