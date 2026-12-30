import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {byID,guest,ready,connection,vb} from './vbox.mjs'
import {lessons} from './lessons.mjs'

export {activeStates} from './lifecycle.mjs'
export const isUUID=s=>typeof s==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s)
export function snapshotEntries(text){
 const fields=new Map(text.split(/\r?\n/).map(line=>line.match(/^(Snapshot(?:Name|UUID)(?:-\d+)*)="([^"]*)"$/)?.slice(1)).filter(Boolean))
 const list=[]
 for(const [key,name] of fields){
  if(!key.startsWith('SnapshotName')||!/^DAYMAYR-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(name))continue
  const uuid=fields.get(key.replace('Name','UUID'))
  if(isUUID(uuid))list.push({name,uuid})
 }
 return list.sort((a,b)=>b.name.localeCompare(a.name))
}
export async function checkpoint(vm,action,uuid,run=vb){
 if(!vm.rec?.uuid||!['poweroff','running','saved','aborted'].includes(vm.state))throw Error('Машина недоступна.')
 if(action!=='list'&&vm.state!=='poweroff')throw Error('Сначала штатно выключи машину в лаборатории.')
 const command=(...args)=>run('snapshot',vm.rec.uuid,...args)
 if(action==='snapshot')return command('take','DAYMAYR-'+new Date().toISOString().replace(/[:.]/g,'-'))
 // VirtualBox 7.2 on macOS reports a missing first snapshot as exit 1.
 // Never suppress an access failure or an unavailable machine.
 let listing
 try{listing=await command('list','--machinereadable')}
 catch(err){
  if(err.code!==1||err.message.trim()!=='This machine does not have any snapshots')throw err
  listing=''
 }
 const items=snapshotEntries(listing)
 if(action==='list')return items
 if(action!=='restore'||!items.some(item=>item.uuid===uuid))throw Error('Снимок этой машины не найден.')
 return command('restore',uuid)
}
export async function services(m,execute=guest){
 if(m.id!=='final-01')return null
 try{
  const result=await execute(m,'for unit in nginx php8.3-fpm mariadb; do systemctl is-active "$unit" 2>/dev/null || :; done',6000)
  const lines=result.split(/\r?\n/)
  if(lines.length!==3)return null
  return Object.fromEntries(['nginx','php','maria'].map((key,i)=>[key,lines[i]==='active']))
 }catch{return null}
}
export const sshTarget=(n,id)=>lessons.some(l=>l.n===n&&(l.projectIds||l.ids).includes(id))?byID(id):undefined
export const validSize=o=>Number.isInteger(o?.cols)&&o.cols>=12&&o.cols<=500&&Number.isInteger(o.rows)&&o.rows>=2&&o.rows<=200
const sessions=new Map()
export function endSessions(id){
 for(const session of sessions.values())if(session.id===id)session.close()
}
export const sessionCount=()=>sessions.size
export const sessionNames=()=>[...new Set(Array.from(sessions.values(),s=>s.id))]
// The client can select only a lesson and its machine. Neither the SSH invocation,
// the account nor local paths or ports are taken from the browser.
export async function terminalRequest(route,body,res,send){
 if(!body||typeof body!=='object')return send(400,{})
 if(route==='open'){
  const {n,id}=body,m=sshTarget(n,id)
  if(!m||!validSize(body)||Object.keys(body).some(k=>!['n','id','cols','rows'].includes(k)))return send(400,{})
  if(!await ready(m))return send(409,{})
  if(res.destroyed)return
  if(sessions.size>=8)return send(429,{})
  const token=randomBytes(24).toString('hex')
  const proc=spawn(...connection(m,null,body),{stdio:['pipe','pipe','ignore'],windowsHide:true})
  const timeout=setTimeout(close,30*60*1000)
  function close(){
   if(!sessions.delete(token))return
   clearTimeout(timeout)
   proc.stdin.destroy()
   proc.kill()
   if(!res.writableEnded)res.end()
  }
  sessions.set(token,{id,proc,timeout,close})
  proc.on('error',close)
  proc.stdin.on('error',close)
  proc.once('close',close)
  res.on('close',close)
  res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Session':token,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'})
  res.flushHeaders()
  proc.stdout.pipe(res,{end:false})
  return
 }
 const session=sessions.get(body.token)
 if(!session)return send(410,{})
 if(route==='close'){session.close();return send(200,{})}
 if(route!=='write')return send(404,{})
 const packet=typeof body.data==='string'&&body.data.length<=8192?{data:body.data}:validSize(body)?{cols:body.cols,rows:body.rows}:null
 if(!packet)return send(400,{})
 session.timeout.refresh()
 if(session.proc.stdin.writableLength>131072)return send(429,{})
 session.proc.stdin.write(JSON.stringify(packet)+'\n',err=>send(err?410:200,{}))
}

// Explicit single visit, separate from the existing grading request. The only
// endpoint is the guest's own loopback with the self-signed training certificate.
export async function probeShop(execute=guest){
 try{
  // One visit only. A healthy local backend must not hide a broken name.
  const result=await execute(byID('final-01'),`
if [[ $(getent ahostsv4 daymayr.test | awk '{print $1}' | sort -u) == 127.0.0.1 ]]; then
 echo local
 set -- -4
else
 echo fallback
 set -- --resolve daymayr.test:443:127.0.0.1
fi
curl --noproxy '*' -ksS --max-time 6 --max-filesize 524288 "$@" -w '\\n%{http_code}' https://daymayr.test/ || :`,11000)
  const domain=result.startsWith('local\n')
  const code=Number(result.match(/\n([1-5]\d\d)$/)?.[1])||0
  return {code,domain,collection:code===200&&result.includes('<h1>DAYMAYR Boutique</h1>')&&result.includes('Осенняя коллекция')&&!result.includes('Ошибка БД')}
 }catch{return {code:0,collection:false,domain:null}}
}
