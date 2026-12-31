// Screen numbers in «Сети руками». Inputs are data for the local JS simulator.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../school/net/lessons.mjs'
import {createNetBook,netTraining as training,normalize,run,seat} from '../school/net/engine.mjs'
import {simulate} from '../school/net/model.mjs'
import {netCards} from '../school/net/cards.mjs'
import {explain} from '../school/net/words.mjs'

function exercise(number,step){
  const lesson=lessons[number-1],s=training.start(lesson,(step??lesson.steps.length)-1)
  const type=(state,...commands)=>commands.reduce((current,cmd)=>run(lesson,current,cmd),state)
  const choose=(state,answer)=>training.move(lesson,state,answer)
  function rejected(state,cmd,why){
    const attempt=type(state,cmd)
    assert(attempt.error,cmd)
    if(why)assert.match(attempt.error,why,cmd)
    assert.deepEqual(attempt.net,state.net,cmd)
    assert.deepEqual(attempt.actions,state.actions,cmd)
    assert(!attempt.won,cmd)
    return attempt
  }
  function resume(state){
    assert(!state.error,state.error)
    const data=new Map(),book=createNetBook(lessons,{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)})
    assert(book.keep(lesson,state))
    const after=book.restore(lesson)
    for(const k of ['actions','net','won','done','log'])assert.deepEqual(after[k],state[k],k)
    return after
  }
  return {lesson,s,type,choose,rejected,resume}
}

test('6 и 14 · запрос значения не заменяется незавершённой записью sysctl',()=>{
  const read='sysctl net.ipv4.ip_forward',write='sysctl -w net.ipv4.ip_forward'
  for(const [number,step] of [[6,3],[14,5]]){
    const {s,type,rejected}=exercise(number,step)
    for(const prefix of ['','sudo ','ip netns exec router ']){
      rejected(s,prefix+write,/-w.*(значени|=)/)
      rejected(s,prefix+write+'=')
      rejected(s,prefix+write+'=1')
      const viewed=type(s,prefix+read)
      assert.equal(viewed.log.at(-1).out,'net.ipv4.ip_forward = 0')
      assert.equal(viewed.net.forward,false)
      assert.deepEqual(viewed.done,[0])
    }
  }
  assert.notEqual(normalize(write),normalize(read))
  const {s,type,rejected}=exercise(14,5),first=type(s,read)
  rejected(first,write,/-w/)
  rejected(first,write+'=0')
  for(const cmd of [write+'=1',read+'=1']){
    const on=type(first,cmd)
    assert.equal(on.net.forward,true)
    assert.equal(on.log.at(-1).out,'net.ipv4.ip_forward = 1')
    assert(!on.won)
    assert(type(on,'ping -c 2 10.0.2.1').won)
  }
})

test('6 · явный интерфейс маршрута сверяется с узлом, сохраняются назначение и шлюз',()=>{
  const {lesson,s,type,rejected,resume}=exercise(6),table=type(s,'ip route')
  const add='ip route add 10.0.1.0/24 via 10.0.2.253'
  rejected(s,add+' dev v-site',/рано/)
  for(const bad of [add+' dev v-kassa',add+' dev vr-site',add+' dev v-site dev v-site',
    add.replace('1.0/24','3.0/24')+' dev v-site',add.replace('253','254')+' dev v-site',
    'ip netns exec kassa '+add+' dev v-site'])rejected(table,bad)
  for(const [cmd,dest] of [[add+' dev v-site','10.0.1.0/24'],
    ['ip -n site r replace 10.0.1.1/32 dev v-site via 10.0.2.253','10.0.1.1'],
    ['ip netns exec site ip route add default via 10.0.2.253 dev v-site','default']]){
    const next=resume(type(table,cmd))
    assert.equal(seat(lesson,next),'kassa')
    assert.equal(simulate(lesson.id,next.net,'site','ip route').out.split('\n')[0],dest+' via 10.0.2.253 dev v-site')
    assert(!next.won&&!type(next,'ping -c 2 10.0.2.1').won)
    assert(type(next,'ping -c 3 10.0.2.1').won)
  }
  const first=exercise(6,2),via=first.type(first.s,'ip route add default via 10.0.1.254 dev v-kassa')
  assert.equal(via.net.viaKassa,'10.0.1.254')
  assert(first.type(via,'ping -c 2 -W 1 10.0.2.1').won)
})

