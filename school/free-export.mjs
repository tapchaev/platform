// Input is the document from editCourse(), before the web or offline export.
// The embedded catalogue has bare keys. Treat it as data: skip complete string
// literals when quoting keys and never execute the exported React module.
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c')
function readCatalogue(source){
  return JSON.parse(source.replace(/"(?:\\.|[^"\\])*"|([,{])([a-zA-Z_$][\w$]*):/g,
    (token,prefix,key)=>key?prefix+'"'+key+'":':token))
}
function catalogueSource(groups){
  // The simulator updates the {id:...,title:...,task:...,command:...} pattern.
  // Only the explicit field names below may be emitted without quotes.
  return json(groups).replace(/"(?:\\.|[^"\\])*"/g,
    (token,index,source)=>source[index+token.length]===':'?token.slice(1,-1):token)
}

export function limitedExport(html,ids=[1,2,3,4]){
  function boundary(marker){
    const i=html.indexOf(marker)
    if(i<0||html.lastIndexOf(marker)!==i)throw Error('Missing or repeated course marker '+marker)
    return i
  }
  const start=boundary('const e0=')+'const e0='.length
  const middle=boundary(',ox='),end=boundary(',Wn={name:')
  if(start>=middle||middle>=end)throw Error('Invalid course export order')
  const groups=readCatalogue(html.slice(start,middle))
  const bodies=JSON.parse(html.slice(middle+',ox='.length,end))
  const open=new Set(ids),seen=new Set(),selected={}
  const valid=id=>Number.isInteger(id)&&id>=1&&id<=49
  if(!Array.isArray(ids)||ids.length!==open.size||!ids.every(valid))throw Error('Invalid public lesson IDs')
  if(!Array.isArray(groups)||Object.keys(bodies).length!==49)throw Error('Incomplete course export')
  const catalogue=groups.map(({id,title,category,difficulty,about,lessons})=>{
    if(!Number.isInteger(id)||!Number.isInteger(difficulty)||typeof title!=='string'||
      typeof category!=='string'||typeof about!=='string'||!Array.isArray(lessons))throw Error('Invalid course group')
    // Keep the first introduction for build.mjs. The runtime rebuilds the
    // old groups from path.mjs, so later descriptions are not required.
    return {id,title,category,difficulty,about:id===1?about:'',lessons:lessons.map(({id,title,task,command})=>{
      if(!valid(id)||seen.has(id)||typeof title!=='string'||!Object.hasOwn(bodies,id))throw Error('Invalid or repeated course lesson')
      seen.add(id)
      if(!open.has(id))return {id,title}
      const lesson=bodies[id]
      if(typeof task!=='string'||typeof command!=='string'||typeof lesson?.brief!=='string'||
        typeof lesson.project!=='string'||typeof lesson.output!=='string'||!Array.isArray(lesson.dialogue))
        throw Error('Incomplete public lesson '+id)
      selected[id]=lesson
      return {id,title,task,command}
    })}
  })
  if(seen.size!==49)throw Error('Missing course lessons')
  return html.slice(0,start)+catalogueSource(catalogue)+',ox='+json(selected)+html.slice(end)
}
