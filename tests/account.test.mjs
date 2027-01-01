import test from 'node:test'
import assert from 'node:assert/strict'
import {createAccount} from '../school/account.mjs'
import {createBackup} from '../school/backup.mjs'
import {combine} from '../server/accounts.mjs'
import {chapters} from '../school/path.mjs'

const order=chapters.flatMap(c=>c.ids),path='cyborg.linux.path.v1',display='cyborg.linux.display.v1'
// Сервер понарошку, объединяет теми же правилами, что настоящий.
function cloud(){
  const c={profile:"first",data:null,version:0,down:false,puts:0,open:new Set()}
  c.reply=(who,url,{method,body,headers})=>{
    if(c.down)throw Error('offline')
    const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}})
    const at=method+' '+url
    if(at==='GET /api/me')return json(200,c.open.has(who)?{in:true,profile:c.profile,version:c.version,changed:1}:{in:false})
    if(!c.open.has(who))return json(401,{})
    if(headers['X-Profile']!==c.profile)return json(409,{})
    if(at==='GET /api/progress')return json(200,{version:c.version,changed:1,progress:c.data})
    if(at==='PUT /api/progress'){
      const {progress,baseVersion}=JSON.parse(body)
      c.puts++
      const next=combine(c.data,progress,baseVersion===c.version)
      if(!c.data||JSON.stringify(JSON.parse(next).data)!==JSON.stringify(JSON.parse(c.data).data)){c.data=next;c.version++}
      return json(200,{version:c.version,changed:2,progress:c.data})
    }
    if(at==='POST /api/logout')c.open.delete(who)
    if(at==='POST /api/logout-everywhere')c.open.clear()
    if(at==='POST /api/forget'){c.open.clear();c.data=null;c.version=0}
    return json(200,{ok:true})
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
  const session=new Map()
  const win={localStorage:store,sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},
    document:{visibilityState:'visible',addEventListener(){},removeEventListener(){}},
    setInterval(fn,ms){me.tick=fn;me.interval=ms;return 1},clearInterval(){me.tick=null},
    fetch:async(url,o)=>{me.calls++;return c.reply(me,url,o)}}
  me.session=win.sessionStorage
  me.block=()=>{for(const key of ['localStorage','sessionStorage'])Object.defineProperty(win,key,{get(){throw new DOMException('disabled','SecurityError')}})}
  me.load=()=>{me.account=createAccount(win,createBackup(store,order),{normalize:n=>typeof n==='string'?n.trim():'',erase:()=>{map.clear();session.clear()},apply:()=>{me.applied++},restart:()=>{me.restarts++}})}
  me.load();me.login=()=>{c.open.add(me);me.load();return me.account.open(true)}
  return me
}

test('запрет обоих хранилищ оставляет выход, без переноса, выгрузки и доступа к заказам',async()=>{
  const c=cloud(),me=device(c,[3])
  me.block()
  assert.equal((await me.login()).now,'limited')
  assert.equal(me.account.profile(),'')
  assert.equal(await me.account.exchange(true),false)
  assert.equal(await me.account.exportProgress(),'')
  assert.equal(await me.account.forget(),false)
  me.load()
  assert.equal((await me.account.open()).now,'limited')
  c.down=true
  assert.equal(await me.account.leave(),false)
  assert.equal(me.account.get().now,'limited')
  c.down=false
  assert.equal(await me.account.leave(),true)
  assert.equal(c.open.size,0)
  assert.equal(c.puts,0)
  assert.equal(me.account.get().now,'out')
  assert.deepEqual(me.done(),[3])
})
test('при отказе записи в хранилище можно завершить все сеансы без повторной записи',async()=>{
  const c=cloud(),me=device(c),other=device(c)
  await other.login()
  const before=c.puts
  me.store.setItem=()=>{throw new DOMException('full','QuotaExceededError')}
  assert.equal((await me.login()).now,'limited')
  assert.equal(await me.account.leave(false,true),true)
  assert.equal(c.open.size,0)
  assert.equal(c.puts,before)
})

