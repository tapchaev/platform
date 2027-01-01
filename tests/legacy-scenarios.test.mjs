import test from 'node:test'
import assert from 'node:assert/strict'
import {scenarioCopy} from '../server/legacy-scenarios.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {netTraining as training,begin,advance,run} from '../school/net/engine.mjs'

const courses=[['net',networks],['app',apps]]
const all=[...networks,...apps]
const nonblank=value=>typeof value==='string'&&value.trim().length>0
const copy=(track,id,index)=>scenarioCopy(track,id).steps[index-1]

function sequence(text,expected,where){
  let rest=text.toLowerCase()
  for(const item of expected){
    const value=item.toLowerCase()
    const offset=rest.indexOf(value)
    assert.ok(offset>=0,where+' · '+item.slice(0,60))
    rest=rest.slice(offset+value.length)
  }
}

// Reproduce the trainer from its own authored commands, not the strings
// produced by the replay. Both the text and the actual effects must agree.
function verifyStep(net,lesson,step,initial,view){
  const where=lesson.title+' / '+step.title
  const answers=[],outputs=[]
  let s=initial
  for(const action of step.do||[]){
    s=net?run(lesson,s,action.cmd):lesson.run(s,action.cmd,run)
    assert.ok(!s.error&&!s.log.at(-1)?.slip,where)
    assert.equal(s.log.at(-1).cmd,action.cmd,where)
    answers.push(action.cmd)
    outputs.push(s.log.at(-1).out||'Команда выполнена без вывода.')
    if(action.hint)assert.ok(view.hint.includes(action.hint),where)
    if(action.task||action.goal)assert.ok(view.text.includes(action.task||action.goal),where)
  }
  if(net){
    for(let n=0;!s.won&&n<16;n++){
      const task=training.task(lesson,s)
      const id=task.answers?.[0]??(task.answer==='*'?task.options[0][0]:task.answer)
      answers.push(task.input?id:task.options.find(([key])=>key===id)[1])
      s=training.move(lesson,s,id)
      assert.ok(!s.error,where)
      if(s.note)outputs.push(s.note)
    }
    if(step.check)assert.ok(step.check(s.net),where)
  }else if(step.pick){
    answers.push(step.pick[step.right])
    assert.ok(view.text.includes(step.ask))
    for(const choice of step.pick)assert.ok(view.text.includes(choice))
    s=lesson.choose(s,step.right)
  }else if(step.play==='order'){
    for(const [i,[,name,extra]] of step.with.lines.entries()){
      answers.push(name)
      if(extra)answers.push(extra)
      s=lesson.choose(s,i)
    }
  }else if(step.play==='sort'){
    for(const [item,key,meaning] of step.with.items){
      const index=step.with.bins.findIndex(([id])=>id===key)
      assert.ok(view.text.includes(item),where)
      answers.push(item,step.with.bins[index][1])
      outputs.push(meaning)
      s=lesson.choose(s,index)
    }
  }
  assert.ok(s.won,where)
  assert.ok(answers.length,where)
  sequence(view.answer,answers,where)
  sequence(view.output,outputs,where)
  assert.ok(view.output.includes(step.after.split(' В следующем уроке')[0]),where)
  return s
}

