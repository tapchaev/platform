// Shared by the host and the technical frame. Local outcomes never imply course credit.
export function frameMessage(event,frame,origin,type,n){
  if(!frame?.contentWindow||event.source!==frame.contentWindow||event.origin!==origin||
    event.data?.type!==type||(n!==undefined&&event.data.n!==n))return null
  return event.data
}

export function normalize(task,r){
  if(!r||r.example!==false||!Number.isSafeInteger(r.time)||r.time<=0||r.time>=8640000000000000||
    r.total!==task.keys.length||!Number.isInteger(r.passed)||r.passed<0||r.passed>r.total||
    !Array.isArray(r.failed)||r.failed.length!==r.total-r.passed||new Set(r.failed).size!==r.failed.length||
    !r.failed.every(k=>task.keys.includes(k)))return null
  const {time,passed,total}=r,failed=task.keys.filter(k=>r.failed.includes(k))
  const receipt={time,passed,total,example:false,failed}
  if(task.restartCheck&&r.verified===true&&passed===total)receipt.verified=true
  if(task.restartCheck&&r.afterRestart===true&&passed<total)receipt.afterRestart=true
  if(task.n===4&&failed.includes('photos')&&Array.isArray(r.badPhotos)){
    const bad=[1,2,3].filter(i=>r.badPhotos.includes(i))
    if(bad.length)receipt.badPhotos=bad
  }
  return receipt
}

export function receiptFor(task,{pending,notice,result,ready}){
  // A boot, initial poll, other tab's action or a different work can also update /api/state.
  if(!pending||!ready||!Number.isSafeInteger(pending.serial)||pending.serial<=0||
    !Number.isSafeInteger(pending.at)||pending.at<=0||notice?.serial!==pending.serial||
    notice.ok!==true||notice.n!==task.n||pending.action!==notice.action||
    !Array.isArray(result?.passed)||result.installing!==false||result.time<pending.at||
    new Set(result.passed).size!==result.passed.length||!result.passed.every(k=>task.keys.includes(k)))return null
  const total=task.keys.length,passed=result.passed.length
  const restart=task.restartCheck&&notice.action===(task.n===49?'verify-shop':'verify-restart')
  if(notice.action!=='check'&&(!restart||passed===total&&result.verified!==true))return null
  return normalize(task,{passed,total,time:result.time,example:false,failed:task.keys.filter(k=>!result.passed.includes(k)),
    // The pilot may remember a previous verification during the same boot.
    // Only the explicit restart action establishes a new verification time.
    verified:restart&&result.verified,afterRestart:restart,badPhotos:result.badPhotos})
}

function resultKey(task){return 'daymayr.practice.result.v1.'+task.id}

// Keep the latest attempt flat so earlier clients can still read it. Its
// optional previous field contains one independent full result, never a chain.
function withPrevious(task,latest,prior){
  if(!latest)return null
  const previous=normalize(task,prior)
  if(!previous||previous.time>=latest.time||previous.passed!==previous.total)return latest
  if(latest.passed===latest.total&&(!previous.verified||latest.verified))return latest
  return {...latest,previous}
}
function storedResult(task,storage){
  const text=(storage||localStorage).getItem(resultKey(task))
  let raw
  try{raw=JSON.parse(text)}catch{return null}
  return withPrevious(task,normalize(task,raw),raw?.previous)
}
export function readResult(task,storage){
  try{return storedResult(task,storage)}
  catch{return null}
}
export function storeResult(task,raw,storage,current){
  let last=null,readable=true
  try{last=storedResult(task,storage)}catch{readable=false}
  if(current&&(!last||current.time>last.time))last=current
  const next=withPrevious(task,normalize(task,raw),last?.previous||last)
  if(!next||last&&last.time>=next.time)return last
  // A single write keeps both dates together on quota errors. Don't overwrite
  // an unreadable prior result even if the storage still accepts writes.
  if(!readable)return {...next,temporary:true}
  try{(storage||localStorage).setItem(resultKey(task),JSON.stringify(next))}
  catch{return {...next,temporary:true}}
  return next
}