test('9 · оба порта одной записи оставляют оба направления, посторонний фильтр не проходит',()=>{
  const {s,type,rejected,resume}=exercise(9,4)
  const prefix='conntrack -L | grep '
  const original=type(s,prefix+'5555').log.at(-1).out
  assert.match(original,/sport=38182 dport=5555\n.*sport=5555 dport=38182/)
  for(const port of ['38182','5555']){
    const cmd=prefix+port
    for(const line of [cmd,'ip netns exec router '+cmd.replace(' | ','|')]){
      const read=resume(type(s,line))
      assert(read.won)
      assert.equal(read.log.at(-1).out,original)
      assert.equal(read.log.at(-1).at,'router')
    }
    assert.match(explain(cmd)?.at(-1)[1]||'',new RegExp(port))
  }
  for(const filter of ['48182','555','38182 extra','5555 38182','-i 5555','']){
    rejected(s,prefix+filter,/порт|grep/)
  }
  rejected(s,'ip netns exec kassa '+prefix+'38182',/router/)
})

test('9 · время до IP не меняет источник, архив не заменяет запись филиала',()=>{
  const {s,type,rejected,choose,resume}=exercise(9)
  const ready=type(s,'iptables -t nat -S POSTROUTING','iptables -t nat -A POSTROUTING -o vr-site -s 10.0.3.0/24 -j MASQUERADE')
  for(const file of ['before','after']){
    const replay=type(ready,'tcpdump -nr '+file+'.pcap')
    assert.match(replay.log.at(-1).out,/^\d\d:\d\d:\d\d\.\d+ IP /)
    assert.deepEqual(replay.net,ready.net)
    assert.equal(choose(replay,'10.0.2.254'),replay)
  }
  rejected(ready,'tcpdump -c 2 -nr new.pcap')
  rejected(ready,'tcpdump -c 1 -nr missing.pcap')
  for(const flags of ['-c 1 -nr','-nn -c1 -r','-nr','-tnr']){
    const seen=resume(type(ready,'tcpdump '+flags+' new.pcap'))
    assert.match(seen.log.at(-1).out,flags.includes('t')?/^IP /:/^\d\d:\d\d:\d\d\.\d+ IP /)
    assert.equal(seen.net.readFile,'new.pcap')
    assert.equal(seen.net.seenSource,'10.0.2.254')
    assert(!seen.won&&!choose(seen,'10.0.3.1').won)
    assert(choose(seen,'10.0.2.254').won)
  }
})

test('9 · без нужного результата в new.pcap модель не просит угадывать IP',()=>{
  const branch=exercise(9),ready=branch.type(branch.s,...branch.lesson.steps.at(-1).do.slice(0,2).map(b=>b.cmd))
  const read='tcpdump -nr new.pcap'
  for(const patch of [{files:{...ready.net.files,'new.pcap':ready.net.files['before.pcap']}},{nat:'10.0.1.0/24'}]){
    const failed=branch.rejected({...ready,net:{...ready.net,...patch}},read,/филиал|NAT/)
    assert.match(failed.log.at(-1).out,/^.* IP 10\./)
    assert(training.beat(branch.lesson.steps.at(-1),failed))
    assert.equal(branch.choose(failed,'10.0.2.254'),failed)
  }
  for(const lines of [undefined,[],['IP']]){
    const files={...ready.net.files,'new.pcap':lines}
    branch.rejected({...ready,net:{...ready.net,files}},read,/new\.pcap/)
  }
})

