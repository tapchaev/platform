// PERF-01 · Disposable Chromium contexts. The harness limits requests to the
// loopback fixture. Its private, no-store route also governs every return.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {trialBrowser,mailLogin} from './mvp-trial-harness.mjs'
import {ids,intro,models,type} from './preview.mjs'

const output=process.env.MVP_PERF_OUTPUT
const rounds=Number(process.env.MVP_PERF_ROUNDS||1)
assert.ok(Number.isInteger(rounds)&&rounds>0)
const profiles=[
  {width:1360,height:900,kbps:0,latency:0,cpu:1},
  {width:390,height:844,kbps:1638.4,latency:150,cpu:4}
]
const report=[]

function lessons(directory){
  const files=JSON.parse(readFileSync(join(directory,'.generated.json'),'utf8'))
  return files.filter(file=>/^lesson-\d+-.+\.json$/.test(file)).map(file=>{
    const id=Number(file.split('-')[1])
    const {dialogue}=JSON.parse(readFileSync(join(directory,'assets',file),'utf8'))
    return {id,number:ids.indexOf(id)+1,turns:dialogue.length,file}
  }).sort((a,b)=>b.turns-a.turns)
}

async function paidCookies(open,site,jump){
  const p=await open()
  try{
    await p.goto(site+'/#/account?next=/order')
    await mailLogin(p,'fixture')
    await p.locator('.ob-sheet form input').check()
    await p.locator('.ob-sheet form button').click()
    await p.getByRole('button',{name:'Подтвердить оплату',exact:true}).click()
    await p.getByText('Оплачено',{exact:true}).waitFor()
    jump(61000)
    return await p.context().cookies()
  }finally{await p.context().close()}
}

async function measureNetwork(p,{kbps,latency,cpu}){
  const bad=[]
  p.on('response',r=>{if(r.status()>=400)bad.push([new URL(r.url()).pathname,r.status()])})
  p.on('requestfailed',r=>{
    if(r.resourceType()==='font')bad.push([new URL(r.url()).pathname,r.failure()?.errorText])
  })
  p.setDefaultTimeout(75000)
  const session=await p.context().newCDPSession(p)
  await session.send('Network.enable')
  await session.send('Network.setCacheDisabled',{cacheDisabled:true})
  const throughput=kbps*1000/8
  if(kbps)await session.send('Network.emulateNetworkConditions',{
    offline:false,latency,downloadThroughput:throughput,uploadThroughput:throughput
  })
  await session.send('Emulation.setCPUThrottlingRate',{rate:cpu})
  await p.addInitScript(()=>{
    performance.setResourceTimingBufferSize(500)
    const metrics=window.courseMetrics={lcp:0,cls:0,longestTask:0}
    let first=-Infinity,last=-Infinity,shift=0
    const watch=(type,record)=>new PerformanceObserver(list=>list.getEntries().forEach(record)).observe({type,buffered:true})
    watch('largest-contentful-paint',e=>{metrics.lcp=Math.round(e.startTime)})
    watch('longtask',e=>{metrics.longestTask=Math.max(metrics.longestTask,Math.round(e.duration))})
    watch('layout-shift',e=>{
      if(e.hadRecentInput)return
      if(e.startTime-last>=1000||e.startTime-first>=5000){first=e.startTime;shift=0}
      last=e.startTime
      shift+=e.value
      metrics.cls=Math.max(metrics.cls,shift)
    })
  })
  return bad
}

// Count only the current document. A hash transition is not a new LCP.
async function documentStats(p,ready){
  await p.waitForLoadState('load')
  await p.waitForFunction(()=>window.courseMetrics.lcp>0)
  await p.waitForTimeout(1000)
  const data=await p.evaluate(()=>{
    const nav=performance.getEntriesByType('navigation')[0]
    const assets=[nav,...performance.getEntriesByType('resource')].map(e=>({
      path:new URL(e.name).pathname,bytes:e.transferSize,body:e.encodedBodySize,decoded:e.decodedBodySize
    }))
    return {...window.courseMetrics,cls:+window.courseMetrics.cls.toFixed(5),
      ttfb:Math.round(nav.responseStart),fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
      bytes:assets.reduce((total,x)=>total+x.bytes,0),assets}
  })
  assert.ok(data.assets[0].body>0&&data.fcp>0)
  return {ready,...data}
}

