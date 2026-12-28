// Convert transport-only browser checks to a compact, shareable observation log.
import {readFileSync as read, writeFileSync, readdirSync, mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const [destination,...runs]=process.argv.slice(2)
assert(destination&&runs.length,'Usage: node bridge-report.mjs <output> <label=folder> ...')
const quote=value=>'"'+String(value).replace(/^\s*[-+=@]/,v=>"'"+v).replaceAll('"','""')+'"'
const yes=b=>b?'да':'нет'
const ids=new Set(), totals=new Map()
const table=[['Версия','Движок','Ширина','№','ID','Условие','Правильная причина','Без дубля','Повтор после сдачи','Вопрос и пояснение','После перезагрузки урока','Итог']]
const seen=new Set()
for(const ref of runs){
  const pos=ref.indexOf('='),label=ref.slice(0,pos),dir=resolve(ref.slice(pos+1))
  assert(pos>0&&/^[a-zA-Zа-яА-ЯёЁ0-9._ -]+$/u.test(label),'Provide a short label for each directory')
  const files=readdirSync(dir).filter(s=>/^(chrome|webkit)-\d+-bridge-all\.json$/.test(s)).sort()
  assert(files.length,'Completed full run not found')
  for(const name of files){
    const {engine,width,results,errors}=JSON.parse(read(join(dir,name)))
    assert.equal(name,[engine,width,'bridge-all.json'].join('-'))
    assert.equal(errors.length,0,'Review the browser errors before aggregating')
    assert.equal(results.length,247,'The run is incomplete, or course requirements have changed')
    assert.equal(results.filter(r=>r.afterReload).length,47,'Expected 47 lesson reloads')
    const key=[label,engine,width].join('/')
    assert(!seen.has(key),'Duplicate run')
    seen.add(key)
    const distinct=new Set()
    for(const row of results){
      const {n,id,key,correctFailure,noDuplicate,retainedOnPass,questionAndAnswer,afterReload,ok}=row
      assert(Number.isInteger(n)&&n>=3&&n<=49&&Number.isInteger(id)&&typeof key==='string')
      const line=id+'/'+key
      assert(!distinct.has(line),'Duplicate lesson criterion')
      distinct.add(line)
      ids.add(line)
      const passed=ok&&correctFailure&&noDuplicate&&retainedOnPass&&questionAndAnswer
      table.push([label,engine,width,n,id,key,yes(correctFailure),yes(noDuplicate),yes(retainedOnPass),yes(questionAndAnswer),afterReload?'да':'—',passed?'OK':'проверить'])
    }
    totals.set(key,results.filter(row=>row.ok).length)
  }
}
assert.equal(ids.size,247,'Compared versions differ in lesson IDs or criterion keys')
mkdirSync(resolve(destination),{recursive:true})
writeFileSync(join(destination,'learner-e2e.csv'),'\ufeff'+table.map(row=>row.map(quote).join(',')).join('\n')+'\n')
console.table(Object.fromEntries(totals))
if(table.slice(1).some(r=>r.at(-1)!=='OK'))process.exitCode=1
