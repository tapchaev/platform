import http from 'node:http'
import https from 'node:https'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {company,byID} from './machines.mjs'
import {activeStates} from './desk.mjs'
import {guest,forward} from './vbox.mjs'
import {lessons} from './lessons.mjs'
import {checkResult} from './grading.mjs'

export {company}
export const projectIds=company.map(s=>s.id)

// Keep the original two-VM lessons available, including on smaller laptops.
// Additional machines may only be the four known servers from the project.
export function plan(inventory,requested,memory){
 const group=inventory.filter(v=>activeStates.has(v.state)||requested.includes(v.id))
 const other=group.filter(v=>!projectIds.includes(v.id))
 const limit=other.length?2:4
 const ram=group.reduce((sum,v)=>sum+v.ram,0)
 let reason=''
 if(requested.some(id=>!group.some(v=>v.id===id&&v.state!=='unavailable')))reason='Проверь доступность машин в VirtualBox.'
 else if(group.length>limit)reason='Вместе можно запустить только серверы DAYMAYR. Вне проекта — '+other.map(v=>v.id).join(', ')+'. Сначала сохрани работу и выключи лишние ВМ.'
 else if(group.length<=2&&ram+2>memory)reason='Недостаточно памяти. Оставь минимум 2 ГиБ для системы и браузера.'
 else if(group.length>2&&ram+4>memory)reason='Серверам нужно '+ram+' ГиБ. Оставь ещё 4 ГиБ для системы и браузера. Запускай серверы по очереди.'
 return {ram,limit,reason}
}

// Read-only checks. Never open the shop automatically (visits affect lesson 49).
const probes={
 'final-01':`systemctl is-active --quiet nginx && echo nginx
systemctl is-active --quiet php8.3-fpm && echo php
systemctl is-active --quiet mariadb && echo maria
exit 0`,
 'net-01':`lookup(){ dig +tcp +time=2 +tries=1 +short @192.168.56.53 "$1" A; }
systemctl is-active --quiet named && [[ $(lookup daymayr.test) == 192.168.56.49 && $(lookup mail.daymayr.test) == 192.168.56.53 ]] && echo dns
systemctl is-active --quiet smbd && sudo -n testparm -s --section-name=public --parameter-name=path 2>/dev/null | grep -Fxq /srv/samba/public && echo smb
systemctl is-active --quiet stalwart && ss -lntH 'sport = :993' | grep -q . && ss -lntH 'sport = :587' | grep -q . && echo mail
curl --noproxy '*' -fsS --max-time 4 http://127.0.0.1:8846/ | grep -Eiq 'roundcube|rcmloginuser' && echo webmail
exit 0`,
 'monitor-01':`systemctl is-active --quiet zabbix-server && echo zabbix
curl --noproxy '*' -fsS --max-time 4 http://127.0.0.1/zabbix/ | grep -iq zabbix && echo panel
exit 0`
}
export async function inspectCompany(inventory,run=guest,check=checkResult){
 const result={}
 await Promise.all(company.map(async ({id,checks})=>{
  if(!inventory.find(m=>m.id===id)?.ready)return
  try{
   const lines=id==='pbx-01'?(await check(lessons.find(l=>l.n===45),run)).passed:
    (await run(byID(id),probes[id])).split(/\r?\n/)
   result[id]=Object.keys(checks).filter(key=>lines.includes(key))
  }catch{result[id]=null}
 }))
 return result
}

// Bound only while requested. Never accept a destination, port or key from HTTP.
const services=['192.168.56.53:53','192.168.56.53:445','127.0.0.1:8846']
export const ports=[48053,48445,48446]
const openStream=dest=>spawn(...forward(dest),{windowsHide:true,stdio:['pipe','pipe','ignore']})
export function workstation(connect=openStream,local=ports){
 const listeners=[],clients=new Set()
 function close(){
  for(const server of listeners.splice(0))server.close()
  for(const socket of clients)socket.destroy()
 }
 async function open(){
  if(listeners.length)throw Error('Подключение уже открыто.')
  try{
   for(const [i,dest] of services.entries()){
    const server=createServer(socket=>{
     if(clients.size>=24)return socket.destroy()
     let ssh
     try{ssh=connect(dest)}catch{return socket.destroy()}
     clients.add(socket)
     const end=()=>socket.destroy()
     socket.setTimeout(30*60*1000,end)
     socket.on('error',end)
     socket.once('close',()=>{clients.delete(socket);ssh.kill()})
     ssh.on('error',end)
     ssh.stdin.on('error',end)
     ssh.stdout.on('error',end)
     socket.pipe(ssh.stdin)
     ssh.stdout.pipe(socket)
    })
    listeners.push(server)
    server.listen({host:'127.0.0.1',port:local[i],exclusive:true})
    await once(server,'listening')
    server.on('error',close)
   }
   return listeners.map(s=>s.address())
  }catch(e){
   close()
   throw Error(e.code==='EADDRINUSE'?'Локальный порт '+e.port+' уже занят. Освободи его и попробуй снова.':'Не удалось открыть локальные порты.')
  }
 }
 return {open,close,active:()=>listeners.length===services.length}
}

// The student explicitly triggers one visit from the host. No cookies, response
// body or redirect target is forwarded. Only the local shop uses a training cert.
function pageStatus(url){
 return new Promise((resolve,reject)=>{
  const shop=url==='https://127.0.0.1:48449/'
  if(!shop&&!url.startsWith('http://127.0.0.1:'))return reject(Error('Invalid endpoint'))
  const transport=shop?https:http
  const options={agent:false,signal:AbortSignal.timeout(7000)}
  if(shop)Object.assign(options,{servername:'daymayr.test',rejectUnauthorized:false})
  transport.get(url,options,res=>{
   resolve(res.statusCode)
   res.destroy()
  }).once('error',reject)
 })
}
export async function probePages(inventory,connected,request=pageStatus){
 const result={}
 await Promise.all(company.map(async ({id,url})=>{
  if(!inventory.find(m=>m.id===id)?.ready||id==='net-01'&&!connected)return
  try{result[id]=await request(url)}catch{result[id]=0}
 }))
 return result
}
