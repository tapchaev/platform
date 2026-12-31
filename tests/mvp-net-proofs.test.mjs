// Screen numbers in «Сети руками». Inputs stay in the local JavaScript model.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons,place} from '../school/net/lessons.mjs'
import {netCards} from '../school/net/cards.mjs'
import {appCards} from '../school/app/cards.mjs'
import {netTraining as train,run,createNetBook} from '../school/net/engine.mjs'

const source=file=>readFileSync(new URL('../school/'+file,import.meta.url),'utf8')
function book(data=new Map()){
  return createNetBook(lessons,{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)})
}
function exercise(number,step,...before){
  const l=lessons[number-1],s=before.reduce((s,cmd)=>run(l,s,cmd),train.start(l,step-1))
  assert(!s.error&&!s.won,s.error)
  const sample=run(l,s,train.beat(l.steps[s.step],s).cmd)
  function same(cmd,from=s){
    const r=run(l,from,cmd)
    assert(!r.error,cmd+' · '+r.error)
    for(const key of ['net','note','done','won'])assert.deepEqual(r[key],sample[key],cmd)
    assert.equal(r.log.at(-1).out,sample.log.at(-1).out,cmd)
    assert.equal(r.log.at(-1).cmd,cmd)
    return r
  }
  function reject(cmd,why=/./){
    const r=run(l,s,cmd)
    assert.match(r.error||'',why,cmd)
    for(const key of ['net','done','actions','won'])assert.deepEqual(r[key],s[key],cmd)
    assert.equal(r.log.at(-1).out,'',cmd)
    return r
  }
  return {same,reject}
}

test('3 · ключи семейства адресов и краткого вывода до имени объекта работают в обоих порядках',()=>{
  const {same,reject}=exercise(3,2)
  for(const flags of ['-br -4','-4 -br','-brief -4','-4 -brief'])
    assert.match(same('ip '+flags+' a').log.at(-1).out,/veth-kassa.*10\.0\.0\.1\/24/)
  reject('ip -br -6 a',/IPv4/)
  reject('ip -br a -4')
  reject('ip -br -4 a unknown')
})

test('4 · фильтр соседей по интерфейсу ограничен действующим концом пары на кассе',()=>{
  const {same,reject}=exercise(4,6,'ping -c 3 10.0.0.2')
  for(const cmd of ['ip neigh show dev veth-kassa','ip -4 n dev veth-kassa','ip netns exec kassa ip neigh show dev veth-kassa'])
    assert.match(same(cmd).log.at(-1).out,/10\.0\.0\.2 dev veth-kassa lladdr/)
  reject('ip neigh show dev veth-sklad',/интерфейс|veth-kassa/)
  reject('ip neigh show dev veth-kassa extra')
  reject('ip neigh show veth-kassa')
})

for(const [n,j,before,pipe,pattern] of [
  [5,7,['ip link set br-office down'],'bridge fdb show br br0 | grep -v ','permanent'],
  [9,4,[],'conntrack -L | grep ','5555'],
  [9,4,[],'conntrack -L | grep ','38182'],
  [11,4,[],'tcpdump -nr cap.pcap -A | grep -i ','DAYMAYR']
])test(n+' · кавычки вокруг '+pattern+' сохраняют фильтр, кавычки вокруг канала его отменяют',()=>{
  const {same,reject}=exercise(n,j,...before)
  for(const q of ['"',"'"]){
    same(pipe+q+pattern+q)
    same(pipe.replace(' | ','|')+q+pattern+q)
    reject(pipe+q+pattern)
    reject(pipe+q+pattern+' extra'+q)
    reject(pipe.replace('|',q+'|'+q)+pattern)
    reject(pipe.replace('|',q+'|')+pattern+q)
  }
})

for(const [n,j,before,peer] of [
  [10,3,[],'10.0.2.1 7777'],
  [10,7,['iptables -S INPUT','iptables -D INPUT 2','iptables -S INPUT'],'10.0.2.1 8080'],
  [13,6,['getent hosts shop.lab'],'shop.lab 8080'],
  [14,7,['iptables -S INPUT','iptables -D INPUT 1'],'10.0.2.1 80']
])test(n+'.'+j+' · nc проверяет число сразу после -w до пробы и сохраняет подготовку при ошибке',()=>{
  const {same,reject}=exercise(n,j,...before)
  for(const flags of ['-v -w -z 3','-v -w -n 3','-vw -z 3','-vzw -v 3','-v -w -4 3','-v -w -6 3','-v -w -w3','-v -w 0']){
    const bad=reject('nc '+flags+' '+peer,/-w.*(числ|секунд)/)
    same('nc -vz -w 3 '+peer,bad)
  }
  for(const flags of ['-v -w3','-v -w 3','-vzw3','-zvw 3','-w 3 -v'])
    same('nc '+flags+' '+peer)
  reject('ip netns exec kassa nc -v -w -z 3 '+peer,/-w/)
  reject('nc -v -w30 '+peer,/-w/)
  if(n===13)reject('nc -nvz -w 3 '+peer,/числов/)
})

