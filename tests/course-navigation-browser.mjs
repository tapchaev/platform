// Test the actual built course with isolated progress. No commands go to the host or VMs.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const base=process.argv[2]||'http://127.0.0.1:58618/'
const ids=chapters.flatMap(c=>c.ids),errors=[]
async function learner(count,width=1440){
  const p=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>['GET','HEAD','OPTIONS'].includes(r.request().method())?r.continue():r.abort())
  await p.addInitScript(ids=>{
    if(window!==window.top||localStorage.getItem('cyborg.linux.path.v1'))return
    const history=ids.map((id,i)=>({id,time:Date.now()-40000+i}))
    localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history}))
  },ids.slice(0,count))
  return p
}
async function fit(p){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url())
}
try{
  const p=await learner(2)
  const go=page=>p.goto(base+'#/'+page)
  await go('')
  assert.match(await p.locator('.sp-hero .sp-cta').innerText(),/Начать урок 3/)
  await go('courses')
  await p.waitForSelector('.sp-group')
  assert.deepEqual(await p.locator('.ed-side nav a>span:first-of-type').allTextContents(),['Обзор','Программа','Лаборатория','Повторение','Мой проект'])
  assert.equal(await p.locator('.sp-group').count(),15)
  assert.equal(await p.locator('.sp-infra').count(),0)
  const input=p.getByRole('searchbox'),hits=p.locator('.sp-hit')
  for(const [i,id] of ids.entries()){
    for(const text of [courseTitles[id],String(i+1)]){
      await input.fill(text)
      assert.equal(await hits.first().getAttribute('href'),'#/lesson/'+id,text)
      assert.equal(await hits.locator('strong').first().innerText(),courseTitles[id])
    }
  }
  for(const c of chapters){
    await input.fill('Глава '+c.id)
    assert.equal(await p.locator('.sp-group a').getAttribute('href'),'#/courses/'+c.id)
  }
  await input.fill('Работа с файлами и директориями')
  assert.equal(await hits.first().getAttribute('href'),'#/lesson/3')
  await input.fill('Журналы Nginx')
  await hits.first().press('Enter')
  await p.waitForSelector('.dm-story-heading h1:focus')
  assert.match(await p.title(),/17\. Журналы Nginx/)
  await p.goBack()
  await p.waitForSelector('.sp-hit:focus')
  assert.equal(await input.inputValue(),'Журналы Nginx')
  await hits.first().click()
  await p.locator('.ed-links .ed-review').click()
  await p.getByText('Вернуться к уроку 17',{exact:false}).waitFor()
  await p.locator('.co-tabs a').last().click()
  await p.getByRole('heading',{name:/после прохождения урока 7/}).waitFor()
  await p.locator('.co-back').click()
  await p.locator('.sp-rail a').first().click()
  await p.waitForSelector('.sp-hit:focus')
  assert.equal(await input.inputValue(),'Журналы Nginx')
  console.log('49 titles, 49 numbers, 15 chapters, legacy alias, focus, history, review and LPIC-1 return OK')
  await go('')
  assert.match(await p.locator('.sp-hero .sp-cta').innerText(),/Начать урок 17/)
  await p.locator('.ed-nav-project').click()
  await p.waitForSelector('.co-store')
  assert.equal(await p.locator('a[href^="#linux-lab/"]').count(),6)
  await p.locator('.dm-story-index').click()
  await p.waitForSelector('dialog[open]')
  await p.keyboard.press('Escape')
  await p.locator('.ed-nav-courses').click()
  await p.locator('a[href="#/courses/5"]').click()
  await p.waitForSelector('.sp-list')
  assert.equal(await p.locator('.sp-list a[aria-current=step]').getAttribute('href'),'#/lesson/17')
  assert.match(await p.locator('.sp-list a[aria-current=step]').innerText(),/web-01/)
  for(const width of [1440,1024,768,390,360,320]){
    await p.setViewportSize({width,height:844})
    await fit(p)
    const row=await p.locator('.sp-list .sp-row').first().boundingBox()
    assert.ok(row.y+row.height<=844,'Chapter 5, first lesson at '+width)
    console.log('Chapter 5 ·',width,'first lesson top',Math.round(row.y))
  }
  await go('lesson/17')
  await p.waitForSelector('.dm-story-heading h1')
  await fit(p)
  assert.ok(await p.locator('.dm-story-heading h1').evaluate(h=>parseFloat(getComputedStyle(h).fontSize)>=20))
  await go('lesson/3')
  await p.waitForSelector('.pilot')
  assert.equal(await p.locator('.fl-progress').count(),0)
  await fit(p)
  await go('profile')
  await p.waitForSelector('.evolution summary')
  assert.ok(!await p.locator('.evolution').evaluate(el=>el.open))
  await fit(p)
  await p.close()

  const g=await learner(49,390)
  await g.goto(base+'#/courses/1')
  await g.waitForSelector('.co-status')
  assert.equal(await g.locator('.co-status[data-pass=false]').count(),2)
  assert.equal(await g.locator('.co-status[data-pass=true]').count(),0)
  await g.locator('.ed-nav-courses').click()
  await g.locator('a[href="#/courses?tab=plan"]').click()
  await g.locator('.lp-plan a[href="#/courses?tab=work"]').click()
  await g.waitForSelector('.vm-catalog a')
  assert.equal(await g.locator('.vm-catalog a').count(),47)
  await g.getByRole('searchbox').fill('linux-01')
  assert.deepEqual((await g.locator('.vm-catalog a').evaluateAll(nodes=>nodes.map(a=>a.hash))).slice(0,2),['#/lesson/3?lab=1','#/lesson/4?lab=1'])
  for(const id of [3,4]){
    const target='.vm-catalog a[href="#/lesson/'+id+'?lab=1"]'
    await g.locator(target).press('Enter')
    await g.waitForSelector('.vm-room:not([hidden])')
    await g.locator('.vm-train').press('Enter')
    await g.waitForSelector('.vm-room[hidden]',{state:'attached'})
    await g.locator('.fl-nav a').first().press('Enter')
    await g.waitForSelector(target+':focus')
    assert.equal(await g.getByRole('searchbox').inputValue(),'linux-01')
  }
  console.log('Keyboard selection, mode switch and return to the same task on linux-01 OK')
  await g.getByRole('searchbox').fill('')
  await fit(g)
  await g.getByRole('checkbox').check()
  assert.equal(await g.locator('.vm-catalog a').count(),25,'Training is complete with the lesson')
  await g.evaluate(()=>{
    const k='cyborg.linux.path.v1',path=JSON.parse(localStorage.getItem(k))
    path.history=[]
    localStorage.setItem(k,JSON.stringify(path))
  })
  const count=Object.keys(lessons.find(t=>t.n===3).checks).length
  for(const [example,passed,total] of [[true,count,47],[false,1,47],[false,count,46]]){
    await g.evaluate(({count,example,passed})=>{
      localStorage.setItem('cyborg.linux.vbox.last.v1.3',JSON.stringify({passed,total:count,example,time:Date.now()}))
    },{count,example,passed})
    await g.reload()
    await g.waitForSelector('.vm-catalog a')
    assert.equal(await g.locator('.vm-catalog a').count(),total)
  }
  await g.goto(base+'#/courses/1')
  await g.waitForSelector('.co-status[data-pass=true]')
  assert.equal(await g.locator('.co-status[data-pass=true]').getAttribute('href'),'#/lesson/3?lab=1')
  assert.equal(await g.locator('.co-status[data-pass=false]').getAttribute('href'),'#/lesson/4?lab=1')
  assert.deepEqual(errors,[])
  console.log('49/49 without VM passes, example, failed check, independent pass and same-machine separation OK')
}finally{await browser.close()}
