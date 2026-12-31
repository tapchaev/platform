document.querySelector('#face').innerHTML=window.cyberObarg.draw({crop:'head',mood:'sleep'})
let typed=false
try{typed=localStorage.getItem('daymayr.typed')==='1'}catch{}
let selected,task,initial=true,probe='',probing=false
const clients=new Map()
function render(){
 const c=clients.get(selected)
 if(!c)return
 for(const x of clients.values()){
  x.el.hidden=x!==c
  x.tab.setAttribute('aria-pressed',String(x===c))
 }
 const inside=Boolean(c.token),name=(c.vm.area?c.vm.area+'-':'')+c.vm.id
 const link=inside?'on':c.abort?'wait':'off'
 if(document.body.dataset.link!==link)window.cyberObarg.say($('#face .pz'),...{on:['wait',''],wait:['run','ssh'],off:['sleep','']}[link])
 document.body.dataset.link=link
 $('#who').textContent=$('#whose').textContent=selected
 $('#tip').hidden=!inside||typed
 $('#where').textContent=(c.vm.area?.startsWith('demo-')?'Готовый пример, без зачёта. ':'')+(inside?'SSH · Команды выполняются на этой виртуальной машине':'')
 $('#status').textContent=c.status;$('#status').hidden=inside
 // The very command behind this window. Only the path of the key is shown, never the key.
 $('#line').textContent='ssh -p '+c.vm.port+' -i ~/.cyborg-obarg/pilot/vbox/seed/'+name+'/key student@127.0.0.1'
 $('#retry').hidden=!!c.abort
 $('#off').hidden=!inside
 if(c.opened&&!c.el.hidden&&c.el.clientWidth>55&&c.el.clientHeight>45)c.fit.fit()
}
function disconnect(c,status='Сеанс закрыт'){
 if(c.token)fetch('/api/ssh/close',{method:'POST',headers:{'X-Daymayr':key,'Content-Type':'application/json'},body:JSON.stringify({token:c.token}),keepalive:true}).catch(()=>{})
 c.abort?.abort()
 c.abort=null;c.token=null;c.status=status
 channel('link')
 render()
}
function enqueue(c,packet){
 if(!c.token)return
 const token=c.token
 c.queue=c.queue.then(async()=>{
  if(token!==c.token)return
  await request('ssh/write',{token,...packet})
 }).catch(()=>{if(c.token===token)disconnect(c,'Нет связи. Подключись снова.')})
}
// The shell says «logout» only when the student types exit or presses Ctrl+D.
const goodbye=/(?:^|[\r\n])logout\s*(?:Connection to \S+ closed\.\s*)?$/
async function connect(c){
 if(c.abort)return
 const abort=new AbortController()
 let left=false
 c.abort=abort;c.status='Проверяю SSH…'
 c.term.reset();render()
 try{
  const {cols,rows}=c.term
  const response=await fetch('/api/ssh/open',{method:'POST',headers:{'X-Daymayr':key,'Content-Type':'application/json'},signal:abort.signal,body:JSON.stringify({n:startLesson,id:c.vm.id,cols,rows})})
  if(abort.signal.aborted)return
  if(!response.ok){
   disconnect(c,response.status===409?'SSH не готов. Проверь запуск машины.':response.status===429?'Слишком много сеансов. Закрой лишние.':'Открой терминал заново.')
   return
  }
  c.token=response.headers.get('X-Session')
  c.status='SSH · student'
  channel('link')
  render()
  if(c.term.cols!==cols||c.term.rows!==rows)enqueue(c,{cols:c.term.cols,rows:c.term.rows})
  if(c.vm.id===selected)c.term.focus()
  const reader=response.body.getReader(),words=new TextDecoder()
  let tail=''
  while(!abort.signal.aborted){
   const {done,value}=await reader.read()
   if(done){left=goodbye.test(tail);break}
   tail=(tail+words.decode(value,{stream:true})).slice(-300)
   await new Promise(resolve=>c.term.write(value,resolve))
  }
 }catch{}finally{
  if(c.abort===abort)disconnect(c,'Соединение закрыто')
  // He has left by himself, and no other server is open here. The lesson shows him outside.
  if(left&&![...clients.values()].some(x=>x.token))setTimeout(()=>{if(!c.abort)channel('left')},450)
 }
}
function select(id){
 const c=clients.get(id)
 if(!c)return
 selected=id
 try{sessionStorage.setItem('daymayr.ssh.tab.'+startLesson,id)}catch{}
 render()
 if(!c.opened){
  c.opened=true;c.term.open(c.el)
  c.fit.fit()
  c.term.onData(text=>{
   if(!typed&&/[\r\x20-\x7e]/.test(text)){typed=true;$('#tip').hidden=true;try{localStorage.setItem('daymayr.typed','1')}catch{}}
   for(let i=0;i<text.length;i+=4096)enqueue(c,{data:text.slice(i,i+4096)})
  })
  c.term.onResize(({rows,cols})=>enqueue(c,{rows,cols}))
  connect(c)
 }else c.term.focus()
}
async function load(){
 try{
  const data=await request('state')
  task=data.lessons.find(t=>t.n===startLesson)
  for(const id of task.projectIds||task.ids){
   const tab=document.createElement('button'),el=document.createElement('div')
   tab.textContent=id
   const server=data.project?.servers.find(s=>s.id===id)
   if(server)tab.title=server.role
   tab.onclick=()=>select(id)
   $('nav').append(tab);el.className='screen';el.hidden=true;$('#screens').append(el)
   const fit=new FitAddon.FitAddon()
   const term=new Terminal({fontSize:15,fontFamily:'Menlo, Monaco, monospace',lineHeight:1.16,cursorBlink:true,cursorStyle:'block',scrollback:3000,allowProposedApi:false,theme:{background:'#071216',foreground:'#e9e9f1',cursor:'#ff7430',green:'#93f1c7',blue:'#7ebaff',brightBlue:'#94c4ff'}})
   term.loadAddon(fit)
   clients.set(id,{vm:data.vms.find(m=>m.id===id),term,fit,tab,el,status:'',queue:Promise.resolve()})
  }
  let saved
  try{saved=sessionStorage.getItem('daymayr.ssh.tab.'+startLesson)}catch{}
  const requested=location.hash.slice(1)
  select(clients.has(requested)?requested:clients.has(saved)?saved:task.ids[0])
  if(startLesson===49)refreshShop()
  initial=false
 }catch{
  $('#status').textContent='Лаборатория недоступна. Открой курс на компьютере и проверь связь.'
  $('#retry').hidden=false
 }
}
async function refreshShop(){
 const values=await request('services').catch(()=>({services:null,ready:false}))
 if(!values.services?.nginx||$('#shop').dataset.signature!==JSON.stringify(values))probe=''
 const html=shopInfo(values,'<button id="check" title="Один запрос к магазину на final-01">Проверить HTTPS</button>')+'<div id="probe" role="status"></div>'
 const target=$('#shop')
 if(target.dataset.signature!==JSON.stringify(values)){
  target.innerHTML=html;target.hidden=false;target.dataset.signature=JSON.stringify(values)
  $('#probe').textContent=probe||'Одна проверка HTTPS добавляет одно посещение. Зачёт — в задании.'
  $('#check').onclick=async()=>{
   if(probing)return
   probing=true
   $('#probe').textContent='Отправляю запрос на daymayr.test…'
   try{
    const {code,collection,domain}=await request('shop',{n:49})
    const response=code?'HTTP '+code+' · '+(collection?'Коллекция DAYMAYR найдена':'Коллекция не подтверждена'):'Нет ответа по HTTPS'
    probe=domain===false?'Имя daymayr.test не ведёт на 127.0.0.1. Проверь /etc/hosts на final-01. Напрямую через Nginx · '+response:response
   }catch(e){probe=e.message}
   finally{probing=false;$('#probe').textContent=probe}
  }
 }
 setTimeout(refreshShop,4500)
}
$('#retry').onclick=()=>initial?location.reload():connect(clients.get(selected))
// The first press asks, the second one switches the server off. Files on its disk stay.
let sure
$('#off').onclick=async()=>{
 const button=$('#off')
 if(!sure){
  button.textContent='Точно выключить? Файлы останутся'
  sure=setTimeout(()=>{sure=null;button.textContent='Выключить'},5000)
  return
 }
 clearTimeout(sure);sure=null;button.textContent='Выключить'
 try{await request('action',{n:startLesson,action:'stop',id:selected})}
 catch(e){$('#status').hidden=false;$('#status').textContent=e.message}
}
$('#hint').onclick=()=>{
 const show=$('#how').hidden
 $('#how').hidden=!show
 $('#hint').setAttribute('aria-expanded',String(show))
 render()
}
new ResizeObserver(()=>{if(clients.get(selected)?.opened)render()}).observe($('#screens'))
// After the way in the keyboard belongs to the terminal.
window.addEventListener('message',e=>{
 if(e.source===parent&&origins.includes(e.origin)&&e.data?.type==='daymayr.desk.focus'&&e.data.n===startLesson)clients.get(selected)?.term.focus()
})
window.addEventListener('hashchange',()=>select(location.hash.slice(1)))
window.addEventListener('pagehide',()=>{for(const c of clients.values())disconnect(c)})
load()