// Measure a real Enter key, then wait for the intended DOM change and one
// following frame. This interval is an interaction probe, not field INP.
async function respond(p,control,selector,text){
  await control.focus()
  await p.evaluate(({selector,text})=>{
    window.probeMs=null
    document.addEventListener('keydown',e=>{
      if(e.key!=='Enter')return
      function rendered(){
        const node=document.querySelector(selector)
        if(!node||(text&&node.textContent!==text))return requestAnimationFrame(rendered)
        requestAnimationFrame(()=>{window.probeMs=Math.round(performance.now()-e.timeStamp)})
      }
      requestAnimationFrame(rendered)
    },{once:true,capture:true})
  },{selector,text})
  await control.press('Enter')
  await p.waitForFunction(()=>window.probeMs!==null)
  return await p.evaluate(()=>window.probeMs)
}

function checkLessonAssets(assets,file){
  assert.ok(assets.some(x=>x.path.endsWith('/'+file)&&x.body>0))
  assert.ok(!assets.some(x=>x.path.includes('/tree-')))
  for(const stem of ['school','course']){
    const scripts=assets.filter(x=>x.path.includes('/'+stem+'-')&&x.path.endsWith('.js'))
    assert.equal(scripts.length,1,stem+' on lesson entry')
    assert.ok(scripts[0].body>0&&scripts[0].body<scripts[0].decoded,stem+' not compressed')
  }
}

// Measure the first step before run() can save an answer. Carry only the
// fixture's session cookie into the full edition. No scrolling or typing.
async function directEntry(open,cookies,base,profile,{id,number,file}){
  const p=await open(profile.width,profile.height)
  try{
    if(cookies)await p.context().addCookies(cookies)
    const bad=await measureNetwork(p,profile)
    await p.addInitScript(()=>{
      // This timestamp shares the navigation clock with LCP. Never substitute
      // DOM attachment for a usable input if a menu covers it or it is offscreen.
      window.firstFieldMs=null
      requestAnimationFrame(function probe(){
        const field=document.getElementById('sc-in')
        if(field&&!field.matches(':disabled,[readonly]')&&
          field.checkVisibility({opacityProperty:true,visibilityProperty:true})){
          const {x,y,width,height}=field.getBoundingClientRect()
          if(width&&height&&document.elementFromPoint(x+width/2,y+height/2)===field){
            window.firstFieldMs=Math.round(performance.now())
            return
          }
        }
        requestAnimationFrame(probe)
      })
    })
    const start=performance.now()
    const response=await p.goto(base+'#/lesson/'+id,{waitUntil:'domcontentloaded'})
    assert.equal(response.status(),200)
    assert.match(response.headers()['cache-control'],/no-store/)
    const field=p.locator('#sc-in')
    await field.waitFor()
    assert.ok(await field.isEditable())
    assert.equal(await p.locator('.sc-guide h2').innerText(),models[id].steps[0].name)
    await p.evaluate(()=>document.fonts.ready)
    const stats=await documentStats(p,Math.round(performance.now()-start))
    checkLessonAssets(stats.assets,file)
    assert.deepEqual(bad,[])
    const fieldMs=await p.evaluate(()=>window.firstFieldMs)
    return {id,number,fieldMs,...stats}
  }finally{await p.context().close()}
}

