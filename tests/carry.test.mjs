import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createBackup} from '../school/backup.mjs'
import {createCarry} from '../school/carry.mjs'

const site='https://cyberobarg.ru',lab='http://127.0.0.1:58618',path='cyborg.linux.path.v1',display='cyborg.linux.display.v1'
const type='cyborg.progress.v1'
function memory(entries={}){
  const map=new Map(Object.entries(entries).map(([k,v])=>[k,JSON.stringify(v)]))
  return {map,get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem(k,v){map.set(k,v)},read:k=>JSON.parse(map.get(k)??'null')}
}
// Two windows with the browser's rule: a message arrives only at the named origin.
function tab(origin,hash,entries){
  const heard=new Set(),store=memory(entries),location={origin,hash}
  const win={location,localStorage:store,opener:null,sent:[],setTimeout,clearTimeout,setInterval,clearInterval,
    history:{state:null,replaceState(_,__,next){location.hash=next}},
    addEventListener:(_,f)=>heard.add(f),removeEventListener:(_,f)=>heard.delete(f),
    deliver:e=>{for(const f of [...heard])f(e)}}
  win.seenBy=from=>({get closed(){return false},postMessage(data,target){win.sent.push(target);if(target===origin)queueMicrotask(()=>win.deliver({origin:from.location.origin,source:win.handles.get(from),data}))}})
  win.handles=new Map()
  const backup=createBackup(store,[1,2,3])
  return {win,store,backup,make:()=>createCarry(win,backup,v=>typeof v==='string'?v:'')}
}
function connect(from,to){
  const a=from.win.seenBy(to.win),b=to.win.seenBy(from.win)
  to.win.opener=a;to.win.handles.set(from.win,a);from.win.handles.set(to.win,b)
}
const progress={[path]:{steps:{},choices:{},history:[{id:1,time:10},{id:2,time:20}],last:3},[display]:{name:'Марат'}}

