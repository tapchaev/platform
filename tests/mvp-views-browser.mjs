// Local preview only. The signup, order, profile and lesson are disposable.
// One browser, sequential contexts, no third-party service or shared cache.
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mailLogin,trialBrowser} from './mvp-trial-harness.mjs'
import {models,act,title,checks,type} from './preview.mjs'

await trialBrowser(async({open,site,jump,files,engine,errors})=>{
  const full=site+'/full/',guest=site+'/'
  const asset=(root,stem)=>JSON.parse(readFileSync(join(root,'.generated.json'))).find(f=>f.startsWith(stem+'-'))
  const paidView=asset(files.full,'views'),freeView=asset(files.free,'views')
  assert.ok(paidView&&freeView&&paidView!==freeView)
  const login=await open()
  const check=async status=>{
    const response=await login.request.get(full+'assets/'+paidView,{maxRedirects:0})
    assert.equal(response.status(),status)
    assert.match(response.headers()['cache-control'],/no-store/)
    if(status===200)assert.ok(readFileSync(join(files.full,'assets',paidView)).equals(await response.body()))
    else assert.ok(!readFileSync(join(files.full,'assets',paidView)).equals(await response.body()))
    assert.equal((await login.request.get(guest+'assets/'+paidView)).status(),404)
  }
  await check(401)
  await login.goto(guest+'#/account?next=/order')
  await mailLogin(login,'views')
  await login.locator('.ob-sheet form input').check()
  await check(403)
  await login.locator('.ob-sheet form button').click()
  await login.getByRole('button',{name:'Подтвердить оплату',exact:true}).click()
  await login.getByText('Оплачено',{exact:true}).waitFor()
  await check(403)
  const cookies=await login.context().cookies()
  jump(61000)
  await check(200)
  const browser=login.context().browser()
  await login.context().close()
  const failed=[]
  async function run(label,paid,scenario){
    const p=await open(390,844)
    const calls=[]
    p.setDefaultTimeout(3600)
    if(paid)await p.context().addCookies(cookies)
    p.on('request',req=>{
      const u=new URL(req.url())
      if(u.pathname.includes('/assets/'))calls.push(u.pathname+u.search)
    })
    const requests=stem=>calls.filter(path=>path.includes('/assets/'+stem+'-'))
    try{
      await scenario(p,paid?full:guest,requests)
      if(!paid)assert.equal(calls.some(path=>path.startsWith('/full/')||path.includes(paidView)||path.includes('/assets/network-')),false)
      console.log(engine,label,'OK',requests('views').length,'views')
    }catch(error){
      failed.push(label)
      console.error(label,String(error.message).slice(0,200),p.url().split('#').at(1)?.slice(0,28),calls.filter(x=>x.includes('/views-')))
    }finally{await p.context().close()}
  }
  function block(p){
    let offline=true
    const seen=[]
    return p.route('**/assets/views-*.js*',r=>{
      seen.push(new URL(r.request().url()).searchParams.get('retry')||'0')
      return offline?r.fulfill({status:404,body:'Missing module'}):r.fallback()
    }).then(()=>({seen,restore(){offline=false}}))
  }
  async function recover(p,fault){
    const button=p.getByRole('button',{name:'Попробовать ещё раз',exact:true})
    await button.waitFor()
    assert.ok(fault.seen.length>0)
    fault.restore()
    await button.press('Enter')
    await button.waitFor({state:'hidden'})
    assert.ok(fault.seen.some(n=>Number(n)>=1))
  }
  for(const paid of [false,true]){
    const id=paid?14:3
    await run('home-'+id,paid,async(p,base,requests)=>{
      const fault=await block(p)
      await p.goto(base)
      await p.locator('#school #start-cmd').waitFor()
      assert.equal(requests('views').length,0)
      await p.goto(base+'#/courses')
      await recover(p,fault)
      await p.locator('.ed-home h1').first().waitFor()
      await p.goto(base+'#/lesson/'+id)
      await p.locator('#sc-in').waitFor()
      await p.goto(base+'#map')
      await p.locator('#school .tree img[src]').first().waitFor()
      assert.equal(requests('network').length,0)
    })
    await run('lesson-'+id,paid,async(p,base,requests)=>{
      const fault=await block(p)
      await p.goto(base+'#/lesson/'+id)
      await p.locator('#sc-in').waitFor()
      for(const module of ['views','landing','assessment','network'])assert.equal(requests(module).length,0,module)
      if(paid)await p.getByRole('button',{name:'Сразу к самопроверке',exact:true}).click()
      else{
        for(const row of models[id].steps){await title(p,row.name);await act(p,row)}
        await p.getByRole('button',{name:'К самопроверке',exact:true}).click()
      }
      const [a,b]=checks(id)
      await title(p,'Самопроверка · 1 из 2')
      await type(p,a.command,'#sc-check')
      await title(p,'Самопроверка · 2 из 2')
      await p.reload()
      await title(p,'Самопроверка · 2 из 2')
      await type(p,b.command,'#sc-check')
      await title(p,'Самопроверка пройдена')
      await p.getByRole('button',{name:'К итогам',exact:true}).click()
      await recover(p,fault)
      await p.locator('.tr-finish').waitFor()
      await p.reload()
      await p.locator('.tr-finish').waitFor()
      assert.equal(requests('network').length,0)
      // Reload the *completed* lesson in task mode. The inactive training
      // and the assignment share the same module, so only one retry belongs here.
      const again=await block(p)
      await p.goto(base+'#/lesson/'+id+'?lab=1')
      await p.reload()
      await p.locator('.vm-room .web-opening button').waitFor()
      assert.equal(await p.getByRole('button',{name:'Попробовать ещё раз',exact:true}).count(),1)
      await recover(p,again)
      await p.locator('.vm-room .sp-practice').waitFor()
      assert.equal(await p.locator('.web-opening').count(),0)
      await p.goto(base+'#/lesson/'+id)
      await p.locator('.tr-finish').waitFor()
    })
    await run('network-'+id,paid,async(p,base,requests)=>{
      const fault=await block(p)
      await p.goto(base+'#/net/2')
      await recover(p,fault)
      await p.locator('.nx[data-lesson="2"]').waitFor()
      await p.goto(base+'#/net/3')
      await p.locator('.nx[data-lesson="3"]').waitFor()
      if(paid){
        await p.goto(base+'#/app/1')
        await p.locator('.nx-app h1').first().waitFor()
      }
      assert.equal(requests('network').length,Number(paid))
      assert.equal(requests('assessment').length,0)
    })
    await run('review-'+id,paid,async(p,base,requests)=>{
      const fault=await block(p)
      await p.goto(base+'#/review')
      await recover(p,fault)
      await p.locator('.co-review h1,.co-review h2').first().waitFor()
      await p.goto(base+'#/review?mode=lpic1')
      await p.locator(paid?'.qz-end':'.ob-locked').first().waitFor()
      assert.equal(requests('assessment').length,1)
      assert.equal(requests('network').length,0)
    })
  }
  await run('file-switch',true,async(p,base,requests)=>{
    const gate=Promise.withResolvers()
    await p.route(/\/assets\/lesson-3-[a-f0-9]{20}\.js$/,async r=>{
      await gate.promise
      await r.abort('failed').catch(()=>{})
    })
    try{
      await p.goto(base+'#/lesson/3',{waitUntil:'domcontentloaded'})
      await p.getByText('Открываю урок 3…',{exact:true}).waitFor()
      // Some engines wait for every module in the *old* document before
      // firing window.load. The next exercise must accept input before it.
      await p.evaluate(()=>{location.hash='#/lesson/4'})
      await p.locator('.sc[data-lesson="4"] #sc-in').waitFor()
      assert.ok(requests('lesson-3').some(url=>url.includes('.js?retry=1')))
    }finally{gate.resolve()}
    await title(p,models[4].steps[0].name)
    await act(p,models[4].steps[0])
    await title(p,models[4].steps[1].name)
    await p.goto(base+'#/lesson/3')
    await title(p,models[3].steps[0].name)
  })
  await run('file-chapter',true,async(p,base,requests)=>{
    const url=/\/assets\/lesson-3-[a-f0-9]{20}\.js(?:\?|$)/
    let failed=true
    await p.route(url,r=>failed?r.fulfill({status:404,body:'Missing chapter'}):r.fallback())
    await p.goto(base+'#/lesson/3')
    const retry=p.getByRole('button',{name:'Попробовать ещё раз',exact:true})
    await retry.waitFor()
    assert.equal(await p.locator('#sc-in').count(),0)
    failed=false
    await retry.press('Enter')
    const until=async(id,index)=>{
      for(const row of models[id].steps.slice(0,index)){
        await title(p,row.name)
        await act(p,row)
      }
      const step=models[id].steps[index]
      await title(p,step.name)
      return step
    }
    const copy=await until(3,11)
    await type(p,copy.cmd)
    await type(p,'pwd')
    await title(p,copy.name)
    assert.equal(requests('views').length,0,'Typing should not start downloading the catalogue')
    assert.match(await p.locator('.sc-instruction').innerText(),/Файл цел\. cp приняла pwd за ответ/)
    await type(p,copy.cmd)
    await p.reload()
    await title(p,copy.name)
    assert.equal(await p.locator('.sc-cmd').innerText(),'n')
    await type(p,'n')
    await title(p,models[3].steps[12].name)
    const before=requests('lesson-3').filter(path=>url.test(path)).length
    await p.goto(base+'#/lesson/4')
    const move=await until(4,6)
    assert.equal(requests('lesson-3').filter(path=>url.test(path)).length,before)
    await type(p,'mv script.js analytics.js')
    await title(p,move.name)
    await p.getByRole('button',{name:'Восстановить файлы задания',exact:true}).click()
    await title(p,move.name)
    await act(p,move)
    await title(p,models[4].steps[7].name)
    assert.equal(requests('network').length,0)
  })
  await run('guest-locks',false,async(p,base)=>{
    const fault=await block(p)
    await p.goto(base+'#linux-lab/1')
    await recover(p,fault)
    await p.locator('.ob-order').waitFor()
    assert.equal(new URL(p.url()).hash,'#/order?next=linux-lab/1')
    await p.goto(base+'#networks/3')
    await p.locator('.ob-order').waitFor()
    assert.equal(new URL(p.url()).hash,'#/order?next=networks/3')
    for(const route of ['/review?mode=lpic1','/net/4','/lesson/14','/app/1']){
      await p.goto(base+'#'+route)
      await p.locator('.ob-locked').first().waitFor()
      assert.equal(await p.locator('#sc-in,.nx-app,.qz-end').count(),0)
    }
  })
  await run('legal-and-signin',false,async(p,base)=>{
    const fault=await block(p)
    await p.goto(base+'#/account?next=/order')
    await recover(p,fault)
    await p.locator('#ac-email').waitFor()
    for(const route of ['privacy','consent']){
      await p.goto(base+'#/'+route)
      await p.locator('.ac-text').first().waitFor()
      await p.goto(base+'#/account?next=/order')
      await p.locator('#ac-email').waitFor()
    }
  })
  await run('course-offline',false,async(p,base)=>{
    await block(p)
    await p.goto(base+'#/courses')
    await p.getByRole('button',{name:'Попробовать ещё раз',exact:true}).waitFor()
    await p.getByRole('link',{name:/К дереву курсов/}).click()
    await p.locator('#school .tree img[src]').first().waitFor()
  })
  await run('other-section',false,async(p,base)=>{
    const fault=await block(p)
    await p.goto(base+'#/net/2')
    await p.getByRole('button',{name:'Попробовать ещё раз',exact:true}).waitFor()
    fault.restore()
    await p.getByRole('link',{name:/Все главы/}).click()
    await p.locator('.ed-home h1').first().waitFor()
    assert.ok(fault.seen.includes('1'))
  })
  await run('retry-again',false,async(p,base)=>{
    const fault=await block(p)
    await p.goto(base+'#/net/2')
    await p.getByRole('button',{name:'Попробовать ещё раз',exact:true}).click()
    const reload=p.getByRole('button',{name:'Обновить курс',exact:true})
    await reload.waitFor()
    assert.ok(fault.seen.includes('1'))
    fault.restore()
    assert.ok(await reload.evaluate(el=>document.activeElement===el),'Lost focus on retry')
    await p.keyboard.press('Enter')
    await p.locator('.nx[data-lesson="2"]').waitFor()
    assert.equal(new URL(p.url()).hash,'#/net/2')
  })
  for(const phase of ['preload','mounted'])await run('stale-'+phase,false,async(p,base)=>{
    const gate=Promise.withResolvers()
    const course=Promise.withResolvers()
    if(phase==='preload')await p.route('**/assets/course-*.js*',async request=>{
      await course.promise
      await request.fallback()
    })
    let stop=true
    await p.route('**/assets/views-*.js*',async r=>{
      if(!stop)return r.fallback()
      await gate.promise
      await r.abort('failed').catch(()=>{})
    })
    try{
      const started=p.waitForRequest('**/assets/views-*.js*')
      await p.goto(base+'#/courses',{waitUntil:'commit'})
      if(phase==='mounted')await p.getByText('Открываю раздел…',{exact:true}).waitFor()
      else await p.locator('#web-note').waitFor()
      await started
      await p.evaluate(()=>{location.hash='#/lesson/3'})
      course.resolve()
      await p.locator('#sc-in').waitFor()
    }finally{stop=false;course.resolve();gate.resolve()}
    await title(p,models[3].steps[0].name)
    await p.goto(base+'#/courses')
    await p.locator('.ed-home h1').first().waitFor()
  })
  await run('tickets',true,async(p,base,requests)=>{
    await block(p)
    const excluded=async()=>{
      for(const stem of ['network','views','assessment'])assert.equal(requests(stem).length,0,stem)
    }
    await p.goto(base+'#linux-lab/1')
    await p.locator('#linuxlab #begin').click()
    await p.locator('#linuxlab #shell').waitFor()
    await p.reload()
    await p.locator('#linuxlab #shell').waitFor()
    await excluded()
    await p.goto(base+'#networks/1')
    await p.locator('#netlab #task #visit').waitFor()
    await excluded()
    await p.goto(base+'#/lesson/14')
    await p.locator('#sc-in').waitFor()
    await p.goto(base+'#networks/2')
    await p.locator('#netlab #task #visit').waitFor()
    await p.locator('#netlab #task [data-test=client]').press('Enter')
    const check=id=>p.locator('#netlab #inspect button[data-test="'+id+'"]')
    const focused=target=>target.evaluate(el=>el.getRootNode().activeElement===el)
    assert.ok(await focused(check('client')),'Focus moved outside the inspection')
    await p.keyboard.press('Enter')
    assert.ok(await focused(check('client')),'Focus lost on the second inspection')
    await p.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')
    assert.ok(await focused(check('address')),'Tab skipped the next inspection')
    // On touch WebKit a tap can dispatch a click without first focusing
    // the tapped button. It must not move back to the previous inspection.
    await check('hosts').dispatchEvent('click',{composed:true,bubbles:true})
    assert.ok(await focused(check('hosts')),'The wrong check has focus after a tap')
    await excluded()
  })
  await run('linux-suggestions',true,async(p,base,requests)=>{
    await block(p)
    const visit=async(id,chapter)=>{
      await p.goto(base+'#/lesson/'+id)
      await p.locator('.sc[data-lesson="'+id+'"] #sc-in').waitFor()
      await p.locator('.ed-links a[href="#/courses/'+chapter+'"]').waitFor()
    }
    for(const [id,chapter] of [[26,4],[23,6],[37,7],[49,15]]){
      await visit(id,chapter)
      await p.locator('.nt-before').waitFor()
      assert.equal(requests('views').length,0)
    }
    const key='cyborg.linux.net.v1'
    const record=value=>p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,value])
    const stored=()=>p.evaluate(k=>localStorage.getItem(k),key)
    const tip=p.locator('.nt-before')
    const saved={last:3,steps:{3:1},done:{1:101,2:102,13:103,14:104}}
    await record(JSON.stringify(saved))
    await visit(23,6)
    assert.equal(await tip.locator('a').first().getAttribute('href'),'#/net/10?linux=6')
    assert.match(await tip.innerText(),/осталось 20 мин[\s\S]*nc -v -w3[\s\S]*Урок 13/)
    await visit(26,4)
    assert.equal(await tip.locator('a').first().getAttribute('href'),'#/net/3?linux=4')
    assert.match(await tip.innerText(),/осталось 12 мин/)
    await visit(49,15)
    assert.equal(await tip.count(),0)
    assert.equal(await stored(),JSON.stringify(saved))
    saved.done[3]=105
    await record(JSON.stringify(saved))
    await visit(26,4)
    assert.equal(await tip.count(),0)
    assert.equal(await stored(),JSON.stringify(saved))
    await record('{')
    await visit(49,15)
    await visit(26,4)
    assert.match(await tip.innerText(),/36 мин/)
    assert.equal(await stored(),'{')
    for(const stem of ['network','views'])assert.equal(requests(stem).length,0,stem)
  })
  await run('tickets-landing-failure',true,async(p,base)=>{
    const attempts=[]
    await p.route('**/assets/landing-*.js*',r=>{
      const n=new URL(r.request().url()).searchParams.get('retry')||'0'
      attempts.push(n)
      return n==='2'?r.fallback():r.abort('failed')
    })
    await p.goto(base+'#networks/1')
    const retry=p.getByRole('button',{name:/Не удалось открыть главную/})
    await retry.waitFor()
    await p.goto(base+'#/lesson/14')
    await p.locator('#sc-in').waitFor()
    await p.goto(base+'#networks/1')
    await p.locator('#netlab #task #visit').waitFor()
    assert.deepEqual([...new Set(attempts)],['0','1','2'])
  })
  if(engine==='chromium')for(const [kind,id] of [['free',3],['full',14]]){
    const file=resolve(files[kind],'..','index.html')
    if(!existsSync(file))continue
    const context=await browser.newContext({offline:true,serviceWorkers:'block'})
    const target=pathToFileURL(file).href,external=[],localPrice=[]
    await context.route('**/*',r=>{
      const url=r.request().url()
      if(url===target||/^(data:|blob:)/.test(url))return r.continue()
      // The trial guest file has an optional price refresh, even in the
      // baseline. Never serve a local file or an HTTP response for it.
      if(kind==='free'&&url==='file:///course-price.json')localPrice.push(url)
      else external.push(new URL(url).protocol+' '+new URL(url).pathname.split('/').at(-1))
      return r.abort()
    })
    try{
      const p=await context.newPage()
      p.setDefaultTimeout(3500)
      p.on('pageerror',e=>external.push(e.name))
      await p.goto(target+'#/lesson/'+id)
      await p.locator('#sc-in').waitFor()
      await p.goto(target+'#/net/1')
      await p.locator('.nx[data-lesson="1"]').waitFor()
      assert.deepEqual(external,[])
      console.log(engine,'offline',kind,'OK, blocked local price lookups',localPrice.length)
    }catch(error){
      console.error('offline',kind,String(error.message).slice(0,170),external)
      failed.push('offline-'+kind)
    }finally{await context.close()}
  }
  await run('profile-submitted',true,async(p,base)=>{
    // The full profile can load while logout is still waiting for the server.
    const views=Promise.withResolvers(),reply=Promise.withResolvers()
    let submits=0
    await p.route('**/assets/views-*.js*',async request=>{
      await views.promise
      await request.fallback()
    })
    await p.route('**/api/logout',async request=>{
      submits++
      await reply.promise
      await request.fulfill({status:503,json:{}})
    })
    try{
      await p.goto(base+'#/profile?leave=1',{waitUntil:'commit'})
      const group=p.getByRole('group',{name:'Выход'})
      const stay=group.getByRole('button',{name:'Остаться',exact:true})
      await Promise.all([p.waitForRequest('**/api/logout'),
        group.getByRole('button',{name:'Выйти',exact:true}).click()])
      assert.ok(await stay.isDisabled(),'logout started')
      views.resolve()
      await p.locator('.co-profile').waitFor()
      await group.waitFor()
      assert.equal(await group.locator('button:disabled').count(),3,'logout still pending after the profile loads')
      reply.resolve()
      await group.getByText('Не удалось выйти.',{exact:true}).waitFor()
      assert.equal(await group.getByText('Выйти и потерять',{exact:true}).count(),0)
      assert.match(await p.locator('.cb-who .ac-state').innerText(),/Прогресс сохранён в аккаунте/)
      assert.deepEqual(errors.pop(),[503,'/api/logout'])
      assert.ok(await stay.evaluate(el=>el===document.activeElement))
      // A retry on all devices must still wait for the next sync. The first
      // failure above did not grant permission to discard unconfirmed work.
      await p.route('**/api/logout-everywhere',r=>{submits++;return r.abort()})
      await p.route('**/api/progress',r=>r.request().method()==='PUT'?r.abort():r.fallback())
      await Promise.all([p.waitForRequest(r=>r.method()==='PUT'&&r.url().endsWith('/api/progress')),
        group.getByRole('button',{name:'Выйти на всех устройствах',exact:true}).click()])
      await p.locator('.cb-who .ac-state[data-now="late"]').waitFor()
      await group.getByText('Не удалось выйти.',{exact:true}).waitFor()
      assert.equal(await group.getByText('Выйти и потерять',{exact:true}).count(),0)
      assert.equal(submits,1)
      await stay.click()
      await p.waitForURL(base+'#/profile')
      assert.ok(await p.getByRole('button',{name:'Выйти',exact:true}).evaluate(el=>el===document.activeElement))
      assert.equal(submits,1)
      assert.equal((await (await p.request.get(site+'/api/me')).json()).in,true)
    }finally{views.resolve();reply.resolve()}
  })
  await run('profile-unsaved',false,async(p,base)=>{
    await p.goto(base+'#/account?next=/profile')
    await mailLogin(p,'views-save')
    const synced=p.locator('.cb-who .ac-state[data-now="in"]')
    await synced.waitFor()
    let down=true,submits=0
    await p.route('**/api/progress',r=>down&&r.request().method()==='PUT'?r.abort():r.fallback())
    p.on('request',req=>{if(new URL(req.url()).pathname.startsWith('/api/logout'))submits++})
    await p.goto(base+'#/lesson/1')
    const field=p.getByRole('textbox',{name:'Команда Linux'})
    await field.fill('salam')
    await field.press('Enter')
    await p.getByRole('img',{name:'Шаг 2 из 7'}).waitFor()
    await p.goto(base+'#/profile?leave=1')
    const group=p.getByRole('group',{name:'Выход'})
    const lose=group.getByRole('button',{name:'Выйти и потерять',exact:true})
    const leave=group.getByRole('button',{name:'Выйти',exact:true})
    await leave.click()
    await lose.waitFor()
    await group.getByText('Последние шаги ещё не в аккаунте.',{exact:true}).waitFor()
    assert.equal(submits,0)
    assert.equal((await (await p.request.get(site+'/api/me')).json()).in,true)
    down=false
    await synced.waitFor({timeout:11000})
    await leave.waitFor()
    assert.equal(await lose.count(),0)
    assert.equal(submits,0)
    await Promise.all([p.waitForURL(site+'/#start'),leave.press('Enter')])
    assert.equal(submits,1)
    assert.equal((await (await p.request.get(site+'/api/me')).json()).in,false)
  })
  await run('profile-stalled',true,async(p,base)=>{
    const gate=Promise.withResolvers()
    await p.route('**/assets/views-*.js*',async request=>{
      await gate.promise
      await request.fallback()
    })
    try{
      await p.goto(base+'#/profile?leave=1',{waitUntil:'commit'})
      const group=p.getByRole('group',{name:'Выход'})
      await group.getByRole('button',{name:'Остаться',exact:true}).click()
      await p.waitForURL(base+'#/profile',{waitUntil:'commit'})
    }finally{gate.resolve()}
    await p.locator('.co-profile').waitFor()
    assert.equal(await p.getByRole('group',{name:'Выход'}).count(),0)
    assert.equal((await (await p.request.get(site+'/api/me')).json()).in,true)
  })
  await run('profile-retry',true,async(p,base)=>{
    const fault=await block(p)
    await p.goto(base+'#/profile?leave=1')
    const group=p.getByRole('group',{name:'Выход'})
    await group.waitFor()
    await recover(p,fault)
    await p.locator('.co-profile').waitFor()
    await group.getByRole('button',{name:'Остаться',exact:true}).click()
    await p.waitForURL(base+'#/profile')
    assert.equal((await (await p.request.get(site+'/api/me')).json()).in,true)
  })
  await run('logout',true,async(p,base)=>{
    await block(p)
    await p.goto(base+'#/profile?leave=1')
    const group=p.getByRole('group',{name:'Выход'})
    await group.waitFor()
    assert.equal((await (await p.request.get(site+'/api/me')).json()).in,true)
    await Promise.all([p.waitForURL(site+'/#start'),group.getByRole('button',{name:'Выйти',exact:true}).press('Enter')])
    assert.equal((await (await p.request.get(site+'/api/me')).json()).in,false)
  })
  console.log('views',engine,'errors',errors.length,'failed',failed)
  assert.deepEqual(failed,[])
})
