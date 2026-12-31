// Minutes for the part of a lesson that happens in the browser, for a beginner:
// reading, answering, typing and the self-check. Work on a server is not here.
import {chapters,minutes} from './path.mjs'
import {playLessons} from './play-lessons.mjs'
import {workshops} from './workshops/index.mjs'
const count=(text,words)=>(text.match(words)||[]).length
export function talkMinutes(){
  const activities=Object.assign({},playLessons,...Object.values(workshops).map(create=>create()))
  return Object.fromEntries(chapters.flatMap(c=>c.ids).map(id=>{
    // The first two lessons have no dialogue, only commands. They were timed whole.
    if(id<3)return [id,minutes[id]]
    let sum=4
    const recent=[]
    // Estimate, not a stopwatch. Allow four minutes for recall, 130 words
    // per minute of reading, 60 characters per minute in the terminal and
    // extra time to interpret the response. Optional notes are not required.
    for(const step of activities[id].steps){
      const prose=step.text+' '+(step.parts||[]).flat().join(' ')
      // A repeat can be retrieved with ↑. Allow five seconds to find it
      // and read it again. Count longer searches as typing the whole line.
      let seconds=step.cmd.length
      if(!step.form)for(const command of step.cmd.split(' && ')){
        if(recent.includes(command))seconds-=Math.max(0,command.length-5)
        recent.unshift(command)
        if(recent.length>2)recent.pop()
      }
      sum+=count(prose,/\S+/g)/130+seconds/60+({show:.15,goal:.35,alone:.55}[step.help])
    }
    return [id,Math.max(10,Math.round(sum/5)*5)]
  }))
}
