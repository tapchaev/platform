// Server-side only. Follow one reference route through the same in-memory
// models as the trainer. No profile, course book, shell, or storage is involved.
import {lessons as networks,place as networkPlace} from '../school/net/lessons.mjs'
import {lessons as apps,place as appPlace} from '../school/app/lessons.mjs'
import {advance,begin,netTraining as training,run,seat} from '../school/net/engine.mjs'
import {explain,explainer} from '../school/net/words.mjs'
import {words} from '../school/app/words.mjs'

const appExplain=explainer(words)
const lines=(...values)=>values.filter(Boolean).join('\n')
const paragraphs=(...values)=>values.filter(Boolean).join('\n\n')
const dots=values=>values.map(value=>'• '+value).join('\n')
const list=values=>values.length<2?values[0]:values.map((v,i)=>(i+1)+'. '+v).join('\n')
const choices=values=>values.length>1?values.join('  /  '):''
const labels=rows=>rows.map(([,label])=>label)
const at=(label,action)=>label?label+' · '+action:action

function commandHint(beat,net){
  if(beat.hint)return beat.hint
  const parts=beat.parts||(net?explain:appExplain)(beat.cmd)
  const detail=parts?.[0]?.[1]
  if(!detail)throw Error('Missing command explanation')
  if(detail==='что сейчас со службой')return 'Вспомни, как узнать текущее состояние службы.'
  if(detail.startsWith('адреса интерфейсов'))return 'Нужен краткий список адресов интерфейсов. Ключ `-br` сокращает вывод.'
  if(!/^[а-яё]+(?:ть|ти)(?=[\s,]|$)/u.test(detail))return /[.!?]$/.test(detail)?detail:detail+'.'
  return 'Вспомни, как '+detail+'.'
}

function command(lesson,step,s,beat){
  const net=lesson.network===true
  const terminal=net?seat(lesson,s):beat.at
  const places=(step.scheme||lesson.scheme)?.nodes
  const label=net?places?.find(node=>node.ns===terminal)?.name||terminal||'Главная машина':terminal
  const next=net?run(lesson,s,beat.cmd):lesson.run(s,beat.cmd,run)
  const entry=next.log.at(-1)
  if(next.error||entry?.slip||entry?.cmd!==beat.cmd||typeof entry.out!=='string'||next.done.length!==s.done.length+1)
    throw Error('Invalid command transition in '+step.title)
  return {
    next,
    prompt:beat.task||beat.goal,
    hint:commandHint(beat,net),
    answer:at(label,beat.cmd),
    output:lines(entry.out||'Команда выполнена без вывода.',next.note)
  }
}

// Supply the measurements visible on the interactive board. Do not copy
// the whole scene state or its neighbouring tasks into the response.
function evidence(lesson,step,s){
  const model=s.net
  const scheme=step.scheme||lesson.scheme
  if(step.typo)return lines('В терминале Аслана',step.typo,'bash: pong: command not found')
  if(step.play==='timing')return lines('Замеры времени',...lesson.way.map(([name,from,to])=>name+' · '+from+'–'+to+' мс'))
  if(step.play==='clients')return lines('Карточка товара · 51514 → 443','Корзина · 51515 → 443')
  if(step.play==='nat')return lines('Адрес и порт до и после замены','10.0.1.1:38182 → 10.0.2.254:38182','10.0.1.2:38182 → 10.0.2.254:48182')
  if(step.play==='filter')return 'До пробы у правила DROP '+model.startHits+' совпадений.'
  if(step.play==='pieces'&&step.carry)return 'У получателя есть части '+model.received.join(', ')+'.'
  if(model.before)return 'До обновления сервер слушал TCP-порты '+model.before.join(', ')+'.'
  if(lesson.id===9&&model.trial&&!step.final){
    const sample=model.trial.map(packet=>packet.split('\n')[1]?.trim()).filter(Boolean)
    return 'После одной только смены порта на TCP 443\n'+sample.join(' ')
  }
  if(lesson.id===6&&s.step===0)return scheme.nodes.map(n=>n.name+' · '+n.ip[1]).join('\n')
  if(lesson.id===1&&s.step===1)return scheme.nodes.map(n=>n.name+' · '+n.ip[1]).join('\n')
}

function observation(step,next,id){
  const model=next.net
  switch(step.play){
    case 'knock':{
      const [port,label,trace,status]=step.with.doors.find(([key])=>key===id)
      return lines(port+'/tcp · '+label+' · '+status,...trace.map(([,event,note])=>event+' — '+note))
    }
    case 'spy':{
      const tag='tag='+model.marker
      return lines('На промежуточном узле · '+(step.with.mode==='https'?'зашифрованные данные':tag),'В магазине · '+tag)
    }
    case 'delivery':return 'ACK '+(model.ack||model.first||id)
    case 'pieces':return next.step===0?
      'Потерялась часть '+id+'.':'У получателя теперь есть части '+model.received.join(', ')+'.'
    case 'policy':if(id==='check'&&model.web!==undefined)return lines(
      'TCP 8443 · '+(model.web?'соединение установлено':'недоступен'),
      'TCP 5432 · '+(model.blocked?'нет ответа, DROP +'+model.dropped:'соединение установлено'))
      break
    case 'order':{
      const [event]=step.with.lines[next.moves.length-1]
      if(!step.with.sides)return event
      break
    }
    case 'journey':if(Number.isFinite(model.elapsed))return 'От начала запроса прошло '+model.elapsed+' мс.'
  }
}

