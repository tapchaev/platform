// Minutes for the part of a lesson that happens in the browser, for a beginner:
// reading, answering, typing and the self-check. Work on a server is not here.
import {chapters,minutes} from './path.mjs'
const count=(text,words)=>(text.match(words)||[]).length
export function talkMinutes(data){
  return Object.fromEntries(chapters.flatMap(c=>c.ids).map(id=>{
    // The first two lessons have no dialogue, only commands. They were timed whole.
    if(id<3)return [id,minutes[id]]
    let sum=4
    for(const {role,text,lead='',type} of data[id].dialogue){
      const all=lead+' '+text
      sum+=count(all,/[А-Яа-яЁё-]{2,}/g)/130+count(all,/[A-Za-z0-9_.\/:-]{2,}/g)/90+(role==='student'?.05:0)+(type?.length||0)*.3
    }
    return [id,Math.max(10,Math.round(sum/5)*5)]
  }))
}
