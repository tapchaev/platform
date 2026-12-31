import assert from 'node:assert/strict'
import test from 'node:test'
import {lessons,place,shopSetup,shopRoads} from '../school/net/lessons.mjs'
import {normalize,split,run,begin,advance,seat,createNetBook,netTraining as practice} from '../school/net/engine.mjs'
import {explain,layers} from '../school/net/words.mjs'

const byId=id=>lessons.find(l=>l.id===id)
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const ids=[1,2,3,4,5,6,12,13,7,8,9,14,10,11,15]

test('экранные номера, адреса и идентификаторы заданий не пересекаются',()=>{
  assert.deepEqual(lessons.map(l=>l.id),ids)
  assert.deepEqual(lessons.map(l=>place(l.id)),ids.map((_,i)=>i+1))
  assert.equal(new Set(lessons.map(l=>l.title)).size,15)
})
for(const [i,l] of lessons.entries())test('экран '+(i+1)+' · ID '+l.id+' · '+l.title+' — пройти, восстановить, проверить состояние',()=>{
  const store=memory(),book=createNetBook(lessons,store)
  assert(l.can.length&&l.free&&l.book.length&&l.home.task)
  assert(l.request.includes('Амин')&&l.request.includes('DAYMAYR'))
  let s=book.restore(l)
  for(const [index,step] of l.steps.entries()){
    const where=l.id+'.'+(index+1)+' '+step.title
    assert.equal(s.step,index)
    assert(step.title&&step.say&&step.after,where)
    assert.equal(!!step.final,index===l.steps.length-1)
    if(step.final)assert(step.recall&&step.check)
    if(step.recall)assert.deepEqual(s.log,[],where)
    assert(!s.won)
    assert.equal(practice.next(l,s),s)
    const nodes=(step.scheme||l.scheme)?.nodes.map(n=>n.id)
    if(nodes)assert.equal(nodes.length,new Set(nodes).size)
    const roundtrip=()=>{
      assert(book.keep(l,s))
      const restored=book.restore(l)
      assert.deepEqual(restored.net,s.net,where)
      for(const field of ['actions','moves','done','won','hint','misses'])assert.deepEqual(restored[field],s[field],where+' · '+field)
      for(const stop of s.trip?.split(' ')||[])assert(stop==='!'||nodes?.includes(stop),where+' · '+stop)
    }
    for(const beat of step.do||[]){
      assert.equal(seat(l,s),beat.at||'',where)
      assert.equal(practice.beat(step,s),beat,where)
      for(const cmd of [beat.cmd,...beat.alt||[]]){
        const attempt=run(l,s,cmd)
        assert(!attempt.error,where+' · '+cmd+' · '+attempt.error)
        assert.equal(attempt.done.length,s.done.length+1,where+' · '+cmd)
        assert.equal(attempt.log.at(-1).cmd,cmd)
        assert.equal(typeof attempt.log.at(-1).out,'string',cmd)
      }
      s=run(l,s,beat.cmd)
      roundtrip()
    }
    if(step.play){
      for(let n=0;!s.won&&n<16;n++){
        const task=practice.task(l,s)
        assert(task.prompt&&task.hint&&task.answer,where)
        assert(task.input||task.options.length,where)
        assert.equal(new Set(task.options.map(([id])=>id)).size,task.options.length,where)
        const id=task.answer==='*'?task.options[0][0]:task.answer
        if(!task.input)assert(task.options.some(([key])=>key===id),where+' · '+id)
        const wrong=practice.move(l,s,'invalid')
        assert(wrong.error&&!wrong.won,where)
        assert.deepEqual(wrong.net,s.net)
        s=practice.move(l,s,id)
        assert(!s.error,where+' · '+id+' · '+s.error)
        roundtrip()
      }
    }
    assert(s.won,where)
    if(step.check)assert(step.check(s.net),where)
    if(step.final){
      assert(!book.count())
      assert(book.finish(l.id,100))
      assert.equal(book.count(),1)
      assert.equal(book.restore(l).step,0)
    }else s=practice.next(l,s)
  }
})

