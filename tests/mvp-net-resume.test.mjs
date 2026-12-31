// All commands are data for the local course model. No browser or network.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {lessons,place} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {createNetBook,run,seat,netTraining as train} from '../school/net/engine.mjs'
import {explain,layers} from '../school/net/words.mjs'

function memory(){
  const data=new Map()
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)}
}
const step=(l,s,id)=>train.beat(l.steps[s.step],s)?run(l,s,id):train.move(l,s,id)
const read=name=>readFileSync(new URL('../school/net/'+name,import.meta.url),'utf8')
const createUI=Function('netTraining','$x','PlayCommand','PlayTerminal','PlayWindow','PlayFace','requestAnimationFrame','reviewUI',
  read('scenes.js')+'\n'+read('ui.js')+'\nreturn createNetUI')
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.children?[n,...nodes(n.children)]:[]
const text=n=>Array.isArray(n)?n.map(text).join(''):typeof n==='string'?n:text(n?.children||[])
// Keep hook state for each independent instance of the course page.
function page(l,book){
  const hooks=[]
  let cursor
  const react={
    useRef:current=>hooks[cursor++]??={current},useLayoutEffect(){},useEffect(){},
    useState(init){
      const i=cursor++
      if(!(i in hooks))hooks[i]=typeof init==='function'?init():init
      return [hooks[i],next=>{hooks[i]=typeof next==='function'?next(hooks[i]):next}]
    },
    createElement(type,props,...children){
      if(typeof type==='function')return type({...props,children:children.length===1?children[0]:children})
      return {type,props:props||{},children}
    }
  }
  const ui=createUI(train,()=>({id:l.id}),'command','terminal','window','face',()=>{},{AtFinish:()=>null})(
    react,{lessons,place},{run,seat,explain,layers},book,{key:'net',name:'Сети руками',machine:'main'})
  return ()=>{
    cursor=0
    const all=nodes(ui.Page())
    const find=name=>all.find(n=>n.props.className===name)
    const click=label=>{
      const el=all.find(n=>n.type==='button'&&text(n)===label)
      assert(el,label)
      el.props.onClick()
    }
    return {all,find,click,guide:text(find('nx-instruction'))}
  }
}

for(const [n,j,reason] of [[1,7,/чек|шлюз/i],[7,4,/SYN|ACK/],[12,3,/сертификат|Finished|обмен/i]])
  test(n+'.'+j+' · последнее событие тоже требует выбора, ошибка объясняет роль сообщения',()=>{
    const l=lessons[n-1],items=l.steps[j-1].with.lines
    let s=train.start(l,j-1)
    for(let i=0;i<items.length-1;i++)s=train.move(l,s,String(i))
    const task=train.task(l,s),right=String(items.length-1)
    assert.equal(task.answer,right)
    assert(task.options.length>=2)
    const view=page(l,{restore:()=>s})()
    assert.deepEqual(view.all.filter(n=>n.props['data-move']).map(n=>n.props['data-move']),task.options.map(o=>o[0]))
    for(const [id] of task.options){
      if(id===right)continue
      const wrong=train.move(l,s,id)
      assert.match(wrong.error,reason)
      assert.notEqual(wrong.error,task.hint)
      assert.deepEqual(wrong.moves,s.moves)
      assert(!wrong.won)
      const done=train.move(l,wrong,right)
      assert(done.won)
      assert.deepEqual(done.actions,items.map((_,i)=>String(i)))
    }
  })

test('3.2 · краткий вывод по интерфейсу показывает только адрес кассы, выбор другого узла не проходит',()=>{
  const l=lessons[2],s=train.start(l,1)
  assert.match(run(l,s,'ip -br addr').log.at(-1).out,/^lo\s/)
  for(const cmd of ['ip -br addr show veth-kassa','ip -4 -br a show dev veth-kassa','ip netns exec kassa ip -brief addr show veth-kassa']){
    const got=run(l,s,cmd)
    assert(got.won,got.error)
    assert.match(got.log.at(-1).out,/^veth-kassa.*UP.*10\.0\.0\.1\/24$/)
    assert.doesNotMatch(got.log.at(-1).out,/127\.0\.0\.1/)
  }
  for(const dev of ['lo','veth-sklad','veth-Kassa']){
    const bad=run(l,s,'ip -br addr show '+dev)
    assert(bad.error&&!bad.won)
  }
})

