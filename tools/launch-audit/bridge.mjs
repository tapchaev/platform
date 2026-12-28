import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// UI check of all (lesson, failed criterion) pairs. No servers, no real VM actions.
// The course document and app.js come from the current checkout. The transport is synthetic.
import {chromium,webkit} from 'playwright'
import {readFileSync as read, writeFileSync, mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [out='output/launch-audit',engine='chrome',size='1440',spec='all']=process.argv.slice(2)
const output=resolve(out)
const imp=f=>import(pathToFileURL(resolve(f)))
const {lessons}=await imp('lab/pilot/lessons.mjs')
const {byID}=await imp('lab/pilot/vbox.mjs')
const {createLabCards}=await imp('school/review/lab-cards.mjs')
const definitions=createLabCards(lessons)
const selected=lessons.filter(l=>spec==='all'||spec.split(',').includes(String(l.n)))
assert(selected.length&&['chrome','webkit'].includes(engine))
const width=Number(size),scope='http://127.0.0.1:58618',agent='http://127.0.0.1:58715'
const file=f=>read(resolve(f),'utf8')
const doc=file('index.html'),frame=file('lab/pilot/view.html').replace('<body>','<body class="embedded" data-parents="'+scope+'">')
const js=file('lab/pilot/app.js'),css=file('lab/pilot/styles.css')
const browser=await (engine==='webkit'?webkit.launch():chromium.launch({channel:'chrome'}))
const keyRoot='cyborg.linux.review.v1.lab-'
const results=[],errors=[]
mkdirSync(output,{recursive:true})
const dest=join(output,[engine,size,'bridge',spec.replace(/[^0-9a-z,-]/gi,'')].join('-')+'.json')
function save(){
 writeFileSync(dest,JSON.stringify({engine,width,results,errors},null,2))
}
const flat=s=>s.replace(/\s+/g,' ').trim()
async function run(l){
  await auditCheckpoint(browser)
 const ctx=await browser.newContext({viewport:{width,height:width<600?844:900},hasTouch:width<600,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'})
 const info={lessons:[l],vms:l.ids.map(id=>({...byID(id),state:'running',ready:true,epoch:'boot'})),busy:null,
    notice:null,version:'test',arch:'arm64',ram:16,examples:[],checks:{}}
 const defs=definitions.find(x=>x.lesson===l.id),total=Object.keys(l.checks).length
 const stateKey=keyRoot+l.id
 let serial=0,miss=[],expectedTime=0
 ctx.setDefaultTimeout(11000)
 await ctx.route('**/*',async r=>{
  const q=r.request(),url=new URL(q.url()),path=url.pathname
  if(url.origin===scope&&path==='/'&&q.method()==='GET')return r.fulfill({contentType:'text/html',body:doc})
  if(url.origin!==agent){errors.push({n:l.n,reason:'outside scope'});return r.abort()}
  if(path.startsWith('/embed/'))return r.fulfill({contentType:'text/html',body:frame})
  if(path==='/app.js')return r.fulfill({contentType:'application/javascript',body:js})
  if(path==='/styles.css')return r.fulfill({contentType:'text/css',body:css})
  if(path==='/api/state')return r.fulfill({json:info})
  if(path==='/api/services')return r.fulfill({json:{ready:true,services:null}})
  if(path==='/api/action'&&q.method()==='POST'){
    const {action,n}=q.postDataJSON()
    if(action==='check'&&n===l.n){
      serial++
      expectedTime=Math.max(Date.now(),expectedTime+1)
      info.notice={n,action,serial,ok:true,text:'Проверка завершена.'}
      info.checks[n]={passed:Object.keys(l.checks).filter(k=>!miss.includes(k)),time:expectedTime,installing:false,boot:'boot'}
      return r.fulfill({json:{serial}})
    }
  }
  errors.push({n:l.n,reason:'unhandled request',path:path.slice(0,51)})
  return r.abort()
 })
 await ctx.addInitScript(()=>{if(window===parent)window.addEventListener('message',e=>{
    if(e.origin==='http://127.0.0.1:58715'&&e.data?.type==='daymayr.lab.v1'&&e.data.event==='state')window.__bridgeTime=e.data.result?.time
 })})
 const page=await ctx.newPage()
 page.on('pageerror',e=>errors.push({n:l.n,reason:e.name}))
 const panel=page.frameLocator('iframe.vm-loaded')
 async function lesson(){
   await page.goto(scope+'/#/lesson/'+l.id+'?lab=1')
   await panel.locator('#lab[data-n="'+l.n+'"]').waitFor()
 }
 const card=()=>page.evaluate(k=>JSON.parse(localStorage[k]||'null'),stateKey)
 async function check(missing){
   miss=missing
   const before=serial
   const response=page.waitForResponse(r=>r.url()===agent+'/api/action'&&r.request().method()==='POST')
   await panel.locator('.intro [data-action=check]').click()
   assert.equal((await response).status(),200)
   assert.equal(serial,before+1)
   await page.waitForFunction(t=>window.__bridgeTime===t,expectedTime)
 }
 try{
   await lesson()
   for(const [key,criterion] of Object.entries(l.checks)){
     const row={n:l.n,id:l.id,key,total,ok:false}
     results.push(row)
     const def=defs.topics.find(t=>t.keys.includes(key))
     await check([key])
     await page.locator('.vm-review a').waitFor()
     assert.equal((await card()).check,key)
     assert(flat(await page.innerText('.vm-correction')).includes(flat(criterion)))
     row.correctFailure=true
     await check([key])
     const repeated=await card()
     assert.equal(repeated.check,key)
     assert.equal(repeated.at,expectedTime)
     assert.equal(await page.evaluate(k=>Object.keys(localStorage).filter(s=>s.startsWith(k)).length,keyRoot),1)
     row.noDuplicate=true
     await check([])
     const next=lessons.find(x=>x.n===l.n+1)
     await page.locator('.vm-next').waitFor()
     assert.equal(await page.locator('.vm-next').getAttribute('href'),next?'#/lesson/'+next.id+'?practice=1':'#/courses')
     assert.deepEqual(await card(),repeated)
     row.retainedOnPass=true
     await page.locator('.vm-review a').click()
     await page.locator('#rv-input').waitFor()
     assert.equal(flat(await page.innerText('#rv-question')),flat(def.question))
     await page.locator('.rv form button').click()
     const answer=flat(await page.innerText('.rv-answer'))
     assert(answer.includes(flat(criterion)))
     assert(answer.includes(flat(def.answer)))
     row.questionAndAnswer=true
     await lesson()
     assert.deepEqual(await card(),repeated)
     row.ok=true
     save()
   }
   await page.reload()
   await panel.locator('#lab[data-n="'+l.n+'"]').waitFor()
   assert.equal((await card()).check,Object.keys(l.checks).at(-1))
   results.at(-1).afterReload=true
   console.log(l.n,total,serial)
 }finally{save();await ctx.close()}
}
try{
 for(const l of selected)await run(l)
 assert.deepEqual(errors,[])
 assert(results.every(x=>x.ok))
 if(spec==='all')assert.equal(results.length,247)
}finally{save();await browser.close()}