test('написание флагов может различаться, число, фильтр и перенаправление сохраняют смысл',()=>{
  const same=(a,b)=>assert.equal(normalize(a),normalize(b))
  same('ip netns exec kassa ip addr add 10.0.0.1/24 dev v','ip -n kassa a add 10.0.0.1/24 dev v')
  same('sudo ip link set dev br0 up','ip l set br0 up')
  same('ip netns','ip netns list')
  same('ping -c3 -W1 10.0.0.2','ping -W 1 -n -c 3 10.0.0.2')
  same('ss -tlnp','ss -p -l -n -t')
  same('tcpdump -nr cap.pcap -A | grep -i DAYMAYR','tcpdump -A -n -r cap.pcap|grep -i DAYMAYR')
  same('nc -v -w3 10.0.2.1 80','nc -vw 3 10.0.2.1 80')
  same('dig shop.lab +short','dig +short shop.lab')
  for(const [a,b] of [
    ['ping 10.0.0.2','ping -c 3 10.0.0.2'],
    ['ping -c 3 10.0.0.2','ping -c 5 10.0.0.2'],
    ['nc -v -w3 x 80','nc -v -w30 x 80'],
    ['tcpdump -c1 -tnr cap.pcap','tcpdump -c3 -tnr cap.pcap'],
    ['tcpdump -Q in -i v','tcpdump -i v'],
    ['echo "10.0.2.1 shop.lab >> /etc/hosts"','echo "10.0.2.1 shop.lab" >> /etc/hosts'],
    ['ip link set br0 up','ip link set br0 down'],
    ['sysctl net.ipv4.ip_forward','sysctl -w net.ipv4.ip_forward=1']
  ])assert.notEqual(normalize(a),normalize(b))
  assert.deepEqual(split('a; b && echo "c; d"'),['a','b','echo "c; d"'])
})
test('ошибка объясняет причину и не двигает урок, перенос конца до создания пары невозможен',()=>{
  const l=byId(4)
  let s=run(l,begin(),'ip netns add Kassa')
  assert(s.log[0].slip);assert.match(s.error,/большие и маленькие/)
  s=run(l,s,'ip netns add')
  assert.match(s.error,/не закончена/)
  s=run(l,s,'rm -rf /')
  assert.match(s.error,/не поможет/)
  s=run(l,s,'ip netns list')
  assert.match(s.error,/рано/)
  assert.deepEqual(s.done,[]);assert(!s.won)
  s=run(l,s,'ip netns add kassa; ip netns add sklad && ip netns list')
  assert(s.won)
  s=run(l,advance(s),'ip netns add kassa')
  assert.match(s.log.at(-1).out,/уже сделано/)
  const broken=run(l,s,'ip link set veth-kassa netns kassa')
  assert.match(broken.log.at(-1).out,/Cannot find device/)
  assert.deepEqual(broken.done,[])
})
test('после изменения правила тренажёр показывает состояние текущего узла',()=>{
  const l=byId(8),s=run(l,begin(5),'iptables -S INPUT')
  assert.match(s.log.at(-1).out,/REJECT/);assert.doesNotMatch(s.log.at(-1).out,/DROP/)
  const removed=run(l,s,'iptables -D INPUT 1')
  assert.equal(run(l,removed,'iptables -S INPUT').log.at(-1).out,'-P INPUT ACCEPT')
})
test('временная шкала непрерывна, новые участки прибавляют своё время',()=>{
  const l=byId(15),{way}=l
  let s=practice.start(l)
  for(const [i,[name,from,to]] of way.entries()){
    assert(name&&to>from&&from===(i?way[i-1][2]:0))
    if(s.won)s=practice.next(l,s)
    s=practice.move(l,s,practice.task(l,s).answer)
    assert.equal(s.net.elapsed,to)
  }
  assert.match(l.steps[s.step].after,new RegExp(way.at(-1)[2]+' миллисекунд'))
})
test('прогресс курса живёт отдельно и не откатывается',()=>{
  const store=memory(),book=createNetBook(lessons,store)
  assert.equal(book.next(),1);assert.equal(book.count(),0)
  book.save(1,3);book.save(1,1)
  assert.equal(book.read().steps[1],3)
  book.finish(1,1000);book.finish(1,2000)
  assert.equal(book.read().done[1],1000);assert.equal(book.next(),2)
  book.save(5,1);assert.equal(book.next(),5)
  for(const l of lessons)book.finish(l.id,1)
  assert.equal(book.next(),0);assert.equal(book.count(),book.total)
  // Кто прошёл прежние одиннадцать уроков, сначала получает пропущенные, а потом финал.
  store.setItem(book.key,JSON.stringify({done:Object.fromEntries(Array.from({length:11},(_,i)=>[i+1,1])),last:11}))
  assert.equal(book.next(),12)
  store.setItem(book.key,'[1]');assert.equal(book.next(),1)
  store.setItem(book.key,'{"steps":{"1":99,"2":-1},"done":{"3":"x"},"last":77}')
  assert.deepEqual(book.read(),{steps:{},done:{},last:0})
})
test('домашняя сеть содержит те же узлы и начинается с выключенной передачи',()=>{
  for(const name of ['kassa','router','site','v-kassa','vr-kassa','v-site','vr-site'])assert(shopSetup.includes(name))
  assert.match(shopSetup,/ip_forward=0$/);assert.match(shopRoads,/ip_forward=1$/)
})
test('каждое слово каждой команды объяснено, а новые термины идут до первого задания',()=>{
  for(const l of lessons){
    assert(l.layer.every(n=>n>=1&&n<=layers.length))
    for(const step of l.steps){
      for(const b of step.do||[]){
        const words=explain(b.cmd)
        assert(words,'Нет объяснения: '+b.cmd)
        assert.equal(words.map(([w])=>w).join(' '),b.cmd)
        assert(words.every(([,means])=>means&&means.split('`').length%2))
      }
      for(const [term,means] of step.terms||[])assert(term&&means)
    }
  }
  assert.deepEqual(lessons.slice(0,3).map(l=>!!l.plain),[true,true,true])
  assert.deepEqual(byId(2).steps.filter(s=>s.level).map(s=>s.level),[1,2,3,4,5,6,7])
})
test('терминал сидит за нужным узлом и принимает обе формы команды',()=>{
  const l=byId(4)
  let s=begin(2)
  assert.equal(seat(l,s),'kassa')
  s=run(l,s,'ip addr add 10.0.0.1/24 dev veth-kassa')
  s=run(l,s,'ip netns exec kassa ip link set veth-kassa up')
  assert(s.won)
  assert.equal(s.log.at(-1).at,'kassa')
  s=run(l,begin(2),'ip netns exec sklad ip link set veth-kassa up')
  assert(s.log[0].slip)
  assert.equal(seat(byId(5),begin(6)),'')
})

