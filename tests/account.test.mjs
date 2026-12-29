import test from 'node:test'
import assert from 'node:assert/strict'
import {createAccount} from '../school/account.mjs'
import {createBackup} from '../school/backup.mjs'
import {combine} from '../server/accounts.mjs'
import {chapters} from '../school/path.mjs'

const order=chapters.flatMap(c=>c.ids),path='cyborg.linux.path.v1',display='cyborg.linux.display.v1'
// Сервер понарошку, объединяет теми же правилами, что настоящий.
function cloud(){
  const c={data:null,version:0,down:false,puts:0,open:new Set()}
  c.reply=(who,url,{method,body})=>{
    if(c.down)throw Error('offline')
    const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}})
    const at=method+' '+url
    if(at==='GET /api/me')return json(200,c.open.has(who)?{in:true,version:c.version,changed:1}:{in:false})
    if(!c.open.has(who))return json(401,{})
    if(at==='GET /api/progress')return json(200,{version:c.version,changed:1,progress:c.data})
    if(at==='PUT /api/progress'){c.puts++;const next=combine(c.data,JSON.parse(body).progress);if(!c.data||JSON.stringify(JSON.parse(next).data)!==JSON.stringify(JSON.parse(c.data).data)){c.data=next;c.version++}return json(200,{version:c.version,changed:2,progress:c.data})}
    if(at==='POST /api/logout')c.open.delete(who)
    if(at==='POST /api/forget'){c.open.clear();c.data=null;c.version=0}
    return json(200,{})
  }
  return c
}
function device(c,lessons=[],name){
  const map=new Map(),store={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,String(v))},removeItem:k=>{map.delete(k)}}
  const me={applied:0,restarts:0,calls:0,store}
  me.learn=(...ids)=>{const p=JSON.parse(store.getItem(path)||'{"history":[],"steps":{},"choices":{}}');for(const id of ids)p.history.push({id,time:id*1000});store.setItem(path,JSON.stringify({...p,last:ids.at(-1)}))}
  me.done=()=>(JSON.parse(store.getItem(path)||'{}').history||[]).map(e=>e.id).sort((a,b)=>a-b)
  if(lessons.length)me.learn(...lessons)
  if(name)store.setItem(display,JSON.stringify({name,hints:true}))
  const win={localStorage:store,document:{visibilityState:'visible',addEventListener(){},removeEventListener(){}},setInterval:()=>1,clearInterval(){},fetch:async(url,o)=>{me.calls++;return c.reply(me,url,o)}}
  me.load=()=>{me.account=createAccount(win,createBackup(store,order),{normalize:n=>typeof n==='string'?n.trim():'',erase:()=>map.clear(),apply:()=>{me.applied++},restart:()=>{me.restarts++}})}
  me.load();me.login=()=>{c.open.add(me);me.load();return me.account.open(true)}
  return me
}

test('без аккаунта сайт не делает ни одного запроса',async()=>{
  const c=cloud(),me=device(c,[1,2]);await me.account.open()
  assert.deepEqual([me.calls,me.account.get().now],[0,'off'])
  assert.equal((await me.account.open(true)).now,'out')
})
test('если сервера аккаунтов нет, вход не предлагается, а прогресс на месте',async()=>{
  const c=cloud(),me=device(c,[1]);c.down=true
  assert.equal((await me.account.open(true)).now,'off');assert.deepEqual(me.done(),[1])
})
test('первый вход уносит прогресс в аккаунт, второе устройство его получает',async()=>{
  const c=cloud(),home=device(c,[1,2],'Марат'),phone=device(c)
  assert.equal((await home.login()).now,'in');assert.equal((await phone.login()).now,'in')
  assert.deepEqual(phone.done(),[1,2]);assert.equal(phone.applied,1)
  phone.learn(3);await phone.account.exchange();await home.account.look();assert.deepEqual(home.done(),[1,2,3])
  // Ничего не изменилось: лишних отправок нет.
  const before=c.puts;await home.account.exchange();await home.account.look();assert.equal(c.puts,before)
})
test('чужой прогресс на общем компьютере не смешивается без вопроса',async()=>{
  for(const mine of [true,false]){
    const c=cloud(),own=device(c,[1,2,3],'Марат');await own.login()
    const shared=device(c,[4,11],'Амина'),state=await shared.login()
    assert.deepEqual([state.now,state.names,state.here.lessons,state.account.lessons],['ask',{account:'Марат',here:'Амина'},2,3])
    assert.equal(c.version,1)
    await shared.account.settle(mine)
    // «Не мой» открывает страницу заново: в памяти старой остался чужой ученик.
    if(!mine){assert.deepEqual([shared.restarts,shared.done()],[1,[]]);shared.load();await shared.account.open()}
    assert.deepEqual(shared.done(),mine?[1,2,3,4,11]:[1,2,3]);assert.equal(shared.account.get().now,'in')
  }
})
test('без связи прогресс ждёт в браузере и уходит позже',async()=>{
  const c=cloud(),me=device(c,[1]);await me.login();c.down=true
  me.learn(2);await me.account.exchange();assert.equal(me.account.get().now,'late');assert.equal(await me.account.leave(),false);assert.deepEqual(me.done(),[1,2])
  me.load();assert.equal((await me.account.open()).now,'late')
  c.down=false;await me.account.look();assert.equal(me.account.get().now,'in');assert.deepEqual(JSON.parse(c.data).data[path].history.length,2)
})
test('выход сначала сохраняет, потом стирает; закрытый вход прогресс не трогает',async()=>{
  const c=cloud(),me=device(c,[1]);await me.login();me.learn(2)
  assert.equal(await me.account.leave(),true);assert.deepEqual(me.done(),[]);assert.equal(JSON.parse(c.data).data[path].history.length,2)
  await me.login();assert.deepEqual(me.done(),[1,2])
  c.open.delete(me);me.learn(3);await me.account.exchange()
  assert.deepEqual([me.account.get(),me.done()],[{now:'out',lost:true},[1,2,3]])
})
test('удаление аккаунта оставляет прогресс в браузере',async()=>{
  const c=cloud(),me=device(c,[1,2]);await me.login();assert.equal(await me.account.forget(),true)
  assert.deepEqual([c.data,me.done(),me.account.get().now],[null,[1,2],'out'])
})
