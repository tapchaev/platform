// Only the two introductory Linux exercises use this runtime. Keep the public
// examples and the common command grammar in sync with the regular trainer.
import {first} from './recall-first.mjs'
import {changes,createChecker,terminalReply,matchesPractice} from './recall.mjs'

function publicTasks(bank){
  if(!bank[3]?.command||!bank[4]?.command)throw Error('Missing introductory self-check')
  return JSON.stringify({3:bank[3],4:bank[4]}).replaceAll('<','\\u003c')
}

// Select explicit shared sections. A missing or ambiguous boundary must stop
// the export instead of pulling the rest of the full trainer into the page.
function sections(source,name){
  const at=marker=>{
    if(marker===undefined)return source.length
    const index=source.indexOf(marker)
    if(index<0||source.lastIndexOf(marker)!==index)throw Error(name+': missing or repeated '+marker)
    return index
  }
  return (from,to)=>{
    const start=at(from),end=at(to)
    if(start>=end)throw Error(name+': invalid section '+from)
    return source.slice(start,end)
  }
}

function replies(){
  const take=sections(terminalReply.toString(),'terminalReply')
  return [
    take('function terminalReply(','  if(id===32&&'),
    take('  if(/^(?:mkfs','  if(id===10&&/^(?:sudo'),
    take('  const answer=','  if(id===28&&cmd==='),
    take('  if(id===1003){','  // The prompt describes'),
    "  const project=recallTasks[id%1000]?.project",
    "  if(project&&cmd==='pwd')return answer(project,'в какой ты папке')",
    "  if(project&&['whoami','id -un'].includes(cmd))return answer('student','под каким логином ты работаешь')",
    "  if(project&&['hostname','uname -n'].includes(cmd))return answer('daymayr','как называется сервер')",
    take('  if(/[а-яё]/i.test(cmd.split')
  ].join('\n')
}

function checker(){
  const take=sections(createChecker.toString(),'createChecker')
  return [
    'const recallChecker=function createChecker(exercises){',
    take('  function tokens(','    if(exercise.editor){'),
    take('    const args=[]\n    let word=',"      }else if(ch==='\\\\'&&text[i+1]==='.'"),
    take('      }else if(ch==="\'"', "      }else if(ch==='$'&&"),
    take("      }else if(ch==='|'||",'    // Normalise only'),
    "    const verb=args[0]==='sudo'?1:0",
    take('    // A tilde expands',"    if(args[0]==='ln'&&"),
    "    if(verb&&args[1]==='ls')args.shift()",
    take('    // Recursive headings','      // A relative path is equivalent'),
    "      if(['ls','mv'].includes(args[0])&&arg.startsWith('./')&&!arg.startsWith('.//')&&!arg.startsWith('./-'))arg=arg.slice(2)||'.'",
    take('      const home=exercise.home',"    if(ex.editor==='Перенос'"),
    take('    if(!cmd||/','    if((id===1028||'),
    take('    if(/(?:^|\\s)(?:\\.\\/+)+~','    if(/\\b2\\s+>/'),
    take("    if((id===3||id===4)&&cmd==='ls')","    if(id===11&&cmd==='ls')"),
    take('    return terminalReply(id,input,ex)\n  }')
  ].join('\n')
}

// Neither introductory self-check needs the export's lesson-specific aliases.
// The router still calls these helpers for its fallback validation.
function practiceResponse(id,line,expected,output=''){
  if(!Object.hasOwn(recallTasks,id)||/[\r\n\x00]/.test(line.trim()))return null
  return line.trim().replace(/\s+/g,' ')===expected?output:null
}

function steps(file){
  const take=sections(file('school/recall-steps.js'),'recall-steps')
  return [
    take('const freshCredit=','RECALL_FIRST')+publicTasks(first)+take(',done=new Set()','  // A reload'),
    // Keep progress inherited from another edition in the same tab, without
    // opening its questions or reading any of its per-lesson answer details.
    '  try{',
    '    const saved=JSON.parse(sessionStorage.getItem(key))',
    '    if(Array.isArray(saved))for(const value of saved){',
    "      const id=typeof value==='string'&&/^[1-9]\\d*$/.test(value)?Number(value):value",
    '      if(Number.isSafeInteger(id)&&id>0)done.add(id)',
    '    }',
    '  }catch{}',
    take('  const save=','      if(id===3&&open(3)){'),
    '      if(!Object.hasOwn(tasks,id))return null',
    take('      if(id===3&&open(3)){','        if(id===10){'),
    take('        done.add(id);save()','    output(id,text){'),
    '    output:(id,text)=>text,',
    '    reset(id){if(!Object.hasOwn(tasks,id))return',
    '      if(id===3)setAssets(false)',
    '      done.delete(id);save()}}',
    '})()'
  ].join('\n')
}

export function freeRecall(file){
  return [
    'const recallTasks='+publicTasks(changes),
    replies(),checker(),
    'const checkRecall=recallChecker(recallTasks)',
    practiceResponse.toString(),matchesPractice.toString(),steps(file),''
  ].join('\n')
}
