// Run on a disposable SQLite database and a private local origin only.
// Never touch a real identity, promo code, bank, or production slot.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {mkdirSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {openBase} from '../server/accounts.mjs'
import {inviteDigest} from '../server/testers.mjs'
import {createTesterSite} from '../server/tester-site.mjs'
import {createAccountLink} from '../lab/practice-only/launcher/account-link.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

const require=createRequire(import.meta.url)
const engine=process.env.CHAT_BROWSER||'chromium'
const {PILOT_DIR:root,MVP_SHOTS:shots}=process.env
if(!root)throw Error('PILOT_DIR missing')
const free=join(root,'free','web'),full=join(root,'full','web')
const db=openBase(':memory:'),pepper=randomBytes(32).toString('hex')
const invite=randomBytes(15).toString('hex')
const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,invite),limit:5}
const reports=[],errors=[],external=[]
const socket=createServer()
socket.listen(0,'127.0.0.1')
await once(socket,'listening')
const port=socket.address().port,site='http://127.0.0.1:'+port
let api,browser
try{
  api=createTesterSite({site,free,full,db,pepper,settings})
  socket.on('request',(req,res)=>{
    reports.push([req.method,req.url.split('?')[0]])
    api.emit('request',req,res)
  })
  const check=async(path,status,method='GET',headers={})=>{
    const response=await fetch(site+path,{method,headers,redirect:'manual'})
    assert.equal(response.status,status,method+' '+path)
    assert.match(response.headers.get('cache-control'),/no-store/)
    await response.body?.cancel()
  }
  const asset=readdirSync(join(full,'assets')).find(name=>/^lesson-47-.+\.json$/.test(name))
  assert.ok(asset)
  for(const path of ['/full/','/full/assets/'+asset]){
    await check(path,401)
    await check(path,401,'HEAD')
  }
  for(const path of ['/assets/'+asset,'/course-price.json','/api/login','/api/order','/api/email/start','/api/fixture','/full/web/index.html.gz','/settings','/index.html.gz']){
    await check(path,path.startsWith('/full/')?401:404)
  }
  assert.equal((await (await fetch(site+'/api/me')).json()).in,false)
  browser=await require('playwright')[engine].launch(engine==='chromium'?{channel:process.env.CHAT_CHANNEL||'chrome'}:{})
  async function page(width,height=900){
    const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'})
    await ctx.addInitScript(()=>{
      let writes=0
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
        if(text!==document.querySelector('#tester-key')?.value)throw Error('wrong field')
        if(++writes>1)throw Error('copy unavailable')
      }}})
    })
    const p=await ctx.newPage()
    p.setDefaultTimeout(7500)
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin===site||['data:','blob:'].includes(u.protocol))return route.continue()
      external.push(u.origin)
      return route.abort()
    })
    p.on('pageerror',err=>{errors.push(err.message);console.error(p.url().slice(site.length),err.message.slice(0,200))})
    p.on('requestfailed',req=>{if(req.url().endsWith('/api/progress'))console.error('progress request interrupted',req.method(),p.url().slice(site.length))})
    return p
  }
  const layout=async(p,id)=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,id)
    const form=p.locator('.tester-login form')
    if(await form.count()){
      assert.equal(await form.evaluate(el=>{
        const panel=el.parentNode
        return panel.scrollHeight<=panel.clientHeight+1&&el.scrollHeight<=el.clientHeight+1
      }),true,'All fields and buttons in the page scroll: '+id)
      assert.ok(await form.locator('button[type=submit]').isVisible())
    }
    if(process.env.PILOT_AXE){
      if(!await p.evaluate(()=>!!window.axe))await p.evaluate(readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'))
      const results=await p.evaluate(async()=>{
        const {violations}=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
        return violations.map(v=>[v.id,v.nodes.map(n=>n.target)])
      })
      if(results.length)console.log('WCAG',id,JSON.stringify(results))
      errors.push(...results)
    }
    if(shots){
      mkdirSync(shots,{recursive:true})
      const mask=[p.locator('#tester-key')]
      const snap=(name,fullPage=false)=>p.screenshot({path:join(shots,engine+'-'+name+'.png'),animations:'disabled',mask,maskColor:'#28404a',fullPage})
      await snap(id)
      if(await form.count())await snap(id+'-page',true)
    }
  }
  const historyKey='cyborg.linux.path.v1'
  const legacy=[1,3,11]
  const readIds=record=>record?.history?.map(step=>step.id)||[]
  const savedIds=()=>readIds(JSON.parse(db.prepare('SELECT data FROM progress ORDER BY user LIMIT 1').get()?.data||'{}').data?.[historyKey])
  const localIds=async p=>readIds(await p.evaluate(name=>JSON.parse(localStorage.getItem(name)),historyKey))
  const creates=()=>reports.filter(([method,url])=>method==='POST'&&url==='/api/tester/create').length
  const create=async(p,where='/#/account',loseCookie=false)=>{
    await p.goto(site+where)
    await p.locator('#tester-promo').waitFor()
    assert.equal(await p.locator('.tester-login button[type=submit]').innerText(),'Получить личный ключ')
    await p.locator('#tester-promo').fill(invite)
    await p.locator('#tester-consent').check()
    await p.locator('.tester-login button[type=submit]').click()
    await p.locator('#tester-key').waitFor()
    assert.equal(await p.locator('.tester-login button[type=submit]').innerText(),'Создать профиль и открыть курс')
    assert.equal(await p.getByRole('button',{name:'Войти по личному ключу',exact:true}).count(),0)
    const secret=await p.locator('#tester-key').inputValue()
    assert.ok(secret.startsWith('CO-')&&secret.length===50)
    if(p===first){
      const firstStep=await p.locator('.tester-panel').evaluate(panel=>{
        const copy=panel.querySelector('.tr-quiet').getBoundingClientRect()
        const top=panel.getBoundingClientRect().top
        const bottom=document.querySelector('#root .tr-tabs').getBoundingClientRect().top
        return {panelVisible:top>=58,actionVisible:copy.bottom<=bottom-8}
      })
      assert.deepEqual(firstStep,{panelVisible:true,actionVisible:true})
      assert.match(await p.locator('.tester-panel form p').first().innerText(),/Без ключа после выхода восстановить профиль не получится/)
      const saved=p.getByRole('checkbox',{name:'Я сохранил личный ключ',exact:true})
      assert.equal(await saved.isChecked(),false)
      assert.equal(await saved.evaluate(el=>el.required),true)
      await layout(p,'save')
      const copy=p.getByRole('button',{name:'Скопировать ключ',exact:true})
      await copy.press('Enter')
      await p.getByText('Ключ скопирован.',{exact:false}).waitFor()
      await copy.press('Enter')
      await p.getByText('Скопируй ключ вручную',{exact:false}).waitFor()
      assert.equal(await p.locator('#tester-key').evaluate(el=>el.selectionEnd-el.selectionStart===el.value.length),true)
      // Copying the key does not confirm that the participant kept it.
      assert.equal(creates(),0)
      await p.locator('.tester-login button[type=submit]').click()
      await p.locator('#tester-error').waitFor()
      assert.equal(await saved.evaluate(el=>el===document.activeElement&&el.getAttribute('aria-invalid')==='true'),true)
      assert.equal(await saved.getAttribute('aria-describedby'),'tester-error')
      assert.equal(creates(),0)
      assert.equal(await p.locator('#tester-key').inputValue()===secret,true)
    }
    if(loseCookie){
      await p.route(site+'/api/tester/create',async route=>{
        const reply=await route.fetch({maxRedirects:0})
        const headers=reply.headers()
        delete headers['set-cookie']
        await p.context().clearCookies()
        await route.fulfill({status:reply.status(),headers,body:await reply.body()})
      },{times:1})
    }
    await p.locator('#tester-saved').check()
    await p.locator('.tester-login button[type=submit]').click()
    if(p===first){
      const transfer=p.getByRole('button',{name:'Перенести в аккаунт',exact:true})
      await transfer.waitFor()
      assert.equal(creates(),1)
      assert.deepEqual(savedIds(),[])
      // The guest transfers its history, then the full edition synchronizes
      // independently. Finish that request before leaving the catalogue.
      const [sync]=await Promise.all([
        p.waitForResponse(r=>r.url()===site+'/api/progress'&&r.request().method()==='PUT'&&
          r.frame().url().startsWith(site+'/full/')),
        transfer.click()
      ])
      assert.equal(sync.status(),200)
      assert.equal(await sync.finished(),null)
      assert.deepEqual(savedIds(),legacy)
    }
    if(loseCookie){
      await p.locator('#tester-login-key').waitFor()
      assert.match(await p.locator('.tester-login [role=alert]').innerText(),/cookie/i)
      assert.equal(await p.getByRole('button',{name:'Создать профиль по промокоду'}).count(),0)
      const before=db.prepare('SELECT count(*) n FROM users').get().n
      await p.locator('#tester-login-key').fill(secret)
      await p.locator('#tester-consent').check()
      await p.locator('.tester-login button[type=submit]').click()
      await p.waitForURL(u=>u.pathname==='/full/',{waitUntil:'domcontentloaded'})
      assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,before)
    }
    await p.waitForURL(u=>u.pathname==='/full/',{waitUntil:'domcontentloaded'})
    assert.ok(!p.url().includes(secret))
    return secret
  }
  const login=async(p,key,path='/#/account')=>{
    if(path)await p.goto(site+path)
    await p.locator('#tester-login-key,#tester-promo').waitFor()
    if(path?.startsWith('/full/'))assert.ok(await p.locator('#tester-login-key').isVisible())
    if(!await p.locator('#tester-login-key').count())await p.getByRole('button',{name:'Войти по личному ключу',exact:true}).click()
    await p.locator('#tester-login-key').fill(key)
    await p.locator('#tester-consent').check()
    await p.locator('.tester-login button[type=submit]').click()
    await p.waitForURL(u=>u.pathname==='/full/',{waitUntil:'domcontentloaded'})
    assert.ok(!p.url().includes(key))
  }
  const profile=async p=>await p.evaluate(async()=>(await (await fetch('/api/me',{cache:'no-store'})).json()).profile)
  const first=await page(320,690),p=first
  async function computers(page,member){
    const buttons=page.locator('#pick button')
    assert.deepEqual(await buttons.allTextContents(),['Mac M1 и новее','Linux x64','Windows x64','Телефон или планшет'])
    const grid=await buttons.evaluateAll(list=>list.map(b=>{const r=b.getBoundingClientRect();return [r.top,r.width,r.height]}))
    if(page.viewportSize().width<=560){
      assert.equal(grid[0][0],grid[1][0])
      assert.equal(grid[2][0],grid[3][0])
      assert.ok(grid[2][0]>grid[0][0]&&grid.every(([,w,h])=>Math.abs(w-grid[0][1])<=1&&h>=44))
    }
    for(const [id,words,dest] of [['mac','Mac с Intel','#/lab'],['linux','Debian','#/lab'],['win','Windows 11','#/lab'],['phone','телефоне','#/lesson/1']]){
      await page.locator('#pick [data-pc='+id+']').click()
      assert.ok((await page.locator('#works').textContent()).includes(words))
      assert.equal(await page.locator('#works a').getAttribute('href'),dest)
    }
    const support=page.locator('.asked details').filter({hasText:'Куда писать'})
    await support.locator('summary').click()
    assert.match(await support.innerText(),/чат[еа] группы/)
    assert.match(await support.locator('a').getAttribute('href'),/^mailto:/)
    await layout(page,member?'help-profile':'help-guest')
    await support.locator('summary').click()
    await page.evaluate(()=>window.scrollTo(0,0))
  }
  // The account form must remain usable while every web font is still
  // downloading. A stalled font used to leave invisible mobile copy.
  const slow=await page(375,812)
  let release,count=0
  const hold=new Promise(resolve=>{release=resolve})
  const faces=[]
  await slow.route(/\.woff2(?:\?|$)/,async route=>{
    count++
    await hold
    await route.continue()
  })
  try{
    await slow.goto(site+'/#/order',{waitUntil:'domcontentloaded'})
    const promo=slow.locator('#tester-promo')
    await promo.waitFor()
    await promo.fill('sample')
    assert.equal(await promo.inputValue(),'sample')
    faces.push(...await slow.evaluate(()=>[...document.fonts].map(f=>[f.family,f.display])))
    await slow.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1)
  }finally{
    release()
    await slow.evaluate(()=>document.fonts.ready)
    await slow.context().close()
  }
  assert.ok(count>0&&faces.length>0)
  assert.deepEqual(faces.filter(([,mode])=>mode!=='swap'),[])
  console.log(engine,'tester input usable with fonts pending',count)
  await p.goto(site+'/')
  await p.getByRole('link',{name:'Получить доступ',exact:true}).first().waitFor()
  await layout(p,'guest')
  await computers(p,false)
  const faq=p.locator('details').filter({hasText:'Как открыть все 67 занятий?'})
  await faq.locator('summary').click()
  await faq.getByRole('link',{name:'войди по нему'}).click()
  await p.locator('#tester-login-key').waitFor()
  await layout(p,'return')
  await p.goto(site+'/')
  await p.getByRole('link',{name:'Получить доступ',exact:true}).first().click()
  await p.locator('#tester-promo').waitFor()
  await layout(p,'signup')
  // A former guest can have a lesson from the previously open catalogue.
  await p.evaluate(({key,ids})=>localStorage.setItem(key,JSON.stringify({
    history:ids.map(id=>({id,time:id*1000})),steps:{3:515},last:ids.at(-1)
  })),{key:historyKey,ids:legacy})
  const k=await create(p,p.url().slice(site.length))
  const id=await profile(p)
  assert.ok(id)
  await p.goto(site+'/full/')
  await p.locator('#pick button').first().waitFor({state:'attached'})
  await computers(p,true)
  await p.goto(site+'/full/#/profile')
  await p.locator('.cb-who .ac-state[data-now="in"]').waitFor()
  assert.deepEqual(savedIds(),legacy)
  assert.deepEqual(await localIds(p),legacy)
  await layout(p,'profile')
  const app=p.locator('.cb-two li').filter({hasText:'Своё приложение'})
  assert.equal(await app.locator('a').getAttribute('href'),'#/dev')
  assert.equal(await app.locator('b').innerText(),'0 из 3')
  assert.equal(await p.getByText('Учебная оплата',{exact:true}).count(),0)
  assert.equal(await p.getByText('Мой заказ',{exact:true}).count(),0)
  const q=await page(1366)
  await login(q,k,'/full/#/lesson/47')
  await q.waitForURL(url=>url.pathname==='/full/'&&url.hash.startsWith('#/lesson/47'))
  await q.locator('.sc-guide .sc-instruction').first().waitFor()
  await q.locator('.sc-term form').first().waitFor()
  assert.equal(await profile(q),id)
  assert.deepEqual(await localIds(q),legacy)
  assert.deepEqual(savedIds(),legacy)
  console.log(engine,'guest history held until transfer, 3 records in SQLite and an independent browser OK')
  const material=await q.request.get(site+'/full/assets/'+asset,{maxRedirects:0})
  assert.equal(material.status(),200)
  assert.match(material.headers()['cache-control'],/no-store/)
  await layout(q,'lesson')
  const link=createAccountLink({site:port})
  const code=(await link.manage('start')).code
  const side=p.locator('.cb-lab')
  await side.locator(':scope > summary').click()
  await side.locator('input').fill(code)
  await side.locator('form button[type=submit]').click()
  await side.getByText(id.slice(0,5),{exact:true}).waitFor()
  assert.equal((await link.manage('refresh')).profile,id.slice(0,5))
  assert.equal((await link.manage('confirm')).state,'active')
  const task=tasks.find(t=>t.n===5)
  await link.check(task,'check',async()=>({installing:false,passed:Object.keys(task.checks)}),()=>true)
  await side.getByRole('button',{name:'Обновить статус'}).click()
  assert.equal(db.prepare("SELECT count(*) n FROM lab_attempts WHERE status='review'").get().n,1)
  await side.getByText('0 из 47',{exact:true}).waitFor()
  console.log(engine,'shared invite to separate profile, second browser, lesson 47, bound Lab and pending task OK')
  for(let i=1;i<5;i++){
    const user=await page(i===1?390:i===2?1366:850)
    let path=i===1?'/#/order?next=%2Fnet%2F9':'/#/order'
    if(i>2){
      await user.goto(site+'/#/lesson/'+i+'?lab=1')
      const task=user.locator('.vm-room')
      await task.locator('summary').waitFor()
      assert.equal(await task.locator('details').count(),1)
      const enter=task.getByRole('link',{name:'Войти или создать профиль'})
      path=await enter.getAttribute('href')
      assert.equal(path,'/#/order?next=/lesson/'+i+'%3Flab%3D1')
      await enter.press('Enter')
      await user.locator('#tester-promo').waitFor()
    }
    const token=await create(user,path,i===2)
    if(i===1)await user.waitForURL(u=>u.hash.startsWith('#/net/9'))
    if(i>2){
      await user.waitForURL(u=>u.hash==='#/lesson/'+i+'?lab=1')
      const task=user.locator('.vm-room')
      await task.locator('a[href="#/profile"]').waitFor()
      await task.locator('summary').press('Enter')
      await task.locator('details[open] pre').first().waitFor()
      assert.equal(await task.locator('details').count(),1)
      assert.match(await task.innerText(),i===3?/DB_HOST=localhost/:/photo3\.gif/)
    }
    const member=await profile(user)
    assert.ok(member&&member!==id)
    assert.deepEqual(await localIds(user),[])
    assert.ok(token!==k)
    if(i===2){
      // Reuse the cookie-recovery account. A fresh browser must resume the
      // actual exercise from the server without granting a completed lesson.
      const before=creates()
      await user.getByRole('link',{name:'Начать урок 1',exact:true}).click()
      await user.getByRole('img',{name:'Шаг 1 из 7',exact:true}).waitFor()
      const field=user.getByRole('textbox',{name:'Команда Linux'})
      await field.fill('salam')
      await field.press('Enter')
      await user.getByRole('img',{name:'Шаг 2 из 7',exact:true}).waitFor()
      await user.goto(site+'/full/#/profile?leave=1')
      await user.getByRole('group',{name:'Выход'}).getByRole('button',{name:'Выйти',exact:true}).click()
      await user.waitForURL(u=>u.pathname==='/',{waitUntil:'domcontentloaded'})
      assert.equal((await user.request.get(site+'/full/',{maxRedirects:0})).status(),401)
      const back=await page(1366)
      await login(back,token,'/#/account?login=key')
      assert.equal(await profile(back),member)
      assert.equal(creates(),before)
      await back.getByRole('link',{name:'Продолжить урок 1',exact:true}).click()
      await back.getByRole('img',{name:'Шаг 2 из 7',exact:true}).waitFor()
      assert.match(await back.locator('.sc-instruction').innerText(),/Имя сервера/)
      assert.deepEqual(await localIds(back),[])
      assert.deepEqual(savedIds(),legacy)
      await back.context().close()
      console.log(engine,'lesson 1, first command, sign-out and key login in a fresh browser resumed step 2 OK')
    }
    await user.context().close()
  }
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,5)
  const limit=await page(390)
  await limit.goto(site+'/#/account')
  await limit.locator('#tester-promo').fill(invite)
  await limit.locator('#tester-consent').check()
  await limit.locator('.tester-login button[type=submit]').click()
  await limit.locator('.tester-login [role=alert]').waitFor()
  assert.equal(await limit.getByRole('button',{name:'Создать профиль по промокоду'}).count(),0)
  await layout(limit,'limit')
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,5)
  await limit.locator('#tester-login-key').waitFor()
  await limit.locator('#tester-consent').waitFor()
  const signIn=limit.locator('.tester-login').getByRole('button',{name:'Войти',exact:true})
  await signIn.waitFor()
  await signIn.focus()
  await signIn.click({trial:true})
  await layout(limit,'limit-action')
  await login(limit,k,null)
  assert.equal(await profile(limit),id)
  console.log(engine,'FAQ, copied key, manual fallback, 6th returns with key on the same form OK')
  await p.goto(site+'/full/#/profile?leave=1')
  await p.getByRole('button',{name:'Выйти на всех устройствах',exact:true}).click()
  await p.waitForURL(url=>url.pathname==='/',{waitUntil:'domcontentloaded'})
  await p.getByRole('link',{name:'Получить доступ',exact:true}).first().waitFor()
  assert.equal((await q.request.get(site+'/full/assets/'+asset,{maxRedirects:0})).status(),401)
  await assert.rejects(link.manage('refresh'),{status:401})
  await q.waitForURL(url=>url.pathname==='/',{timeout:17000})
  assert.equal(reports.filter(([,path])=>/course-price|^\/api\/(order|email|login)/.test(path)).length,4)
  assert.deepEqual(external,[])
  assert.deepEqual(errors,[])
  console.log(engine,'5 profiles, 6th refused, recovery, sign-out everywhere, no provider calls OK')
}finally{
  await browser?.close()
  api?.close()
  socket.closeAllConnections()
  await new Promise(resolve=>socket.close(resolve))
  db.close()
}
