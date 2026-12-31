// The student's account in the browser. Embedded verbatim in the course.
// The browser stays the working copy, so a lesson never waits for the network.
// Progress goes to the account a few seconds after a change and comes back when
// the student returns to the tab. Merging follows the rules of a progress file.
export function createAccount(win,backup,{normalize,erase,apply,restart=()=>{},every=5000}){
  const mark='cyborg.account.v1',call=(method,at,body)=>win.fetch('/api/'+at,{method,credentials:'same-origin',cache:'no-store',
    ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:win.AbortSignal?.timeout?.(12000)})
  // off: no accounts here. out: can sign in. ask: two people. in, late: signed in, saved or waiting for the network.
  let state={now:'off'},known=0,sent='',running=null,timer=0
  const heard=new Set()
  const tell=next=>{state=next;for(const f of heard)f()}
  const read=()=>{try{return JSON.parse(win.localStorage.getItem(mark))}catch{return null}}
  const keep=value=>{try{value?win.localStorage.setItem(mark,JSON.stringify(value)):win.localStorage.removeItem(mark)}catch{}}
  // The time of saving is not a change.
  const content=text=>JSON.stringify(JSON.parse(text).data)
  const empty=()=>{const all=backup.open(backup.save()).here;return !all.lessons&&!all.net&&!all.works}
  async function json(res){
    if(res.status===401){keep(null);stop();tell({now:'out',lost:true});throw Error('login')}
    if(!res.ok||!/json/.test(res.headers.get('content-type')||''))throw Error('answer '+res.status)
    return res.json()
  }
  function take(got){
    known=got.version
    if(got.progress){
      const opened=backup.open(got.progress)
      if(!opened.error&&backup.news(opened)&&backup.add(opened))apply()
    }
    sent=content(backup.save())
  }
  // One exchange at a time; whatever changes meanwhile goes with the next one.
  function exchange(force){
    if(running)return running
    if(!['in','late'].includes(state.now))return Promise.resolve(false)
    const text=backup.save()
    if(!force&&state.now==='in'&&content(text)===sent)return Promise.resolve(true)
    running=call('PUT','progress',{progress:text}).then(json).then(got=>{take(got);tell({now:'in',changed:got.changed});return true})
      .catch(()=>{if(state.now==='in')tell({...state,now:'late'});return false}).finally(()=>{running=null})
    return running
  }
  async function look(){
    if(state.now==='late')return exchange()
    if(state.now!=='in')return
    try{const me=await json(await call('GET','me'));if(!me.in)return keep(null),stop(),tell({now:'out',lost:true});if(me.version!==known)await exchange(true)}catch{}
  }
  const wake=()=>{if(win.document.visibilityState==='visible')look();else exchange()}
  function stop(){win.clearInterval(timer);timer=0;win.document.removeEventListener('visibilitychange',wake)}
  function begin(){
    keep({since:read()?.since||Date.now()})
    // Never promise «сохранено» before the account has answered.
    tell({now:'late',changed:state.changed})
    if(!timer){timer=win.setInterval(()=>exchange(),every);win.document.addEventListener('visibilitychange',wake)}
    return exchange(true)
  }
  // Called on every start of the course. Nobody without an account is asked over the network
  // until the Cabinet or the end of a lesson wants to offer one.
  async function open(wanted=false){
    if(state.now!=='off'||!wanted&&!read())return state
    let me
    try{me=await json(await call('GET','me'))}catch(e){
      if(read()&&state.now==='off')await begin()
      return state
    }
    if(!me.in){const lost=!!read();keep(null);tell({now:'out',lost});return state}
    state={now:'off',changed:me.changed}
    if(!read()&&me.version&&!empty()){
      // Progress made here before the sign-in may belong to somebody else.
      const got=await json(await call('GET','progress')).catch(()=>null)
      const theirs=got?.progress&&backup.open(got.progress)
      if(!got||theirs?.error){tell({now:'off'});return state}
      const names={account:normalize(theirs?.name),here:normalize(theirs?.mine)}
      if(theirs&&backup.news(theirs)&&!(names.account&&names.account===names.here)){tell({now:'ask',names,account:theirs.file,here:theirs.here});return state}
    }
    await begin()
    return state
  }
  // The answer to «Чей это прогресс?»: add what is here, or leave only the account.
  async function settle(mine){
    if(state.now!=='ask')return
    if(!mine){
      // The open page still remembers the other person, so it starts anew and asks the account then.
      erase();keep({since:Date.now()});state={now:'off'}
      return restart()
    }
    await begin()
  }
  async function leave(anyway=false,everywhere=false){
    if(!await exchange(true)&&!anyway)return false
    try{await json(await call('POST',everywhere?'logout-everywhere':'logout'))}catch{return false}
    stop();keep(null);erase()
    tell({now:'out'})
    restart('left')
    return true
  }
  // The account goes, the progress in this browser stays with the student.
  async function forget(){
    try{await json(await call('POST','forget',{confirm:true}))}catch{return false}
    stop();keep(null);tell({now:'out'})
    return true
  }
  return {open,settle,leave,forget,exchange,look,href:(next='/profile')=>'/api/login?next='+encodeURIComponent(next),
    get:()=>state,listen:f=>{heard.add(f);return ()=>heard.delete(f)}}
}
