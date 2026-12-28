import {machines,plans,recall,guide,network,notes,sources,tunnel} from './model.mjs'
import {chapters} from '../../school/path.mjs'
import {readFileSync as read, writeFileSync as write,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const lessons=chapters.flatMap(({title,ids,id})=>ids.map(exportId=>({chapter:title,section:id,exportId})))
assert.deepEqual(lessons.map(l=>l.exportId),[1,2,3,4,11,35,36,28,41,29,31,43,26,27,12,20,17,24,42,23,6,45,37,48,7,5,10,21,47,18,19,40,44,38,32,34,33,13,22,25,46,39,16,8,9,30,14,15,49])
assert.equal(plans.length,47)
assert.equal(recall.length,47)
const vm=Object.fromEntries(Object.entries(machines).map(([k,[name,lastOctet,role,ram,disk,os='Ubuntu 24.04 LTS']])=>{
 const lessons=plans.filter(([n,t,keys])=>keys.includes(k)||n===47&&k==='w').map(p=>p[0])
 return [k,{k,name,ip:'192.168.56.'+lastOctet,role,ram,disk,os,lessons,first:lessons[0],last:lessons.at(-1)}]
}))
assert.equal(new Set(Object.values(vm).map(x=>x.ip)).size,13)
const work=plans.map(([n,title,keys,start,link,check,end],i)=>{
 assert.equal(n,i+3)
 const all=n===47?'zwb':keys
 assert.ok([start,link,check,end].every(Boolean)&&[...all].every(k=>k in vm || n===43&&k==='x'))
 const created=[...all].filter(k=>vm[k]?.first===n)
 return {n,title,question:recall[i],keys,created,start,link,check,end,...lessons[n-1]}
})
const data={vm,work,guide,network,notes,sources,tunnel}
mkdirSync('../../tmp/pdfs',{recursive:true})
write('../../tmp/pdfs/plan.json',JSON.stringify(data,null,2))
write('index.html',read('view.html','utf-8').replace('/*APP*/',()=>read('core.js','utf-8')+'\n'+read('app.js','utf-8')).replace('/*PAYLOAD*/',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
console.log(work.length,'работ,',Object.keys(vm).length,'профилей ВМ, новые машины по урокам:',work.filter(w=>w.created.length).map(w=>w.n+'='+w.created.join('')).join(' '))
