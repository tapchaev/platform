import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Two real tabs in a disposable local browser. Save results even on a failed assertion.
import {chromium,webkit} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2]||'output/launch-audit')
const engine=process.argv[3]||'chrome'
const {serveCourse}=await import(pathToFileURL(resolve('lab/pilot/web.mjs')))
mkdirSync(root,{recursive:true})
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const host='http://127.0.0.1:'+server.address().port+'/'
const browser=await (engine==='webkit'?webkit.launch():chromium.launch({channel:'chrome'}))
const results=[]
async function run(name,fn) {
  await auditCheckpoint(browser)
 const context=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'})
 await context.route('**/*',r=>r.request().url().startsWith(host)&&r.request().method()==='GET'?r.continue():r.abort())
 context.setDefaultTimeout(7500)
 const r={name,errors:[]}
 context.on('page',p=>p.on('pageerror',err=>r.errors.push(err.name)))
 try{
   const a=await context.newPage()
   const b=await context.newPage()
   await fn(a,b,r)
   assert.equal(r.errors.length,0)
   r.ok=true
 }catch(e){r.ok=false;r.error=e.name+': '+e.message.split('\n')[0].slice(0,120)}
 finally{results.push(r);await context.close()}
}
const bookmark=async p=>p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.path.v1']||'{}'))
const first=async p=>p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.first.v1']||'{}')[1])
async function lesson(p,id) {
 await p.goto(host+'#/lesson/'+id)
 await p.locator(id===1?'#fl-in':'.responses button').first().waitFor()
 await p.waitForTimeout(300)
}
async function answer(p) {
 await p.locator('.responses button').first().click()
 await p.locator('.chat-typing').first().waitFor({state:'hidden',timeout:15000})
 await p.waitForTimeout(200)
}
async function enter(p,value) {
 await p.fill('#fl-in',value)
 await p.press('#fl-in','Enter')
 await p.waitForTimeout(190)
}
try{
 await run('profile-preserves-search',async(a,b,r)=>{
   await a.goto(host+'#/courses')
   const q='Урок 05'
   await a.locator('input[name=q]').fill(q)
   await a.waitForFunction(()=>location.hash.includes('?q='))
   await a.waitForTimeout(150)
   await a.locator('.ed-profile').click()
   await a.getByRole('button',{name:'Пока без имени'}).click()
   await a.locator('input[name=q]').waitFor()
   r.query=await a.locator('input[name=q]').inputValue()
   assert.equal(r.query,q)
 })
 await run('ridge-receives-last',async(a,b,r)=>{
   await lesson(a,11)
   await a.goto(host+'#ridge')
   const go=a.locator('#launch-step')
   await go.waitFor()
   await a.waitForTimeout(300)
   r.before=await go.getAttribute('href')
   await lesson(b,12)
   await a.waitForTimeout(600)
   r.after=await go.getAttribute('href')
   r.last=(await bookmark(a)).last
   assert.equal(r.before,'#/lesson/11')
   assert.equal(r.last,12)
   assert.equal(r.after,'#/lesson/12')
 })
 await run('first-progress-not-replaced',async(a,b,r)=>{
   await lesson(a,1)
   await lesson(b,1)
   for(const cmd of ['hostname','whoami','pwd'])await enter(a,cmd)
   r.before=(await first(a)).commands.length
   await enter(b,'hostname')
   await a.reload()
   await a.locator('#fl-in').waitFor()
   r.after=(await first(a)).commands.length
   assert.equal(r.before,3)
   assert.equal(r.after,3)
   await enter(a,'hostname')
   await a.getByRole('button',{name:'Пройти ещё раз'}).click()
   r.restarted=(await first(a)).commands.length
   assert.equal(r.restarted,0)
   assert((await first(a)).passed)
 })
 await run('reader-progress-not-replaced',async(a,b,r)=>{
   await lesson(a,11)
   await lesson(b,11)
   for(let n=0;n<3;n++)await answer(a)
   const state=async()=>{const x=await bookmark(a);return [x.steps[11],x.choices[11].length]}
   r.before=await state()
   await answer(b)
   await a.reload()
   await a.locator('.responses button').first().waitFor()
   await a.waitForTimeout(350)
   r.after=await state()
   assert.deepEqual(r.before,[6,3])
   assert.deepEqual(r.after,r.before)
   await a.locator('button.reader-first').click()
   await a.locator('.restart button').filter({hasNotText:'Отмена'}).first().click()
   await a.waitForTimeout(500)
   r.reset=await state()
   assert.equal(r.reset[1],0)
 })
 await run('second-intermediate-commands',async(a,b,r)=>{
   for(const p of [a,b]){await p.goto(host+'#/lesson/2');await p.locator('#fl-in').waitFor()}
   const seq=['ls','cd sites','mkdir catalog','cd catalog','pwd','mkdir images','cd images']
   const length=()=>a.evaluate(()=>JSON.parse(localStorage['cyborg.linux.first.v1'])[2].commands.length)
   for(const line of seq)await enter(a,line)
   r.before=await length()
   for(const line of seq.slice(0,5))await enter(b,line)
   await a.reload()
   await a.locator('#fl-in').waitFor()
   r.after=await length()
   assert.equal(r.before,7)
   assert.equal(r.after,7)
   await enter(a,'pwd')
   await a.locator('.fl-actions').waitFor()
 })
 await run('review-preserves-draft',async(a,b,r)=>{
   await a.goto(host+'#/review')
   const text=a.locator('#rv-input')
   await text.fill('Черновик ответа')
   await lesson(b,1)
   for(const cmd of ['hostname','whoami','pwd','hostname'])await enter(b,cmd)
   await b.locator('.fl-actions').waitFor()
   await a.waitForTimeout(500)
   r.preserved=await text.inputValue()==='Черновик ответа'
   assert.equal(r.preserved,true)
   await a.locator('.rv-modes>button').click()
   await a.locator('#rv-choices a').first().click()
   assert(!/Демо/.test(await a.locator('.rv-modes>button').innerText()))
 })
 await run('preferences-apply-next-lesson',async(a,b,r)=>{
   await a.goto(host+'#/')
   await a.locator('.ed-profile').waitFor()
   await b.goto(host+'#/profile')
   await b.locator('input[name=name]').fill('Аудит')
   await b.locator('input[name=hints]').uncheck()
   await b.locator('form:has(input[name=hints]) button.primary').click()
   await b.getByText('Сохранено в этом браузере ✓',{exact:true}).waitFor()
   await a.waitForTimeout(400)
   await lesson(a,11)
   r.hidden=await a.locator('.help-fold button').count()>0
   assert.equal(r.hidden,true)
   await a.locator('.help-fold button').first().click()
   await a.locator('.workbench .tips button').first().waitFor()
 })
 await run('cold-bundle-retry',async(a,b,r)=>{
   let blocked=0
   await a.route(/\/assets\/course-[\da-f]{20}\.js(?:#retry-\d+)?$/,route=>{
     if(route.request().url().startsWith(host)&&blocked<2){
       blocked++
       return route.abort('failed')
     }
     return route.fallback()
   })
   await a.goto(host+'#ridge')
   const click=a.locator('#scheme')
   await click.click()
   const retry=a.locator('#ridge-retry button:visible')
   await retry.waitFor({timeout:2600})
   await retry.click()
   await a.waitForTimeout(500)
   assert.equal(await retry.count(),1)
   await retry.click()
   await a.locator('dialog.ridge-overlay[open]').waitFor()
   r.restored=blocked
   assert.equal(blocked,2)
   assert.equal(await retry.count(),0)
 })
 await run('focus-enters-practice',async(a,b,r)=>{
   await a.goto(host+'#/courses?tab=plan')
   const link=a.locator('.lp-plan tbody a[href*="practice=1"],.lp-plan tbody a[href*="lab=1"]').first()
   await link.waitFor()
   await link.focus()
   await a.keyboard.press('Enter')
   await a.locator('.vm-room:visible').first().waitFor()
   await a.waitForTimeout(350)
   r.focused=await a.evaluate(()=>!!document.activeElement?.closest('.vm-modes,.vm-room'))
   assert.equal(r.focused,true)
   await a.goBack()
   await link.waitFor()
   await a.waitForTimeout(400)
   assert(await link.evaluate(n=>document.activeElement===n))
 })

}finally{
 writeFileSync(join(root,engine+'-handoff.json'),JSON.stringify(results,null,2)+'\n')
 console.log(results.map(x=>[x.name,x.ok,x.before,x.after,x.error]))
 await browser.close()
 server.close()
}
if(process.env.STRICT==='1'&&results.some(x=>!x.ok))process.exitCode=1
