// Separate browser contexts keep the learner's storage and machines untouched.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const base=process.argv[2]||pathToFileURL(resolve('index.html')).href
const errors=[]
async function visit(width,profile){
 const p=await browser.newPage({viewport:{width,height:900}})
 p.setDefaultTimeout(7500)
 p.on('pageerror',e=>errors.push(String(e)))
 await p.addInitScript(({profile,receipts})=>{
  const now=Date.now()
  const save=(k,v)=>localStorage.setItem('cyborg.linux.'+k,JSON.stringify(v))
  if(profile==='new')return
  const history=Array.from({length:49},(_,i)=>({id:i+1,time:now+i-1000}))
  save('path.v1',{history:profile==='direct'?history.slice(0,2):history,last:49,checked:[3,4,5]})
  if(profile==='all')save('investigations.v1',{medals:Array(6).fill(true)})
  for(const [id,total] of receipts){
    if(profile==='fast'&&id!==3)continue
    save('vbox.last.v1.'+id,{total,passed:total,time:now,example:profile==='fast'})
  }
 },{profile,receipts:lessons.map(l=>[l.id,Object.keys(l.checks).length])})
 await p.goto(base+'#/')
 await p.locator('.sp-stat').first().waitFor()
 return p
}
try{
 for(const [profile,w,expected,target] of [
  ['new',1360,[0,0,0,0,0,0],'#/lesson/1'],
  ['fast',1360,[49,22,0,0,0,9],'#/lesson/4?practice=1'],
  ['direct',1360,[49,22,12,13,0,9],'#linux-lab/1'],
  ['practised',390,[49,22,12,13,0,9],'#linux-lab/1'],
  ['all',1360,[49,22,12,13,6,15],'#/shop'],
  ['fast',320,[49,22,0,0,0,9],'#/lesson/4?practice=1']
 ]){
  const p=await visit(w,profile)
  const meters=p.locator('.sp-stat progress')
  const rows=await meters.evaluateAll(a=>a.map(x=>[x.value,x.max]))
  assert.deepEqual(rows,expected.map((n,i)=>[n,[49,22,12,13,6,15][i]]),profile)
  assert.equal(await p.locator('.sp-hero .sp-cta').getAttribute('href'),target)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.ok(await p.locator('.sp-stat').evaluate(el=>el.getBoundingClientRect().top<innerHeight))
  if(process.env.EVIDENCE)await p.screenshot({path:process.env.EVIDENCE+'/path-'+profile+'-'+w+'.jpg',quality:86})
  console.log(profile,w,rows.map(r=>r.join('/')).join(', '),target)
  await p.locator('.sp-pace summary').click()
  const progress=await p.locator('.sp-pace-pending').innerText()
  assert.ok(progress.includes('Тренировки · '+expected[1]+' из 22'),profile)
  assert.ok(progress.includes('Зачёты · '+expected[2]+' из 12'),profile)
  assert.ok(progress.includes('Проект · '+expected[3]+' из 13'),profile)
  assert.equal((await p.locator('.sp-pace').innerText()).includes('FreePBX'),expected[3]<13,profile)
  await p.locator('.sp-pace summary').click()
  if(profile==='fast'){
    await p.locator('.sp-hero .sp-cta').click()
    await p.locator('.vm-room:not([hidden]) .sp-practice').waitFor()
  }
  await p.context().close()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
