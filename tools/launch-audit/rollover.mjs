import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Compare two trusted checkouts without publishing them or connecting to a Lab.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync,readdirSync} from 'node:fs'
import {chromium,webkit} from 'playwright'
const [from,to,dir,engine='chrome']=process.argv.slice(2)
if(!from||!to||!dir||!['chrome','webkit'].includes(engine))throw Error('rollover.mjs BASE CANDIDATE OUTPUT chrome|webkit')
const roots=[from,to].map(r=>resolve(r))
const versions=roots.map(r=>{
 const bundles=readdirSync(join(r,'web/assets')).filter(n=>/^course-[a-f0-9]{20}\.js$/.test(n))
 assert.equal(bundles.length,1)
 return bundles[0]
})
assert.notEqual(versions[0],versions[1],'Use two different course bundles')
const apps=await Promise.all(roots.map(r=>import(pathToFileURL(join(r,'lab/pilot/web.mjs')))))
const browser=await (engine==='chrome'?chromium.launch({channel:'chrome'}):webkit.launch())
const results=[]
mkdirSync(dir,{recursive:true})
const firstSteps=p=>p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.first.v1']||'{}')['1']?.commands?.length||0)
async function run(start,name,scenario){
  await auditCheckpoint(browser)
 let active=start,failOnce=0
 const stop=1-start
 const record={engine,from:versions[start],to:versions[stop],name,downgrade:start===1,badResponses:[],pageErrors:[]}
 const server=createServer((req,res)=>{
   const label=req.url.split('/').pop()
   res.once('finish',()=>{if(res.statusCode>=400)record.badResponses.push([label,res.statusCode])})
   if(failOnce&&/^lesson-3-[a-f0-9]{20}\.json$/.test(label)){
     res.writeHead(failOnce,{'cache-control':'no-store'})
     failOnce=0
     return res.end()
   }
   return apps[active].serveCourse(req,res)
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const address='http://127.0.0.1:'+server.address().port+'/'
 const context=await browser.newContext({locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'})
 const p=await context.newPage()
 p.setDefaultTimeout(7200)
 p.on('pageerror',err=>record.pageErrors.push(err.name))
 await context.route('**/*',r=>r.request().url().startsWith(address)&&r.request().method()==='GET'?r.continue():r.abort())
 const open=async hash=>{await p.goto(address+hash)}
 const change=async hash=>{await p.evaluate(target=>{location.hash=target},hash)}
 const first=async()=>{
   await open('#/lesson/1')
   await p.locator('#fl-in').waitFor()
   await p.fill('#fl-in','hostname')
   await p.press('#fl-in','Enter')
   await p.waitForFunction(()=>JSON.parse(localStorage['cyborg.linux.first.v1']||'{}')['1']?.commands?.length===1)
 }
 try{
   await scenario({p,record,first,open,change,switchToNext(code=0){active=stop;failOnce=code}})
   assert.equal(active,stop)
   assert.deepEqual(record.pageErrors,[])
   record.ok=true
 }catch(error){record.ok=false;record.error=error.message.split('\n')[0].slice(0,125)}
 finally{
   results.push(record)
   console.log(engine,start?'rollback':'upgrade',name,record.ok,record.error||'')
   await context.close()
   const closed=once(server,'close')
   server.close()
   server.closeAllConnections()
   await closed
 }
}
try{
 for(const start of [0,1]){
   await run(start,'reload-retains-progress',async({first,p,record,switchToNext})=>{
     await first()
     switchToNext()
     await p.reload()
     await p.locator('#fl-in').waitFor()
     await p.fill('#fl-in','whoami')
     await p.press('#fl-in','Enter')
     await p.waitForFunction(()=>JSON.parse(localStorage['cyborg.linux.first.v1']||'{}')['1']?.commands?.length===2)
     record.steps=await firstSteps(p)
     assert.equal(record.steps,2)
     assert.deepEqual(record.badResponses,[])
   })
   await run(start,'absent-lazy-bundle',async({open,change,p,switchToNext,record})=>{
     await open('')
     switchToNext()
     await change('#/lesson/1')
     const retry=p.getByRole('button',{name:'Загрузить ещё раз',exact:true})
     await retry.waitFor()
     await retry.click()
     await p.locator('#fl-in').waitFor()
     assert.equal(new URL(p.url()).hash,'#/lesson/1')
     assert.deepEqual(record.badResponses,[[versions[start],404]])
   })
   for(const status of [0,404,410,503]){
     await run(start,status?'simulated-lesson-'+status:'lesson-file-shared',async({first,p,change,switchToNext,record})=>{
       await first()
       switchToNext(status)
       await change('#/lesson/3')
       if(status){
         const name=status===503?'Попробовать ещё раз':'Обновить курс'
         await p.getByRole('button',{name,exact:true}).click()
       }
       await p.getByText('А с чего начнём?',{exact:true}).first().waitFor()
       assert.equal(new URL(p.url()).hash,'#/lesson/3')
       assert.deepEqual(record.badResponses.map(x=>x[1]),status?[status]:[])
       record.steps=await firstSteps(p)
       assert.equal(record.steps,1)
     })
   }
 }
}finally{
 await browser.close()
 writeFileSync(join(dir,'rollover-'+engine+'.json'),JSON.stringify(results,null,2)+'\n')
}
if(!results.every(x=>x.ok))process.exitCode=1
