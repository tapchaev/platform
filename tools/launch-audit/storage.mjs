import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Failure-mode tests on localhost. No browser profile or external agent.
import {chromium,webkit} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const out=resolve(process.argv[2]||'output/launch-audit/storage')
const name=process.argv[3]||'chrome'
const {serveCourse}=await import(pathToFileURL(resolve('lab/pilot/web.mjs')))
mkdirSync(out,{recursive:true})
const server=createServer(serveCourse)
const b=await (name==='webkit'?webkit.launch():chromium.launch({channel:'chrome'}))
server.listen(0,'127.0.0.1')
await once(server,'listening')
const host='http://127.0.0.1:'+server.address().port+'/'
const stats=[]
try{
 for(const mode of ['ok','quota','deny','corrupt','old-profile']){
  await auditCheckpoint(b)
  const ctx=await b.newContext({locale:'ru-RU',reducedMotion:'reduce',viewport:{width:1280,height:820}})
  const issues=[]
  await ctx.route('**/*',r=>r.request().url().startsWith(host)&&r.request().method()==='GET'?r.continue():r.abort())
  await ctx.addInitScript(mode=>{
    if(window.top!==window||location.protocol!=='http:')return
    const base='cyborg.linux.'
    if(mode==='deny'){
       Object.defineProperty(window,'localStorage',{configurable:true,get:()=>{throw new DOMException('Storage denied in test','SecurityError')}})
    }
    if(mode==='quota'){
       const original=Storage.prototype.setItem
       Storage.prototype.setItem=function(k,v){
         if(this===localStorage)throw new DOMException('Read-only test storage','QuotaExceededError')
         return original.call(this,k,v)
       }
    }
    if((mode==='corrupt'||mode==='old-profile')&&!sessionStorage.getItem('seed')){
      sessionStorage.setItem('seed','1')
      if(mode==='corrupt'){
       for(const key of ['path.v1','first.v1','vbox.last.v1.3','investigations.v1','review.v1.1'])localStorage.setItem(base+key,'{"partial":')
      }else{
       localStorage.setItem(base+'path.v1',JSON.stringify({last:1,history:[{id:2,time:999},{id:2,time:1000}],checked:[3]}))
      }
    }
  },mode)
  const p=await ctx.newPage()
  p.setDefaultTimeout(6400)
  p.on('pageerror',e=>issues.push(e.name))
  const snap=async(step)=>{
     const data=await p.evaluate(()=>{
       const text=document.body.innerText.trim()
       const visible=(sel)=>[...document.querySelectorAll(sel)].some(el=>el.getBoundingClientRect().width>0)
       let history=null
       try{history=JSON.parse(localStorage['cyborg.linux.path.v1']||'{}').history?.map(x=>x.id)??null}catch{}
       return {
        readable:text.length>120, input:visible('#fl-in'), completed:visible('.fl-actions a'),
        warning:/хранилище недоступно|браузер не да[её]т сохранить|прогресс[^.\n]{0,40}(не сохран|пропа)|не получится сохран|прогресс только до|без сохранения|невозможно сохран|не удалось сохран|до перезагрузки|не получится записать/i.test(text),
        savedClaim:/Результат сохранён|прогресс этой главы сохраняется/i.test(text),
        history,highlight:text.split('\n').filter(t=>/прогресс|сохран|хранилище|перезагру/i.test(t)).join(' ').slice(-190)
       }
     })
     const record={mode,step,...data,issues:[...new Set(issues)]}
     stats.push(record)
     if((mode==='deny'||mode==='quota')&&['enter','first','complete','resume'].includes(step)){
       await p.screenshot({path:join(out,name+'-'+mode+'-'+step+'.png')})
     }
     return record
  }
  try{
    await p.goto(host+'#/lesson/1')
    await p.waitForTimeout(875)
    const begin=await snap('enter')
    if(begin.input){
      for(const [i,line] of ['hostname','whoami','pwd','hostname'].entries()){
        await p.locator('#fl-in').fill(line)
        await p.locator('#fl-in').press('Enter')
        await p.waitForTimeout(200)
        if(!i)await snap('first')
      }
      await p.waitForTimeout(500)
      await snap('complete')
      await p.reload()
      await p.waitForTimeout(800)
      await snap('resume')
    }
    for(const url of ['courses','profile','review','project','lab','lesson/3?practice=1']){
      await p.goto(host+'#/'+url)
      await p.waitForTimeout(540)
      await snap(url)
    }
  }catch(e){stats.push({mode,step:'interrupted',error:e.name})}
  finally{await ctx.close()}
 }
}finally{await b.close();server.close()}
writeFileSync(join(out,name+'-storage.json'),JSON.stringify(stats,null,2)+'\n')
for(const mode of new Set(stats.map(t=>t.mode))){
 const subset=stats.filter(t=>t.mode===mode)
 console.log(mode,subset.length,'unreadable',subset.filter(t=>!t.readable).map(t=>t.step),'issues',[...new Set(subset.flatMap(t=>t.issues))],
   'first+complete',subset.filter(t=>t.step==='first'||t.step==='complete').map(t=>[t.completed,t.warning,t.savedClaim]),'after',subset.find(t=>t.step==='resume')?.completed)
}
