import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Deep interactions isolated from the installed Lab. Intended to run from the project root.
import {chromium,webkit} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
const root=resolve(process.argv[2]||'output/launch-audit')
const engine=process.argv[3]||'chrome'
const load=f=>import(pathToFileURL(resolve(f)))
const {serveCourse}=await load('lab/pilot/web.mjs')
const {lessons}=await load('lab/pilot/lessons.mjs')
mkdirSync(root,{recursive:true})
const browser=await (engine==='webkit'?webkit.launch():chromium.launch({channel:'chrome'}))
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const host='http://127.0.0.1:'+server.address().port+'/'
const checks=[]
function record(name,expected,actual){
 checks.push({name,expected,actual,pass:JSON.stringify(expected)===JSON.stringify(actual)})
}
async function fresh(width,hash='',init){
  await auditCheckpoint(browser)
 const ctx=await browser.newContext({hasTouch:width<600,viewport:{width,height:width<600?844:900},locale:'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'})
 await ctx.route('**/*',r=>r.request().url().startsWith(host)&&r.request().method()==='GET'?r.continue():r.abort())
 if(init)await ctx.addInitScript(init,lessons.map(l=>[l.id,Object.keys(l.checks).length]))
 await ctx.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.qaClipboard=text}},configurable:true})
 })
 const p=await ctx.newPage()
 p.setDefaultTimeout(5200)
 await p.goto(host+hash)
 await p.evaluate(()=>document.fonts.ready)
 await p.waitForTimeout(300)
 return p
}
async function shot(p,label){
 await p.screenshot({path:join(root,engine+'-'+label+'.png'),animations:'disabled'})
}
const active=()=>{let e=document.activeElement;while(e?.shadowRoot?.activeElement)e=e.shadowRoot.activeElement;return e?.id||e?.tagName}
try{
 for(const id of ['scheme','server-pin','itinerary']){
   const p=await fresh(1440,'#ridge')
   const source=p.locator('#'+id)
   await source.click()
   const dialog=p.locator('dialog.ridge-overlay[open]')
   const opened=await dialog.waitFor({timeout:2400}).then(()=>true).catch(()=>false)
   record('ridge.'+id,true,opened)
   if(id==='scheme')await shot(p,'cold-map')
   if(opened){
     await p.keyboard.press('Escape')
     await dialog.waitFor({state:'hidden'})
     record('return.'+id,id,await p.evaluate(active))
   }
   await p.context().close()
 }
 {
   const p=await fresh(390,'#/courses?tab=plan')
   await p.locator('.lp-plan tbody').waitFor()
   const hidden=[]
   for(let i=0;i<42;i++){
     await p.keyboard.press('Tab')
     const c=await p.evaluate(()=>{
       const a=document.activeElement,h=a?.closest('.lp-plan thead')
       return {hidden:h&&getComputedStyle(h).clipPath!=='none'?a.innerText.trim():'',body:!!a.closest('.lp-plan tbody')}
     })
     if(c.hidden){
       if(!hidden.length)await shot(p,'clipped-tab')
       hidden.push(c.hidden)
     }
     if(c.body)break
   }
   record('mobile.invisible-tab-stops',[],hidden)
   await p.context().close()
 }
 {
   const p=await fresh(1440,'#ridge',data=>{
     const put=(k,v)=>localStorage.setItem('cyborg.linux.'+k,JSON.stringify(v))
     put('path.v1',{history:[{id:1,time:1},{id:2,time:2}]})
     for(const [id,n] of data)put('vbox.earned.v1.'+id,{passed:n,total:n,time:2000+id,example:false})
   })
   record('cold.all-vm-credits',49,await p.evaluate(()=>window.linuxPath.completedLessons().size))
   record('cold.next','#/courses',await p.evaluate(()=>window.linuxPath.start().href))
   await shot(p,'cold-credit')
   await p.context().close()
 }
 {
   const p=await fresh(390)
   const tab=await p.context().newPage()
   await tab.goto(host)
   await tab.evaluate(()=>localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:[{id:1,time:3}],last:1})))
   await p.waitForTimeout(350)
   record('two-tabs.next','#/lesson/2',await p.locator('#start-linux').getAttribute('href'))
   await p.context().close()
 }
 {
   const p=await fresh(1440,'#ridge')
   const tab=await p.context().newPage()
   await tab.goto(host)
   await p.locator('#launch-step').focus()
   await tab.evaluate(()=>localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:[{id:1,time:3}],last:1})))
   await p.waitForTimeout(350)
   record('two-tabs.focus','launch-step',await p.evaluate(active))
   await p.context().close()
 }
 {
   const p=await fresh(390,'#/lesson/1')
   await p.locator('#fl-in').fill('hostname')
   await p.locator('#fl-in').press('Enter')
   await p.waitForTimeout(550)
   await shot(p,'first-output')
   const out=await p.locator('.fl-line pre').first().evaluate(pre=>{
     let parent=pre.parentElement
     while(parent&&!/(auto|scroll|hidden)/.test(getComputedStyle(parent).overflowY))parent=parent.parentElement
     const clip=parent?.getBoundingClientRect()||{top:0,bottom:innerHeight}
     const range=document.createRange()
     range.selectNodeContents(pre)
     const r=range.getBoundingClientRect()
     return !!pre.textContent.trim()&&r.height>0&&r.top>=Math.max(clip.top,0)-1&&r.bottom<=Math.min(clip.bottom,innerHeight)+1
   })
   record('mobile.terminal-result-visible',true,out)
   await p.context().close()
 }
 {
   const p=await fresh(1440,'#/project')
   const route=()=>p.evaluate(()=>window.linuxPath.start().href)
   const start=await route()
   await p.locator('.co-project .co-store a.lp-primary').click()
   await p.locator('.vm-room:visible').waitFor()
   await p.waitForTimeout(360)
   await p.goBack()
   await p.locator('.co-project .co-store a.lp-primary').waitFor()
   await p.reload()
   await p.locator('.co-project .co-store a.lp-primary').waitFor()
   record('preview.resume',start,await route())
   record('preview.no-credit',0,await p.evaluate(()=>window.linuxPath.completedLessons().size))
   await p.context().close()
 }
 {
   const p=await fresh(1440,'#/lab?chapter=1')
   await p.locator('.ed-profile').click()
   await p.getByRole('button',{name:'Пока без имени'}).click()
   await p.locator('.ed-side').waitFor()
   record('profile.chapter-return','#/lab?chapter=1',await p.evaluate(()=>location.hash))
   await p.context().close()
 }
 {
   const p=await fresh(1440,'#/')
   const tab=await p.context().newPage()
   await tab.goto(host+'#/profile')
   await tab.locator('input[name=name]').fill('Аудит')
   await tab.locator('form:has(input[name=hints]) button.primary').click()
   await tab.getByText('Сохранено в этом браузере ✓',{exact:true}).waitFor()
   await p.waitForTimeout(400)
   record('two-tabs.profile-name',true,(await p.locator('.ed-profile').innerText()).includes('Аудит'))
   await p.context().close()
 }

 for(const w of [390,1440]){
   const p=await fresh(w,'#/lesson/4?blog=1')
   const buttons=p.locator('.hw-extra .snippet button:visible')
   await buttons.first().waitFor()
   const actual=[]
   for(let i=0;i<2;i++){
     await p.evaluate(()=>{window.qaClipboard=null})
     const b=buttons.nth(i)
     try{
       if(w<600)await b.tap({timeout:1500})
       else await b.click({timeout:1500})
     }catch{actual.push('blocked'); continue}
     actual.push((await p.evaluate(()=>window.qaClipboard||'')).split(' ').slice(0,2).join(' '))
   }
   await shot(p,'archive-copy-'+w)
   record('copy.archive-'+w,['tar -czf','tar -tzf'],actual)
   await p.context().close()
 }
}finally{
 writeFileSync(join(root,engine+'-journeys.json'),JSON.stringify(checks,null,2)+'\n')
 console.table(checks)
 await browser.close()
 server.close()
}
if(process.env.STRICT==='1'&&checks.some(x=>!x.pass))process.exitCode=1