function networkChoice(lesson,step,s){
  const task=training.task(lesson,s)
  const id=task.answers?.[0]??(task.answer==='*'?task.options[0]?.[0]:task.answer)
  const answer=task.input?id:task.options.find(([key])=>key===id)?.[1]
  const next=training.move(lesson,s,id)
  if(!answer||next.error||next.moves.length!==s.moves.length+1)throw Error('Invalid scene in '+step.title)
  const clue=step.play==='pieces'?(s.step===0?'Для опыта подойдут две разные части.':'Сравни список полученных частей с номерами от 1 до 8.'):
    step.play==='timing'?'Вычти время начала каждого этапа из времени его окончания.':task.hint
  const display=observation(step,next,id)
  const ordering=step.play==='order'
  const finish=ordering&&task.last&&step.with.finish
  let prompt=lines(task.prompt,task.input?'':choices(labels(task.options)))
  if(ordering&&!s.moves.length)prompt=lines('Восстанови порядок событий.',dots(labels(task.options)))
  if(s.moves.length&&(ordering&&!finish||['knock','pieces'].includes(step.play)))prompt=''
  if(step.play==='pieces'&&!s.moves.length)prompt=step.carry?'Какие части нужно отправить повторно?':'Какие две части пропадут?'
  if(step.play==='knock'&&!s.moves.length)prompt='Порты для сравнения · '+labels(task.options).join(', ')
  let selected=answer
  if(step.play==='repair'&&!s.moves.length)selected='Начальная гипотеза — '+answer.toLowerCase()+'.'
  if(step.play==='pieces')selected='Часть '+answer
  if(step.play==='delivery')selected='ACK '+answer
  return {
    next,prompt,hint:clue,answer:selected,
    output:lines(display,display===next.note?null:next.note)
  }
}

function appChoice(lesson,step,s){
  const data=step.with
  let index,prompt,answer,hint,output
  if(step.pick){
    index=step.right
    prompt=lines(step.ask,choices(step.pick))
    answer=step.pick[index]
    hint=step.no
  }else if(step.play==='order'){
    index=s.placed||0
    const [,label,detail]=data.lines[index]
    prompt=index?'':lines('Расположи действия по порядку.',dots(data.show.map(i=>data.lines[i].slice(1).join(' — '))))
    answer=detail?label+' — '+detail:label
    hint=data.no[index]
  }else if(step.play==='sort'){
    const [item,bin,why]=data.items[s.queue?.[0]??0]
    index=data.bins.findIndex(([key])=>key===bin)
    prompt=item
    answer=item+' → '+data.bins[index][1]
    hint=data.bins.map(([,name,note])=>name+' — '+note).join('\n')
    output=why
  }else throw Error('Unknown application task in '+step.title)
  const next=lesson.choose(s,index)
  if(next===s||next.miss||next.wrong!=null||next.lastChoice?.right===false)throw Error('Invalid application choice in '+step.title)
  return {next,prompt,answer,hint,output}
}

function format(lesson,step,initial,rows){
  const net=lesson.network===true
  const terms=step.terms?.map(([term,text])=>term+' — '+text).join('\n')
  const prompts=rows.map(row=>row.prompt).filter(Boolean)
  const staged=step.phases&&!rows[0].prompt
  if(staged)prompts.unshift(step.say)
  const headings=step.play==='sort'&&!net?lines(step.with.ask,choices(labels(step.with.bins))):''
  const text=paragraphs(
    initial.step===0&&paragraphs(lesson.request,lesson.goal),
    !staged&&step.say,terms,step.excerpt,net&&evidence(lesson,step,initial),headings,step.play==='order'?paragraphs(...prompts):list(prompts))
  const hints=[...new Set(rows.map(r=>r.hint).filter(Boolean))]
  if(step.play==='ports'&&initial.step===0)hints.push(lesson.ports.map(([port,name])=>port+' · '+name).join('\n'))
  const answers=rows.map(row=>row.answer)
  const alternate=step.anyOrder||['pieces','knock','repair'].includes(step.play)||step.play==='spy'&&!initial.step
  const answer=lines(alternate&&'Один из вариантов',list(answers))
  const outputs=rows.flatMap((row,i)=>row.output?[rows.length===1?row.output:(i+1)+'. '+row.output]:[])
  // A standalone replay has no link to the next chapter.
  const conclusion=step.after.replace(' В следующем уроке используешь вторую настройку этой службы — порт.','')
  return {title:step.title,text,hint:lines(...hints),answer,output:paragraphs(...outputs,conclusion)}
}

export function scenarioCopy(track,id){
  if(!Number.isSafeInteger(id)||!['net','app'].includes(track))return null
  const net=track==='net',lesson=(net?networks:apps).find(l=>l.id===id)
  if(!lesson)return null
  let state=net?training.start(lesson):begin()
  const steps=lesson.steps.map((step,i)=>{
    const initial=state,rows=[]
    if(initial.step!==i)throw Error('Out of sequence in '+lesson.title)
    while(!state.won){
      if(rows.length>=32)throw Error('Unfinished task in '+step.title)
      const beat=net?training.beat(step,state):lesson.action(state)
      const row=beat?command(lesson,step,state,beat):net?networkChoice(lesson,step,state):appChoice(lesson,step,state)
      const phase=step.phases?.[rows.length]
      row.prompt=lines(phase?.label,phase?.say,row.prompt)
      rows.push({prompt:row.prompt,hint:row.hint,answer:row.answer,output:row.output})
      state=row.next
    }
    if(net&&step.check&&!step.check(state.net))throw Error('Failed scene in '+step.title)
    if(i+1<lesson.steps.length)state=net?training.next(lesson,state):lesson.advance(state,advance(state))
    return format(lesson,step,initial,rows)
  })
  return {
    title:lesson.title,number:(net?networkPlace:appPlace)(id),steps,
    summary:lines('Что стоит повторить самостоятельно',dots(lesson.can))
  }
}
