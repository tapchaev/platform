// Номера на экране. Ввод обрабатывает только модель «Сети руками».
import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../school/net/lessons.mjs'
import {netTraining,run,seat} from '../school/net/engine.mjs'
import {simulate} from '../school/net/model.mjs'

function step(number,index){
  const lesson=lessons[number-1],s=netTraining.start(lesson,(index??lesson.steps.length)-1)
  const type=(state,...lines)=>lines.reduce((prev,line)=>run(lesson,prev,line),state)
  function reject(state,line,reason){
    const r=type(state,line)
    assert.match(r.error||'',reason,line)
    assert.deepEqual(r.actions,state.actions,line)
    assert.deepEqual(r.net,state.net,line)
    assert(!r.won,line)
    return r
  }
  return {s,type,reject}
}

test('9, 10, 14 · модуль tcp не заменяет значение и не дополняет номер правила',()=>{
  const nat=step(9),router=nat.type(nat.s,'iptables -t nat -S POSTROUTING')
  const add='iptables -t nat -A POSTROUTING -s 10.0.3.0/24 -o vr-site -j MASQUERADE'
  nat.reject(router,add.replace('-s ','-s -m tcp '),/-s|подсет/)
  assert.equal(nat.type(router,add).net.nat,'10.0.3.0/24')
  for(const n of [10,14]){
    const {s,type,reject}=step(n),seen=type(s,'iptables -S INPUT')
    const rule='iptables -D INPUT -p tcp --dport 8080 -j DROP'
    for(const bad of ['iptables -D INPUT 2 -m tcp',rule.replace('--dport ','--dport -m tcp '),rule+' -m tcp -m tcp'])
      reject(seen,bad,/-m|порт|номер/)
    for(const cmd of ['iptables -D INPUT 2',rule,rule.replace('--dport','-m tcp --dport')])
      assert.deepEqual(type(seen,cmd).net.rules,[seen.net.rules[0]])
  }
})

test('Команда следующего узла называет оба узла, реальная опечатка — регистр',()=>{
  for(const l of lessons)for(const [i,t] of l.steps.entries()){
    if(!t.do)continue
    let s=netTraining.start(l,i)
    for(const [k,b] of t.do.entries()){
      const at=seat(l,s)
      for(const other of t.do.slice(k+1).filter(x=>x.at!==at)){
        const r=run(l,s,other.cmd)
        assert(r.error?.includes(at||'main')&&r.error.includes(other.at||'main'),other.cmd+' · '+r.error)
        assert.doesNotMatch(r.error,/буквы/)
        assert.deepEqual(r.actions,s.actions)
        assert.deepEqual(r.net,s.net)
      }
      s=run(l,s,b.cmd)
    }
  }
  const {s,reject}=step(4,1)
  reject(s,'ip netns add Kassa',/буквы/)
})

test('3, 4, 11 · лишняя команда не пропадает при завершении, смене узла и переходе к вопросу',()=>{
  for(const [n,i,before,last] of [[3,2,[],'ip -br addr'],[4,7,['ip link set veth-sklad up','ip addr add 10.0.0.22/24 dev veth-sklad'],'ping -c 2 10.0.0.1'],
    [11,6,['tcpdump -i vr-site -c 4 -w web.pcap tcp port 443'],'tcpdump -tnr web.pcap -A']]){
    const {s,type,reject}=step(n,i),ready=type(s,...before)
    for(const separator of [' && ','; '])reject(ready,last+separator+'unknown',/отдельно|одну команду/)
    assert.equal(type(ready,last).actions.length,ready.actions.length+1)
  }
  const {s,type,reject}=step(3),office='ping -c 5 10.0.0.3',store='ping -c 5 10.0.0.2'
  assert.deepEqual(type(s,office+' && '+store).done,[1])
  assert.deepEqual(type(s,office+'; '+store).done,[1,0])
  assert.deepEqual(type(s,office+' && unknown; '+store).done,[1,0])
  reject(s,store+' && '+office+'; unknown',/отдельно/)
  reject(s,store+' &&',/команд/)
})

test('4, 5 · ранняя проба не отправляет пакеты, выключенный порт остаётся выключенным',()=>{
  const {s,type,reject}=step(4)
  for(const state of [s,type(s,'ip link set veth-sklad up'),type(s,'ip addr add 10.0.0.22/24 dev veth-sklad')]){
    const r=reject(state,'ping -c 1 10.0.0.1',/рано/)
    assert.doesNotMatch(r.log.at(-1).out,/transmitted/)
    assert.match(simulate(4,state.net,'sklad','ping -c 1 10.0.0.1').out,/Network is unreachable/)
  }
  const bridge=step(5,9),r=bridge.type(bridge.s,'ip link set br-office down')
  assert.match(r.log.at(-1).out,/br-office.*уже.*выключен/)
  assert(!r.error&&!r.net.officeUp&&!r.done.length)
})

test('11 · запись не зависит от -n, протокол и поиск метки проверяются раздельно',()=>{
  const {s,type,reject}=step(11),save='tcpdump -i vr-site -c 4 -w web.pcap tcp port 443'
  for(const flag of ['-n','-nn'])assert.equal(type(s,save.replace('-i',flag+' -i')).net.files['web.pcap']?.length,4)
  const udp=reject(s,save.replace('tcp port','udp port'),/UDP/)
  assert.notEqual(udp.error,reject(s,save.replace('tcp port','port'),/UDP/).error)
  const text=step(11,4),read='tcpdump -nr cap.pcap -A | grep '
  for(const pattern of ['-i daymayr','-i Daymayr','DAYMAYR']){
    const r=text.type(text.s,read+pattern)
    assert(r.won&&r.net.visible,pattern)
    assert.equal(r.log.at(-1).out.trim(),'....DAYMAYR-TEST')
  }
  for(const pattern of ['daymayr','-i OTHER'])text.reject(text.s,read+pattern,/./)
})

test('13 · перенаправление выполняет текущая оболочка, явный тип A сохраняет ответ DNS',()=>{
  const hosts=step(13,5),add='echo "10.0.2.1 shop.lab" >> /etc/hosts'
  hosts.reject(hosts.s,'ip netns exec kassa '+add,/оболочк|главной машине/)
  assert(hosts.type(hosts.s,add).won)
  const {s,type,reject}=step(13),ready=type(s,'ss -tlnp')
  reject(ready,'dig shop.lab AAAA',/./)
  assert.deepEqual(type(ready,'dig shop.lab A').log.at(-1).out,type(ready,'dig shop.lab').log.at(-1).out)
})
