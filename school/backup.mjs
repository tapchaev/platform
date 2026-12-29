// Moves progress to another browser as one file. Embedded verbatim in the course.
// Loading only ever adds: no lesson or credit earned here is replaced or removed.
// For cards, exam questions and the last try on a server the most recent answer wins.
// The file is untrusted, so only known keys pass, and free text from the
// incident simulators (which build HTML from it) is never taken from a file.
export function createBackup(store,order){
  const app='cyborg-obarg-progress',version=1,limit=2e6
  const path='cyborg.linux.path.v1',net='cyborg.linux.net.v1',own='cyborg.linux.app.v1',first='cyborg.linux.first.v1'
  const cases=['cyborg.linux.investigations.v1','cyborg.network.investigations.v2']
  // These records are copied whole: where this browser has none, or by the time of the answer.
  const single=/^cyborg\.(?:linux\.(?:display\.v1|pace\.v1|preview\.v1|guide\.v1\.\d{1,2}|review\.v1\.[\w-]{1,80}|lpic1\.v1\.[\w-]{1,80}|vbox\.(?:last|earned)\.v1\.[\w-]{1,20})|recall\.v1\.\d{1,2})$/
  const known=key=>[path,net,own,first,...cases].includes(key)||single.test(key)
  const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
  const time=v=>Number.isSafeInteger(v)&&v>0&&v<864e13
  const card=/^cyborg\.linux\.review\.v1\./,question=/^cyborg\.linux\.lpic1\.v1\./,attempt=/^cyborg\.linux\.vbox\.last\.v1\./
  // When the answer was given, or 0 for a record we cannot trust.
  function answered(key,value){
    const v=plain(value)
    if(question.test(key))return time(v.at)&&typeof v.ok==='boolean'?v.at:0
    if(attempt.test(key))return time(v.time)&&Number.isInteger(v.passed)&&Number.isInteger(v.total)?v.time:0
    if(!time(v.due)||![0,1,2,3].includes(v.stage))return 0
    // Cards rated before the mark existed: count back from the appointment.
    const seen=time(v.seen)?v.seen:v.due-[1,3,7,30][v.stage]*864e5
    return Math.max(time(v.at)?v.at:0,seen,1)
  }
  function parse(raw){try{return JSON.parse(raw)}catch{return undefined}}
  const here=key=>parse(store.getItem(key))??undefined
  function keys(){
    return Array.from({length:store.length},(_,i)=>store.key(i)).filter(known).sort()
  }
  const medals=value=>Array.from({length:6},(_,i)=>value?.medals?.[i]===true||value?.cases?.[i]?.done===true)
  function clean(key,value){
    if(key===path){
      const v=plain(value),pick=(o,ok)=>Object.fromEntries(order.filter(id=>ok(plain(o)[id])).map(id=>[id,o[id]]))
      return {steps:pick(v.steps,n=>Number.isInteger(n)&&n>=0&&n<1000),choices:pick(v.choices,s=>typeof s==='string'&&/^n{0,500}$/.test(s)),
        history:(Array.isArray(v.history)?v.history:[]).filter(e=>order.includes(e?.id)&&time(e.time)).map(({id,time})=>({id,time})),
        checked:order.filter(id=>Array.isArray(v.checked)&&v.checked.includes(id)),
        ...(Object.keys(pick(v.again,time)).length?{again:pick(v.again,time)}:{}),
        ...(order.includes(v.last)?{last:v.last}:{}),...(order.includes(v.place)?{place:v.place}:{}),...(['all','dev'].includes(v.route)?{route:v.route}:{})}
    }
    if(key===net||key===own){
      const v=plain(value),pick=(o,ok)=>Object.fromEntries(Object.entries(plain(o)).filter(([id,n])=>/^\d{1,2}$/.test(id)&&ok(n)))
      return {steps:pick(v.steps,n=>Number.isInteger(n)&&n>0&&n<100),done:pick(v.done,time),last:Number.isInteger(v.last)?v.last:0}
    }
    if(key===first){
      const v=plain(value),out={}
      for(const id of [1,2])if(Array.isArray(v[id]?.commands)&&v[id].commands.every(c=>typeof c==='string'&&c.length<400))out[id]=v[id]
      return {...out,...([1,2].includes(v.last)?{last:v.last}:{})}
    }
    if(cases.includes(key))return {index:0,cases:Array(6).fill(null),medals:medals(value)}
    return value
  }
  const finished=value=>new Set(clean(path,value).history.map(e=>e.id)).size
  const passed=value=>Object.keys(clean(net,value).done).length
  const display='cyborg.linux.display.v1',earned=/^cyborg\.linux\.vbox\.earned\.v1\./
  const describe=(get,all)=>({lessons:finished(get(path)),net:passed(get(net)),app:passed(get(own)),works:all.filter(key=>earned.test(key)).length})
  function save(now=Date.now()){
    const data={}
    for(const key of keys()){
      const value=here(key)
      if(value!==undefined)data[key]=clean(key,value)
    }
    return JSON.stringify({app,version,saved:now,data})
  }
  function open(text){
    const file=typeof text==='string'&&text.length<=limit?parse(text):undefined
    if(file?.app!==app||!file.data||typeof file.data!=='object')return {error:'Это не файл прогресса CyberObarg. Нужен файл, который ты сохраняешь кнопкой «Сохранить в файл».'}
    if(file.version!==version)return {error:'Этот файл из более новой версии курса. Обнови страницу и попробуй ещё раз.'}
    const data=new Map()
    for(const [key,value] of Object.entries(file.data))if(known(key)&&value!=null)data.set(key,clean(key,value))
    return {data,saved:time(file.saved)?file.saved:0,file:describe(key=>data.get(key),[...data.keys()]),here:describe(here,keys()),
      name:data.get(display)?.name,mine:here(display)?.name}
  }
  function join(key,mine,theirs){
    if(key===path){
      mine=clean(path,mine)
      const history=new Map()
      for(const e of [...mine.history,...theirs.history])if(!history.has(e.id)||e.time<history.get(e.id))history.set(e.id,e.time)
      const further=theirs.history.length>mine.history.length||!mine.last
      const out={steps:{...mine.steps},choices:{...mine.choices},
        history:Array.from(history,([id,time])=>({id,time})).sort((a,b)=>a.time-b.time),
        checked:order.filter(id=>mine.checked.includes(id)||theirs.checked.includes(id)),
        ...(further?{last:theirs.last??mine.last,place:theirs.place,route:theirs.route??mine.route}:{last:mine.last,place:mine.place,route:mine.route??theirs.route})}
      const again={...mine.again}
      for(const id of order){
        // «Начать заново» on one device is not undone by the longer old place on another.
        const a=mine.again?.[id]||0,b=theirs.again?.[id]||0
        if(b>a){
          again[id]=b
          for(const kind of ['steps','choices'])if(theirs[kind][id]===undefined)delete out[kind][id];else out[kind][id]=theirs[kind][id]
        }
        if(a!==b)continue
        if((theirs.steps[id]??-1)>(out.steps[id]??-1))out.steps[id]=theirs.steps[id]
        if((theirs.choices[id]?.length??-1)>(out.choices[id]?.length??-1))out.choices[id]=theirs.choices[id]
      }
      if(Object.keys(again).length)out.again=again
      return out
    }
    if(key===net||key===own){
      mine=clean(key,mine)
      const done={...theirs.done,...mine.done},steps={}
      for(const id of new Set([...Object.keys(mine.steps),...Object.keys(theirs.steps)]))
        if(!done[id])steps[id]=Math.max(mine.steps[id]||0,theirs.steps[id]||0)
      return {steps,done,last:Object.keys(theirs.done).length>Object.keys(mine.done).length||!mine.last?theirs.last:mine.last}
    }
    if(key===first)return {...theirs,...plain(mine)}
    if(cases.includes(key)){
      const own=medals(mine),all=own.map((v,i)=>v||theirs.medals[i])
      return Array.isArray(mine?.cases)?{...mine,medals:all}:{...theirs,medals:all}
    }
    if([card,question,attempt].some(kind=>kind.test(key)))return answered(key,theirs)>answered(key,mine)?theirs:mine===undefined?theirs:mine
    return mine===undefined?theirs:mine
  }
  // Whether loading would change anything at all.
  function news(opened){
    for(const [key,value] of opened.data){
      const mine=here(key),next=join(key,mine,value)
      const before=key===path||key===net||key===own?clean(key,mine):mine
      if(next!==mine&&JSON.stringify(next)!==JSON.stringify(before))return true
    }
    return false
  }
  function add(opened){
    try{
      for(const [key,value] of opened.data){
        const mine=here(key),next=join(key,mine,value)
        if(next!==mine)store.setItem(key,JSON.stringify(next))
      }
      return true
    }catch{return false}
  }
  return {save,open,add,news}
}
