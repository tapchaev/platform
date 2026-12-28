// Real lesson, controls and lab frame. No real machine or student profile is used.
import {createRequire} from 'node:module'
import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
import {byID} from '../lab/pilot/machines.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1360,height:940},offline:true,serviceWorkers:'block'})
p.setDefaultTimeout(5800)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const origin='http://127.0.0.1:58618',agent='http://127.0.0.1:58715'
const read=s=>file(new URL('../'+s,import.meta.url),'utf8')
const doc=read('index.html'),frame=read('lab/pilot/view.html').replace('<body>','<body class="embedded" data-parents="'+origin+'">')
const task=lessons[0],vm={...byID('linux-01'),state:'absent',ready:false}
const lab={lessons:[task],vms:[vm],busy:null,notice:null,version:'test',arch:'arm64',ram:16,examples:[],checks:{}}
const calls=[]
await p.route('**/*',r=>{
 const req=r.request(),url=req.url()
 if(url===origin+'/')return r.fulfill({contentType:'text/html',body:doc})
 if(url===origin+'/lab-status')return r.fulfill({json:{agent:true,virtualbox:true,mac:true}})
 if(url===agent+'/embed/3')return r.fulfill({contentType:'text/html',body:frame})
 if(url===agent+'/app.js'||url===agent+'/styles.css')return r.fulfill({contentType:url.endsWith('css')?'text/css':'application/javascript',body:read('lab/pilot/'+url.split('/').pop())})
 if(url.startsWith(agent+'/console/3'))return r.fulfill({contentType:'text/html',body:'<p>Terminal</p>'})
 if(url===agent+'/api/state')return r.fulfill({json:lab})
 if(url===agent+'/api/action'&&req.method()==='POST'){
  const {action,n}=req.postDataJSON()
  if(n===3&&['boot','check'].includes(action)){
   if(action==='boot')Object.assign(vm,{state:'running',ready:true,epoch:'boot'})
   calls.push(action)
   lab.checks[n]={passed:action==='boot'?[]:Object.keys(task.checks),time:Date.now(),installing:false,boot:'boot'}
   lab.notice={n,action,serial:calls.length,ok:true,text:'Проверка завершена.'}
   return r.fulfill({status:202,json:{serial:calls.length}})
  }
 }
 errors.push(url)
 return r.abort()
})
const snap=name=>process.env.EVIDENCE&&p.screenshot({path:process.env.EVIDENCE+'/'+name+'.jpg',quality:86})
try{
 await p.goto(origin+'/#/lesson/2')
 for(const cmd of ['ls','cd sites','mkdir catalog','cd catalog','pwd','mkdir images','cd images','pwd']){
  const input=p.locator('#fl-in')
  await input.fill(cmd);await input.press('Enter')
 }
 await p.locator('.fl-actions').waitFor()
 const action=p.locator('.fl-actions a').first()
 assert.match(await action.innerText(),/подготовить ВМ/)
 assert.match(await p.locator('.fl-instruction').innerText(),/Apple Silicon/)
 await action.scrollIntoViewIfNeeded()
 await snap('lesson-2-ready')
 await action.click()
 await p.locator('.first-setup [role=status]').getByText(/VirtualBox на связи/).waitFor()
 assert.equal(await p.locator('.first-route li').count(),5)
 assert.deepEqual(calls,[],'no machine changes in preparation')
 await snap('lesson-3-setup')
 await p.locator('.first-setup button').last().click()
 await p.locator('.pilot-mode').click()
 for(let i=0;i<8;i++)await p.locator('.pilot-next').click()
 await p.fill('#pilot-input','ls assets')
 await p.locator('.execute').click()
 await p.locator('.workbench .full').click()
 await p.locator('.pilot-result').waitFor()
 assert.deepEqual(calls,[])
 await p.locator('.pilot-result .fl-actions .fl-main').click()
 await p.locator('.vm-room .sp-practice').waitFor()
 const panel=p.frameLocator('iframe.vm-loaded')
 const cta=panel.locator('.intro .primary')
 assert.equal(await cta.innerText(),'Запустить ВМ')
 await cta.click()
 await cta.filter({hasText:'Открыть терминал'}).waitFor()
 await snap('lesson-3-terminal-ready')
 await cta.click()
 await p.locator('.vm-room .vm-console').waitFor()
 assert.equal(await p.locator('.vm-room .sp-practice').count(),1)
 assert.equal(await p.locator('.vm-next').count(),0)
 await cta.filter({hasText:'Проверить работу'}).click()
 await p.locator('.vm-next').waitFor()
 assert.match(await p.locator('.vm-result').innerText(),/6 из 6/)
 await snap('lesson-3-verified')
 await p.locator('.vm-next').click()
 await p.waitForURL(/lesson\/4$/)
 await p.locator('.pilot-thread').waitFor()
 assert.deepEqual(calls,['boot','check'])
 assert.deepEqual(errors,[])
 console.log('2 → preparation → 3 → dialogue → recall → boot → terminal → check 6/6 → 4')
}finally{await browser.close()}