async function run(p,base,profile,lesson){
  const bad=await measureNetwork(p,profile)
  const elapsed=start=>Math.round(performance.now()-start)
  const {id,number,turns,file}=lesson
  const [first,second]=models[id].steps
  const field=p.locator('#sc-in')
  const heading=p.locator('.sc-guide h2')
  let start=performance.now()
  const main=await p.goto(base,{waitUntil:'domcontentloaded'})
  assert.equal(main.status(),200)
  await p.locator('#school #start-cmd').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  if(await p.locator('a.trial-lead').count())await p.waitForFunction(()=>window.coursePrice?.get()?.price)
  const home=await documentStats(p,elapsed(start))
  assert.ok(!home.assets.some(a=>a.path!=='/course-price.json'&&/\/(course-|lesson-|tree-|art-)/.test(a.path)),'Unexpected eager content')
  // Keep the existing web-browser.mjs transfer budgets. The local timing
  // samples below are diagnostics, never a pass/fail deadline.
  const budget=profile.width===390?250000:650000
  assert.ok(home.bytes<budget,'First screen '+home.bytes+' B, budget '+budget+' B')
  const navStart=await p.evaluate(()=>performance.now())
  start=performance.now()
  await p.goto(base+'#/lesson/'+id)
  await field.waitFor()
  assert.equal(await heading.innerText(),first.name)
  const openMs=elapsed(start)
  const resources=await p.evaluate(t=>performance.getEntriesByType('resource').filter(e=>e.startTime>=t)
    .map(e=>({path:new URL(e.name).pathname,bytes:e.transferSize})),navStart)
  assert.equal(resources.filter(a=>/\/assets\/course-[0-9a-f]{20}\.js$/.test(a.path)).length,1)
  assert.deepEqual(resources.filter(a=>a.path.endsWith('.json')).map(a=>a.path.split('/').at(-1)),[file])
  const openBytes=resources.reduce((n,r)=>n+r.bytes,0)

  await field.fill(first.cmd)
  const enterMs=await respond(p,field,'.sc-guide h2',second.name)
  assert.equal(await heading.innerText(),second.name)
  await p.locator('.sc-reference > summary').click()
  const archive=p.locator('.sc-archive')
  const archiveMs=await respond(p,archive.locator('summary'),'.sc-archive section[data-who]:last-child')
  const entries=archive.locator('section[data-who]')
  assert.equal(await entries.count(),turns)
  await entries.last().scrollIntoViewIfNeeded()
  assert.ok((await entries.last().innerText()).trim().length>0)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await p.locator('.sc-reference button.sc-hint').click()
  assert.ok(await field.evaluate(e=>document.activeElement===e))

  start=performance.now()
  const response=await p.reload({waitUntil:'domcontentloaded'})
  assert.equal(response.status(),200)
  assert.match(response.headers()['cache-control'],/no-store/)
  await field.waitFor()
  await p.evaluate(()=>document.fonts.ready)
  const returning=await documentStats(p,elapsed(start))
  assert.equal(await heading.innerText(),second.name)
  checkLessonAssets(returning.assets,file)

  // Finish lesson 1 using the same keystrokes as the normal course tests.
  // Its illustration is a CSS background. Do not fetch a second copy.
  await p.goto(base+'#/lesson/1')
  for(const cmd of intro[1])await type(p,cmd,'#fl-in')
  const scene=p.locator('.tf-place')
  await scene.waitFor()
  const picture=await scene.evaluate(el=>getComputedStyle(el,'::before').backgroundImage.match(/url\("([^"]+)"\)/)?.[1])
  assert.ok(picture?.startsWith(base+'assets/art-'))
  await p.waitForFunction(url=>performance.getEntriesByName(url).some(e=>e.encodedBodySize>0),picture)
  await p.goto(base+'#map')
  const tree=p.locator('#school .tree img[src]').first()
  await tree.waitFor()
  const source=await tree.evaluate(async e=>{await e.decode();return e.currentSrc})
  assert.ok(source.startsWith(base+'assets/tree-'))
  assert.equal(source.includes('/tree-mobile-'),profile.width===390)
  const media=await p.evaluate(urls=>urls.map(url=>{
    const e=performance.getEntriesByName(url).find(e=>e.encodedBodySize>0)
    return {file:new URL(url).pathname,body:e.encodedBodySize,ms:Math.round(e.duration)}
  }),[picture,source])
  assert.deepEqual(bad,[])
  return {home,lesson:{id,number,turns,openMs,openBytes,enterMs,archiveMs},returning,media}
}

for(let round=1;round<=rounds;round++)for(const profile of profiles){
  await trialBrowser(async({open,site,jump,files,engine})=>{
    assert.equal(engine,'chromium','CDP needs Chromium')
    const cookies=await paidCookies(open,site,jump)
    for(const edition of ['free','full']){
      const full=edition==='full',base=site+(full?'/full/':'/')
      const available=lessons(files[edition])
      const target=available.find(x=>x.number===(full?47:3))
      assert.ok(target,'Missing direct lesson for '+edition)
      const direct=await directEntry(open,full?cookies:null,base,profile,target)
      const p=await open(profile.width,profile.height)
      try{
        if(full)await p.context().addCookies(cookies)
        const data=await run(p,base,profile,available[0])
        const build=await p.locator('meta[name=course-edition]').getAttribute('content')
        report.push({round,edition,build,browser:p.context().browser().version(),...profile,...data,direct})
        if(output)writeFileSync(output,JSON.stringify(report,null,2)+'\n')
        console.log(round,edition,profile.width,'direct',direct.number,direct.bytes,'B',direct.lcp,'ms LCP · field',
          direct.fieldMs===null?'not visible':direct.fieldMs+' ms',direct.cls,'CLS')
        const {home,lesson,returning}=data
        console.log(round,edition,profile.width,'home',home.bytes,'B',home.lcp,'ms · lesson',lesson.number,lesson.openMs,'ms · enter',lesson.enterMs,'ms ·',lesson.turns,'turns',lesson.archiveMs,'ms · reload',returning.lcp,'ms',returning.cls,'CLS')
      }finally{await p.context().close()}
    }
  })
}
