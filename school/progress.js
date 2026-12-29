function createLinuxPath(chapters,minutes,store,criteria={},rewritten=[],talk=minutes,dev=[]){
  const key='cyborg.linux.path.v1'
  const order=chapters.flatMap(c=>c.ids)
  // The whole lesson with the work on a server, and its part in the browser.
  const time=ids=>ids.reduce((n,id)=>n+minutes[id],0)
  const talkTime=ids=>ids.reduce((n,id)=>n+talk[id],0)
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
      const value=saved.choices?.[id]
      // A completed lesson can be freely replayed at a shorter position.
      if(id===editing&&earned.has(id))continue
      if(id===editing){
        // A slower open tab may answer the same lesson. Preserve the furthest
        // linear answer, unless the learner explicitly starts another attempt.
        const current=profile.choices[id]||''
        if(id<=2&&Number.isInteger(saved.steps?.[id])&&saved.steps[id]>profile.steps[id])
          profile.steps[id]=saved.steps[id]
        if(typeof value!=='string'||!/^n{1,500}$/.test(value)||value.length<=current.length)continue
      }
      if(typeof value==='string'&&/^n{0,500}$/.test(value))profile.choices[id]=value
      if(Number.isInteger(saved.steps?.[id]))profile.steps[id]=saved.steps[id]
    }
    if(!editing&&order.includes(saved.last))profile.last=saved.last
    if(order.includes(saved.place))progress.place=saved.place
    if(saved.again&&typeof saved.again==='object')progress.again={...saved.again}
    if(ways.includes(saved.route))progress.route=saved.route
    if(Array.isArray(saved.checked))progress.checked=order.slice(2).filter(id=>saved.checked.includes(id))
  }
  function initialize(courses,user){
    const src=new Map(courses.flatMap(c=>c.lessons).map(l=>[l.id,l]))
    if(src.size!==49||order.some(id=>!src.has(id)))throw Error('Linux export differs from plan')
    courses.splice(0,courses.length,...chapters.map(({id,title,ids,ticket})=>({
      id,title,ticket,category:'Linux',difficulty:id<4?0:id<10?1:2,
      about:format(talkTime(ids)),lessons:ids.map(i=>src.get(i))
    })))
    profile=user
    progress.checked=[]
    renew()
    merge(read(key))
    medals=read('cyborg.linux.investigations.v1').medals||[]
    globalThis.addEventListener?.('storage',e=>{
      if(e.key===key)merge(read(key))
      if(e.key==='cyborg.linux.investigations.v1')medals=read(e.key).medals||[]
    })
    sync()
  }
  // These dialogues were written anew. A bookmark inside the old text points
  // nowhere, so an unfinished lesson starts over once. Finished ones stay finished.
  function renew(){
    const mark='cyborg.linux.topics.v1'
    try{
      // The first release of the new dialogues left a plain "1" for these nine.
      const before=store.getItem(mark),seen=before==='1'?[45,48,44,38,46,43,42,47,49]:(before||'').split(',').map(Number)
      const fresh=rewritten.filter(id=>!seen.includes(id))
      if(!fresh.length)return
      const saved=read(key),done=new Set((Array.isArray(saved.history)?saved.history:[]).map(x=>x?.id))
      const stale=fresh.filter(id=>!done.has(id)&&saved.choices?.[id])
      for(const id of stale){delete saved.choices[id];if(saved.steps)delete saved.steps[id]}
      if(stale.length)store.setItem(key,JSON.stringify(saved))
      store.setItem(mark,rewritten.join(','))
    }catch{}
  }
  function restart(id){
    if(!profile||!order.includes(id))return
    merge(read(key))
    profile.steps[id]=0
    profile.choices[id]=''
    profile.last=id
    // Tells other devices that the shorter place is the newer one.
    progress.again={...progress.again,[id]:Date.now()}
    Object.assign(progress,{steps:profile.steps,choices:profile.choices,last:id,history:profile.history})
    persist()
  }
  function sync(editing=profile?.last){
    if(!profile)return
    merge(read(key),editing)
    const {steps,choices,last,history}=profile
    Object.assign(progress,{steps,choices,last,history})
    persist()
  }
  // Real VM passes count towards the route without forging simulator XP or dialogue history.
  // Landing may render before the course. Use the same receipt boundaries as the
  // VM UI, including pre-upgrade passes, without synthesising dialogue history.
  let passedAt=id=>{
    const total=criteria[id]
    if(!Number.isInteger(total)||total<=0)return 0
    for(const source of ['earned','last']){
      const r=read('cyborg.linux.vbox.'+source+'.v1.'+id)
      if(r.example===false&&r.total===total&&r.passed===total&&
         Number.isSafeInteger(r.time)&&r.time>0&&r.time<8640000000000000)return r.time
    }
    return 0
  }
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
  // Looking at a lesson is not a bookmark. Only an answer, a command or an
  // explicit choice of the starting lesson moves the student's place.
  const answered=(id,saved)=>!!(saved.choices?.[id]||id<=2&&saved.steps?.[id])
  // These two lessons moved to an earlier place in their chapters. Whoever has
  // already passed that place is offered them before going further.
  const moved=[45,44]
  const missed=(id,done)=>moved.find(i=>i!==id&&!done.has(i)&&chapterOf(i)===chapterOf(id)&&order.indexOf(i)<order.indexOf(id))
  // The student follows either the whole course or the shorter road for people who
  // write code. Once that road is finished, the rest of the course opens after it.
  const ways=['all','dev']
  const onRoute=()=>dev.length>0&&(profile?progress:read(key)).route==='dev'
  const ahead=(list,id,free)=>list.slice(list.indexOf(id)+1).find(free)??list.find(free)
  function mine(){
    const done=completedLessons(),short=onRoute(),ids=short?dev:order,n=ids.filter(id=>done.has(id)).length
    return {dev:short,ids,done:n,total:ids.length,finished:n===ids.length,text:n+' из '+ids.length}
  }
  const place=id=>(onRoute()&&dev.includes(id)?'Шаг '+(dev.indexOf(id)+1)+' из '+dev.length+' · Урок '+number(id):
    'Глава '+chapterOf(id).id+' · Урок '+number(id)+' из '+order.length)+' · '+format(talk[id])
  function setRoute(way){
    if(!ways.includes(way))return
    if(profile)merge(read(key))
    else progress=read(key)
    const done=completedLessons(),last=profile?profile.last:progress.last
    if((progress.route||'all')!==way){
      progress.route=way
      const list=way==='dev'?dev:order
      // A lesson of this road that is already begun stays the current one.
      if(!list.includes(last)||done.has(last)||!answered(last,profile||progress)){
        const id=list.find(i=>!done.has(i))
        if(id){progress.place=progress.last=id;if(profile)profile.last=id}
      }
    }
    persist()
  }
  function nextFrom(done,saved){
    const {last}=saved
    if(onRoute()&&dev.some(id=>!done.has(id))){
      const from=dev.indexOf(dev.includes(last)?last:saved.place)
      return dev.slice(Math.max(from,0)).find(id=>!done.has(id))??dev.find(id=>!done.has(id))
    }
    const chosen=order.includes(saved.place)?saved.place:0
    const from=order.includes(last)&&(answered(last,saved)||done.has(last))?last:chosen
    if(!from)return order.find(i=>!done.has(i))
    return (done.has(from)?missed(from,done):0)||(order.slice(order.indexOf(from)).find(i=>!done.has(i))??order.find(i=>!done.has(i)))
  }
  function nextId(){
    return nextFrom(completedLessons(),profile?{...profile,place:progress.place}:read(key))
  }
  // One rule for every «Дальше» button: the next lesson that is not finished yet.
  function after(id){
    const done=completedLessons(),rest=i=>i!==id&&!done.has(i)
    if(onRoute()&&dev.some(rest))return ahead(dev,id,rest)
    return missed(id,done)??ahead(order,id,rest)
  }
  function setPlace(id){
    if(!order.includes(id))return
    if(profile)merge(read(key))
    else progress=read(key)
    // An explicit choice also replaces an older bookmark.
    progress.place=progress.last=id
    progress.route='all'
    if(profile)profile.last=id
    persist()
  }
  function start(){
    if(profile){
      const id=nextId()
      return {href:id?'#/lesson/'+id:'#/courses',begun:!!id&&!!answered(id,profile),continue:!!(completedLessons().size||onRoute()||order.some(id=>answered(id,profile))),finished:!id}
    }
    // Landing script may run before the deferred React bundle.
    const book=read('cyborg.linux.first.v1'),saved=read(key)
    const done=completedLessons()
    for(const i of [1,2])if(book[i]?.passed)done.add(i)
    const steps={...saved.steps}
    for(const i of [1,2])if(book[i]?.commands?.length)steps[i]=steps[i]||1
    const id=nextFrom(done,{...saved,steps,last:saved.last||book.last})
    return {href:id?'#/lesson/'+id:'#/courses',begun:!!id&&!!answered(id,{...saved,steps}),continue:!!(done.size||onRoute()||book[1]?.commands?.length||book[2]?.commands?.length||order.some(id=>answered(id,saved))),finished:!id}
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
  return {completedLessons,results,usePractice:lookup=>{passedAt=lookup},initialize,sync,restart,nextId,after,setPlace,setRoute,mine,place,dev,chapters,order,minutes,talk,number,pad,time,talkTime,format,chapterOf,forTicket,start,toggle,
    checked:id=>progress.checked?.includes(id),saved:()=>available,solved:id=>!!medals[id-1],updateMedals:m=>{medals=m.slice()}}
}
