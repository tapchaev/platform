// Run separately with the project's pinned Playwright and axe-core (docs/tools.md).
// All requests are fulfilled from memory or rejected. No listener, VM,
// pilot process, SSH endpoint, production console or installer is used.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const require=createRequire(import.meta.url)
const engines=require('playwright'),engine=process.env.CHAT_BROWSER||'chromium'
assert(['chromium','webkit','firefox'].includes(engine))
const home=mkdtempSync(join(tmpdir(),'cyberobarg-offline-ui-')),folder=join(home,'bundle')
const env={HOME:home,PATH:process.env.PATH,TMPDIR:home}
const stage=fileURLToPath(new URL('../lab/practice-only/desktop/stage.py',import.meta.url))
const web='http://127.0.0.1:59010',agent='http://127.0.0.1:59011',site='http://127.0.0.1:4173'
const logs=[],unexpected=[],operations=[],calls=[]
let browser,ready=false,receipt=null,passed=4,failure='LAB-SERVICE'
const diagnostics=[
  ['LAB-ARCH','Windows x64','unsupported'],
  ['LAB-FILES','комплект Lab','package'],
  ['LAB-INSTALL','Открой VirtualBox','virtualbox'],
  ['LAB-RELEASE','версии 7.2','version'],
  ['LAB-DAEMON','Служба VirtualBox','service'],
  ['LAB-DRIVER','драйвер','driver']
]
try{
  execFileSync('python3',['-I','-B','-S',stage,folder,'--site-port','4173','--web-port','59010','--agent-port','59011'],{cwd:home,env})
  const read=name=>readFileSync(join(folder,name))
  const workDataset=read('lab/pilot/lessons.mjs').toString()
  const tasks=JSON.parse(workDataset.slice(workDataset.indexOf('=')+1))
  let work=tasks.find(t=>t.n===22),serial=0,action,interrupted=false,carryVerification=false
  assert.equal(work.id,45)
  const protocol='daymayr-practice-47-v1-59010-59011'
  const state=()=>({lessons:[work],version:'7.2',ram:16,platform:'linux',busy:null,phones:false,
    project:{switchLessons:[],servers:[],blocked:{}},
    vms:work.ids.map((id,i)=>({id,ready:true,state:'running',os:'ubuntu',ip:'192.0.2.'+(i+1),title:id,disks:[],ram:2,size:20})),
    notice:receipt?{n:work.n,action,serial,ok:!interrupted,text:interrupted?'Связь прервалась.':'Проверка завершена.'}:null,
    checks:receipt?{[work.n]:receipt}:{}})
  if(process.platform==='darwin'&&engine!=='chromium'){
    env.CFFIXED_USER_HOME=home
    // macOS may add protected home folders to an empty temporary profile.
    for(const dir of ['Documents','Downloads','Library/Application Support'])mkdirSync(join(home,dir),{recursive:true})
  }
  const chrome={channel:'chrome',args:['--disable-background-networking',
    '--disable-sync','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND']}
  browser=await engines[engine].launch({headless:true,env,...(engine==='chromium'?chrome:{})})
  // WebKit and Firefox reject the first navigation in offline mode before
  // the route handler below can supply the in-memory document.
  const context=await browser.newContext({serviceWorkers:'block',offline:engine==='chromium',locale:'ru-RU'})
  // axe defaults to the current origin. The embedded panel has its own port,
  // so pair only these two test origins for the audit's frame messages.
  const axeSource=readFileSync(require.resolve('axe-core/axe.min.js'),'utf8')
  await context.addInitScript({content:axeSource+`
    ;axe.configure({allowedOrigins:[location.origin==='${web}'?'${agent}':'${web}']})
  `})
  // Never read or replace the system clipboard. Only this in-memory stand-in
  // receives explicit copy requests.
  await context.addInitScript(()=>{
    window.testCopies=[]
    const timer=window.setTimeout.bind(window)
    window.setTimeout=(fn,ms,...args)=>timer(fn,window.shortenWatchdog&&ms===9000?80:ms,...args)
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.holdCopy)await new Promise(resolve=>{window.unlockCopy=resolve})
      if(window.denyCopy)throw new DOMException('Denied','NotAllowedError')
      window.testCopies.push(text)
    }}})
  })
  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url(),path=new URL(url).pathname
    calls.push(url)
    const respond=(body,contentType='text/html; charset=utf-8')=>route.fulfill({body,contentType})
    if(url===web+'/')return respond(read('web/index.html'))
    if(url===site+'/'&&req.isNavigationRequest())return respond('<!doctype html><meta charset="utf-8"><h1>Критерии проверки</h1>')
    if(url===web+'/lab-status'){
      const privateText='Fake Person · /home/test/private · example@example.test · terminal output · 192.0.2.8'
      if(!ready&&failure==='LAB-APP')return respond(privateText)
      const diagnosis=diagnostics.find(([code])=>code===failure)?.[2]
      return route.fulfill({json:{agent:true,protocol:!ready&&failure==='LAB-SERVICE'?privateText:protocol,
        virtualbox:ready||(!diagnosis&&failure!=='LAB-VBOX'),diagnosis:diagnosis||privateText,version:privateText,build:privateText}})
    }
    if(url===agent+'/embed/'+work.n){
      if(!ready&&failure==='LAB-TIMEOUT')return respond('<!doctype html><html lang="ru"><title>Имитация паузы</title><body><main>Ожидание</main></body></html>')
      return respond(read('lab/pilot/view.html').toString().replace('@@NONCE@@','fake').replace('<body>','<body class="embedded" data-parents="'+web+'">'))
    }
    if(url===agent+'/app.js')return respond(read('lab/pilot/app.js'),'application/javascript')
    if(url===agent+'/styles.css')return respond(read('lab/pilot/styles.css'),'text/css')
    if(url===agent+'/golos-text-latin.woff2'||url===agent+'/golos-text-cyrillic.woff2')
      return respond(read('assets/ascent'+path),'font/woff2')
    if(url===agent+'/api/state'&&req.method()==='GET'&&req.headers()['x-daymayr']==='fake')return route.fulfill({json:state()})
    if(url===agent+'/api/action'&&req.method()==='POST'&&req.headers()['x-daymayr']==='fake'){
      const input=req.postDataJSON()
      operations.push(input)
      const restart=work.restartCheck&&input.action===(work.n===49?'verify-shop':'verify-restart')
      if(input.n===work.n&&(input.action==='check'||restart)){
        action=input.action
        serial++
        receipt={time:Date.now()+serial*1000,passed:Object.keys(work.checks).slice(0,passed),
          installing:false,verified:restart||carryVerification}
        return route.fulfill({json:{serial}})
      }
    }
    if(url===agent+'/cabinet/22'){
      const icons=read('school/ascent/icons.svg').toString().replaceAll('id="','id="lc-')
      return respond(read('lab/pilot/desk/cabinet.html').toString().replace('@@NONCE@@','fake').replace('@@PARENTS@@',web).replace('<!--ICONS-->',()=>icons))
    }
    if(url===agent+'/aslan.webp')return respond(read('assets/ascent/aslan.webp'),'image/webp')
    if(url.startsWith(agent+'/')&&/^\/(?:(?:common|art|project|cabinet)\.js|(?:topology|cabinet)\.css|(?:client|host|storage)\.webp)$/.test(path)){
      return respond(read('lab/pilot/desk'+path),path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'image/webp')
    }
    if(url===agent+'/console/22'){
      return respond(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Имитация окна</title><body><main>Ожидание</main><script>
      addEventListener('message',e=>{
        if(e.source!==parent||e.origin!=='${web}'||e.data?.type!=='daymayr.desk.open'||e.data?.n!==22)return
        document.querySelector('main').textContent='Готово'
        parent.postMessage({type:'daymayr.desk.v1',action:'ready'},'${web}')
      })
      </script></body></html>`)
    }
    unexpected.push(url)
    return route.abort('blockedbyclient')
  })
  const page=await context.newPage()
  page.setDefaultTimeout(4500)
  page.on('pageerror',e=>logs.push(e.message))
  page.on('console',m=>{if(m.type()==='error')logs.push(m.text())})
  const id=name=>page.locator('#'+name)
  async function snapshot(standard=true,extra){
    const mode=process.env.LAB_UI_PREVIEW
    assert.equal(await page.locator('header:visible').count(),1)
    if(mode!=='proof'&&(extra||!(mode==='all'||(standard&&mode==='1'))))return
    // Let the compositor present the new viewport and any asynchronous iframe
    // size changes. Capturing the previous tile immediately can repeat a header.
    await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
    const image=await page.screenshot({fullPage:false,scale:'css',...(mode==='proof'?{type:'png'}:{type:'jpeg',quality:75})})
    const label=extra||(await id('catalog').isVisible()?'catalog':'result')
    console.log((mode==='proof'?'PROOF '+label+'-'+page.viewportSize().width+' ':'PREVIEW ')+image.toString('base64'))
  }
  const audit=async frame=>{
    const failures=await frame.evaluate(async()=>{
      const results=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
      return results.violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)])
    })
    assert.deepEqual(failures,[])
  }
  await page.goto(web+'/#/courses')
  assert.deepEqual(logs,[])
  assert.equal(await page.locator('li[data-work]').count(),47)
  assert.equal(await page.locator('.chapter').count(),15)
  const checkWidth=async()=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  async function checkCriteria(lesson){
    const link=id('criteria')
    if(!lesson){
      assert(await link.evaluate(a=>a.hidden&&!a.hasAttribute('href')))
      return
    }
    assert(await page.getByRole('link',{name:'Сверить критерии на сайте',exact:true}).isVisible())
    assert.equal(await link.getAttribute('href'),site+'/#/lesson/'+lesson+'?lab=1')
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
    assert.equal(await link.getAttribute('target'),'_blank')
    assert(await link.evaluate(a=>{
      const top=document.querySelector('#lesson'),r=a.getBoundingClientRect()
      const gap=r.top-document.querySelector('#result').getBoundingClientRect().bottom
      return a.href===top.href&&a.rel===top.rel&&a.target===top.target&&
        gap>=8&&gap<=12&&r.height>=44&&r.width>=44&&r.left>=6&&r.right+6<=innerWidth
    }))
  }
  for(const width of [320,768,1024,1440]){
    await page.setViewportSize({width,height:900})
    await checkWidth()
    assert(await page.locator('li[data-work]').evaluateAll(rows=>rows.every(row=>{
      const choose=row.querySelector('.choose'),a=row.querySelector('a').getBoundingClientRect()
      const b=choose.getBoundingClientRect()
      const title=getComputedStyle(choose.querySelector('.title'))
      return title.textDecorationLine.includes('underline')&&!choose.textContent.includes('→')&&a.left-b.right>=8&&a.height>=44&&b.height>=44&&
        a.width>=44&&b.width>=44&&choose.scrollWidth<=choose.clientWidth+1&&a.right+6<=innerWidth
    })))
    await audit(page)
    const split=await page.locator('.chapter h2').evaluateAll(headings=>headings.flatMap(heading=>{
      const range=document.createRange(),line=parseFloat(getComputedStyle(heading).lineHeight)
      return [...heading.textContent.matchAll(/[^\s-]+/g)].filter(m=>{
        range.setStart(heading.firstChild,m.index)
        range.setEnd(heading.firstChild,m.index+m[0].length)
        return range.getBoundingClientRect().height>line*1.5
      }).map(m=>m[0])
    }))
    assert.deepEqual(split,[],'Проверь переносы в заголовках при ширине '+width)
    await snapshot(width===320||width===1440)
    await page.locator('li[data-work="25"]').evaluate(row=>row.scrollIntoView({block:'center'}))
    await snapshot(false,'middle')
    await page.evaluate(()=>window.scrollTo(0,0))
  }
  // Every entry opens a local selection only. No health request before consent.
  for(const t of tasks){
    const entry=page.locator('li[data-work="'+t.n+'"]')
    assert.equal(await entry.locator('a').getAttribute('href'),site+'/#/lesson/'+t.id)
    await entry.locator('button').evaluate(el=>el.click())
    assert.equal(await id('lesson').getAttribute('href'),site+'/#/lesson/'+t.id+'?lab=1')
    assert.equal(await id('number').textContent(),'Урок №'+t.no)
    assert.equal(await id('work-title').textContent(),t.title)
    await checkCriteria()
    await id('back').evaluate(el=>el.click())
  }
  await page.locator('header a').focus()
  await page.keyboard.press('Tab')
  assert(await id('query').evaluate(el=>document.activeElement===el))
  await id('query').fill('несуществующая тема')
  assert(await id('none').isVisible())
  await id('clear').click()
  assert.equal(await page.locator('li:visible').count(),47)
  for(const q of ['21','№21','урок 21',' УРОК № 021 ','Урок №21']){
    await id('query').fill(q)
    assert.deepEqual(await page.locator('li:visible .title').allTextContents(),['Диагностируем сеть'],q)
  }
  await page.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')
  assert(await page.locator('.choose:visible').evaluate(node=>document.activeElement===node))
  await page.keyboard.press('Enter')
  assert.equal(await id('number').textContent(),'Урок №21')
  assert.equal(await id('lesson').getAttribute('href'),site+'/#/lesson/45?lab=1')
  assert.deepEqual(calls,[web+'/'])
  const {version,build}=JSON.parse(readFileSync(new URL('../lab/pilot/version.json',import.meta.url)))
  const support=id('support'),examples=[]
  const getCopies=()=>page.evaluate(()=>window.testCopies)
  assert(await support.isHidden())
  // Keep the first status request pending while host checks are still running.
  await page.evaluate(()=>{
    const request=window.fetch,timeout=AbortSignal.timeout
    AbortSignal.timeout=ms=>{window.statusLimit=ms;return timeout.call(AbortSignal,ms)}
    window.fetch=(url,options)=>{
      if(url!=='/lab-status')return request(url,options)
      window.fetch=request
      AbortSignal.timeout=timeout
      return new Promise((resolve,reject)=>{
        window.finishDiagnosis=()=>reject(new DOMException('Test timeout','TimeoutError'))
      })
    }
  })
  await id('connect').click()
  assert.equal(await page.evaluate(()=>window.statusLimit),30000)
  await id('message').getByText('до 30 секунд',{exact:false}).waitFor({timeout:5500})
  assert(await id('connect').isDisabled())
  await page.evaluate(()=>window.finishDiagnosis())
  await id('message').getByText('Стенд не отвечает',{exact:false}).waitFor()
  assert.equal(await page.locator('iframe').count(),0)
  assert(await id('connect').isEnabled())
  for(const [code,reason] of [['LAB-SERVICE','Совместимая служба'],['LAB-VBOX','VirtualBox'],...diagnostics,['LAB-APP','Не удалось связаться'],['LAB-TIMEOUT','Стенд не отвечает']]){
    failure=code
    await page.evaluate(shorten=>{window.shortenWatchdog=shorten},code==='LAB-TIMEOUT')
    await page.setViewportSize({width:320,height:680})
    await id('connect').click()
    await id('message').getByText(reason,{exact:false}).waitFor()
    assert.equal(await page.locator('iframe').count(),code==='LAB-TIMEOUT'?1:0)
    assert.equal(await page.locator('iframe:visible').count(),0)
    assert.equal(await id('connect').innerText(),'Подключиться снова')
    assert.equal(await id('summary').textContent(),'')
    const callsBefore=calls.length
    await support.locator('summary').press('Enter')
    const expected='Код · '+code+'\nDAYMAYR Lab · '+version+'\nСборка · '+build+'\nУрок · №21'
    await id('summary').getByText(code,{exact:false}).waitFor()
    assert.equal(await id('summary').textContent(),expected)
    assert.deepEqual(await getCopies(),examples)
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0)
    for(const control of [support.locator('summary'),id('copy')]){
      assert(await control.evaluate(el=>el.getBoundingClientRect().height>=44))
    }
    await checkWidth()
    await audit(page)
    if(code==='LAB-SERVICE'){
      await page.evaluate(()=>{window.denyCopy=true})
      await id('copy').press('Enter')
      await id('copy-state').getByText(/выделенный текст/).waitFor()
      assert.equal(await page.evaluate(()=>getSelection().toString()),expected)
      assert.deepEqual(await getCopies(),[])
      await page.evaluate(()=>{window.denyCopy=false;getSelection().removeAllRanges()})
    }
    // Text pasted into the preview cannot be included in the clipboard payload.
    await id('summary').evaluate(e=>e.textContent+=' /home/test/private')
    await id('copy').press('Enter')
    await id('copy-state').getByText(/Сводка скопирована/).waitFor()
    examples.push(expected)
    assert.deepEqual(await getCopies(),examples)
    assert.equal(await id('summary').textContent(),expected)
    assert.equal(calls.length,callsBefore)
    await id('copy').evaluate(el=>el.scrollIntoView({block:'center'}))
    await snapshot(false,'support-'+code.toLowerCase())
    if(code==='LAB-VBOX'){
      await page.evaluate(()=>{window.denyCopy=window.holdCopy=true})
      await id('copy').press('Enter')
      await id('back').press('Enter')
      await page.locator('.choose:visible').press('Enter')
      await page.evaluate(()=>window.unlockCopy())
      assert(await support.isHidden())
      assert.equal(await id('summary').textContent(),'')
      assert.equal(await id('copy-state').textContent(),'')
      await page.evaluate(()=>{window.holdCopy=window.denyCopy=false})
    }
    if(code==='LAB-TIMEOUT'){
      // Only a valid state message from the same frame can return the panel.
      const paused=page.frameLocator('#panel iframe').locator('main')
      await paused.evaluate((_,target)=>parent.postMessage({type:'daymayr.lab.v1',event:'state',n:22},target),web)
      await paused.waitFor({state:'visible'})
      assert(await support.isHidden())
      assert.equal(await id('summary').textContent(),'')
      assert.equal(await id('copy-state').textContent(),'')
      await id('back').press('Enter')
      await page.locator('.choose:visible').press('Enter')
    }
  }
  await page.evaluate(()=>{window.shortenWatchdog=false})
  await page.setViewportSize({width:1440,height:900})
  ready=true
  await id('connect').click()
  const panel=page.frameLocator('#panel iframe')
  await panel.getByRole('button',{name:'Проверить работу'}).waitFor()
  assert(await support.isHidden())
  assert.equal(await id('summary').textContent(),'')
  assert.equal(await id('copy-state').textContent(),'')
  assert.equal(await id('result').textContent(),'')
  assert.deepEqual(operations,[])
  await audit(page.frames().find(f=>f.url()===agent+'/embed/22#lesson'))
  for(const width of [320,768,1024,1440]){
    await page.setViewportSize({width,height:900})
    await checkWidth()
    assert(await panel.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await panel.getByRole('button',{name:'Проверить работу'}).click()
  await id('result').getByText(/4 из 6/).waitFor()
  assert.match(await id('result').innerText(),/«Критерии проверки»[^.]*пункты 5 и 6/)
  assert.doesNotMatch(await id('result').innerText(),/до закрытия|Открой задание на сайте/)
  for(const width of [320,768,1024,1440]){
    await page.setViewportSize({width,height:900})
    await checkWidth()
    await checkCriteria(45)
    await panel.getByRole('button',{name:'Проверить работу'}).focus()
    await page.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')
    assert(await id('criteria').evaluate(a=>document.activeElement===a&&a.matches(':focus-visible')&&
      getComputedStyle(a).outlineStyle!=='none'))
    await snapshot(width===1440)
  }
  assert(!calls.includes(site+'/'))
  const [criteriaPage]=await Promise.all([context.waitForEvent('page',{timeout:4500}),page.keyboard.press('Enter')])
  await criteriaPage.getByRole('heading',{name:'Критерии проверки'}).waitFor({timeout:4500})
  assert.equal(criteriaPage.url(),site+'/#/lesson/45?lab=1')
  assert(await criteriaPage.evaluate(()=>!window.opener&&!document.referrer))
  await criteriaPage.close()
  await page.bringToFront()
  assert.deepEqual(operations,[{n:22,action:'check'}])
  await panel.getByRole('button',{name:'Открыть терминал'}).click()
  await page.frameLocator('#console iframe').getByText('Готово').waitFor()
  assert.equal(await page.locator('#console iframe').getAttribute('src'),agent+'/console/22#client-01')
  await id('servers').click()
  await page.frameLocator('#cabinet iframe').getByRole('button',{name:'Открыть терминал'}).waitFor()
  await audit(page.frames().find(f=>f.url()===agent+'/cabinet/22'))
  assert.equal(await page.locator('#console iframe').count(),1)
  await id('servers').click()
  assert.equal(await page.locator('#cabinet iframe').count(),0)
  page.once('dialog',dialog=>dialog.accept())
  await id('back').click()
  await checkCriteria()
  assert.equal(await page.locator('iframe').count(),0)
  assert(await page.locator('.choose:visible').evaluate(el=>document.activeElement===el))
  await page.reload()
  assert.equal(await page.locator('li[data-work="22"] .score').textContent(),'4 / 6')
  assert.equal(await page.locator('li[data-work="21"] .score').textContent(),'')
  await audit(page)
  assert.deepEqual(operations,[{n:22,action:'check'}])
  // Saved criteria refer to positions in the website's ordered list, even
  // when the identifiers arrived out of order. Never expose those identifiers.
  await page.evaluate(tasks=>{
    for(const [id,indexes] of [[3,[5]],[4,[3,0,2]],[35,[0,1,2,3,4]],[11,[]]]){
      const keys=Object.keys(tasks.find(t=>t.id===id).checks)
      const failed=indexes.map(i=>keys[i])
      localStorage.setItem('daymayr.practice.result.v1.'+id,JSON.stringify({
        time:Date.now(),passed:keys.length-failed.length,total:keys.length,example:false,failed
      }))
    }
  },tasks)
  await page.reload()
  for(const [lesson,points] of [[3,'пункт 6'],[4,'пункты 1, 3 и 4'],[35,'пункты 1, 2, 3, 4 и 5'],[11,'']]){
    await page.locator('li[data-lesson="'+lesson+'"] button').press('Enter')
    const text=await id('result').innerText()
    assert(text.includes('Последняя проверка'))
    if(points)assert(text.endsWith(points+'.'),text)
    else assert(!text.includes('пункт'))
    await checkCriteria(points&&lesson)
    await id('back').press('Enter')
    await checkCriteria()
  }
  // GRADE-01. Exercise the real panel and its messages against a simulated
  // check, restart, a cached ordinary success, a partial result and a reload.
  const check=panel.getByRole('button',{name:'Проверить работу'})
  const grades=[]
  for(const n of [15,36,38,39,49]){
    work=tasks.find(t=>t.n===n)
    receipt=null
    const total=Object.keys(work.checks).length
    const operationCount=operations.length
    await page.setViewportSize({width:320,height:900})
    const enter=async()=>{
      await page.reload()
      await page.locator('li[data-work="'+n+'"] button').press('Enter')
    }
    await enter()
    await id('connect').click()
    passed=total
    await check.click()
    await id('result').getByText(/без подтверждения после перезапуска/).waitFor()
    // A first unsuccessful restart must keep the original full attempt
    // without upgrading it to a confirmed restart.
    passed=total-1
    await panel.locator('#restart').click()
    await panel.locator('#accept').click()
    await id('result').getByText(/Ранее выполнено без перезапуска/).waitFor()
    assert.match(await id('result').innerText(),/· после перезапуска/)
    assert.doesNotMatch(await id('result').innerText(),/подтверждено/)
    passed=total
    await check.click()
    await id('result').getByText(/без подтверждения после перезапуска/).waitFor()
    await panel.locator('#restart').click()
    await panel.locator('#accept').click()
    await id('result').getByText(/· подтверждено после перезапуска/).waitFor()
    const first=receipt.time
    carryVerification=true
    await check.click()
    await id('result').getByText(/Ранее подтверждено после перезапуска/).waitFor()
    assert.match(await id('result').innerText(),/без подтверждения после перезапуска/)
    assert(await panel.locator('#restart').isVisible())
    carryVerification=false
    passed=total-1
    const latest=String(passed)+' из '+total
    await check.click()
    await id('result').getByText(new RegExp(latest)).waitFor()
    const last=receipt.time
    const before=await id('result').innerText()
    interrupted=true
    passed=0
    await check.click()
    await panel.getByText('Связь прервалась.',{exact:true}).waitFor()
    assert.equal(await id('result').innerText(),before)
    await enter()
    interrupted=false
    assert.equal(await id('result').innerText(),before)
    const dates=await page.evaluate(values=>values.map(v=>new Date(v).toLocaleString('ru-RU')),[last,first])
    assert(before.includes(latest+' · '+dates[0]),before)
    assert(before.includes('Ранее подтверждено после перезапуска · '+total+' из '+total+' · '+dates[1]),before)
    assert(before.endsWith('пункт '+total+'.'),before)
    await checkCriteria(work.id)
    await checkWidth()
    await audit(page)
    await snapshot(false,'grade-'+n)
    const verify=n===49?'verify-shop':'verify-restart'
    const actions=['check',verify,'check',verify,'check','check','check']
    assert.deepEqual(operations.slice(operationCount),actions.map(action=>({n,action})))
    grades.push(n+' · '+total+'/'+total+' → '+latest)
  }
  work=tasks.find(t=>t.n===22)
  receipt=null
  passed=4
  const priorActions=operations.length
  // The host can still show a result when storage is disabled. Returning
  // to the catalogue must not display an unsaved score as a saved attempt.
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{
    get(){throw new DOMException('Storage blocked','SecurityError')}
  }))
  await page.reload()
  const row=page.locator('li[data-work="22"]')
  assert.equal(await row.locator('.score').textContent(),'')
  await page.setViewportSize({width:320,height:680})
  await row.locator('button').click()
  await id('connect').click()
  await panel.getByRole('button',{name:'Проверить работу'}).click()
  await id('result').getByText(/4 из 6/).waitFor()
  assert.match(await id('result').innerText(),/до закрытия работы/)
  await checkWidth()
  await audit(page)
  await checkCriteria(45)
  await id('criteria').evaluate(a=>a.scrollIntoView({block:'center'}))
  await snapshot(true,process.env.LAB_UI_PREVIEW==='proof'?'blocked':undefined)
  passed=6
  await panel.getByRole('button',{name:'Проверить работу'}).click()
  await id('result').getByText(/6 из 6/).waitFor()
  await checkCriteria()
  await id('back').click()
  assert.equal(await row.locator('.score').textContent(),'')
  await row.locator('button').click()
  assert.equal(await id('result').textContent(),'')
  assert.deepEqual(operations.slice(priorActions),Array(2).fill({n:22,action:'check'}))
  assert.equal(calls.filter(url=>url===site+'/').length,1)
  assert.deepEqual(unexpected,[])
  assert.deepEqual(logs,[])
  if(!['1','all'].includes(process.env.LAB_UI_PREVIEW))console.log(engine+' local support · '+examples.length+' connection errors, explicit keyboard preview and copy, denied clipboard fallback, no requests or saved data. OK')
  if(!['1','all'].includes(process.env.LAB_UI_PREVIEW))console.log(engine+' GRADE-01 · failed restart, confirmed success, cached flag, partial, interruption and reload OK · '+grades.join(' | '))
  console.log(engine+' in-memory · 47 works, 15 chapters, 320/768/1024/1440, keyboard and popup, axe, 44 px targets, empty/zero/partial/full results, local and blocked storage. OK')
}finally{
  await browser?.close()
  rmSync(home,{recursive:true,force:true,maxRetries:3})
}