test('Lab получает прогресс с сайта, спрашивает один раз и ничего не стирает',async()=>{
  const answers={'cyborg.linux.lpic1.v1.101.62':{at:50,ok:false},'cyborg.linux.lpic1.v1.102.1':{at:51,ok:true}}
  const from=tab(site,'#/lesson/3',{...progress,...answers}),to=tab(lab,'#/lesson/3?lab=1&carry=1',{[path]:{history:[{id:3,time:30}],steps:{},choices:{}}})
  connect(from,to)
  const a=from.make(),b=to.make();a.answer()
  assert.equal(a.link('#/lesson/3?lab=1').href,lab+'/#/lesson/3?lab=1&carry=1')
  assert.equal(to.win.location.hash,'#/lesson/3?lab=1')
  const opened=await b.receive(200)
  assert.deepEqual([opened.file.lessons,opened.here.lessons,b.trusted(opened)],[2,1,false])
  assert.equal(to.store.read(path).history.length,1)
  assert.equal(b.add(opened),true)
  for(const [key,answer] of Object.entries(answers))assert.deepEqual(to.store.read(key),answer)
  assert.deepEqual(to.store.read(path).history.map(e=>e.id),[1,2,3])
  assert.equal(to.store.read(display).name,'Марат');assert.equal(b.trusted(opened),true)
  // The same progress again is not news, so nobody is asked.
  to.win.location.hash='#/lab?carry=1'
  assert.equal(await to.make().receive(200),null)
  assert.equal(to.win.location.hash,'#/lab')
  assert.deepEqual([...new Set([...from.win.sent,...to.win.sent])].sort(),[lab,site].sort())
})
test('перенос предлагает прежний зачёт из last, даже если на сайте попытка свежее',async()=>{
  const last='cyborg.linux.vbox.last.v1.3',earned='cyborg.linux.vbox.earned.v1.3'
  const pass={passed:6,total:6,time:10,example:false},retry={...pass,passed:5,time:20}
  const from=tab(lab,'#/lesson/3?lab=1',{[last]:pass}),to=tab(site,'#/lesson/3?carry=1',{[last]:retry})
  connect(from,to)
  from.make().answer()
  const carry=to.make(),opened=await carry.receive(200)
  assert.ok(opened)
  assert.deepEqual([opened.file.works,opened.here.works],[1,0])
  assert.equal(to.store.read(earned),null)
  assert.ok(carry.add(opened))
  assert.deepEqual(to.store.read(last),retry)
  assert.deepEqual(to.store.read(earned),pass)
  to.win.location.hash='#/lesson/3?carry=1'
  assert.equal(await to.make().receive(200),null)
})
test('сайт узнаёт, ответила ли Lab: открытая спрашивает прогресс, выключенная молчит',async()=>{
  const from=tab(site,'#/lesson/3',progress),to=tab(lab,'#/lesson/3?carry=1',{})
  connect(from,to)
  const a=from.make(),handle=from.win.handles.get(to.win);a.answer()
  assert.equal(await a.reach({},30),false)
  const began=Date.now();assert.equal(await a.reach({closed:true},4000),false);assert(Date.now()-began<1500)
  const there=a.reach(handle,500);to.make().receive(100)
  assert.equal(await there,true)
  // Ответ мог прийти раньше, чем его начали ждать.
  assert.equal(await a.reach(handle,30),true)
})
test('чужая страница не может ни прочитать прогресс, ни подсунуть свой',async()=>{
  const forged=createBackup(memory(progress),[1,2,3]).save()
  const evil=tab('https://evil.example','',{}),to=tab(lab,'#/lab?carry=1',{})
  connect(evil,to)
  evil.win.addEventListener('message',()=>assert.fail('Lab spoke to another origin'))
  const waiting=to.make().receive(60)
  to.win.handles.get(evil.win)
  to.win.deliver({origin:'https://evil.example',source:to.win.opener,data:{type,progress:forged}})
  to.win.deliver({origin:site,source:{},data:{type,progress:forged}})
  assert.equal(await waiting,null);assert.equal(to.store.map.size,0)
  const from=tab(site,'',progress);from.make().answer()
  let leaked=0
  for(const origin of ['https://evil.example','http://127.0.0.1:8080','null'])from.win.deliver({origin,source:{postMessage(){leaked++}},data:{type,ask:true}})
  assert.equal(leaked,0)
})
test('без метки, без исходной вкладки и с испорченными данными Lab просто открывается',async()=>{
  const from=tab(site,'',progress)
  for(const [hash,linked] of [['#/lab',true],['#/lab?carry=1',false]]){
    const to=tab(lab,hash,{});if(linked)connect(from,to)
    assert.equal(await to.make().receive(30),null)
  }
  const to=tab(lab,'#/lab?carry=1',{});connect(from,to)
  const waiting=to.make().receive(200)
  to.win.deliver({origin:site,source:to.win.opener,data:{type,progress:'{"app":"x"}'}})
  assert.equal(await waiting,null)
})
test('другому имени нужен ответ даже после согласия',async()=>{
  const from=tab(site,'',progress),to=tab(lab,'#/lab?carry=1',{[display]:{name:'Аня'}});connect(from,to)
  from.make().answer();to.store.setItem('cyborg.carry.v1','yes')
  const carry=to.make(),opened=await carry.receive(200)
  assert.deepEqual(carry.names(opened),{theirs:'Марат',mine:'Аня'})
  assert.equal(carry.trusted(opened),false)
  carry.add(opened);assert.equal(to.store.read(display).name,'Аня')
})
test('в файле курса или на чужом адресе переноса нет, ссылка остаётся обычной',()=>{
  const carry=tab('null','',{}).make()
  assert.equal(carry.partner,null)
  assert.deepEqual(carry.link('#/lab'),{href:lab+'/#/lab',target:'_blank',rel:'noopener noreferrer'})
  assert.doesNotMatch(readFileSync(new URL('../deploy/nginx.conf',import.meta.url),'utf8'),/Cross-Origin-Opener-Policy/)
})

test('связанная Lab · файл сохраняет старую квитанцию, но не обещает зачёт на экране переноса',()=>{
  const key='cyborg.linux.vbox.last.v1.3',pass={passed:6,total:6,time:10,example:false}
  const store=memory({...progress,[key]:pass})
  const normal=createBackup(store,[1,2,3]),tester=createBackup(store,[1,2,3],true)
  const saved=normal.save(123)
  assert.equal(tester.save(123),saved)
  assert.equal(normal.open(saved).file.works,1)
  const result=tester.open(saved)
  assert.deepEqual(result.here,{lessons:2,net:0,app:0,works:0})
  assert.deepEqual(result.file,result.here)
  assert.deepEqual(result.data.get(key),pass)
})
