import {mkdtemp,open,rm,rename} from 'node:fs/promises'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {pipeline} from 'node:stream/promises'
import {media} from './media.mjs'
import {bundled,helper,host,root,vbox} from './platform.mjs'

// The checked QCOW2 release images have a fixed virtual size in their header.
// Passing that size to VirtualBox avoids a 3–3.5 GiB temporary raw file.
export async function expandedSize(image){
 const fd=await open(image,'r')
 try{
  const header=Buffer.alloc(32)
  const {bytesRead}=await fd.read(header,0,32,0)
  const size=Number(header.readBigUInt64BE(24))
  if(bytesRead!==32||header.readUInt32BE(0)!==0x514649fb||![3758096384,3221225472].includes(size))throw Error('Неожиданный формат учебного диска.')
  return size
 }finally{await fd.close()}
}
export async function expand(image,dst,progress=()=>{},launch=spawn){
 const size=await expandedSize(image)
 const opts={windowsHide:true,shell:false,timeout:900000}
 const children=[],closed=[]
 function start(...args){
  const child=launch(...args)
  children.push(child)
  closed.push(new Promise(resolve=>{
   let failed=false
   child.on('error',()=>{failed=true})
   child.once('close',code=>resolve(!failed&&code===0))
  }))
  return child
 }
 let bytes=0,stamp=0
 try{
  const reader=start(bundled?helper:'go',bundled?[image]:['run','-mod=readonly','.',image],{
   ...opts,cwd:bundled?root:path.join(root,'disk'),stdio:['ignore','pipe','ignore']})
  const writer=start(vbox,['convertfromraw','stdin',dst,String(size),'--format','VDI'],{...opts,stdio:['pipe','ignore','ignore']})
  await Promise.all([...closed.map(done=>done.then(ok=>{if(!ok)throw Error()})),
   pipeline(reader.stdout,async function*(body){
    for await(const chunk of body){
     bytes+=chunk.length
     if(Date.now()>stamp+900){
      stamp=Date.now()
      progress('Готовлю диск для VirtualBox · '+Math.floor(100*bytes/size)+'%')
     }
     yield chunk
    }
   },writer.stdin)])
  if(bytes!==size)throw Error()
 }catch{
  // Windows can keep the temporary VDI locked until both processes close.
  // A failure spawning the second process must also reap the first.
  for(const child of children)if(child.exitCode===null&&child.signalCode===null)child.kill()
  await Promise.all(closed)
  throw Error(bundled?'Не получилось подготовить диск. Проверь свободное место и повтори запуск.':'Проверь свободное место и наличие Go. В готовой сборке программа подготовки дисков уже есть.')
 }
}
export async function prepareTemplate(dir,template,progress){
 const image=await media(template==='bookworm'?host.image:'noble',progress)
 const temp=await mkdtemp(path.join(dir,'convert.'))
 try{
  const vdi=path.join(temp,template+'.vdi')
  progress('Распаковываю образ · '+host.image)
  await expand(image,vdi,progress)
  await rename(vdi,path.join(dir,template+'.vdi'))
 }finally{await rm(temp,{recursive:true,force:true})}
}
