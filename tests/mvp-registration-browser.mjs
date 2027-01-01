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
  fetch:async(url,{body,headers})=>{
    if(url.href==='https://oauth.yandex.ru/token'){
      const code=body.get('code')
      assert.ok(['first','second'].includes(code))
      return Response.json({access_token:'local-'+code})
    }
    assert.equal(url.href,'https://login.yandex.ru/info?format=json')
    assert.match(headers.Authorization,/^OAuth local-(first|second)$/)
    return Response.json({client_id:'school',psuid:headers.Authorization.slice(6)})
  }}
const socket=createServer(),errors=[],outside=[],calls=[]
let api,browser,redirects=0,time=Date.now(),delayConfirmation=false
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
  const start=providers=>createTesterSite({site,free:join(root,'free/web'),full:join(root,'full/web'),
    db,pepper,settings,students:providers,now:()=>time})
  api=start({...students,sendCode:undefined})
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
      const target=code=>site+'/api/login/done?code='+code+'&amp;state='+encodeURIComponent(state)
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
      res.end('<a href="'+target('first')+'">Вернуться на сайт</a><a href="'+target('second')+'">Другой ученик</a>')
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
    if(path==='/api/login/confirm'&&delayConfirmation){
      delayConfirmation=false
      time+=61_000
    }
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
            assert.deepEqual(url.searchParams.getAll('scope'),['login:info'])
            assert.equal(url.searchParams.has('optional_scope'),false)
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
  browser=await require('playwright')[engine].launch(engine==='chromium'?{channel:process.env.CHAT_CHANNEL||'chrome'}:{})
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
    assert.equal((await p.request.get(site+'/api/lab',{headers:{'X-Profile':me.profile}})).status(),401)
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
  const saved='cyborg.linux.path.v1'
  const history=p=>p.evaluate(name=>JSON.parse(localStorage.getItem(name)).history.map(row=>row.id),saved)
  async function guestLesson(p,id){
    await p.goto(site+'/')
    await p.evaluate(([name,id])=>localStorage.setItem(name,JSON.stringify({history:[{id,time:id*1000}],last:id})),[saved,id])
  }
  async function yandex(p,identity='first'){
    await agree(p).check()
    await p.locator('.ac-yandex').click()
    await p.waitForURL(u=>u.origin===provider&&u.pathname==='/authorize')
    await p.getByRole('link',{name:identity==='second'?'Другой ученик':'Вернуться на сайт'}).click()
  }
  // The first provider can go live while the email domain is still being verified.
  const first=await tab(375)
  await guestLesson(first,1)
  // The one-minute window expires after the callback, before confirmation.
  await first.goto(site+'/#/account?next=/lesson/3')
  delayConfirmation=true
  await yandex(first)
  await first.locator('.carry-note').filter({hasText:'Время входа истекло'}).waitFor()
  await first.locator('.sc[data-lesson="3"] #sc-in').waitFor()
  assert.equal(new URL(first.url()).hash,'#/lesson/3')
  assert.equal(delayConfirmation,false)
  assert.equal((await who(first)).in,false)
  assert.deepEqual(await history(first),[1])
  assert.ok(!calls.includes('PUT /api/progress'))
  for(const name of ['users','sessions','progress','consents']){
    assert.equal(students.db.prepare('SELECT count(*) n FROM '+name).get().n,0,name)
  }
  assert.equal(count(),0)
  console.log(engine,'expired login confirmation, lesson 3 and guest progress retained, no session')
  await first.goto(site+'/#/account')
  await first.locator('.ac-yandex').waitFor()
  await checkConsent(first.locator('.ac-student'))
  await first.getByRole('checkbox',{name:/Мне 14 лет или больше/}).waitFor()
  assert.equal(await first.locator('#ac-email,#tester-promo').count(),0)
  assert.equal(await first.getByRole('link',{name:'Вход для тестеров'}).count(),1)
  await inspect(first,'yandex-only')
  await first.getByRole('link',{name:'Условия',exact:true}).click()
  const policy=first.getByRole('dialog')
  await policy.getByText(/логин, имя, фамилию и пол/).waitFor()
  assert.doesNotMatch(await policy.innerText(),/одноразового кода/)
  await first.keyboard.press('Escape')
  await policy.waitFor({state:'hidden'})
  assert.equal(await agree(first).isChecked(),false)
  await yandex(first)
  await first.getByRole('button',{name:'Перенести в аккаунт'}).click()
  const original=await profile(first)
  await first.locator('.cb-who .ac-state[data-now="in"]').waitFor()
  const student=students.db.prepare('SELECT id FROM users').get().id
  const confirmations=()=>calls.filter(r=>r==='GET /api/login/confirm').length
  assert.equal(count(),0)
  assert.equal(redirects,2)
  assert.equal(confirmations(),2)
  await first.context().close()
  // Same provider, distinct identities. Declining a later transfer must
  // preserve the account on the server and the guest's work after logout.
  async function device(identity,expected,lesson,choice){
    const p=await tab(375)
    if(lesson)await guestLesson(p,lesson)
    if(lesson===2)await p.evaluate(()=>localStorage.setItem('cyborg.linux.net.v1',
      JSON.stringify({done:{1:1000,5:1100},last:1})))
    await p.goto(site+'/#/account')
    let reads=0,writes=0,releaseTopics
    const failures=choice==='Не переносить'?2:1
    if(choice)await p.route('**/api/progress',route=>{
      if(route.request().method()==='PUT')writes++
      if(route.request().method()==='GET'&&++reads<=failures)return route.fulfill({status:503,body:''})
      return route.continue()
    })
    await yandex(p,identity)
    if(choice){
      if(failures===2){
        const status=p.locator('.ac-state[data-now="limited"]').first()
        await status.waitFor()
        assert.match(await status.innerText(),/не удалось загрузить прогресс аккаунта/i)
        assert.ok(await p.getByRole('button',{name:'Выйти',exact:true}).first().isVisible())
        assert.equal(reads,2)
        assert.equal(writes,0)
        assert.deepEqual(await history(p),[lesson])
        await inspect(p,'transfer-offline',['.cb-who b','.tr-who b'])
        await p.reload()
      }
      const decision=p.getByRole('button',{name:choice,exact:true})
      await decision.waitFor()
      assert.equal(reads,failures+1)
      assert.equal(writes,0)
      assert.deepEqual(await history(p),[lesson])
      if(failures===2){
        // The account and exit controls must work while the progress map
        // is still loading. Its first render must use the restored history.
        const topics=new Promise(resolve=>{releaseTopics=resolve})
        await p.route('**/assets/assessment-*.js',async route=>{
          await topics
          await route.continue()
        })
      }
      await decision.click()
    }
    const owner=await profile(p)
    await p.locator('.cb-who .ac-state[data-now="in"]').waitFor()
    if(releaseTopics){
      assert.equal(await p.locator('.cb-course progress').count(),0)
      releaseTopics()
    }
    assert.deepEqual(await history(p),expected)
    const count=identity==='second'?2:1
    const menu=p.locator('#root .tr-me').first()
    assert.equal(await menu.locator('.tr-who small').textContent(),'Пройдено '+count+' из 7')
    assert.match(await menu.getAttribute('aria-label'),new RegExp('Пройдено '+count+' из 7'))
    assert.deepEqual(await p.locator('.cb-course progress').first().evaluate(el=>[el.value,el.max]),[count,7])
    if(identity==='second'){
      assert.notEqual(owner,original)
      assert.equal((await p.request.get(site+'/api/progress',{headers:{'X-Profile':original}})).status(),409)
    }
    if(choice==='Не переносить'){
      await p.getByRole('button',{name:'Выйти',exact:true}).click()
      const signedOut=p.waitForEvent('load')
      await p.getByRole('group',{name:'Выход'}).getByRole('button',{name:'Выйти',exact:true}).click()
      await signedOut
      await p.waitForURL(site+'/#start')
      assert.equal((await who(p)).in,false)
      assert.deepEqual(await history(p),[lesson])
    }
    await p.context().close()
    return owner
  }
  const another=await device('second',[2],2,'Перенести в аккаунт')
  assert.equal(await device('second',[2],1,'Не переносить'),another)
  assert.equal(await device('first',[1]),original)
  assert.equal(await device('second',[2]),another)
  assert.equal(count(),0)
  assert.equal(students.db.prepare('SELECT count(*) n FROM users').get().n,2)
  assert.equal(calls.some(r=>r.includes('/api/email/')),false)
  const signIns=redirects
  assert.equal(signIns,6)
  assert.equal(confirmations(),signIns)
  api.close()
  api=start(students)
  console.log(engine,'Yandex only, separate profiles, guest transfer and refusal, clean devices, no email or tester seats used')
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
    if(width===320){
      await block(p).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await checkVisible(block(p),1,'compact invitation after scroll')
    }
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
  const progress=()=>students.db.prepare('SELECT data FROM progress WHERE user=?').get(student)?.data
  const beforeTransfer=progress()
  const y=await tab(375)
  await guestLesson(y,3)
  await y.goto(site+'/#/account')
  await y.locator('.ac-yandex').click()
  await y.locator('#ac-miss').waitFor()
  assert.equal(redirects,signIns)
  await yandex(y)
  const carry=y.getByRole('button',{name:'Перенести в аккаунт',exact:true})
  await carry.waitFor()
  assert.equal(progress(),beforeTransfer,'No change to the saved lessons until the learner confirms')
  const transfer=y.waitForResponse(r=>r.url()===site+'/api/progress'&&r.request().method()==='PUT')
  await carry.click()
  assert.equal((await transfer).status(),200)
  const linked=await profile(y)
  assert.equal(linked,original)
  assert.deepEqual(JSON.parse(progress()).data[saved].history.map(row=>row.id),[1,3])
  assert.equal(redirects,signIns+1)
  assert.equal(confirmations(),signIns+1)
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
  assert.deepEqual(await history(second),[1,3])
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
  assert.equal(students.db.prepare('SELECT count(*) n FROM users').get().n,5)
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
