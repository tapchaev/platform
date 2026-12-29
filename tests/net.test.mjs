import assert from 'node:assert/strict'
import test from 'node:test'
import {lessons,place,shopSetup,shopRoads} from '../school/net/lessons.mjs'
import {normalize,split,run,begin,advance,seat,createNetBook} from '../school/net/engine.mjs'
import {explain,layers} from '../school/net/words.mjs'

const byId=id=>lessons.find(l=>l.id===id)
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}

test('каждый урок проходится командами, которые в нём показаны',()=>{
  assert.deepEqual(lessons.map(l=>l.id),[1,2,3,4,5,6,12,13,7,8,9,14,10,11,15])
  lessons.forEach((lesson,i)=>{
    assert.equal(place(lesson.id),i+1)
    if(lesson.steps.some(s=>s.do))assert(lesson.steps.some(s=>s.recall),'Нет шага по памяти: '+lesson.id)
    assert(lesson.can.length&&lesson.free&&lesson.book.length&&lesson.home.task)
    let s=begin()
    for(const [n,step] of lesson.steps.entries()){
      assert.equal(s.step,n)
      assert(step.title&&step.say&&step.after)
      assert.equal((step.say+step.after).split('`').length%2,1,'Непарные кавычки: '+lesson.id+'.'+(n+1))
      if(step.play)assert(!step.pick&&!step.do)
      else if(step.pick)assert(step.pick[step.right]&&step.no)
      else for(const [k,b] of step.do.entries()){
        assert(!s.won)
        s=run(lesson,s,b.cmd)
        assert(!s.log.at(-1).slip,lesson.id+'.'+(n+1)+': '+b.cmd+' → '+s.log.at(-1).out)
        assert.equal(s.won,k===step.do.length-1)
      }
      s=advance(s)
    }
  })
})
test('у каждой сцены верные данные, а маршруты конвертов идут по схеме урока',async()=>{
  const source=await (await import('node:fs/promises')).readFile(new URL('../school/net/scenes.js',import.meta.url),'utf8')
  for(const l of lessons)for(const step of l.steps){
    if(step.play)assert.match(source,new RegExp('function '+(step.play==='faults'?'faultsPlay':step.play)+'\\('))
    if(step.play==='sort'){const ids=step.with.bins.map(b=>b[0]);for(const [name,bin,why] of step.with.items)assert(name&&why&&ids.includes(bin))}
    if(step.play==='order'){const {lines,show,no}=step.with;assert.deepEqual([...show].sort(),lines.map((_,i)=>i));assert.equal(no.length,lines.length)}
    for(const line of [...step.talk?.was||[],...step.talk?.now||[]])assert(['>','<','<>','='].includes(line[0])&&line[1])
    const nodes=l.scheme?.nodes.map(n=>n.id)
    for(const route of [step.trip,...(step.do||[]).map(b=>b.trip)].filter(Boolean))for(const stop of route.split(' '))assert(stop==='!'||nodes.includes(stop),l.id+': '+stop)
  }
})
test('часы пути до сайта идут без разрывов, а каждый шаг прибавляет своё звено',()=>{
  const {way,steps}=byId(15)
  way.forEach(([name,from,to],i)=>assert(name&&to>from&&from===(i?way[i-1][2]:0)))
  assert.equal(steps.findIndex(s=>s.play),way.length)
  assert.match(steps[way.length-1].after,new RegExp(way.at(-1)[2]+' миллисекунд'))
})
test('принимаются обычные варианты записи, но не другая команда',()=>{
  const same=(a,b)=>assert.equal(normalize(a),normalize(b))
  same('ip netns exec kassa ip addr add 10.0.0.1/24 dev v','ip -n kassa a add 10.0.0.1/24 dev v')
  same('sudo ip link set dev br0 up','ip l set br0 up')
  same('ip netns','ip netns list')
  same('ping -c3 10.0.0.2','ping -W 1 -c 2 10.0.0.2')
  same('ss -tlnp','ss -p -l -n -t')
  same('tcpdump -nr cap.pcap -A | grep -i password','tcpdump -A -n -r cap.pcap|grep -i password')
  same('nc -v -w3 10.0.2.1 80','nc -v -w 3 10.0.2.1 80')
  same('dig shop.lab +short','dig +short shop.lab')
  assert.notEqual(normalize('ping 10.0.0.2'),normalize('ping -c 3 10.0.0.2'))
  assert.notEqual(normalize('ip link set br0 up'),normalize('ip link set br0 down'))
  assert.notEqual(normalize('sysctl net.ipv4.ip_forward'),normalize('sysctl -w net.ipv4.ip_forward=1'))
  assert.deepEqual(split('a; b && echo "c; d"'),['a','b','echo "c; d"'])
})
test('ошибка объясняет, где искать, и не двигает урок',()=>{
  let s=run(byId(4),begin(),'ip netns add Kassa')
  assert(s.log[0].slip);assert.match(s.log[0].out,/большие и маленькие/)
  s=run(byId(4),s,'ip netns add')
  assert.match(s.log.at(-1).out,/не закончена/)
  s=run(byId(4),s,'rm -rf /')
  assert.match(s.log.at(-1).out,/не поможет/)
  s=run(byId(4),s,'ip netns list')
  assert.match(s.log.at(-1).out,/рано/)
  assert.deepEqual(s.done,[]);assert(!s.won)
  s=run(byId(4),s,'ip netns add kassa; ip netns add sklad && ip netns list')
  assert(s.won)
  s=run(byId(4),advance(s),'ip netns add kassa')
  assert.match(s.log.at(-1).out,/уже сделано/)
})
test('после изменения сети тренажёр не показывает старый ответ',()=>{
  const l=byId(8)
  let s=begin(1)
  for(const b of l.steps[1].do)s=run(l,s,b.cmd)
  s=run(l,begin(4),'ip netns exec site iptables -S INPUT')
  assert(s.log[0].note);assert(!s.log[0].out.includes('DROP'))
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
  assert.equal(byId(2).osi.length,byId(2).steps.length)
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

test('networking cards join the review queue only after their lesson',async()=>{
  const {netCards}=await import('../school/net/cards.mjs'),{cards}=await import('../school/review/cards.mjs'),{createReviewBook}=await import('../school/review/book.mjs')
  assert.equal(netCards.length,lessons.length*2)
  for(const l of lessons)assert.equal(netCards.filter(c=>c.lesson==='net-'+l.id&&c.net===place(l.id)).length,2)
  for(const field of ['id','question'])assert.equal(new Set([...cards,...netCards].map(c=>c[field])).size,cards.length+netCards.length)
  for(const c of netCards){assert.ok(c.question&&c.answer&&c.why);assert.ok(cards.some(x=>x.id===c.art))}
  const store=new Map(),book=createReviewBook([...cards,...netCards],{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)})
  assert.equal(book.plan([]).due.length,0)
  const plan=book.plan([{id:'net-3'}]);assert.deepEqual(plan.due.map(c=>c.id),['net-3-1','net-3-2'])
  assert.equal(book.rate(plan.due[0],'good'),true);assert.equal(book.plan([{id:'net-3'}]).due.length,1)
})
test('one thought waits after each of the fifteen chapters',async()=>{
  const {thoughts}=await import('../school/trail/thoughts.mjs')
  assert.equal(thoughts.length,15)
  for(const [name,words] of thoughts){assert.ok(name.length<40);assert.ok(words.length>120&&words.length<420,name);assert.doesNotMatch(words,/[—!]/)}
})