test('В файл профиля попадает подтверждённая история обоих устройств без отложенной истории гостя',async()=>{
  const c=cloud(),a=device(c,[1,2]),b=device(c,[11,12])
  await a.login()
  await a.account.settle(true)
  await b.login()
  await b.account.settle(false)
  b.load()
  assert.equal((await b.account.open()).now,'in')
  b.learn(3)
  await b.account.exchange()
  a.learn(4)
  const result=await a.account.exportProgress()
  assert.deepEqual(JSON.parse(result).data[path].history.map(h=>h.id).sort(),[1,2,3,4])
  assert.doesNotMatch(result,/account\.paused|X-Profile/)
  const other=await b.account.exportProgress()
  assert.deepEqual(JSON.parse(other).data[path].history.map(h=>h.id).sort(),[1,2,3,4])
  await b.account.leave()
  assert.equal(await b.account.exportProgress(),'')
})
test('Экспорт прекращается при смене владельца, потере связи или отзыве сеанса',async()=>{
  for(const kind of ['local','changed','offline','expired','tab']){
    const c=cloud(),a=device(c)
    await a.login()
    a.learn(1)
    await a.account.exchange()
    if(kind==='local')a.store.removeItem('cyborg.account.v1')
    if(kind==='changed')c.profile='another'
    if(kind==='offline')c.down=true
    if(kind==='expired')c.open.clear()
    const saved=a.account.exportProgress()
    if(kind==='tab')a.store.setItem('cyborg.account.v1',JSON.stringify({profile:'another'}))
    assert.equal(await saved,'',kind)
  }
})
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
  assert.equal((await home.login()).now,'ask');assert.equal(c.puts,0)
  await home.account.settle(true);assert.equal(home.account.get().now,'in');assert.equal((await phone.login()).now,'in')
  assert.deepEqual(phone.done(),[1,2]);assert.equal(phone.applied,1)
  phone.learn(3);await phone.account.exchange();await home.account.look();assert.deepEqual(home.done(),[1,2,3])
  // Ничего не изменилось: лишних отправок нет.
  const before=c.puts;await home.account.exchange();await home.account.look();assert.equal(c.puts,before)
})
test('чужой прогресс на общем компьютере не смешивается без вопроса',async()=>{
  for(const mine of [true,false]){
    const c=cloud(),own=device(c,[1,2,3],'Марат');await own.login();await own.account.settle(true)
    const shared=device(c,[4,11],'Амина'),state=await shared.login()
    assert.deepEqual([state.now,state.names,state.here.lessons,state.account.lessons],['ask',{account:'Марат',here:'Амина'},2,3])
    assert.equal(c.version,1)
    await shared.account.settle(mine)
    // «Не переносить» открывает страницу заново: в памяти старой остался чужой ученик.
    if(!mine){assert.deepEqual([shared.restarts,shared.done()],[1,[]]);shared.load();await shared.account.open()}
    assert.deepEqual(shared.done(),mine?[1,2,3,4,11]:[1,2,3]);assert.equal(shared.account.get().now,'in')
  }
})
test('без связи прогресс ждёт в браузере и уходит позже',async()=>{
  const c=cloud(),me=device(c,[1]);await me.login();await me.account.settle(true);c.down=true
  me.learn(2);await me.account.exchange();assert.equal(me.account.get().now,'late');assert.equal(await me.account.leave(),false);assert.deepEqual(me.done(),[1,2])
  me.load();assert.equal((await me.account.open()).now,'late')
  c.down=false;await me.account.look();assert.equal(me.account.get().now,'in');assert.deepEqual(JSON.parse(c.data).data[path].history.length,2)
})
test('выход сначала сохраняет, потом стирает; закрытый вход прогресс не трогает',async()=>{
  const c=cloud(),me=device(c,[1]);await me.login();await me.account.settle(true);me.learn(2)
  assert.equal(await me.account.leave(),true);assert.deepEqual(me.done(),[]);assert.equal(JSON.parse(c.data).data[path].history.length,2)
  await me.login();await me.account.settle(true);assert.deepEqual(me.done(),[1,2])
  c.open.delete(me);me.learn(3);await me.account.exchange()
  assert.deepEqual([me.account.get(),me.done()],[{now:'out',lost:true},[]])
  await me.login();assert.deepEqual(me.done(),[1,2,3])
})
test('после удаления профиль не становится локальным гостем, отложенная история гостя возвращается',async()=>{
  for(const accept of [true,false]){
    const c=cloud(),me=device(c,[1,2],'Гость')
    await me.login();await me.account.settle(accept)
    if(!accept){me.load();await me.account.open()}
    me.learn(3)
    me.store.setItem(display,JSON.stringify({name:'Ученик'}))
    await me.account.exchange()
    assert.equal(await me.account.forget(),true)
    assert.deepEqual([c.data,me.done(),me.account.get().now],[null,accept?[]:[1,2],'out'])
    assert.equal(JSON.parse(me.store.getItem(display))?.name,accept?undefined:'Гость')
    assert.equal(me.store.getItem('cyborg.account.v1'),null)
    assert.equal(me.store.getItem('cyborg.account.paused.v1'),null)
  }
})
test('отказ сохраняет гостя отдельно даже при совпадении имён',async()=>{
  for(const initial of [[],[1]]){
    const c=cloud(),home=device(c,initial,'Имя'),shared=device(c,[2],'Имя')
    await home.login();await home.account.settle(true)
    assert.equal((await shared.login()).now,'ask')
    await shared.account.settle(false);shared.load();await shared.account.open()
    assert.deepEqual(shared.done(),initial)
    assert.equal(await shared.account.leave(),true)
    assert.deepEqual(shared.done(),[2])
    assert.equal((await shared.login()).now,'ask')
    await shared.account.settle(true);const version=c.version
    await shared.account.exchange(true)
    assert.equal(c.version,version)
    assert.deepEqual(shared.done(),[...initial,2])
  }
})
test('незавершённый шаг без зачёта тоже требует разрешения',async()=>{
  const c=cloud(),me=device(c)
  me.store.setItem(path,JSON.stringify({steps:{1:1}}))
  assert.equal((await me.login()).now,'ask')
  assert.equal(c.puts,0)
})
test('подмена сессии после офлайна не переносит результаты в новый профиль',async()=>{
  const c=cloud(),me=device(c)
  await me.login();me.learn(1);c.down=true;await me.account.exchange()
  c.profile='second';c.down=false;await me.account.look()
  assert.equal(me.account.get().now,'out')
  assert.deepEqual(me.done(),[])
  assert.equal(c.puts,1)
  c.profile='first';await me.login();assert.deepEqual(me.done(),[1])
})
test('изменение во время ответа уходит при следующей записи, одновременные зачёты сохраняются',async()=>{
  const c=cloud(),a=device(c),b=device(c)
  await Promise.all([a.login(),b.login()])
  a.learn(1);b.learn(2)
  const pending=Promise.all([a.account.exchange(),b.account.exchange()])
  a.learn(3)
  await pending
  assert.equal(a.account.get().now,'late')
  await a.account.exchange();await b.account.look()
  for(const d of [a,b])assert.deepEqual(d.done(),[1,2,3])
})
test('после отзыва синхронизированного профиля не хранить уже подтвержденное имя в браузере', async()=>{
 const c=cloud(),me=device(c,[1],'TestPrivateName')
 await me.login();await me.account.settle(true)
 assert.equal(me.account.get().now,'in')
 c.open.clear()
 await me.account.look()
 assert.equal(me.account.get().now,'out')
 assert.deepEqual(me.done(),[])
 assert.equal(me.store.getItem('cyborg.account.paused.v1')?.includes('TestPrivateName')||false,false)
})
test('после перезагрузки отзыв убирает синхронизированную копию',async()=>{
  const c=cloud(),me=device(c,[1])
  await me.login();await me.account.settle(true)
  c.open.clear();me.load();await me.account.open()
  assert.deepEqual(me.done(),[])
  assert.equal(me.store.getItem('cyborg.account.paused.v1'),null)
})
test('выход везде отозван и на втором устройстве',async()=>{
  const c=cloud(),a=device(c),b=device(c)
  await a.login();await b.login()
  assert.equal(await a.account.leave(false,true),true)
  await b.account.look()
  assert.equal(b.account.get().now,'out')
})
test('локальные снимки коротких занятий возвращаются только гостю и не уходят на сервер',async()=>{
  for(const accept of [true,false]){
    const c=cloud(),me=device(c,[1])
    const keys=['foto','sait','avariya','sluzhba'].map(id=>'cyborg.linux.zahod.v1.'+id)
    for(const key of keys)me.store.setItem(key,'guest-only')
    await me.login();await me.account.settle(accept)
    if(!accept){me.load();await me.account.open()}
    for(const key of keys)assert.equal(me.store.getItem(key),null)
    assert.equal(c.data.includes('guest-only'),false)
    await me.account.leave()
    for(const key of keys)assert.equal(me.store.getItem(key),'guest-only')
  }
})

