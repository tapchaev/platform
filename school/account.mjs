// The browser stays the working copy. A local marker binds that copy to the
// account that opted in. It grants no access: the server checks the cookie.
export function createAccount(win,backup,{normalize,erase,apply,restart=()=>{},every=5000}){
  const mark='cyborg.account.v1',parked='cyborg.account.paused.v1'
  const path='cyborg.linux.path.v1',display='cyborg.linux.display.v1',topics='cyborg.linux.topics.v1'
  let state={now:'off'},known=0,sent='',running=null,opening=null,timer=0,profile='',proposed=''
  const heard=new Set()
  const tell=next=>{state=next;for(const f of heard)f()}
  const read=()=>{try{return JSON.parse(win.localStorage.getItem(mark))}catch{return null}}
  const same=()=>profile&&read()?.profile===profile
  const content=text=>JSON.stringify(JSON.parse(text).data)
  const saved=()=>same()&&content(backup.save())===sent
  function refresh(){
    // Let the course merge the actual new history before it redraws.
    const newValue=win.localStorage.getItem(path)
    if(newValue&&win.StorageEvent)win.dispatchEvent(new win.StorageEvent('storage',{key:path,newValue}))
    apply()
  }
  const fingerprint=async text=>Array.from(new Uint8Array(
    await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).join('.')
  const call=(method,at,body)=>win.fetch('/api/'+at,{method,credentials:'same-origin',cache:'no-store',
    headers:{...(at==='me'?{}:{'X-Profile':profile}),...(body?{'Content-Type':'application/json'}:{})},
    body:JSON.stringify(body),signal:win.AbortSignal?.timeout?.(12000)})
  function stop(){win.clearInterval(timer);timer=0;win.document.removeEventListener('visibilitychange',wake)}
  // The host clears all course keys and reloads other tabs. Keep the guest
  // separately, and keep offline work for its owner if the session expired.
  // Preserve drafts locally. The portable backup deliberately omits them
  // and keeps only medals for investigations.
  const draft=/^(?:borz-code-\d{1,2}|cyborg\.(?:recall\.v1\.\d{1,2}|linux\.(?:play\.v3(?:\.\d+)?|app\.v1\.resume\.\d+\.\d+|net\.v1\.practice\.2\.\d+|zahod\.v1\.[\w-]+|practice\.step\.v1\.\d+|investigations\.v1)|network\.investigations\.v2|daymayr\.shop\.v1))$/
  const short=['foto','sait','avariya','sluzhba'].map(id=>'cyborg.linux.zahod.v1.'+id)
  function switchCopy(from,to){
    const store=win.localStorage
    let tabCopy
    try{tabCopy=win.sessionStorage?.getItem(parked)}catch{}
    const copies=new Map([...JSON.parse(store.getItem(parked)||'[]'),...JSON.parse(tabCopy||'[]')])
    const entering=to!=='guest'&&!read()?.profile,revision=store.getItem(topics)
    const local=entering?Array.from({length:store.length},(_,i)=>store.key(i))
      .filter(key=>draft.test(key)).map(key=>[key,store.getItem(key)]):[]
    if(local.length){
      // Keep the original format for progress and the four short lessons
      // so a browser can return to the preceding course build.
      const other=local.filter(([key])=>!short.includes(key))
      if(other.length)copies.set('guest-local',[...new Map([...(copies.get('guest-local')||[]),...other])])
      if(other.length!==local.length)copies.set('guest-drafts',short.map(key=>store.getItem(key)))
    }
    if(from)copies.set(from,backup.save())
    const next=copies.get(to),restoring=to==='guest'
    const drafts=restoring?copies.get('guest-local')||[]:[]
    if(restoring&&copies.has('guest-drafts')){
      copies.get('guest-drafts').forEach((value,i)=>drafts.push([short[i],value]))
      copies.delete('guest-drafts')
    }
    if(restoring)copies.delete('guest-local')
    copies.delete(to)
    // Refuse a voluntary transfer before touching the guest if storage is full.
    // On expiry, release the active data and marker first to avoid needing
    // twice their space. Only a fresh login for this profile can import them.
    const pending=JSON.stringify([...copies])
    if(entering&&(from||local.length))store.setItem(parked,pending)
    if(from||restoring||read()?.profile){
      erase()
      if(revision!==null)store.setItem(topics,revision)
    }
    if(local.length){
      const clean=backup.open(backup.save()).data
      for(const [key] of local){
        if(clean.has(key)&&key.includes('.investigations.'))store.setItem(key,JSON.stringify(clean.get(key)))
        else store.removeItem(key)
      }
    }
    function restore(){
      if(next){
        const opened=backup.open(typeof next==='string'?next:JSON.stringify(next))
        if(opened.error||!backup.add(opened))throw Error('storage')
      }
      for(const [key,value] of drafts)if(draft.test(key)&&typeof value==='string')store.setItem(key,value)
    }
    // Restore the guest first. If both histories do not fit, the signed-out
    // account can use sessionStorage without displacing the guest's lessons.
    if(restoring)restore()
    if(copies.size){
      try{
        store.setItem(parked,pending)
        if(tabCopy)win.sessionStorage.removeItem(parked)
      }catch(error){
        if(!from||entering)throw error
        try{win.sessionStorage.setItem(parked,pending)}catch{
          // Quoting a whole backup twice can push it past the quota.
          copies.set(from,JSON.parse(copies.get(from)))
          store.setItem(parked,JSON.stringify([...copies]))
        }
      }
    }else{
      store.removeItem(parked)
      if(tabCopy)win.sessionStorage.removeItem(parked)
    }
    if(!restoring){
      restore()
      store.setItem(mark,JSON.stringify({profile:to}))
    }
    if(next&&!from&&!restoring)refresh()
    return local.length>0
  }
  function lost(){
    stop()
    const active=same(),out={now:'out',lost:true}
    if(active){
      try{switchCopy(saved()?null:profile,'guest')}catch{out.full=true}
    }
    tell(out)
    if(active&&!same())restart()
    return false
  }
  async function json(res){
    if(res.status===401||res.status===409){lost();throw Error('login')}
    if(!res.ok||!/json/.test(res.headers.get('content-type')||''))throw Error('answer '+res.status)
    return res.json()
  }
  function exchange(force){
    if(running)return running
    if(!['in','late'].includes(state.now))return Promise.resolve(false)
    if(!same())return Promise.resolve(lost())
    const text=backup.save()
    if(!force&&state.now==='in'&&content(text)===sent)return Promise.resolve(true)
    const before=win.localStorage.getItem(display)
    running=call('PUT','progress',{progress:text,baseVersion:known}).then(json).then(async got=>{
      if(!same())return lost()
      const dirty=content(backup.save())!==content(text)
      const opened=backup.open(got.progress)
      if(opened.error)throw Error('progress')
      const settings=opened.data.get(display)
      const replace=settings&&before===win.localStorage.getItem(display)&&JSON.stringify(settings)!==before
      if(replace||backup.news(opened)){
        if(!backup.add(opened))throw Error('storage')
        if(replace)win.localStorage.setItem(display,JSON.stringify(settings))
        refresh()
      }
      known=got.version
      sent=dirty?'':content(backup.save())
      if(sent){
        const saved=await fingerprint(sent)
        if(!same())return lost()
        win.localStorage.setItem(mark,JSON.stringify({profile,saved,version:known}))
      }
      tell({now:dirty?'late':'in',changed:got.changed})
      return true
    }).catch(()=>{if(state.now==='in')tell({...state,now:'late'});return false}).finally(()=>{running=null})
    return running
  }
  async function look(){
    if(state.now==='late')return exchange()
    if(state.now!=='in')return
    try{
      const me=await json(await call('GET','me'))
      if(!me.in||me.profile!==profile||!same())return lost()
      if(me.version!==known)await exchange(true)
    }catch{}
  }
  const wake=()=>{if(win.document.visibilityState==='visible')look();else exchange()}
  function begin(){
    tell({now:'late',changed:state.changed})
    if(!timer){
      let elapsed=0
      timer=win.setInterval(()=>{
        elapsed+=every
        if(elapsed>=60000&&win.document.visibilityState==='visible'){
          elapsed=0
          if(saved())return look()
        }
        return exchange()
      },every)
      win.document.addEventListener('visibilitychange',wake)
    }
    return exchange(true)
  }
  function open(wanted=false){
    win.addEventListener?.('storage',ownerChanged)
    if(opening)return opening
    if(state.now!=='off'||!wanted&&!read())return Promise.resolve(state)
    opening=connect().finally(()=>{opening=null})
    return opening
  }
  function ownerChanged(event){
    if(event.key===mark&&(state.now==='ask'||(read()?.profile||'')!==profile))restart()
  }
  async function connect(){
    profile=read()?.profile||''
    known=read()?.version||0
    if(profile&&read()?.saved){
      const current=content(backup.save())
      if(await fingerprint(current)===read()?.saved)sent=current
    }
    let me
    try{me=await json(await call('GET','me'))}catch{
      if(same()&&state.now==='off')await begin()
      return state
    }
    if(!me.in){if(profile)lost();else tell({now:'out',lost:false});return state}
    if(!me.profile)return state
    if(profile&&profile!==me.profile){
      if(same()){switchCopy(saved()?null:profile,me.profile);restart()}
      return state
    }
    profile=me.profile
    state={now:'off',changed:me.changed}
    if(!same()){
      const text=backup.save(),local=backup.open(text)
      if(local.error)return state
      // The course initializes a blank bookmark on the first guest visit.
      const item=local.data.get(path)
      const blank=item&&item.last===1&&!item.history.length&&!item.checked.length&&
        !Object.keys(item.steps).length&&!Object.keys(item.choices).length&&!item.again&&!item.route&&!item.place
      if(local.data.size>Number(!!blank)){
        proposed=content(text)
        const got=await json(await call('GET','progress')).catch(()=>null)
        const theirs=got?.progress&&backup.open(got.progress)
        if(!got||theirs?.error)return state
        const names={account:normalize(theirs?.name),here:normalize(local.mine)}
        tell({now:'ask',names,account:theirs?.file||{lessons:0,net:0,app:0,works:0},here:local.here})
        return state
      }
      try{
        if(switchCopy(null,profile))restart()
      }catch{tell({now:'out',full:true});return state}
    }
    await begin()
    return state
  }
  async function settle(mine){
    if(state.now!=='ask')return
    if(read()?.profile)return restart()
    const current=backup.save()
    if(mine&&content(current)!==proposed){
      const local=backup.open(current)
      if(local.error)return
      proposed=content(current)
      tell({...state,updated:true,names:{...state.names,here:normalize(local.mine)},here:local.here})
      return
    }
    let reload
    try{reload=switchCopy(mine?null:'guest',profile)}catch{tell({...state,full:true});return}
    if(!mine){state={now:'off'};return restart()}
    await begin()
    if(reload)restart()
  }
  async function leave(anyway=false,everywhere=false){
    if(!await exchange(true)&&!anyway)return false
    const leaving=content(backup.save())
    if(!same()||!anyway&&leaving!==sent)return false
    try{
      if((await json(await call('POST',everywhere?'logout-everywhere':'logout')))?.ok!==true)return false
    }catch{return false}
    stop()
    if(same())switchCopy(content(backup.save())===leaving?null:profile,'guest')
    tell({now:'out'})
    restart('left')
    return true
  }
  async function forget(onBlocked){
    if(!same())return false
    try{
      const answer=await call('POST','forget',{confirm:true})
      if(answer.status===409&&(await answer.clone().json()).error==='order'){
        onBlocked?.('order')
        return false
      }
      if((await json(answer))?.ok!==true)return false
    }catch{return false}
    stop()
    if(same()){switchCopy(null,'guest');restart()}
    tell({now:'out'})
    return true
  }
  return {open,settle,leave,forget,exchange,look,saved,href:(next='/profile')=>'/api/login?next='+encodeURIComponent(next),
    get:()=>state,profile:()=>same()?profile:'',listen:f=>{heard.add(f);return ()=>heard.delete(f)}}
}
