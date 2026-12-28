// Test the published web viewer independently of the local VirtualBox desktop.
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
import {openPracticeGuide} from './practice-guide.mjs'
import {serveCourse} from '../lab/pilot/web.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1360,height:940},reducedMotion:'reduce'})
  const errors=[]
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  await page.goto(base+'#/lesson/4')
  await page.locator('.pilot-mode').click()
  for(let i=0;i<9;i++)await page.locator('.pilot-next').click()
  await page.fill('#pilot-input','ls images')
  await page.locator('.execute').click()
  await page.locator('.workbench .full').click()
  await page.locator('.pilot-result .fl-actions .fl-main').click()
  await page.waitForURL(/lesson\/4\?practice=1$/)
  const room=page.locator('.vm-room:visible')
  const guide=room.locator('.hw-guide')
  const click=name=>guide.getByRole('button',{name,exact:true}).click()
  for(const {id,n} of lessons){
    await page.goto(base+'#/lesson/'+id+'?practice=1')
    await openPracticeGuide(page,id)
    const headings=room.locator('.hw-work h4')
    const count=await headings.count()
    assert.ok(count>0,n)
    await click('По шагам с Асланом')
    assert.equal(await headings.count(),1,n)
    if(n===4){
      for(let i=1;i<count;i++)await click('Дальше →')
      await click('Как проверить')
      await room.locator('.hw-result').waitFor()
      await click('Назад')
      assert.equal(await headings.count(),1)
    }
    await click('Все шаги')
    assert.equal(await headings.count(),count,n)
    assert.equal(await room.locator('.vm-next,iframe').count(),0,n)
    assert.match(await room.locator('.vm-help a').getAttribute('href'),/^http:\/\/127\.0\.0\.1:58618\//)
    if(n===25)await page.setViewportSize({width:390,height:844})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+n)
  }
  assert.equal(lessons.length,47)
  assert.deepEqual(errors,[])
  console.log('Lesson 4 → homework and 47 step guides, desktop and mobile, no automatic credits or remote VM connection')
}finally{await browser.close();server.close()}
