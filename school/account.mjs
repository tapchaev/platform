// The browser stays the working copy. A local marker binds that copy to the
// account that opted in. It grants no access: the server checks the cookie.
export function createAccount(win,backup,{normalize,erase,apply,restart=()=>{},every=5000}){
  const mark='cyborg.account.v1',parked='cyborg.account.paused.v1'
  let state={now:'off'},known=0,sent='',running=null,opening=null,timer=0,profile=''
  const heard=new Set()
  const tell=next=>{state=next;for(const f of heard)f()}
  const read=()=>{try{return JSON.parse(win.localStorage.getItem(mark))}catch{return null}}
  const same=()=>profile&&read()?.profile===profile
  const content=text=>JSON.stringify(JSON.parse(text).data)
  const fingerprint=async text=>Array.from(new Uint8Array(
    await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).join('.')
  const call=(method,at,body)=>win.fetch('/api/'+at,{method,credentials:'same-origin',cache:'no-store',
    headers:{...(at==='me'?{}:{'X-Profile':profile}),...(body?{'Content-Type':'application/json'}:{})},
    body:JSON.stringify(body),signal:win.AbortSignal?.timeout?.(12000)})
  function stop(){win.clearInterval(timer);timer=0;win.document.removeEventListener('visibilitychange',wake)}
  // The host clears all course keys and reloads other tabs. Keep the guest
  // separately, and keep offline work for its owner if the session expired.
  // Local-only guest drafts are outside the server backup format.
  const drafts=['foto','sait','avariya','sluzhba'].map(id=>'cyborg.linux.zahod.v1.'+id)
  function parkDrafts(store,copies){
    const values=drafts.map(key=>store.getItem(key))
    if(!values.some(v=>v!==null))return
    copies.set('guest-drafts',values)
    store.setItem(parked,JSON.stringify([...copies]))
    for(const key of drafts)store.removeItem(key)
  }
  function switchCopy(from,to){
    const store=win.localStorage,copies=new Map(JSON.parse(store.getItem(parked)||'[]'))
    if(to!=='guest'&&!read()?.profile)parkDrafts(store,copies)
    if(from)copies.set(from,backup.save())
    const next=copies.get(to)
    copies.delete(to)
    if(from||to==='guest'||read()?.profile){
      // Refuse to clear the active copy if there is no space to park it.
      if(from){
        if(backup.open(copies.get(from)).error)throw Error('storage')
        store.setItem(parked,JSON.stringify([...copies]))
      }
      erase()
    }
    if(to==='guest'&&copies.has('guest-drafts')){
      const values=copies.get('guest-drafts')
      drafts.forEach((key,i)=>{if(typeof values[i]==='string')store.setItem(key,values[i])})
      copies.delete('guest-drafts')
    }
    if(copies.size)store.setItem(parked,JSON.stringify([...copies]))
    else store.removeItem(parked)
    if(next&&!backup.add(backup.open(next)))throw Error('storage')
    if(to!=='guest')store.setItem(mark,JSON.stringify({profile:to}))
    if(next&&!from&&to!=='guest')apply()
  }
  function lost(){
    stop()
    if(same()){switchCopy(content(backup.save())===sent?null:profile,'guest');restart()}
    tell({now:'out',lost:true})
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
    running=call('PUT','progress',{progress:text}).then(json).then(async got=>{
      if(!same())return lost()
      const dirty=content(backup.save())!==content(text)
      const opened=backup.open(got.progress)
      if(opened.error)throw Error('progress')
      if(backup.news(opened)){
        if(!backup.add(opened))throw Error('storage')
        apply()
      }
      known=got.version
      sent=dirty?'':content(backup.save())
      if(sent){
        const saved=await fingerprint(sent)
        if(!same())return lost()
        win.localStorage.setItem(mark,JSON.stringify({profile,saved}))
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
    if(!timer){timer=win.setInterval(()=>exchange(),every);win.document.addEventListener('visibilitychange',wake)}
    return exchange(true)
  }
  function open(wanted=false){
    if(opening)return opening
    if(state.now!=='off'||!wanted&&!read())return Promise.resolve(state)
    opening=connect().finally(()=>{opening=null})
    return opening
  }
  async function connect(){
    profile=read()?.profile||''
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
      if(same()){switchCopy(content(backup.save())===sent?null:profile,me.profile);restart()}
      return state
    }
    profile=me.profile
    state={now:'off',changed:me.changed}
    if(!same()){
      const local=backup.open(backup.save())
      if(local.error)return state
      // Even one unfinished step or just a name requires explicit consent.
      if(local.data.size){
        const got=await json(await call('GET','progress')).catch(()=>null)
        const theirs=got?.progress&&backup.open(got.progress)
        if(!got||theirs?.error)return state
        const names={account:normalize(theirs?.name),here:normalize(local.mine)}
        tell({now:'ask',names,account:theirs?.file||{lessons:0,net:0,app:0,works:0},here:local.here})
        return state
      }
      switchCopy(null,profile)
    }
    await begin()
    return state
  }
  async function settle(mine){
    if(state.now!=='ask')return
    if(read()?.profile)return restart()
    if(!mine){
      switchCopy('guest',profile)
      state={now:'off'}
      return restart()
    }
    const store=win.localStorage,copies=new Map(JSON.parse(store.getItem(parked)||'[]'))
    parkDrafts(store,copies)
    if(copies.has(profile)){
      if(!backup.add(backup.open(copies.get(profile))))return
      copies.delete(profile)
      store.setItem(parked,JSON.stringify([...copies]))
      apply()
    }
    store.setItem(mark,JSON.stringify({profile}))
    await begin()
  }
  async function leave(anyway=false,everywhere=false){
    if(!await exchange(true)&&!anyway)return false
    if(!same()||!anyway&&content(backup.save())!==sent)return false
    try{await json(await call('POST',everywhere?'logout-everywhere':'logout'))}catch{return false}
    stop()
    if(same())switchCopy(null,'guest')
    tell({now:'out'})
    restart('left')
    return true
  }
  async function forget(){
    if(!same())return false
    try{
      const answer=await call('POST','forget',{confirm:true})
      if(answer.status===409)return false
      await json(answer)
    }catch{return false}
    stop()
    if(same()){
      const copies=new Map(JSON.parse(win.localStorage.getItem(parked)||'[]'))
      if(copies.has('guest')||copies.has('guest-drafts')){switchCopy(null,'guest');restart()}
      else win.localStorage.removeItem(mark)
    }
    tell({now:'out'})
    return true
  }
  return {open,settle,leave,forget,exchange,look,href:(next='/profile')=>'/api/login?next='+encodeURIComponent(next),
    get:()=>state,listen:f=>{heard.add(f);return ()=>heard.delete(f)}}
}
