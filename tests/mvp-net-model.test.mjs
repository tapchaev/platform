// Only in-memory lessons and generated samples. Nothing is sent to a shell.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons,place} from '../school/net/lessons.mjs'
import {netTraining as train,run,createNetBook} from '../school/net/engine.mjs'
import {simulate,withRoute} from '../school/net/model.mjs'

function exercise(number,step){
  const l=lessons[number-1],s=train.start(l,(step||l.steps.length)-1)
  const act=(state,...ids)=>ids.reduce((r,id)=>train.beat(l.steps[r.step],r)?run(l,r,id):train.move(l,r,id),state)
  function retry(state,line,why){
    const r=act(state,line)
    assert.match(r.error||'',why,line)
    assert(!r.won,line)
    for(const key of ['actions','done','moves','net'])assert.deepEqual(r[key],state[key],line)
    return r
  }
  return {s,l,act,retry,task:r=>train.task(l,r)}
}
const change=(s,net)=>({...s,net:{...s.net,...net}})

test('1 · выбор следующего узла предшествует отправке кадра, проверка после ремонта обязательна',()=>{
  const hop=exercise(1,4),mac=exercise(1,5)
  assert(!hop.act(hop.s,'router').trip)
  assert.equal(mac.act(mac.s,'router').trip,'pc router')
  const {s,act,retry}=exercise(1),at=act(s,'router')
  retry(at,'in',/шлюз|роутер/i)
  const repaired=act(at,'out')
  assert(repaired.net.link&&!repaired.net.delivered&&!repaired.won)
  retry(repaired,'dns',/адрес|имя/i)
  assert(act(repaired,'send').net.delivered)
})

test('2 · прикладная проверка не сводится к единственной незакрашенной кнопке',()=>{
  const {s,task,act,retry}=exercise(2,7)
  const q=task(s),other=q.options.find(([id])=>id!==q.answer)
  assert(other)
  retry(s,other[0],/карточк|HTTP/)
  assert(act(s,q.answer).won)
  const tickets=exercise(2)
  const first=tickets.act(tickets.s,'signal','1')
  tickets.retry(first,'3',/404|программ|HTTP/)
})

test('3 · по одной удачной проверке нельзя выбрать молчащий узел, по двум успешным тоже',()=>{
  const {s,act,retry}=exercise(3),store='ping -c 5 10.0.0.2',office='ping -c 5 10.0.0.3'
  retry(s,'ping -c 5 10.0.0.22',/адрес/)
  const one=act(s,store)
  assert.deepEqual(one.done,[0])
  retry(change(one,{silent:null}),office,/замер|ответ/)
  const ready=act(one,office)
  retry(ready,'10.0.0.2',/ответ|received/i)
  assert(act(ready,'10.0.0.3').won)
})

test('4 · адрес, состояние линии и перенос конца veth проверяются раздельно',()=>{
  const {s,act,retry}=exercise(4,4)
  const addr=act(s,'ip address add 10.0.0.2/24 dev veth-sklad')
  assert.equal(simulate(4,addr.net,'kassa','ip -br addr show veth-kassa').out.includes('DOWN'),true)
  assert(act(addr,'ip -brief address show dev veth-sklad').won)
  retry(s,'ip addr add 10.0.0.2 dev veth-sklad',/префикс|\/24/)
  const last=exercise(4)
  const start=last.act(last.s,'ip link set veth-sklad up','ip addr add 10.0.0.22/24 dev veth-sklad')
  assert(simulate(4,{...start.net,skladAttached:false},'sklad','ping -c 2 10.0.0.1').bad)
})

