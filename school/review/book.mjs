// Embedded verbatim in the offline course. The only writes are individual card records.
export function createReviewBook(cards,store,labCards=[]){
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
  function labRecord(def){
    const r=read(def.id)
    if(!r||!Number.isSafeInteger(r.at)||r.at<=0||typeof r.check!=='string'||!Object.hasOwn(def.checks,r.check))return null
    return r
  }
  function labDue(lesson,now=Date.now()){
    const def=labCards.find(c=>c.lesson===lesson)
    return !!def&&labRecord(def)?.due<=now
  }
  // One slot per practical lesson, independent of both lesson credit and ordinary cards.
  function fromLab(lesson,result){
    const def=labCards.find(c=>c.lesson===lesson)
    if(!def||!result)return false
    const {failed,passed,total,time,example}=result
    const keys=Object.keys(def.checks)
    if(example!==false||total!==keys.length||!Number.isInteger(passed)||passed<0||
       !Array.isArray(failed)||!failed.length||failed.length!==total-passed||
       !Number.isSafeInteger(time)||time<=0||time>=8640000000000000)return false
    const issues=keys.filter(k=>failed.includes(k))
    if(issues.length!==failed.length)return false
    const old=labRecord(def)
    if(old&&old.at>=time)return false
    write(def.id,{stage:0,due:time,at:time,check:issues[0]})
    return true
  }
  function plan(history,now=Date.now()){
    const learned=new Set(history.map(item=>item.id))
    const unlocked=cards.filter(c=>learned.has(c.lesson)).map(card=>({...card,record:read(card.id)}))
    for(const def of labCards){
      const record=labRecord(def)
      if(!record)continue
      const {question,answer}=def.topics.find(t=>t.keys.includes(record.check))
      unlocked.push({id:def.id,lesson:def.lesson,art:def.art,kind:'Лаборатория',lab:true,
        question,answer,why:def.checks[record.check],record})
    }
    // Missed appointments come before newly unlocked cards. Don't skip a missed day.
    const waiting=unlocked.filter(c=>c.record).sort((a,b)=>a.record.due-b.record.due)
    const ready=waiting.filter(c=>c.record.due<=now)
    const due=ready.filter(c=>c.lab).concat(ready.filter(c=>!c.lab),unlocked.filter(c=>!c.record))
    return {unlocked,due,next:waiting.find(c=>c.record.due>now)?.record.due}
  }
  function choices(card){
    const days=delays[card.record?.stage||0]
    return [
      {grade:'again',label:'Пока не помню',after:'через 10 мин'},
      {grade:'hard',label:'С трудом',after:'завтра'},
      {grade:'good',label:'Помню',after:'через '+days+(days===3?' дня':' дней')}
    ]
  }
  function rate(card,grade,now=Date.now()){
    const {id,record}=card
    // A card open in another tab may already have been scheduled there.
    const current=read(id)
    if(current?.due!==record?.due||card.lab&&current?.at!==record?.at)return false
    const stage=record?.stage||0
    const date=new Date(now)
    if(grade==='again')date.setTime(now+600000)
    else date.setDate(date.getDate()+(grade==='good'?delays[stage]:1))
    const entry={seen:now,due:+date,stage:grade==='good'?Math.min(stage+1,delays.length-1):0}
    if(card.lab)Object.assign(entry,{at:record.at,check:record.check})
    write(id,entry)
    return true
  }
  return {plan,choices,rate,fromLab,labDue,saved:()=>saved,prefix}
}
