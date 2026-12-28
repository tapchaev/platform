// Real browser, disposable context. Only front-end simulator controls receive commands.
// Usage: node tests/passage-browser.mjs [preview URL] [result.json] [optional HTML snapshot]
// With MOBILE=1 exercise all transitions using touch input in a 375px viewport.
// With NAMED=1 enter through the local profile and verify the speaker in every lesson.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {openPracticeGuide} from './practice-guide.mjs'
import {chapters} from '../school/path.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const [base='http://127.0.0.1:58618/',out,snapshot]=process.argv.slice(2)
const src=snapshot?resolve(snapshot):new URL('../index.html',import.meta.url)
const html=readFileSync(src,'utf8')
const fixture=new Map([...html.matchAll(/\{id:(\d+),title:"([^"]*)",task:("(?:\\.|[^"\\])*"),command:("(?:\\.|[^"\\])*")\}/g)].map(([,id,title,t,c])=>[+id,{title,command:JSON.parse(c)}]))
assert.equal(fixture.size,49)
const browser=await chromium.launch({channel:'chrome'})
const phone=process.env.MOBILE==='1'
const learner=process.env.NAMED==='1'?'Айша-Нур':''
const p=await browser.newPage({viewport:phone?{width:375,height:812}:{width:1360,height:920},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
// The real 1.1 second delay is tested in chat-browser.mjs. Advance just the
// browser clock when walking thousands of responses in the regression suite.
await p.clock.install()
p.setDefaultTimeout(12500)
const data={lessons:[],errors:[],navigation:[],chapters:[],missing:[],warnings:[]}
if(phone)data.viewport={...p.viewportSize(),touch:true}
const save=()=>{if(out)writeFileSync(out,JSON.stringify(data,null,2)+'\n')}
p.on('pageerror',e=>data.errors.push(e.message))
p.setDefaultNavigationTimeout(40000)
await p.route(url=>!!snapshot||!url.href.startsWith(base),r=>!r.request().url().startsWith(base)?r.abort():
  snapshot&&r.request().url()===base?r.fulfill({path:resolve(snapshot),contentType:'text/html'}):r.continue())
const go=async path=>p.goto(base+'#'+path)
const loc=s=>p.locator(s).first()
const hit=async el=>phone?el.tap():el.click()
const click=async selector=>hit(loc(selector))
const fit=async (id,phase)=>{
  if(!phone)return
  const width=await p.evaluate(()=>document.documentElement.scrollWidth)
  if(width>375)data.warnings.push([id,phase,width])
}
const progress=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cyborg.linux.path.v1')))
const order=chapters.flatMap(c=>c.ids)
const attempted=new Set()
const visit=async id=>{
  if(p.url().split('#')[1]!=='/lesson/'+id)await go('/lesson/'+id)
  const {title,command}=fixture.get(id)
  const item={id,position:order.indexOf(id)+1,title}
  data.lessons.push(item)
  if(id===3||id===4)await click('.pilot-mode')
  if(learner){
    const speaker=id<=2?'.fl-instruction':id<=4?'.pilot-turn.student b':'.responses b'
    await p.locator(speaker).filter({hasText:learner}).first().waitFor({state:'attached'})
    item.personalized=true
  }
  if(id<=2){
    const send=async v=>{await p.fill('#fl-in',v);await p.press('#fl-in','Enter')}
    const cmds=id===1?['hostname','whoami','pwd','hostname']:['ls','cd sites','mkdir catalog','cd catalog','pwd','mkdir images','cd images','pwd']
    await send('oops')
    await click('.fl-tip')
    await loc('.fl-help').waitFor()
    await click('.fl-tip')
    item.hints=1
    item.wrongRejected=!(await progress()).history.some(x=>x.id===id)
    for(const cmd of cmds)await send(cmd)
    item.inputs=cmds.length
    await loc('.fl-actions a').waitFor()
  }else{
    if(id<=4){
      item.turns=0
      item.steps=0
      while(await loc('.pilot-next, #pilot-input').evaluate(x=>x.matches('.pilot-next'))){
        if(++item.steps>12)throw Error('Pilot loop')
        item.turns=await p.locator('.pilot-turn').count()
        if(await loc('.mentor-brief summary').isVisible())await click('.mentor-brief summary')
        await click('.pilot-next')
      }
    }else{
      await loc('.responses button').waitFor()
      if(await loc('.mentor-brief summary').isVisible())await click('.mentor-brief summary')
      let i=0
      let longest=0
      while(await p.locator('.responses button').count()){
        if(++i>380)throw Error('Dialog loop')
        const r=p.locator('.responses button')
        longest=Math.max(longest,(await r.innerText()).length)
        await hit(r)
        await p.clock.fastForward(1250)
        await loc('.chat-typing').waitFor({state:'hidden'})
        if(i===3){
          const speaker=await loc('.thread').textContent()
          await p.reload()
          await loc('.thread').waitFor()
          item.bookmark=(await loc('.thread').textContent())===speaker
          if(!item.bookmark)data.warnings.push([id,'bookmark'])
        }
      }
      item.steps=i
      item.maxReply=longest
      await loc('.finalProject').waitFor()
      item.turns=await p.locator('.thread .turn').count()
      if(learner){
        const labels=await p.locator('.thread .turn.learner .talk>b:first-child').allTextContents()
        assert.ok(labels.length&&labels.every(s=>s.includes(learner)),'Speaker in lesson '+id)
        assert.doesNotMatch(await loc('.thread').textContent(),/Саид, /)
      }
    }
    await click('.vm-modes .vm-entry')
    await openPracticeGuide(p,id)
    await fit(id,'practice')
    item.practice=(await loc('.sp-brief').innerText()).length
    assert.ok(item.practice)
    assert.equal(await p.locator('.sp-check input').count(),0)
    if(id===4){
      const fileList=['css','js','images','images','images','catalog','catalog','catalog']
      for(const [i,v] of fileList.entries())await p.locator('.sp-files select').nth(i).selectOption(v)
      await click('.sp-preview button')
      await loc('.sp-photo').waitFor()
      item.preview=true
    }
    await click('.vm-train')
    if(phone&&id>4)await click('.reader-try')
    const editor=loc('.codeArea textarea')
    const log=loc('.workbench [role=status]')
    const oldLog=await log.innerText()
    await editor.fill('oops')
    await click('.execute')
    await p.waitForFunction(t=>document.querySelector('.workbench [role=status]')?.innerText!==t,oldLog)
    item.wrongRejected=!(await p.locator('.workbench .full').count())&&!(await progress()).history.some(x=>x.id===id)
    const buttons=p.locator('.workbench .tips button')
    item.hints=await buttons.count()
    assert.ok(item.hints)
    const stepped=await p.locator('.recall-tips').count()
    item.mode=stepped?'recall':'classic'
    for(let i=0;i<item.hints;i++){
      await hit(buttons.nth(i))
      if(stepped)assert.ok((await loc('.recall-panel').innerText()).length)
    }
    item.solutionMatches=(await loc(stepped?'.recall-panel':'.workbench [role=status]').innerText()).includes(command)
    await fit(id,'hint')
    if(stepped)await click('.recall-panel button')
    assert.equal(await p.locator('.workbench .full').count(),0)
    await editor.fill(command)
    if(!stepped&&!snapshot){
      await editor.press('Enter')
      item.keyboard=true
    }else await click('.execute')
    await click('.workbench .full')
    await loc('.sp-reward').waitFor()
    if([3,5,11,15,49].includes(id)){
      const a=loc('.sp-reward a[href*="practice=1"]')
      const url=p.url()
      await hit(a)
      const task=loc('.vm-room:visible .sp-practice[data-lesson="'+id+'"]')
      await task.waitFor()
      item.practiceFromReward=await task.isVisible()&&p.url().endsWith('#/lesson/'+id+'?practice=1')
      if(!item.practiceFromReward)data.warnings.push([id,'practice link'])
      if(p.url()!==url)await p.goBack()
      if(!await loc('.sp-reward').isVisible())await go('/lesson/'+id)
    }
  }
  item.saved=(await progress()).history.filter(x=>x.id===id).length===1
  await fit(id,'end')
  assert.ok(item.saved&&item.wrongRejected,'History '+id)
  const c=chapters.find(c=>c.ids.includes(id))
  const nextId=c.ids[c.ids.indexOf(id)+1]
  const to=id===2?'#/lesson/3?setup=1':nextId?'#/lesson/'+nextId:'#/courses/'+c.id
  const link=loc('a[href="'+to+'"]')
  if(await link.isVisible()){
    await hit(link)
    if(id===2){
      await loc('.first-setup').waitFor()
      assert.equal(await p.locator('.first-route li').count(),5)
      await hit(p.locator('.first-setup .fl-main'))
      await p.waitForURL(/#\/lesson\/3$/)
    }
    data.navigation.push([id,to])
  }else data.warnings.push([id,'no route',to])
  attempted.add(id)
  console.log(item.position,id,item.steps||item.inputs,item.hints,item.title)
  save()
}
try{
  if(learner){
    await go('/register?next=%2Fcourses')
    await p.fill('.student-welcome input',learner)
    await click('.student-welcome .primary')
  }else await go('/courses')
  await loc('.sp-group').waitFor()
  for(const chapter of chapters){
    await go('/courses/'+chapter.id)
    await loc('.sp-row').waitFor()
    const rows=await p.locator('.sp-row').evaluateAll(a=>a.map(x=>+x.hash.split('/').at(-1)))
    assert.deepEqual(rows,chapter.ids)
    await click('.sp-row')
    for(const id of chapter.ids){
      try{await visit(id)}
      catch(e){
        data.errors.push([id,e.message.slice(0,320)])
        console.error(id,e.message.slice(0,200))
        if(data.errors.length>3)throw e
      }
    }
    await go('/courses/'+chapter.id)
    await p.reload()
    await loc('.sp-row').waitFor()
    const saved=await progress()
    data.chapters.push({chapter:chapter.id,lessons:saved.history.length,manual:saved.checked.length})
    save()
  }
  await go('/')
  await p.reload()
  await loc('.sp-stat').waitFor()
  data.stats=await p.locator('.sp-stat').allInnerTexts()
  const profile=await progress()
  data.missing=order.filter(i=>!attempted.has(i)||!profile.history.some(x=>x.id===i))
  console.log('After reload',data.stats,data.warnings,data.missing)
  assert.equal(profile.checked.length,0)
  assert.deepEqual(data.missing,[])
  assert.deepEqual(data.errors,[])
  if(!snapshot){
    assert.deepEqual(data.warnings,[])
    assert.equal(data.navigation.length,49)
    assert.equal(data.lessons.filter(t=>t.mode==='recall').length,29)
    assert.equal(data.lessons.filter(t=>t.keyboard).length,18)
    assert.ok(data.lessons.every(t=>t.wrongRejected&&t.saved&&(t.id<3||t.solutionMatches)))
  }
  assert.equal(profile.history.length,49)
}finally{save();await browser.close()}
