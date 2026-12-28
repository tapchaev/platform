// Same lesson IDs, sign-up handler and completion ledger as the course.
const desktop=matchMedia('(min-width:1000px)')
const programPath=window.linuxPath
const pathStages=programPath.chapters
const stageNames=['Подножие','Подвесной мост','Хвойный лес','Горная тропа','Водопад','Смотровая площадка','Каменные башни','Горное озеро','Ветреный гребень','Ущелье','Ледник','Над облаками','Станция связи','Последний склон','Вершина']

const ridge=$('#ridge'),picker=$('#tracks')
const featured=[1,0,3]
const desc=['15 глав · 49 уроков','Тренажёр · 6 заявок','Пробная задача']
const putCard=i=>{
 const course=courses[featured[i]]
 const poster=$('.course-poster')
 poster.dataset.choice=i
 poster.querySelector('h2').textContent=course.name
 poster.querySelector('p').textContent=i===0?'Подготовь сервер DAYMAYR Boutique к запуску коллекции. Начни с терминала и дойди до собственного сервера с мониторингом.':course.about
 $('.path-meta').innerHTML=icon(course.id)+desc[i]
 for(const [j,button] of [...$('#directions').children].entries())button.setAttribute('aria-pressed',j===i)
 const action=document.createElement(i===2?'button':'a')
 action.className='primary'
 action.innerHTML=['Открыть курс','Открыть тренажёр','Попробовать'][i]+icon('arrow')
 if(i===2)action.onclick=()=>showCourse(3,action)
 else action.href=i===0?'#ridge':'#networks'
 $('#start-course').replaceChildren(action)
}
featured.forEach((index,i)=>{
 const course=courses[index],button=document.createElement('button')
 button.innerHTML=icon(course.id)+'<span><b>'+course.name+'</b><small>'+desc[i]+'</small></span>'+icon('arrow')
 button.onclick=()=>putCard(i)
 $('#directions').append(button)
})
$('.more-tracks').onclick=e=>showCourse(undefined,e.currentTarget)
$('#all-tracks').onclick=e=>showCourse(undefined,e.currentTarget)
function renderJourney(){
 const hash=location.hash
 const baseMatch=hash.match(/^#ridge(?:\/([1-9]|1[0-5]))?$/)
 const baseOpen=desktop.matches&&!!baseMatch
 const select=desktop.matches&&hash==='#tracks'
 picker.hidden=!select
 ridge.hidden=!baseOpen
 if(!baseOpen&&!select){delete host.dataset.land;return}
 host.dataset.land=baseOpen?'ridge':'tracks'
 if(select){
   putCard(0)
   $('#pick-title').focus({preventScroll:true})
   return
 }
 const done=programPath.completedLessons()
 const start=programPath.start()
 const resume=Number(start.href.split('/').at(-1))
 const c=pathStages[Number(baseMatch[1])-1]||programPath.chapterOf(resume)||pathStages.at(-1)
 const pad=programPath.pad
 const locationIndex=c.id-1
 const remain=c.ids.filter(id=>!done.has(id))
 const next=remain.includes(resume)?resume:remain[0]
 const complete=!next
 ridge.dataset.chapter=c.id
 ridge.style.setProperty('--art','var(--ridge-'+(c.id===1?'foot':c.id===2?'bridge':'chapter-'+c.id)+')')
 $('#ridge-title').textContent=c.title.replace(' к ',' к\u00a0')
 $('.ridge-code').textContent='Глава '+pad(c.id)+' / 15   ───   '+stageNames[locationIndex]
 $('.ridge-summary p').textContent='«'+c.request+'»'
 $('#launch-step').href=complete?'#/courses/'+c.id:'#/lesson/'+next
 $('#launch-step').innerHTML=(complete?'Итоги главы':remain.length<c.ids.length||start.continue&&next===resume?'Продолжить главу':'Начать главу')+icon('arrow')
 $('#open-program').href=complete?'#/courses':'#/courses/'+c.id
 $('#open-program').innerHTML=icon('list')+(complete?'Все главы':'Уроки главы · '+c.ids.length)
 const openMap=()=>window.dispatchEvent(new CustomEvent('linux-ascent',{detail:c.id}))
 $('#scheme').onclick=$('#server-pin').onclick=$('#itinerary').onclick=openMap
 $('#tally').textContent='15 глав   ·   '+(done.size?done.size+' из 49 уроков':'49 уроков')
 $('#points').replaceChildren(...pathStages.map(item=>{
   const a=document.createElement('a')
   a.href='#ridge/'+item.id
   const earned=item.ids.every(id=>done.has(id))
   a.dataset.done=earned
   a.title=item.title+(earned?' · Пройдено':'')
   a.textContent=pad(item.id)
   a.setAttribute('aria-label','Глава '+item.id+' · '+a.title)
   if(c===item)a.setAttribute('aria-current','step')
   return a
 }))
 $('#ridge-title').focus({preventScroll:true})
}
desktop.addEventListener('change',renderJourney)
window.addEventListener('storage',()=>{if(!ridge.hidden)renderJourney()})
// The deferred lesson bundle initializes the stored profile on a direct link.
window.addEventListener('load',()=>{if(!ridge.hidden)renderJourney()})
