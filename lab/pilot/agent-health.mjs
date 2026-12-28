// A launcher may already have a private IPC pipe to its agent. Verify that
// the child's event loop is responsive and that its HTTP listener is bound.
// One request at a time even if two browser tabs ask for /lab-status.
export const name='daymayr-vbox-47-host-v1'
export function responder(channel,listener){
 channel.on('message',msg=>{
  if(msg?.type!=='health'||!Number.isSafeInteger(msg.id)||!channel.connected)return
  channel.send({app:name,id:msg.id,listening:listener.listening},()=>{})
 })
}
export function probe(child,timeout=3000){
 let next=0,pending
 return function check(){
  if(!child.connected)return Promise.resolve(false)
  if(pending)return pending
  const id=++next
  pending=new Promise(resolve=>{
   const done=ok=>{
    clearTimeout(timer)
    child.off('message',receive)
    child.off('disconnect',lost)
    resolve(ok)
   }
   const receive=msg=>{
    if(msg?.app===name&&msg.id===id)done(msg.listening===true)
   }
   const lost=()=>done(false)
   const timer=setTimeout(lost,timeout)
   child.on('message',receive)
   child.once('disconnect',lost)
   try{child.send({type:'health',id},err=>{if(err)lost()})}catch{lost()}
  }).finally(()=>{pending=undefined})
  return pending
 }
}
