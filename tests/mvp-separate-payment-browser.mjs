// Two navigation origins in a single tab. The reserved .test host is answered
// entirely by Playwright. No customer-facing approval endpoint or external I/O.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {dirname,join} from 'node:path'
import {readFileSync} from 'node:fs'
import {createFixture} from '../server/account-fixture.mjs'
import {startCourseStand} from '../server/course-stand.mjs'
import {buildTrial,previewMvp} from '../tools/mvp-preview.mjs'
import {readPair} from '../tools/mvp-edition.mjs'
import {assess} from '../tools/mvp-readiness.mjs'
import {courseOpens} from '../school/trial-offer.mjs'

const engines=createRequire(import.meta.url)('playwright')
const {CHAT_BROWSER:engine='chromium',MVP_SEPARATE_FREE_WEB:free,MVP_SEPARATE_FULL_WEB:full}=process.env
assert.ok(['chromium','firefox','webkit'].includes(engine)&&!!free===!!full)
const pair=free?{free,full}:buildTrial({rehearsal:true})
const host='https://bank.example.test'
const button=(root,name)=>root.getByRole('button',{name,exact:true})
let app,browser
try{
  const {manifest:expected,guest,paid}=readPair(pair),root=dirname(dirname(pair.free))
  for(const [web,edition] of [[pair.free,guest],[pair.full,paid]]){
    assert.equal(edition.rehearsal,true)
    const scripts=JSON.parse(readFileSync(join(web,'.generated.json'))).filter(name=>name.endsWith('.js'))
    const bank=scripts.filter(name=>{
      const source=readFileSync(join(web,'assets',name),'utf8')
      assert.ok(!source.includes('order/simulate'),'Inline bank in separate build '+name)
      return source.includes('_test/bank')
    })
    assert.deepEqual(bank,[scripts.find(name=>name.startsWith('views-'))||edition.course.slice(7)])
  }
  await assert.rejects(previewMvp({editions:pair}),/Separate bank/)
  const admission=assess(root)
  assert.ok(!admission.localReady&&!admission.paidReady)
  assert.deepEqual(admission.issues.map(x=>x.code),['pair'])
  assert.equal(admission.evidence,null)
  let time=courseOpens-120000,payment,back,otp,authorization
  const now=()=>time,fixture=createFixture(now)
  async function bank(path,options){
    const reply=await fixture.fetch(path,options)
    if(path==='/v3/payments'&&options.method==='POST'){
      const input=JSON.parse(options.body)
      assert.equal(input.capture,true)
      assert.ok(!input.payment_method_data)
      back=input.confirmation.return_url
      payment=(await reply.clone().json()).id
    }
    return reply
  }
  function deliver(to,code){
    assert.equal(to,'waiting@example.test')
    otp=code
  }
  function identity(path,{body}){
    if(path==='/token'){
      assert.equal(body.get('code'),'separate')
      return Response.json({access_token:'local'})
    }
    assert.equal(path,'/info?format=json')
    return Response.json({client_id:authorization.get('client_id'),psuid:'other-profile'})
  }
  app=await startCourseStand({root,expected,now,bank,deliver,identity})
  const {site}=app
  browser=await engines[engine].launch(engine==='chromium'?{channel:'chrome',args:['--disable-background-networking']}:{})
  const errors=[],transitions=[],visits=[]
  async function client(width){
    const ctx=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block',reducedMotion:'reduce'})
    const html=(route,body)=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'+body})
    await ctx.route('**/*',async route=>{
      const req=route.request()
      const url=new URL(req.url())
      if(url.origin===site){
        if(url.pathname==='/api/order/simulate')errors.push('Client tried to confirm')
        if(url.pathname.startsWith('/_test/bank/')){
          if(!payment||url.pathname!=='/_test/bank/'+payment||url.search||back!==site+'/#/order?return=1')
            return route.abort()
          transitions.push(url.pathname.slice('/_test/bank/'.length))
          return route.fulfill({contentType:'text/html',headers:{'Referrer-Policy':'same-origin'},
            body:'<!doctype html><script>location.replace("'+host+'/confirm")</script>'})
        }
        if(url.pathname==='/authorize')return html(route,'Тестовый вход')
        return route.continue()
      }
      if(url.href===host+'/confirm'&&back===site+'/#/order?return=1'){
        const headers=await req.allHeaders()
        if(headers.cookie||headers.authorization||headers['x-profile']||headers.referer)errors.push('Profile data at bank')
        if(transitions.length!==visits.length+1)errors.push('Unpaired bank visit')
        visits.push(transitions.at(-1))
        return html(route,'<p>Проверка перехода к оплате</p><a href="'+back+'">К заказу</a>')
      }
      errors.push('Outside '+url.host)
      return route.abort()
    })
    const page=await ctx.newPage()
    page.setDefaultTimeout(7500)
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('response',r=>{if(r.status()>=500)errors.push([r.status(),new URL(r.url()).pathname])})
    return page
  }
  const p=await client(375),sheet=p.locator('.ob-sheet')
  await p.goto(site+'/#/order?next=/lesson/11')
  await p.getByRole('link',{name:'Войти и продолжить'}).click()
  const form=p.locator('.ac-mail')
  await p.locator('.ac-agree input:not([name])').check()
  await form.locator('#ac-email').fill('waiting@example.test')
  const delivery=p.waitForResponse(site+'/api/email/start')
  await button(form,'Получить код').click()
  await form.locator('#ac-code').waitFor()
  assert.match(otp,/^\d{6}$/)
  assert.ok(!Object.hasOwn(await (await delivery).json(),'demoCode'))
  assert.ok(!(await form.innerText()).includes(otp))
  assert.equal(await form.locator('output').count(),0)
  await form.locator('#ac-code').fill(otp)
  await button(form,'Войти по коду').click()
  await sheet.getByRole('checkbox').check()
  await sheet.locator('form button').press('Enter')
  await p.waitForURL(host+'/confirm')
  assert.equal(fixture.counts.created,1)
  await p.getByRole('link',{name:'К заказу'}).press('Enter')
  await button(sheet,'Продолжить оплату').waitFor()
  assert.equal((await p.request.get(site+'/full/')).status(),403)
  await button(sheet,'Продолжить оплату').click()
  await p.waitForURL(host+'/confirm')
  assert.deepEqual(visits,[payment,payment])
  assert.deepEqual(transitions,visits)
  assert.equal(fixture.counts.created,1)
  assert.ok(fixture.decide(payment,true,'sbp'))
  await p.getByRole('link',{name:'К заказу'}).click()
  await sheet.getByText('Оплачено',{exact:true}).waitFor()
  assert.match(await sheet.innerText(),/СБП/)
  assert.equal((await p.request.get(site+'/full/')).status(),403)
  time=courseOpens
  await button(sheet,'Проверить статус').click()
  await button(sheet,'Вернуться к уроку').click()
  await p.waitForURL(site+'/full/#/lesson/11')
  await p.locator('#sc-in').waitFor()
  assert.equal((await p.request.get(site+'/full/')).status(),200)

  const q=await client(1280)
  await q.goto(site+'/#/account?next=/order')
  await q.locator('.ac-agree input:not([name])').check()
  const prompt=q.waitForRequest(r=>new URL(r.url()).pathname==='/authorize')
  const promptPage=q.waitForEvent('framenavigated',frame=>frame===q.mainFrame())
  await q.locator('.ac-yandex').click()
  await promptPage
  await q.waitForLoadState('domcontentloaded')
  const destination=new URL((await prompt).url())
  assert.equal(destination.origin,site)
  authorization=destination.searchParams
  assert.ok(authorization.get('state'))
  await q.goto(site+'/api/login/done?code=separate&state='+encodeURIComponent(authorization.get('state')))
  await q.locator('.ob-sheet form').waitFor()
  assert.equal((await q.request.get(site+'/full/')).status(),403)
  assert.equal(fixture.counts.captured,1)
  assert.deepEqual(errors,[])
  console.log(engine,'Отдельный код, другой сайт банка, 2 перехода, 1 платёж СБП, возврат к уроку №5, отдельный Яндекс ID')
}finally{
  await browser?.close()
  await app?.close()
  pair.clean?.()
}
