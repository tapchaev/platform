// Check the public HTTP build including first-load, retry and hash navigation.
// Use only the preview origin. The agent and all personalized storage are isolated.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const b=await chromium.launch({channel:'chrome'})
const base=process.argv[2]||'http://127.0.0.1:58618/'
const issues=[]
async function tab(width){
 const p=await b.newPage({viewport:{width,height:900}})
 p.setDefaultTimeout(7500)
 p.on('pageerror',e=>issues.push(e.message))
 return p
}
const loaded=p=>p.evaluate(()=>performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,e.transferSize]))
const lessons=async p=>(await loaded(p)).map(([file])=>file.match(/lesson-(\d+)-/)?.[1]).filter(Boolean).map(Number)
try{
 for(const width of [390,1360]){
  const p=await tab(width)
  await p.goto(base)
  const tree=p.locator('#school .tree img').first()
  await tree.evaluate(img=>img.decode())
  await p.evaluate(()=>document.fonts.ready)
  const entries=await loaded(p)
  assert.ok(entries.some(([f])=>f.includes(width===390?'tree-mobile-':'tree-')))
  assert.ok(!entries.some(([f])=>/course-|lesson-/.test(f)))
  const total=entries.reduce((s,[,bytes])=>s+bytes,0)+await p.evaluate(()=>performance.getEntriesByType('navigation')[0].transferSize)
  assert.ok(total<(width===390?250000:650000),'landing transfer '+total)
  await p.goto(base+'#/courses')
  await p.locator('.sp-group').first().waitFor()
  assert.deepEqual(await lessons(p),[])
  await p.goto(base+'#/lesson/3')
  await p.locator('.pilot-thread').waitFor()
  assert.deepEqual(await lessons(p),[3])
  await p.goto(base+'#networks')
  await p.locator('#netlab').first().waitFor()
  await p.goto(base+'#/lesson/11')
  await p.locator('.thread').first().waitFor()
  assert.deepEqual(await lessons(p),[3,11])
  await p.goto(base+'#/lesson/3')
  await p.locator('.pilot-thread').waitFor()
  assert.deepEqual(await lessons(p),[3,11])
  await p.reload()
  await p.locator('.pilot-thread').waitFor()
  const fresh=await loaded(p)
  assert.ok(!fresh.some(([f])=>f.includes('/tree-')))
  for(const [f,size] of fresh.filter(([f])=>/course-|lesson-3-/.test(f)))assert.equal(size,0,'cache miss on '+f)
  console.log(width,total,'bytes at first visit, isolated lessons, network and back, cache OK')
  await p.context().close()
 }
 const p=await tab(1360)
 let fails=0
 await p.route('**/assets/lesson-49-*.json',r=>fails++===0?r.abort('failed'):r.continue())
 await p.goto(base+'#/lesson/49')
 await p.locator('.web-opening button').click()
 await p.locator('.thread').first().waitFor()
 assert.equal(fails,2)
 const h=p.locator('main h1').first()
 assert.match(await h.innerText(),/Финальный проект/)
 let release
 const slow=new Promise(done=>{release=done})
 await p.route('**/assets/lesson-14-*.json',async r=>{await slow;await r.continue().catch(()=>{})})
 const pending=p.waitForRequest(/lesson-14-/)
 await p.goto(base+'#/lesson/14')
 await pending
 await p.goto(base+'#/lesson/15')
 release()
 // The assignment is mounted on the first switch to the VM tab.
 await p.locator('.thread').first().waitFor()
 assert.ok(p.url().endsWith('#/lesson/15'))
 await p.locator('.vm-modes .vm-entry').click()
 await p.locator('.vm-room .sp-practice[data-lesson="15"]').waitFor()
 assert.equal(await p.locator('.sp-practice[data-lesson="14"]').count(),0)
 // A tab open while the site is rebuilt may refer to a retired lesson hash.
 let missing=0
 await p.route('**/assets/lesson-16-*.json',r=>missing++===0?r.fulfill({status:404}):r.continue())
 await p.goto(base+'#/lesson/16')
 await p.locator('.web-opening').getByRole('button',{name:'Обновить курс'}).click()
 await p.locator('.thread').first().waitFor()
 assert.ok(p.url().endsWith('#/lesson/16'))
 assert.equal(missing,2)
 const q=await tab(1360)
 await q.addInitScript(ids=>{
   localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:ids.map(id=>({id,time:Date.now()}))}))
 },chapters[0].ids)
 await q.goto(base+'#ridge/1')
 assert.ok(await q.evaluate(()=>window.linuxPath.completedLessons().has(4)))
 assert.deepEqual(await lessons(q),[])
 console.log('Retry, switching lessons mid-fetch and opening a saved chapter directly OK')
 assert.deepEqual(issues,[])
}finally{await b.close()}
