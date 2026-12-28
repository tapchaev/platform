// Optional network status for the public operating system images pinned by the course.
// HEAD only. Follow redirects only within the providers, without credentials or cookies.
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=resolve(process.argv[2]||'output/launch-audit')
const {files}=await import(pathToFileURL(resolve('lab/pilot/media.mjs')))
const result=[]
const providers=['cloud-images.ubuntu.com','cloud.debian.org','cdimage.debian.org','cdimage.debian.net']
for(const [id,[url,sum]] of Object.entries(files)){
 assert(/^[a-z0-9-]+$/.test(id))
 assert([64,128].includes(sum.length))
 const item={id,url,utc:new Date().toISOString(),status:[],bytes:0,ok:false}
 try{
   let next=new URL(url)
   for(let i=0;i<6;i++){
     if(next.protocol!=='https:'||next.port||next.username||next.password||(!providers.includes(next.hostname)&&!(i>0&&next.hostname.endsWith('.ftp.acc.umu.se'))))
       throw Error('unapproved redirect')
     const res=await fetch(next,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(24000)})
     item.status.push(res.status)
     item.lastHost=next.hostname
     if(res.ok){
       item.bytes=Number(res.headers.get('content-length'))||null
       item.ok=!item.bytes||item.bytes<=2**30
       break
     }
     if(![301,302,303,307,308].includes(res.status)||!res.headers.get('location'))break
     next=new URL(res.headers.get('location'),next)
   }
 }catch(e){item.error=e.cause?.code||e.name}
 result.push(item)
 console.log(id,item.status.join('/'),item.bytes,item.ok,item.error||'')
}
mkdirSync(dir,{recursive:true})
writeFileSync(join(dir,'media.json'),JSON.stringify(result,null,2)+'\n')
if(!result.every(x=>x.ok))process.exitCode=1
