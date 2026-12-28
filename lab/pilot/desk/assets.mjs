import fs from 'node:fs/promises'
import {chapters} from '../../../school/path.mjs'
import {lessons} from '../lessons.mjs'

const entries=new Map()
function register(url,name=url.slice(1)){
 entries.set(url,new URL(name,import.meta.url))
}
const mime={css:'text/css',js:'application/javascript',webp:'image/webp',woff2:'font/woff2'}
for(const file of ['art.js','project.js','cabinet.js','cabinet.css','common.js','console.js','console.css','vendor/xterm.js','vendor/addon-fit.js','vendor/xterm.css'])register('/'+file)
for(const file of ['client.webp','host.webp','storage.webp','topology.css'])register('/'+file)
for(const name of ['aslan.webp','golos-text-latin.woff2','golos-text-cyrillic.woff2'])register('/'+name,'../../../assets/ascent/'+name)
register('/daymayr.webp','../../../assets/daymayr/story/lesson-49.webp')
const order=chapters.flatMap(c=>c.ids)
const route=order.map((id,i)=>{
 const chapter=chapters.find(c=>c.ids.includes(id))
 return {n:i+1,ch:chapter.id,chapter:chapter.title}
})
export function frameName(url){
 const match=/^\/(cabinet|console)\/([1-9]\d?)$/.exec(url)
 if(!match)return null
 const n=Number(match[2])
 return (match[1]==='cabinet'?n<=order.length:lessons.some(t=>t.n===n))?match[1]:null
}
export async function serveDesk(url,frame,send,nonce,origins){
 if(frame){
  let markup=await fs.readFile(new URL(frame+'.html',import.meta.url),'utf8')
  if(frame==='cabinet'){
    const icons=await fs.readFile(new URL('../../../school/ascent/icons.svg',import.meta.url),'utf8')
    markup=markup.replace('<!--ICONS-->',()=>icons.replaceAll('id="','id="lc-')).replace('@@ROUTE@@',JSON.stringify(route).replaceAll('<','\\u003c'))
  }
  send(200,markup.replace('@@NONCE@@',nonce).replace('@@PARENTS@@',origins.join(' ')),'text/html')
  return true
 }
 if(!entries.has(url))return false
 send(200,await fs.readFile(entries.get(url)),mime[url.split('.').at(-1)])
 return true
}
