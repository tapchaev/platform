function createLinuxPath(chapters,minutes,store){
  const key='cyborg.linux.path.v1'
  const order=chapters.flatMap(c=>c.ids)
  const time=ids=>ids.reduce((n,id)=>n+minutes[id],0)
  const format=m=>[m>=60?Math.floor(m/60)+' ч':'',m%60?m%60+' мин':''].filter(Boolean).join(' ')
  const chapterOf=id=>chapters.find(c=>c.ids.includes(id))
  const forTicket=ticket=>chapters.find(c=>c.ticket===ticket)
  const number=id=>order.indexOf(id)+1
  const pad=n=>String(n).padStart(2,'0')
  let available=true,profile,progress={},medals=[]
  function read(k){
    try{return JSON.parse(store.getItem(k))||{}}catch{return {}}
  }
  function persist(){
    try{store.setItem(key,JSON.stringify(progress));available=true}catch{available=false}
    const status=globalThis.document?.getElementById('path-storage')
    if(status)status.hidden=available
  }
  // A tab may have been open for hours. Merge already earned credit and read
  // bookmarks for the other lessons before committing this tab's action.
  function merge(saved,editing){
    const earned=new Set(profile.history.map(x=>x.id))
    for(const entry of Array.isArray(saved.history)?saved.history:[]){
      if(order.includes(entry?.id)&&Number.isFinite(entry.time)&&!earned.has(entry.id)){
        profile.history.push({id:entry.id,time:entry.time})
        earned.add(entry.id)
      }
    }
    profile.history.sort((a,b)=>a.time-b.time)
    for(const id of order){
      if(id===editing)continue
      const value=saved.choices?.[id]
      if(typeof value==='string'&&/^n{0,500}$/.test(value))profile.choices[id]=value
      if(Number.isInteger(saved.steps?.[id]))profile.steps[id]=saved.steps[id]
    }
    if(!editing&&order.includes(saved.last))profile.last=saved.last
    if(Array.isArray(saved.checked))progress.checked=order.slice(2).filter(id=>saved.checked.includes(id))
  }
  function initialize(courses,user){
    const src=new Map(courses.flatMap(c=>c.lessons).map(l=>[l.id,l]))
    if(src.size!==49||order.some(id=>!src.has(id)))throw Error('Linux export differs from plan')
    courses.splice(0,courses.length,...chapters.map(({id,title,ids,ticket})=>({
      id,title,ticket,category:'Linux',difficulty:id<4?0:id<10?1:2,
      about:format(time(ids)),lessons:ids.map(i=>src.get(i))
    })))
    profile=user
    progress.checked=[]
    merge(read(key))
    medals=read('cyborg.linux.investigations.v1').medals||[]
    globalThis.addEventListener?.('storage',e=>{
      if(e.key===key)merge(read(key))
      if(e.key==='cyborg.linux.investigations.v1')medals=read(e.key).medals||[]
    })
    sync()
  }
  function sync(editing=profile?.last){
    if(!profile)return
    merge(read(key),editing)
    const {steps,choices,last,history}=profile
    Object.assign(progress,{steps,choices,last,history})
    persist()
  }
  // Real VM passes count towards the route without forging simulator XP or dialogue history.
  let passedAt=()=>0
  function results(){
    const history=profile?.history??read(key).history
    const entries=(Array.isArray(history)?history:[]).filter(e=>order.includes(e?.id))
    const times=new Map(entries.map(e=>[e.id,e.time]))
    for(const id of order){
      const time=passedAt(id)
      if(time&&(!times.has(id)||time<times.get(id)))times.set(id,time)
    }
    return Array.from(times,([id,time])=>({id,time})).sort((a,b)=>a.time-b.time)
  }
  function nextId(){
    const done=completedLessons()
    const remaining=order.filter(i=>!done.has(i))
    if(remaining.includes(profile?.last))return profile.last
    return remaining[0]
  }
  function start(){
    if(profile){
      const id=nextId()
      return {href:id?'#/lesson/'+id:'#/courses',continue:!!(profile.history.length||Object.keys(profile.steps).length),finished:!id}
    }
    // Landing script may run before the deferred React bundle.
    const book=read('cyborg.linux.first.v1'),saved=read(key)
    const done=new Set(Array.isArray(saved.history)?saved.history.map(x=>x?.id):[])
    for(const i of [1,2])if(book[i]?.passed)done.add(i)
    const last=saved.last||book.last
    const id=order.includes(last)&&!done.has(last)?last:order.find(i=>!done.has(i))
    return {href:id?'#/lesson/'+id:'#/courses',continue:!!(done.size||book[1]?.commands?.length||book[2]?.commands?.length||Object.keys(saved.steps||{}).length),finished:!id}
  }
  function toggle(id){
    if(!order.includes(id))return
    merge(read(key))
    const list=progress.checked
    progress.checked=list.includes(id)?list.filter(i=>i!==id):list.concat(id)
    progress.last=profile.last
    persist()
  }
  function completedLessons(){
    return new Set(results().map(entry=>entry.id))
  }
  return {completedLessons,results,usePractice:lookup=>{passedAt=lookup},initialize,sync,chapters,order,minutes,number,pad,time,format,chapterOf,forTicket,start,toggle,
    checked:id=>progress.checked?.includes(id),saved:()=>available,solved:id=>!!medals[id-1],updateMedals:m=>{medals=m.slice()}}
}
