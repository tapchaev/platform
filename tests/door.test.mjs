import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const console_=read('lab/pilot/desk/console.js'),app=read('lab/pilot/app.js'),ui=read('school/virtualbox/ui.js'),door=read('school/virtualbox/passage.js')

test('наружу выводит только сам ученик: exit и Ctrl+D, но не обрыв и не перезагрузка',()=>{
  const goodbye=new Function('return '+console_.match(/const goodbye=(.+)/)[1])()
  for(const tail of ['$ exit\r\nlogout\r\nConnection to 127.0.0.1 closed.\r\n','student@linux-01:~$ \r\nlogout\r\n','logout'])assert.match(tail,goodbye)
  for(const tail of ['Connection to 127.0.0.1 closed by remote host.\r\nConnection to 127.0.0.1 closed.\r\n','$ echo logout\r\nlogout\r\nstudent@linux-01:~$ ','client_loop: send disconnect: Broken pipe\r\n','$ man logout'])assert.doesNotMatch(tail,goodbye)
})
test('страница, панель и терминал говорят об одних и тех же событиях',()=>{
  for(const event of ['boot','out'])assert.ok(app.includes("tell('"+event+"'")&&ui.includes("msg.event==='"+event+"'"),event)
  for(const event of ['wake','again'])assert.ok(app.includes("tell('"+event+"'")&&ui.includes("'"+event+"'"),event)
  for(const action of ['link','left'])assert.ok(console_.includes("channel('"+action+"')")&&ui.includes("msg.action==='"+action+"'"),action)
  for(const type of ['left','inside','halt'])assert.ok(ui.includes("toRoom('"+type+"')")&&app.includes("'daymayr.lab."+type+"'"),type)
  assert.ok(ui.includes("'daymayr.desk.focus'")&&console_.includes("'daymayr.desk.focus'"))
})
// Сцена без браузера: ни один путь не должен оставить страницу закрытой.
const el=()=>{
  const names=new Set(),kids=new Map(),e={style:{setProperty(){}},textContent:'',innerHTML:'',children:[],isConnected:false,focus(){},append(...x){e.children.push(...x)},
    setAttribute(){},getBoundingClientRect:()=>({x:10,y:10,width:200,height:100}),remove(){e.isConnected=false},getContext:()=>new Proxy({},{get:(_,k)=>k==='canvas'?e:()=>({addColorStop(){}}),set:()=>true}),
    querySelector(q){if(!kids.has(q)){const k=el();kids.set(q,k);if(q==='.fp-keys')for(let i=0;i<5;i++){k.append(el());for(let j=0;j<8;j++)k.children[i].append(el())}}return kids.get(q)},classList:{add:(...x)=>x.forEach(n=>names.add(n)),remove:(...x)=>x.forEach(n=>names.delete(n)),contains:n=>names.has(n),toggle:(n,on)=>on?names.add(n):names.delete(n)}}
  Object.defineProperties(e,{className:{get:()=>[...names].join(' '),set:v=>{names.clear();v.split(' ').forEach(n=>n&&names.add(n))}},firstChild:{get:()=>e.first||=el()},lastChild:{get:()=>e.last||=el()}})
  return e
}
function stage(){
  const root={inert:false},html=el(),calls=[],kept={}
  const document={body:{append:x=>{x.isConnected=true}},documentElement:html,getElementById:()=>root,createElement:()=>el()}
  const lab=Object.fromEntries(['inside','outside','halt','home','arrive'].map(k=>[k,()=>calls.push(k)]))
  const code=door+'\nreturn createPassage(lab)'
  const fake=()=>({draw(){},go(){},reset(){},tap(){},size(){}})
  const scene=new Function('lab','document','createHands','matchMedia','localStorage','addEventListener','removeEventListener','innerWidth','innerHeight','devicePixelRatio','requestAnimationFrame','scrollBy','Image','setTimeout',code)(
    lab,document,fake,()=>({matches:true}),{getItem:k=>kept[k],setItem:(k,v)=>{kept[k]=v}},()=>{},()=>{},1200,800,1,()=>{},()=>{},class{},(f,ms)=>setTimeout(f,Math.min(ms,ms>=7000?60:1)))
  return {scene,root,html,calls}
}
const until=async(ok,what)=>{for(let i=0;i<400;i++){if(ok())return;await new Promise(r=>setTimeout(r,5))}assert.fail(what)}
const closed=t=>t.root.inert===false&&!t.html.classList.contains('fp-on')
const go={bar:{x:1,y:1,width:50,height:10},ids:['linux-01'],on:false,os:'ubuntu',ram:2}
test('сервер задаёт темп: на стол сцена выводит только после ответа SSH и отпускает страницу',async()=>{
  const t=stage()
  t.scene.wake(el(),go);assert.ok(t.root.inert)
  t.scene.boot({stage:0,text:'Запускаю linux-01'});t.scene.boot({stage:1,text:''})
  await new Promise(r=>setTimeout(r,250));assert.deepEqual(t.calls,[])
  t.scene.boot({stage:2,text:''})
  await until(()=>t.calls.includes('inside'),'нет входа')
  t.scene.linked();await until(()=>closed(t)&&t.calls.includes('arrive'),'страница осталась закрытой')
  assert.deepEqual(t.calls,['inside','arrive'])
})
test('сбой, уход к уроку и смена страницы открывают страницу обратно',async()=>{
  const fail=stage();fail.scene.wake(el(),go);fail.scene.boot({stage:-1});await until(()=>closed(fail),'сбой')
  assert.deepEqual(fail.calls,['home'])
  const gone=stage();gone.scene.wake(el(),go);gone.scene.drop();assert.ok(closed(gone));gone.scene.boot({stage:2})
  // Сцены уже нет, а сервер ответил: Lab открывает стол без неё.
  assert.deepEqual(gone.calls,['inside'])
})
test('после exit сервер остаётся, команду на выключение даёт только Lab',async()=>{
  const t=stage();t.scene.leave(el(),['linux-01']);await until(()=>t.calls.includes('outside'),'нет выхода')
  assert.deepEqual(t.calls,['outside']);t.scene.drop();assert.ok(closed(t))
  assert.doesNotMatch(door+ui.match(/function atDoor[\s\S]*?\n    }/)[0],/fetch\(|\/api\//)
})
test('Linux «просыпается» только на включённой машине, а не пока качается её диск',()=>{
  assert.match(app,/linux=all\.every\(m=>m\.state==='running'\)/)
})
test('слова первого входа можно пропустить, имя сервера не становится разметкой',()=>{
  assert.match(door,/onkeydown/);assert.match(door,/part\.in\.onclick/)
  for(const word of ['You’re in','You’re out'])assert.ok(door.includes(word))
  // Имя машины попадает в разметку экрана только экранированным.
  for(const [,name] of door.matchAll(/log\([^\n]*?'\+(?!clean)(\w+)/g))assert.fail(name)
})
