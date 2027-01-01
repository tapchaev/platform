// Only the disposable full course can request this route module. Use a fresh
// browser context for each entry, with HTTP caching disabled by the harness.
import assert from 'node:assert/strict'
import {trialBrowser,mailLogin} from './mvp-trial-harness.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {chapters} from '../school/path.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
await trialBrowser(async({open,site,jump,engine,requests,files})=>{
 const full=site+'/full/'
 const names=JSON.parse(readFileSync(join(files.full,'.generated.json'))).filter(name=>name.startsWith('network-'))
 assert.equal(names.length,1)
 const [rel]=names
 const checkAccess=async(p,code)=>{
   const response=await p.request.get(full+'assets/'+rel,{maxRedirects:0})
   assert.equal(response.status(),code)
   assert.match(response.headers()['cache-control'],/no-store/)
   if(code===200)assert.ok(readFileSync(join(files.full,'assets',rel)).equals(await response.body()))
   assert.equal((await p.request.get(site+'/assets/'+rel,{maxRedirects:0})).status(),404)
 }
 const login=await open()
 await checkAccess(login,401)
 await login.goto(site+'/#/account?next=/order')
 await mailLogin(login,'network-module')
 await login.locator('.ob-sheet form').waitFor()
 await checkAccess(login,403)
 await login.locator('.ob-sheet form input').check()
 await login.locator('.ob-sheet form button').click()
 await login.getByRole('button',{name:'Подтвердить оплату',exact:true}).click()
 await login.getByText('Оплачено',{exact:true}).waitFor()
 await checkAccess(login,403)
 const cookies=await login.context().cookies()
 jump(61000)
 await checkAccess(login,200)
 await login.context().close()
 const view=async(p,path,selector)=>{await p.goto(full+'#/'+path);await p.locator(selector).first().waitFor()}
 for(const route of ['before-mount','cancel-error','lesson','net','dev','app','home','failure','stale','cancel']){
  const p=await open(390,844)
  p.setDefaultTimeout(11000)
  const at=requests.length
  await p.context().addCookies(cookies)
  const count=()=>requests.slice(at).filter(([,path])=>path.endsWith(rel)).length
  if(route==='before-mount'){
   const gate=Promise.withResolvers()
   let tries=0
   await p.route('**/assets/course-*.js*',async r=>{await gate.promise;await r.fallback().catch(()=>{})})
   await p.route('**/assets/network-*.js*',r=>++tries===1?r.abort('failed'):r.fallback())
   const lost=p.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith(rel)})
   try{
    await p.goto(full+'#/net/3',{waitUntil:'commit'})
    await lost
    await p.evaluate(()=>{location.hash='#/lesson/3'})
   }finally{gate.resolve()}
   await p.locator('#sc-in').waitFor()
   await view(p,'net/3','.nx[data-lesson="3"],.web-opening button')
   assert.equal(await p.locator('.web-opening button').count(),0,'unused preload should not block reentry')
   assert.equal(tries,2)
  }else if(route==='lesson'){
   for(const id of [3,14,chapters[3].ids[0]])await view(p,'lesson/'+id,'.sc[data-lesson="'+id+'"]')
   await p.locator('.nt-before').first().waitFor()
   await view(p,'courses','.ch-list')
   assert.equal(count(),0,'Linux should not fetch the network module')
   await view(p,'net','.nt-list li')
   await view(p,'lesson/14','#sc-in')
   await view(p,'net/2','.nx .sc-nav a')
   assert.equal(count(),1)
  }else if(route==='net'){
   await view(p,'net','.nt-list li')
   for(const l of networks){
    await view(p,'net/'+l.id,'.nx[data-lesson="'+l.id+'"]')
    assert.ok((await p.locator('.nx h1').first().textContent()).includes(l.title))
   }
   assert.equal(count(),1)
  }else if(route==='dev'||route==='app'){
   if(route==='dev'){
    await view(p,route,'.dv-own a')
    assert.equal(await p.locator('.dv-own a').count(),3)
   }
   for(const l of apps){
    await view(p,'app/'+l.id,'.nx-app')
    await p.locator('.nx-app h1').filter({hasText:l.title}).waitFor()
   }
   assert.equal(count(),1)
  }else if(route==='home'){
   await p.goto(full)
   await p.locator('#school #start-cmd').waitFor()
   assert.equal(count(),0)
   let release
   const blocked=new Promise(resolve=>{release=resolve})
   await p.route('**/assets/course-*.js*',async r=>{await blocked;await r.continue().catch(()=>{})})
   try {
    const model=p.waitForRequest(r=>r.url().endsWith(rel))
    await p.evaluate(()=>{location.hash='#/net/3'})
    await model
   }finally{release()}
   await p.locator('.nx[data-lesson="3"]').waitFor()
   assert.equal(count(),1)
  }else if(route==='stale'){
   let tries=0
   await p.route('**/assets/network-*.js*',r=>tries++<2?r.fulfill({status:404}):r.continue())
   await view(p,'net/3','.web-opening button')
   await p.getByRole('button',{name:'Попробовать ещё раз'}).click()
   await p.getByRole('button',{name:'Обновить курс'}).click()
   await p.locator('.nx[data-lesson="3"]').waitFor()
   assert.equal(new URL(p.url()).hash,'#/net/3')
   assert.equal(tries,3)
  }else if(route==='failure'){
   let tries=0
   await p.route('**/assets/network-*.js*',r=>tries++===0?r.abort('failed'):r.continue())
   await view(p,'net/3','.web-opening button')
   await p.getByRole('button',{name:'Попробовать ещё раз'}).click()
   await p.locator('.nx[data-lesson="3"]').waitFor()
   assert.equal(tries,2)
  }else{
   const gate=Promise.withResolvers(),fail=route==='cancel-error'
   let tries=0
   await p.route('**/assets/network-*.js*',async r=>{
    const lost=++tries===1&&fail
    await gate.promise
    await (lost?r.abort('failed'):r.continue()).catch(()=>{})
   })
   const failed=fail&&p.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith(rel)})
   try {
    await p.goto(full+'#/net/3',{waitUntil:'commit'})
    await p.getByText('Открываю сети…',{exact:true}).waitFor()
    await p.evaluate(()=>{location.hash='#/lesson/3'})
    await p.locator('#sc-in').waitFor()
   }finally{gate.resolve()}
   if(fail){
    await failed
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   }
   assert.equal(new URL(p.url()).hash,'#/lesson/3')
   await view(p,'net/3','.nx[data-lesson="3"],.web-opening button')
   assert.equal(await p.locator('.web-opening button').count(),0,'a failed request on a previous visit must not block reentry')
   assert.equal(tries,fail?2:1)
  }
  console.log(engine,'network module',route,'OK')
  await p.context().close()
 }
})
