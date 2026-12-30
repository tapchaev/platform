// A new version of Lab: found once a day or on request, downloaded only when the learner asks for it.
// The request carries nothing about the learner. The address never comes from the answer:
// a manifest can only name a version, its archive on the same site and the expected checksum.
import {readFileSync} from 'node:fs'
import {mkdir,open,rename,rm,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import os from 'node:os'
import path from 'node:path'

const run=promisify(execFile)
const site='https://cyberobarg.ru/lab/'
const day=24*3600*1000,limit=300e6
export const own=JSON.parse(readFileSync(new URL('version.json',import.meta.url),'utf8'))
export const command='curl -fsSL https://cyberobarg.ru/install | sh'
export const appName='DAYMAYR Lab.app'

export function newer(a,b){
 const [x,y]=[a,b].map(v=>v.split('.').map(Number))
 for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i]
 return false
}
// Anything unexpected in the answer means «no news», never an error on the screen.
export function manifest(value,kind){
 const file=value?.files?.[kind]
 if(!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(value?.version)||!file)return null
 if(!/^DAYMAYR-Lab-[a-z0-9-]+\.(zip|tar\.gz)$/.test(file.name)||!/^[a-f0-9]{64}$/.test(file.sha256))return null
 if(!Number.isSafeInteger(file.bytes)||file.bytes<1||file.bytes>limit)return null
 const notes=(Array.isArray(value.notes)?value.notes:[]).filter(s=>typeof s==='string'&&s.trim()&&s.length<=160).slice(0,6)
 return {version:value.version,notes,name:file.name,sha256:file.sha256,bytes:file.bytes}
}
export async function latest(kind,request=fetch){
 const res=await request(site+'latest.json',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('No manifest')
 const text=await res.text()
 return text.length>20000?null:manifest(JSON.parse(text),kind)
}
// The unpacked program must be this very app, of the promised version, with an intact signature.
export async function inspect(app){
 const field=async key=>(await run('/usr/bin/plutil',['-extract',key,'raw',path.join(app,'Contents/Info.plist')])).stdout.trim()
 if(await field('CFBundleIdentifier')!=='app.daymayr.lab')throw Error('Another program')
 await run('/usr/bin/codesign',['--verify','--deep','--strict',app])
 return field('CFBundleShortVersionString')
}
const unpack=(zip,dir)=>run('/usr/bin/ditto',['-x','-k',zip,dir])

export function createUpdates({send,version=own.version,kind='mac',request=fetch,look=inspect,extract=unpack,now=Date.now,
 dir=path.join(os.homedir(),'Library/Caches/app.daymayr.lab/update')}){
 const app=path.join(dir,appName)
 let found=null,ready=null,loading=null,checked=-Infinity,timer,looking=null,staged
 const about=()=>({version:found.version,notes:found.notes,bytes:found.bytes})
 // A copy that was downloaded earlier and still waits for its restart.
 async function waiting(){
  if(!await access(app).then(()=>true,()=>false))return
  const staged=await look(app).catch(()=>null)
  if(staged&&newer(staged,version)){ready=staged;send({update:'ready',version:staged,app})}
  else await rm(dir,{recursive:true,force:true})
 }
 // The daily check is silent. A learner who asked gets an answer in any case.
 async function check(asked=false){
  // A copy that is already here has announced itself and needs only a restart.
  if(asked){await staged;if(ready)return}
  if(loading)return
  if(looking){await looking;if(!asked)return}
  if(!asked&&now()-checked<day)return
  looking=latest(kind,request).then(next=>{
   checked=now()
   if(!next)throw Error('No manifest')
   if(!newer(next.version,ready||version))return asked&&send({update:'fresh'})
   found=next
   send({update:'available',...about()})
  }).catch(()=>{if(asked)send({update:'offline'})}).finally(()=>{looking=null})
  await looking
 }
 async function load(signal){
  await rm(dir,{recursive:true,force:true})
  ready=null
  await mkdir(dir,{recursive:true,mode:0o700})
  const zip=path.join(dir,'lab.zip'),fresh=path.join(dir,'new')
  // Thirty silent seconds are a lost connection, however slow the network is.
  const stall=new AbortController(),any=AbortSignal.any([signal,stall.signal])
  let quiet=setTimeout(()=>stall.abort(),30000)
  try{
   const res=await request(site+found.version+'/'+found.name,{redirect:'error',signal:any})
   if(!res.ok||!res.body)throw Error('No archive')
   const file=await open(zip,'wx',0o600),sum=createHash('sha256')
   let done=0,stamp=0
   try{
    for await(const chunk of res.body){
     clearTimeout(quiet);quiet=setTimeout(()=>stall.abort(),30000)
     done+=chunk.length
     if(done>found.bytes)throw Error('Longer than promised')
     sum.update(chunk)
     await file.writeFile(chunk)
     if(now()-stamp>200){stamp=now();send({update:'loading',...about(),done})}
    }
   }finally{await file.close()}
   if(done!==found.bytes||sum.digest('hex')!==found.sha256)throw Error('Checksum')
  }finally{clearTimeout(quiet)}
  signal.throwIfAborted()
  send({update:'loading',...about(),done:found.bytes})
  await extract(zip,fresh)
  await rm(zip)
  if(await look(path.join(fresh,appName))!==found.version)throw Error('Another version')
  signal.throwIfAborted()
  await rename(path.join(fresh,appName),app)
  await rm(fresh,{recursive:true})
  ready=found.version
  send({update:'ready',...about(),app,asked:true})
 }
 return {
  async start(){
   await (staged=waiting())
   await check()
   // The clock stops while a Mac sleeps, so the date is compared every hour.
   timer=setInterval(()=>check(),3600*1000);timer.unref?.()
  },
  check,
  update(){
   if(!found||loading)return
   const cancel=new AbortController()
   send({update:'loading',...about(),done:0})
   loading={cancel,job:load(cancel.signal).catch(async error=>{
    await rm(dir,{recursive:true,force:true}).catch(()=>{})
    if(cancel.signal.aborted)send({update:'available',...about()})
    else send({update:'failed',...about(),space:error.code==='ENOSPC'||/no space left/i.test(error.stderr||'')})
   }).finally(()=>{loading=null})}
   return loading.job
  },
  cancel(){loading?.cancel.abort()},
  get latest(){return found?.version??ready},
  async stop(){clearInterval(timer);loading?.cancel.abort();await loading?.job}
 }
}