test('при выходе новый зачёт из соседней вкладки ждёт следующего входа своего владельца',async()=>{
  const c=cloud(),me=device(c,[1])
  await me.login();await me.account.settle(true)
  const enter=Promise.withResolvers(),wait=Promise.withResolvers(),reply=c.reply
  c.reply=async(...args)=>{
    if(args[1]==='/api/logout'){enter.resolve();await wait.promise}
    return reply(...args)
  }
  const leave=me.account.leave()
  await enter.promise
  me.learn(2)
  wait.resolve()
  assert.equal(await leave,true)
  assert.deepEqual(me.done(),[])
  c.profile='other';const first=c.data;c.data=null
  await me.login()
  assert.deepEqual(me.done(),[])
  await me.account.leave()
  c.profile='first';c.data=first
  await me.login()
  assert.deepEqual(me.done(),[1,2])
})

test('при отзыве на заполненном устройстве гостю не остаются имя и зачёты, несохранённый шаг восстановим',async()=>{
  const c=cloud(),me=device(c,[1],'Ученик')
  await me.login();await me.account.settle(true)
  c.down=true;me.learn(2);await me.account.exchange();c.down=false
  const set=me.store.setItem
  me.store.setItem=(key,value)=>{
    if(key==='cyborg.account.paused.v1'&&me.store.getItem(path))throw new DOMException('full','QuotaExceededError')
    set(key,value)
  }
  c.open.clear()
  await me.account.look()
  assert.equal(me.account.get().now,'out')
  assert.deepEqual(me.done(),[])
  assert.equal(me.store.getItem(display),null)
  me.load();await me.account.open(true)
  assert.equal(me.account.get().now,'out')
  me.store.setItem=set
  await me.login()
  assert.deepEqual(me.done(),[1,2])
})