test('5 · мост учится по источнику, неизвестный узел нельзя заменить ответом офиса',()=>{
  const {s,act}=exercise(5,8)
  const r=act(change(s,{learned:[]}),'ping -c 2 192.168.50.3')
  assert.deepEqual(r.net.learned,['kassa'])
  const ok=exercise(5,9),link=ok.act(ok.s,'ip link set br-office up')
  assert(simulate(5,link.net,'kassa','ping -c 2 192.168.50.99').bad)
  const a=ok.act(link,'ping -c 2 192.168.50.3')
  assert.deepEqual(a.net.learned,['kassa','office'])
  const list=ok.act(a,'bridge fdb show br br0 | grep -v permanent')
  assert.match(list.log.at(-1).out,/br-office/)
  assert.doesNotMatch(list.log.at(-1).out,/br-sklad/)
})

test('6 · нужны оба шлюза, механизм потери виден и без анимации',()=>{
  const {s,act,retry}=exercise(6),table=act(s,'ip route')
  retry(table,'ip route add 10.0.1.1/24 via 10.0.2.253',/сети|подсет/)
  const ready=act(table,'ip route add 10.0.1.1/32 via 10.0.2.253')
  assert(withRoute(ready.net))
  assert(!withRoute({...ready.net,viaKassa:'10.0.1.33'}))
  assert(simulate(6,ready.net,'kassa','ping -c 2 10.0.2.88').bad)
  const second=exercise(6,2),fourth=exercise(6,4)
  const absent=second.act(second.s,'ip route add default via 10.0.1.254','ping -c 2 -W 1 10.0.2.1')
  const there=fourth.act(fourth.s,'sysctl -w net.ipv4.ip_forward=1','ping -c 2 -W 1 10.0.2.1')
  assert.match(absent.note,/роутер/i)
  assert.match(there.note,/сервер/i)
  assert.match(there.note,/модел|схем/i)
})

test('7 · ACK указывает следующий байт, обе ошибки на единицу разбираются по-разному',()=>{
  const {s,act,retry}=exercise(7)
  retry(s,'7200',/SYN/)
  const first=act(s,'7201')
  const low=retry(first,'7237',/последн/i)
  const high=retry(first,'7239',/SYN|лишн/i)
  assert.notEqual(low.error,high.error)
  assert(act(low,'7238').won)
})

test('8 · внешний доступ сверяется с обоими правилами и фактическими пробами',()=>{
  const {s,act,retry,l}=exercise(8)
  retry(s,'5432',/баз/i)
  const setup=act(s,'8443','local')
  const seen=act(setup,'check')
  assert(seen.net.web&&seen.net.blocked)
  assert.equal(seen.net.dropped,1)
  const done=act(seen,'ok')
  assert(done.won&&!l.steps.at(-1).check({...done.net,allowed:['8443','5432']}))
  assert(!l.steps.at(-1).check({...done.net,dropped:0}))
  assert(!act(change(setup,{allowed:[]}),'check','ok').won)
})

test('9 · чтение первой записи требует настоящего источника, подсказка отличает вход от выхода',()=>{
  const before=exercise(9,1)
  before.retry(change(before.s,{files:{}}),'tcpdump -nr before.pcap',/пакет|запис|файл/i)
  const {s,act,retry}=exercise(9),rules=act(s,'iptables -t nat -S POSTROUTING')
  retry(rules,'iptables -t nat -A POSTROUTING -s 10.0.3.0/24 -o vr-kassa -j MASQUERADE',/выход/i)
  const done=act(rules,'iptables -t nat -A POSTROUTING -s 10.0.3.0/24 -o vr-site -j MASQUERADE','tcpdump -nr new.pcap')
  retry(done,'10.0.2.1',/назначени|получател/i)
  assert(act(done,'10.0.2.254').won)
})

test('10 · закрытый слушатель не доказывает DROP, удаление привязано к правилу, а не к позиции образца',()=>{
  const start=exercise(10,1)
  const no=change(start.s,{listeners:[]})
  const stopped=start.act(no,'ss -tlnp','nc -v -w3 10.0.2.1 7777')
  assert(!stopped.won&&stopped.error)
  const {s,act,retry}=exercise(10)
  const reversed=act(change(s,{rules:[...s.net.rules].reverse()}),'iptables -S INPUT')
  retry(reversed,'iptables -D INPUT 2',/7777/)
  const kept=act(reversed,'iptables -D INPUT 1','iptables -S INPUT')
  assert.deepEqual(kept.net.rules,[[7777,'DROP']])
  assert(act(kept,'nc -vz -w3 10.0.2.1 8080').won)
})

