// Only course data in the Node VM. No browser, sockets or host commands.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {freeNetModule} from '../school/net/free.mjs'
import {lessons,place} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {createNetBook,run,netTraining} from '../school/net/engine.mjs'
import {explain} from '../school/net/words.mjs'

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const source=freeNetModule(file)
const route={}
const free=runInNewContext(source+'\n;({netLessons,appLessons,appWords,labStart,labStop,shopSetup,shopRoads,place,run,begin,advance,seat,explain,explainer,layers,createNetBook,netTraining,createNetUI})',
  {$x:()=>route,strictUI:{Frame:'frame',scene:id=>'scene'+id,Top:({href,go})=>({type:'a',props:{href},children:[go]})},URLSearchParams,PlayCommand:'cmd',PlayTerminal:'terminal',PlayWindow:'window',PlayFace:'face',reviewUI:{AtFinish:'review'}})
const plain=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==='function'?String(v):v))
const network='cyborg.linux.net.v1',application='cyborg.linux.app.v1'
function memory(){
  const data=new Map()
  return {data,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
}

test('В бесплатном JS есть три урока и только метаданные остальных сетей и приложения',()=>{
  assert.deepEqual(plain(free.netLessons.filter(l=>!l.locked)),plain(lessons.slice(0,3)))
  assert.deepEqual(plain(free.appWords),[])
  assert.equal(free.shopSetup+free.shopRoads,'')
  const metadata=({id,title,minutes,steps})=>({id,title,minutes,stepCount:steps.length,locked:true})
  assert.deepEqual(plain(free.netLessons.slice(3)),lessons.slice(3).map(metadata))
  assert.deepEqual(plain(free.appLessons),apps.map(metadata))
  for(const l of lessons)assert.equal(free.place(l.id),place(l.id))
  // Include explanations inside choices and homework, not just lesson bodies.
  const strings=data=>{
    const text=new Set()
    JSON.stringify(data,(_,v)=>{
      if(typeof v==='string'&&v.length>=12)text.add(v)
      return v
    })
    return text
  }
  const closed=[...lessons.slice(3),...apps]
  const allowed=strings([...lessons.slice(0,3),...closed.map(l=>l.title)])
  for(const s of strings(closed)){
    if(allowed.has(s))continue
    const encoded=JSON.stringify(s).slice(1,-1).replaceAll('<','\\u003c')
    assert(!source.includes(s)&&!source.includes(encoded),'Закрытая строка в JS · '+s.slice(0,24))
  }
  assert.doesNotMatch(source,/postrouting|iptables|tcpdump|nc -v|PAY_KEY|HTTPServer|journalctl|systemctl|shopResolver|before\.pcap|\/etc\/orders|<\/script/i)
})

test('Все 24 шага проходят с исходными вопросами, терминалом, самопроверками и восстановлением',()=>{
  const store=memory(),book=free.createNetBook(free.netLessons,store),training=free.netTraining
  let count=0
  for(const lesson of free.netLessons.slice(0,3)){
    const full=lessons.find(l=>l.id===lesson.id)
    let s=book.restore(lesson),ref=netTraining.start(full)
    for(const [i,step] of full.steps.entries()){
      assert.equal(s.step,i)
      for(const beat of step.do||[]){
        assert.deepEqual(plain(free.explain(beat.cmd)),plain(explain(beat.cmd)))
        s=free.run(lesson,s,beat.cmd)
        ref=run(full,ref,beat.cmd)
        assert.deepEqual(plain(s),plain(ref))
      }
      while(!ref.won){
        const q=netTraining.task(full,ref)
        assert.deepEqual(plain(training.task(lesson,s)),plain(q))
        const action=q.answer
        s=training.move(lesson,s,action)
        ref=netTraining.move(full,ref,action)
        assert(!ref.error&&ref.actions.length<16,step.title)
        assert.deepEqual(plain(s),plain(ref))
      }
      assert.equal(s.won,true)
      count++
      assert(book.keep(lesson,s))
      s=book.restore(lesson)
      assert(s.won,step.title)
      if(step.final){
        assert(lesson.steps[i].check(s.net))
        assert(book.commit(lesson,s,true).saved)
      }else{
        s=training.next(lesson,s)
        ref=netTraining.next(full,ref)
      }
    }
  }
  assert.equal(count,24)
  assert.equal(book.count(),3)
  assert.equal(createNetBook(lessons,store).next(),4)
})

test('Ошибки не приносят зачёт. Оба порядка измерений и альтернативные написания остаются рабочими',()=>{
  const lesson=free.netLessons[2],start=i=>free.netTraining.start(lesson,i)
  for(const cmd of ['ip -br addr show veth-kassa','ip -4 -br a show dev veth-kassa','ip netns exec kassa ip -brief addr show veth-kassa']){
    assert(free.run(lesson,start(1),cmd).won)
  }
  for(const [i,cmd] of [[1,'ip -br addr show veth-sklad'],[2,'pong -c 3 10.0.0.2'],[2,'ping -c 21 10.0.0.2'],[6,'ping -c 2 10.0.0.2']]){
    const s=free.run(lesson,start(i),cmd)
    assert(s.error&&!s.won)
    assert.equal(s.error,run(lessons[2],netTraining.start(lessons[2],i),cmd).error)
  }
  let s=start(6)
  for(const end of [3,2])s=free.run(lesson,s,'ping -c5 10.0.0.'+end)
  assert(!s.won)
  assert(!free.netTraining.move(lesson,s,'10.0.0.2').won)
  assert(free.netTraining.move(lesson,s,'10.0.0.3').won)
})

test('Полная → бесплатная → полная. Не теряются шаги, зачёты и черновики закрытых тем',()=>{
  const store=memory(),full=createNetBook(lessons,store),app=createNetBook(apps,store,application)
  const book=free.createNetBook(free.netLessons,store),locked=free.createNetBook(free.appLessons,store,application)
  for(const [list,original,preview] of [[lessons.slice(3),full,book],[apps,app,locked]]){
    for(const l of list){
      assert(original.save(l.id,l.steps.length-1))
      store.setItem(original.key+(l.network?'.practice.2.':'.resume.1.')+l.id,JSON.stringify({step:1,actions:['sample']}))
    }
    assert.deepEqual(plain(preview.read()),original.read())
  }
  const snapshots=new Map(store.data)
  assert(book.save(2,2))
  for(const l of lessons.slice(3))assert.equal(full.read().steps[l.id],l.steps.length-1)
  for(const [key,value] of snapshots)if(key!==network)assert.equal(store.getItem(key),value)
  for(const [list,original,preview] of [[free.netLessons.slice(3),full,book],[free.appLessons,app,locked]]){
    for(const l of list){
      assert.equal(preview.save(l.id,2),false)
      assert.equal(preview.finish(l.id),false)
      assert.equal(preview.commit(l,{}).saved,false)
      assert(original.finish(l.id,6000+l.id))
    }
    assert.deepEqual(plain(preview.read()),original.read())
  }
  assert(book.save(1,1))
  assert.equal(full.count(),12)
  assert.equal(app.count(),3)
  assert.equal(full.read().steps[2],2)
  assert.equal(app.read().done[2],6002)
  assert.equal(full.read().done[12],6012)
})

test('Устаревшие закладки сетей не меняются при сохранении шага из бесплатного модуля',()=>{
  const store=memory(),steps={12:8,13:6,14:7,15:10}
  store.setItem(network,JSON.stringify({steps,done:{4:500},last:12}))
  const book=free.createNetBook(free.netLessons,store)
  assert.equal(book.next(),1)
  assert(book.save(3,2))
  assert.deepEqual(JSON.parse(store.getItem(network)),{steps:{...steps,3:2},done:{4:500},last:3})
  assert.deepEqual(createNetBook(lessons,store).read().steps,{3:2,12:5,13:5,14:5,15:4})
})

test('Открытая вкладка не возвращает старый черновик и не теряет запись из полной версии',()=>{
  const store=memory(),a=free.createNetBook(free.netLessons,store),b=createNetBook(lessons,store)
  const lesson=free.netLessons[2],stale=a.restore(lesson)
  const current=b.restore(lessons[2])
  assert(b.keep(lessons[2],run(lessons[2],current,'hostname')))
  assert(b.save(11,7))
  assert(a.commit(lesson,free.netTraining.help(stale)).conflict)
  const restored=a.restore(lesson)
  assert(restored.won)
  assert(a.keep(lesson,free.netTraining.next(lesson,restored)))
  assert.equal(b.read().steps[11],7)
  assert.equal(b.read().steps[3],1)
})

function renderCourse(lesson,store,Locked){
  const app=lesson==='app',rows=app?free.appLessons:free.netLessons
  const hooks=[]
  let cursor
  const react={
    Fragment:'fragment',useEffect(){},useLayoutEffect(){},useRef:current=>({current}),
    useState(initial){
      const i=cursor++
      if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial
      return [hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value}]
    },
    createElement(type,props,...children){
      if(typeof type==='function')return type({...props,children:children.length===1?children[0]:children})
      return {type,props:props||{},children}
    }
  }
  const book=free.createNetBook(rows,store,app?application:network)
  const ui=free.createNetUI(react,{lessons:rows,place:app?id=>id:free.place},free,book,
    {key:lesson,root:'#/'+lesson,list:app?'#/dev':'#/net',name:'Курс',Locked,beyond:['#networks','Дальше']})
  const nodes=tree=>Array.isArray(tree)?tree.flatMap(nodes):tree?.children?[tree,...nodes(tree.children)]:[]
  const draw=id=>{
    cursor=0
    route.id=id
    return nodes(ui.Page())
  }
  return {draw,ui,book,nodes}
}