test('при нехватке места на две истории гость возвращает зачёты, ученик сохраняет работу до нового входа',async()=>{
  const c=cloud(),me=device(c,[1,2],'Гость')
  await me.login();await me.account.settle(false)
  me.load();await me.account.open()
  c.down=true;me.learn(3);await me.account.exchange()
  const parked='cyborg.account.paused.v1',set=me.store.setItem
  me.store.setItem=(key,value)=>{
    if((key===path&&me.store.getItem(parked))||(key===parked&&me.store.getItem(path)))
      throw new DOMException('full','QuotaExceededError')
    set(key,value)
  }
  c.down=false;c.open.clear()
  await me.account.look()
  assert.deepEqual(me.done(),[1,2])
  assert.equal(me.account.get().now,'out')
  me.store.setItem=set
  me.load();await me.login();await me.account.settle(false)
  me.load();await me.account.open()
  assert.deepEqual(me.done(),[3])
  await me.account.leave()
  assert.deepEqual(me.done(),[1,2])
})

test('заполненное хранилище и запрет sessionStorage не оставляют отозванный профиль в открытой вкладке',async()=>{
  const c=cloud(),me=device(c,[1,2],'Гость')
  await me.login();await me.account.settle(false)
  me.load();await me.account.open()
  c.down=true;me.learn(3)
  for(let i=1;i<=24;i++)me.store.setItem('cyborg.linux.lpic1.v1.101.'+i,JSON.stringify({at:1000+i,ok:true}))
  await me.account.exchange()
  const set=me.store.setItem
  const used=()=>Array.from({length:me.store.length},(_,i)=>me.store.key(i))
    .reduce((n,k)=>n+k.length+me.store.getItem(k).length,0)
  const limit=used()
  me.store.setItem=(key,value)=>{
    const old=me.store.getItem(key)
    if(used()+value.length+(old===null?key.length:-old.length)>limit)throw new DOMException('full','QuotaExceededError')
    set(key,value)
  }
  me.session.getItem=me.session.setItem=()=>{throw new DOMException('disabled','SecurityError')}
  c.down=false;c.open.clear()
  await me.account.look()
  assert.equal(me.account.get().now,'out')
  assert.equal(me.store.getItem('cyborg.account.v1'),null)
  assert.deepEqual(me.done(),[1,2])
  me.store.setItem=set
  await me.login();await me.account.settle(false)
  me.load();await me.account.open()
  assert.deepEqual(me.done(),[3])
  assert.deepEqual(JSON.parse(me.store.getItem('cyborg.linux.lpic1.v1.101.24')),{at:1024,ok:true})
})

