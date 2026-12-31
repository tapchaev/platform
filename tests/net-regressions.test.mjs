// Numbers below are the route order. All commands are strings for the JS model.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../school/net/lessons.mjs'
import {run,netTraining as train,createNetBook,seat} from '../school/net/engine.mjs'
import {netCards} from '../school/net/cards.mjs'
import {simulate} from '../school/net/model.mjs'

function exercise(number,step=lessons[number-1].steps.length){
  const l=lessons[number-1],s=train.start(l,step-1)
  const type=(state,...cmds)=>cmds.reduce((x,cmd)=>run(l,x,cmd),state)
  const choose=(state,...ids)=>ids.reduce((x,id)=>train.move(l,x,id),state)
  const retry=(state,cmd,reason)=>{
    const next=type(state,cmd,cmd,cmd,cmd)
    assert.match(next.error,reason)
    assert.equal(next.hint,2)
    assert.deepEqual(next.net,state.net)
    assert.deepEqual(next.done,state.done)
    assert(!next.won)
  }
  return {l,s,type,choose,retry}
}
function resume(l,s){
  const data=new Map(),book=createNetBook(lessons,{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)})
  assert(book.keep(l,s))
  const r=book.restore(l)
  for(const field of ['actions','done','net','won'])assert.deepEqual(r[field],s[field],field)
  return r
}

test('1–2 · вопросы проверяют смысл, позиции не выдают серию правильных ответов',()=>{
  const position=(l,s)=>{
    const t=train.task(l,s)
    return t.options.findIndex(([id])=>id===t.answer)+1
  }
  const {l,s,choose}=exercise(1)
  const slots=[0,1,2,3,4,5].map(i=>position(l,train.start(l,i)))
  assert.deepEqual([...new Set(slots)].sort(),[1,2,3])
  const hop=choose(s,'router'),repair=choose(hop,'out')
  assert.equal(new Set([s,hop,repair].map(state=>position(l,state))).size,2)
  assert(!choose(hop,'in').net.link&&!choose(repair,'dns').won)
  assert(choose(repair,'send').won)
  const card=netCards.find(c=>c.id==='net-1-2')
  assert.match(card.question,/из URL.*shop\.lab.*IP-адрес ещё неизвестен/)
  assert.match(card.options[0],/IP-адрес по имени/)
  const wrap=exercise(2,8),q=train.task(wrap.l,wrap.s)
  assert.match(q.prompt,/службу/)
  assert.doesNotMatch(q.prompt,/TCP|порт|80/)
  assert(!wrap.choose(wrap.s,'ip').moves.length)
  assert(wrap.choose(wrap.s,'tcp','ip','mac').won)
})