test('В VM доступны все экраны первых трёх уроков, повторение и переходы после зачёта',()=>{
  const store=memory()
  for(const l of free.netLessons.slice(0,3)){
    const {draw,book}=renderCourse('net',store)
    const training=free.netTraining
    for(let i=0;i<100&&!book.read().done[l.id];i++){
      const tree=draw(l.id),s=book.restore(l)
      const beat=training.beat(l.steps[s.step],s)
      if(s.won){
        tree.find(n=>n.props.className==='sc-go').props.onClick()
      }else if(beat){
        tree.find(n=>n.type==='terminal').props.run(beat.cmd)
      }else{
        const answer=training.task(l,s).answer
        const button=tree.find(n=>n.props['data-move']===answer)
        assert(button,l.title+' · '+s.step+' · '+answer)
        button.props.onClick()
      }
    }
    assert(book.read().done[l.id])
    const finish=draw(l.id)
    assert(finish.some(n=>n.type==='review'))
    assert(finish.some(n=>n.props.className==='nx-home'))
    assert.equal(finish.find(n=>n.props.className==='tr-go').props.href,'#/net/'+(l.id+1))
  }
})

test('Каталог и закрытые прямые ссылки сетей и приложения не меняют прогресс',()=>{
  const store=memory(),calls=[]
  for(const [section,list] of [['net',free.netLessons],['app',free.appLessons]]){
    const {draw,ui,nodes}=renderCourse(section,store,({id,section,number})=>calls.push([section,id,number]))
    assert.equal(nodes(ui.Rows()).filter(n=>n.type==='a').length,list.length)
    if(section==='net'){
      assert(draw().some(n=>n.props.href==='#/net/1'))
      assert(ui.Before({chapter:4}))
      for(const chapter of [6,7,15])assert.equal(ui.Before({chapter}),null)
    }
    const fallback=renderCourse(section,store)
    for(const l of list.filter(l=>l.locked)){
      draw(l.id)
      assert.deepEqual(calls.at(-1),[section,l.id,list.indexOf(l)+1])
      assert(fallback.draw(l.id).some(n=>n.props.href===(section==='net'?'#/net':'#/dev')))
    }
  }
  assert.equal(calls.length,15)
  assert.equal(store.data.size,0)
})

test('Сборка модуля прерывается при нераспознанной границе симулятора',()=>{
  assert.throws(()=>freeNetModule(name=>file(name).replace('function connect(','function newConnect(')),/model.mjs/)
})