test('9.3 · до подсказки видно имя второй записи. Способ чтения остаётся заданием',()=>{
  const l=lessons[8],s=train.start(l,2)
  for(const state of [s,run(l,s,'tcpdump -nr before.pcap')]){
    const view=page(l,{restore:()=>state})()
    assert.match(view.guide,/after\.pcap/)
    assert.doesNotMatch(view.guide,/tcpdump|-tnr/)
    assert(!view.all.some(n=>n.type==='command'))
    assert(!state.won)
    assert(run(l,state,'tcpdump -nr after.pcap').won)
  }
})

test('13.5 · регистр имени при записи в hosts не мешает системному поиску и подключению после возврата',()=>{
  const l=lessons[12],initial=train.start(l,4)
  for(const entry of ['"10.0.2.1 SHOP.LAB"',"'10.0.2.1 ShoP.Lab'",'10.0.2.1 Shop.LAB']){
    const raw='echo '+entry+' >> /etc/hosts',book=createNetBook(lessons,memory())
    const written=run(l,initial,raw)
    assert(written.won,written.error)
    assert.equal(written.net.hosts['shop.lab'],'10.0.2.1')
    assert(book.keep(l,written))
    const back=book.restore(l)
    assert.equal(back.log.at(-1).cmd,raw)
    assert.deepEqual(back.net,written.net)
    const found=run(l,train.next(l,back),'getent hosts Shop.Lab')
    assert.match(found.log.at(-1).out,/10\.0\.2\.1/)
    assert(run(l,found,'nc -v -w3 shop.lab 8080').won)
  }
  for(const bad of ['ECHO "10.0.2.1 SHOP.LAB" >> /etc/hosts','echo "10.0.2.1 SHOP.LAB" >> /etc/Hosts',
    'echo "10.0.2.1 SHOP.LAB" > /etc/hosts','echo "10.0.2.1 SHOP.LAB >> /etc/hosts"',
    'echo "10.0.2.2 SHOP.LAB" >> /etc/hosts','echo "10.0.2.1 SHOP-LAB" >> /etc/hosts']){
    const rejected=run(l,initial,bad)
    assert(rejected.error&&!rejected.won,bad)
    assert.deepEqual(rejected.net,initial.net)
  }
})

test('13 · регистр имени не меняет поиск и подключение. Ключи, пути и названия команд по-прежнему точны',()=>{
  const l=lessons[12],s=train.start(l,5)
  for(const name of ['SHOP.LAB','Shop.LaB']){
    const missing=run(l,train.start(l,1),'getent hosts '+name)
    assert(missing.won&&missing.log.at(-1).bad)
    const found=run(l,s,'getent hosts '+name)
    assert.equal(found.net.resolved,'shop.lab')
    assert.match(found.log.at(-1).out,/10\.0\.2\.1/)
    const connected=run(l,found,'nc -v -w3 '+name+' 8080')
    assert(connected.won&&connected.net.connected===8080)
    assert.equal(connected.log.at(-1).cmd,'nc -v -w3 '+name+' 8080')
    assert.match(run(l,found,'nc -nv -w3 '+name+' 8080').error,/числов/)
    assert(run(l,found,'nc -v -W3 '+name+' 8080').error)
    assert(run(l,s,'Getent hosts '+name).error)
    assert(run(l,s,'getent Hosts '+name).error)
    const final=run(l,train.start(l,6),'ss -lntp')
    const dns=run(l,final,'dig '+name)
    assert.deepEqual(run(l,dns,'ip netns exec kassa getent hosts '+name).done,[0,2,1])
  }
  assert(run(l,train.start(l,4),'echo "10.0.2.1 shop.lab" >> /etc/HOSTS').error)
})

