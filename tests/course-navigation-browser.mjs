// Check the public build in memory, without accepting server credit from the simulator.
import assert from 'node:assert/strict'
import {preview,go,ids,fit,history} from './preview.mjs'
import {chapters} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'

const key='cyborg.linux.path.v1'
const hashes=locator=>locator.evaluateAll(nodes=>nodes.map(el=>el.hash))
await preview(async({open,url})=>{
  const p=await open(1440,844)
  const visit=async(route,selector)=>{
    await p.goto(url+'#/'+route)
    await p.locator(selector).first().waitFor()
    await fit(p)
  }
  await p.goto(url)
  await p.evaluate(k=>localStorage.setItem(k,JSON.stringify({history:[{id:1,time:1190},{id:2,time:1300}]})),key)
  await p.reload()
  await visit('','.tr-learn .tr-go[href="#/lesson/3"]')
  await visit('courses','.co-courses')
  assert.equal(await p.locator('.co-courses .co-line .sp-row').count(),4)
  const chaptersShown=p.locator('.ch-row>button')
  assert.equal(await chaptersShown.count(),15)
  for(const [i,c] of chapters.entries()){
    const btn=chaptersShown.nth(i),inside=btn.locator('..').locator('.ch-in')
    const wasOpen=(await btn.getAttribute('aria-expanded'))==='true'
    for(let k=0;k<2;k++){
      await btn.press('Enter')
      const expected=k?wasOpen:!wasOpen
      assert.equal(await btn.getAttribute('aria-expanded'),String(expected))
      assert.equal(await inside.isVisible(),expected)
      if(expected)assert.deepEqual(await hashes(inside.locator('.co-line .sp-row')),c.ids.map(id=>'#/lesson/'+id))
    }
  }
  const input=p.getByRole('searchbox',{name:'Найти урок или главу'}),hits=p.locator('.sp-hit')
  for(const [i,id] of ids.entries()){
    for(const text of [courseTitles[id],String(i+1)]){
      await input.fill(text)
      const found=hits.filter({has:p.locator('strong')})
      assert.equal(await found.first().getAttribute('href'),'#/lesson/'+id,text)
      assert.ok((await found.locator('strong').first().innerText()).endsWith(courseTitles[id]))
    }
  }
  for(const c of chapters){
    await input.fill('Глава '+c.id)
    assert.equal(await p.locator('.sp-group a').first().getAttribute('href'),'#/courses/'+c.id)
  }
  await input.fill('Работа с файлами и директориями')
  assert.equal(await hits.first().getAttribute('href'),'#/lesson/3')
  await input.fill('Журналы Nginx')
  await hits.first().press('Enter')
  await p.locator('[data-lesson="17"] #sc-in').waitFor()
  assert.match(await p.title(),/17.*Журналы Nginx/i)
  await p.goBack()
  await p.locator('.sp-hit:focus').waitFor()
  assert.equal(await input.inputValue(),'Журналы Nginx')
  await hits.first().press('Enter')
  await p.locator('.sc-nav a').first().press('Enter')
  await p.locator('.sp-hit:focus').waitFor()
  assert.equal(await input.inputValue(),'Журналы Nginx')
  console.log('Поиск 49 заголовков, 49 номеров, 15 глав и старого названия, оба возврата и фокус')

  await visit('project','.tr-inside')
  const works=p.locator('.tr-inside a[href^="#linux-lab/"]')
  assert.deepEqual((await hashes(works)).sort(),chapters.filter(c=>c.ticket).map(c=>'#linux-lab/'+c.ticket).sort())
  await visit('courses/5','.co-chapter')
  assert.deepEqual(await hashes(p.locator('.sp-list .sp-row')),chapters[4].ids.map(id=>'#/lesson/'+id))
  for(const width of [1440,1024,768,390,360,320]){
    await p.setViewportSize({width,height:844})
    await fit(p)
    const row=await p.locator('.sp-list .sp-row').first().boundingBox()
    assert.ok(row.y+row.height<=844,'Глава 5. Первый урок на экране '+width)
  }
  await go(p,url,3)
  // The prominent heading is now the task. The context above it is the lesson.
  assert.ok(await p.locator('.sc-head h1').evaluate(h=>parseFloat(getComputedStyle(h).fontSize)>=16))
  assert.ok(await p.locator('.sc-instruction h2').evaluate(h=>parseFloat(getComputedStyle(h).fontSize)>=20))
  await fit(p)
  await visit('profile','.co-profile')
  assert.deepEqual((await history(p)).map(r=>r.id),[1,2])
  await p.context().close()

  // Completion in the browser has no influence on the list of VM checks.
  const g=await open(390,844)
  await g.goto(url)
  await g.evaluate(({key,ids})=>localStorage.setItem(key,JSON.stringify({
    history:ids.map((id,i)=>({id,time:2000+i}))
  })),{key,ids})
  await g.goto(url+'#/courses?kind=left')
  await g.reload()
  const pending=g.locator('.co-line a.sp-row[href$="?lab=1"]')
  await pending.first().waitFor()
  const all=await hashes(pending)
  assert.equal(all.length,47)
  assert.deepEqual(new Set(all),new Set(ids.slice(2).map(i=>'#/lesson/'+i+'?lab=1')))
  const first=g.locator('.ch-row>button').first()
  assert.equal(await first.getAttribute('aria-expanded'),'true')
  await first.press('Enter')
  assert.equal(await first.getAttribute('aria-expanded'),'false')
  assert.equal(await pending.count(),45)
  await first.press('Enter')
  assert.deepEqual(await hashes(pending),all)
  const count=Object.keys(lessons.find(t=>t.id===3).checks).length
  for(const [example,passed,total] of [[true,count,47],[false,1,47],[false,count,46]]){
    await g.evaluate(({count,example,passed})=>{
      localStorage.setItem('cyborg.linux.vbox.last.v1.3',JSON.stringify({passed,total:count,example,time:Date.now()}))
    },{count,example,passed})
    await g.reload()
    await pending.first().waitFor()
    assert.equal(await pending.count(),total)
  }
  await g.goto(url+'#/courses/1')
  await g.locator('.co-chapter').waitFor()
  const server=id=>g.locator('.co-line[data-id="'+id+'"] a[href$="?lab=1"]')
  assert.equal(await server(3).getAttribute('data-pass'),'true')
  assert.equal(await server(4).getAttribute('data-pass'),'false')
  assert.equal((await history(g)).length,49)
  console.log('Все 49 разборов, 47 работ, пример, попытка и самостоятельная сдача на одном сервере')
})
