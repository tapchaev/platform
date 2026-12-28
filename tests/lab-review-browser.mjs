// Real course and iframe in an isolated browser. Replace only transport, never send actions to a VM.
import {createRequire} from 'node:module'
import {readFileSync as read} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {serveDesk,frameName} from '../lab/pilot/desk/assets.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {byID} from '../lab/pilot/vbox.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const course='http://127.0.0.1:58618/',agent='http://127.0.0.1:58715'
const file=f=>read(new URL('../'+f,import.meta.url),'utf8')
const html=file('index.html'),frame=file('lab/pilot/view.html').replace('<body>','<body class="embedded" data-parents="'+course.slice(0,-1)+'">')
const js=file('lab/pilot/app.js'),css=file('lab/pilot/styles.css')
const screens=process.argv[2],browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1360,height:940},serviceWorkers:'block'})
p.setDefaultTimeout(5800)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,200))})
const snap=name=>screens&&p.screenshot({path:join(screens,name+'.png')})
const prefix='cyborg.linux.review.v1.lab-'
const saved=()=>p.evaluate(prefix=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>[k.slice(prefix.length),JSON.parse(localStorage[k])])),prefix)
const profile=()=>p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.path.v1']))
let serial=0,task,data,issues,kind
const panel=p.frameLocator('iframe.vm-loaded')
const close=()=>p.click('.vm-train')
const ssh=p.frameLocator('iframe.vm-console')
const opened=[]
async function terminal(){
  const initial=opened.length
  await panel.locator('[data-action=console]').click()
  await ssh.locator('.xterm').first().waitFor()
  assert.equal(await panel.locator('.criteria').evaluate(el=>el.open),false,'terminal gets room after opening')
  await ssh.locator('#retry').waitFor()
  assert.deepEqual(opened.slice(initial),[[task.n,task.ids[0]]])
  if(task.ids.length>1){
    await ssh.getByRole('button',{name:task.ids[1],exact:true}).click()
    await ssh.locator('#retry').waitFor()
    assert.deepEqual(opened.at(-1),[task.n,task.ids[1]])
  }
  await close()
  await p.waitForSelector('.vm-room',{state:'hidden'})
  await p.click('.vm-entry');await p.waitForSelector('.vm-room:not([hidden])')
  await ssh.locator('.xterm').first().waitFor({state:'attached'})
  assert.equal(opened.length,initial+task.ids.length)
  assert.equal(await p.locator('.vm-room:not([hidden])').count(),1)
}
async function load(n){
  task=lessons.find(l=>l.n===n)
  kind='check'
  issues=Object.keys(task.checks)
  data={lessons:[task],vms:task.ids.map(id=>({...byID(id),state:'running',ready:true,epoch:'boot'})),
    busy:null,notice:null,version:'test',arch:'arm64',ram:16,examples:[],checks:{}}
  await p.goto(course+'#/lesson/'+task.id+'?lab=1')
  await panel.locator('#lab[data-n="'+n+'"]').waitFor()
}
async function submit(keys,mode='check'){
  kind=mode
  issues=keys
  await p.evaluate(()=>{window.lastLabEvent=false})
  await panel.locator('.intro [data-action=check]').click()
  if(mode==='error')await panel.locator('.hint.warn').waitFor()
  else if(mode!=='unrelated')await panel.locator('.criteria summary').filter({hasText:/из |Установка/}).waitFor({state:'attached'})
  await p.waitForFunction(time=>window.lastLabEvent===time,['unrelated','error','installing'].includes(mode)?true:data.checks[task.n]?.time||true)
  await p.evaluate(()=>{window.lastLabEvent=false})
}
try{
  await p.addInitScript(()=>{
    if(window===parent)window.addEventListener('message',e=>{
      if(e.data?.type==='daymayr.lab.v1'&&e.data.event==='state')window.lastLabEvent=e.data.result?.time||true
    })
  })
  await p.route('**/*',async r=>{
    const url=new URL(r.request().url()),path=url.pathname
    if(url.origin===course.slice(0,-1)&&path==='/')return r.fulfill({contentType:'text/html',body:html})
    if(url.origin!==agent){errors.push(url.href);return r.abort()}
    if(path.startsWith('/embed/'))return r.fulfill({contentType:'text/html',body:frame})
    if(path==='/app.js')return r.fulfill({contentType:'application/javascript',body:js})
    if(path==='/styles.css')return r.fulfill({contentType:'text/css',body:css})
    if(path==='/api/ssh/open'){
      const {id,n}=r.request().postDataJSON()
      opened.push([n,id])
      return r.fulfill({headers:{'X-Session':'test'},body:'student@'+id+':~$ '})
    }
    if(path.startsWith('/api/ssh/'))return r.fulfill({json:{}})
    if(path==='/api/services')return r.fulfill({json:{ready:true,services:null}})
    let response
    if(await serveDesk(path,frameName(path),(status,body,contentType)=>{response={status,body,contentType}},'test',[course.slice(0,-1)]))return r.fulfill(response)
    if(path==='/api/state')return r.fulfill({json:data})
    if(path!=='/api/action'){errors.push(path);return r.abort()}
    const {action,n}=r.request().postDataJSON()
    assert.equal(action,'check')
    assert.equal(n,task.n)
    serial++
    data.notice={n,action,serial:kind==='unrelated'?serial+1:serial,ok:kind!=='error',text:kind==='error'?'Ошибка подключения':'Проверка завершена.'}
    data.examples=kind==='example'?[n]:[]
    if(kind!=='error')data.checks[n]={passed:Object.keys(task.checks).filter(k=>!issues.includes(k)),time:Date.now(),installing:kind==='installing',boot:'boot'}
    return r.fulfill({json:{serial}})
  })
  await load(3)
  assert.equal(serial,0,'opening practice does not grade it')
  assert.equal(await panel.locator('.criteria').evaluate(el=>el.open),true,'criteria visible on desktop')

  await terminal()
  await snap('lesson3')
  await close()
  assert.deepEqual(await saved(),{})
  await load(45)
  await submit(['route'],'installing')
  await close()
  assert.deepEqual(await saved(),{})
  await load(25)
  const before=await profile()
  for(const mode of ['unrelated','error','example','check']){
    await submit(mode==='check'?[]:['design'],mode)
    assert.deepEqual(await saved(),{})
  }
  await p.evaluate(()=>window.postMessage({type:'daymayr.lab.v1',n:25,event:'state',result:{passed:10,total:11,example:false,time:Date.now(),failed:['rw2']}},location.origin))
  await submit(['rw2','denied'])
  await p.waitForSelector('.vm-review a')
  assert.deepEqual(Object.keys(await saved()),['7'])
  assert.equal((await saved())[7].check,'rw2')
  await snap('samba')
  await p.click('.vm-review a')
  await p.waitForSelector('#rv-input')
  assert.match(await p.innerText('#rv-question'),/Samba/)
  assert.equal(await p.locator('.rv progress').getAttribute('max'),'1')
  await snap('question')
  await p.click('.rv form button')
  assert.ok((await p.innerText('.rv-answer')).includes(task.checks.rw2))
  await p.click('[data-rating=good]')
  await p.waitForSelector('.rv-summary')
  const rated=await saved()
  assert.equal(rated[7].stage,1)
  await p.click('a[href="#/lesson/7?lab=1"]')
  await panel.locator('#lab[data-n="25"]').waitFor()
  assert.deepEqual(await saved(),rated)
  await p.setViewportSize({width:360,height:800})
  await submit(['denied'])
  await p.waitForSelector('.vm-review a')
  await submit(['denied'])
  assert.equal((await saved())[7].check,'denied')
  assert.equal(await p.locator('.vm-review').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  await snap('phone')
  await close()
  await p.goto(course+'#/review')
  await p.reload()
  await p.waitForSelector('#rv-input')
  assert.match(await p.innerText('#rv-question'),/доступ/)
  assert.match(await p.innerText('.rv-modes button'),/3 карточки/)
  assert.equal(await p.locator('.rv progress').getAttribute('max'),'3')
  assert.deepEqual((await profile()).history,before.history)
  assert.ok(await p.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith('cyborg.linux.lpic1.'))))
  await p.setViewportSize({width:1280,height:840})
  for(const l of lessons){
    await load(l.n)
    await terminal()
    if([3,5,25,47,49].includes(l.n))await snap('ssh-'+l.n)
    assert.equal(await p.locator('.vm-mentor').count(),1)
    assert.equal(await p.locator('.vm-mentor').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'overflow '+l.n)
    const exam=practiceTask(l).kind==='exam'
    if(exam){
      assert.deepEqual(await p.locator('.lp-criteria li').evaluateAll(nodes=>nodes.map(el=>el.lastChild.textContent)),Object.values(l.checks))
      assert.equal(await p.locator('.hw-guide,.hw-work').count(),0)
      assert.equal(await panel.locator('.reference').count(),l.n===42?1:0,'No step-by-step reference before assessment')
    }
    if(l.n===4){
      await submit(['copy'])
      await p.locator('.lp-criteria li[data-check=copy][data-state=miss]').waitFor()
      assert.equal(await p.locator('.lp-criteria li[data-state=pass]').count(),4)
      assert.equal(await p.locator('.vm-next').count(),0)
      assert.match(await p.locator('.vm-result').innerText(),/4 из 5/)
      await snap('exam-4-of-5')
      await p.getByRole('button',{name:'Разобрать с Асланом',exact:true}).click()
      await p.locator('.hw-guide').waitFor()
      await p.getByRole('button',{name:'← К условиям зачёта'}).click()
      await p.goto(course+'#/lab?kind=exam')
      assert.match(await p.innerText('.ed-progress'),/0 из 12/)
      assert.match(await p.locator('.lp-line').first().innerText(),/4 из 5/)
      await p.locator('.lp-line').first().click()
      await p.locator('.lp-criteria li[data-check=copy][data-state=miss]').waitFor()
      await panel.locator('#lab[data-n="4"]').waitFor()
    }
    const previous=await saved()
    await submit([])
    await p.locator('.vm-next').waitFor()
    assert.equal(await p.locator('.vm-next').getAttribute('href'),lessons.find(x=>x.n===l.n+1)?'#/lesson/'+lessons.find(x=>x.n===l.n+1).id+'?practice=1':'#/courses')
    assert.deepEqual(await saved(),previous)
    if(exam)assert.equal(await p.locator('.lp-criteria li[data-state=pass]').count(),Object.keys(l.checks).length)
    if(l.n===4){
      assert.match(await p.locator('.vm-result').innerText(),/Зачёт сдан · 5 из 5/)
      await snap('exam-5-of-5')
      await p.goto(course+'#/lab?kind=exam')
      await p.reload()
      assert.match(await p.innerText('.ed-progress'),/1 из 12/)
      assert.match(await p.locator('.lp-line').first().innerText(),/Зачёт сдан/)
      await p.locator('.lp-line').first().click()
      await panel.locator('#lab[data-n="4"]').waitFor()
    }
    const key=Object.keys(l.checks).at(-1)
    await submit([key])
    await p.waitForSelector('.vm-review a')
    assert.equal((await saved())[l.id].check,key)
    assert.ok((await p.innerText('.vm-correction')).includes(l.checks[key]))
    await close()
  }
  assert.equal(Object.keys(await saved()).length,47)
  await p.goto(course+'#/')
  await p.waitForSelector('.ed-progress')
  assert.match(await p.innerText('.ed-progress'),/47 из 49 уроков/)
  assert.deepEqual(await p.locator('.lp-meter progress').evaluateAll(nodes=>nodes.map(n=>[n.value,n.max])),[[22,22],[12,12],[13,13]])
  await p.locator('.ed-nav-review').click()
  await p.waitForSelector('#rv-input')
  assert.ok(parseInt((await p.innerText('.rv-modes button')).match(/\d+/)[0],10)>=47)
  assert.match(await p.innerText('.rv-content .sp-tag'),/ЛАБОРАТОРИЯ|Лаборатория/i)
  assert.deepEqual((await profile()).history,before.history)
  assert.deepEqual(errors,[])
  console.log('47 embedded lessons, correct submissions ignored, one review per task, home link and zero invented credits OK')
  console.log('Initial check, pending installer, examples, errors, success, origin, Samba, card grading, return, replay, mobile, reload and credit isolation OK')
}finally{await browser.close()}
