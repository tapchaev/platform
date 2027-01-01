import {createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'

export const index=new URL('../../web/index.html',import.meta.url)
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json; charset=utf-8',woff2:'font/woff2',webp:'image/webp',png:'image/png'}
function encoding(accept=''){
 const qualities=new Map(accept.toLowerCase().split(',').map(part=>{
  const [name,q]=part.trim().split(/\s*;\s*q\s*=/)
  return [name,q===undefined?1:Number(q)]
 }))
 const q=name=>qualities.get(name)??qualities.get('*')??0
 return q('br')>0&&q('br')>=q('gzip')?'br':q('gzip')>0?'gzip':null
}

export async function serveCourse(req,res){
 const miss=()=>{res.writeHead(404,{'Cache-Control':'no-store'});res.end()}
 if(req.headers.host!=='127.0.0.1:'+req.socket.localPort||!['GET','HEAD'].includes(req.method))return miss()
 const page=req.url==='/'||req.url==='/index.html'
 const asset=req.url.match(/^\/assets\/((?:art|font|tree|tree-mobile|school|course|lesson-[1-9]\d?)-[a-f0-9]{20}\.(js|json|woff2|webp|png))(\?retry=[1-9]\d{0,5})?$/)
 if(!page&&(!asset||asset[3]&&asset[2]!=='js'))return miss()
 const type=page?'html':asset[2]
 const text=page||type==='js'||type==='json'
 const coding=text?encoding(req.headers['accept-encoding']):null
 const name=page?'index.html':'assets/'+asset[1]
 const target=new URL(name+(coding==='br'?'.br':coding?'.gz':''),index)
 try{
  const {size}=await stat(target)
  res.writeHead(200,{
   'Content-Type':mime[type],'Content-Length':size,
   'Cache-Control':page?'no-store':'public, max-age=31536000, immutable',
   'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff',
   'Cross-Origin-Resource-Policy':'same-origin',
   ...(text?{'Vary':'Accept-Encoding'}:{}),
   ...(coding?{'Content-Encoding':coding}:{})
  })
  if(req.method==='HEAD')return res.end()
  await pipeline(createReadStream(target),res)
 }catch{
  if(!res.headersSent)miss()
  else res.destroy()
 }
}
