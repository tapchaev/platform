// A row is [goal, target, clue, controls, result, route]. For an investigation
// the row can instead be derived from measurements, including a failed probe.
export function sceneTask(lesson,s){
  const step=lesson.steps[s.step],data=step.with,n=s.moves.length
  if(step.play==='order'){
    const {lines,show,no}=data,last=n===lines.length-1
    // The final event has no remaining neighbours to choose between.
    // Ask what completes the exchange, preserving the original answer ID.
    const finish=last?data.finish:null
    return {prompt:finish?.prompt||(n?'Что дальше?':'С чего начать?'),answer:String(n),hint:no[n],
      options:finish?.options||show.filter(i=>i>=n).map(i=>[String(i),lines[i][1]]),note:lines[n]?.[2],last}
  }
  const row=data.task?data.task(s.net,s.moves):data.rows[n]
  if(!row)return {}
  const [prompt,target,hint,choices,note,trip]=row
  const options=(choices||data.options||[]).map(o=>Array.isArray(o)?[String(o[0]),o[1],o[2]]:[String(o),String(o)])
    .filter(([key])=>!(step.level&&Number(key)<step.level||s.net.tickets?.includes(key)))
  // Several missing parts can be restored in either order. The board keeps
  // all its controls, including the parts the receiver already has.
  const answers=Array.isArray(target)?target.map(String):null
  const answer=answers?(answers.length===1?answers[0]:'*'):String(target)
  return {prompt,answer,answers,hint,options,note,trip,last:n+1===(data.count||data.rows?.length),input:data.input}
}
export function sceneTurn(lesson,s,id){
  const step=lesson.steps[s.step],data=step.with,task=sceneTask(lesson,s)
  if(task.input){
    if(!/^\d{1,8}$/.test(id))return {error:'Введи только цифры, без букв и знаков.'}
    id=String(Number(id))
  }else if(!task.options.some(([key])=>key===id))return {error:'Выбери одно из доступных действий.'}
  const correct=task.answers?task.answers.includes(id):task.answer===id||task.answer==='*'
  if(!correct){
    const choice=task.options.find(([key])=>key===id)
    return {error:choice?.[2]||data.feedback?.(s.net,id,s.moves)||data.miss||task.hint,wrong:id}
  }
  const moves=s.moves.concat(id)
  const patch=data.apply?.(s.net,id,moves)||step.effect||{}
  const net={...s.net,...patch}
  const note=typeof task.note==='function'?task.note(net):task.note
  return {net,moves,won:task.last,wrong:null,note,trip:task.trip}
}