test('11 · проверяются содержимое чтения и все пакеты, подсказка отличает запись от чтения',()=>{
  const a=exercise(11,2),short=change(a.s,{files:{'cap.pcap':a.s.net.files['cap.pcap'].slice(0,1)}})
  a.retry(short,'tcpdump -c3 -nr cap.pcap',/пакет|запис/i)
  const {s,act,retry}=exercise(11)
  retry(s,'tcpdump -i vr-site -c 4 -w web.pcap tcp port 4444',/порт/i)
  retry(s,'tcpdump -i vr-kassa -c 4 -w web.pcap tcp port 443',/интерфейс/i)
  const sent=act(s,'tcpdump -i vr-site -c 4 -w web.pcap tcp port 443')
  retry(sent,'tcpdump -w web.pcap -A',/запис|перезап/i)
})

test('12 · сверяются имя, интервал действия и выбранный сертификат при повторной проверке',()=>{
  const {s,act,retry,l}=exercise(12)
  retry(s,'sale-daymayr.test',/дефис|точк/)
  const picked=act(s,'sale.daymayr.test','1')
  retry(picked,'skip',/провер/i)
  const ok=act(picked,'verify')
  assert(ok.won&&!l.steps.at(-1).check({...ok.net,day:31}))
  assert(!l.steps.at(-1).check({...ok.net,cert:ok.net.certs[2]}))
})

test('13 · штатные варианты ss и dig, пустой поиск не даёт ложного вывода о файле',()=>{
  const {s,act,retry}=exercise(13)
  const list=act(s,'ss --tcp --listening --numeric --processes')
  assert.deepEqual(list.done,[0])
  retry(list,'dig +short shop.lab',/статус|status/)
  const dns=act(list,'dig A shop.lab.')
  assert.equal(dns.net.dnsStatus,'NXDOMAIN')
  retry(change(dns,{hosts:{}}),'getent hosts shop.lab',/адрес|поиск/)
  const got=act(dns,'getent hosts shop.lab','8080','file')
  assert(got.won)
  const before=exercise(13,6)
  assert(!before.act(change(before.s,{listeners:[]}),'getent hosts shop.lab','nc -v -w3 shop.lab 8080').won)
})

test('14 · отрицательный замер не заменяет проверку HTTP. Старое число заказов не подходит',()=>{
  const site=exercise(14,8)
  site.retry(change(site.s,{listeners:[]}),'curl -i http://10.0.2.1/orders',/HTTP|подключ/i)
  const {s,act,retry}=exercise(14)
  const open=act(s,'iptables -S INPUT','iptables -D INPUT 2')
  const report=act(open,'curl -i http://10.0.2.1:8080/orders')
  retry(report,'12',/перв|предыдущ|стар/i)
  assert(act(report,'17').won)
})

test('15 · обе гипотезы требуют двух согласованных наблюдений, последняя страница обязательна',()=>{
  const {s,act,retry,l}=exercise(15)
  for(const hypothesis of ['path','filter']){
    const seen=act(s,hypothesis,'counter','ss')
    retry(seen,'app',/счётчик|слушат|LISTEN/i)
    const fixed=act(seen,'allow')
    assert.match(fixed.note,hypothesis==='path'?/не подтвердилась/:/подтвердил гипотезу/)
    retry(fixed,'ping',/страниц|HTTP/)
    const done=act(fixed,'reload')
    assert(done.won)
    for(const patch of [{denied:true},{listening:false},{hits:12},{observed:['counter']}]){
      assert(!l.steps.at(-1).check({...done.net,...patch}))
    }
  }
  const other=act(change(s,{startHits:29,hits:29}),'path','ss','counter','allow','reload')
  assert(other.won&&other.net.hits===30)
})

