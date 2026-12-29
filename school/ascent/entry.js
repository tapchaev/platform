const h=React.createElement
const wide=matchMedia('(min-width:1000px)')
const completed=c=>c.ids.every(id=>historyOf().some(x=>x.id===id))
let active=null

// Looking around the map must not dispatch the lesson's open/complete actions.
function present(chapter,advance=false){
  if(!wide.matches||active)return
  const screen=document.createElement('dialog')
  screen.className='ridge-overlay'
  screen.setAttribute('aria-label','Маршрут курса')
  const container=document.createElement('div')
  screen.append(container)
  const root=container.attachShadow({mode:'open'})
  root.innerHTML=markup
  document.body.append(screen)
  const controller=new AbortController()
  const {signal}=controller
  const close=()=>{
    if(signal.aborted)return
    controller.abort()
    if(screen.open)screen.close()
    screen.remove()
    active=null
  }
  active=screen
  window.addEventListener('hashchange',close,{signal})
  wide.addEventListener('change',close,{signal})
  screen.addEventListener('close',close,{signal})
  screen.showModal()
  try{mount(root,chapter,advance,close,signal)}
  catch(e){close();throw e}
}
window.addEventListener('linux-ascent',e=>{
  if(chapters.some(c=>c.id===e.detail))present(e.detail)
})
function Open({id,chapter,variant='lesson'}){
  const c=chapter||path.chapterOf(id)
  const full=completed(c)
  if(variant==='reward'&&!full)return null
  const climb=variant==='reward'&&full&&c.id<chapters.length
  const label=climb?'Подняться к главе '+path.pad(c.id+1):
    variant==='reward'&&full?'Вершина · Путь запроса':
    'Маршрут курса'
  return h('button',{style:variant==='board'?{'--chapter-art':landscape(c.id)}:undefined,
    className:'ridge-link ridge-'+variant,type:'button','aria-haspopup':'dialog',
    onClick:event=>{event.currentTarget.focus({preventScroll:true});present(c.id,climb)}},
    h('svg',{viewBox:'0 0 24 24',width:19,height:19,fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinejoin:'round','aria-hidden':true},
      h('path',{d:'M1 19 9 5l5 8 3-5 6 11ZM7 9l2 2 2-1 2 1'})),
    label)
}
function Signal({id,s}){
  const lines=id===1?
    [['Сервер',s.step>=1&&'photo-server'],['Пользователь',s.step>=2&&'student'],['Рабочая папка',s.step>=3&&'/home/student']]:
    [['Сервер','photo-server'],['Каталог',s.dirs.includes('/home/student/sites/catalog')&&'catalog'],['Фотографии',s.dirs.includes('/home/student/sites/catalog/images')&&'images/']]
  return h('div',{className:'ridge-signal','aria-label':'Схема текущего урока'},
    ...lines.map(([label,value],i)=>h('div',{key:label,'data-ready':!!value},
      h('svg',{viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinejoin:'round','aria-hidden':true},
        h('path',{d:i===0?'M3 3h18v7H3z M3 14h18v7H3z M6 6.5h2 M6 17.5h2':
          id===1&&i===1?'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M5 21c0-9 14-9 14 0':
          'M3 5h6l3 3h9v12H3z M3 11h18'})),
      h('span',null,label),h('strong',null,value||'—'))))
}
// A short, clickable fragment of the same network above the real terminal.
function Chain({id}){
 const c=path.chapterOf(id)
 const ids=[
   ['home','site','photos'],['cover','photo'],['team','rights','photos'],
   ['client','nginx','site'],['client','nginx','logs'],['dns','nginx','app'],
   ['team','samba','catalog'],['catalog','cron','archive'],['nginx','proc'],
   ['logs','disk'],['catalog','pool'],['pool','vm','os'],
   ['phone','vm','mail'],['proc','zbx','queue'],['nginx','app','db']
 ][c.id-1]
 return h('button',{className:'ridge-chain',type:'button',onClick:()=>present(c.id),
   title:'Развернуть схему главы '+c.id,'aria-haspopup':'dialog'},
   ...ids.map(n=>h('span',{key:n},nodeInfo(n,c.id)[1])))
}
return {Open,Signal,Chain,places:stages}
