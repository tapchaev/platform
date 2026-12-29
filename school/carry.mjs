// Carries progress between the public site and DAYMAYR Lab when one opens the other.
// Nothing travels in the address. The opened page asks the tab it came from, and each side
// talks only to the other's exact origin, so an unrelated page can neither read nor add anything.
// The same rules as for a progress file apply: known keys only, and loading never removes.
export function createCarry(win,backup,normalize){
  const site='https://cyberobarg.ru',lab='http://127.0.0.1:58618'
  const type='cyborg.progress.v1',agreed='cyborg.carry.v1',mark=/([?&])carry=1(&|$)/
  const origin=win.location.origin,partner=origin===site?lab:origin===lab?site:null
  const arrived=mark.test(win.location.hash)
  // The mark is spent once. A reload or a saved bookmark must not ask again.
  if(arrived)win.history.replaceState(win.history.state,'',win.location.hash.replace(mark,(_,a,b)=>b?a:''))
  const attribute=hash=>({href:partner+'/'+hash+(hash.includes('?')?'&':'?')+'carry=1',target:'_blank',rel:'opener'})
  const link=hash=>partner?attribute(hash):{href:lab+'/'+hash,target:'_blank',rel:'noopener noreferrer'}
  // A page cannot see whether another program is running. But a Lab that has opened asks
  // for progress at once, so its silence means the browser is showing its own error page.
  const asked=new Set()
  function reach(tab,wait=5000){
    return new Promise(done=>{
      const from=win.setTimeout(()=>end(false),wait),look=()=>asked.has(tab)&&end(true)
      // Nobody has to sit the wait out: closing the error page is an answer too.
      const shut=win.setInterval(()=>tab.closed&&end(false),250)
      function end(there){win.clearTimeout(from);win.clearInterval(shut);waiting.delete(look);done(there)}
      waiting.add(look);look()
    })
  }
  const waiting=new Set()
  function answer(){
    if(!partner)return
    win.addEventListener('message',e=>{
      if(e.origin!==partner||e.data?.type!==type||e.data.ask!==true||!e.source)return
      asked.add(e.source);for(const look of [...waiting])look()
      e.source.postMessage({type,progress:backup.save()},partner)
    })
  }
  function receive(wait=6000){
    const from=win.opener
    if(!partner||!arrived||!from)return Promise.resolve(null)
    return new Promise(done=>{
      const finish=value=>{win.clearTimeout(timer);win.removeEventListener('message',hear);done(value)}
      const timer=win.setTimeout(()=>finish(null),wait)
      function hear(e){
        if(e.origin!==partner||e.source!==from||e.data?.type!==type||typeof e.data.progress!=='string')return
        const opened=backup.open(e.data.progress)
        finish(opened.error||!backup.news(opened)?null:opened)
      }
      win.addEventListener('message',hear)
      from.postMessage({type,ask:true},partner)
    })
  }
  const names=opened=>({theirs:normalize(opened.name),mine:normalize(opened.mine)})
  // Two people may share a computer. Different names always need an answer.
  const strangers=opened=>{const {theirs,mine}=names(opened);return !!theirs&&!!mine&&theirs!==mine}
  function trusted(opened){
    try{return win.localStorage.getItem(agreed)==='yes'&&!strangers(opened)}catch{return false}
  }
  function add(opened){
    if(!backup.add(opened))return false
    if(!strangers(opened))try{win.localStorage.setItem(agreed,'yes')}catch{}
    return true
  }
  return {partner,inLab:origin===lab,link,answer,reach,receive,names,strangers,trusted,add}
}
