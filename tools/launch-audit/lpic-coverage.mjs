// Manual editorial crosswalk, version 5.0. Not a readiness score or an official mapping.
// Read-only inputs, local export of identifiers, no question or answer text.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
const objectives=JSON.parse(readFileSync(new URL('./objectives.json',import.meta.url)))
const source=file=>import(pathToFileURL(resolve(file)))
const {chapters}=await source('school/path.mjs')
const {fullLpicBank:bank}=await source('school/review/lpic.mjs')
const dest=resolve(process.argv[2]||'output/launch-audit/course')
const order=chapters.flatMap(t=>t.ids)
const index=new Map()
const table=[]
assert.equal(bank.length,125)
assert.equal(new Set(bank.map(q=>q.id)).size,125)
assert.equal(new Set(bank.map(q=>q.question.trim().normalize('NFC'))).size,125)
assert.equal(new Set(bank.filter(q=>!q.graduateOnly).map(q=>q.lesson)).size,24)
assert.equal(objectives.length,42)
assert.equal(new Set(objectives.map(o=>o[0])).size,42)
for(const [id,title,weight,range] of objectives){
 const items=[]
 if(range!=='—')for(const section of range.split(' ')){
   const [exam,rest]=section.split(':')
   for(const chunk of rest.split(',')){
     const [a,b=a]=chunk.split('-').map(Number)
     assert.ok(b>=a&&a>0)
     for(let i=a;i<=b;i++){
       const code=exam+'.'+i
       const q=bank.find(item=>item.id===code)
       assert.ok(q&&!index.has(code),'Review mapping of '+code)
       index.set(code,{id,title,weight})
       items.push(q)
     }
   }
 }
 const early=items.filter(q=>!q.graduateOnly).length
 table.push([id,title,weight,early,items.length-early,items.length,items.map(q=>q.id).join(' ')||'—'])
}
assert.equal(index.size,bank.length)
for(const [exam,limit] of [[101,65],[102,60]]){
 for(let q=1;q<=limit;q++)assert.ok(index.has(exam+'.'+q))
}
const entries=bank.map(q=>{
 const topic=index.get(q.id)
 assert.ok(q.graduateOnly||order.includes(q.lesson))
 const opts=q.options?.map(s=>s.trim())
 if(opts){
  assert.equal(new Set(opts).size,opts.length)
  assert.ok(opts.includes(q.answer))
 }else assert.ok(q.fill?.length)
 assert.ok(q.why.trim())
 const examSection=Number(q.id.split('.')[0])
 const group=Number(topic.id.split('.')[0])<105?101:102
 return [q.id,examSection,topic.id,topic.title,q.graduateOnly?'49 из 49':order.indexOf(q.lesson)+1,q.fill?'Ввод':'Выбор',
  examSection===group?'':'Проверить раздел',
  createHash('sha256').update(q.question.trim()).digest('hex').slice(0,12)]
})
assert.equal(new Set(entries.map(q=>q[7])).size,bank.length)
const toCsv=(name,head,rows)=>{
 const out=[head,...rows].map(r=>r.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\n')
 writeFileSync(join(dest,name),'\ufeff'+out+'\n')
}
mkdirSync(dest,{recursive:true})
toCsv('lpic.csv',['ID из курса','Банк','Цель LPI','Основная тема','Открытие','Форма','Заметка','Отпечаток формулировки'],entries)
toCsv('lpic-objectives.csv',['Цель LPI','Рабочее название','Вес в программе','В уроках','После выпуска','Всего','ID из курса'],table)
console.log(JSON.stringify({items:entries.length,typed:entries.filter(e=>e[5]==='Ввод').length,early:bank.filter(q=>!q.graduateOnly).length,
  objectives:table.length,unmapped:table.filter(t=>!t[5]).map(t=>t[0]),single:table.filter(t=>t[5]===1).map(t=>t[0]),
  cross:entries.filter(e=>e[6]).map(e=>e[0])}))
