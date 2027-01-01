// Optional companion to mvp-rollback.mjs, with the same four *_WEB paths.
// One disposable profile, one origin, one lesson, no outside requests.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {hash,readPair} from '../tools/mvp-edition.mjs'
import {openRehearsal} from '../tools/mvp-observe.mjs'
import {mailLogin} from './mvp-trial-harness.mjs'
import {act,checks,models,title,type} from './preview.mjs'

function release(prefix){
  const free=process.env[prefix+'FREE_WEB'],full=process.env[prefix+'FULL_WEB']
  assert.ok(free&&full,'Provide both '+prefix+'FREE_WEB and '+prefix+'FULL_WEB')
  return {free,full,...readPair({free,full})}
}

test('OPS-02 · в одном профиле сохраняются шаг, ответ и заказ после замены и отката',async t=>{
  const before=release('MVP_PREVIOUS_'),after=release('MVP_')
  // The same offline edition can be split into different web bundles.
  for(const name of ['guest','paid'])assert.notEqual(before[name].index,after[name].index,'Expected two releases')
  const engine=process.env.CHAT_BROWSER||'chromium'
  assert.ok(['chromium','firefox','webkit'].includes(engine))
  const app=await openRehearsal(before,{opens:Date.now()-1})
  t.after(()=>app.close())
  const browser=await createRequire(import.meta.url)('playwright')[engine].launch(
    engine==='chromium'?{channel:'chrome',args:['--disable-background-networking']}:{})
  t.after(()=>browser.close())
  const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'})
  const site=app.site,errors=[]
  page.setDefaultTimeout(12000)
  await page.context().route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===site||['data:','blob:'].includes(url.protocol))return route.continue()
    errors.push('external request')
    return route.abort()
  })
  page.on('pageerror',error=>errors.push(error.message))
  let documentResponse,courseResponse
  page.on('response',response=>{
    if(response.status()>=500)errors.push(response.status())
    if(response.request().isNavigationRequest()&&response.frame()===page.mainFrame()){
      documentResponse=response
      courseResponse=undefined
    }
    if(/\/assets\/course-[a-f0-9]{20}\.js$/.test(response.url()))courseResponse=response
  })
  const sheet=page.locator('.ob-sheet'),button=name=>page.getByRole('button',{name,exact:true})
  const order=site+'/#/order?next=/lesson/11',lesson=site+'/full/#/lesson/11'
  const {steps}=models[11]
  async function edition(pair,kind){
    const expected=kind==='free'?pair.guest:pair.paid
    const base=site+(kind==='free'?'/':'/full/')
    assert.equal(await page.locator('meta[name=course-edition]').getAttribute('content'),expected.id)
    assert.equal(documentResponse?.status(),200)
    assert.equal(hash(await documentResponse.body()),expected.index,'Loaded '+kind+' HTML')
    assert.equal(await page.locator('script[type="module"][src*="/course-"]').getAttribute('src'),expected.course)
    assert.equal(courseResponse?.url(),base+expected.course)
    assert.equal(courseResponse.status(),200)
    assert.equal(hash(await courseResponse.body()),pair.manifest.sha256[kind+'/web/'+expected.course],'Loaded '+kind+' module')
  }
  const number=async()=>(await sheet.locator('.ob-number').innerText()).match(/[a-f0-9-]{36}/)?.[0]
  await page.goto(site+'/#/account?next=/order')
  await mailLogin(page,'rollback')
  await sheet.locator('form input').check()
  await sheet.locator('form button').click()
  await button('Подтвердить оплату').click()
  await sheet.getByText(/^Курс доступен(?: до .+ по Москве)?\.$/).waitFor()
  const id=await number()
  assert.ok(id)

  async function resume(pair){
    await page.goto(order)
    await sheet.getByText(/^Курс доступен(?: до .+ по Москве)?\.$/).waitFor()
    await edition(pair,'free')
    await sheet.getByText('Оплачено',{exact:true}).waitFor()
    assert.equal(await number(),id)
    await button('Вернуться к уроку').click()
    await page.waitForURL(lesson)
    await page.locator('.sc[data-lesson="11"]').waitFor()
    await edition(pair,'full')
  }
  const bookmark=progress=>JSON.parse(progress).data['cyborg.linux.path.v1']?.steps?.[11]
  async function advance(n){
    // Sync runs on an interval. Wait for this step, not the initial empty PUT.
    const [saved]=await Promise.all([
      page.waitForResponse(r=>r.url()===site+'/api/progress'&&r.request().method()==='PUT'&&
        bookmark(r.request().postDataJSON().progress)===500+n),
      act(page,steps[n-1])
    ])
    await title(page,steps[n].name)
    assert.ok(saved.ok())
    assert.equal(bookmark((await saved.json()).progress),500+n)
  }
  async function checkStep(pair,n){
    await title(page,steps[n].name)
    await edition(pair,'full')
    assert.equal(await page.locator('.sc-road').getAttribute('aria-label'),'Шаг '+(n+1)+' из '+steps.length)
    assert.deepEqual(await page.locator('.sc-line b').allTextContents(),steps.slice(0,n).map(step=>step.cmd))
    const result=await page.request.get(site+'/api/progress',{maxRedirects:0})
    assert.equal(bookmark((await result.json()).progress),500+n)
  }
  await resume(before)
  for(const [pair,n] of [[after,1],[before,2]]){
    await advance(n)
    app.switchTo(pair)
    await page.reload()
    await checkStep(pair,n)
    await resume(pair)
    await checkStep(pair,n)
  }
  // The self-check remembers a correct first answer only in this tab.
  await button('Сразу к самопроверке').click()
  await title(page,'Самопроверка · 1 из 2')
  await type(page,checks(11)[0].command,'#sc-check')
  await title(page,'Самопроверка · 2 из 2')
  for(const pair of [after,before]){
    app.switchTo(pair)
    await page.reload()
    await title(page,'Самопроверка · 2 из 2')
    await edition(pair,'full')
  }
  await page.goto(order)
  await button('Запросить возврат').click()
  await button('Подтвердить учебный возврат').click()
  const refunded=sheet.getByText('Учебный возврат подтверждён',{exact:true})
  await refunded.waitFor()
  for(const pair of [after,before]){
    app.switchTo(pair)
    await page.goto(lesson)
    await page.waitForURL(site+'/#/order')
    await refunded.waitFor()
    await edition(pair,'free')
    assert.equal(await number(),id)
    assert.equal(await page.locator('.sc[data-lesson="11"]').count(),0)
    const asset=Object.keys(pair.manifest.sha256).find(path=>/^full\/web\/assets\/lesson-11-.*\.json$/.test(path))
    for(const url of ['/full/','/'+asset.replace('/web/','/')]){
      assert.equal((await page.request.get(site+url,{maxRedirects:0})).status(),403)
    }
  }
  assert.deepEqual(errors,[])
  const indexes=pair=>({free:pair.guest.index,full:pair.paid.index})
  t.diagnostic(JSON.stringify({engine,version:browser.version(),previous:before.manifest.editions,current:after.manifest.editions,
    previousHTML:indexes(before),currentHTML:indexes(after)}))
})
