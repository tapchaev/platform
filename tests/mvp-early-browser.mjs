import assert from 'node:assert/strict'
import {trialBrowser} from './mvp-trial-harness.mjs'

await trialBrowser(async({open,site,engine})=>{
  for(const action of ['submit','change','leave']){
    const home=await open(320,568)
    const gate=Promise.withResolvers()
    let documents=0
    home.on('request',req=>{if(req.isNavigationRequest())documents++})
    await home.route('**/assets/landing-*.js*',async r=>{
      await gate.promise
      await r.fallback().catch(()=>{})
    })
    await home.goto(site+'/',{waitUntil:'commit'})
    const input=home.locator('#start-cmd')
    await input.waitFor()
    await home.waitForFunction(()=>window.coursePrice?.get)
    const text='mv IMG_202607* 07'
    try{
      await input.fill(text)
      await input.press('Enter',{noWaitAfter:true})
      if(action==='change')await input.fill(text+'/')
      if(action==='leave')await home.evaluate(()=>{location.hash='#/lesson/3'})
    }finally{gate.resolve()}
    if(action==='leave'){
      await home.locator('#sc-in').waitFor()
      await home.goto(site+'/#start')
    }
    const result=home.locator('.start-task .start-go')
    if(action==='submit'){
      await result.waitFor({timeout:3000})
      assert.match(await home.locator('.start-task').innerText(),/41 снимок/)
    }else{
      await home.locator('#start-table .bed>*').first().waitFor()
      assert.equal(await result.count(),0)
      assert.equal(await input.inputValue(),text+(action==='change'?'/':''))
      await input.press('Enter')
      await result.waitFor()
    }
    assert.equal(documents,1)
    await home.context().close()
    console.log(engine,'input before landing',action,'OK')
  }
  const course=await open(390,844)
  const gate=Promise.withResolvers()
  await course.clock.install()
  await course.route('**/assets/course-*.js*',async r=>{
    await gate.promise
    await r.fallback().catch(()=>{})
  })
  try{
    await course.goto(site+'/#map')
    await course.locator('#school .tree img[src]').first().waitFor()
    await course.evaluate(()=>{location.hash='#/lesson/3'})
    await course.locator('script[type=module][src*="assets/course-"]').waitFor({state:'attached'})
    await course.clock.fastForward(31001)
    await course.locator('#web-retry').waitFor({timeout:2500})
    assert.equal(await course.locator('#web-retry').count(),1)
  }finally{gate.resolve()}
  await course.locator('#sc-in').waitFor()
  assert.equal(await course.locator('#web-retry').count(),0)
  await course.context().close()
  console.log(engine,'stalled course fallback and late recovery OK')
})