test('финал 14 · вопрос о числе заказов требует ответа HTTP и сохранённой защиты',()=>{
  const backup=exercise(14),opened=backup.type(backup.s,'iptables -S INPUT','iptables -D INPUT 2')
  const url='curl -i http://10.0.2.1:8080/orders'
  for(const patch of [{rules:backup.s.net.rules},{viaSite:''},{listeners:[]}]){
    const failed=backup.rejected({...opened,net:{...opened.net,...patch}},url,/HTTP 200/)
    assert.match(failed.log.at(-1).out,/Failed to connect/)
    assert(training.beat(backup.lesson.steps.at(-1),failed))
    assert.equal(backup.choose(failed,'17'),failed)
  }
  const unprotected=backup.rejected({...opened,net:{...opened.net,rules:[]}},url,/5555/)
  assert.match(unprotected.log.at(-1).out,/HTTP\/1\.1 200/)
  const withOrders=orders=>({...opened,net:{...opened.net,orders}})
  for(const count of [null,-1,1.5,100000000])backup.rejected(withOrders(count),url,/числ.*заказ/)
  assert(backup.choose(backup.type(withOrders(99999999),url),'99999999').won)
  assert(backup.choose(backup.type(withOrders(0),url),'0').won)
  assert(backup.choose(backup.type(opened,url),'17').won)
})

test('10 · в карточке каждому сообщению соответствует свой исход',()=>{
  const card=netCards.find(c=>c.id==='net-8-1')
  assert.equal(card.net,10)
  assert.match(card.options[0],/timed out.*ожидани.*refused.*отказ/i)
})

test('10 · nc различает недостающий вывод, неверное ожидание и неверный порт',()=>{
  const {s,type,rejected}=exercise(10),rules=type(s,'iptables -S INPUT')
  rejected(rules,'iptables -D INPUT 1',/7777/)
  const ready=type(rules,'iptables -D INPUT 2','iptables -S INPUT')
  for(const patch of [{rules:s.net.rules},{viaSite:''},{listeners:[]},{rules:[]}]){
    rejected({...ready,net:{...ready.net,...patch}},'nc -v -w3 10.0.2.1 8080')
  }
  for(const option of ['-w3','-z -w 3']){
    const r=rejected(ready,'nc '+option+' 10.0.2.1 8080',/-v/)
    assert.doesNotMatch(r.error,/Проверь место/)
  }
  rejected(ready,'nc -v -w30 10.0.2.1 8080',/-w/)
  const blocked=type(ready,'nc -vz -w 3 10.0.2.1 7777')
  assert(!blocked.won&&blocked.log.at(-1).bad)
  assert(type(blocked,'nc -nvz -w 3 10.0.2.1 8080').won)
  const byName=exercise(13,6),lookup=byName.type(byName.s,'getent hosts shop.lab')
  byName.rejected(lookup,'nc -nvz -w 3 shop.lab 8080',/числовые/)
  assert(byName.type(lookup,'nc -vw3 shop.lab 8080').won)
})

test('11 · прочитать четыре пакета как текст можно с точным пределом и без него',()=>{
  const {s,type,rejected,choose,resume}=exercise(11)
  const capture='tcpdump -i vr-site -c 4 -w web.pcap tcp port 443'
  rejected(s,capture.replace('tcp port','port'),/UDP/)
  rejected(s,capture.replace('-c 4','-c 3'))
  const saved=type(s,capture)
  for(const bad of ['-c 3 -tnr web.pcap -A','-c 4 -tnr web.pcap','-c 4 -tnr cap.pcap -A','-A -r web.pcap -c 0'])
    rejected(saved,'tcpdump '+bad)
  for(const args of ['-c 4 -tnr web.pcap -A','-Anr web.pcap -c4','-c4 -A -r web.pcap','-r web.pcap -A']){
    const read=resume(type(saved,'tcpdump '+args))
    assert.equal(read.net.readCount,4)
    assert.equal(read.net.readFile,'web.pcap')
    assert.equal(read.log.at(-1).out.match(/Flags/g).length,4)
    assert.match(read.log.at(-1).out,/Z\.\.c\./)
    assert(!read.won&&!choose(read,'both').won)
    assert(choose(read,'first').won)
  }
  const handshake=exercise(11,2)
  handshake.rejected(handshake.s,'tcpdump -c 4 -nr cap.pcap')
  const entire=exercise(11,3)
  entire.rejected(entire.s,'tcpdump -c 4 -nr cap.pcap')
})

