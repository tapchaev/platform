// Same lesson IDs, sign-up handler and completion ledger as the course.
const programPath=window.linuxPath
const pathStages=programPath.chapters
const stageNames=['Подножие','Подвесной мост','Хвойный лес','Горная тропа','Водопад','Смотровая площадка','Каменные башни','Горное озеро','Ветреный гребень','Ущелье','Ледник','Над облаками','Станция связи','Последний склон','Вершина']

const ridge=$('#ridge'),picker=$('#tracks')
const directions=$('#directions')
const cards=[
 {id:'terminal',href:'#ridge',meta:'15 глав · 49 уроков',text:'Подними сервер магазина DAYMAYR и настрой мониторинг.',action:'К подножию'},
 {id:'network',href:'#networks',meta:'Тренажёр · 6 заявок',text:'Найди причину сбоя и верни команде доступ к сети.',action:'Открыть тренажёр'},
 {id:'secure',meta:'Пробная задача',text:'Проверь, как защитить учётную запись после утечки пароля.',action:'Попробовать'}
]
for(const {id,href,meta,text,action} of cards){
 const index=courses.findIndex(course=>course.id===id)
 const card=document.createElement(href?'a':'button')
 card.className='track-card'
 card.dataset.course=id
 if(href)card.href=href
 else {
   card.setAttribute('aria-haspopup','dialog')
   card.onclick=()=>showCourse(index,card)
 }
 card.innerHTML='<span class="track-art" aria-hidden="true"></span><span class="track-text">'+
   '<span class="track-meta">'+icon(id)+meta+'</span><strong>'+courses[index].name+'</strong>'+
   '<span class="track-desc">'+text+'</span><span class="track-action">'+action+icon('arrow')+'</span></span>'
 directions.append(card)
}
const soon=courses.findIndex(c=>c.level==='soon')
const upcoming=$('#upcoming')
upcoming.innerHTML=icon(courses[soon].id)+'Скоро <span>'+courses[soon].name+'</span>'
upcoming.onclick=()=>showCourse(soon,upcoming)
function renderJourney(){
 const hash=location.hash
 const baseMatch=hash.match(/^#ridge(?:\/([1-9]|1[0-5]))?$/)
 const baseOpen=!!baseMatch
 const select=hash==='#tracks'
 picker.hidden=!select
 ridge.hidden=!baseOpen
 if(!baseOpen&&!select){delete host.dataset.land;return}
 host.dataset.land=baseOpen?'ridge':'tracks'
 if(select){
   const state=programPath.start()
   directions.querySelector('[data-course="terminal"] .track-action').innerHTML=
     (state.finished?'Маршрут курса':state.continue?'Продолжить курс':'К подножию')+icon('arrow')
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
window.addEventListener('storage',()=>{if(!ridge.hidden||!picker.hidden)renderJourney()})
// The deferred lesson bundle initializes the stored profile on a direct link.
window.addEventListener('load',()=>{if(!ridge.hidden)renderJourney()})
