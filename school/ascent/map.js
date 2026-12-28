const trace=[
 ['dns','DNS возвращает адрес витрины по имени daymayr.test.'],
 ['client','Браузер открывает витрину по HTTPS.'],
 ['fw','UFW пропускает соединение на порт 443.'],
 ['nginx','Nginx принимает запрос и передаёт его в PHP-FPM.'],
 ['app','Код приложения запрашивает товары новой коллекции.'],
 ['db','MySQL возвращает данные приложению.'],
 ['client','Страница готова. Покупатель видит новую коллекцию.']
]
let tracing=false, traceTimer
function stopTrace(){
 clearTimeout(traceTimer)
 tracing=false
 wrap.classList.remove('tracing')
 $$('.node.traceNow').forEach(el=>el.classList.remove('traceNow'))
 $('#change').textContent=stages[step-1].change
 $('#explore').title=step===15?'Показать путь запроса':'Открыть описание узла'
 $('#explore').innerHTML=step===15?'Путь запроса'+icon('play'):'Как это устроено'+icon('right')
}
function highlightTrace(i,advance=true){
 if(step!==15||i>=trace.length){stopTrace();return}
 tracing=true
 wrap.classList.add('tracing')
 const [id,note]=trace[i]
 $$('.node').forEach(el=>el.classList.toggle('traceNow',el.dataset.node===id))
 $('#change').textContent=(i+1)+'/7  ·  '+note
 $('#explore').innerHTML='Завершить'+icon('close')
 if(advance)traceTimer=setTimeout(()=>highlightTrace(i+1),2350)
}
function toggleTrace(){
 if(tracing){stopTrace();return}
 pause();highlightTrace(0)
}