test('13 · подсказка по ss ссылается на исходные ключи и объясняет недостающий',()=>{
  const {s,type,rejected,choose}=exercise(13)
  const miss=rejected(s,'ss -tnp',/-l/)
  assert.match(miss.error,/-tnp/)
  assert.doesNotMatch(miss.error,/-npt/)
  rejected(s,'ss -n -t -l',/-p/)
  rejected(s,'ss -plt',/-n/)
  rejected(s,'ss -pnl',/-t/)
  const lookup=type(miss,'ss -lntp','dig shop.lab','getent hosts shop.lab')
  const port=choose(lookup,'8080')
  assert(!choose(port,'dns').won&&choose(port,'file').won)
})

test('14 · явный порт 80 эквивалентен стандартному HTTP только на первой витрине',()=>{
  const first=exercise(14,8),url='http://10.0.2.1:80/orders'
  for(const bad of ['curl '+url,'curl -i '+url+'/','curl -i '+url.replace('http:','https:'),'curl -i '+url.replace(':80',':8080')])
    first.rejected(first.s,bad)
  for(const cmd of ['curl -i '+url,'curl -si 10.0.2.1:80/orders','curl "'+url+'" --include']){
    const page=first.type(first.s,cmd)
    assert(page.won&&page.net.connected===80)
    assert.match(page.log.at(-1).out,/HTTP\/1\.1 200 OK[\s\S]*Заказы: 12/)
  }
  const {s,type,rejected,choose}=exercise(14),after=type(s,'iptables -S INPUT','iptables -D INPUT 2')
  const wrong=rejected(after,'curl -i '+url,/8080/)
  assert.doesNotMatch(wrong.error,/Без явного порта/)
  rejected(after,'curl -i '+url.replace(':80',':8080')+'/')
  const ok=type(after,'curl -i '+url.replace(':80',':8080'))
  assert(!ok.won&&!choose(ok,'12').won)
  assert(choose(ok,'17').won)
})

test('6 · оба первых шлюза можно задать через replace, но только для default',()=>{
  for(const [step,at,ip] of [[2,'kassa','10.0.1.254'],[5,'site','10.0.2.254']]){
    const {s,type,rejected}=exercise(6,step)
    const route='ip route replace 0.0.0.0/0 via '+ip+' dev v-'+at
    rejected(s,route.replace('0.0.0.0/0','10.0.1.0/24'))
    const changed=type(s,route)
    assert.deepEqual(changed.done,[0])
    assert.match(simulate(6,changed.net,at,'ip route').out,/^default via /)
    const ping=type(changed,'ping -c 2 -W 1 10.0.2.1')
    assert(ping.won)
    assert.equal(ping.net.probes['10.0.2.1'].got,step===2?0:2)
  }
})

test('9 и 11 · верный предел чтения не маскирует ошибку вывода tcpdump',()=>{
  const nat=exercise(9,1)
  nat.rejected(nat.s,'tcpdump -r before.pcap',/-n/)
  const {s,type,rejected}=exercise(11)
  const saved=type(s,'tcpdump -i vr-site -c 4 -w web.pcap tcp port 443')
  rejected(saved,'tcpdump -c 4 -nr web.pcap',/-A/)
  rejected(saved,'tcpdump -c 4 -nr wrong.pcap -A',/pcap/)
  const handshake=exercise(11,2)
  handshake.rejected(handshake.s,'tcpdump -c 3 -r cap.pcap',/-n/)
})

test('10 · в nc адрес и порт вводят раздельно, в отличие от URL',()=>{
  const {s,type,rejected}=exercise(10)
  const ready=type(s,'iptables -S INPUT','iptables -D INPUT 2','iptables -S INPUT')
  rejected(ready,'nc -v -w3 10.0.2.1:8080',/пробел/)
  assert(type(ready,'nc -v -w3 10.0.2.1 8080').won)
})

test('11 · поиск по всем четырём пакетам требует текста и фильтра, метка только в последнем',()=>{
  const {s,type,rejected}=exercise(11,4)
  const cmd='tcpdump -c 4 -Anr cap.pcap | grep -i DAYMAYR'
  rejected(s,cmd.replace('-c 4','-c 3'))
  rejected(s,cmd.replace('-Anr','-nr'),/-A/)
  rejected(s,cmd.split(' |')[0])
  const all=type(s,cmd)
  assert(all.won&&all.net.visible)
  assert.equal(all.log.at(-1).out.trim(),'....DAYMAYR-TEST')
})
