// Real browser time for the conversation and the scroll-away race. No saved user profile.
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [base='http://127.0.0.1:58618/',out]=process.argv.slice(2)
const {chromium,webkit,firefox}=createRequire(import.meta.url)('playwright')
const engine={webkit,firefox,chromium}[process.env.CHAT_BROWSER||'chromium']
assert.ok(engine,'CHAT_BROWSER must be chromium, webkit or firefox')
const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
const errors=[],checks=[]
if(out)mkdirSync(out,{recursive:true})
async function firstSteps(id,width,commands){
  const p=await browser.newPage({viewport:{width,height:760},locale:'ru-RU'})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  const history=p.locator('.fl-history [role=region]')
  const toggle=p.locator('.fl-history button')
  const field=p.locator('#fl-in')
  const enter=async command=>{
    await field.fill(command)
    await field.press('Enter')
  }
  try{
    await p.goto(base+'#/lesson/'+id)
    await field.waitFor()
    assert.equal(await toggle.count(),0)
    for(const cmd of commands)await enter(cmd)
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    assert.equal(await history.count(),0)
    if(id===1)assert.doesNotMatch(await p.locator('.fl-grid').innerText(),/hostname/)
    for(let i=0;i<2;i++){
      if(i)await p.reload()
      await toggle.click()
      const code=await history.locator('code').allTextContents()
      assert.deepEqual(code.map(text=>text.split('\n')[0]),commands)
      assert.ok(await history.locator('.mentor').count()>=3)
      assert.match(code.at(-1),id===1?/\/home\/student$/:/\/sites\/catalog$/)
      assert.ok(await history.evaluate(el=>el.clientWidth>=el.scrollWidth-1))
      await history.focus()
      await p.keyboard.press('End')
      await p.waitForTimeout(380)
      assert.ok(await history.evaluate(el=>el.scrollTop>0))
      await p.keyboard.press('Home')
      await p.waitForTimeout(380)
      assert.ok(await history.evaluate(el=>el.scrollTop===0))
      await toggle.click()
      assert.equal(await history.count(),0)
    }
    assert.equal(await p.locator('.fl-help').count(),0)
    checks.push({id,width,completedSteps:commands.length,history:true,restored:true})
  }finally{await p.close()}
}
async function run(id,width,height,motion){
  const pilot=id<=4
  const p=await browser.newPage({viewport:{width,height},reducedMotion:motion,locale:'ru-RU'})
  p.setDefaultTimeout(11000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  const log=p.locator(pilot?'.pilot-thread':'.thread')
  const teacher=log.locator(pilot?'.pilot-turn.teacher':'.turn.mentor')
  const student=log.locator(pilot?'.pilot-turn.student':'.turn.learner')
  const send=p.locator(pilot?'.pilot-send':'.responses button')
  const indicator=p.locator('.chat-typing')
  const jump=p.locator('.chat-jump')
  const snap=async name=>{if(out)await p.screenshot({path:join(out,id+'-'+width+'-'+name+'.png')})}
  const position=()=>log.evaluate(el=>Math.round(el.scrollTop))
  const fit=async()=>{
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow '+id+' / '+width)
    assert.ok(await log.evaluate(el=>el.clientHeight>140&&el.scrollWidth<=el.clientWidth+1),'chat overflow '+id+' / '+width)
  }
  const go=async()=>{
    await p.goto(base+'#/lesson/'+id)
    await send.waitFor()
  }
  try{
    await go()
    const first=(await teacher.first().innerText()).slice(0,61)
    await fit()
    const initialTeachers=await teacher.count()
    await send.focus()
    const start=Date.now()
    await p.keyboard.press('Enter')
    await indicator.waitFor()
    assert.equal(await student.count(),1)
    assert.equal(await teacher.count(),initialTeachers)
    assert.match(await indicator.innerText(),/Аслан печатает/)
    await p.keyboard.press('Enter')
    await p.waitForTimeout(380)
    await snap('typing')
    await indicator.waitFor({state:'hidden'})
    const duration=Date.now()-start
    assert.ok(duration>=1000,'response appeared too soon '+duration)
    assert.equal(await student.count(),1,'double submit')
    assert.ok(await teacher.count()>initialTeachers)
    for(let i=0;i<4;i++){
      await send.click()
      await indicator.waitFor({state:'hidden'})
    }
    await p.waitForTimeout(motion==='reduce'?80:540)
    assert.ok(await position()>0,'newest message in view')
    assert.ok((await log.innerText()).includes(first),'previous messages disappeared')
    if(pilot)assert.equal(await log.locator('[data-part="1"]').count(),1)
    const previous=await teacher.count()
    await send.click()
    await indicator.waitFor()
    await log.focus()
    await p.keyboard.press('Home')
    await p.waitForTimeout(425)
    assert.ok(await position()<3,'Home did not scroll through messages')
    await indicator.waitFor({state:'hidden'})
    await p.waitForTimeout(300)
    assert.ok(await teacher.count()>previous)
    assert.ok(await position()<3,'new reply stole the reading position')
    assert.equal(await jump.getAttribute('aria-label'),'Новый ответ')
    await snap('old')
    await jump.click()
    await p.waitForTimeout(720)
    assert.ok(await log.evaluate(n=>n.scrollTop+n.clientHeight>=n.scrollHeight-3),'jump to latest')
    await fit()
    await snap('latest')
    const visible=await log.innerText()
    if(pilot){
      await p.locator('.chat-expand').click()
      await p.locator('.pilot-read.chat-expanded').waitFor()
      await p.locator('.chat-expand').click()
      await p.locator('.pilot-read.chat-expanded').waitFor({state:'hidden'})
    }else{
      const currentY=await position()
      await p.getByRole('button',{name:'К предыдущему сообщению'}).click()
      await p.waitForTimeout(580)
      assert.ok(await position()<currentY,'previous should only scroll up')
      assert.equal(await log.innerText(),visible,'previous must never discard a reply')
      await p.locator('.reader-toggle').click()
      await p.locator('.finalProject').waitFor()
      await p.locator('.reader-toggle').click()
      assert.equal(await log.innerText(),visible)
      if(width<851){
        await p.locator('.mobileCode').click()
        await p.locator('.mobileCode').click()
        assert.equal(await log.innerText(),visible)
      }
    }
    await p.reload()
    await log.waitFor()
    assert.equal(await log.innerText(),visible,'dialogue after reload '+id)
    assert.equal(await indicator.count(),0,'no artificial delay on reload')
    const state=await p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.path.v1']))
    assert.equal(state.history.length,0,'reading never earns XP')
    checks.push({id,width,height,motion,duration,seen:await student.count(),reload:true})
    console.log('OK',id,width,motion,duration)
  }catch(e){
    await snap('problem')
    console.error('stage',id,width,'scroll',await position().catch(()=>-1))
    throw e
  }finally{await p.close()}
}
try{
  await Promise.all([firstSteps(1,360,['hostname','whoami','pwd']),firstSteps(2,1180,['ls','cd sites','mkdir catalog','cd catalog','pwd'])])
  for(const rows of [[[3,1360,844,'no-preference'],[11,390,800,'no-preference']],[[3,320,660,'reduce'],[11,1024,760,'reduce']],[[4,768,980,'no-preference'],[30,1440,900,'no-preference']]]){
    const results=await Promise.allSettled(rows.map(args=>run(...args)))
    for(const result of results)if(result.status==='rejected')throw result.reason
  }
  assert.deepEqual(errors,[])
  if(out)writeFileSync(join(out,'chat.json'),JSON.stringify({checks,errors},null,2)+'\n')
}finally{await browser.close()}
