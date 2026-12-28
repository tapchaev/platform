// P02. Real course and lesson iframe, one simulated lab shared by two offline profiles.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {lessons} from '../lab/pilot/lessons.mjs'
import {byID} from '../lab/pilot/machines.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const course='http://127.0.0.1:58618',agent='http://127.0.0.1:58715'
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const html=file('index.html'),js=file('lab/pilot/app.js'),css=file('lab/pilot/styles.css')
const frame=file('lab/pilot/view.html').replace('<body>','<body class="embedded" data-parents="'+course+'">')
const task=lessons.find(l=>l.n===3),{n,id}=task
const href='#/lesson/'+id+'?lab=1'
const passed=Object.keys(task.checks)
const lab={
 lessons:[task],vms:task.ids.map(key=>({...byID(key),state:'running',ready:true,epoch:'boot'})),
 version:'test',arch:'arm64',ram:16,busy:null,notice:null,examples:[],
 checks:{[n]:{passed:[],time:Date.now(),installing:false,boot:'boot'}}
}
let serial=0
const errors=[]
async function respond(route){
 const req=route.request(),url=req.url()
 if(url===course+'/')return route.fulfill({contentType:'text/html',body:html})
 if(url===agent+'/embed/'+n)return route.fulfill({contentType:'text/html',body:frame})
 if(url===agent+'/app.js')return route.fulfill({contentType:'application/javascript',body:js})
 if(url===agent+'/styles.css')return route.fulfill({contentType:'text/css',body:css})
 // The machine picker is unrelated to the course's own progress counter.
 if(url.startsWith(agent+'/cabinet/'))return route.fulfill({contentType:'text/html',body:'<!doctype html>'})
 if(url===agent+'/api/state')return route.fulfill({json:lab})
 if(url===agent+'/api/action'&&req.method()==='POST'){
  const {action,n:lesson}=req.postDataJSON()
  if(lesson===n&&['check','example'].includes(action)){
   const example=action==='example'
   if(example)lab.examples=[n]
   // Like the agent, grade immediately after deploying the example.
   lab.checks[n]={passed,time:Math.max(Date.now(),lab.checks[n].time+1),installing:false,boot:'boot'}
   lab.notice={n,action,serial:++serial,ok:true,text:example?'Учебный пример развёрнут.':'Проверка завершена.'}
   return route.fulfill({status:202,json:{serial}})
  }
 }
 errors.push(req.method()+' '+url)
 return route.abort()
}

const browser=await chromium.launch({channel:'chrome'})
async function profile(){
 const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1360,height:910}})
 await context.route('**/*',respond)
 const page=await context.newPage()
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto(course+'/'+href)
 return page
}
const row=page=>page.locator('.vm-catalog a[href="'+href+'"]')
async function cabinet(page,kind){
 const receipt=kind+' · '+passed.length+' из '+passed.length
 // Wait for the course to receive the iframe's own postMessage before closing it.
 await page.locator('.vm-result').getByText(kind==='Пример'?/Пример · без зачёта/:/Тренировка пройдена/).waitFor()
 await page.goto(course+'/#/courses?tab=work')
 const counter=page.locator('.co-heading small')
 const current=await counter.innerText()
 await page.reload()
 assert.ok((await row(page).innerText()).includes(receipt),'Урок 3 · '+receipt)
 assert.equal(await counter.innerText(),current,'P02 · счётчик после перезагрузки кабинета')
 return current
}
try{
 const student=await profile()
 const panel=student.frameLocator('iframe.vm-loaded')
 await panel.locator('#lab[data-n="3"] .intro [data-action=check]').click()
 const earned=await cabinet(student,'Проверка')
 assert.equal(earned,'Пройдено 1 из '+lessons.length)

 // The agent still has a successful result. A new profile must submit its own work.
 const fresh=await profile()
 await fresh.locator('iframe.vm-loaded').waitFor()
 assert.equal(await fresh.locator('.vm-next').count(),0)
 await fresh.goto(course+'/#/courses?tab=work')
 assert.equal(await fresh.locator('.co-heading small').innerText(),'Пройдено 0 из '+lessons.length)
 await fresh.context().close()
 await row(student).click()
 await panel.locator('.examples > summary').click()
 await panel.locator('.solution > summary').click()
 await panel.locator('[data-action=example]').click()
 await panel.locator('#modal button[value=ok]').click()
 const afterExample=await cabinet(student,'Пример')

 // The second profile receives only the already graded example from the same lab.
 const other=await profile()
 const exampleOnly=await cabinet(other,'Пример')
 console.log('P02 · своя работа, затем пример ·',earned,'→',afterExample)
 console.log('P02 · другой профиль, только пример ·',exampleOnly)
 assert.deepEqual(errors,[])
 assert.equal(exampleOnly,'Пройдено 0 из '+lessons.length,'P02 · пример не даёт самостоятельного зачёта')
 assert.equal(afterExample,earned,'P02 · проверка примера не должна отменять самостоятельный зачёт урока 3')
}finally{await browser.close()}
