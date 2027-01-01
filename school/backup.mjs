// Moves progress to another browser as one file. Embedded verbatim in the course.
// Loading only ever adds: no lesson or credit earned here is replaced or removed.
// For cards, exam questions and the last try on a server the most recent answer wins.
// The file is untrusted, so only known keys pass, and free text from the
// incident simulators (which build HTML from it) is never taken from a file.
export function createBackup(store,order,linkedLab=false){
  const app='cyborg-obarg-progress',version=1,limit=2e6
  const path='cyborg.linux.path.v1',net='cyborg.linux.net.v1',own='cyborg.linux.app.v1',first='cyborg.linux.first.v1'
  const cases=['cyborg.linux.investigations.v1','cyborg.network.investigations.v2']
  // These records are copied whole: where this browser has none, or by the time of the answer.
  const single=/^cyborg\.(?:linux\.(?:display\.v1|pace\.v1|preview\.v1|guide\.v1\.\d{1,2}|review\.v1\.[\w-]{1,80})|recall\.v1\.\d{1,2})$/
  const card=/^cyborg\.linux\.review\.v1\./,question=/^cyborg\.linux\.lpic1\.v1\.(101|102)\.([1-9]\d?)$/
  const last=id=>'cyborg.linux.vbox.last.v1.'+id,earned=id=>'cyborg.linux.vbox.earned.v1.'+id
  const workId=key=>Number(/^cyborg\.linux\.vbox\.(?:last|earned)\.v1\.([1-9]\d?)$/.exec(key)?.[1])
  // The account service has no lesson catalogue. Keep counts by permanent lesson ID
  // in this standalone function, checked against every rubric in backup.test.mjs.
  const totals={3:6,4:5,5:4,6:4,7:11,8:6,9:7,10:3,11:4,12:4,13:4,14:9,15:10,16:7,17:3,18:3,19:3,
    20:4,21:6,22:5,23:8,24:4,25:4,26:6,27:6,28:4,29:4,30:6,31:5,32:5,33:4,34:4,35:5,36:5,37:5,38:5,
    39:7,40:4,41:4,42:6,43:6,44:4,45:6,46:5,47:4,48:6,49:10}
  function known(key){
    const q=question.exec(key)
    if(q)return Number(q[2])<=(q[1]==='101'?65:60)
    return [path,net,own,first,...cases].includes(key)||single.test(key)||!!totals[workId(key)]
  }
  const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
  const time=v=>Number.isSafeInteger(v)&&v>0&&v<864e13
  const full=r=>r.example===false&&r.passed===r.total
  function valid(id,r){
    if(!time(r?.time)||typeof r.example!=='boolean'||!Number.isInteger(r.total)||!Number.isInteger(r.passed)||r.passed<0||r.passed>r.total)return false
    // Two earlier rubrics had one fewer check. Only their independent passes survive.
    if(r.total!==totals[id]&&!((id===21||id===35||id===49)&&r.total===totals[id]-1&&full(r)))return false
    return r.failed===undefined||Array.isArray(r.failed)&&r.failed.length===r.total-r.passed&&
      new Set(r.failed).size===r.failed.length&&r.failed.every(k=>typeof k==='string'&&/^[\w-]{1,80}$/.test(k))
  }
  function credit(id,...records){
    return records.filter(r=>valid(id,r)&&full(r)).sort((a,b)=>b.total-a.total)[0]
  }
  const workIds=keys=>[...new Set(Array.from(keys,workId).filter(Boolean))]
  // When the answer was given, or 0 for a record we cannot trust.
  function answered(key,value){
    const v=plain(value)
    if(question.test(key))return time(v.at)&&typeof v.ok==='boolean'?v.at:0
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
  // The course replays the original commands. The account service can check
  // the shape of the saved steps but must never fabricate a completion.
  function milestones(id,commands){
    const host=/^(hostname|uname -n|cat \/etc\/hostname)$/,pwd=/^pwd( -[LP])?$/
    const steps=id===1?[host,/^(whoami|id -un)$/,pwd,host]:[/^ls( |$)/,/^cd /,/^mkdir /,/^cd /,pwd,/^mkdir /,/^cd /,pwd]
    let step=0
    for(const cmd of commands)if(steps[step]?.test(cmd))step++
    return {step,complete:step===steps.length}
  }
  function complete(id,commands){
    if(typeof introChapter!=='undefined')return introChapter.passed(id,commands)
    return milestones(id,commands).complete
  }
  function ahead(id,a,b){
    // Commands alone must not replace a bookmark with the finish screen.
    if(!a.passed&&complete(id,a.commands))return false
    if(typeof introChapter!=='undefined')return introChapter.position(id,a)>introChapter.position(id,b)
    const diff=milestones(id,a.commands).step-milestones(id,b.commands).step
    return diff>0||diff===0&&(a.warm?.length||0)>(b.warm?.length||0)
  }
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
      // These are permanent IDs, not the current order on the screen. Keep
      // the full catalogue in a backup even on the guest edition.
      const valid=id=>Number.isInteger(id)&&id>=1&&id<=(key===net?15:3)
      const v=plain(value),pick=(o,ok)=>Object.fromEntries(Object.entries(plain(o)).filter(
        ([id,n])=>String(+id)===id&&valid(+id)&&ok(n)))
      return {steps:pick(v.steps,n=>Number.isInteger(n)&&n>0&&n<100),done:pick(v.done,time),last:valid(v.last)?v.last:0}
    }
    if(key===first){
      const v=plain(value),out={}
      const lines=(a,max=12)=>Array.isArray(a)&&a.length<=max&&a.every(c=>typeof c==='string'&&c.length<=150)
      for(const id of [1,2]){
        const r=v[id]
        if(!lines(r?.commands))continue
        out[id]={commands:r.commands}
        if(lines(r.warm,2))out[id].warm=r.warm
        if(time(r.time)&&lines(r.passed)&&complete(id,r.passed))Object.assign(out[id],{passed:r.passed,time:r.time})
      }
      return {...out,...([1,2].includes(v.last)?{last:v.last}:{})}
    }
    if(cases.includes(key))return {index:0,cases:Array(6).fill(null),medals:medals(value)}
    if(question.test(key))return answered(key,value)?{at:value.at,ok:value.ok}:undefined
    const id=workId(key)
    if(id&&(!valid(id,value)||key===earned(id)&&!full(value)))return undefined
    return value
  }
  function finished(get){
    const done=new Set(clean(path,get(path)).history.map(e=>e.id)),book=clean(first,get(first))
    for(const id of [1,2])if(book[id]?.passed)done.add(id)
    return done.size
  }
  const passed=(key,get)=>Object.keys(clean(key,get(key)).done).length
  const display='cyborg.linux.display.v1'
  const describe=(get,all)=>({lessons:finished(get),net:passed(net,get),app:passed(own,get),
    works:linkedLab?0:workIds(all).filter(id=>credit(id,get(earned(id)),get(last(id)))).length})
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
    for(const [key,value] of Object.entries(file.data))if(known(key)&&value!=null){
      const record=clean(key,value)
      if(record!==undefined)data.set(key,record)
    }
    return {data,saved:time(file.saved)?file.saved:0,file:describe(key=>data.get(key),[...data.keys()]),here:describe(here,keys()),
      name:data.get(display)?.name,mine:here(display)?.name}
  }
  function join(key,mine,theirs,data){
    if(key===path){
      mine=clean(path,mine)
      const history=new Map()
      for(const e of [...mine.history,...theirs.history])if(!history.has(e.id)||e.time<history.get(e.id))history.set(e.id,e.time)
      const further=theirs.history.length>mine.history.length||!mine.last
      const again={...mine.again}
      const out={steps:{...mine.steps},choices:{...mine.choices},
        history:Array.from(history,([id,time])=>({id,time})).sort((a,b)=>a.time-b.time),
        checked:order.filter(id=>mine.checked.includes(id)||theirs.checked.includes(id)),again,
        ...(further?{last:theirs.last??mine.last,place:theirs.place,route:theirs.route??mine.route}:{last:mine.last,place:mine.place,route:mine.route??theirs.route})}
      if((mine.route||'all')===(theirs.route||'all'))out.place??=mine.place??theirs.place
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
      if(!Object.keys(again).length)delete out.again
      return out
    }
    if(key===net||key===own){
      mine=clean(key,mine)
      const done={...theirs.done,...mine.done},steps={}
      for(const id of new Set([...Object.keys(mine.steps),...Object.keys(theirs.steps)]))
        if(!done[id])steps[id]=Math.max(mine.steps[id]||0,theirs.steps[id]||0)
      return {steps,done,last:Object.keys(theirs.done).length>Object.keys(mine.done).length||!mine.last?theirs.last:mine.last}
    }
    if(key===first){
      mine=clean(first,mine)
      const out={...theirs,...mine},local=clean(path,here(path)).again,incoming=data.get(path)?.again
      for(const id of [1,2]){
        const a=mine[id],b=theirs[id]
        if(!a||!b)continue
        const restart=(incoming?.[id]||0)-(local?.[id]||0)
        const place=restart>0||restart===0&&ahead(id,b,a)?b:a
        const pass=a.passed?a:b
        out[id]=pass.passed&&!place.passed?{...place,passed:pass.passed,time:pass.time}:place
      }
      return out
    }
    if(cases.includes(key)){
      const own=medals(mine),all=own.map((v,i)=>v||theirs.medals[i])
      return Array.isArray(mine?.cases)?{...mine,medals:all}:{...theirs,medals:all}
    }
    if(card.test(key)||question.test(key))return answered(key,theirs)>answered(key,mine)?theirs:mine===undefined?theirs:mine
    return mine===undefined?theirs:mine
  }
  // Preview and import use the same snapshot, including restart times before the path changes.
  function changes({data}){
    const out=new Map()
    // Secure a pass from either last attempt before replacing it, even if storage fills up.
    for(const id of workIds(data.keys())){
      const key=earned(id),mine=here(key),attempt=last(id),a=here(attempt),b=data.get(attempt)
      const pass=credit(id,mine,a,data.get(key),b)
      if(pass&&pass!==mine)out.set(key,pass)
      if(b&&(!valid(id,a)||b.time>a.time))out.set(attempt,b)
    }
    for(const [key,value] of data){
      if(workId(key))continue
      const mine=here(key),next=join(key,mine,value,data)
      const before=key===path||key===net||key===own||key===first?clean(key,mine):mine
      if(next!==mine&&JSON.stringify(next)!==JSON.stringify(before))out.set(key,next)
    }
    return out
  }
  const news=opened=>changes(opened).size>0
  function add(opened){
    try{
      for(const [key,value] of changes(opened))store.setItem(key,JSON.stringify(value))
      return true
    }catch{return false}
  }
  return {save,open,add,news}
}