for(const [j,side,file,port] of [[1,'vr-kassa','cap.pcap','4444'],[6,'vr-site','web.pcap','443']])
  test('11.'+j+' · tcp and port сохраняет протокол, число пакетов, имя файла и номер порта',()=>{
    const {same,reject}=exercise(11,j),write='tcpdump -i '+side+' -c 4 -w '+file+' '
    for(const quote of ['',"'","\""]){
      const saved=same(write+quote+'tcp and port '+port+quote)
      assert.equal(saved.net.files[file].length,4)
    }
    same(write+'"tcp  and  port '+port+'"')
    reject(write+'udp and port '+port,/UDP/)
    reject(write+'tcp and port 9999',/порт/)
    reject(write+'tcp or port '+port,/тренажёр|моделир/)
    reject(write+'tcp and port '+port+' extra')
    reject(write.replace('-c 4','-c 3')+'tcp and port '+port,/-c/)
  })

test('13 · IPv4 не скрывает обязательные ключи ss, другой протокол не проходит',()=>{
  const {same,reject}=exercise(13,1)
  for(const flags of ['-lntp4','-4ltnp','-l -n4 -t -p','-ltnp -4'])
    assert.match(same('ss '+flags).log.at(-1).out,/LISTEN.*8080/)
  reject('ss -lnt4',/-p/)
  reject('ss -lntp6',/IPv4/)
  reject('ss -lntup4')
})

test('13 · явный DNS из resolv.conf сохраняет статус, чужой сервер или лишнее слово не проходят',()=>{
  const l=lessons[12],order=run(l,train.start(l,2),'cat /etc/nsswitch.conf')
  const conf=run(l,order,'cat /etc/resolv.conf')
  const resolver=conf.log.at(-1).out.split(' ').at(-1)
  assert.equal(resolver,'10.0.1.53')
  const {same,reject}=exercise(13,4)
  for(const args of ['@'+resolver+' shop.lab','@'+resolver+' -t A SHOP.LAB.','shop.lab A @'+resolver])
    assert.match(same('dig '+args).log.at(-1).out,/status: NXDOMAIN/)
  reject('dig @10.0.1.54 shop.lab',/DNS|сервер/)
  reject('dig @'+resolver+' @'+resolver+' shop.lab')
  reject('dig -t @'+resolver+' A shop.lab',/тип записи/)
  reject('dig @'+resolver+' shop.lab AAAA')
  reject('dig @'+resolver+' shop.lab extra')
  reject('dig @'+resolver+' +short shop.lab',/статус/)
})

const pieces=['1','2','3','4','5','6','7','8']
test('7 · старый номер шага даёт учебную пару пропусков. Зачёт требует все восемь частей без повторов',()=>{
  const l=lessons[6],s=train.start(l,1),check=l.steps[1].check
  assert.equal(check(s.net),false)
  assert.equal(check({received:[...pieces,'1']}),false)
  assert.equal(check({received:[...pieces.slice(1),'2']}),false)
  assert.deepEqual(train.task(l,s).answers,['4','7'])
  const one=train.move(l,s,'7')
  assert.match(train.move(l,one,'7').error,/уже получена/)
  assert(train.move(l,one,'4').won)
})
test('7 · все 56 пар потерь можно восстановить в обоих порядках. Повтор полученного не приближает зачёт',()=>{
  const l=lessons[6]
  for(const a of pieces)for(const b of pieces)if(a!==b){
    const progress=book()
    function resume(s){
      assert(progress.keep(l,s))
      const restored=progress.restore(l)
      assert.deepEqual(restored.net,s.net)
      return restored
    }
    const lost=train.move(l,train.move(l,train.start(l),a),b)
    let start=resume(train.next(l,lost))
    assert.deepEqual(start.net.lost,[a,b])
    for(const [first,last] of [[a,b],[b,a]]){
      let s=start
      for(const correct of [first,last]){
        assert.deepEqual(train.task(l,s).options.map(([key])=>key),pieces)
        for(const id of s.net.received){
          const miss=train.move(l,s,id)
          assert.match(miss.error,/уже получена/)
          assert(!miss.won)
          for(const key of ['net','actions','moves'])assert.deepEqual(miss[key],s[key])
          s=miss
        }
        s=resume(train.move(l,s,correct))
        assert.equal(s.won,correct===last)
      }
      assert.deepEqual([...s.net.received].sort(),pieces)
      assert.equal(progress.keep(l,train.help(start)),false)
      start=resume(train.reset(l,s))
      assert.deepEqual(start.net.lost,[a,b])
    }
  }
})

