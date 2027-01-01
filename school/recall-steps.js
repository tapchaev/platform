// A self-check has two halves. The first one is only a gate on this screen: the
// credit, the saved history and the backups know nothing about it.
// Lessons credited by an answer whose finish has not been shown yet.
const freshCredit=new Set()
const recallFirst=(()=>{
  const tasks=RECALL_FIRST,done=new Set(),key='cyborg.recall.first'
  // A reload keeps the second assignment open. The mark lives as long as the tab.
  try{for(const id of JSON.parse(sessionStorage.getItem(key))||[])if(tasks[id])done.add(Number(id))}catch{}
  const schedules=new Set(tasks[10]?[tasks[10].command,...tasks[10].also]:[])
  let schedule
  try{if(done.has(10))schedule=sessionStorage.getItem(key+'.schedule')}catch{}
  const absolute='/home/student/project_catalog/winter/coat.jpg'
  const relative='../winter/coat.jpg'
  let linkPath=relative
  try{
    const saved=sessionStorage.getItem(key+'.link')
    if(done.has(35))linkPath=[relative,'./'+relative,absolute].includes(saved)?saved:sessionStorage.getItem(key+'.absolute')==='1'?absolute:relative
  }catch{}
  let reverse=false
  try{reverse=done.has(22)&&sessionStorage.getItem(key+'.reverse')==='1'}catch{}
  const save=()=>{try{sessionStorage.setItem(key,JSON.stringify([...done]))}catch{}}
  // The checker has remarks for the graded questions, so these get other numbers.
  const shift=1000,check=recallChecker(Object.fromEntries(Object.entries(tasks).map(([id,task])=>[Number(id)+shift,task])))
  const open=id=>!!tasks[id]&&!done.has(id)
  // Only the first task in lesson 3 lets the learner enter assets. Moving
  // succeeds without passing the task. The next question starts in the project.
  const project='~/daymayr_project',inside={...tasks[3],...tasks[3].inside}
  const checkInside=recallChecker({[shift+3]:inside})
  const move=recallChecker([
    {command:'cd assets',also:['cd ./assets','cd '+project+'/assets'],directory:'assets',output:''},
    {command:'cd ..',also:['cd ../','cd '+project,'cd '+project+'/'],output:''}
  ])
  let inAssets=false
  try{inAssets=open(3)&&sessionStorage.getItem(key+'.assets')==='1'}catch{}
  function setAssets(value){
    inAssets=value
    try{sessionStorage.setItem(key+'.assets',value?'1':'0')}catch{}
  }
  const prompt=id=>id===3?project+(inAssets?'/assets':''):'$'
  return {tasks,open,prompt,
    current:id=>id===3&&inAssets?inside:tasks[id],
    proof:id=>[tasks[id],recallTasks[id]].filter(Boolean).map(task=>task.command),mark:'\u0001',
    run(id,line){
      if(id===3&&open(3)){
        if(/^(?:sudo[ \t]+)?pwd$/.test(line.trim()))return {ok:true,output:prompt(id).replace('~','/home/student')}
        const change=move(Number(inAssets),line)
        if(change.ok){setAssets(!inAssets);return change}
      }
      const result=(id===3&&inAssets?checkInside:check)(id+shift,line)
      if(result.ok){
        if(id===3&&inAssets)setAssets(false)
        if(id===10){
          const entry=line.trim().replace(/\s+/g,' ')
          schedule=schedules.has(entry)?entry:tasks[10].command
          try{sessionStorage.setItem(key+'.schedule',schedule)}catch{}
        }
        if(id===22){
          reverse=line.indexOf('/dev/vdc1')<line.indexOf('/dev/vdb1')
          try{sessionStorage.setItem(key+'.reverse',reverse?'1':'0')}catch{}
        }
        if(id===35){
          const operand=line.replace(/['"]/g,'')
          linkPath=operand.includes('./'+relative)?'./'+relative:operand.includes(relative)?relative:absolute
          try{sessionStorage.setItem(key+'.link',linkPath)}catch{}
        }
        done.add(id);save()
      }
      else if(checkRecall(id,line)?.ok||line.trim()===recallTasks[id].command)
        return {ok:false,error:'Это пригодится во втором задании. Сначала выполни первое.'}
      return result
    },
    output(id,text){
      if(id===10&&schedules.has(schedule))return schedule
      if(id===22&&reverse)return text.replace('vdc1[1] vdb1[0]','vdb1[1] vdc1[0]')
        .replace(/(17|33)( +[01] +active sync +\/dev\/vd)([bc])1/g,(_,minor,middle,disk)=>disk==='b'?'33'+middle+'c1':'17'+middle+'b1')
      return id===35?text.replace('18 Nov',linkPath.length+' Nov').replace(relative,linkPath):text
    },
    reset(id){if(id===3)setAssets(false);done.delete(id);save()}}
})()
