// Read the actual local course. All actions and SSH are intercepted, never sent to the agent.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {lessons} from '../lab/pilot/lessons.mjs'
import {machines} from '../lab/pilot/machines.mjs'
import {company,projectIds} from '../lab/pilot/company.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const staging=process.argv.includes('--staging')
const course='http://127.0.0.1:'+(staging?58718:58618)
const agent='http://127.0.0.1:'+(staging?58717:58715)
const browser=await chromium.launch({channel:'chrome'})
const errors=[],requests=[]
let running=false,connected=false,notice=null,report=null,pages=null
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}})
 page.setDefaultTimeout(7500)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route(agent+'/api/**',async r=>{
  const req=r.request(),path=new URL(req.url()).pathname
  if(req.method()==='POST'){
   const body=req.postDataJSON()
   if(path==='/api/action'){
    requests.push(body)
    if(body.action==='project-start')running=true
    if(body.action==='project-stop')running=false
    if(body.action==='connect-host')connected=true
    if(body.action==='disconnect-host')connected=false
    if(body.action==='project-pages')pages={time:Date.now(),results:{'final-01':200,'net-01':502,'monitor-01':0,'pbx-01':302}}
    if(body.action==='project-check')report={time:Date.now(),results:{'final-01':['nginx','php','maria'],'net-01':['dns','smb'],'monitor-01':null,'pbx-01':['pbx']}}
    notice={...body,ok:true,serial:requests.length,text:'Готово'}
    return r.fulfill({status:202,json:{serial:notice.serial}})
   }
   if(path==='/api/ssh/open'){requests.push({n:body.n,id:body.id});return r.fulfill({status:409,json:{}})}
   errors.push(path)
   return r.abort()
  }
  if(path==='/api/services')return r.fulfill({json:{ready:running,services:{nginx:true,php:true,maria:true}}})
  if(path!=='/api/state')return r.continue()
  const data={vms:structuredClone(machines),lessons,project:{servers:company},examples:[],checks:{},platform:'darwin',supported:true,ram:16}
  for(const vm of data.vms){
   vm.ready=running&&projectIds.includes(vm.id)
   vm.state=vm.ready?'running':'poweroff'
  }
  Object.assign(data,{notice,version:'7',busy:null})
  Object.assign(data.project,{workstation:connected,report,pages,launch:{ram:12,limit:4,reason:''},blocked:{},switchLessons:[]})
  return r.fulfill({json:data})
 })
 const f=page.frameLocator('iframe.vm-cabinet')
 const button=name=>f.locator('[data-do="'+name+'"]')
 const snap=async name=>{if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+name+'.png',fullPage:true})}
 await page.goto(course+'/#/lesson/49?lab=1')
 await page.locator('.vm-project-link').click()
 await f.locator('.project-head').waitFor()
 assert.deepEqual(await f.locator('.machine-caption b').allTextContents(),projectIds)
 assert.equal(await f.locator('.server-node').count(),4)
 assert.equal(await button('connect-host').isDisabled(),true)
 assert.deepEqual(requests,[])
 await snap('ready')
 await button('project-start').click()
 await f.locator('.server-node.online').nth(3).waitFor()
 assert.equal(await f.locator('.endpoint-list a').count(),3)
 await button('connect-host').click()
 await f.locator('.host-commands').waitFor()
 assert.equal(await f.locator('.endpoint-list a').count(),4)
 await button('project-pages').click()
 await f.locator('.endpoint-list small').nth(3).waitFor()
 assert.deepEqual(await f.locator('.endpoint-list small').allTextContents(),['HTTP 200','HTTP 502','HTTP 302','Нет ответа'])
 await button('project-check').click()
 await f.locator('.service-time').waitFor()
 assert.ok(await f.getByText('× Stalwart',{exact:true}).isVisible())
 await button('node:net-01').click()
 assert.equal(await f.locator('.vm-name h2').innerText(),'net-01')
 await snap('servers')
 for(const w of [1280,1024,840,390]){
  await page.setViewportSize({width:w,height:935})
  assert.equal(await f.locator('html').evaluate(e=>e.scrollWidth-innerWidth),0,'Overflow at '+w)
 }
 await page.setViewportSize({width:1440,height:960})
 await button('project-stop').click()
 await button('cancel').first().click()
 assert.deepEqual(requests,['project-start','connect-host','project-pages','project-check'].map(action=>({n:49,action})))
 await button('open').click()
 const term=page.frameLocator('iframe.vm-console')
 await term.locator('nav button').first().waitFor()
 assert.deepEqual(await term.locator('nav button').allTextContents(),projectIds)
 await term.locator('nav button[aria-pressed=true]').waitFor()
 assert.equal(await term.locator('nav button[aria-pressed=true]').innerText(),'net-01')
 await term.locator('nav button').last().click()
 await term.locator('#retry').waitFor()
 assert.deepEqual(requests.slice(4),[{n:49,id:'net-01'},{n:49,id:'monitor-01'}])
 await snap('console')
 assert.deepEqual(errors,[])
 console.log('DAYMAYR desktop, host links, controls, status and terminal tabs OK')
}finally{await browser.close()}
