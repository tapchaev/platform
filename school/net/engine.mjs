// The course terminal. It knows the commands of the lesson, accepts their usual
// spellings and says which word to check. It is not a shell and says so.
const objects={a:'addr',address:'addr',l:'link',r:'route',ro:'route',n:'neigh',neighbour:'neigh',neighbor:'neigh'}

export function split(line){
  const parts=[];let quote='',part=''
  for(let i=0;i<line.length;i++){
    const c=line[i]
    if(quote){if(c===quote)quote='';part+=c;continue}
    if(c==='"'||c==="'"){quote=c;part+=c;continue}
    if(c===';'||c==='&'&&line[i+1]==='&'){parts.push(part);part='';if(c==='&')i++;continue}
    part+=c
  }
  parts.push(part)
  return parts.map(s=>s.trim()).filter(Boolean)
}
function tidyIp(t){
  const flags=[];let i=1
  while(t[i]?.startsWith('-'))flags.push(t[i++])
  let rest=t.slice(i)
  rest[0]=objects[rest[0]]||rest[0]
  if(flags[0]==='-n'&&rest.length){const node=rest.shift();rest[0]=objects[rest[0]]||rest[0];return ['ip','netns','exec',node,...tidyIp(['ip',...rest])]}
  if(rest[0]==='netns'){
    if(rest[1]==='exec')return ['ip','netns','exec',rest[2],...tidy(rest.slice(3))]
    if(rest.length===1||['ls','show'].includes(rest[1]))rest=['netns','list']
  }
  if(['s','sh','list','ls'].includes(rest[1])&&rest[0]!=='netns')rest[1]='show'
  if(rest[1]==='show'&&rest[2]==='dev')rest.splice(2,1)
  if(rest[1]==='show'&&rest.length===2)rest.pop()
  if(rest[0]==='link'&&rest[1]==='set'&&rest[2]==='dev')rest.splice(2,1)
  if(rest[0]==='link'&&rest[1]==='add'&&rest[2]==='name')rest.splice(2,1)
  return ['ip',...flags,...rest]
}
// Display flags do not change which packets are recorded or shown.
function tidyTcpdump(t){
  const value={},rest=[];let ascii=false
  for(let i=1;i<t.length;i++){
    const m=/^-([a-zA-Z]+)(\d*)$/.exec(t[i])
    if(!m){rest.push(t[i]);continue}
    for(const letter of m[1]){
      if(letter==='A')ascii=true
      if('irwcs'.includes(letter)&&letter===m[1].at(-1)&&!m[2])value[letter]=t[++i]||''
    }
  }
  return ['tcpdump',...['i','r','w'].filter(k=>k in value).flatMap(k=>['-'+k,value[k]]),...(ascii?['-A']:[]),...rest]
}
function tidy(t){
  switch(t[0]){
    case 'ip':return tidyIp(t)
    case 'tcpdump':return tidyTcpdump(t)
    case 'ping':{
      const out=['ping'];let count=false
      for(let i=1;i<t.length;i++){
        if(/^-c\d*$/.test(t[i])){count=true;if(t[i]==='-c')i++;continue}
        if(/^-W\d*$/.test(t[i])){if(t[i]==='-W')i++;continue}
        if(t[i]!=='-n')out.push(t[i])
      }
      return count?[out[0],'-c',...out.slice(1)]:out
    }
    case 'nc':{
      const out=[]
      for(let i=1;i<t.length;i++){
        if(/^-v?w\d*$/.test(t[i])){if(t[i].includes('v'))out.push('-v');if(/w$/.test(t[i]))i++;continue}
        out.push(t[i])
      }
      return ['nc',...out]
    }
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
    case 'journalctl':{
      const out={u:'',n:''},rest=[]
      for(let i=1;i<t.length;i++){
        const m=/^(?:-(u|n)|--(unit|lines))(?:=?(.+))?$/.exec(t[i])
        if(m)out[m[1]||m[2][0].replace('l','n')]=m[3]||t[++i]||''
        else if(t[i]!=='--no-pager')rest.push(t[i])
      }
      return ['journalctl',...out.u?['-u',out.u.replace(/\.service$/,'')]:[],...out.n?['-n',out.n]:[],...rest]
    }
    case 'tail':return ['tail',...t.slice(1).join(' ').replace(/^-n ?(\d+)|^-(\d+)/,(_,a,b)=>'-n '+(a||b)).split(' ')]
    case 'sysctl':return ['sysctl',...t.slice(1).filter(s=>s!=='-w')]
    case 'traceroute':return ['traceroute',...t.slice(1).filter(s=>s!=='-n')]
    case 'dig':return ['dig',...t.slice(1).sort()]
    case 'bridge':return t.length===2&&t[1]==='link'?['bridge','link','show']:t
    case 'iptables':return t.filter((s,i)=>!(s==='-m'&&t[i+1]==='tcp')&&!(s==='tcp'&&t[i-1]==='-m'))
    default:return t
  }
}
export function normalize(line){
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
export function advance(state){return {...begin(state.step+1)}}

function advice(beats,line,raw){
  const typed=line.split(' ')
  let best=0,missing=true,word=''
  for(const b of beats)for(const cmd of [b.cmd,...b.alt||[]]){
    const want=(line.startsWith('ip netns exec ')?inside(b,cmd):normalize(cmd)).split(' ')
    let i=0
    while(i<want.length&&typed[i]===want[i])i++
    if(i>best||!best&&!word){best=i;missing=i===typed.length;word=typed[i]||''}
  }
  if(beats.some(b=>same(b,normalize(raw.toLowerCase()))))return 'Почти. Linux различает большие и маленькие буквы, проверь их.'
  if(!best)return 'Эта команда здесь не поможет. Прочитай задание ещё раз.'
  if(missing||!word)return 'Начало верное, но команда не закончена.'
  return 'Начало верное. Проверь место, где стоит «'+word+'».'
}
export function run(lesson,state,raw){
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
  function read(){
    let b
    try{b=JSON.parse(store.getItem(key))}catch{}
    if(!b||typeof b!=='object'||Array.isArray(b))b={}
    const steps={},done={}
    for(const l of lessons){
      const n=b.steps?.[l.id],t=b.done?.[l.id]
      if(Number.isInteger(n)&&n>0&&n<l.steps.length)steps[l.id]=n
      if(Number.isFinite(t)&&t>0)done[l.id]=t
    }
    return {steps,done,last:ids.includes(b.last)?b.last:0}
  }
  function write(b){try{store.setItem(key,JSON.stringify(b));return true}catch{return false}}
  // Another tab may be further ahead. Never move a saved step back.
  function save(id,step){
    const b=read()
    if(!b.done[id])b.steps[id]=Math.max(b.steps[id]||0,step)
    b.last=id
    return write(b)
  }
  function finish(id,time=Date.now()){
    const b=read()
    b.done[id]??=time
    delete b.steps[id]
    b.last=id
    return write(b)
  }
  function next(b=read()){
    const from=b.last?ids.slice(ids.indexOf(b.last)):ids
    // The last lesson gathers all the others, so it waits until they are done.
    const near=from.find(id=>!b.done[id]&&id!==ids.at(-1))
    return near??ids.find(id=>!b.done[id])??0
  }
  return {key,read,save,finish,next,count:()=>Object.keys(read().done).length,total:ids.length}
}
