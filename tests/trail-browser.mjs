// Test the dashboard against a fresh browser profile, without touching a learner's history.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {chapters} from '../school/path.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const home=(process.argv[2]||'http://127.0.0.1:58618/')+'#/'
const ids=chapters.flatMap(ch=>ch.ids)
const errors=[]
try{
  const p=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'no-preference'})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  const trail=p.locator('.sp-stat .ed-trail')
  const history=()=>p.evaluate(()=>localStorage.getItem('cyborg.linux.path.v1'))
  const inspect=async count=>{
    await p.locator('.ed-trail[data-lessons="'+count+'"]').waitFor()
    const info=await trail.evaluate(async el=>{
      const art=el.querySelector('.ed-land')
      await Promise.all(art.getAnimations().map(anim=>anim.finished))
      const src=getComputedStyle(art).backgroundImage
      const image=new Image()
      image.src=src.slice(5,-2)
      await image.decode()
      await document.fonts.ready
      const frame=el.getBoundingClientRect()
      const photo=art.getBoundingClientRect()
      const panel=el.closest('.sp-stat').getBoundingClientRect()
      const ability=el.querySelector('.ed-ability')
      const box=ability.getBoundingClientRect()
      const label=el.querySelector('.ed-place')
      const title=el.closest('.sp-stat').querySelector('h2').getBoundingClientRect().bottom
      // The hiker is painted in each asset, roughly 2/3 of the way across.
      const x=photo.left+.674*photo.width
      const scene=Number(el.dataset.scene)
      return {scene,src:image.src.slice(-64),place:label.innerText,
        skill:ability.querySelector('strong').innerText,
        focus:parseFloat(art.style.left),
        inside:x>box.right&&x<frame.right&&photo.top+.49*photo.height>=frame.top
          &&photo.top+.83*photo.height<=frame.bottom,
        fits:Math.abs(frame.width-panel.width)<=3&&document.documentElement.scrollWidth<=innerWidth+1
          &&box.top>=title&&box.bottom<=label.getBoundingClientRect().top&&ability.scrollWidth<=ability.clientWidth+1}
    })
    assert.ok(info.fits&&info.inside,'Trail dimensions at '+count+': '+JSON.stringify(info))
    assert.ok(info.skill.length>6)
    return info
  }
  await p.goto(home)
  const start=await inspect(0)
  assert.equal(start.place,'Подножие')
  await p.locator('.sp-hero .sp-cta').click()
  const run=async value=>{await p.fill('#fl-in',value);await p.press('#fl-in','Enter')}
  await run('oops')
  await p.locator('.fl-nav a[href="#/"]').click()
  assert.deepEqual(await inspect(0),start)
  await p.locator('.sp-hero .sp-cta').click()
  for(const cmd of ['hostname','whoami','pwd','hostname'])await run(cmd)
  await p.locator('.fl-actions a').first().waitFor()
  await p.locator('.fl-nav a[href="#/"]').click()
  await trail.waitFor()
  assert.ok(await trail.locator('.ed-land').evaluate(el=>el.getAnimations().length>0))
  const first=await inspect(1)
  assert.ok(first.focus>start.focus)
  assert.match(first.skill,/сервер и пользователя/)
  const before=await history()
  await trail.click()
  const map=p.locator('.ridge-overlay')
  await map.locator('#land[data-scene="1"]').waitFor()
  assert.equal(await map.locator('#place').innerText(),first.place)
  assert.equal(await map.locator('.tracker,.radar,.man').count(),0)
  await map.locator('nav button').last().click()
  await map.locator('#land[data-scene="15"]').waitFor()
  await map.locator('#exit').click()
  assert.equal(await history(),before)
  assert.deepEqual(await inspect(1),first)
  await p.reload()
  assert.deepEqual(await inspect(1),first)
  console.log('Mistake, first graded lesson, landscape transition, map preview and reload OK')

  await p.emulateMedia({reducedMotion:'reduce'})
  let previous=start
  const scenes=new Set([start.src]), skills=new Set()
  const stops=new Set([start.place])
  for(let n=1;n<=ids.length;n++){
    await p.evaluate(list=>{
      const history=list.map(id=>({id,time:Date.now()}))
      localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history,last:list.at(-1)}))
    },ids.slice(0,n))
    await p.reload()
    await trail.waitFor()
    assert.equal(await trail.locator('.ed-land').evaluate(el=>el.getAnimations().length),0)
    const current=await inspect(n)
    if(current.scene===previous.scene)assert.ok(current.focus>previous.focus,'No movement at '+n)
    else assert.equal(current.scene,previous.scene+1)
    assert.equal(current.place==='Вершина',n===ids.length)
    previous=current
    stops.add(current.place)
    scenes.add(current.src)
    skills.add(current.skill)
  }
  assert.equal(skills.size,ids.length)
  assert.equal(scenes.size,chapters.length)
  assert.equal(stops.size,chapters.length)
  for(const width of [320,375,720,999,1000,1440]){
    await p.setViewportSize({width,height:800})
    await p.locator((width<1000?'div':'button')+'.ed-trail').waitFor()
    assert.deepEqual(await inspect(ids.length),previous)
  }
  // A student can finish a later lesson first. Show its skill without skipping ahead.
  await p.evaluate(()=>{
    localStorage.removeItem('cyborg.linux.first.v1')
    localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:[{id:20,time:Date.now()}]}))
  })
  await p.reload()
  const skipped=await inspect(1)
  assert.equal(skipped.focus,first.focus)
  assert.equal(skipped.place,start.place)
  assert.match(skipped.skill,/Nginx/)
  assert.deepEqual(errors,[])
  console.log('50 positions, 15 decoded scenes, 49 skills, out-of-order credit, summit at 49 only and responsive layouts OK')
}finally{await browser.close()}
