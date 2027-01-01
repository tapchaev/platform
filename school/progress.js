function createLinuxPath(chapters,minutes,store,criteria={},rewritten=[],talk=minutes,dev=[],pilot,freeModule=pilot?.free){
  const key='cyborg.linux.path.v1',first='cyborg.linux.first.v1'
  const order=chapters.flatMap(c=>c.ids)
  const open=pilot?.free?chapters[0].ids:order
  // The whole lesson with the work on a server, and its part in the browser.
  const time=ids=>ids.reduce((n,id)=>n+minutes[id],0)
  const talkTime=ids=>ids.reduce((n,id)=>n+talk[id],0)
  const format=m=>[m>=60?Math.floor(m/60)+' ч':'',m%60?m%60+' мин':''].filter(Boolean).join(' ')
  const chapterOf=id=>chapters.find(c=>c.ids.includes(id))
  const forTicket=ticket=>chapters.find(c=>c.ticket===ticket)
  const number=id=>order.indexOf(id)+1
  const pad=n=>String(n).padStart(2,'0')
  let available=true,profile,progress={},medals=[]
  function read(k,empty={}){
    try{return JSON.parse(store.getItem(k))||empty}catch{return empty}
  }
  function persist(value=progress){
    try{store.setItem(key,JSON.stringify(value));available=true}catch{available=false}
    const status=globalThis.document?.getElementById('path-storage')
    if(status)status.hidden=available
  }
  const validTime=t=>Number.isSafeInteger(t)&&t>0&&t<864e13
  const chronological=times=>Array.from(times,([id,time])=>({id,time})).sort((a,b)=>a.time-b.time)
  function collect(times,...histories){
    let changed=false
    for(const history of histories)for(const entry of Array.isArray(history)?history:[]){
      if(order.includes(entry?.id)&&validTime(entry.time)&&entry.time<(times.get(entry.id)??Infinity)){
        times.set(entry.id,entry.time)
        changed=true
      }
    }
    return changed
  }
  // A tab may have been open for hours. Merge already earned credit and read
  // bookmarks for the other lessons before committing this tab's action.
  function merge(saved,editing,otherHistory){
    const earned=new Map()
    collect(earned,saved.history)
    const missing=collect(earned,profile.history,otherHistory)
    profile.history.splice(0,profile.history.length,...chronological(earned))
    for(const id of order){
      const value=saved.choices?.[id]
      // A completed lesson can be freely replayed at a shorter position.
      if(id===editing&&earned.has(id))continue
      if(id===editing){
        // A slower open tab may answer the same lesson. Preserve the furthest
        // linear answer, unless the learner explicitly starts another attempt.
        const current=profile.choices[id]||''
        if(Number.isInteger(saved.steps?.[id])&&saved.steps[id]>(profile.steps[id]||0)&&
          (id<=2||saved.steps[id]>=500&&saved.steps[id]<1000&&value===current))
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
    return missing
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
    merge(initialSave())
    medals=read('cyborg.linux.investigations.v1').medals||[]
    const erasedAt=read('cyborg.forgotten',null)
    globalThis.addEventListener?.('storage',e=>{
      if(e.key===key&&e.newValue!==null){
        // A concurrent write may survive only in this event. Repair missing
        // credit once, keeping the latest bookmarks and respecting erasure.
        const saved=read(key,null)
        if(!saved||read('cyborg.forgotten',null)!==erasedAt)return
        let history
        try{history=JSON.parse(e.newValue)?.history}catch{}
        const missing=merge(saved,undefined,history)
        if(missing&&Array.isArray(saved.history))persist({...saved,history:profile.history})
      }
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
      const saved=read(key),done=new Map()
      collect(done,saved.history)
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
  // first-login.js is in the deferred bundle. Check its saved milestones here
  // too, including the old portfolio name. The current attempt may be shorter.
  function introPassed(id,commands){
    if(!Array.isArray(commands)||commands.length>12||commands.some(s=>typeof s!=='string'||s.length>150))return false
    const host=/^(hostname|uname -n|cat \/etc\/hostname)$/,pwd=/^pwd( -[LP])?$/
    const home='/home/student',sites=home+'/sites',project=sites+'/catalog',images=project+'/images'
    const goals=id===1?[host,/^(whoami|id -un)$/,pwd,host]:
      [['ls',home],['cd',sites],['mkdir',project],['cd',project],pwd,['mkdir',images],['cd',images],pwd]
    const dirs=new Set(['','/home',home,sites,home+'/documents'])
    let step=0,cwd=home
    for(const raw of commands){
      const line=raw.trim().replace(/\s+/g,' ').replace(/\bportfolio\b/g,'catalog'),goal=goals[step]
      if(Array.isArray(goal)){
        const [cmd,...args]=line.split(' ')
        if(cmd!==goal[0])continue
        const parents=cmd==='mkdir'&&args[0]==='-p'
        if(parents||cmd==='ls'&&/^-(a|l|la|al|1)$/.test(args[0]))args.shift()
        if(args.length>1||!args.length&&cmd!=='ls')continue
        const path=(args[0]||'.').replace(/^~(?=\/|$)/,home).replace(/^(["'])([^"']+)\1$/,'$2')
        let dir=path.startsWith('/')?'':cwd
        for(const part of path.split('/').filter(Boolean)){
          if(!dirs.has(dir)&&!(parents&&dir===goal[1]&&part==='.')){dir=null;break}
          if(part==='..')dir=dir.slice(0,dir.lastIndexOf('/'))
          else if(part!=='.')dir+='/'+part
        }
        if(dir!==goal[1])continue
        if(cmd==='cd')cwd=dir
        if(cmd==='mkdir')dirs.add(dir)
      }else if(!goal.test(line))continue
      if(++step===goals.length)return true
    }
    return false
  }
  function initialSave(){
    const saved=read(key),book=read(first)
    const history=Array.isArray(saved.history)?saved.history:[]
    if(!Array.isArray(book))for(const id of [1,2]){
      const record=book[id]
      if(validTime(record?.time)&&introPassed(id,record.passed))history.push({id,time:record.time})
    }
    return {...saved,history}
  }
  // Real VM passes count towards the route without forging simulator XP or dialogue history.
  // Landing may render before the course. Use the same receipt boundaries as the
  // VM UI, including pre-upgrade passes, without synthesising dialogue history.
  let passedAt=id=>{
    const total=criteria[id]
    if(!Number.isInteger(total)||total<=0)return 0
    for(const source of ['earned','last']){
      const r=read('cyborg.linux.vbox.'+source+'.v1.'+id)
      const earlier=(id===21&&total===6&&r.total===5)||(id===35&&total===5&&r.total===4)||(id===49&&total===10&&r.total===9)
      if(r.example===false&&(r.total===total||earlier)&&r.passed===r.total&&(r.failed===undefined||Array.isArray(r.failed)&&!r.failed.length)&&
         validTime(r.time))return r.time
    }
    return 0
  }
  function results(){
    const times=new Map()
    collect(times,profile?.history??initialSave().history)
    // Pilot Lab results are confirmed independently in the profile.
    if(pilot)return chronological(times)
    for(const id of order){
      const time=passedAt(id)
      if(validTime(time)&&time<(times.get(id)??Infinity))times.set(id,time)
    }
    return chronological(times)
  }
  // Looking at a lesson is not a bookmark. Only an answer, a command or an
  // explicit choice of the starting lesson moves the student's place.
  // The first action (salam) is a warm-up, before any graded command.
  function firstStarted(id,book=read(first)){
    const row=book[id]
    return [row?.commands,row?.warm].some(list=>Array.isArray(list)&&list.length>0)
  }
  // These two lessons moved to an earlier place in their chapters. Whoever has
  // already passed that place is offered them before going further.
  const moved=[45,44]
  const missed=(id,done)=>moved.find(i=>i!==id&&!done.has(i)&&chapterOf(i)===chapterOf(id)&&order.indexOf(i)<order.indexOf(id))
  // The student follows either the whole course or the shorter road for people who
  // write code. Once that road is finished, the rest of the course opens after it.
  const ways=['all','dev']
  const onRoute=()=>!pilot?.free&&dev.length>0&&(profile?progress:read(key)).route==='dev'
  const ahead=(list,id,free)=>list.slice(list.indexOf(id)+1).find(free)??list.find(free)
  function mine(){
    const done=completedLessons(),short=onRoute(),ids=short?dev:order,n=ids.filter(id=>done.has(id)).length
    return {dev:short,ids,done:n,total:ids.length,finished:n===ids.length,text:n+' из '+ids.length}
  }
  // Both headers render before the network UI loads. Count the same seven
  // lessons as the free profile without discarding history from the full course.
  function headerText(){
    if(!freeModule)return 'Linux · '+mine().text
    const done=completedLessons(),ids=chapters[0].ids,net=read('cyborg.linux.net.v1').done
    const linux=ids.filter(id=>done.has(id)).length
    const networks=[1,2,3].filter(id=>!Array.isArray(net)&&validTime(net?.[id])).length
    return 'Пройдено '+(linux+networks)+' из '+(ids.length+3)
  }
  // The shorter road counts its own lessons from one, so nobody looks for the missing ones.
  const label=id=>onRoute()&&dev.includes(id)?dev.indexOf(id)+1:number(id)
  const place=id=>(onRoute()&&dev.includes(id)?'Я пишу код · Урок '+label(id)+' из '+dev.length+' · в полном курсе '+number(id):
    'Глава '+chapterOf(id).id+' · Урок '+number(id)+' из '+order.length)+' · '+format(talk[id])
  function setRoute(way){
    if(!ways.includes(way))return
    if(profile)merge(read(key))
    else progress=read(key)
    const done=completedLessons()
    if((progress.route||'all')!==way){
      progress.route=way
      const id=(way==='dev'?dev:order).find(i=>!done.has(i))
      if(id){progress.place=progress.last=id;if(profile)profile.last=id}
    }
    persist()
  }
  // The first unfinished lesson. An answer in a distant one never moves the road:
  // it starts where the student chose to start, or at the first lesson they passed.
  function nextFrom(done,{place}){
    const free=i=>!done.has(i)
    if(onRoute()&&dev.some(free))return dev.find(free)
    const from=open.includes(place)?place:open.find(i=>done.has(i))
    return open.slice(Math.max(open.indexOf(from),0)).find(free)??open.find(free)
  }
  function nextId(){
    return nextFrom(completedLessons(),profile?progress:read(key))
  }
  // The landing page runs before netUI and appUI. These books use stable IDs,
  // but the network lesson number displayed to the learner follows the syllabus.
  function browserLesson(key,ids){
    const {done,steps}=read('cyborg.linux.'+key+'.v1')
    const index=ids.findIndex(i=>Array.isArray(done)||!validTime(done?.[i]))
    if(index<0)return
    const id=ids[index]
    return {[key]:index+1,href:'#/'+key+'/'+id,begun:Number.isInteger(steps?.[id])&&steps[id]>0,continue:true,finished:false}
  }
  function appAfter(id){
    if(!onRoute()||id!==undefined&&!dev.includes(id))return
    const linux=completedLessons()
    if(!dev.every(id=>linux.has(id)))return
    const app=browserLesson('app',[1,2,3])
    if(app)return {...app,finished:!pilot&&linux.size===order.length}
  }
  // A developer can do the application first. Any remaining Linux and
  // network lessons still count towards the same pilot programme.
  function pilotStep(){
    const short=appAfter()
    if(!short&&nextId())return
    const ids=pilot.free?pilot.net.slice(0,3):pilot.net
    const net=!short&&browserLesson('net',ids)
    if(net)return {...net,cta:'Сети · Урок '+net.net+' из '+ids.length,
      title:'Сети руками',note:'Проследи путь заказа от кассы до сервера.'}
    if(pilot.free)return {order:true,href:'/#/order?next=/lesson/'+order[open.length],continue:true,finished:false,
      cta:'Получить доступ к уроку 5',title:'Все 7 открытых уроков пройдены',note:'Войди по личному ключу или создай профиль по приглашению.'}
    const app=short||browserLesson('app',[1,2,3])
    if(app)return {...app,cta:'Своё приложение · Урок '+app.app+' из 3',
      title:'Своё приложение на сервере',note:'Запусти службу на Python, вынеси настройки в отдельный файл и подключи Nginx.'}
    return {profile:true,href:'#/profile',continue:true,finished:true,cta:'Сверить 47 работ в профиле',
      title:'Все 67 занятий в браузере пройдены',note:'Для завершения курса нужны подтверждения 47 работ. Открой «Практику на сервере» в профиле.'}
  }
  // One rule for every «Дальше» button: the next lesson that is not finished yet.
  function after(id){
    const done=completedLessons(),rest=i=>i!==id&&!done.has(i)
    if(onRoute()&&dev.some(rest))return ahead(dev,id,rest)
    return missed(id,done)??ahead(open,id,rest)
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
    const part=pilot?pilotStep():appAfter()
    if(part)return part
    // Landing script may run before the deferred React bundle.
    const book=read(first),saved=profile||read(key)
    const answered=id=>!!(saved.choices?.[id]||id<=2&&(saved.steps?.[id]||firstStarted(id,book)))
    const done=completedLessons(),id=nextFrom(done,profile?progress:saved)
    return {href:id?'#/lesson/'+id:'#/courses',begun:!!id&&answered(id),continue:!!(done.size||onRoute()||order.some(answered)),finished:!id}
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
  return {completedLessons,results,usePractice:lookup=>{passedAt=lookup},initialize,sync,restart,nextId,after,appAfter,pilot,pilotStep,setPlace,setRoute,mine,headerText,place,label,dev,chapters,order,minutes,talk,number,pad,time,talkTime,format,chapterOf,forTicket,start,firstStarted,toggle,
    checked:id=>progress.checked?.includes(id),saved:()=>available,solved:id=>!!medals[id-1],updateMedals:m=>{medals=m.slice()}}
}