const correct=(l,s)=>{
  const beat=train.beat(l.steps[s.step],s)
  if(beat)return beat.cmd
  const q=train.task(l,s)
  return q.answers?.[0]??(q.answer==='*'?q.options[0][0]:q.answer)
}
function openTabs(l,index=l.steps.length-1){
  const store=memory(),a=createNetBook(lessons,store),b=createNetBook(lessons,store)
  assert(a.save(l.id,index))
  return {a,b,store}
}
for(const [i,l] of lessons.entries())test((i+1)+' · запоздалые подсказка, ошибка и сброс не стирают работу в финале',()=>{
  const {a,b,store}=openTabs(l),older=b.restore(l),second=a.restore(l)
  let state=a.restore(l)
  while(true){
    const next=step(l,state,correct(l,state))
    assert(!next.error,next.error)
    if(next.won)break
    assert(a.keep(l,next))
    state=next
  }
  assert(state.actions.length>0)
  const before=store.getItem(a.key+'.practice.2.'+l.id)
  for(const [tab,late] of [[b,train.help(older)],[b,step(l,older,'ошибка')],[a,train.help(second)],[b,train.reset(l,older)]]){
    assert.equal(tab.keep(l,late),false)
    assert.equal(store.getItem(a.key+'.practice.2.'+l.id),before)
    const saved=tab.restore(l)
    for(const k of ['actions','net','done','moves','step','hint','log','won'])assert.deepEqual(saved[k],state[k])
  }
  const fresh=b.restore(l),next=step(l,fresh,correct(l,fresh))
  assert(next.won&&b.keep(l,next))
  assert.equal(a.keep(l,train.help(state)),false)
  assert(a.restore(l).won)
})

test('Одна подсказка в пустом черновике не блокирует первый ответ из другой вкладки',()=>{
  const l=lessons[0],{a,b}=openTabs(l)
  const first=a.restore(l),hint=train.help(b.restore(l))
  assert(b.keep(l,hint))
  assert.equal(a.restore(l).hint,1)
  assert(a.keep(l,step(l,first,'router')))
  assert.equal(b.keep(l,train.help(hint)),false)
  assert.deepEqual(b.restore(l).moves,['router'])
})

test('Одинаковое число ответов в разных ветках не даёт права подменить гипотезу. Подтверждённый сброс работает',()=>{
  const l=lessons[14],{a,b}=openTabs(l)
  const empty=b.restore(l)
  const path=step(l,a.restore(l),'path'),filter=step(l,empty,'filter')
  assert(a.keep(l,path))
  assert.equal(b.keep(l,filter),false)
  assert.deepEqual(b.restore(l).moves,['path'])
  const previous=b.restore(l)
  const reset=train.reset(l,path)
  assert(a.keep(l,reset))
  assert.deepEqual(a.restore(l).actions,[])
  // Both an old empty snapshot and a longer branch now predate the reset.
  assert.equal(b.keep(l,train.help(empty)),false)
  assert.equal(b.keep(l,step(l,previous,'counter')),false)
  const next=step(l,reset,'filter')
  assert(a.keep(l,next))
  assert.deepEqual(b.restore(l).moves,['filter'])
})

test('Черновик без версии продолжает работу. После смены шага и завершения старое состояние его не возрождает',()=>{
  const l=lessons[6],{a,b,store}=openTabs(l,0)
  store.setItem(a.key+'.practice.2.'+l.id,JSON.stringify({completed:0,step:0,actions:['5']}))
  const s=a.restore(l),late=b.restore(l)
  assert.deepEqual(s.moves,['5'])
  const one=step(l,train.next(l,step(l,s,'3')),'5')
  assert(a.keep(l,one))
  assert.equal(b.keep(l,train.next(l,step(l,late,'7'))),false)
  assert.deepEqual(b.restore(l).net.lost,['5','3'])
  const stale=b.restore(l)
  assert(a.finish(l.id,123))
  assert.equal(b.keep(l,train.help(stale)),false)
  assert.equal(b.restore(l).step,0)
  const again=step(l,b.restore(l),'2')
  assert(b.keep(l,again))
  assert.deepEqual(a.restore(l).moves,['2'])
  assert.equal(a.read().done[l.id],123)
})

test('UI · при конфликте показываются сохранённый результат и причина. Продолжение работает без перезагрузки',()=>{
  const l=lessons[0],{a,b}=openTabs(l),render=page(l,b)
  const old=render()
  const ready=step(l,step(l,a.restore(l),'router'),'out')
  assert(a.keep(l,ready))
  old.click('Подсказка')
  const latest=render()
  assert.match(text(latest.all.find(n=>n.props.role==='alert')),/другой вкладке/i)
  assert.deepEqual(b.restore(l).moves,['router','out'])
  latest.click('Отправить чек')
  const checked=render()
  assert(checked.find('sc-go')&&!checked.all.some(n=>n.props.role==='alert'))
  checked.click('Завершить урок')
  const completed=a.read().done[l.id]
  assert(completed)
  render().click('Пройти ещё раз')
  assert.equal(render().find('sc nx').props['data-step'],0)
  render().click('Найти shop.lab в DNS')
  assert.deepEqual(a.restore(l).moves,['dns'])
  assert.equal(a.read().done[l.id],completed)
})

