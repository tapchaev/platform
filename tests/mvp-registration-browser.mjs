// Two sign-in paths in the same shipping bundle. No production host,
// invitation, mailbox, OAuth redirect, or merchant is touched.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openBase} from '../server/accounts.mjs'
import {openStudentStore} from '../server/student-store.mjs'
import {inviteDigest} from '../server/testers.mjs'
import {createTesterSite} from '../server/tester-site.mjs'
const require=createRequire(import.meta.url)
const {PILOT_DIR:root,MVP_SHOTS:shots,CHAT_BROWSER:engine='chromium'}=process.env
if(!root)throw Error('Set PILOT_DIR to the local app fixture')
const random=()=>randomBytes(32).toString('hex')
const dir=mkdtempSync(join(tmpdir(),'student-'))
const db=openBase(':memory:'),pepper=random(),invite=random(),mail=[]
const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,invite),limit:5}
const students={pepper:random(),client:'school',secret:random(),
  sendCode:async(to,code)=>{assert.match(to,/@example\.test$/);mail.push({to,code})},
  fetch:async url=>{
    if(url.href==='https://oauth.yandex.ru/token')return Response.json({access_token:'local'})
    assert.equal(url.href,'https://login.yandex.ru/info?format=json')
    return Response.json({client_id:'school',psuid:'local-identity'})
  }}
