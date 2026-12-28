import {lpicQuestions} from './lpic-questions.mjs'
import {graduateQuestions} from './lpic-graduate.mjs'
export {lpicQuestions}
export const fullLpicBank=[...lpicQuestions,...graduateQuestions]

// Bundled verbatim with the offline course. No changes to credits, XP or regular review.
export function createLpicPractice(questions,store,random=Math.random){
  const prefix='cyborg.linux.lpic1.v1.'
  const memory=new Map()
  let persistent=true
  function read(id){
    if(persistent){
      try{
        const raw=store.getItem(prefix+id)
        if(!raw)return null
        const value=JSON.parse(raw)
        if(!Number.isSafeInteger(value?.at)||value.at<=0||typeof value.ok!=='boolean')return null
        memory.set(id,value)
        return value
      }catch(error){
        if(error instanceof SyntaxError)return null
        persistent=false
      }
    }
    return memory.get(id)||null
  }
  function available(history,order=[]){
    const done=new Set(history.map(item=>item.id))
    const graduate=order.length>0&&order.every(id=>done.has(id))
    return questions.filter(q=>q.graduateOnly?graduate:done.has(q.lesson))
      .map(q=>({...q,record:read(q.id)}))
  }
  function shuffled(item){
    if(item.fill)return item
    const options=item.options.slice()
    for(let i=options.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1))
      const first=options[i]
      options[i]=options[j]
      options[j]=first
    }
    return {...item,options}
  }
  function round(items){
    // Leave the last short round short. Later rounds revisit the oldest attempts.
    const unseen=items.filter(q=>!q.record)
    const pool=unseen.length?unseen:items.slice().sort((a,b)=>a.record.at-b.record.at)
    return pool.slice(0,5).map(shuffled)
  }
  function check(item,value){
    const text=value.trim()
    return item.fill?item.fill.includes(text):text===item.answer
  }
  function save(item,ok,at=Date.now()){
    // An answer in another tab must not be overwritten by a stale round.
    if(read(item.id)?.at!==item.record?.at)return false
    const record={at:Math.max(at,(item.record?.at||0)+1),ok}
    memory.set(item.id,record)
    if(persistent)try{store.setItem(prefix+item.id,JSON.stringify(record))}catch{persistent=false}
    return true
  }
  return {available,round,check,save,prefix,saved:()=>persistent}
}