for(const [track,lessons] of courses)for(const [position,lesson] of lessons.entries()){
  test(track+' '+lesson.id+' · '+lesson.title+' · '+lesson.steps.length+' шагов',()=>{
    const result=scenarioCopy(track,lesson.id)
    assert.deepEqual(Object.keys(result).sort(),['number','steps','summary','title'])
    assert.equal(result.number,position+1)
    assert.equal(result.title,lesson.title)
    assert.equal(result.steps.length,lesson.steps.length)
    for(const label of [lesson.request,lesson.goal])assert.ok(result.steps[0].text.includes(label))
    for(const skill of lesson.can)assert.ok(result.summary.includes(skill))
    const text=JSON.stringify(result)
    for(const other of all)if(other!==lesson)assert.ok(!text.includes(other.title),other.title)
    assert.doesNotMatch(text,/\bundefined\b|\[object Object\]|=>|\bfunction\s*\(|\bnetTraining\b|<script|\.mjs\b|\/full\/|#\//i)
    const net=track==='net'
    let state=net?training.start(lesson):begin()
    for(const [index,step] of lesson.steps.entries()){
      const view=result.steps[index]
      assert.deepEqual(Object.keys(view).sort(),['answer','hint','output','text','title'])
      assert.ok(Object.values(view).every(nonblank))
      assert.equal(view.title,step.title)
      assert.ok(view.text.includes(step.say))
      if(step.excerpt)assert.ok(view.text.includes(step.excerpt))
      for(const phase of step.phases||[])if(phase?.say)assert.ok(view.text.includes(phase.say))
      assert.equal(state.step,index)
      state=verifyStep(net,lesson,step,state,view)
      if(index+1<lesson.steps.length){
        if(net)state=training.next(lesson,state)
        else state={...lesson.advance(state,advance(state)),log:lesson.steps[index+1].recall?[]:state.log}
      }
    }
    assert.deepEqual(scenarioCopy(track,lesson.id),result)
  })
}

test('В каталоге 15 сетевых уроков и 3 урока приложения. Постоянные ID отличаются от номеров',()=>{
  assert.equal(networks.length,15)
  assert.equal(apps.length,3)
  assert.equal(networks.reduce((sum,l)=>sum+l.steps.length,0),107)
  assert.equal(apps.reduce((sum,l)=>sum+l.steps.length,0),34)
  assert.equal(scenarioCopy('net',12).number,7)
  assert.equal(scenarioCopy('net',7).number,9)
  assert.notEqual(scenarioCopy('net',1).title,scenarioCopy('app',1).title)
  for(const track of ['linux','network','APP',null,'__proto__',{}])assert.equal(scenarioCopy(track,1),null)
  for(const id of [null,undefined,NaN,Infinity,-2,0,1.1,'1','01',[],true,16])assert.equal(scenarioCopy('net',id),null)
  assert.equal(scenarioCopy('app',4),null)
})

test('Один вызов не меняет другой. Нельзя перенести посторонний текст в модель',()=>{
  const edited=scenarioCopy('net',1)
  edited.steps[0].text='edited'
  edited.steps.pop()
  const clean=scenarioCopy('net',1)
  assert.equal(clean.steps.length,8)
  assert.ok(!clean.steps[0].text.includes('edited'))
})

test('Сохраняются пропуски, номера ACK, схема замены адресов и замеры перед выводом',()=>{
  assert.match(copy('net',12,2).text,/3, 4, 5, 6, 7, 8/)
  assert.match(copy('net',12,6).output,/ACK 7201[\s\S]*ACK 7238/)
  assert.match(copy('net',7,5).text,/10\.0\.1\.2:38182 → 10\.0\.2\.254:48182/)
  assert.match(copy('net',10,7).text,/5555, 8080, 9090/)
  assert.match(copy('net',15,3).text,/85–150 мс/)
  assert.match(copy('net',15,3).output,/65 мс/)
  assert.match(copy('net',15,5).output,/12 → 13[\s\S]*200 OK/)
})

test('Диаграммы, разные исходы подключения, две вкладки и отрывок конфигурации читаются в тексте',()=>{
  assert.match(copy('net',13,2).text,/51514 → 443[\s\S]*51515 → 443/)
  sequence(copy('net',13,4).output,['succeeded','Connection refused','timed out'],'порты')
  assert.match(copy('net',14,2).output,/зашифрованные данные[\s\S]*tag=COAT-17/)
  assert.match(copy('app',1,2).answer,/Первое окно[\s\S]*Второе окно/)
  assert.match(copy('app',3,4).text,/proxy_pass[\s\S]*proxy_set_header/)
})