test('networking questions join the queue only after their lesson',async()=>{
  const {netCards}=await import('../school/net/cards.mjs'),{cards}=await import('../school/review/cards.mjs'),{createReviewBook}=await import('../school/review/book.mjs')
  assert.equal(netCards.length,lessons.length*2)
  for(const l of lessons)assert.equal(netCards.filter(c=>c.lesson==='net-'+l.id&&c.net===place(l.id)).length,2)
  for(const field of ['id','question'])assert.equal(new Set([...cards,...netCards].map(c=>c[field])).size,cards.length+netCards.length)
  const store=new Map(),book=createReviewBook([...cards,...netCards],{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)})
  assert.equal(book.plan([]).unlocked.length,0)
  const {fresh}=book.plan([{id:'net-3'}]);assert.deepEqual(fresh.map(c=>c.id),['net-3-1','net-3-2'])
  assert.equal(book.rate(fresh[0],true),true);assert.equal(book.plan([{id:'net-3'}]).fresh.length,1)
})
test('one thought waits after each of the fifteen chapters',async()=>{
  const {thoughts}=await import('../school/trail/thoughts.mjs')
  assert.equal(thoughts.length,15)
  for(const [name,words] of thoughts){assert.ok(name.length<40);assert.ok(words.length>120&&words.length<420,name);assert.doesNotMatch(words,/[—!]/)}
})