test('подтверждение устаревшего снимка гостя не переносит новых данных без повторного выбора',async()=>{
  const c=cloud(),me=device(c,[1],'Альфа')
  await me.login()
  me.learn(2)
  me.store.setItem(display,JSON.stringify({name:'Бета'}))
  await me.account.settle(true)
  assert.equal(c.puts,0)
  const state=me.account.get()
  assert.equal(state.now,'ask')
  assert.equal(state.names.here,'Бета')
  assert.equal(state.here.lessons,2)
  await me.account.settle(false)
  me.load();await me.account.open()
  assert.deepEqual(me.done(),[])
  await me.account.leave()
  assert.deepEqual(me.done(),[1,2])
})

test('автоматическая пустая закладка нового браузера не вызывает вопрос о переносе',async()=>{
  const c=cloud(),me=device(c)
  me.store.setItem(path,JSON.stringify({checked:[],steps:{},choices:{},last:1,history:[]}))
  assert.equal((await me.login()).now,'in')
})

test('открытая вкладка без новых шагов замечает выход на всех устройствах без лишних записей',async()=>{
  const c=cloud(),a=device(c,[1],'Ученик'),b=device(c)
  await a.login();await a.account.settle(true);await b.login()
  await a.account.leave(false,true)
  const {puts}=c
  for(let elapsed=0;elapsed<60000&&b.tick;elapsed+=b.interval)await b.tick()
  assert.equal(c.puts,puts)
  assert.equal(b.account.get().now,'out')
  assert.deepEqual(b.done(),[])
  assert.equal(b.store.getItem(display),null)
  assert.equal(b.tick,null)
})

test('локальные черновики уроков и расследований возвращаются гостю, на сервер уходят только медали',async()=>{
  for(const accept of [false,true]){
    const c=cloud(),me=device(c,[1]),topics='cyborg.linux.topics.v1'
    const keys=['cyborg.linux.play.v3','cyborg.linux.play.v3.8','cyborg.linux.app.v1.resume.1.3',
      'cyborg.daymayr.shop.v1','cyborg.recall.v1.30','borz-code-30','cyborg.linux.net.v1.practice.2.4']
    const cases=['cyborg.network.investigations.v2','cyborg.linux.investigations.v1']
    const raw=JSON.stringify({index:1,cases:[null,{clue:'guest-only'}],medals:[true]})
    for(const key of cases)me.store.setItem(key,raw)
    for(const key of keys)me.store.setItem(key,'guest-only')
    me.store.setItem(topics,'44,45')
    await me.login();await me.account.settle(accept)
    if(!accept){me.load();await me.account.open()}
    assert.equal(c.data.includes('guest-only'),false)
    for(const key of keys)assert.equal(me.store.getItem(key),null)
    for(const key of cases){
      assert.equal(me.store.getItem(key)?.includes('guest-only')||false,false)
      assert.equal(!!JSON.parse(c.data).data[key]?.medals[0],accept)
    }
    await me.account.leave()
    for(const key of cases)assert.equal(me.store.getItem(key),raw)
    for(const key of keys)assert.equal(me.store.getItem(key),'guest-only')
    assert.equal(me.store.getItem(topics),'44,45')
  }
})

