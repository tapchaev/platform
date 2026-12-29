// Read every single reply in 3 and 4, including transitions between sections.
// The real delay and manual scrolling are covered in chat-browser.mjs.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]||'http://127.0.0.1:58618/'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const rows=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
async function run(id,width,height){
  const mobile=width<=768
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile})
  const errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  await p.clock.install()
  const chat=p.locator('.pilot-thread')
  const history=()=>chat.locator('.pilot-turn').allTextContents()
  const next=p.locator('.pilot-next,.pilot-send,.pilot-skip')
  const hit=async el=>mobile?el.tap():el.click()
  try{
    await p.goto(base+'#/lesson/'+id)
    await next.waitFor()
    const firstButton=await next.boundingBox()
    assert.ok(firstButton.y+firstButton.height<=height,'first reply below viewport')
    let seen=[],sent=0,steps=0,minHeight=Infinity,restored=0
    while(await p.locator('#pilot-input').count()===0){
      assert.ok(sent+steps<130,'blocked chat')
      const rendered=await history()
      assert.deepEqual(rendered.slice(0,seen.length),seen,'step dropped previous messages')
      const state=await chat.evaluate(el=>[el.clientHeight,el.clientWidth,el.scrollWidth])
      assert.ok(state[2]-state[1]<=1,'horizontal scroll')
      minHeight=Math.min(minHeight,state[0])
      assert.ok(state[0]>=132,'chat too small '+id+' / '+rendered.length+' / '+state)
      const output=p.locator('.pilot-output')
      if(await output.count()){
        assert.equal(await output.textContent(),rows[id].dialogue[rendered.length].text)
        const area=await output.evaluate(el=>[el.clientHeight,el.clientWidth,el.scrollWidth])
        assert.ok(area[0]>=38&&area[2]<=area[1]+1,'output view '+area)
        assert.ok(await next.isVisible())
      }
      // A reload asks for the last command again, so visit every point once.
      if([3,9,15,20][restored]<=sent&&await p.locator('.pilot-send').count()){
        await p.reload()
        await next.waitFor()
        const h=await history()
        assert.deepEqual(h,rendered,'reload changed the conversation in '+id+' / '+sent)
        restored++
      }
      if(await p.locator('.pilot-send').count())sent++
      else steps++
      seen=rendered
      await hit(next)
      await p.clock.fastForward(1400)
    }
    await p.locator('#pilot-input').waitFor()
    assert.equal(seen.length,rows[id].dialogue.length)
    await hit(p.getByText('← К переписке',{exact:true}))
    assert.deepEqual(await history(),seen,'review after practice')
    if(mobile)await hit(p.locator('.fl-outline summary'))
    await hit(p.locator('.fl-steps:visible button').first())
    assert.deepEqual(await history(),seen,'jumping to first step')
    assert.ok(await chat.evaluate(n=>n.scrollTop<55))
    await hit(p.locator('.chat-jump'))
    assert.ok(await chat.evaluate(n=>n.scrollTop+n.clientHeight>=n.scrollHeight-4))
    assert.equal(restored,4)
    await p.reload()
    await p.locator('#pilot-input').waitFor()
    await hit(p.getByText('Пройти диалог заново',{exact:true}))
    await p.locator('.pilot-send').waitFor()
    assert.equal((await history()).length,1)
    await hit(p.locator('.pilot-send'))
    await p.clock.fastForward(1400)
    assert.deepEqual(await history(),seen.slice(0,3))
    await p.reload()
    await p.locator('#pilot-input').waitFor()
    await hit(p.getByText('← К переписке',{exact:true}))
    assert.deepEqual(await history(),seen,'unlocked conversation survives replay')
    assert.deepEqual(errors,[])
    console.log({id,width,sent,steps,turns:seen.length,restored,minHeight})
  }finally{await p.close()}
}
try{
  await run(3,320,640)
  await run(4,390,780)
  await run(3,1360,844)
}finally{await browser.close()}