// Expose the private components only in memory. Effects and the DOM are not needed.
const react={
  useState:value=>[typeof value==='function'?value():value],useRef:current=>({current}),useEffect(){},useLayoutEffect(){},
  createElement(type,props,...children){
    return typeof type==='function'?type({...props,children:children.length===1?children[0]:children}):{type,props,children}
  }
}
const all=node=>Array.isArray(node)?node.flatMap(all):node&&typeof node==='object'?[node,...all(node.children)]:[]
test('7 · доступны все восемь кнопок, подсказка по запросу показывает один действительно пропущенный номер',()=>{
  const createUI=Function('netTraining','PlayFace','PlayWindow',source('net/scenes.js')+'\n'+
    source('net/ui.js').replace('return {Page,Before,','return {NetworkLesson,Page,Before,')+'\nreturn createNetUI')(
    train,()=>null,({children})=>children)
  const l=lessons[6],lost=train.move(l,train.move(l,train.start(l),'8'),'2')
  const start=train.next(l,lost)
  for(const s of [start,train.move(l,start,'8')])for(const hint of [0,1,2]){
    const ui=createUI(react,{lessons,place},{seat:()=>''},{restore:()=>({...s,hint})},{name:'Сети руками'})
    const nodes=all(ui.NetworkLesson({lesson:l}))
    const choices=nodes.filter(n=>n.type==='button'&&n.props['data-move'])
    assert.deepEqual(choices.map(n=>n.props['data-move']),pieces)
    for(const {props} of choices){
      const id=props['data-move']
      assert.equal(props['aria-label'],'Часть '+id+(s.net.received.includes(id)?' получена':' не получена'))
    }
    const shown=choices.filter(n=>n.props['data-show']).map(n=>n.props['data-move'])
    const reveal=nodes.find(n=>n.props?.className==='sc-cmd')?.children[0].children[0]
    if(hint<2){assert.equal(reveal,undefined);assert.deepEqual(shown,[])}
    else{
      assert(pieces.includes(reveal)&&!s.net.received.includes(reveal))
      assert.deepEqual(shown,[reveal])
    }
  }
})

test('Собеседование · «Подтянуть» сохраняет адрес по ID и подписывает каждую тему экранным номером',()=>{
  const topic={id:'review',name:'Повторение'}
  const createReview=Function('createQuiz','createLpicUI','courseTitles',
    source('review/interview.js').replace('return function Interview(','return Summary; function Interview(')+'\n'+
    source('review/ui.js').replace('return {Page,rich:','return {Interview,Page,rich:')+'\nreturn createReviewUI')(
    ()=>({}),()=>null,{99:'Терминал'})
  const {Interview}=createReview(react,{number:()=>3},null,{of:()=>topic})
  const deck=[...netCards,...appCards,{lesson:99,options:['Верно']}]
  const links=all(Interview({deck,given:deck.map(()=>null)})).filter(n=>n.type==='a')
  const label=href=>links.find(a=>a.props.href===href)?.children[0]
  assert.equal(links.length,new Set(deck.map(c=>c.lesson)).size)
  for(const [i,l] of lessons.entries())assert.equal(label('#/net/'+l.id),'Урок '+(i+1)+' о сетях')
  assert.equal(label('#/lesson/99'),'Урок 3. Терминал')
  assert.equal(label('#/app/1'),'Урок 1 о своём приложении')
})

