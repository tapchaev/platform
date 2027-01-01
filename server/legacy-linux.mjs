import {chapters} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workState,workEnter,workRun} from '../school/workshops/engine.mjs'

const order=chapters.flatMap(chapter=>chapter.ids)

// Read only the visible labels and values. The simulation also keeps private
// state for its checks, which is deliberately absent from the returned text.
function panelChanges(panels,previous=[]){
  const sections=[]
  for(const [i,[title,rows]] of panels.entries()){
    const prior=previous[i]
    const before=prior?.[0]===title?new Map(prior[1]):new Map()
    const changed=rows.filter(([label,value])=>before.get(label)!==value)
    if(changed.length)sections.push([title,...changed.map(([label,value])=>label+' — '+value)].join('\n'))
  }
  return sections.join('\n\n')
}

// Pipes in the reference input are a protocol between the form and the model.
// A reader should see the fields, their groups and any existing settings.
function fields(step,values,question){
  const groups=new Map(step.groups)
  const lines=[]
  for(const [i,[,label,placeholder]] of step.form.entries()){
    if(groups.has(i))lines.push(groups.get(i))
    const value=values?.[i]
    const shown=value||(question&&placeholder?'пример формата — '+placeholder:'')
    lines.push(shown?label+' — '+shown:label)
  }
  return lines.join('\n')
}

// The caller checks the learner's entitlement to this stable ID before
// requesting a copy. Nothing here reads accounts or awards progress.
export function linuxCopy(id){
  if(!Number.isInteger(id)||id<5||id>49)return null
  const chapter=chapters.find(c=>c.ids.includes(id))
  const lesson=workshops[chapter.id]()[id]
  let state=workState(lesson,0),previous
  const steps=lesson.steps.map((step,i)=>{
    const start=lesson.panels(state)
    const context=panelChanges(start,previous)
    const prompt=typeof lesson.prompt==='function'?lesson.prompt(state):lesson.prompt||'student@daymayr:~'
    const values=typeof step.values==='function'?step.values(state):step.values
    const input=step.form?fields(step,values,true):'Терминал · `'+prompt+'`'
    const hint=[step.hint,...(step.parts||[]).map(([part,why])=>'`'+part+'` — '+why)].filter(Boolean).join('\n')
    const answer=step.form?fields(step,step.cmd.split('|'),false):
      step.oneAtATime?step.cmd.split(' && ').join('\n'):step.cmd

    // A diagnostic error can itself be the required proof. Use passed, not
    // the simulated exit status. Never evaluate the reference strings.
    const result=workRun(lesson,i,state,step.cmd)
    if(!result.passed)throw Error('Не пройден эталонный шаг Linux '+id+'.'+(i+1))
    previous=lesson.panels(result.state)
    const changes=panelChanges(previous,start)
    const output=[result.out||'Тренажёр не вывел текста.',changes].filter(Boolean).join('\n\n')
    state=workEnter(lesson,i+1,result.state)
    return {title:step.name,text:[step.text,context,input].filter(Boolean).join('\n\n'),hint,answer,output}
  })
  return {title:courseTitles[id],number:order.indexOf(id)+1,steps,summary:lesson.end.join('\n')}
}
