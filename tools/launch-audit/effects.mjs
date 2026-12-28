// Inspect short-probe controls that needed a second observation.
// n is 1-based in exported CSVs, but zero-based in the raw browser output.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const [folder='output/launch-audit',dest=folder] = process.argv.slice(2)
const output=resolve(dest)
mkdirSync(output,{recursive:true})
const last=name=>new Map(readFileSync(join(folder,name+'.jsonl'),'utf8').trim().split('\n').filter(Boolean).map(s=>{
 const x=JSON.parse(s)
 return [x.n,x]
}))
const record=[['profile','width','n','route','tag','css','label','status','action','observation','signals','after','errors']]
const totals={seen:0,activation:{},observations:{},signals:{},errors:0}
function count(group, name){
 group[name]=(group[name]??0)+1
}
for(const part of ['all','graduate','links','filters']) for (const width of [1440,390]) {
 const key=part+'-chrome-'+width
 const scope=[...last('clicks-'+key).values()].filter(x=>x.delta==='observe')
 if(!scope.length)continue
 const recheck=last('effects-'+key)
 assert.equal(recheck.size,scope.length,'Unfinished secondary check '+key)
 for(const x of scope) {
   const y=recheck.get(x.n)
   assert(y&&y.hash===x.hash&&y.action===x.action&&y.css===x.css&&y.tag===x.tag,'Mismatched rerun '+key)
   totals.seen++
   count(totals.activation,y.status)
   const signals=y.signals||[]
   const observation=y.status!=='activated' ? 'missing' : signals.some(s=>!['focus','position'].includes(s)) ?
     'effect' : signals.includes('position')?'position':signals.includes('focus')?'focus':'none'
   count(totals.observations,observation)
   for (const s of signals)count(totals.signals,s)
   totals.errors+=y.errors?.length||0
   record.push([part,width,y.n+1,y.hash||'/',y.tag,y.css,y.action,y.status,y.activation,observation,signals.join(' '),y.next,y.errors?.length||0])
 }
}
function quote(value) {
 let s=String(value??'').replace(/[\n\r]+/g,' ')
 if(/^\s*[+=@-]/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
}
writeFileSync(join(output,'effects.csv'),'\uFEFF'+record.map(row=>row.map(quote).join(',')).join('\n')+'\n')
writeFileSync(join(output,'effects.json'),JSON.stringify(totals,null,2)+'\n')
console.log(JSON.stringify(totals))