const socket=createServer(),errors=[],outside=[],calls=[]
let api,browser,redirects=0,time=Date.now()
const count=()=>db.prepare('SELECT issued FROM tester_counts').get().issued
try{
  writeFileSync(join(dir,'.first-run'),'students-2027\n')
  students.db=openStudentStore(dir,students)
  socket.listen(0,'127.0.0.1')
  await once(socket,'listening')
  const site='http://127.0.0.1:'+socket.address().port
  const provider='http://localhost:'+socket.address().port
  const guest=readFileSync(join(root,'../public/web/index.html'))
  const nginx=readFileSync(join(root,'../public/deploy/nginx.conf'),'utf8')
  const referrer=nginx.match(/^\s*add_header Referrer-Policy ([\w-]+) always;/m)?.[1]
  assert.ok(referrer,'Missing policy for the real guest form')
  api=createTesterSite({site,free:join(root,'free/web'),full:join(root,'full/web'),db,pepper,settings,students,now:()=>time})
  socket.on('request',(req,res)=>{
    const path=req.url.split('?')[0]
    // A real navigation away from the course. The identity service has a
    // different host, sees no course cookies and never leaves loopback.
    if('http://'+req.headers.host===provider){
      if(path!=='/authorize'){res.writeHead(404);res.end();return}
      assert.equal(req.method,'GET')
      assert.equal(req.headers.cookie,undefined)
      assert.equal(req.headers.referer,undefined)
      const state=new URL(req.url,provider).searchParams.get('state')
      assert.ok(state)
      const target=site+'/api/login/done?code=ok&amp;state='+encodeURIComponent(state)
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
      res.end('<a href="'+target+'">Вернуться на сайт</a>')
      return
    }
    // In the released site nginx serves the static guest entry, while the
    // accounts service serves /api/ and /full/. Keep that boundary here.
    if(path==='/'&&req.method==='GET'&&'http://'+req.headers.host===site){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'Referrer-Policy':referrer,'Cross-Origin-Resource-Policy':'same-origin'})
      res.end(guest)
      return
    }
    calls.push(req.method+' '+path)
    if(path==='/api/login'){
      assert.equal(req.headers.origin,site,'Consent must be posted from the course origin')
      // Inspect the redirect from the actual application before it reaches
      // the browser. Only the provider's origin is replaced.
      const write=res.writeHead
      res.writeHead=function(code,headers){
        if(code===303&&headers.Location){
          const url=new URL(headers.Location)
          if(url.origin!==site){
            assert.equal(url.href.split('?')[0],'https://oauth.yandex.ru/authorize')
            assert.equal(url.searchParams.get('redirect_uri'),site+'/api/login/done')
            assert.equal(url.searchParams.get('code_challenge_method'),'S256')
            headers.Location=provider+url.pathname+url.search
            redirects++
          }
        }
        return write.call(this,code,headers)
      }
    }
    api.emit('request',req,res)
  })
  browser=await require('playwright')[engine].launch(engine==='chromium'?{channel:'chrome'}:{})
  if(shots)mkdirSync(shots,{recursive:true})
  async function tab(width){
    const context=await browser.newContext({viewport:{width,height:width===320?720:width===375?812:930},reducedMotion:'reduce',serviceWorkers:'block'})
    const p=await context.newPage()
    p.setDefaultTimeout(7500)
    await p.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin===site||url.origin===provider||['data:','blob:'].includes(url.protocol))return route.continue()
      outside.push(url.origin)
      return route.abort()
    })
    if(process.env.PILOT_AXE)await p.addInitScript({path:require.resolve('axe-core/axe.min.js')})
    p.on('pageerror',err=>errors.push(err.message.slice(0,125)))
    return p
  }
  async function inspect(p,name,mask=[]){
    await p.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' viewport')
    if(shots){
      const width=p.viewportSize().width
      await p.screenshot({path:join(shots,width+'-'+name+'-b.png'),animations:'disabled',
        mask:mask.map(selector=>p.locator(selector)),maskColor:'#2b4a51'})
    }
    if(process.env.PILOT_AXE){
      const violations=await p.evaluate(async()=>{
        const result=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})
        return result.violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>[v.id,v.nodes.map(n=>n.target)])
      })
      assert.deepEqual(violations,[],name+' accessibility '+JSON.stringify(violations))
    }
  }
  const who=async p=>(await p.request.get(site+'/api/me')).json()
  const submit=p=>p.locator('.ac-mail button[type=submit]')
  const agree=p=>p.locator('.ac-entry input[type=checkbox][required]')
  const block=p=>p.locator('.tester-login button[type=submit]')
  const profile=async p=>{
    await p.waitForURL(u=>u.pathname==='/'&&u.hash.startsWith('#/profile'))
    await p.locator('.tr-menu').first().waitFor({state:'attached'})
    const me=await who(p)
    assert.ok(me.profile&&me.in&&!me.tester)
    assert.equal((await p.request.head(site+'/full/')).status(),401)
    await p.locator('a[href*="/full/"]:visible').count().then(n=>assert.equal(n,0))
    return me.profile
  }
  async function checkConsent(form){
    const options=form.getByRole('checkbox')
    assert.equal(await options.count(),2)
    assert.deepEqual(await options.evaluateAll(items=>items.map(el=>[el.required,el.checked])),[[true,false],[false,false]])
    assert.equal(await form.getByRole('checkbox',{name:/90 дней.*по желанию/i}).count(),1)
  }
  async function checkVisible(controls,count,place){
    const seen=await controls.evaluateAll(fields=>fields.map(el=>{
      const box=el.getBoundingClientRect(),x=box.left+box.width/2
      return [el.id||el.textContent.trim(),[box.top+2,box.bottom-2].every(y=>el.contains(document.elementFromPoint(x,y)))]
    }))
    assert.equal(seen.length,count)
    assert.deepEqual(seen.filter(([,visible])=>!visible),[],place+' sign-in control behind the navigation')
  }
  for(const width of [320,375,1440]){
    const p=await tab(width)
    await p.goto(site+'/')
    await p.locator('.tr-in:visible').first().click()
    await p.locator('#ac-email').waitFor()
    await p.locator('.ac-yandex').waitFor()
    assert.equal(await p.locator('#tester-promo').count(),0)
    await checkConsent(p.locator('.ac-student'))
    await inspect(p,'register')
    if(width===320){
      for(const height of [640,681,701,705,721,720]){
        await p.setViewportSize({width,height})
        if(height===640)await inspect(p,'compact')
        await checkVisible(p.locator('.ac-student :is(.ac-yandex,#ac-email,.ac-mail button[type=submit])'),3,width+'×'+height)
      }
      console.log(engine,'320px sign-in controls visible at heights 640, 681, 701, 705, 721 and 720')
    }
    await p.getByRole('link',{name:'Вход для тестеров'}).click()
    await p.locator('#tester-login-key').waitFor()
    await checkConsent(p.locator('.tester-login'))
    await inspect(p,'return')
    if(width>=375)await checkVisible(block(p),1,width+' key')
    await p.getByRole('button',{name:'Создать профиль по промокоду'}).click()
    await p.locator('#tester-promo').waitFor()
    await checkConsent(p.locator('.tester-login'))
    await inspect(p,'promo')
    if(width>=375)await checkVisible(block(p),1,width+' promo')
    await p.getByRole('link',{name:'Обычный вход и регистрация'}).click()
    const address='learner'+width+'@example.test'
    await p.locator('#ac-email').fill(address)
    const n=mail.length
    await submit(p).click()
    await p.locator('#ac-miss').waitFor()
    assert.equal(mail.length,n)
    await agree(p).check()
    await submit(p).click()
    await p.locator('#ac-code').waitFor()
    assert.equal(mail.length,n+1)
    assert.equal(mail.at(-1).to,address)
    assert.equal(await p.locator('output:visible').count(),0)
    assert.ok(!(await p.locator('.ac-entry').innerText()).includes(mail.at(-1).code))
    await inspect(p,'code')
    await p.locator('#ac-code').fill(mail.at(-1).code==='000000'?'111111':'000000')
    await submit(p).click()
    await p.locator('#ac-mail-error').waitFor()
    await p.locator('#ac-code').fill(mail.at(-1).code)
    await p.locator('#ac-code').press('Enter')
    const id=await profile(p)
    await p.reload()
    assert.equal(await profile(p),id)
    assert.equal(count(),0)
    await p.goto(site+'/#/order')
    await p.locator('a[href="#/profile?leave=1"]:visible').first().waitFor()
    assert.equal(await p.locator('#tester-promo').count(),0)
    await p.context().close()
    console.log(engine,width,'email, consent, retry, reload, access separation OK')
  }
  const y=await tab(375)
  const saved='cyborg.linux.path.v1'
  await y.goto(site+'/')
  await y.evaluate(name=>localStorage.setItem(name,JSON.stringify({history:[{id:1,time:1000}],last:1})),saved)
  await y.goto(site+'/#/account')
  await y.locator('.ac-yandex').click()
  await y.locator('#ac-miss').waitFor()
  assert.equal(redirects,0)
  await agree(y).check()
  await y.locator('.ac-yandex').click()
  await y.waitForURL(u=>u.origin===provider&&u.pathname==='/authorize')
  await y.getByRole('link',{name:'Вернуться на сайт'}).click()
  const carry=y.getByRole('button',{name:'Перенести в аккаунт',exact:true})
  await carry.waitFor()
  assert.equal(students.db.prepare('SELECT count(*) n FROM progress').get().n,3)
  await carry.click()
  const linked=await profile(y)
  assert.equal(redirects,1)
  assert.ok(calls.includes('GET /api/login/confirm'))
  assert.equal(count(),0)
  await y.locator('summary').filter({hasText:'Вход по почте'}).click()
  await y.locator('.ac-mail-consent').check()
  await y.locator('#ac-email').fill('linked@example.test')
  await submit(y).click()
  await y.locator('#ac-code').waitFor()
  await y.locator('#ac-code').fill(mail.at(-1).code)
  await submit(y).click()
  await y.getByText('Почта привязана.',{exact:false}).first().waitFor()
  assert.equal((await who(y)).emailLinked,true)
  await y.context().close()
  time+=61000
  const second=await tab(1440)
  await second.goto(site+'/#/account')
  await agree(second).check()
  await second.locator('#ac-email').fill('linked@example.test')
  await submit(second).click()
  await second.locator('#ac-code').waitFor()
  await second.locator('#ac-code').fill(mail.at(-1).code)
  await submit(second).click()
  assert.equal(await profile(second),linked)
  await second.locator('.cb-who .ac-state[data-now="in"]').waitFor()
  assert.deepEqual(await second.evaluate(name=>JSON.parse(localStorage.getItem(name)).history.map(row=>row.id),saved),[1])
  assert.equal(count(),0)
  await second.context().close()
  console.log(engine,'consented transfer, Yandex profile linked by email and restored on a different device OK')
  const a=await tab(375)
  await a.goto(site+'/#/order')
  await a.locator('#tester-promo').fill(invite)
  await a.locator('#tester-consent').check()
  await block(a).click()
  const key=await a.locator('#tester-key').inputValue()
  await inspect(a,'key',['#tester-key'])
  const words=await a.locator('.tester-login').innerText()
  assert.match(words,/Без ключа после выхода восстановить профиль не получится/)
  assert.doesNotMatch(words,/Сохрани ключ и отметь ниже/)
  assert.equal(count(),0)
  await a.locator('#tester-saved').check()
  await block(a).click()
  await a.waitForURL(u=>u.pathname==='/full/'&&u.hash.startsWith('#/courses'))
  await a.locator('.tr-menu').first().waitFor({state:'attached'})
  assert.ok((await who(a)).tester)
  await inspect(a,'opened')
  assert.equal(count(),1)
  await a.context().close()
  const b=await tab(375)
  await b.goto(site+'/#/account?login=key')
  await b.locator('#tester-login-key').fill(key)
  await b.locator('#tester-consent').check()
  await block(b).click()
  await b.waitForURL(u=>u.pathname==='/full/')
  assert.equal(count(),1)
  assert.ok((await who(b)).tester)
  assert.equal(students.db.prepare('SELECT count(*) n FROM users').get().n,4)
  assert.deepEqual(outside,[])
  assert.deepEqual(errors,[])
  assert.equal(calls.some(r=>r.includes('/api/order')),false)
  console.log(engine,'Yandex callback, one invitation, return by key, no external requests or payments OK')
}finally{
  await browser?.close()
  api?.close()
  socket.close()
  db.close()
  students.db?.close()
  rmSync(dir,{recursive:true,force:true})
}
