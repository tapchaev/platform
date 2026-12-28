// Isolated student profiles, no real machines, customers or writes to course files.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {cards} from '../school/review/cards.mjs'
import {scenes,cardAlt} from '../school/story/scenes.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const ids=chapters.flatMap(c=>c.ids),base=process.argv[2]||'http://127.0.0.1:58618/'
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:1360,height:850},reducedMotion:'reduce'})
p.setDefaultTimeout(7500)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(base))errors.push(req.url())})
const profile='cyborg.linux.path.v1'
const data=key=>readFileSync(new URL('../assets/daymayr/story/'+key+'.webp',import.meta.url))
const saved=()=>p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))
const go=route=>p.goto(base+'#/'+route)
async function art(selector,key){
 const img=p.locator(selector)
 await img.waitFor()
 const loaded=await img.evaluate(async el=>{await el.decode();return el.naturalWidth>280&&el.naturalHeight>280&&el.getBoundingClientRect().width>0})
 assert.ok(loaded,key)
 const src=await img.getAttribute('src')
 const expected=data(key)
 if(src.startsWith('data:'))assert.equal(src,'data:image/webp;base64,'+expected.toString('base64'),'Wrong offline art for '+key)
 else{
   const url=new URL(src,base)
   assert.equal(url.origin,new URL(base).origin)
   const response=await p.request.get(url.href)
   assert.ok(response.ok()&&expected.equals(await response.body()),'Wrong web art for '+key)
 }
}
async function fit(label){
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)),label)
}
try{
 await go('courses?story=1')
 const dialog=p.locator('.dm-album[open]')
 await dialog.waitFor()
 const before=await saved()
 for(let i=0;i<ids.length;i++){
   const id=ids[i]
   await art('[data-scene="'+id+'"]','lesson-'+id)
   assert.equal(await dialog.locator('h2').innerText(),scenes[id][0])
   assert.equal(await dialog.locator('select').inputValue(),String(chapters.find(c=>c.ids.includes(id)).id))
   assert.equal(await dialog.locator('a').getAttribute('href'),'#/lesson/'+id)
   await fit('scene '+id)
   if(i+1<ids.length)await p.keyboard.press('ArrowRight')
 }
 assert.equal(await saved(),before)
 await dialog.locator('select').selectOption('4')
 await dialog.getByLabel('Следующая сцена').click()
 await dialog.locator('a').click()
 await art('[data-lesson-art="27"]','lesson-27')
 const editor=p.locator('.workbench textarea').first()
 await editor.fill('draft')
 await p.locator('.dm-story-lesson').click()
 await p.keyboard.press('ArrowLeft')
 await p.keyboard.press('Escape')
 assert.equal(await editor.inputValue(),'draft')
 console.log('Album, navigation and unchanged lesson progress OK')
 await p.setViewportSize({width:320,height:680})
 for(const id of ids){
   await go('lesson/'+id)
   await art('[data-lesson-art="'+id+'"]','lesson-'+id)
   await fit('lesson '+id)
   await p.locator('.dm-story-lesson').click()
   await art('[data-scene="'+id+'"]','lesson-'+id)
   await fit('mobile scene '+id)
   await p.keyboard.press('Escape')
 }
 console.log('All 49 mobile lessons and enlarged story images OK')
 await go('shop?demo=15')
 await p.locator('.dm-track').click()
 assert.equal(await p.locator('.dm-phase img').count(),15)
 await fit('shop')
 await p.keyboard.press('Escape')
 for(const n of [0,1,4,13,48,49]){
   await p.evaluate(({profile,history})=>localStorage.setItem(profile,JSON.stringify({history})),{profile,history:ids.slice(0,n).map(id=>({id,time:Date.now()}))})
   await go('')
   await p.reload()
   // All simulated lessons, no server receipts: resume at the first unsubmitted practice.
   const id=n===ids.length?3:ids[n]
   assert.equal(await p.locator('.sp-hero .sp-cta').getAttribute('href'),'#/lesson/'+id+(n===ids.length?'?practice=1':''))
   await p.locator('.ed-nav-project').click()
   await p.locator('.dm-story-index').click()
   await art('[data-scene="'+id+'"]','lesson-'+id)
   await p.keyboard.press('Escape')
   await fit('home '+n)
 }
 console.log('15 shop stages, project covers from first lesson to final OK')
 await go('review?mode=all')
 await p.waitForSelector('#rv-input')
 const starting=await saved()
 for(const card of cards){
   await art('.dm-story-zoom img[data-card-art="'+card.id+'"]',card.id)
   await p.locator('.dm-story-zoom').click()
   assert.equal(await dialog.locator('img').getAttribute('alt'),cardAlt[card.id])
   await fit('flashcard '+card.id)
   await p.keyboard.press('Escape')
   await p.press('#rv-input','Control+Enter')
   await p.locator('[data-rating=good]').click()
 }
 await p.waitForSelector('.rv-summary')
 assert.equal(await saved(),starting)
 assert.deepEqual(errors,[])
 console.log('All 64 review pictures and closeups match their cards, no extra requests or scores')
}finally{await b.close()}