test('настройки обновляются с известной версии, устаревшее устройство не возвращает прежнее имя',async()=>{
  const c=cloud(),a=device(c,[1],'Альфа'),b=device(c)
  await a.login();await a.account.settle(true);await b.login()
  a.store.setItem(display,JSON.stringify({name:'Бета',hints:false}))
  await a.account.exchange()
  b.learn(2)
  await b.account.exchange()
  await a.account.look()
  for(const d of [a,b]){
    assert.deepEqual(JSON.parse(d.store.getItem(display)),{name:'Бета',hints:false})
    assert.deepEqual(d.done(),[1,2])
  }
})

test('новый урок во время обмена не отменяет смену имени на другом устройстве',async()=>{
  for(const editedHere of [false,true]){
    const c=cloud(),a=device(c,[1],'Альфа'),b=device(c)
    await a.login();await a.account.settle(true);await b.login()
    const remote={name:'Бета',hints:false},local={name:'Гамма',hints:true}
    a.store.setItem(display,JSON.stringify(remote))
    await a.account.exchange()
    b.learn(2)
    const pending=b.account.exchange()
    b.learn(3)
    if(editedHere)b.store.setItem(display,JSON.stringify(local))
    await pending
    assert.equal(b.account.get().now,'late')
    await b.account.exchange();await a.account.look()
    for(const d of [a,b]){
      assert.deepEqual(d.done(),[1,2,3])
      assert.deepEqual(JSON.parse(d.store.getItem(display)),editedHere?local:remote)
    }
  }
})

test('удаление с заказом сообщает точную причину, профиль и прогресс остаются',async()=>{
  const c=cloud(),me=device(c,[1])
  await me.login();await me.account.settle(true)
  const original=me.account.profile()
  assert.ok(original)
  c.reply=()=>Response.json({error:'order'},{status:409})
  let reason
  assert.equal(await me.account.forget(value=>{reason=value}),false)
  assert.equal(reason,'order')
  assert.equal(me.account.profile(),original)
  assert.deepEqual(me.done(),[1])
  assert.equal(me.restarts,0)
})

test('выход и удаление требуют явного подтверждения, ошибочный 200 не стирает активную копию',async()=>{
  const c=cloud(),me=device(c,[1])
  await me.login();await me.account.settle(true)
  const reply=c.reply
  c.reply=(...args)=>args[2].method==='POST'?Response.json({ok:false}):reply(...args)
  me.learn(2)
  assert.equal(await me.account.forget(),false)
  assert.equal(await me.account.leave(),false)
  assert.deepEqual(me.done(),[1,2])
  assert.equal(me.account.get().now,'in')
  assert.equal(me.restarts,0)
})

test('при отказе перенос не очищает оригинал, если не хватает места для отдельной копии',async()=>{
  const c=cloud(),me=device(c,[1],'Гость')
  await me.login()
  const set=me.store.setItem
  me.store.setItem=(key,value)=>{
    if(key==='cyborg.account.paused.v1')throw new DOMException('full','QuotaExceededError')
    set(key,value)
  }
  await me.account.settle(false)
  assert.equal(me.account.get().full,true)
  assert.deepEqual(me.done(),[1])
  assert.equal(c.puts,0)
  assert.equal(me.store.getItem('cyborg.account.v1'),null)
  me.store.setItem=set
  await me.account.settle(false)
  me.load();await me.account.open();await me.account.leave()
  assert.deepEqual(me.done(),[1])
})

test('после отката и повторного обновления изменённый гостевой черновик не затирает соседний',async()=>{
  const c=cloud(),me=device(c,[1])
  const a='cyborg.linux.play.v3.3',b='cyborg.linux.play.v3.4'
  me.store.setItem('cyborg.account.paused.v1',JSON.stringify([['guest-local',[[a,'old'],[b,'keep']]]]))
  me.store.setItem(a,'new')
  await me.login();await me.account.settle(false)
  me.load();await me.account.open();await me.account.leave()
  assert.equal(me.store.getItem(a),'new')
  assert.equal(me.store.getItem(b),'keep')
})
