// Only local render functions and synthetic data, including old v1 drafts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons,place} from '../school/net/lessons.mjs'
import {run,seat,createNetBook,netTraining as train} from '../school/net/engine.mjs'
import {explain,layers} from '../school/net/words.mjs'

const read=file=>readFileSync(new URL('../school/net/'+file,import.meta.url),'utf8')
const createUI=new Function('netTraining','PlayFace','PlayCommand','PlayWindow','PlayTerminal',
  read('scenes.js')+'\n'+read('ui.js').replace('return {Page,Before,','return {NetworkLesson,Page,Before,')+
  '\nreturn createNetUI')(train,()=>null,({children})=>({type:'cmd',children}),({children})=>children,
    ({log})=>({type:'log',children:log.map(l=>l.cmd+'\n'+l.out)}))
const react={
  useState:value=>[typeof value==='function'?value():value],useRef:current=>({current}),useLayoutEffect(){},useEffect(){},
  createElement(type,props,...children){
    if(typeof type==='function')return type({...props,children:children.length===1?children[0]:children})
    return {type,props,children}
  }
}
const text=n=>Array.isArray(n)?n.map(text).join(''):typeof n==='object'?text(n?.children):typeof n==='string'?n:''
const all=n=>Array.isArray(n)?n.flatMap(all):n&&typeof n==='object'?[n,...all(n.children)]:[]
function inspect(l,s){
  const ui=createUI(react,{lessons,place},{run,seat,explain,layers},{restore:()=>s},{name:'Сети руками'})
  const nodes=all(ui.NetworkLesson({lesson:l}))
  const group=c=>nodes.find(n=>n.props?.className===c)
  return {nodes,group,guide:text(group('nx-instruction')),board:text(group('nx-board')),log:text(nodes.find(n=>n.type==='log')),
    line:text(nodes.find(n=>n.type==='cmd')),parts:all(group('sc-parts')).filter(n=>n.type==='dt').map(text)}
}
function restore(l,step,actions){
  const mem=new Map(),book=createNetBook(lessons,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)})
  mem.set(book.key,JSON.stringify({steps:{[l.id]:step},last:l.id}))
  mem.set(book.key+'.practice.2.'+l.id,JSON.stringify({completed:0,step,actions}))
  const s=book.restore(l)
  assert.equal(s.step,step)
  assert.deepEqual(s.actions,actions)
  return s
}

test('2 · семь задач о кассе, три разных положения ответа, лестница не нажимается до самостоятельных заявок',()=>{
  const l=lessons[1],slots=[]
  for(let i=0;i<7;i++){
    const s=train.start(l,i),q=train.task(l,s),ui=inspect(l,s),key=String(i+1)
    assert.equal(q.options.length,3)
    assert.equal(q.answer,key)
    assert.equal(new Set(q.options.map(([,label])=>label)).size,3)
    assert(!all(ui.group('nx-ladder')).some(node=>node.type==='button'))
    const buttons=all(ui.group('nx-choices')).filter(n=>n.type==='button')
    assert.deepEqual(buttons.map(n=>n.props['data-move']),q.options.map(([id])=>id))
    slots.push(buttons.findIndex(n=>n.props['data-move']===key))
    for(const [id,label,why] of q.options){
      assert(!layers.some(([name])=>name===label))
      if(id===key)continue
      const wrong=train.move(l,s,id)
      assert(why&&wrong.error===why&&!wrong.actions.length)
      assert(train.move(l,wrong,key).won)
    }
    assert(restore(l,i,[key]).won)
  }
  assert.deepEqual([...new Set(slots)].sort(),[0,1,2])
  assert(slots.every((v,i)=>!i||i===1||v!==slots[i-1]||v!==slots[i-2]))
  const ticket=train.move(l,train.start(l,8),'signal')
  assert.equal(all(inspect(l,ticket).group('nx-ladder')).filter(n=>n.type==='button').length,7)
})

test('9 · одно правило состоит из трёх объяснённых частей, в филиале строка появляется только после помощи',()=>{
  const l=lessons[8]
  for(const [i,prior] of [[1,[]],[5,['iptables -t nat -S POSTROUTING']]]){
    const step=l.steps[i],s=restore(l,i,prior),source=i===1?'10.0.1.0/24':'10.0.3.0/24'
    const cmd=train.beat(step,s).cmd
    const visible=i===1?s:train.help(train.help(s))
    if(i===5)for(const quiet of [s,train.help(s)]){
      const initial=inspect(l,quiet)
      assert.equal(initial.line,'')
      assert(!initial.parts.length&&!initial.guide.includes(cmd))
      assert(initial.guide.includes(source)&&initial.guide.includes('vr-site'))
    }
    const ui=inspect(l,visible)
    assert.equal(ui.line,cmd)
    assert.equal(ui.parts.length,3)
    assert.equal(ui.parts.join(' '),cmd)
    assert.deepEqual(ui.parts.slice(1),['-s '+source+' -o vr-site','-j MASQUERADE'])
    const alternate=cmd.replace('-s '+source+' -o vr-site','-o vr-site -s '+source)
    const next=run(l,s,alternate)
    assert.equal(next.net.nat,source)
    assert.deepEqual(restore(l,i,[...prior,alternate]).net,next.net)
    const after=inspect(l,next)
    assert(!after.guide.includes(cmd))
    assert.match(after.guide,i===1?/сверь|проверь/i:/new\.pcap/)
  }
})

test('13 · обе последовательности поиска ведут к отдельным выводам с нужными свидетельствами',()=>{
  const l=lessons[12],ss='ss -tlnp',dig='dig shop.lab',get='getent hosts shop.lab'
  const view=actions=>inspect(l,restore(l,6,actions))
  assert.doesNotMatch(view([]).guide,/DNS|shop\.lab/)
  for(const [a,b] of [[dig,get],[get,dig]]){
    const one=view([ss,a])
    assert.match(one.guide,/касс/)
    assert.doesNotMatch(one.board,/До обновления/)
    assert.match(one.board,a===dig?/NXDOMAIN/:/10\.0\.2\.1/)
    const all=[ss,a,b],first=view(all)
    assert.match(first.guide,/Вывод 1 из 2/)
    assert.match(first.board,/До обновления.*8080.*После/)
    assert.match(first.log,/LISTEN/)
    assert.doesNotMatch(first.board+first.log+first.guide,/NXDOMAIN|shop\.lab|dig |getent /)
    const partial=restore(l,6,[...all,'8080']),second=inspect(l,partial)
    assert(!partial.won)
    assert.match(second.guide,/Вывод 2 из 2/)
    assert.match(second.board,/getent.*10\.0\.2\.1.*dig.*NXDOMAIN/)
    assert.match(second.log,/shop\.lab/)
    assert.doesNotMatch(second.board+second.log,/LISTEN|До обновления|9090/)
    const wrong=train.move(l,partial,'dns')
    assert(wrong.error&&!wrong.won&&wrong.net.missing===8080)
    assert(train.move(l,wrong,'file').won)
    assert(restore(l,6,[...all,'8080','file']).won)
  }
})

test('13 · если по спискам нельзя назвать ровно один пропавший порт, вопрос с единственным вариантом не открывается',()=>{
  const l=lessons[12],prior=restore(l,6,['ss -tlnp','getent hosts shop.lab'])
  for(const listeners of [[5555,8080,9090],[5555]]){
    const seen=run(l,{...prior,net:{...prior.net,listeners}},'dig shop.lab')
    assert.match(seen.error||'',/слушател|порт/i)
    assert(!seen.won&&train.beat(l.steps[6],seen))
  }
})
