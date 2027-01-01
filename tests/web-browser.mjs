// Check the public HTTP build including first-load, retry and hash navigation.
// Use only the preview origin. The agent and all personalized storage are isolated.
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {preview} from './preview.mjs'
await preview(async({open,url:base})=>{
 // Interception disables Chromium's request cache. Keep external requests
 // on an unreachable local proxy during the two cold / warm load tests.
 const tab=async(width,cache=false)=>{
  const p=await open(width,900,cache?{proxy:{server:'http://127.0.0.1:1',bypass:'127.0.0.1'}}:{})
  if(cache)await p.context().unrouteAll()
  return p
 }
 const loaded=p=>p.evaluate(()=>performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,e.transferSize]))
 const lessons=async(p,type='json')=>(await loaded(p)).filter(([file])=>file.endsWith('.'+type)).map(([file])=>file.match(/lesson-(\d+)-/)?.[1]).filter(Boolean).map(Number)
 for(const width of [390,1360]){
  const p=await tab(width,true)
  await p.goto(base)
  const tree=p.locator('#school .tree img').first()
  await p.evaluate(()=>document.fonts.ready)
  const entries=await loaded(p)
  assert.ok(!entries.some(([f])=>/course-|lesson-/.test(f)))
  const total=entries.reduce((s,[,bytes])=>s+bytes,0)+await p.evaluate(()=>performance.getEntriesByType('navigation')[0].transferSize)
  assert.ok(total<(width===390?250000:650000),'landing transfer '+total)
  await p.goto(base+'#map')
  await p.locator('#school .tree img[src]').first().waitFor()
  await tree.evaluate(img=>img.decode())
  assert.ok((await loaded(p)).some(([f])=>f.includes(width===390?'tree-mobile-':'tree-')))
  await p.goto(base+'#/courses')
  await p.locator('.ch-list').first().waitFor()
  assert.deepEqual(await lessons(p),[])
  await p.goto(base+'#/lesson/3')
  await p.locator('.sc-play').waitFor()
  assert.deepEqual(await lessons(p),[3])
  await p.goto(base+'#networks')
  await p.locator('#netlab').first().waitFor()
  await p.goto(base+'#/lesson/11')
  await p.locator('.sc-play').first().waitFor()
  assert.deepEqual(await lessons(p),[3,11])
  await p.goto(base+'#/lesson/35')
  await p.locator('.sc-play').waitFor()
  assert.deepEqual(await lessons(p,'js'),[11])
  await p.goto(base+'#/lesson/3')
  await p.locator('.sc-play').waitFor()
  assert.deepEqual(await lessons(p),[3,11,35])
  await p.reload()
  await p.locator('.sc-play').waitFor()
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
 await p.locator('.sc-play').first().waitFor()
 assert.equal(fails,2)
 const h=p.locator('.sc-guide h1').first()
 assert.match(await h.innerText(),/Финальный проект/)
 const chapter=await tab(1360)
 let moduleFails=0
 await chapter.route('**/assets/lesson-28-*.js*',r=>moduleFails++===0?r.abort('failed'):r.continue())
 await chapter.goto(base+'#/lesson/29')
 await chapter.getByRole('button',{name:'Попробовать ещё раз'}).click()
 await chapter.locator('#sc-in').waitFor()
 assert.equal(moduleFails,2)
 let release
 const slow=new Promise(done=>{release=done})
 await p.route('**/assets/lesson-14-*.json',async r=>{await slow;await r.continue().catch(()=>{})})
 const pending=p.waitForRequest(/lesson-14-/)
 await p.goto(base+'#/lesson/14')
 await pending
 await p.goto(base+'#/lesson/15')
 release()
 // The assignment is mounted only when following the server link.
 await p.locator('.sc-play').first().waitFor()
 assert.ok(p.url().endsWith('#/lesson/15'))
 await p.locator('.vm-stages').waitFor()
 assert.equal(await p.locator('.vm-modes,.vm-room').count(),0)
 await p.goto(base+'#/lesson/15?lab=1')
 await p.locator('.vm-room .sp-practice[data-lesson="15"]').waitFor()
 assert.equal(await p.locator('.sp-practice[data-lesson="14"]').count(),0)
 // A tab open while the site is rebuilt may refer to a retired lesson hash.
 let missing=0
 await p.route('**/assets/lesson-16-*.json',r=>missing++===0?r.fulfill({status:404}):r.continue())
 await p.goto(base+'#/lesson/16')
 await p.locator('.web-opening').getByRole('button',{name:'Обновить курс'}).click()
 await p.locator('.sc-play').first().waitFor()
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
})
