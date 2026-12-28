import {spawn} from 'node:child_process'
import {createSocket} from 'node:dgram'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {byID,root,ready,connection} from './vbox.mjs'

const loopback='127.0.0.1'
export const voicePorts=[5070,...Array.from({length:12},(_,i)=>16000+i)]
let current
export const voiceConnected=()=>!!current?.connected
export function disconnectVoice(){current?.close()}

// SIP and RTP replies through VirtualBox's UDP NAT can be lost on macOS.
// Bind only loopback, and return replies only to an existing local phone.
export async function connectVoice(){
 if(voiceConnected())return
 const m=byID('voice-01')
 if(!await ready(m))throw Error('Дождись загрузки voice-01.')
 const source=await readFile(root+'/scripts/voice.py','utf8')
 const sockets=[],clients=new Map()
 let ssh,seq=0
 const session={close(){
   if(current!==session)return
   current=null
   for(const socket of sockets)socket.close()
   ssh?.stdin.end()
   ssh?.kill()
 }}
 current=session
 try{
  for(const port of voicePorts){
   const socket=createSocket('udp4')
   socket.bind(port,loopback)
   await once(socket,'listening')
   sockets.push(socket)
   socket.on('error',session.close)
   socket.on('message',(buf,src)=>{
    if(!session.connected||src.address!==loopback||buf.length>8192||ssh.stdin.writableLength>262144)return
    const key=port+'-'+src.port
    let phone=clients.get(key)
    if(!phone){
     if(clients.size>=64)return
     phone={socket,port:src.port,tag:String(++seq)}
     clients.set(key,phone)
    }
    ssh.stdin.write(phone.tag+' '+port+' '+buf.toString('base64')+'\n')
   })
  }
  ssh=spawn(...connection(m,"python3 -u -c '"+source.replaceAll("'","'\\''")+"'"),{windowsHide:true,stdio:['pipe','pipe','ignore']})
  ssh.on('error',session.close)
  ssh.stdin.on('error',session.close)
  ssh.on('exit',session.close)
  const lines=createInterface({input:ssh.stdout})
  const [first]=await once(lines,'line',{signal:AbortSignal.timeout(9000)})
  if(first!=='ready'||current!==session)throw Error('startup')
  lines.on('line',line=>{
   if(current!==session||line.length>12000)return
   const [tag,encoded]=line.split(' ')
   if(!encoded)return
   for(const peer of clients.values()){
    if(peer.tag===tag){peer.socket.send(Buffer.from(encoded,'base64'),peer.port,loopback);break}
   }
  })
  session.connected=true
 }catch(e){
  session.close()
  throw Error(e.code==='EADDRINUSE'?'Порт занят на компьютере. Освободи UDP 5070 и 16000–16011.':'Не удалось подключить телефоны. Проверь SSH и Python 3 на voice-01.')
 }
}
