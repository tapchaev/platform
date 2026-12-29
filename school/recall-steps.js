// A self-check has two halves. The first one is only a gate on this screen: the
// credit, the saved history and the backups know nothing about it.
// Lessons credited by an answer whose finish has not been shown yet.
const freshCredit=new Set()
const recallFirst=(()=>{
  const tasks=RECALL_FIRST,done=new Set(),key='cyborg.recall.first'
  // A reload keeps the second assignment open. The mark lives as long as the tab.
  try{for(const id of JSON.parse(sessionStorage.getItem(key))||[])if(tasks[id])done.add(Number(id))}catch{}
  const save=()=>{try{sessionStorage.setItem(key,JSON.stringify([...done]))}catch{}}
  // The checker has remarks for the graded questions, so these get other numbers.
  const shift=1000,check=recallChecker(Object.fromEntries(Object.entries(tasks).map(([id,task])=>[Number(id)+shift,task])))
  const open=id=>!!tasks[id]&&!done.has(id)
  return {tasks,open,// Lesson 45 is done in a browser panel, so it has only the graded half.
    proof:id=>[tasks[id],recallTasks[id]].filter(Boolean).map(task=>task.command),mark:'\u0001',
    run(id,line){
      const result=check(id+shift,line)
      if(result.ok){done.add(id);save()}
      else if(checkRecall(id,line)?.ok||line.trim()===recallTasks[id].command)
        return {ok:false,error:'Это пригодится во втором задании. Сначала выполни первое.'}
      return result
    },
    reset(id){done.delete(id);save()}}
})()