test('UI · устаревшая кнопка завершения не стирает свежий черновик после сброса',()=>{
  const l=lessons[0],{a,b}=openTabs(l),first=a.restore(l)
  const won=['router','out','send'].reduce((s,id)=>step(l,s,id),first)
  assert(a.keep(l,won))
  const render=page(l,b),old=render()
  const reset=train.reset(l,won)
  assert(a.keep(l,reset))
  assert(a.keep(l,step(l,reset,'router')))
  old.click('Завершить урок')
  assert.equal(b.count(),0)
  assert.deepEqual(b.restore(l).moves,['router'])
  assert.match(text(render().all.find(n=>n.props.role==='alert')),/другой вкладке/i)
})

test('Общая книга · вкладки приложения сохраняют дальний шаг и первый зачёт, оба курса независимы',()=>{
  const store=memory(),key='cyborg.linux.app.v1'
  const a=createNetBook(apps,store,key),b=createNetBook(apps,store,key),network=createNetBook(lessons,store)
  const l=lessons[0]
  assert(network.keep(l,step(l,network.restore(l),'dns')))
  store.setItem(key,JSON.stringify({steps:{1:3},done:{2:111},last:1}))
  assert.deepEqual(a.read(),{steps:{1:3},done:{2:111},last:1})
  assert(a.save(1,5)&&b.save(1,2))
  assert.equal(b.read().steps[1],5)
  assert(b.finish(1,222)&&a.save(1,4)&&a.finish(1,333))
  assert.deepEqual(a.read(),{steps:{},done:{1:222,2:111},last:1})
  assert.equal(store.getItem(key+'.practice.2.1'),null)
  assert.deepEqual(network.restore(l).moves,['dns'])
  assert.equal(network.count(),0)
})

test('Отказ чтения хранилища не выглядит конфликтом и не заставляет забыть ответ в открытом уроке',()=>{
  const l=lessons[0],{a,store}=openTabs(l)
  const first=train.move(l,a.restore(l),'router')
  assert(a.keep(l,first))
  const redraw=page(l,a),before=redraw(),read=store.getItem
  store.getItem=()=>{throw Error('Storage disabled')}
  before.click('Подсказка')
  const after=redraw(),warning=text(after.all.find(n=>n.props.role==='alert'))
  assert.match(warning,/не удалось сохранить/)
  assert.doesNotMatch(warning,/другой вкладке/)
  assert.equal(after.find('sc nx').props['data-actions'],1)
  store.getItem=read
  after.click('Подключить кабель от роутера к заказам')
  assert.deepEqual(a.restore(l).moves,['router','out'])
})

test('Временный отказ записи длинного черновика не блокирует следующую команду после перехода',()=>{
  const l=lessons[2],{a,store}=openTabs(l,0)
  const first=run(l,a.restore(l),'hostname')
  assert(a.keep(l,first))
  const write=store.setItem,next=train.next(l,first)
  store.setItem=(key,value)=>{
    if(key.includes('.practice.'))throw Error('Quota')
    write(key,value)
  }
  assert.equal(a.keep(l,next),false)
  store.setItem=write
  const checked=run(l,next,'ip -br addr show veth-kassa')
  assert(a.keep(l,checked))
  assert.deepEqual(a.restore(l).log,checked.log)
})

test('Повтор после зачёта не возвращается к версии предыдущей попытки с той же отметкой',()=>{
  const l=lessons[0],{a,b}=openTabs(l,0)
  assert(a.finish(l.id,100))
  const old=a.restore(l)
  assert(b.keep(l,train.move(l,b.restore(l),'dns')))
  assert(b.finish(l.id,200))
  assert.equal(a.keep(l,train.move(l,old,'dns')),false)
  assert.equal(a.read().done[l.id],100)
  assert.deepEqual(a.restore(l).actions,[])
})
