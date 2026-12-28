// Read-only route checks. Do not send power, SSH or grading requests to real machines.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {chapters} from '../school/path.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const staging=process.argv.includes('--staging')
const course='http://127.0.0.1:'+(staging?58718:58618)
const agent='http://127.0.0.1:'+(staging?58717:58715)
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:1440,height:875}})
 p.setDefaultTimeout(11000)
 p.on('pageerror',err=>errors.push(err.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.route(agent+'/api/**',r=>{
  if(r.request().method()==='POST'){
   errors.push(r.request().url());return r.abort()
  }
  return r.continue()
 })
 for(const path of ['/console/2','/cabinet/50','/api/state','/api/usage','/api/services']){
  assert.equal((await p.request.get(agent+path)).status(),403,path)
 }
 for(const path of ['/api/ssh/open','/api/snapshots','/api/shop']){
  assert.equal((await p.request.post(agent+path,{data:{}})).status(),403,path)
 }
 await p.goto(course+'/#/?laboratory=1')
 const f=p.frameLocator('iframe.vm-cabinet')
 await f.getByText('Начни в тренажёре').waitFor()
 await f.locator('[data-do=first]').click()
 assert.equal(await f.locator('.vm-name h2').innerText(),'linux-01')
 for(const ch of chapters){
  await f.locator('#chapter').selectOption(String(ch.id))
  const options=await f.locator('#task option').evaluateAll(nodes=>nodes.map(el=>Number(el.value)))
  assert.equal(options.length,ch.ids.length)
  for(const n of options){
   await f.locator('#task').selectOption(String(n))
   const t=lessons.find(x=>x.n===n)
   assert.deepEqual(await f.locator('.machine-caption b').allTextContents(),t?.ids||[],String(n))
   if(t?.ids.length===2){
    await f.locator('.machine').nth(1).click()
    assert.equal(await f.locator('.vm-name h2').innerText(),t.ids[1])
   }
   assert.equal(await f.locator('html').evaluate(el=>el.scrollWidth>innerWidth),false)
  }
 }
 await f.locator('.shop').waitFor()
 await f.locator('[data-do=all]').click()
 assert.ok(await f.locator('.machine').count()>=1)
 await f.locator('[data-do=subset]').click()
 assert.equal(await f.locator('.machine-caption b').innerText(),'final-01')
 await f.locator('[data-do=lesson]').click()
 await p.waitForURL(course+'/#/lesson/49')
 await p.locator('.sp-rail .vm-entry').waitFor()
 assert.equal(await p.locator('.vm-console').count(),0)
 assert.deepEqual(errors,[])
 console.log('15 chapters, 49 lessons, VM pairs, agent boundaries and lesson navigation OK')
}finally{await browser.close()}
