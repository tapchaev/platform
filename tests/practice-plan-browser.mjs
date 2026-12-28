// Public course, temporary browser context, no connection to a student's local agent.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {serveCourse} from '../lab/pilot/web.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {chapters} from '../school/path.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome'})
const tasks=lessons.map(practiceTask)
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1024,height:810},reducedMotion:'reduce',serviceWorkers:'block'})
  page.setDefaultTimeout(9500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  await page.route('**/*',r=>{
    const req=r.request()
    if(req.url().startsWith(base)&&req.method()==='GET')return r.continue()
    errors.push([req.method(),req.url()])
    return r.abort()
  })
  const q=selector=>page.locator(selector)
  const go=route=>page.goto(base+'#/'+route)
  const target=t=>'#/lesson/'+t.id+'?lab=1'
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url())
  const receipts=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cyborg.linux.vbox.')))
  await go('lab')
  await q('.lp-feature').waitFor()
  assert.ok(await q('.ed-side nav a').evaluateAll(nodes=>nodes.length===5&&nodes.every(n=>n.getBoundingClientRect().bottom<=innerHeight)))
  assert.equal(await q('.lp-primary').getAttribute('href'),target(tasks[0]))
  assert.equal(await q('.lp-line').count(),2)
  await q('.lp-rig button').click()
  assert.ok(await q('.lp-controls').evaluate(el=>el.contains(document.activeElement)))
  await q('.lp-controls .lp-link').click()
  await q('.lp-overview .co-heading a').click()
  await q('.lp-plan').waitFor()
  assert.equal(await q('.lp-plan tbody tr').count(),15)
  assert.equal(await q('.lp-plan td a').count(),47)
  for(const [kind,count] of [['train',22],['exam',12],['project',13]]){
    const group=tasks.filter(t=>t.kind===kind)
    assert.equal(group.length,count)
    assert.deepEqual(await q('.lp-plan td[data-kind="'+kind+'"] a').evaluateAll(nodes=>nodes.map(a=>[a.textContent,a.hash])),
      group.map(t=>[String(t.n).padStart(2,'0'),target(t)]))
  }
  await q('.lp-plan td[data-kind=exam] a').first().press('Enter')
  await q('.lp-criteria').waitFor()
  assert.equal(await q('.vm-modes button.vm-entry').getAttribute('aria-pressed'),'true')
  assert.equal(await q('.vm-room iframe,.hw-guide,.hw-work').count(),0)
  await q('.fl-nav a').first().press('Enter')
  await q('.lp-plan td a:focus').waitFor()
  assert.equal(await q('.lp-plan td a:focus').innerText(),'04')
  await q('.lp-plan .co-heading a').click()
  for(const c of chapters){
    await q('.lp-pick select').selectOption(String(c.id))
    assert.deepEqual(await q('.lp-line').evaluateAll(nodes=>nodes.map(n=>n.hash)),tasks.filter(t=>c.ids.includes(t.id)).map(target))
  }
  for(const kind of ['train','exam','project']){
    await q('.lp-tabs a[href$="kind='+kind+'"]').click()
    await q('.lp-explain').waitFor()
    assert.deepEqual(await q('.lp-line').evaluateAll(nodes=>nodes.map(n=>n.hash)),tasks.filter(t=>t.kind===kind).map(target))
  }
  await go('lab?chapter=1')
  await page.evaluate(()=>{
    localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({last:4,history:[1,2,3,4].map(id=>({id,time:Date.now()-1000+id}))}))
  })
  await page.reload()
  assert.equal(await q('.lp-primary').getAttribute('href'),'#/lesson/4?lab=1')
  assert.equal(await q('.lp-line[data-done=true]').count(),1)
  assert.match(await q('.ed-progress').innerText(),/0 из 12/)
  await q('.lp-focus a[href*="sample=1"]').click()
  await q('.lp-example').waitFor()
  assert.equal(await q('.vm-room iframe,.vm-controls:visible').count(),0)
  assert.equal(await q('.lp-criteria li[data-state=pass]').count(),4)
  await q('.lp-example-result button').click()
  assert.equal(await q('.lp-criteria li[data-state=pass]').count(),5)
  await q('.lp-example-bar button').click()
  await q('.lp-exam').waitFor()
  assert.equal(await q('.lp-criteria li[data-state=wait]').count(),5)
  assert.deepEqual(await receipts(),[])
  const prep=q('.lp-exam details').filter({hasText:'Исходные файлы'})
  await prep.locator('summary').click()
  const input=await prep.locator('code').innerText()
  assert.equal(input.split('\n').filter(line=>line.startsWith('touch ')).length,8)
  assert.doesNotMatch(input,/^mv |^cp /m)
  await go('lesson/4?blog=1')
  await q('.hw-extra[open] .hw-return').waitFor()
  assert.equal(await q('.hw-extra .hw-return').getAttribute('href'),'#/lesson/16?practice=1')
  for(const task of tasks.filter(t=>t.kind==='exam')){
    await go('lesson/'+task.id+'?lab=1')
    await q('.lp-exam[data-lesson="'+task.id+'"]').waitFor()
    assert.equal(await q('.lp-criteria li').count(),task.count)
    assert.equal(await q('.hw-guide,.hw-work,.vm-next').count(),0)
    assert.equal(await q('.vm-help a').getAttribute('href'),'http://127.0.0.1:58618/'+target(task))
    if(task.n===19){
      const samples=await q('.lp-exam details .snippet code').allTextContents()
      assert.deepEqual(samples.map(v=>v.split('\n').length),[10,10])
    }
  }
  assert.deepEqual(await receipts(),[])
  await go('project')
  assert.deepEqual(await q('.lp-server code').allTextContents(),['final-01','net-01','pbx-01','monitor-01'])
  assert.deepEqual(await q('.lp-stages .lp-line').evaluateAll(nodes=>nodes.map(a=>a.hash)),tasks.filter(t=>t.kind==='project').map(target))
  assert.equal(await q('.lp-project .lp-primary').getAttribute('href'),'#/lesson/49?lab=1')
  await q('.lp-company .lp-link').click()
  await q('.lp-machines').waitFor()
  assert.equal(await q('.lp-machines code').count(),4)
  assert.equal(await q('.vm-fallback a').getAttribute('href'),'http://127.0.0.1:58618/#/lab?project=daymayr')
  for(const width of [1440,1024,981,768,390,320]){
    await page.setViewportSize({width,height:800})
    for(const [url,selector] of [['project','.lp-company'],['lab?chapter=6','.lp-rig'],['lab?kind=exam','.lp-explain'],['courses?tab=plan','.lp-plan'],['lesson/4?lab=1&sample=1','.lp-example']]){
      await go(url)
      await q(selector).waitFor()
      await fits()
    }
  }
  assert.deepEqual(errors,[])
  console.log('15 chapters, 47 links, 3 filters, 12 exams, sample 4/5 → 5/5, isolated progress, original inputs, blog and local routes OK')
}finally{await browser.close();server.close()}
