// Playwright on the rebuilt course, synthetic profile, all requests intercepted.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

const {chromium,webkit,firefox}=createRequire(import.meta.url)('playwright')
const engine={chromium,webkit,firefox}[process.env.CHAT_BROWSER||'chromium']
const original=readFileSync('index.html','utf8')
const host='http://127.0.0.1:49123'
const browser=await engine.launch(engine===chromium?{channel:'chrome',args:['--disable-background-networking']}:{})
try{
  for(const [width,link,demo] of [[320,false,true],[390,true,true],[1366,false,false]]){
    const ctx=await browser.newContext({viewport:{width,height:820},hasTouch:width<500,serviceWorkers:'block',reducedMotion:'reduce'})
    const page=await ctx.newPage(),errors=[]
    let inside=link,linked=false,progress=null,starts=0
    const enabled=original.replace('createAccountUI(P,account,{"accounts":false','createAccountUI(P,account,{"accounts":true,"emailLogin":true,"demoMail":'+demo)
    assert.notEqual(enabled,original)
    page.setDefaultTimeout(5000)
    page.on('pageerror',e=>errors.push(e.message))
    await ctx.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url()),at=req.method()+' '+url.pathname
      if(url.origin!==host)return r.abort()
      if(at==='GET /')return r.fulfill({contentType:'text/html; charset=utf-8',body:enabled})
      if(at==='GET /api/me')return r.fulfill({json:{in:inside,profile:'fixture',emailLinked:linked,version:progress?1:0}})
      if(at==='GET /api/consent')return r.fulfill({json:{version:'test',text:'Тестовая редакция',digest:'test-digest'}})
      if(at.startsWith('POST /api/email/')){
        if(link)assert.equal(req.headers()['x-profile'],'fixture')
        const data=req.postDataJSON()
        if(at.endsWith('/start')){
          starts++
          assert.deepEqual(data,{email:'learner@example.test',consent:'test',digest:'test-digest',remember:!link,link})
          return r.fulfill({json:{ok:true,demoCode:'023456'}})
        }
        if(data.code!=='023456')return r.fulfill({status:400,json:{error:'code'}})
        inside=true;linked=true
        return r.fulfill({json:{ok:true,linked:link}})
      }
      if(!inside||req.headers()['x-profile']!=='fixture')return r.abort()
      if(at==='PUT /api/progress')progress=req.postDataJSON().progress
      if(url.pathname==='/api/progress')return r.fulfill({json:{version:progress?1:0,progress,changed:1}})
      return r.abort()
    })
    await page.goto(host+(link?'/#/profile':'/#/account?next=/lesson/3'))
    if(link)await page.locator('summary').filter({hasText:'Вход по почте'}).click()
    if(!link)for(const route of ['consent','privacy']){
      await page.locator('.ac-page a[href^="#/'+route+'"]').click()
      const back=page.getByText('← Вход',{exact:true})
      await back.waitFor()
      const text=await page.locator('.ac-text').innerText()
      if(demo){
        assert.match(text,/example\.test/)
        assert.doesNotMatch(text,/передаётся почтовой службе|трёх лет|платёжного сервиса/)
      }
      await back.click()
      await page.locator('#ac-email').waitFor()
      assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('next'),'/lesson/3')
    }
    const email=page.locator('#ac-email'),code=page.locator('#ac-code')
    await email.fill('learner@example.test')
    if(!link){
      await email.press('Enter')
      await page.locator('#ac-miss').waitFor()
      assert.equal(starts,0)
      await page.locator('[name=remember]').check()
      await page.locator('a[href^="#/consent"]').press('Enter')
      await page.locator('dialog[open] .ac-text').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('dialog[open]').waitFor({state:'hidden'})
      assert.equal(await email.inputValue(),'learner@example.test')
      assert.equal(await page.locator('[name=remember]').isChecked(),true)
      assert.equal(await page.locator('.ac-agree input:not([name])').isChecked(),false)
    }
    await page.locator(link?'.ac-mail-consent':'.ac-agree input:not([name])').check()
    await email.press('Enter')
    await code.waitFor()
    if(!link)assert.ok(await page.locator('[name=remember]').isDisabled())
    if(demo)assert.match(await page.locator('.ac-mail output').innerText(),/023456/)
    else assert.equal(await page.locator('.ac-mail output').count(),0)
    assert.equal(await code.getAttribute('autocomplete'),'one-time-code')
    if(!link){
      await code.fill('12')
      const policy=page.locator('a[href^="#/privacy"]')
      await policy.press('Enter')
      const dialog=page.locator('dialog[open]')
      await dialog.getByText('← Вход',{exact:true}).click()
      await dialog.waitFor({state:'hidden'})
      assert.equal(await policy.evaluate(e=>document.activeElement===e),true)
      assert.equal(await code.inputValue(),'12')
      assert.equal(starts,1)
      assert.equal(await page.locator('.ac-agree input:not([name])').isChecked(),true)
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await code.fill('111111')
    await code.press('Enter')
    await page.locator('.ac-mail [role=alert]').waitFor()
    await code.fill('023456')
    await code.press('Enter')
    if(link)await page.getByText('Почта привязана.',{exact:false}).first().waitFor()
    else await page.locator('.sc[data-lesson="3"]').waitFor()
    assert.ok(linked)
    assert.equal(starts,1)
    assert.deepEqual(errors,[])
    console.log(width,link?'linked':'signed in')
    await ctx.close()
  }
}finally{await browser.close()}
