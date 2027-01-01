import {sceneTask,sceneTurn} from './practice.mjs'
import {freshNetwork,shopResolver,simulate} from './model.mjs'
// The course terminal. It knows the commands of the lesson, accepts their usual
// spellings and says which word to check. It is not a shell and says so.
const objects={a:'addr',address:'addr',l:'link',r:'route',ro:'route',n:'neigh',neighbour:'neigh',neighbor:'neigh'}

function commandLine(line){
  const parts=[],links=[];let quote='',part=''
  for(let i=0;i<line.length;i++){
    const c=line[i]
    if(quote){if(c===quote)quote='';part+=c;continue}
    if(c==='"'||c==="'"){quote=c;part+=c;continue}
    if(c===';'||c==='&'&&line[i+1]==='&'){
      parts.push(part);links.push(c===';'?';':'&&')
      part='';if(c==='&')i++;continue
    }
    part+=c
  }
  parts.push(part)
  return {parts:parts.map(s=>s.trim()),links}
}
export function split(line){return commandLine(line).parts.filter(Boolean)}
function tidyIp(t){
  const flags=[];let i=1
  while(t[i]?.startsWith('-'))flags.push(t[i++])
  let rest=t.slice(i)
  if(flags.length===1&&flags[0]==='-n'&&rest.length>1)return ['ip','netns','exec',rest[0],...tidyIp(['ip',...rest.slice(1)])]
  if(Object.hasOwn(objects,rest[0]))rest[0]=objects[rest[0]]
  if(rest[0]==='netns'){
    if(rest[1]==='exec'&&flags.length===0)return ['ip','netns','exec',rest[2],...tidy(rest.slice(3))]
    if(rest.length===1||rest.length===2&&['ls','show'].includes(rest[1]))rest=['netns','list']
  }
  if(['s','sh','list','ls'].includes(rest[1])&&rest[0]!=='netns')rest[1]='show'
  if(rest[0]!=='neigh'&&rest[1]==='show'&&rest[2]==='dev'&&rest[3])rest.splice(2,1)
  if(rest[1]==='show'&&rest.length===2)rest.pop()
  if(rest[0]==='link'&&rest[1]==='set'&&rest[2]==='dev')rest.splice(2,1)
  if(rest[0]==='link'&&rest[1]==='add'&&rest[2]==='name')rest.splice(2,1)
  return ['ip',...flags,...rest]
}
// Keep counts and filters. Grouped short options stop at the first option
// taking a value, so -nr file and -n -r file mean the same thing.
function tidyTcpdump(t){
  const flags=new Set(),values={},filter=[]
  for(let i=1;i<t.length;i++){
    if(!/^-[A-Za-z]/.test(t[i])){filter.push(t[i]);continue}
    const group=t[i].slice(1)
    for(let j=0;j<group.length;j++){
      const k=group[j]
      if('ntA'.includes(k)){
        // A second -n also suppresses service names. Both forms leave the
        // numeric excerpts and the bytes read with -A unchanged.
        if(flags.has(k)&&k!=='n')return t
        flags.add(k)
      }else if('irwc'.includes(k)){
        if(values[k])return t
        values[k]=group.slice(j+1)||t[++i]
        if(!values[k]||values[k].startsWith('-'))return t
        break
      }else return t
    }
  }
  const out=['tcpdump']
  for(const k of 'icw')if(values[k])out.push('-'+k,values[k])
  if(values.w)flags.delete('n') // Numeric display does not change a pcap file.
  const flagsOut=(flags.has('t')?'t':'')+(flags.has('n')?'n':'')+(values.r?'r':'')
  if(flagsOut)out.push('-'+flagsOut)
  if(values.r)out.push(values.r)
  if(flags.has('A'))out.push('-A')
  return out.concat(filter)
}
function tidyProbe(t){
  const ping=t[0]==='ping',rest=[],opts={}
  for(let i=1;i<t.length;i++){
    let word=t[i]
    if(word==='-n')continue
    if(!ping&&/^-v(?:w|$)/.test(word)){
      opts.verbose=true
      if(word==='-v')continue
      word='-'+word.slice(2)
    }
    const match=(ping?/^-(c|W)(\d*)$/:/^-(w)(\d*)$/).exec(word)
    if(!match){rest.push(word);continue}
    const [,k,attached]=match,v=attached||t[++i]
    if(opts[k]||!/^[1-9]\d*$/.test(v||''))return t
    opts[k]=v
  }
  const out=[t[0]]
  if(opts.verbose)out.push('-v')
  for(const k of ['c','W','w'])if(opts[k])out.push('-'+k,opts[k])
  return out.concat(rest)
}
// Check the words in the learner's order. Only reorder valid options.
// Otherwise a perfectly good line count can look like the mistake.
function journal(t){
  const found={},extra=[],reject=error=>({tokens:t,error})
  for(let i=1;i<t.length;i++){
    const word=t[i]
    if(word==='--no-pager')continue
    const flag=/^(-u|-n)(.*)$/.exec(word)||/^(--unit|--lines)(?:=(.*))?$/.exec(word)
    if(!flag){
      const joined=/^(--unit|--lines)/.exec(word)
      if(joined)return reject('В «'+word+'» пропущен разделитель. После '+joined[1]+' поставь пробел или знак =.')
      if(word.startsWith('-'))return reject('Проверь ключ «'+word+'». Имя службы задаёт --unit, число строк — --lines.')
      extra.push(word)
      continue
    }
    const key=flag[1].startsWith('--')?flag[1]==='--unit'?'u':'n':word[1]
    const value=word.endsWith('=')?'':flag[2]||t[++i]
    if(!value||value.startsWith('-'))return reject('После '+flag[1]+' укажи '+(key==='u'?'имя службы.':'число строк.'))
    if(found[key])return reject('Параметр '+flag[1]+' указан дважды. Оставь одно значение.')
    if(key==='n'&&!/^[1-9]\d*$/.test(value))return reject('В этом задании после '+flag[1]+' нужно положительное число строк.')
    found[key]=value
  }
  // Inspect the entire command before asking for a missing option. Its
  // correct spelling and value may already follow the unexpected word.
  if(extra.length){
    const [word,next]=extra,number=word==='n'?next:word
    if(word==='status')return reject('Убери лишнее слово «status». Оно нужно для systemctl. Здесь журнал читает journalctl.')
    if(/^\d+$/.test(number||'')){
      if(found.n)return reject('Число строк уже задано. Убери лишнее число «'+extra.slice(0,word==='n'?2:1).join(' ')+'».')
      if(!/^[1-9]\d*$/.test(number))return reject('Для числа строк нужен ключ -n и положительное число.')
      return reject('Перед числом строк нужен ключ -n. Напиши -n '+number+'.')
    }
    if(!found.u&&word==='u'&&next)return reject('Перед именем службы нужен ключ -u. Поставь дефис перед u.')
    if(!found.u&&/^[\w.-]+$/.test(word)&&extra.length===1)
      return reject('Перед именем службы «'+word+'» поставь -u.')
    return reject('Проверь лишнее слово «'+word+'».')
  }
  return {tokens:['journalctl',...found.u?['-u',found.u.replace(/\.service$/,'')]:[],...found.n?['-n',found.n]:[]],...found}
}
function tidy(t){
  switch(t[0]){
    case 'ip':return tidyIp(t)
    case 'tcpdump':return tidyTcpdump(t)
    case 'ping':
    case 'nc':return tidyProbe(t)
    case 'ss':{
      const flags=t.slice(1).filter(s=>/^-[a-z]+$/.test(s)).join('').replaceAll('-','')
      return ['ss','-'+[...new Set(flags)].sort().join(''),...t.slice(1).filter(s=>!/^-[a-z]+$/.test(s))]
    }
    case 'systemctl':{
      const rest=t.slice(1).filter(s=>s!=='--no-pager').map(s=>s.replace(/\.service$/,''))
      const signal=rest.findIndex(s=>/^(-s|--signal)$/.test(s))
      const flags=signal<0?[]:['-s',(rest.splice(signal,2)[1]||'')]
      for(const s of rest.filter(s=>/^-s.|^--signal=/.test(s)))flags.push('-s',s.replace(/^-s|^--signal=/,''))
      return ['systemctl',...rest.filter(s=>!s.startsWith('-')),...rest.filter(s=>s.startsWith('-')&&!/^-s.|^--signal=/.test(s)),
        ...flags.map(s=>s==='9'?'KILL':s.replace(/^SIG/,''))]
    }
    // A local address has several names, and the quiet flags change nothing on a terminal.
    case 'curl':return ['curl',...t.slice(1).filter(s=>!/^-[sS]+$/.test(s)).map(s=>s.replace(/^http:\/\//,'').replace(/^127\.0\.0\.1(?=:|\/|$)/,'localhost').replace(/\/$/,''))]
    case 'journalctl':return journal(t).tokens
    case 'tail':return ['tail',...t.slice(1).join(' ').replace(/^-n ?(\d+)|^-(\d+)/,(_,a,b)=>'-n '+(a||b)).split(' ')]
    case 'sysctl':return t.length===3&&t[1]==='-w'&&/^[^=]+=.+$/.test(t[2])?['sysctl',t[2]]:t
    case 'traceroute':return ['traceroute',...t.slice(1).filter(s=>s!=='-n')]
    case 'dig':return t.length===3&&/^a$/i.test(t[2])?t.slice(0,2):['dig',...t.slice(1).sort()]
    case 'bridge':return t.length===2&&t[1]==='link'?['bridge','link','show']:t
    // Only the explicit TCP match in the displayed INPUT rule is optional.
    case 'iptables':return t.join(' ').replace(' -p tcp -m tcp --dport ',' -p tcp --dport ').split(' ')
    default:return t
  }
}
export function normalize(line){
  // A quoted redirect is text passed to echo. Only strip quotes around the
  // address/name pair, never around a shell operator or an entire command.
  if(/(?:^|\s)echo\s/.test(line)){
    const pair=/^(.*?\becho\s+)(["'])([\d.]+\s+[\w.-]+)\2\s*>>\s*(\/etc\/hosts)$/.exec(line.trim())
    if(pair)line=pair[1]+pair[3]+' >> '+pair[4]
    else if(/["']/.test(line))return line.trim()
  }
  const pipes=line.replace(/["']/g,'').replace(/\s*(\||>>)\s*/g,' $1 ').trim().split(/\s+\|\s+/)
  return pipes.map((part,i)=>{
    const t=part.split(/\s+/)
    if(i===0&&t[0]==='sudo')t.shift()
    return tidy(t).join(' ')
  }).join(' | ')
}
// At a node's keyboard the plain command is enough. The full form that enters
// the node from the main machine is accepted too: it is used in the homework.
const inside=(beat,cmd)=>beat.at?normalize('ip netns exec '+beat.at+' '+cmd):normalize(cmd)
const same=(beat,line)=>[beat.cmd,...beat.alt||[]].some(cmd=>normalize(cmd)===line||inside(beat,cmd)===line)
// Whose keyboard the student is using: the first unfinished command decides.
export function seat(lesson,state){
  const beats=lesson.steps[state.step]?.do
  if(!beats)return ''
  return (beats.find((_,i)=>!state.done.includes(i))||beats.at(-1)).at||''
}

export const begin=(step=0)=>({step,done:[],log:[],won:false})
export function advance(state){return begin(state.step+1)}

function advice(beats,line,raw){
  if(/^journalctl(?: |$)/.test(line)&&beats.some(b=>b.cmd.startsWith('journalctl -u '))){
    const parsed=journal(raw.trim().replace(/^sudo\s+/,'').replace(/["']/g,'').split(/\s+/))
    if(parsed.error)return parsed.error
    if(!parsed.u)return 'Выбери службу. После -u укажи её имя.'
    if(!parsed.n)return 'Служба указана. Ограничь вывод последними строками через -n и число.'
    return 'Сверь имя службы «'+parsed.u+'» и число строк «'+parsed.n+'» с заданием.'
  }
  const typed=line.split(' ')
  let best=0,missing=true,word=''
  for(const b of beats)for(const cmd of [b.cmd,...b.alt||[]]){
    const want=(line.startsWith('ip netns exec ')?inside(b,cmd):normalize(cmd)).split(' ')
    let i=0
    while(i<want.length&&typed[i]===want[i])i++
    if(i>best||!best&&!word){best=i;missing=i===typed.length;word=typed[i]||''}
  }
  if(raw!==raw.toLowerCase()&&beats.some(b=>same(b,normalize(raw.toLowerCase()))))return 'Почти. Linux различает большие и маленькие буквы, проверь их.'
  if(!best)return 'Эта команда здесь не поможет. Прочитай задание ещё раз.'
  if(missing||!word)return 'Начало верное, но команда не закончена.'
  return 'Начало верное. Проверь место, где стоит «'+word+'».'
}
// A draft version belongs to a particular open attempt, not to the network
// being simulated. Keep it out of saved actions and lesson state comparisons.
const openedDraft=new WeakMap()
function fromAttempt(state,next){
  if(openedDraft.has(state))openedDraft.set(next,openedDraft.get(state))
  return next
}
export function run(lesson,state,raw){
  if(lesson.network)return fromAttempt(state,networkRun(lesson,state,raw))
  let next=state
  for(const part of split(raw)){
    const after=one(lesson,next,part)
    next=after
    if(after.log.at(-1)?.slip)break
  }
  return next
}
function one(lesson,state,raw){
  if(raw==='clear')return {...state,log:[]}
  const step=lesson.steps[state.step],line=normalize(raw)
  const add=(entry,extra)=>({...state,...extra,log:state.log.concat({cmd:raw,at:seat(lesson,state),...entry}).slice(-24)})
  if(!step?.do)return add({slip:true,out:'Здесь нужен ответ, а не команда. Выбери его в задании.'})
  const left=step.do.map((b,i)=>i).filter(i=>!state.done.includes(i))
  const hit=left.find(i=>same(step.do[i],line))
  if(hit!==undefined){
    const beat=step.do[hit]
    // Looking at the result makes sense only after the changes it depends on.
    if((beat.out!==undefined||beat.order)&&left.some(i=>i<hit))
      return add({slip:true,out:'Команда верная, но рано. Сначала закончи предыдущую часть шага.'})
    const done=state.done.concat(hit)
    return add({out:beat.out??''},{done,won:done.length===step.do.length})
  }
  // A look at an unchanged network can be repeated. A change is not made twice.
  const past=[]
  for(let s=0;s<=state.step;s++)for(const [i,b] of (lesson.steps[s].do||[]).entries())
    if(s<state.step||state.done.includes(i))past.push(b)
  const old=past.findLastIndex(b=>same(b,line))
  if(old>=0){
    const beat=past[old]
    if(beat.out===undefined||beat.alters)return add({note:true,out:'Это уже сделано.'})
    if(!past.slice(old+1).some(b=>b.out===undefined||b.alters||/ -w |sysctl -w/.test(b.cmd)))return add({out:beat.out})
    return add({note:true,out:'С тех пор здесь многое изменилось, а тренажёр помнит только старый ответ. Дома эту команду можно повторять сколько угодно.'})
  }
  return add({slip:true,out:advice(left.map(i=>step.do[i]),line,raw)})
}

export function createNetBook(lessons,store,key='cyborg.linux.net.v1'){
  const ids=lessons.map(l=>l.id)
  const previousLengths={12:9,13:7,14:8,15:11}
  // An unreadable store may hold valid progress. Never overwrite it with
  // defaults. Malformed JSON, on the other hand, can be safely repaired.
  function load(){
    let b,raw
    try{raw=store.getItem(key)}catch{return null}
    try{b=JSON.parse(raw)}catch{}
    if(!b||typeof b!=='object'||Array.isArray(b))b={}
    const steps={},done={}
    for(const l of lessons){
      const n=b.steps?.[l.id],t=b.done?.[l.id]
      if(Number.isInteger(n)&&n>0&&(n<l.steps.length||l.network&&n<previousLengths[l.id]))steps[l.id]=Math.min(n,l.steps.length-1)
      if(!Array.isArray(b.done)&&Number.isSafeInteger(t)&&t>0&&t<864e13)done[l.id]=t
    }
    return {steps,done,last:ids.includes(b.last)?b.last:0}
  }
  const read=()=>load()||{steps:{},done:{},last:0}
  function write(b){try{store.setItem(key,JSON.stringify(b));return true}catch{return false}}
  // Another tab may be further ahead. Never move a saved step back.
  function save(id,step){
    const b=load()
    if(!b)return false
    if(!b.done[id])b.steps[id]=Math.max(b.steps[id]||0,step)
    b.last=id
    return write(b)
  }
  function finish(id,time=Date.now()){
    const b=load()
    if(!b)return false
    const lesson=lessons.find(l=>l.id===id&&l.network)
    const prior=lesson&&current(lesson,b)
    if(lesson&&!prior)return false
    b.done[id]??=time
    delete b.steps[id]
    b.last=id
    if(!write(b))return false
    // Completing a repeat preserves the first credit date, but starts a new
    // attempt. An older tab must not be able to revive the previous attempt.
    if(prior)try{
      store.setItem(draft(id),JSON.stringify({completed:b.done[id],version:prior.stamp.version+1,step:0,actions:[]}))
    }catch{return false}
    return true
  }
  function next(b=read()){
    const from=b.last?ids.slice(ids.indexOf(b.last)):ids
    // The last lesson gathers all the others, so it waits until they are done.
    const near=from.find(id=>!b.done[id]&&id!==ids.at(-1))
    return near??ids.find(id=>!b.done[id])??0
  }
  // Only lesson-local choices and accepted commands are replayed. The existing
  // progress key stays compatible with backups and the application course.
  const draft=id=>key+'.practice.2.'+id
  function current(lesson,b=load()){
    if(!b)return null
    const id=lesson.id,completed=b.done[id]||0,step=b.steps[id]||0
    let record,raw
    try{raw=store.getItem(draft(id))}catch{return null}
    try{record=JSON.parse(raw)}catch{}
    if(record?.completed!==completed||!Number.isInteger(record.step)||!lesson.steps[record.step]||
      !completed&&record.step!==step)record=null
    const version=Number.isSafeInteger(record?.version)&&record.version>0?record.version:0
    return {record,stamp:{store,key:draft(id),completed,step:record?.step??step,version}}
  }
  function restore(lesson){
    const latest=current(lesson)
    if(!latest)return networkStart(lesson,read().steps[lesson.id]||0)
    const {record,stamp}=latest
    const s=record?restorePractice(lesson,record):networkStart(lesson,stamp.step)
    openedDraft.set(s,stamp)
    return s
  }
  // Hints and failed tries do not move the learner. A changed answer, reset
  // or transition does, even when two branches have the same number of moves.
  const position=s=>JSON.stringify([s.step,s.actions,s.previous,s.trail,s.cleared])
  function commit(lesson,s,complete=false){
    const latest=current(lesson)
    if(!latest)return {saved:false}
    const {record,stamp}=latest,start=openedDraft.get(s)
    const known=start?.store===store&&start.key===stamp.key
    const stale=known?
      start.completed!==stamp.completed||start.step!==stamp.step||start.version!==stamp.version:
      stamp.step>s.step||stamp.step===s.step&&Array.isArray(record?.actions)&&!record.actions.every((a,i)=>s.actions[i]===a)
    if(stale)return {saved:false,conflict:true}
    if(complete)return {saved:finish(lesson.id)}
    if(!save(lesson.id,s.step))return {saved:false}
    const saved=record??{step:stamp.step,actions:[]}
    const version=stamp.version+Number(position(saved)!==position(s))
    try{
      store.setItem(stamp.key,JSON.stringify({completed:stamp.completed,version,step:s.step,actions:s.actions,misses:s.misses,hint:s.hint,
        previous:s.previous,trail:s.trail,cleared:s.cleared}))
      openedDraft.set(s,{...stamp,step:s.step,version})
      return {saved:true}
    }catch{
      // The short progress entry may have advanced even though the larger
      // draft exceeded the quota. Allow the same open page to retry.
      if(!stamp.completed&&stamp.step!==s.step)openedDraft.set(s,{...stamp,step:s.step,version:0})
      return {saved:false}
    }
  }
  const keep=(lesson,s)=>commit(lesson,s).saved
  return {key,read,save,finish,next,restore,keep,commit,count:()=>Object.keys(read().done).length,total:ids.length}
}

// The application course above keeps its original shell and progress format.
// Network exercises have observable state and can also be played without a keyboard.
function enterNetwork(lesson,index,net,log=[]){
  const step=lesson.steps[index]
  if(lesson.plain&&lesson.id!==3&&!step.carry)net=freshNetwork(lesson.id)
  return {...begin(index),net:{...net,...step.setup},moves:[],actions:[],hint:0,misses:0,log:step.recall?[]:log}
}
function networkStart(lesson,index=0){
  // Old saves only know a step. Recreate its prerequisites from the same
  // transitions, without granting credit for any part of the current task.
  if(!Number.isInteger(index)||!lesson.steps[index])index=0
  let net=freshNetwork(lesson.id)
  // A step-only save has no previous choices. Let carry scenes use their
  // fallback example instead of copying the previous step's empty selection.
  if(lesson.steps[index].carry)return enterNetwork(lesson,index,net)
  for(const step of lesson.steps.slice(0,index)){
    net={...net,...step.setup}
    for(const beat of step.do||[]){
      const result=simulate(lesson.id,net,beat.at||'',normalize(beat.cmd))
      net={...net,...result?.patch}
    }
    if(step.effect)net={...net,...step.effect}
  }
  return enterNetwork(lesson,index,net)
}
function networkNext(lesson,s){
  if(!s.won||!lesson.steps[s.step+1])return s
  const next=enterNetwork(lesson,s.step+1,s.net,s.log)
  if(lesson.steps[s.step+1].carry)next.previous=s.actions
  if(next.log.length)next.trail=[...s.trail||[],{actions:s.actions,cleared:s.cleared}]
  return next
}
function slip(s,reason){
  const misses=s.misses+1
  return {...s,misses,hint:Math.max(s.hint,misses>=4?2:misses>=2?1:0),error:reason}
}
function accepted(s,action){
  return {...s,actions:s.actions.concat(action),misses:0,hint:0,error:''}
}
function activeBeat(step,s){
  const beat=step.do?.find((_,i)=>!s.done.includes(i))
  if(!step.final||beat?.cmd!=='iptables -D INPUT 2')return beat
  // The number is a position in the inspected chain, not a port identifier.
  const pos=s.net.rules.findIndex(([p,target])=>p===8080&&target==='DROP')+1
  return pos&&pos!==2?{...beat,cmd:'iptables -D INPUT '+pos}:beat
}
// These spellings are equivalent only for the network simulator. In particular
// the shop distinguishes /orders and /orders/, and nc -n precludes name lookup.
function networkLine(raw,at){
  const words=raw.trim().split(/\s+/)
  let first=words[0]==='sudo'?1:0
  if(words[first]==='ip'&&words[first+1]==='netns'&&words[first+2]==='exec')first+=4
  const tool=words[first],args=words.slice(first+1)
  // Validate the timeout before interpreting a following key as an option.
  if(tool==='nc'&&args.some((word,i)=>/^-[nvz]*w$/.test(word)&&!/^[1-9]\d*$/.test(args[i+1]||'')))
    return {error:'Сразу после `-w` укажи число секунд ожидания. Другие ключи поставь до этой пары или после неё.'}
  const ipv6=tool==='ss'?args.some(k=>/^-[a-z4]*6[a-z46]*$/.test(k)):args.includes('-6')
  if(['ping','nc','ss','ip'].includes(tool)&&ipv6)
    return {error:'Узлы этого тренажёра используют IPv4. Ключ `-6` выбирает IPv6.'}
  if(['ping','nc'].includes(tool)&&args[0]==='-4'){
    args.shift()
    raw=words.slice(0,first+1).concat(args).join(' ')
  }
  if(tool==='ip'){
    const object=args.findIndex(w=>!w.startsWith('-')),family=args.indexOf('-4')
    if(family>=0&&family<object&&['addr','address','a','neigh','n','route','r'].includes(args[object]))args.splice(family,1)
    if(args[0]==='-brief')args[0]='-br'
    raw=words.slice(0,first+1).concat(args).join(' ')
  }else if(tool==='ss'){
    const flags={'--tcp':'-t','--listening':'-l','--numeric':'-n','--processes':'-p'}
    const short=args.filter(k=>k!=='-4').map(k=>Object.hasOwn(flags,k)?flags[k]:/^-[lntp4]+$/.test(k)?k.replaceAll('4',''):k)
    raw=words.slice(0,first+1).concat(short).join(' ')
  }else if(tool==='dig'){
    if(args.includes('+short'))return {error:'Краткий ответ скрывает статус. Убери `+short`, чтобы отличить отсутствие имени от отсутствия записи A.'}
    const server=args.findIndex(w=>w.startsWith('@'))
    if(server!==-1){
      if(args[server]!=='@'+shopResolver)return {error:'В этом упражнении доступен только DNS-сервер кассы. Сверь адрес со строкой nameserver.'}
      if(args[server-1]==='-t')return {error:'Сразу после `-t` укажи тип записи DNS.'}
      args.splice(server,1)
    }
    // The test resolver has no search suffix. Only this exercise's name and
    // explicit IPv4 type may be normalized. Extra words must survive grading.
    const type=args.indexOf('-t')
    if(type!==-1&&args.length===3&&/^a$/i.test(args[type+1]))args.splice(type,1)
    const name=args.find(w=>/^shop\.lab\.?$/i.test(w))
    if(name&&(args.length===1||args.length===2&&args.some(w=>/^a$/i.test(w))))
      raw=words.slice(0,first+1).concat('shop.lab').join(' ')
  }else if(tool==='nc'){
    const flags=[]
    for(const word of args){
      const option=/^-([nvz]+)(w\d*)?$/.exec(word)
      if(!option){flags.push(word);continue}
      if(option[1].includes('n')&&args.some(w=>!w.startsWith('-')&&/[a-z]/i.test(w)))return {error:'С ключом `-n` нужны числовые адреса. Убери его, чтобы проверить поиск по имени.'}
      if(option[1].includes('v'))flags.push('-v')
      if(option[2])flags.push('-'+option[2])
    }
    raw=words.slice(0,first+1).concat(flags).join(' ')
  }else if(tool==='curl'){
    // Unquote just one whole URL. Check its path before the shared normalizer
    // strips a trailing slash. Quotes around flags, pipes or a command stay invalid.
    const urls=[],options=[]
    for(const word of args){
      if(/^-[siS]+$/.test(word))options.push(...[...word.slice(1)].map(f=>'-'+f))
      else if(word==='--include')options.push('-i')
      else urls.push(word.replace(/^(["'])((?:http:\/\/)?[\d.]+(?::\d+)?\/[^"'\s]*)\1$/,'$2'))
    }
    if(urls.some(w=>w.endsWith('/orders/')))return {error:'На этой витрине `/orders/` и `/orders` — разные пути. Проверь последний слеш.'}
    if(urls.length!==1||urls[0].startsWith('-'))return {error:'Укажи один адрес витрины. Чтобы увидеть статус, запроси заголовки ответа.'}
    if(!options.includes('-i'))return {error:'Нужен код HTTP вместе с телом ответа. Добавь `-i`, чтобы увидеть заголовки.'}
    urls[0]=urls[0].replace(/^((?:http:\/\/)?[\d.]+):80(?=\/orders$)/,'$1')
    raw=words.slice(0,first+1).concat(options,urls).join(' ')
  }else if(tool==='echo'&&/(?:^|[^>])>\s*\/etc\/hosts$/.test(raw)){
    return {error:'Одна стрелка `>` перезапишет весь файл имён. Две стрелки `>>` дописывают строку в конец.'}
  }
  // Only a whole supported argument can be quoted. The pipe remains an operator.
  if(['bridge','conntrack','tcpdump'].includes(tool))
    raw=raw.replace(/(\|\s*grep\s+(?:-[iv]\s+)?)(["'])([a-zA-Z0-9]+)\2$/,'$1$3')
  if(tool==='tcpdump')raw=raw.replace(/\s(["'])((?:tcp|udp)\s+(?:and\s+)?port\s+\d+)\1$/,' $2')
  if(/["']/.test(raw)&&tool!=='echo')
    return {error:'Проверь кавычки. Здесь достаточно простых слов и пробелов.'}
  if(tool==='echo'&&/["']/.test(raw)&&!/^\s*(["'])[\d.]+\s+[\w.-]+\1\s*>>\s*\/etc\/hosts$/.test(args.join(' ')))
    return {error:'Стрелки внутри кавычек станут обычным текстом. Закрой кавычки после имени.'}
  let line=normalize(raw).replace(/(iptables -t nat -A POSTROUTING )(-o \S+) (-s \S+) /,'$1$3 $2 ')
    .replace(/ \| grep -i ([a-zA-Z]+)$/,(_,word)=>' | grep -i '+word.toUpperCase())
  // Use one name for the hosts entry and its lookups. Keep flags and paths
  // case-sensitive and retain the learner's spelling in the transcript.
  if(tool==='echo'&&line.endsWith(' >> /etc/hosts'))line=line.replace(/ shop\.lab(?= >> )/i,' shop.lab')
  if(tool==='getent'||tool==='nc')line=line.replace(/ shop\.lab(?= \d+$|$)/i,' shop.lab')
  if(tool==='tcpdump')line=line.replace(/ (tcp|udp) and port (\d+)$/,' $1 port $2')
  const near=/(?:^| )ip neigh (?:show )?dev (\S+)$/.exec(line)
  if(near){
    if(near[1]!=='veth-'+at)return {error:'Сверь интерфейс после `dev` с именем на этом узле.'}
    line=line.replace(/ (?:show )?dev \S+$/,'')
  }
  return {line}
}
function networkRun(lesson,state,raw){
  let s=state.net?state:networkStart(lesson,state.step)
  if(typeof raw!=='string'||s.won||!raw.trim())return s
  if(raw.length>240)return slip(s,'Слишком длинная строка. Введи одну команду до 240 символов.')
  const {parts,links}=commandLine(raw),start=s
  const rejectLine=why=>slip({...start,log:start.log.concat({cmd:raw,at:seat(lesson,start),slip:true,bad:true,out:''}).slice(-24)},why)
  if(links.at(-1)===';'&&!parts.at(-1))parts.pop()
  if(parts.includes(''))return rejectLine('Не хватает команды. Проверь разделители в строке.')
  for(let i=0;i<parts.length;i++){
    const from=seat(lesson,s)
    s=networkOne(lesson,s,parts[i])
    if(s.error)break
    if(s.log.at(-1)?.bad)while(links[i]==='&&')i++
    // Never carry a pasted command to a new keyboard or silently drop it.
    if(i+1<parts.length&&(!activeBeat(lesson.steps[s.step],s)||seat(lesson,s)!==from))
      return rejectLine('В этой строке меняется узел или заканчивается задание. Строка не выполнена. Введи команды отдельно.')
  }
  return s
}
const clearLog=s=>({...s,log:[],error:'',trail:undefined,cleared:s.actions.length})
function networkOne(lesson,s,raw){
  if(raw==='clear')return clearLog(s)
  const step=lesson.steps[s.step],beat=activeBeat(step,s),at=seat(lesson,s)
  if(!beat)return slip(s,'Выбери действие на схеме.')
  const record=entry=>s.log.concat({cmd:raw,at,...entry}).slice(-24)
  const reject=(why,out='')=>slip({...s,log:record({out,slip:true,bad:true})},why)
  const {line,error}=networkLine(raw,at)
  if(error)return reject(error)
  const full=/^ip netns exec (\S+) (.+)$/.exec(line)
  if(full&&full[1]!==at)return reject('Сейчас нужен узел `'+(at||'main')+'`. Сверь имя перед строкой ввода.')
  const cmd=full?full[2]:line
  if(full&&cmd.startsWith('echo ')&&cmd.includes(' >> '))return reject('При `ip netns exec` файл для `>>` открывает оболочка на главной машине. Ты уже на кассе. Введи строку начиная с `echo`.')
  if(cmd.startsWith('iptables ')&&cmd.includes(' -m ')){
    if(cmd.includes(' -S '))return reject('Ты выводишь список правил. Убери `-m tcp` и оставь после `-S` только имя цепочки.')
    if(cmd.includes(' -s -m '))return reject('Сразу после `-s` укажи подсеть источника.')
    return reject('В строке правила `-m tcp` ставят между `-p tcp` и `--dport`. При удалении по номеру оставь только цепочку и номер после `-D`.')
  }
  // Only the interface shown in this node's routing table is implicit.
  const dev=/^ip route (?:add|replace) \S+ (?:via \S+ )?dev (\S+)(?: via \S+)?$/.exec(cmd)
  if(dev&&dev[1]!=='v-'+at)return reject('Сверь интерфейс после `dev` со строкой местной сети на этом узле.')
  const matchLine=dev?line.replace(/ dev \S+/,''):line.replace(/ \| grep DAYMAYR$/,' | grep -i DAYMAYR')
  const left=step.do.map((_,i)=>i).filter(i=>!s.done.includes(i))
  const fits=b=>same(b,matchLine)||cmd.startsWith('ping ')&&!b.cmd.includes(' -W ')&&same(b,line.replace(/ -W [1-9]\d* /,' '))
  const matches=b=>(b.at||'')===at&&fits(b)
  const hit=left.find(i=>matches(i===left[0]?beat:step.do[i]))
  if(hit===undefined){
    const later=left.map(i=>step.do[i]).find(b=>(b.at||'')!==at&&fits(b))
    if(later)return reject('Эта команда понадобится на узле `'+(later.at||'main')+'`. Сейчас ты на `'+(at||'main')+'`. '+(beat.task||step.say))
  }
  // Only the listed observations or preparations are independent. In
  // particular a connectivity test must still follow both setup commands.
  const ready=i=>i===left[0]||step.anyOrder?.includes(left[0])&&step.anyOrder.includes(i)
  if(hit!==undefined&&!ready(hit)){
    if(cmd==='iptables -S INPUT'){
      const res=simulate(lesson.id,s.net,at,cmd)
      return {...s,log:record(res),note:res.note,error:''}
    }
    if(cmd.includes(' netns ')&&!s.net.pair&&cmd.startsWith('ip link set '))return reject('Сначала создай пару veth. Пока у провода нет концов.','Cannot find device "'+cmd.split(' ')[3]+'"')
    return reject('Пока рано. '+(beat.task||'Сначала выполни текущую часть задания.'))
  }
  const wanted=normalize(beat.cmd),words=cmd.split(' ')
  if(words[0]==='ping'){
    const parsed=/^ping -c ([1-9]\d*)(?: -W ([1-9]\d*))? ([\d.]+)$/.exec(cmd)
    if(!parsed)return reject('После `-c` нужно целое число от 1 до 20, затем адрес. В тренажёре бесконечный ping отключён.')
    if(Number(parsed[1])>20)return reject('В тренажёре можно послать до 20 запросов за раз.')
    const [,count,timeout,ip]=parsed
    const target=left.map(i=>step.do[i]).find(b=>b.cmd.startsWith('ping ')&&b.cmd.endsWith(' '+ip))
    if(target&&target.at===at){
      if(!ready(step.do.indexOf(target)))return reject('Пока рано. '+(beat.task||step.say))
      const expected=normalize(target.cmd).split(' ')
      if(count!==expected[2]){
        const r=simulate(lesson.id,s.net,at,cmd)
        return slip({...s,net:{...s.net,...r.patch},log:record(r),trip:r.trip,note:r.note},'Ты указал '+count+' после `-c`. Для этой проверки нужно '+expected[2]+'.')
      }
      if(hit===undefined&&timeout!==expected[4])return reject('Проверь ожидание `-W`. Оно измеряется в секундах.')
    }
  }
  if(hit===undefined){
    if(words[0]==='pong')return reject('Команда не найдена. Проверь вторую букву в названии.','bash: pong: command not found')
    if(wanted.startsWith('conntrack ')&&/^conntrack -L(?: |$)/.test(cmd))
      return reject('В этом упражнении после `grep` укажи только номер порта целиком. У сервера это 5555, у кассы — 38182.')
    if(words[0]==='sysctl'&&words.includes('-w'))return reject('Для записи с `-w` укажи значение после `=`. Для чтения оставь только имя параметра после `sysctl`.')
    if(words[0]==='nc'&&wanted.startsWith('nc ')){
      if(/:\d+$/.test(words.at(-1)))return reject('В `nc` раздели адрес и номер порта пробелом вместо двоеточия.')
      if(!cmd.includes(' -w 3 '))return reject('`-w` задаёт время ожидания в секундах. Сверь его с заданием.')
      if(!words.includes('-v'))return reject('Ожидание указано верно. Добавь `-v`, чтобы увидеть результат подключения.')
    }
    if(words[0]==='ss'&&wanted==='ss -lnpt'){
      const flags=raw.split(/\s+/).filter(w=>/^-[a-z4]+$/.test(w)).join(' ')
      const missing=[['l','слушающие сокеты'],['t','сокеты TCP'],['n','адреса и порты числами'],['p','имена процессов']].find(([key])=>!words[1]?.includes(key))
      if(missing)return reject((flags?'Введено `'+flags+'`. ':'')+'Добавь `-'+missing[0]+'`, чтобы увидеть '+missing[1]+'.')
      return reject('Для этой проверки нужны только слушатели TCP, числовые адреса и процессы. Проверь лишние параметры.')
    }
    const earlier=lesson.steps.slice(0,s.step).flatMap(t=>t.do||[]).concat(s.done.map(i=>step.do[i]))
    if(step.final&&/^iptables -D INPUT /.test(cmd)){
      const port=s.net.rules[Number(words[3])-1]?.[0]||Number(words[words.indexOf('--dport')+1])
      if(port&&port!==8080)return reject('Это правило защищает TCP '+port+'. Оставь его на месте. Сверь номер строки `-A` с портом заказов.')
    }
    if(earlier.some(matches)){
      const res=simulate(lesson.id,s.net,at,cmd)
      if(cmd.startsWith('curl '))return reject('Запрос ушёл на порт 80. После переключения нужна запасная витрина на 8080.',res.out)
      if(/^(?:hostname|ip (?:-br addr|neigh|route$|netns list)|bridge |iptables .*?-S |ss |getent |dig |cat |sysctl net\.|ping |nc |traceroute |conntrack |tcpdump (?!.* -w ))/.test(cmd))
        return {...s,log:record(res),note:res.note,trip:res.trip,error:''}
      const unchanged=cmd.startsWith('ip netns add ')?s.net.nodes.includes(words.at(-1)):
        res?.patch&&Object.entries(res.patch).every(([k,v])=>v===s.net[k])
      if(unchanged){
        const out=cmd.endsWith(' down')?'Порт '+words[3]+' уже выключен (DOWN).':'В этом упражнении это уже сделано.'
        return {...s,log:record({note:true,out}),error:''}
      }
      if(cmd.startsWith('ip addr add '))return reject('Это прежний адрес склада. После замены изменилось последнее число перед `/24`.')
      if(cmd.startsWith('ip route '))return reject('Старый шлюз больше не обслуживает сервер. Сверь последний октет с адресом нового шлюза.')
      if(cmd.startsWith('iptables -t nat '))return reject('Подсеть 10.0.1.0/24 осталась в первом магазине. Для касс филиала нужен источник 10.0.3.0/24.')
      return reject('Состояние изменилось. Эта команда изменит его снова. '+(beat.task||step.say))
    }
    if(cmd.startsWith('tcpdump ')&&wanted.startsWith('tcpdump ')){
      if(/ -[tn]*r /.test(wanted)&&cmd.includes(' -w '))return reject('Ключ `-w` предназначен для записи и может перезаписать файл. Для чтения укажи `-r`.')
      if(wanted.includes(' -i ')&&/ -i (\S+)/.exec(cmd)?.[1]!==/ -i (\S+)/.exec(wanted)[1])
        return reject('Сверь интерфейс после `-i`. На стороне кассы это `vr-kassa`, на стороне сервера — `vr-site`.')
      if(wanted.includes(' tcp port ')&&cmd.includes(' udp port '))return reject('Выбран только UDP. Для этой записи нужен TCP на том же порту.')
      if(wanted.includes(' tcp port ')&&!cmd.includes(' tcp port ')){
        if(!cmd.includes(' tcp ')&&cmd.includes(' port '))return reject('Фильтр только по порту пропустит и UDP. Здесь нужны пакеты TCP.')
        return reject('Для этой записи тренажёр понимает фильтр `tcp port` или `tcp and port` с номером порта.')
      }
      if(wanted.includes(' tcp port ')&&cmd.split(' tcp port ')[1]!==wanted.split(' tcp port ')[1])
        return reject('Проверь порт в конце фильтра. У старого обмена и новой пробы разные номера.')
      const count=line=>/ -c (\S+)/.exec(line)?.[1]
      const variants=[wanted,...beat.alt||[]]
      if(!variants.some(v=>count(v)===count(cmd)))return reject('`-c` ограничивает число пакетов в выборке. Проверь число.')
      const file=line=>/ -[tn]*r (\S+)/.exec(line)?.[1]
      if(file(wanted)&&file(cmd)!==file(wanted))return reject('Для чтения после `-r` укажи файл `'+file(wanted)+'`.')
      if(/ -t?r /.test(cmd)&&variants.every(v=>/ -t?nr /.test(v)))return reject('Добавь `-n`, чтобы увидеть IP-адреса числами.')
      if(wanted.includes(' -A')&&!cmd.includes(' -A'))return reject('Для просмотра печатных символов добавь ключ `-A`.')
    }
    if(words[0]==='ping'&&wanted.startsWith('ping '))return reject('Проверь адрес после числа запросов. Найди нужный узел на схеме или в условии.')
    if(cmd.startsWith('ip addr add ')&&wanted.startsWith('ip addr add ')&&!words[3].includes('/'))
      return reject('После IPv4-адреса добавь длину префикса. В этой подсети она равна `/24`.')
    if(/^ip route (?:add|replace) 10\.0\.1\.1\/24 /.test(cmd))
      return reject('У подсети /24 последняя часть адреса равна нулю. Для маршрута к одной кассе укажи её IP без маски или с `/32`.')
    if(cmd.startsWith('iptables -t nat -A ')&&wanted.startsWith('iptables -t nat -A ')&&!cmd.includes(' -o vr-site '))
      return reject('После `-o` нужен выход к серверу. Интерфейс со стороны кассы принимает входящие пакеты.')
    const why=/[а-яё]/i.test(words[0])?'Проверь раскладку. Команды набирают латиницей.':
      cmd.startsWith('iptables -D INPUT')?'Сверь порт и позицию правила. Строка политики `-P` в нумерацию не входит.':
      advice(left.map(i=>step.do[i]),line,raw)
    return reject(why)
  }
  const res=simulate(lesson.id,s.net,at,cmd)
  if(!res)return reject('Этот вариант пока не моделируется. Сверь написание с разбором.')
  const net={...s.net,...res.patch},done=s.done.concat(hit),last=done.length===step.do.length
  const issue=last&&step.beforeReport?.(net)
  if(issue)return reject(issue+' Верни шаг к началу и повтори проверку.',res.out)
  // A command may deliberately discover an outage. Accept the measured
  // symptom only in the exercise that asks for it, never as a successful fix.
  const expected=typeof step.expect==='function'?step.expect(net,hit):step.expect?.[hit]
  if(expected?res.failure!==expected:res.bad){
    const what=cmd.startsWith('tcpdump ')?'Проверь файл и записанные пакеты.':
      cmd.startsWith('curl ')?'Нет подтверждения HTTP 200.':
      cmd.startsWith('nc ')?'Результат подключения отличается от условий опыта.':
      cmd.startsWith('getent ')?'Поиск имени не подтвердил ожидаемый адрес.':
      'Результат проверки отличается от условий опыта.'
    return reject(what+' Верни шаг к началу и повтори проверку.',res.out)
  }
  if(last&&!step.play&&step.check&&!step.check(net))return reject('Проверка не подтвердила нужный результат. Верни шаг к началу и проверь состояние узлов.',res.out)
  return accepted({...s,done,net,log:record({out:res.out,bad:res.bad}),note:res.note,trip:res.trip,
    won:last&&!step.play},raw)
}

function moveNetwork(lesson,s,id){
  const step=lesson.steps[s.step]
  if(s.won||activeBeat(step,s)||!step.play||typeof id!=='string')return s
  const res=sceneTurn(lesson,s,id)
  if(res.error)return slip({...s,...res},res.error)
  if(res.won&&step.check&&!step.check(res.net))return slip(s,'Сверь результат с условиями задания.')
  return accepted({...s,...res},id)
}
function restorePractice(lesson,record){
  let s=networkStart(lesson,record.step)
  if(lesson.steps[s.step].carry&&Array.isArray(record.previous)){
    const prior=restorePractice(lesson,{step:s.step-1,actions:record.previous})
    if(prior.won)s=networkNext(lesson,prior)
  }else if(Array.isArray(record.trail)&&record.trail.length&&record.trail.length<=s.step){
    // Recreate earlier observations from completed steps. Never trust a saved
    // answer or stdout, and let networkNext clear the log at recall boundaries.
    let prior=networkStart(lesson,s.step-record.trail.length)
    for(const entry of record.trail){
      prior=replayActions(lesson,prior,entry)
      if(!prior.won)break
      prior=networkNext(lesson,prior)
    }
    if(prior.step===s.step)s=prior
  }
  return replayActions(lesson,s,record)
}
function replayActions(lesson,s,record){
  if(!Array.isArray(record?.actions)||record.actions.length>64)return s
  if(record.cleared===0)s=clearLog(s)
  for(const action of record.actions){
    if(typeof action!=='string'||action.length>240||s.won)break
    const next=activeBeat(lesson.steps[s.step],s)?networkRun(lesson,s,action):moveNetwork(lesson,s,action)
    if(next.error||next.actions.length!==s.actions.length+1)break
    s=record.cleared===next.actions.length?clearLog(next):next
  }
  if(!s.won){
    s.misses=Number.isSafeInteger(record.misses)&&record.misses>=0?record.misses:0
    s.hint=[0,1,2].includes(record.hint)?record.hint:0
  }
  return s
}
export const netTraining={start:networkStart,beat:activeBeat,task:sceneTask,
  next:(lesson,s)=>fromAttempt(s,networkNext(lesson,s)),
  move:(lesson,s,id)=>fromAttempt(s,moveNetwork(lesson,s,id)),
  help:s=>fromAttempt(s,{...s,hint:Math.min(2,s.hint+1)}),
  reset:(lesson,s)=>fromAttempt(s,restorePractice(lesson,{step:s.step,previous:s.previous,actions:[]}))}