test('15 ID · старые шаги и отметки совместимы, после перезагрузки видна та же задача',()=>{
  const mem=new Map(),book=createNetBook(lessons,{getItem:key=>mem.get(key),setItem:(k,v)=>mem.set(k,v)})
  const ids=[1,2,3,4,5,6,12,13,7,8,9,14,10,11,15]
  assert.deepEqual(lessons.map(l=>l.id),ids)
  assert.deepEqual(lessons.map(l=>l.steps.length),[8,9,7,7,10,8,6,6,6,7,6,6,7,9,5])
  for(const [index,l] of lessons.entries()){
    assert.equal(place(l.id),index+1)
    mem.clear()
    const n=l.steps.length-1
    mem.set(book.key,JSON.stringify({steps:{[l.id]:n},last:l.id}))
    const loaded=book.restore(l)
    assert.equal(loaded.step,n)
    assert(!loaded.won)
    assert.deepEqual(loaded,train.start(l,n))
    assert(book.finish(l.id,123)&&book.finish(l.id,456))
    assert.equal(book.read().done[l.id],123)
  }
})

test('IPv4 и поиск имени · равнозначные варианты сохраняют результат, другой тип запроса не проходит',()=>{
  const cases=[
    [3,2,'ip -4 -br address show'],
    [4,6,'ping -4 -c3 10.0.0.2'],
    [6,8,'ip -4 route list'],
    [10,1,'ss -4 -n -t -p -l'],
    [10,3,'nc -4 -vz -w3 10.0.2.1 7777'],
    [13,4,'dig -t A shop.lab'],
    [13,4,'dig SHOP.LAB. -t a']
  ]
  for(const [number,index,line] of cases){
    const {s,l,act}=exercise(number,index)
    const expected=act(s,train.beat(l.steps[index-1],s).cmd),r=act(s,line)
    assert(!r.error,line+' · '+r.error)
    assert.deepEqual(r.done,expected.done,line)
    assert.deepEqual(r.net,expected.net,line)
    assert.equal(r.log.at(-1).out,expected.log.at(-1).out,line)
  }
  const dns=exercise(13,4)
  for(const name of ['dig shop.lab AAAA','dig -t AAAA shop.lab','dig A shop.lab extra','dig shop.lab..','dig A shop.lab A'])
    dns.retry(dns.s,name,/./)
  const p=exercise(4,6)
  p.retry(p.s,'ping -6 -c 3 10.0.0.2',/IPv4|адрес/)
})

test('Все предлагаемые неверные ответы объясняются и позволяют продолжить с тем же наблюдением',()=>{
  let choices=0,steps=0,commands=0,answers=0
  for(const l of lessons){
    let s=train.start(l)
    for(const step of l.steps){
      steps++
      for(const beat of step.do||[]){
        s=run(l,s,beat.cmd)
        assert(!s.error,beat.cmd)
        commands++
      }
      while(!s.won){
        const q=train.task(l,s)
        const right=q.answer==='*'?q.options[0][0]:q.answer
        const wrong=q.input?['',String(Number(right)+1),'не число']:
          q.answer==='*'?[]:q.options.map(x=>x[0]).filter(id=>id!==right)
        for(const v of wrong){
          const miss=train.move(l,s,v)
          assert(miss.error&&!miss.won,step.title+' · '+v)
          for(const k of ['actions','net','moves','done'])assert.deepEqual(miss[k],s[k])
          assert.equal(train.task(l,miss).answer,q.answer)
          assert(!train.move(l,miss,right).error)
          choices++
        }
        s=train.move(l,s,right)
        answers++
        assert(!s.error&&answers<500,step.title)
      }
      if(!step.final)s=train.next(l,s)
    }
  }
  assert.equal(steps,107)
  assert(choices>100)
  assert.deepEqual({commands,answers},{commands:110,answers:93})
})
