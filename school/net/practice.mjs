// A row is [goal, target, clue, controls, result, route]. For an investigation
// the row can instead be derived from measurements, including a failed probe.
export function sceneTask(lesson,s){
  const step=lesson.steps[s.step],data=step.with,n=s.moves.length
  if(step.play==='order'){
    const {lines,show,no}=data
    return {prompt:n?'Что дальше?':'С чего начать?',answer:String(n),hint:no[n],
      options:show.filter(i=>i>=n).map(i=>[String(i),lines[i][1]]),note:lines[n]?.[2],last:n===lines.length-1}
  }
  const row=data.task?data.task(s.net,s.moves):data.rows[n]
  if(!row)return {}
  const [prompt,target,hint,choices,note,trip]=row
  const options=(choices||data.options||[]).map(o=>Array.isArray(o)?[String(o[0]),o[1],o[2]]:[String(o),String(o)])
    .filter(([key])=>!(step.level&&Number(key)<step.level||s.net.tickets?.includes(key)))
  const answer=String(target)
  return {prompt,answer,hint,options,note,trip,last:n+1===(data.count||data.rows?.length),input:data.input}
}
export function sceneTurn(lesson,s,id){
  const step=lesson.steps[s.step],data=step.with,task=sceneTask(lesson,s)
  if(task.input){
    if(!/^\d{1,8}$/.test(id))return {error:'Введи только цифры, без букв и знаков.'}
    id=String(Number(id))
  }else if(!task.options.some(([key])=>key===id))return {error:'Выбери одно из доступных действий.'}
  if(task.answer!==id&&task.answer!=='*'){
    const choice=task.options.find(([key])=>key===id)
    return {error:choice?.[2]||data.miss||task.hint,wrong:id}
  }
  const moves=s.moves.concat(id)
  const patch=data.apply?.(s.net,id,moves)||step.effect||{}
  const net={...s.net,...patch}
  const note=typeof task.note==='function'?task.note(net):task.note
  return {net,moves,won:task.last,wrong:null,note,trip:task.trip}
}
