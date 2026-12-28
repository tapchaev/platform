import {mkdtemp,open,rm,rename} from 'node:fs/promises'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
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
export async function expand(image,dst,progress=()=>{}){
 const size=await expandedSize(image)
 const opts={windowsHide:true,timeout:900000}
 const reader=spawn(bundled?helper:'go',bundled?[image]:['run','-mod=readonly','.',image],{
  ...opts,cwd:bundled?root:path.join(root,'disk'),stdio:['ignore','pipe','ignore']})
 const writer=spawn(vbox,['convertfromraw','stdin',dst,String(size),'--format','VDI'],{...opts,stdio:['pipe','ignore','ignore']})
 let bytes=0,stamp=0
 try{
  const [[read],[write]]=await Promise.all([once(reader,'exit'),once(writer,'exit'),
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
  if(read!==0||write!==0||bytes!==size)throw Error()
 }catch{
  reader.kill();writer.kill()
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