test('1–2 · кадр идёт соседу, пройденные кнопки недоступны, диагноз не чинит маршрут',()=>{
  const first=exercise(1)
  assert.match(first.choose(first.s,'site').error,/IP заказов.*Кадр/)
  const {s,l,choose}=exercise(2)
  const start=choose(s,'signal','1')
  assert(!train.task(l,start).options.some(([k])=>k==='1'))
  const diagnosis=choose(start,'7','2','3')
  assert(!diagnosis.net.route&&!diagnosis.won)
  const fixed=choose(diagnosis,'route')
  assert(fixed.net.route&&!fixed.won)
  assert(choose(fixed,'retry').won)
})
test('3 · замер с неверным числом запросов виден, но не закрывает шаг',()=>{
  const {s,type}=exercise(3,6)
  const bad=type(s,'ping -c 1 10.0.0.2')
  assert.deepEqual(bad.net.probes['10.0.0.2'],{count:1,got:1})
  assert(!bad.done.length&&bad.error)
  assert(type(bad,'ping -c 2 10.0.0.2').won)
  const last=exercise(3)
  for(const [a,b] of [['2','3'],['3','2']]){
    const first=last.type(last.s,'ping -c 5 10.0.0.'+a)
    const short=last.type(first,'ping -c 2 10.0.0.'+b)
    assert.equal(short.net.probes['10.0.0.'+b].count,2)
    assert.equal(short.done.length,1)
    assert.equal(last.choose(short,'10.0.0.3'),short)
    const both=last.type(short,'ping -c5 10.0.0.'+b)
    assert(!last.choose(both,'10.0.0.2').won&&last.choose(both,'10.0.0.3').won)
  }
})
test('4 · снято старое назначение, у каждого интерфейса свой сосед',()=>{
  const {s,type,retry}=exercise(4)
  retry(s,'ip addr add 10.0.0.2/24 dev veth-sklad',/последнее число/)
  const a=type(s,'ip -n sklad a add 10.0.0.22/24 dev veth-sklad','ip link set veth-sklad up','ping -c 2 10.0.0.1')
  const r=type(a,'ip neigh')
  assert.match(r.log.at(-1).out,/^10\.0\.0\.22 dev veth-kassa /)
  assert.match(simulate(4,r.net,'sklad','ip neigh').out,/^10\.0\.0\.1 dev veth-sklad /)
  assert(!r.won&&type(r,'ping -c 2 10.0.0.22').won)
})
test('4 · интерфейс можно включить первым, обе пробы всё равно обязательны',()=>{
  const {l,s,type,retry}=exercise(4)
  const up=type(s,'ip link set veth-sklad up')
  assert.deepEqual(up.done,[1])
  assert(up.net.skladUp&&!up.net.skladIP)
  retry(up,'ping -c 2 10.0.0.1',/рано/)
  retry(up,'ip addr add 10.0.0.2/24 dev veth-sklad',/прежний адрес/)
  const ready=type(resume(l,up),'ip -n sklad a add 10.0.0.22/24 dev veth-sklad')
  assert.equal(seat(l,ready),'sklad')
  const one=type(ready,'ping -c 2 10.0.0.1')
  assert(!one.won&&one.net.probes['10.0.0.1'].got===2)
  assert.equal(seat(l,one),'kassa')
  assert(!type(one,'ping -c 1 10.0.0.22').won)
  assert(type(one,'ping -c 2 10.0.0.22').won)
  assert.deepEqual(train.reset(l,one).net,s.net)
})
test('5 · сначала определить отключённый порт, затем получить три ответа склада',()=>{
  const {s,type,retry}=exercise(5)
  retry(s,'ip link set br-sklad up',/рано/)
  const up=type(s,'bridge link','ip link set br-sklad up')
  assert(!up.won&&up.net.skladUp&&up.net.officeUp)
  assert(!type(up,'ping -c 2 192.168.50.2').won)
  assert(type(up,'ping -c 3 192.168.50.2').won)
})
test('5–6 · наблюдение до ремонта, при включённой пересылке меняется только обратный путь',()=>{
  const bridge=exercise(5)
  assert.match(bridge.type(bridge.s,'bridge link').log.at(-1).out,/br-sklad .*disabled/)
  const router=exercise(6,4)
  const a=router.type(router.s,'sysctl -w net.ipv4.ip_forward=1','ping -c2 -W1 10.0.2.1')
  assert(a.won&&a.net.forward&&!a.net.viaSite)
  assert.equal(a.net.probes['10.0.2.1'].got,0)
  const b=router.type(train.next(router.l,a),'ip route add default via 10.0.2.254','ping -c2 -W1 10.0.2.1')
  assert.equal(b.net.probes['10.0.2.1'].got,2)
  const {s,type,retry}=exercise(6),table=type(s,'ip route')
  retry(table,'ip route add default via 10.0.2.254',/Старый шлюз/)
  const route=type(table,'ip -n site r replace default via 10.0.2.253')
  assert(!type(route,'ping -c 2 -W 1 10.0.2.1').won)
  assert(type(route,'ping -c 3 -W 1 10.0.2.1').won)
})
test('6 · путь к кассе, её подсети или default через новый шлюз без подмены назначения',()=>{
  const {s,l,type,retry}=exercise(6),table=type(s,'ip route')
  const route=dest=>'ip route add '+dest+' via 10.0.2.253'
  retry(s,route('10.0.1.0/24'),/рано/)
  for(const dest of ['10.0.2.0/24','10.0.1.2/32','10.0.1.0/32'])assert(type(table,route(dest)).error)
  assert(type(table,'ip route add 10.0.1.0/24 via 10.0.2.254').error)
  for(const dest of ['10.0.1.0/24','10.0.1.1','10.0.1.1/32','default','0.0.0.0/0']){
    const a=resume(l,type(table,route(dest)))
    assert.equal(seat(l,a),'kassa')
    const actual=simulate(l.id,a.net,'site','ip route').out.split('\n')[0]
    assert.equal(actual,(dest==='0.0.0.0/0'?'default':dest.replace(/\/32$/,''))+' via 10.0.2.253 dev v-site')
    assert(!a.won&&!type(a,'ping -c 2 10.0.2.1').won)
    const r=type(a,'ping -c 3 10.0.2.1')
    assert(r.won)
    const unrelated={...r.net,siteRoute:'10.0.3.0/24'}
    assert(!l.steps.at(-1).check(unrelated))
    assert(simulate(l.id,unrelated,'kassa','ping -c 3 10.0.2.1').bad)
  }
})
test('7–8 · ACK как число и вывод по двум внешним пробам',()=>{
  const old=exercise(7,2)
  assert(old.choose(old.s,'4','7').won)
  const ack=exercise(7)
  assert.match(ack.choose(ack.s,'ACK 7201').error,/только цифры/)
  assert(ack.choose(ack.s,'07201','07238').won)
  const {s,choose}=exercise(8),r=choose(s,'8443','local','check')
  assert(r.net.web&&r.net.blocked&&!r.won)
  assert(!choose(r,'open').won&&choose(r,'ok').won)
})
test('7–8 · возвращаются именно потерянные части, проверка извне обязательна',()=>{
  const a=exercise(7,1),lost=a.choose(a.s,'3','8')
  const b=train.next(a.l,lost)
  const ids=train.task(a.l,b).options.map(([id])=>id)
  assert.deepEqual(ids,['1','2','3','4','5','6','7','8'])
  for(const id of ids){
    const r=a.choose(b,id)
    if(['3','8'].includes(id)){
      assert.deepEqual(r.moves,[id])
      assert.equal(r.net.received.length,7)
      assert(!r.error&&!r.won)
    }else{
      assert.match(r.error,/уже получена/)
      assert.deepEqual(r.net,b.net)
      assert.deepEqual(r.actions,[])
    }
  }
  const fixed=a.choose(resume(a.l,b),'8','3')
  assert(fixed.won&&new Set(fixed.net.received).size===8)
  const ack=exercise(7),first=ack.choose(ack.s,'7201')
  assert(!ack.choose(first,'7237').won&&ack.choose(first,'7238').won)
  const doors=exercise(8,4)
  assert(doors.choose(doors.s,'8080','5432','443').won)
  const policy=exercise(8),internal=policy.choose(policy.s,'8443','local','inside')
  assert(internal.error&&!internal.won&&internal.net.web===undefined)
  assert(policy.choose(internal,'check','ok').won)
})
test('9 · проверка сети, выхода и фактически видимого адреса',()=>{
  const {s,type,retry,choose}=exercise(9),a=type(s,'iptables -t nat -S POSTROUTING')
  retry(a,'iptables -t nat -A POSTROUTING -s 10.0.1.0/24 -o vr-site -j MASQUERADE',/10\.0\.3\.0/)
  const nat='iptables -t nat -A POSTROUTING -o vr-site -s 10.0.3.0/24 -j MASQUERADE'
  assert(type(a,nat.replace('vr-site','vr-kassa')).error)
  const r=type(a,nat,'tcpdump -t -n -r new.pcap')
  assert(!r.won&&!choose(r,'10.0.3.1').won&&choose(r,'10.0.2.254').won)
})
test('9 · чтение архива на главной машине не подменяет пакет или замер филиала',()=>{
  const first=exercise(9,1),before='tcpdump -c 1 -tnr before.pcap'
  const old=first.type(first.s,before).log.at(-1)
  assert.equal(old.at,'')
  assert.match(old.out,/^IP 10\.0\.1\.1\.38182 > 10\.0\.2\.1\.5555:/)
  const {s,l,type,choose}=exercise(9)
  assert.equal(s.net.files['new.pcap'],undefined)
  const installed=type(s,'iptables -t nat -S POSTROUTING','iptables -t nat -A POSTROUTING -s 10.0.3.0/24 -o vr-site -j MASQUERADE')
  assert.equal(seat(l,installed),'')
  assert.equal(installed.net.kassaIP,'10.0.3.1')
  for(const start of [installed,resume(l,installed)]){
    const read=type(start,before)
    assert.equal(read.log.at(-1).out,old.out)
    assert.match(read.note,/before\.pcap.*первая касса/)
    for(const cmd of ['tcpdump -tnr before.pcap','tcpdump -c 1 -tnr after.pcap']){
      const replay=type(read,cmd)
      assert(!replay.error&&!replay.won&&!replay.net.seenSource&&!replay.trip)
      assert.deepEqual(replay.net,start.net)
      assert.deepEqual(replay.done,[0,1])
      assert.equal(choose(replay,'10.0.2.254'),replay)
    }
    const fresh=type(read,'tcpdump -c 1 -tnr new.pcap')
    assert.equal(fresh.net.readFile,'new.pcap')
    assert.match(fresh.log.at(-1).out,/^IP 10\.0\.2\.254\.38182/)
    const complete=choose(fresh,'10.0.2.254')
    assert(complete.won)
    assert(!l.steps.at(-1).check({...complete.net,readFile:'after.pcap'}))
    for(const file of ['before.pcap','after.pcap','new.pcap']){
      const changed={...fresh.net,kassaIP:'10.0.4.1',nat:null}
      assert.equal(simulate(l.id,changed,'','tcpdump -tnr '+file).out,fresh.net.files[file][0])
    }
  }
})
test('10 · номер фильтра относится к текущему списку, -vz не меняет тайм-аут',()=>{
  const {s,type,retry}=exercise(10),a=type(s,'iptables -S INPUT')
  retry(a,'iptables -D INPUT 1',/7777/)
  const b=type(a,'iptables -D INPUT -p tcp -m tcp --dport 8080 -j DROP','iptables -S INPUT')
  assert(!type(b,'nc -vz -w 30 10.0.2.1 8080').won)
  assert(type(b,'nc -vz -w 3 10.0.2.1 8080').won)
})
test('11 · фильтр работает по содержимому, видимость зависит от режима клиента и обеих записей',()=>{
  const {s,l,choose,type}=exercise(11,5)
  const cmd='tcpdump -i vr-site -c 4 -w web.pcap tcp port 443'
  const trace=(state,command)=>simulate(9,state.net,'router',command)
  const ascii='tcpdump -nr cap.pcap -A',raw=trace(s,ascii),filtered=trace(s,ascii+' | grep -i DAYMAYR')
  assert(raw.patch.visible&&raw.out.includes('DAYMAYR-TEST')&&raw.out.includes(filtered.out))
  assert(!trace(s,'tcpdump -c 3 -nr cap.pcap -A').patch.visible)
  assert(!choose(s,'port').net.tls)
  assert(trace(s,cmd).patch.files['web.pcap'].join('').includes('DAYMAYR-TEST'))
  const tls=choose(s,'tls')
  assert(tls.net.tls&&!trace(tls,cmd).patch.files['web.pcap'].join('').includes('DAYMAYR-TEST'))
  const write=type(train.next(l,tls),cmd.replace('tcp port 443',"'tcp port 443'"))
  assert(!write.error)
  const read='tcpdump -tnr web.pcap -A'
  assert(choose(type(write,read),'first').won)
  for(const name of ['web.pcap','cap.pcap']){
    const altered=structuredClone(write)
    if(name==='web.pcap')altered.net.files[name][2]+=' DAYMAYR-TEST'
    else altered.net.files[name][3]=altered.net.files[name][3].replace('DAYMAYR-TEST','............')
    const measured=type(altered,read)
    assert.equal(measured.net.visible,name==='web.pcap')
    assert(!choose(measured,'first').won)
  }
})
test('11 · для чтения текста -n и -t необязательны, файл, фильтр, число и -A обязательны',()=>{
  const filter=exercise(11,4)
  const match=filter.type(filter.s,'tcpdump -A -r cap.pcap | grep -i DAYMAYR')
  assert(match.won&&match.net.visible)
  assert.match(match.log.at(-1).out,/DAYMAYR-TEST/)
  assert(!filter.type(filter.s,'tcpdump -A -r cap.pcap').won)
  const {s,l,type,choose}=exercise(11)
  const write='tcpdump -i vr-site -c 4 -w web.pcap tcp port 443'
  for(const bad of ['-c 3','-c 5'])assert(type(s,write.replace('-c 4',bad)).error)
  assert(type(s,write.replace('tcp port','port')).error)
  const saved=type(s,write)
  for(const bad of ['-r web.pcap','-A -r cap.pcap','-c 3 -Ar web.pcap','-r web.pcap -X']){
    const a=type(saved,'tcpdump '+bad)
    assert(a.error&&!a.net.readFile&&!a.won)
  }
  for(const flags of ['-A -r web.pcap','-r web.pcap -A','-Atr web.pcap','-Anr web.pcap','-nnAr web.pcap','-tnr web.pcap -A']){
    const a=resume(l,type(saved,'tcpdump '+flags))
    assert.equal(a.net.readCount,4)
    assert.match(a.log.at(-1).out,/Z\.\.c\./)
    assert(!a.won&&!choose(a,'both').won&&choose(a,'first').won)
  }
})
test('12 · сертификат проверяется по имени и текущей дате',()=>{
  const {s,choose}=exercise(12),a=choose(s,'sale.daymayr.test')
  assert.match(choose(a,'0').error,/истёк/)
  assert.match(choose(a,'2').error,/Имя не совпадает/)
  assert(!choose(a,'1','skip').won&&choose(a,'1','verify').won)
  assert(choose({...a,net:{...a.net,day:5}},'0','verify').won)
})
test('13 · перезапись, числовой режим nc и проверка источника имени на второй кассе',()=>{
  const hosts=exercise(13,5)
  assert.match(hosts.type(hosts.s,'echo "10.0.2.1 shop.lab" > /etc/hosts').error,/перезапишет/)
  const first=exercise(13,6),lookup=first.type(first.s,'getent hosts shop.lab')
  for(const flag of ['-n -v','-nv','-vzn']){
    const r=first.type(lookup,'nc '+flag+' -w3 shop.lab 8080')
    assert.match(r.error,/числовые/);assert(!r.won&&!r.net.connected)
  }
  const {s,type,choose}=exercise(13)
  const missing=choose(type(s,'ss -l -n -t -p','getent hosts shop.lab','dig shop.lab'),'8080')
  assert(!missing.won&&!choose(missing,'dns').won&&choose(missing,'file').won)
})
test('13 · после осмотра сервера обе проверки имени в любом порядке, затем оба вывода',()=>{
  const {l,s,type,choose}=exercise(13),dig='dig shop.lab',get='getent hosts shop.lab'
  assert(type(s,dig).error)
  const seen=type(s,'ss -lntp')
  for(const [a,b] of [[dig,get],[get,dig]]){
    const part=resume(l,type(seen,a))
    assert.equal(part.done.length,2)
    assert.match(part.log.at(-1).out,a===dig?/NXDOMAIN/:/10\.0\.2\.1/)
    assert.deepEqual(type(part,a).done,part.done)
    assert.equal(choose(part,'8080'),part)
    const both=resume(l,type(part,b))
    assert(!choose(both,'9090').moves.length)
    const missing=choose(both,'8080')
    assert(!missing.won&&!choose(missing,'dns').won&&choose(missing,'file').won)
  }
})
test('14 · до измерений место потери неизвестно, проверяются правило, путь, порт и тело',()=>{
  const first=exercise(14,1)
  assert(!first.type(first.s,'ping -c 2 -W 1 10.0.2.1').trip)
  const out=exercise(14,4)
  assert.deepEqual(out.type(out.s,'tcpdump -i vr-site -n icmp').net.samples,{'vr-kassa':2,'vr-site':0})
  const {s,type,retry,choose}=exercise(14),a=type(s,'iptables -S INPUT')
  retry(a,'iptables -D INPUT 1',/5555/)
  const b=type(a,'iptables -D INPUT 2')
  retry(b,'curl -i http://10.0.2.1/orders',/8080/)
  assert(type(b,'curl -i http://10.0.2.1:8080/orders/').error)
  assert.match(lessons[13].steps.at(-1).say,/число заказов/)
  for(const arg of ['-i "http://10.0.2.1:8080/orders/"','"http://10.0.2.1:8080/orders"','-i "http://10.0.2.1:8080/orders','-i "http://10.0.2.1:8080"/orders','-i "http://10.0.2.1:80/orders"','-i "http://10.0.2.1:8080/order"']){
    const bad=type(b,'curl '+arg)
    assert(bad.error&&!bad.won&&!bad.net.http,arg)
  }
  for(const cmd of ['curl -si http://10.0.2.1:8080/orders','curl -sS -i 10.0.2.1:8080/orders',
    'curl -i "http://10.0.2.1:8080/orders"', "curl -i 'http://10.0.2.1:8080/orders'",
    'curl "http://10.0.2.1:8080/orders" --include']){
    const r=type({...b,net:{...b.net,orders:45}},cmd)
    assert.match(r.log.at(-1).out,/Заказы: 45/)
    assert(!r.won&&!choose(r,'17').won&&choose(r,'45').won)
    assert(!choose({...r,net:{...r.net,rules:[]}},'45').won)
  }
})
test('15 · гипотеза и порядок проб свободны, без слушателя нет зачёта',()=>{
  const {s,choose}=exercise(15)
  for(const h of ['path','filter'])for(const order of [['ss','counter'],['counter','ss']]){
    const a=choose(s,h,...order,'allow')
    assert.equal(a.net.hits,13)
    assert(!choose(a,'ping').won)
    assert(choose(a,'reload').won&&!choose({...a,net:{...a.net,listening:false}},'reload').won)
  }
})

test('просмотр списка правил · лишний модуль не меняет состояние, подсказка относится к просмотру',()=>{
  for(const [number,step] of [[9,6],[10,7],[14,9]]){
    const {s,retry,type}=exercise(number,step)
    const cmd=number===9?'iptables -t nat -S POSTROUTING':'iptables -S INPUT'
    retry(s,cmd+' -m tcp',/список.*-S.*цепочки/)
    assert.equal(type(s,cmd).done.length,1)
  }
})