const stand=Function('Math',source('studio-stand.js')+'\nreturn createStudioStand()')
for(const [i,issue,tool] of [[0,'port','ports'],[1,'proxy','errors'],[2,'cert','cert']])
  test('Поломки сети · после +60 с ответ v1 не подтверждает сбой '+issue+' на новом сервере',()=>{
    const p=stand({floor:Math.floor,random:()=>(i+.5)/6}),s=p.fresh(5)
    assert.deepEqual(s.issues,['dns',issue])
    p.check(s,'client')
    p.check(s,'dns')
    assert.equal(p.repair(s,'dns',p.faults.dns.correct,['dns','client']),'')
    p.check(s,'client')
    const old=s.observed.client,value=p.faults[issue].correct
    assert.equal(old.path,'old')
    p.tick(s)
    p.check(s,tool)
    for(const pair of [['client',tool],[tool,'client']]){
      assert.match(p.repair(s,issue,value,pair),/старый сервер/)
      assert.equal(s.fixes.length,1)
      assert(!s.done&&s.history.includes(old)&&s.observed[tool])
    }
    p.check(s,'client')
    assert.equal(s.observed.client.path,'new')
    if(issue==='proxy'){
      // Reaching web-02 proves the 502, but not which port serves the application.
      assert.match(p.repair(s,issue,value,[tool,'client']),/приложени/i)
      assert.equal(s.fixes.length,1)
      p.check(s,'app')
      assert.equal(p.repair(s,issue,value,[tool,'app']),'')
      assert.match(s.fixes[1].proof[1].text,/8080.*healthy/)
    }else{
      assert.equal(p.repair(s,issue,value,[tool,'client']),'')
      assert.equal(s.fixes[1].proof[1].path,'new')
    }
    p.check(s,'new')
    assert(!s.done)
    p.check(s,'client')
    assert(s.done&&s.view.mode==='v2')
  })

test('После каждого из 203 действий журнал принятых команд восстанавливается до границы самостоятельного задания',()=>{
  const progress=book()
  let count=0
  for(const l of lessons){
    let s=train.start(l)
    for(const step of l.steps){
      if(step.recall)assert.deepEqual(s.log,[])
      while(!s.won){
        const beat=train.beat(step,s)
        if(beat)s=run(l,s,beat.cmd)
        else{
          const q=train.task(l,s)
          s=train.move(l,s,q.answers?.[0]??(q.answer==='*'?q.options[0][0]:q.answer))
        }
        assert(!s.error,s.error)
        assert(progress.keep(l,s))
        const saved=progress.restore(l)
        for(const key of ['log','net','done','moves','actions','won'])assert.deepEqual(saved[key],s[key],step.title+' · '+key)
        s=saved
        count++
      }
      if(!step.final)s=train.next(l,s)
    }
  }
  assert.equal(count,203)
})

test('6 · после паузы сохранён исходный замер. Очистка истории и старые закладки не создают строки заново',()=>{
  const l=lessons[5],data=new Map(),progress=book(data)
  const reached=run(l,train.start(l),l.steps[0].do[0].cmd)
  const next=train.next(l,reached)
  assert.match(next.log.at(-1).out,/Network is unreachable/)
  assert(progress.keep(l,next))
  const restored=progress.restore(l)
  assert.deepEqual(restored.log,next.log)
  assert(!restored.won&&!restored.done.length)
  const route=run(l,restored,'ip route replace default via 10.0.1.254')
  assert(progress.keep(l,route))
  assert.deepEqual(progress.restore(l).log,route.log)
  const key=progress.key+'.practice.2.'+l.id
  const old={step:route.step,completed:0,actions:route.actions}
  for(const trail of [undefined,[],[{actions:['wrong']}],[{actions:route.actions},{actions:route.actions}]]){
    data.set(key,JSON.stringify({...old,trail,log:[{out:'Ложный ответ'}]}))
    const loaded=progress.restore(l)
    assert.deepEqual(loaded.log,route.log.slice(-1))
    assert.deepEqual(loaded.net,route.net)
    assert(!loaded.won)
  }
  assert.equal(progress.keep(l,run(l,route,'clear')),false)
  const clear=run(l,progress.restore(l),'clear')
  assert(progress.keep(l,clear))
  const empty=progress.restore(l)
  assert.deepEqual(empty.log,[])
  assert.deepEqual(empty.net,route.net)
  const after=train.next(l,run(l,empty,'ping -c 2 -W 1 10.0.2.1'))
  assert(progress.keep(l,after))
  assert.deepEqual(progress.restore(l).log.map(r=>r.cmd),['ping -c 2 -W 1 10.0.2.1'])
})
