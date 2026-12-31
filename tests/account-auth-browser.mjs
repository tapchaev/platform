// Run from the repository root. Only in-memory responses, disposable browser contexts.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

const {chromium,webkit,firefox}=createRequire(import.meta.url)('playwright')
const engine={chromium,webkit,firefox}[process.env.CHAT_BROWSER||'chromium']
const original=readFileSync('index.html','utf8')
const enabled=original.replace('createAccountUI(P,account,{"accounts":false','createAccountUI(P,account,{"accounts":true')
assert.ok(enabled!==original)
const host='http://127.0.0.1:49123',key='cyborg.linux.path.v1'
const browser=await engine.launch(engine===chromium?{channel:'chrome',args:['--disable-background-networking']}:{})
try{
  for(const [width,accept] of [[1366,true],[320,false],[390,true]]){
    const ctx=await browser.newContext({viewport:{width,height:820},hasTouch:width<500,serviceWorkers:'block',reducedMotion:'reduce'})
    const page=await ctx.newPage(),errors=[]
    let inside=false,progress=null,writes=0,logout=''
    page.setDefaultTimeout(7000)
    page.on('pageerror',e=>errors.push(e.message))
    await ctx.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url()),at=req.method()+' '+url.pathname
      if(url.origin!==host)return r.abort()
      if(at==='GET /')return r.fulfill({contentType:'text/html; charset=utf-8',body:enabled})
      if(at==='GET /api/me')return r.fulfill({json:{in:inside,profile:'fixture',version:progress?1:0}})
      if(at==='GET /api/consent')return r.fulfill({json:{version:'test',text:'Тестовая редакция',digest:'test-digest'}})
      if(at==='POST /api/login'){
        const data=new URLSearchParams(req.postData())
        if(url.searchParams.get('next')==='/lesson/3')
          return r.fulfill({contentType:'text/html',body:'<script>location.replace("/#/profile?account=expired")</script>'})
        if(data.get('consent')!=='test'||data.get('digest')!=='test-digest'||url.searchParams.get('next')!=='/profile')return r.abort()
        inside=true
        return r.fulfill({contentType:'text/html',body:'<script>location.replace("/#/profile?account=in")</script>'})
      }
      if(!inside||req.headers()['x-profile']!=='fixture')return r.abort()
      if(at==='PUT /api/progress'){writes++;progress=req.postDataJSON().progress}
      if(url.pathname==='/api/progress')return r.fulfill({json:{version:progress?1:0,progress,changed:1}})
      if(at==='POST /api/logout'||at==='POST /api/logout-everywhere'){
        inside=false
        logout=url.pathname
        return r.fulfill({json:{ok:true}})
      }
      return r.abort()
    })
    if(width===1366){
      await page.goto(host+'/#/account?next=/lesson/3')
      await page.locator('.ac-agree input:not([name])').check()
      await page.locator('.ac-yandex').press('Enter')
      await page.locator('.carry-note').filter({hasText:'Вход занял больше десяти минут'}).waitFor()
      assert.equal(new URL(page.url()).hash,'#/lesson/3')
      assert.equal(writes,0)
    }
    await page.goto(host+'/#/account?next=/profile')
    await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({history:[{id:3,time:12345}],last:3})),key)
    const sign=page.locator('.ac-yandex')
    await sign.press('Enter')
    await page.locator('#ac-miss').waitFor()
    await page.locator('.ac-agree input:not([name])').check()
    assert.equal(await page.locator('[name=remember]').isChecked(),false)
    await sign.press('Enter')
    const choose=page.getByRole('button',{name:accept?'Перенести в аккаунт':'Не переносить',exact:true})
    await choose.waitFor()
    assert.equal(writes,0)
    if(width<500)await choose.tap()
    else await choose.press('Enter')
    await page.locator('.ac-state[data-now="in"]').waitFor()
    assert.equal(!!JSON.parse(progress).data[key]?.history?.some(e=>e.id===3),accept)
    if(width<500)await page.setViewportSize({width:820,height:width})
    await page.getByRole('button',{name:'Выйти',exact:true}).press('Enter')
    const group=page.getByRole('group',{name:'Выход'})
    const restart=page.waitForRequest(r=>r.isNavigationRequest()&&r.url().startsWith(host+'/'))
    await group.getByRole('button',{name:accept?'Выйти':'Выйти на всех устройствах',exact:true}).press('Enter')
    await restart;await page.waitForEvent('load')
    assert.equal(logout,accept?'/api/logout':'/api/logout-everywhere')
    assert.equal(await page.evaluate(k=>!!JSON.parse(localStorage.getItem(k)||'{}').history?.some(e=>e.id===3),key),!accept)
    assert.deepEqual(errors,[])
    console.log(width,accept?'import':'skip',logout)
    await ctx.close()
  }
}finally{await browser.close()}
