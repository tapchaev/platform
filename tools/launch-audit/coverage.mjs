// Join by control number. Reruns take precedence and never inflate the denominator.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const [folder='output/launch-audit',dest=folder]=process.argv.slice(2)
const input=resolve(folder),output=resolve(dest)
mkdirSync(output,{recursive:true})
const rows=file=>readFileSync(join(input,file+'.jsonl'),'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s))
const quote=value=>{
  let s=String(value??'').replace(/[\n\r]+/g,' ')
  if(/^\s*[+=@-]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
}
function csv(file,header,rows){
 writeFileSync(join(output,file),'\uFEFF'+[header,...rows].map(r=>r.map(quote).join(',')).join('\n')+'\n')
}
const matrix=[],summary=[],access=[]
for(const part of ['all','graduate','links','filters'])for(const width of ['1440','390']){
 const key=part+'-chrome-'+width
 const pages=rows('inventory-'+key)
 assert(!pages.some(p=>p.failure||p.errors.length),'Check inventory errors for '+key)
 const targets=pages.flatMap(p=>p.controls.map(button=>({hash:p.hash,button})))
 const hits=new Map(rows('clicks-'+key).map(r=>[r.n,r]))
 assert.equal(hits.size,targets.length,key+' missing results')
 const counts={activated:0,disabled:0,failed:0,changed:0,observe:0}
 for(const [i,{hash,button}] of targets.entries()){
  const x=hits.get(i)
  assert(x&&x.hash===hash&&x.action===button.label&&x.tag===button.tag&&x.css===button.c,'Inventory no longer matches clicks. Make a fresh output directory.')
  assert(Object.hasOwn(counts,x.status))
  counts[x.status]++
  if(x.delta==='observe')counts.observe++
  const scope=x.href?.startsWith('http://127.0.0.1:58618/')?'Lab':x.blocked?.length?'blocked':''
  matrix.push([part,width,i+1,hash||'/',x.tag,x.css,x.action,x.status,x.activation,x.delta,x.next,scope,x.errors?.length||0])
 }
 const axe=rows('axe-'+key)
 assert.equal(axe.length,pages.length)
 for(const p of axe){
  assert(!p.failure&&p.violations)
  for(const v of p.violations)for(const issue of v.issues){
    access.push([part,width,p.hash||'/',v.rule,v.impact,JSON.stringify(issue.target),v.url])
  }
 }
 summary.push({part,width,pages:pages.length,controls:targets.length,...counts,axePages:axe.filter(p=>p.violations.length).length})
}
csv('controls.csv',['profile','width','n','route','tag','css','label','status','action','observation','after','external','errors'],matrix)
csv('accessibility.csv',['profile','width','route','rule','impact','selector','help'],access)
writeFileSync(join(output,'coverage.json'),JSON.stringify(summary,null,2)+'\n')
console.table(summary)
