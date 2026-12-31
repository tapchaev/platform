// UI receipt contract only. Both origins, the app and every message below
// are fixtures. No request can reach the installed Lab or a user's VM.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {preview,fit} from './preview.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'

const course='http://127.0.0.1:58618',agent='http://127.0.0.1:58715'
const edition=fileURLToPath(new URL('../index.html',import.meta.url))
const route=id=>course+'/#/lesson/'+id+'?lab=1'
const key=(name,id)=>'cyborg.linux.vbox.'+name+'.v1.'+id
const cards=createLabCards(lessons)
const ordered=[...lessons].sort((a,b)=>a.no-b.no)
await preview(async({open})=>{
 const page=await open(1366,800)
 const leaks=[]
 const healthy={agent:true,diagnosis:'ready',protocol:'daymayr-vbox-47-host-v1',shell:'0.4.0+20',
   platform:'injected',path:'/private/example',answer:'DO_NOT_COPY'}
 let health=healthy
 let release={version:'0.4.0',build:20,edition:'abc123def1'},loads=0
 await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url())
   if(req.method()==='GET'){
     if(url.origin===course){
       if(url.pathname==='/'){loads++;return r.fulfill({path:edition,contentType:'text/html'})}
       if(url.pathname==='/lab-version')return r.fulfill({json:{...release,latest:null}})
       if(url.pathname==='/lab-status')return r.fulfill({json:health})
       if(url.pathname==='/favicon.ico')return r.fulfill({status:204})
     }
     if(url.origin===agent&&/^\/embed\/\d+$/.test(url.pathname))
       return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><p>Учебная проверка</p>'})
   }
   leaks.push(req.method()+' '+url.pathname)
   return r.abort()
 })
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}}))
 const receipt=(name,id)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(name,id))
 async function enter({id,n}){
   await page.goto(route(id))
   const iframe=page.locator('.vm-room:visible iframe[src*="/embed/'+n+'#"]')
   const body=iframe.contentFrame().locator('p')
   await body.waitFor()
   const post=result=>body.evaluate((_,args)=>parent.postMessage({type:'daymayr.lab.v1',event:'state',...args},'http://127.0.0.1:58618'),{n,result})
   await post(null)
   await page.locator('.vm-room:visible iframe.vm-loaded').waitFor()
   return async result=>{
     await post(result)
     if(result)await page.waitForFunction(([k,time])=>JSON.parse(localStorage.getItem(k))?.time===time,[key('last',id),result.time])
   }
 }
 const support=page.locator('.vm-room:visible .vm-support')
 const help=async code=>{
   await support.locator('summary').press('Enter')
   const summary=support.locator('.vm-summary')
   await summary.filter({hasText:'Состояние '+code}).waitFor()
   await support.getByRole('button',{name:'Скопировать сводку'}).press('Enter')
   const text=await page.evaluate(()=>window.copied)
   assert.equal(text,await summary.innerText())
   assert.doesNotMatch(text,/injected|private|DO_NOT_COPY|administrator|secret|ssh|passw|@/)
   await support.locator('summary').press('Enter')
   return text
 }
 const issue=page.locator('.vm-room:visible .vm-correction')
 // A reload inside the guided assignment must reopen the current step.
 const first=ordered.find(t=>t.no===3)
 await enter(first)
 const guide=i=>page.locator('.vm-room:visible .hw-guide[data-step="'+i+'"]')
 for(const i of [1,2])await guide(i).locator('.hw-on').press('Enter')
 await guide(3).waitFor()
 await page.reload()
 await enter(first)
 await guide(3).locator('.hw-all').press('Enter')
 await page.reload()
 await enter(first)
 await guide(1).waitFor()
 let count=0,time=Date.now()-400000
 for(const t of ordered){
   const {id,n,no,checks}=t,total=Object.keys(checks).length
   const post=await enter(t),card=cards.find(c=>c.lesson===id)
   assert.equal(await receipt('earned',id),null,'просмотр работы '+no)
   const ready=no===3||no===4?await help('ready'):null
   if(ready)assert.match(ready,new RegExp('^Урок '+no+' · Уроки [0-9a-f]{10} · Lab 0\\.4\\.0\\+20 · Агент daymayr-vbox-47-host-v1 · Состояние ready$'))
   await post({passed:total,total,time:++time,example:true})
   assert.equal(await receipt('earned',id),null,'пример работы '+no)
   assert.equal((await receipt('last',id)).review,undefined)
   for(const k of Object.keys(checks)){
     const photos=no===4&&k==='photos'
     await post({passed:total-1,total,failed:[k],time:++time,example:false,...photos?{badPhotos:[2,2,4,'1']}:{}})
     if(photos){
       assert.deepEqual((await receipt('last',id)).badPhotos,[2])
       const recover=page.locator('.vm-room:visible .vm-recap').filter({hasText:'Вернуть недостающие файлы'})
       await recover.locator('summary').press('Enter')
       assert.match(await recover.locator('.sh-first').innerText(),/photo1-old.*project_catalog/s)
       await recover.locator('summary').press('Enter')
       const items=page.locator('.vm-room:visible .sh [data-check="photos"]')
       assert.deepEqual(await items.evaluateAll(es=>es.map(e=>e.dataset.state)),['pass','miss','pass'])
     }
     await issue.locator('strong').filter({hasText:checks[k]}).waitFor()
     const advice=issue.locator('details')
     assert.equal(await advice.count(),1,no+' '+k)
     const {question,answer}=card.topics.find(q=>q.keys.includes(k))
     assert.deepEqual(await advice.locator('p').allTextContents(),[question,answer],no+' '+k)
     if(no===4)assert.equal(await page.locator('.vm-brief .sh-fix').count(),0,'отказ показан один раз')
     if(no===4&&k==='copy'){
       // Show the familiar operation first, leave inode and content comparisons optional.
       assert.match(await issue.innerText(),/photo1\.jpg.*images.*cp.*catalog.*preview\.jpg/s)
       assert.doesNotMatch(await issue.innerText(),/cmp | -ef /)
       if(process.env.EVIDENCE)await issue.screenshot({path:process.env.EVIDENCE+'/lesson-4-error.png'})
       await advice.locator('summary').press('Enter')
       assert.match(await issue.innerText(),/cmp images\/photo1\.jpg.* -ef /s)
       await advice.locator('summary').press('Enter')
     }
     if(k===Object.keys(checks)[0]){
       if(no===3){
         assert.equal(await help('check-failed'),ready.replace(/ready$/,'check-failed'))
         health={agent:false,diagnosis:'ready',protocol:'private/secret',shell:'0.3.14 administrator'}
         await help('agent')
         health={agent:false,diagnosis:'virtualbox'}
         await help('virtualbox')
         health={agent:true,diagnosis:'injected'}
         await help('offline')
         health=healthy
       }
       await post({passed:total-1,total,failed:[k],time:++time,example:false})
       assert.equal(await issue.count(),1,'дубликат подсказки №'+no)
       await advice.locator('summary').press('Enter')
       assert.ok((await advice.innerText()).length>40,no+' '+k)
       await advice.locator('summary').press('Enter')
     }
     count++
   }
   const full={passed:total,total,time:++time,example:false}
   await post(full)
   await issue.waitFor({state:'hidden'})
   assert.deepEqual(await receipt('earned',id),full)
   if(no===3)assert.equal(await help('ready'),ready,'исправленная работа')
   assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cyborg.linux.review.v1.')).length),0,'Серверная ошибка не попадает в собеседование')
   const recap=page.locator('.vm-room:visible .vm-recap').filter({hasText:'Вспомнить, что исправил'})
   await recap.waitFor({state:'attached'})
   assert.deepEqual((await receipt('last',id)).review,Object.keys(checks))
   assert.deepEqual(await recap.locator('details summary').allTextContents(),card.topics.map(t=>t.question))
   assert.deepEqual(await recap.locator('details p').allTextContents(),card.topics.map(t=>t.answer))
   const result=page.locator('.vm-room:visible .vm-ok,.vm-room:visible .vm-shop')
   await result.first().waitFor({state:'attached'})
   if(no===4){
     assert.doesNotMatch(await result.innerText(),/без подсказок/)
     await page.reload()
     await enter(t)
     await recap.locator(':scope > summary').press('Enter')
     await recap.locator('details summary').first().press('Enter')
     assert.ok(await recap.locator('details p').first().isVisible())
   }
   await post(null)
   assert.equal((await receipt('last',id)).time,full.time,'пустой ответ после '+no)
   const key0=Object.keys(checks)[0]
   const retry={passed:total-1,total,failed:[key0],time:++time,example:false}
   await post(retry)
   await issue.waitFor()
   assert.deepEqual(await receipt('earned',id),full)
   assert.deepEqual(await receipt('last',id),{...retry,review:Object.keys(checks)})
   await page.reload()
   await enter(t)
   await issue.locator('strong').filter({hasText:checks[key0]}).waitFor()
   if(no===3)assert.equal(await help('check-failed'),ready.replace(/ready$/,'check-failed'),'новая ошибка после зачёта')
   assert.deepEqual(await receipt('earned',id),full)
   assert.deepEqual(await receipt('last',id),{...retry,review:Object.keys(checks)})
   // This profile skipped lessons 1 and 2. Once every server assignment is
   // credited, the next unfinished lesson is the first introductory one.
   const next=ordered.find(x=>x.no===no+1)?.id??1
   const link=page.locator('.vm-room:visible .vm-result a.vm-next')
   assert.equal(await link.getAttribute('href'),'#/lesson/'+next,'после работы '+no)
   await fit(page)
   await link.press('Enter')
   await page.locator('.sc[data-lesson="'+next+'"] .sc-desk').waitFor()
   assert.equal(new URL(page.url()).hash,'#/lesson/'+next,'переход после '+no)
   console.log(no,n,'проверок',total,'· ID',id,'→',next,'· повторный вход, зачёт и новая ошибка')
 }
 assert.equal(count,250)
 const field=page.locator('#sc-in')
 await page.goto(course+'/#/lesson/3')
 const notify=async()=>{
   const got=page.waitForResponse(r=>r.url()===course+'/lab-version')
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
   await (await got).finished()
 }
 for(const delta of [{version:'0.4.1'},{build:21},{edition:'abc123def2'}]){
   await field.fill('mkdir черновик')
   const old=loads
   release={...release,...delta}
   await notify()
   assert.equal(await field.inputValue(),'mkdir черновик')
   assert.equal(loads,old)
   await field.clear()
   const reloaded=page.waitForEvent('load')
   await notify()
   await reloaded
   await field.waitFor()
   assert.equal(loads,old+1)
 }
 assert.deepEqual(leaks,[])
 console.log('47 работ, 250 подсказок · сводка, пустой ответ, переходы, повторная попытка, старый зачёт, обновление с черновиком')
})
