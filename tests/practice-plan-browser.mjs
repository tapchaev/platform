// Real catalog, a fresh guest and a read-only example. No student agent.
import assert from 'node:assert/strict'
import {preview,fit} from './preview.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {chapters} from '../school/path.mjs'

const tasks=lessons.map(practiceTask).sort((a,b)=>a.no-b.no)
const target=t=>'#/lesson/'+t.id+'?lab=1'
const hashes=items=>items.evaluateAll(nodes=>nodes.map(a=>a.hash))
await preview(async({open,url})=>{
  const p=await open(1024,810)
  p.setDefaultTimeout(4800)
  const q=s=>p.locator(s)
  async function go(path,selector){
    await p.goto(url+'#/'+path)
    await q(selector).first().waitFor()
    await p.evaluate(()=>document.fonts.ready)
  }
  const guest=()=>p.evaluate(()=>({
    history:JSON.parse(localStorage.getItem('cyborg.linux.path.v1')||'{}').history||[],
    receipts:Object.keys(localStorage).filter(k=>k.startsWith('cyborg.linux.vbox.')).map(k=>[k,localStorage.getItem(k)])
  }))
  const works=q('.co-line a.sp-row[href$="?lab=1"]')
  await go('lab','.srv-more')
  await p.getByText('Как проверяется работа',{exact:true}).press('Enter')
  assert.deepEqual(await hashes(q('.srv-list a:visible')),['train','exam','project'].map(k=>'#/courses?kind='+k))
  await q('.srv-list a[href$="kind=train"]').press('Enter')
  const filter=q('.co-kind select')
  await filter.waitFor()
  for(const [kind,count] of [['train',22],['exam',12],['project',13],['left',47]]){
    const group=tasks.filter(t=>kind==='left'||t.kind===kind)
    assert.equal(group.length,count)
    await filter.selectOption(kind)
    await works.nth(count-1).waitFor()
    assert.equal(await q('.ch-name [role=heading]').first().getAttribute('aria-level'),'2')
    assert.deepEqual(await hashes(works),group.map(target),kind)
    assert.equal(await q('.ch-row>button').count(),chapters.filter(c=>c.ids.some(id=>group.some(t=>t.id===id))).length)
  }
  const exam=q('.co-line[data-id="4"] .sp-row')
  await exam.press('Enter')
  await q('.lp-exam[data-lesson="4"]').waitFor()
  assert.equal(await q('.vm-modes button.vm-entry').getAttribute('aria-pressed'),'true')
  assert.equal(await q('.vm-room iframe').count(),0)
  const input=await q('.sh-first .snippet code').innerText()
  assert.ok(input.includes('project_catalog')&&input.includes('photo1.jpg')&&input.includes('photo3.gif'))
  assert.doesNotMatch(input,/^mv |^cp /m)
  const fresh=await guest()
  assert.deepEqual(fresh.history,[])
  await p.getByRole('button',{name:'Как выглядит проверка'}).press('Enter')
  await q('.lp-example').waitFor()
  assert.equal(await q('.vm-room iframe,.vm-controls:visible').count(),0)
  const state=s=>q('.lp-example .lp-criteria li[data-state="'+s+'"]')
  assert.equal(await state('pass').count(),4)
  assert.equal(await state('miss').count(),1)
  await q('.lp-example-result button').press('Enter')
  assert.equal(await state('pass').count(),5)
  await q('.lp-example-bar button').press('Enter')
  await q('.lp-exam[data-lesson="4"]').waitFor()
  assert.equal(await q('.lp-exam [data-state=pass]').count(),0)
  assert.deepEqual(await guest(),fresh)
  for(const task of tasks.filter(t=>t.kind==='exam'&&t.id!==4)){
    const selector='.lp-exam[data-lesson="'+task.id+'"]'
    await go('lesson/'+task.id+'?lab=1',selector)
    assert.equal(await q(selector+' .lp-criteria li[data-state=wait]').count(),task.count)
    assert.equal(await q('.vm-room iframe').count(),0)
    if(task.no===19){
      const section=q(selector+' details').filter({hasText:'Исходные метрики и события'})
      await section.locator('summary').press('Enter')
      assert.deepEqual((await section.locator('.snippet code').allInnerTexts()).map(v=>v.trim().split('\n').length),[10,10])
    }
  }
  await go('project','.tr-stages a')
  assert.equal(await q('.tr-launch').getAttribute('href'),target(tasks.at(-1)))
  assert.match(await q('.tr-launch').innerText(),/10 проверок/)
  const bookmark=()=>p.evaluate(()=>{
    const {steps,choices,last,place}=JSON.parse(localStorage['cyborg.linux.path.v1']||'{}')
    return {steps,choices,last,place}
  })
  const before=await bookmark()
  await q('.tr-launch').press('Enter')
  await q('.vm-room:visible .sp-practice[data-lesson="49"]').waitFor()
  await fit(p)
  assert.deepEqual(await bookmark(),before)
  assert.deepEqual(await guest(),fresh)
  await p.goBack()
  await q('.tr-launch').waitFor()
  await p.waitForFunction(()=>document.activeElement.matches('.tr-launch'))
  assert.deepEqual(await bookmark(),before)
  assert.match(await q('.tr-face').innerText(),/из 15/)
  assert.equal(await q('.tr-inside a').count(),6)
  assert.match(await q('.tr-stages a').innerText(),/0 из 13/)
  await q('.co-project summary').filter({hasText:'Серверы магазина'}).press('Enter')
  assert.deepEqual(await q('.lp-server code:visible').allTextContents(),['final-01','net-01','pbx-01','monitor-01'])
  assert.equal(await q('.lp-company a').getAttribute('href'),'#/lab?project=daymayr')
  for(const width of [1440,1024,981,768,390,320]){
    await p.setViewportSize({width,height:800})
    for(const [path,selector] of [['project','.tr-stages'],['lab','.srv-more'],['courses?kind=exam','.co-kind'],['lesson/4?lab=1&sample=1','.lp-example']]){
      await go(path,selector)
      await fit(p)
    }
  }
  assert.deepEqual(await guest(),fresh)
  console.log('15 глав, 47 работ, 3 формата, 12 зачётов, 4/5 → 5/5 без записи, 4 сервера и 6 размеров')
})
