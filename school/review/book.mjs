// Embedded verbatim in the offline course. The only writes are individual question records.
export function createReviewBook(cards,store,random=Math.random){
  const prefix='cyborg.linux.review.v1.'
  const memory=new Map()
  const delays=[3,7,14,30]
  let saved=true
  function read(id){
    if(saved){
      try{
        const raw=store.getItem(prefix+id)
        if(!raw)return null
        const data=JSON.parse(raw)
        if(Number.isInteger(data?.stage)&&data.stage>=0&&data.stage<delays.length&&
          Number.isSafeInteger(data.due)&&data.due>0&&data.due<8640000000000000){
          memory.set(id,data)
          return data
        }
        return null
      }catch(e){
        if(e instanceof SyntaxError)return null
        saved=false
      }
    }
    return memory.get(id)||null
  }
  function write(id,entry){
    memory.set(id,entry)
    if(saved)try{store.setItem(prefix+id,JSON.stringify(entry))}catch{saved=false}
  }
  // Missed questions first, then the longest wait.
  const turn=(a,b)=>!!a.record.stage-!!b.record.stage||a.record.due-b.record.due
  function plan(history,now=Date.now()){
    const learned=new Set(history.map(item=>item.id))
    const unlocked=cards.filter(c=>learned.has(c.lesson)).map(card=>({...card,record:read(card.id)}))
    const waiting=unlocked.filter(c=>c.record&&c.record.due<=now).sort(turn)
    return {unlocked,waiting,fresh:unlocked.filter(c=>!c.record),missed:unlocked.filter(c=>c.record?.stage===0)}
  }
  // Three questions close a lesson: up to two of its own, the rest from earlier ones.
  function after(lesson,history,now=Date.now()){
    const {waiting,fresh}=plan(history.concat({id:lesson}),now)
    const ready=fresh.concat(waiting),own=ready.filter(c=>c.lesson===lesson)
    const past=waiting.concat(fresh).filter(c=>c.lesson!==lesson)
    return own.concat(past.slice(0,Math.max(0,3-own.length)))
  }
  // One conversation. The questions of the previous one give way to the others.
  function practice(history,asked=[],now=Date.now()){
    const {unlocked,waiting,fresh}=plan(history,now)
    const shuffled=list=>list.map(c=>[random(),c]).sort((a,b)=>a[0]-b[0]).map(([,c])=>c)
    const all=[...new Set([...waiting,...shuffled(fresh),...shuffled(unlocked)].map(c=>c.id))].map(id=>unlocked.find(c=>c.id===id))
    return all.filter(c=>!asked.includes(c.id)).concat(all.filter(c=>asked.includes(c.id))).slice(0,5)
  }
  function rate({id,record},ok,now=Date.now()){
    // The same question may already have been answered in another tab.
    const current=read(id)
    if(current?.due!==record?.due)return false
    // A right answer ahead of time proves little: the date stays.
    if(ok&&current?.due>now)return true
    const stage=current?.stage||0,date=new Date(now)
    if(ok)date.setDate(date.getDate()+delays[stage])
    write(id,{seen:now,due:+date,stage:ok?Math.min(stage+1,delays.length-1):0})
    return true
  }
  return {plan,after,practice,rate,saved:()=>saved,prefix}
}