const land=$('#land')
function hike(animate=true){
 land.dataset.scene=step
 land.style.backgroundImage=landscape(step)
 if(animate&&!reduced.matches)land.animate([{opacity:.3},{opacity:1}],{duration:400})
}
const nav=$('nav'), modal=$('#modal'), contents=$('#content')
const previous=$('#prev'),next=$('#next'),autoBtn=$('#autoBtn'),test=$('#test')
let playing=false,timer,checking
const interval=5100
let climbTimer
const earned=()=>new Set(historyOf().map(x=>x.id))
function progress(c){
 const done=earned()
 const lessons=c.ids.filter(id=>done.has(id)).length
 const current=location.hash.match(/^#\/lesson\/(\d+)/)
 const same=current&&c.ids.includes(Number(current[1]))
 const last=Number(path.start().href.split('/').at(-1))
 const resume=c.ids.includes(last)&&!done.has(last)?last:c.ids.find(id=>!done.has(id))
 const full=lessons===c.ids.length
 $('#credit').textContent=done.size+' из '+path.order.length+' уроков'
 $('#lessons').textContent=full?'✓ Пройдено':'Уроки · '+lessons+' из '+c.ids.length
 const button=$('#resume')
 button.innerHTML=(same?'К уроку':full?'Итоги главы':'К уроку '+path.pad(path.number(resume)))+icon('right')
 button.onclick=()=>{
  close()
  if(same)return
  const to=full?'/courses/'+c.id:'/lesson/'+resume
  const fromTree=document.body.hasAttribute('data-school')
  location.hash=fromTree&&window.studentDisplay.needsName()?'/register?next='+encodeURIComponent(to):to
 }
 // No ready-made commands in the middle of a self-check.
 const hide=!!current&&!full
 $('#objective').hidden=!hide
 $('#objective').textContent=hide?c.result:''
 $('.shellTop span').textContent=hide?'Цель главы':'Пример проверки'
 $('.lines').hidden=test.hidden=hide
 $('#cmd').textContent=hide?'':c.cmd
 $('#result').textContent=hide?'':c.output
 const first=stages.findIndex(ch=>ch.ids.some(id=>!done.has(id)))
 $('.bar i').style.width=(first<0?100:100*first/(stages.length-1))+'%'
 for(const [i,el] of [...nav.children].entries()){
  const complete=stages[i].ids.every(id=>done.has(id))
  el.classList.toggle('taken',complete)
  el.classList.toggle('checkpoint',i===first)
  el.querySelector('span').textContent=stages[i].title+(complete?' · Пройдено':'')
  el.setAttribute('aria-label','Глава '+(i+1)+'. '+stages[i].title+(complete?'. Пройдена':''))
 }
}
stages.forEach(c=>{
 const btn=document.createElement('button')
 btn.innerHTML=pad(c.id)+'<span>'+c.title+'</span>'
 btn.setAttribute('aria-label','Глава '+c.id+'. '+c.title)
 btn.onclick=()=>go(c.id)
 nav.append(btn)
})
function change(n,animated=true){
 step=Math.min(15,Math.max(1,n))
 const c=stages[step-1]
 stopTrace()
 $('#chNum').textContent='Глава '+pad(step)+' / 15'
 $('#place').textContent=c.place
 $('h1').textContent=c.title
 $('#speech').textContent=c.speech
 $('#change').textContent=c.change
 $('#prior').style.display=step===1?'none':''
 progress(c)
 clearTimeout(checking)
 test.disabled=false
 previous.disabled=step===1
 next.innerHTML=step===15?icon('reset')+'К подножию':'Следующая глава'+icon('right')
 $('#announce').textContent='Глава '+step+'. '+c.title+'. '+c.change
 for(const [i,el] of [...nav.children].entries()){
  if(i===step-1)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current')
 }
 scene=layout(step)
 placeGraph(animated);hike(animated)
 if(animated&&!reduced.matches){
  for(const el of [$('#speech'),$('h1'),$('#change'),$('.lines')])el.animate([{opacity:.1,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0px)'}],{duration:380,easing:'ease-out'})
 }
}
function go(n){
 pause();if(modal.open)modal.close();change(n)
}
function pause(){
 clearTimeout(climbTimer);clearTimeout(timer);playing=false
 autoBtn.classList.remove('playing')
 autoBtn.innerHTML=icon('play')+'Автопоказ'
 autoBtn.setAttribute('aria-pressed','false')
}
function autoplay(){
 if(playing){pause();return}
 if(step===15)change(1,false)
 playing=true
 autoBtn.innerHTML=icon('pause')+'Пауза'
 autoBtn.setAttribute('aria-pressed','true')
 autoBtn.style.setProperty('--duration',interval+'ms')
 function run(){
  autoBtn.classList.remove('playing')
  if(step===15){pause();return}
  void autoBtn.offsetHeight
  autoBtn.classList.add('playing')
  timer=setTimeout(()=>{if(playing){change(step+1);run()}},interval)
 }
 run()
}
function action(label,fn,style='cta'){
 let b=document.createElement('button');b.innerHTML=label;b.className=style;b.onclick=fn;return b
}
function show(context,heading,body){
 stopTrace();pause()
 $('#context').textContent=context
 contents.innerHTML='<h2 id="modalName">'+heading+'</h2>'+body
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function inspect(id){
 const [glyph,label,sub,intro,desc]=nodeInfo(id,step)
 const detail=(id==='catalog')?'Главы 01 – 03':(step===15&&['nginx','app','db','client'].includes(id))?'Глава 15':'Глава '+pad(intro)
 show('Как устроен проект  /  '+detail,label+' · '+sub,'<p>'+desc+'</p>')
 if(id==='catalog'){
  const group=document.createElement('div');group.className='detail'
  for(const k of ['host','user','home','photo','cover','rights']){const f=nodeInfo(k,step);group.append(action(icon(f[0])+f[1],()=>inspect(k),''))}
  contents.append(group,action('Схема третьей главы'+icon('right'),()=>go(3)))
 }else{
  const related=scene.edges.filter(e=>e.a===id||e.b===id).map(e=>e.a===id?e.b:e.a)
  if(related.length){
   const h=document.createElement('h3');h.textContent='Связи на схеме';contents.append(h)
   const group=document.createElement('div');group.className='detail'
   for(const k of related){const f=nodeInfo(k,step);group.append(action(icon(f[0])+f[1],()=>inspect(k),''))}
   contents.append(group)
  }
  if(!scene.nodes[id])contents.append(action(icon('back')+'К составу каталога',()=>inspect('catalog')))
  else if(intro<step)contents.append(action('Как появился узел'+icon('right'),()=>go(intro)))
  else contents.append(action('Вернуться к схеме',()=>modal.close()))
 }
}
function outline(){
 show('Linux  /  49 уроков','От подножия до вершины','<small>Выбери главу, чтобы увидеть её итог. Для наглядности задачи курса собраны в одну учебную схему DAYMAYR. В отдельных уроках используются разные серверы.</small><div class="chapterNav" style="margin-top:1.2em"></div>')
 const group=$('.chapterNav')
 for(const c of stages){
  const btn=action('<b>'+(completed(c)?'✓ ': '')+pad(c.id)+'</b>'+c.title+'<small>'+c.place+'</small>',()=>go(c.id),'')
  if(c.id===step)btn.setAttribute('aria-current','step')
  group.append(btn)
 }
 if(step>8)group.children[step-1].scrollIntoView({block:'center'})
}
function brief(){
 const c=stages[step-1]
 show('DAYMAYR Boutique  /  Глава '+pad(step),'Заявка Амины','<p>«'+c.request+'»</p><h3>Результат главы</h3><p>'+c.result+'</p>')
 contents.append(action('Посмотреть на схеме'+icon('right'),()=>inspect(c.focus)))
}
function replay(){
 pause()
 const c=stages[step-1]
 test.disabled=true
 $('#result').textContent='…'
 const el=wrap.querySelector('[data-node="'+c.focus+'"] i')
 if(!reduced.matches)el.animate([{transform:'scale(1)'},{transform:'scale(1.13)',boxShadow:'0 0 38px #52efb66b'},{transform:'scale(1)'}],{duration:850})
 checking=setTimeout(()=>{$('#result').textContent=c.output;$('#announce').textContent='Пример ответа. '+c.output;test.disabled=false},reduced.matches?0:690)
}
function enlarge(){
 const on=$('#frame').classList.toggle('expanded')
 $('#focusBtn').title=on?'Вернуться к маршруту':'Развернуть схему'
 $('#focusBtn').setAttribute('aria-label',$('#focusBtn').title)
 $('#focusBtn').innerHTML=icon(on?'tiny':'maximize')
 placeGraph(false)
}
autoBtn.onclick=autoplay;previous.onclick=()=>go(step-1);next.onclick=()=>go(step===15?1:step+1)
$('#focusBtn').onclick=enlarge;$('#brief').onclick=brief;$('#chaptersBtn').onclick=outline
$('#explore').onclick=()=>step===15?toggleTrace():inspect(stages[step-1].focus)
$('#dismiss').onclick=()=>modal.close()
test.onclick=replay
modal.addEventListener('click',e=>{
 const r=modal.getBoundingClientRect()
 if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
})
root.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||modal.open)return
 if(e.key==='ArrowRight'&&step<15)go(step+1)
 else if(e.key==='ArrowLeft'&&step>1)go(step-1)
 else if(e.key==='Home')go(1)
 else if(e.key==='End')go(15)
 else if(e.key==='Escape'&&$('#frame').classList.contains('expanded'))enlarge()
 else if(e.key===' '&&root.activeElement===$('#frame'))autoplay()
 else return
 e.preventDefault()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal})
function resetLayout(){placeGraph(false)}
window.addEventListener('resize',resetLayout,{signal})
window.addEventListener('storage',()=>progress(stages[step-1]),{signal})
$('#exit').onclick=close
signal.addEventListener('abort',()=>{
 pause()
 clearTimeout(traceTimer)
 clearTimeout(checking)
 transitionId++
 if(modal.open)modal.close()
})
pause();change(initial,false)
$('#exit').focus({preventScroll:true})
document.fonts.ready.then(()=>{if(!signal.aborted)resetLayout()})
if(advance)climbTimer=setTimeout(()=>change(initial+1),reduced.matches?0:450)
