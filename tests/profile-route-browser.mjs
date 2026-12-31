// Read-only course preview, test accounts with known history and fabricated
// receipts. A receipt here exercises resume/display, never the VM check itself.
import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
import {preview,ids,fit,tabThroughLinks} from './preview.mjs'
const criteria=lessons.map(t=>[t.id,Object.keys(t.checks).length])
await preview(async({open,url})=>{
  // Open the tree before the lesson bundle is requested. Only the two old
  // introductory records complement the last 47 history entries.
  const full=await open(1366,800)
  await full.addInitScript(ids=>{
    if(localStorage.getItem('cyborg.linux.path.v1'))return
    const history=ids.slice(2).map((id,i)=>({id,time:1000+i}))
    const record=(passed,time)=>({commands:[],passed,time})
    localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history}))
    localStorage.setItem('cyborg.linux.first.v1',JSON.stringify({
      1:record(['hostname','whoami','pwd','hostname'],1),
      2:record(['ls','cd sites','mkdir portfolio','cd portfolio','pwd','mkdir images','cd images','pwd'],2)
    }))
  },ids)
  async function tree(){
    await full.goto(url+'#map')
    const linux=full.locator('#nodes button[data-index="1"]')
    await linux.press('Enter')
    const start=full.locator('#info .primary')
    await start.waitFor()
    const result=await full.evaluate(()=>{
      const host=document.getElementById('school').shadowRoot,path=window.linuxPath
      return {count:host.querySelector('.tr-who small').textContent,lamps:host.querySelectorAll('[data-lamp]').length,
        total:path.format(path.talkTime(path.order)),next:path.nextId()??null,
        action:host.querySelector('#start-next strong').textContent,
        href:host.querySelector('#start-next').getAttribute('href'),
        times:[...host.querySelectorAll('#info .program small')].map(e=>e.textContent)}
    })
    result.link=await start.getAttribute('href')
    await full.keyboard.press('Escape')
    await full.locator('#school dialog[open]').waitFor({state:'hidden'})
    return result
  }
  const early=await tree()
  assert.equal(early.count,'Linux · 49 из 49')
  assert.equal(early.lamps,15)
  assert.equal(early.next,null)
  assert.equal(early.href,'#/courses')
  assert.equal(early.link,early.href)
  assert.equal(early.action,'Открыть весь курс')
  assert.equal(early.times.length,15)
  assert.ok(early.times.every(t=>/ч|мин/.test(t)))
  await full.goto(url+'#/profile')
  await full.locator('.co-profile').waitFor()
  assert.equal(await full.locator('.cb-two b').first().innerText(),'49 из 49')
  assert.deepEqual(await tree(),early)
  console.log('До загрузки и после · 49/49, 15 глав, их время,',early.total,'и действие «Открыть весь курс»')
  await full.context().close()

  for(const w of [1366,360]){
    const p=await open(w,w<700?640:800)
    const go=hash=>p.goto(url+'#/'+hash)
    const page=p.locator('.co-profile')
    const work=p.locator('a[href="#/courses?kind=left"]').first()
    const row=id=>p.locator('.co-line[data-id="'+id+'"]')
    const route=id=>'#/lesson/'+id+'?lab=1'
    await p.goto(url)
    async function profile(done,passed=[]){
      await p.evaluate(({done,passed,criteria})=>{
        localStorage.clear()
        const time=Date.now()-1e5
        localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:done.map((id,i)=>({id,time:time+i}))}))
        for(const [id,count] of criteria)if(passed.includes(id)){
          // Pre-upgrade, previously full marks at the old thresholds.
          const total=id===49?9:id===21?5:count
          localStorage.setItem('cyborg.linux.vbox.earned.v1.'+id,JSON.stringify({example:false,total,passed:total,time,failed:[]}))
        }
      },{done,passed,criteria})
      await go('profile')
      await p.reload()
      await work.waitFor()
      await fit(p)
    }
    const server=async id=>{
      await p.waitForURL(u=>u.hash===route(id))
      await p.locator('.vm-modes .vm-entry[aria-pressed=true]').waitFor()
      await p.locator('.vm-room:visible').waitFor()
      assert.equal(await p.locator('.sc-term:visible').count(),0)
      await fit(p)
    }
    async function visitProfileAndBack(selector){
      const before=p.url()
      await p.locator('a[href="#/profile"]:visible').first().press('Enter')
      await page.waitFor()
      await p.goBack()
      await p.locator(selector).first().waitFor()
      assert.equal(p.url(),before)
    }
    await profile(ids.slice(0,4))
    assert.match(await page.innerText(),/0 из 2/)
    for(const id of [4,3]){
      const link=page.locator('a[href="'+route(id)+'"]')
      assert.match(await link.innerText(),id===4?/Зачёт ещё не сдан/:/Тренировка ещё не пройдена/)
      await link.press('Enter')
      await server(id)
      const back=p.locator('.sp-rail a[href="#/profile"]')
      assert.match(await back.innerText(),/Мой прогресс/)
      if(id===3)await back.press('Enter')
      else await p.goBack()
      await work.waitFor()
    }
    await work.press('Enter')
    const activeFilter=p.locator('.co-tools select:focus')
    await activeFilter.waitFor()
    assert.ok(await activeFilter.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el
    }),'Фильтр не должен находиться за панелью или за пределами экрана')
    const target=row(4)
    await target.waitFor()
    await p.locator('.co-courses select').selectOption('exam')
    await p.locator('.co-courses input').first().fill('Сборка каталога')
    await target.getByText('Сборка каталога',{exact:false}).first().waitFor()
    await visitProfileAndBack('.co-kind select')
    assert.equal(await p.locator('.co-kind select').inputValue(),'exam')
    assert.equal(await p.locator('.co-courses input').first().inputValue(),'Сборка каталога')
    await target.waitFor()
    const links=target.locator('a')
    assert.deepEqual(await links.evaluateAll(as=>as.map(a=>a.getAttribute('href'))),[route(4),'#/lesson/4'])
    await links.first().focus()
    await p.keyboard.press(tabThroughLinks)
    assert.ok(await links.last().evaluate(a=>document.activeElement===a))
    await links.first().press('Enter')
    await server(4)
    await visitProfileAndBack('.vm-room:visible')
    await server(4)
    await go('courses?kind=exam')
    const search=p.locator('.co-tools input')
    await search.evaluate(el=>el.closest('.co-tools').scrollIntoView({block:'start'}))
    const y=async()=>Math.round((await search.boundingBox()).y)
    const start=await y()
    await search.fill('урок 3')
    assert.equal(await p.locator('.sp-hit').count(),0)
    await p.locator('.co-kind select').waitFor()
    const expand=p.getByRole('button',{name:'Искать по всему курсу'})
    await expand.waitFor()
    assert.ok(Math.abs(await y()-start)<=2,'Поле поиска сместилось при пустом результате')
    await expand.press('Enter')
    await p.locator('.sp-hit[href="#/lesson/3"]').waitFor()
    assert.equal(await search.inputValue(),'урок 3')
    assert.ok(await search.evaluate(el=>document.activeElement===el))
    assert.ok(!p.url().includes('kind='))
    assert.ok(Math.abs(await y()-start)<=2,'Поле поиска сместилось после снятия фильтра')
    await fit(p)
    const current=p.locator('a[href="#/courses"]:visible').first()
    await current.press('Enter')
    await p.waitForURL(u=>u.hash==='#/courses')
    assert.equal(await search.inputValue(),'')
    await p.locator('.co-notes.tr-long summary').press('Enter')
    const kind=p.locator('.co-kind select')
    await kind.focus()
    await kind.selectOption('train')
    await p.locator('.co-tools :is(select,input):focus').waitFor()
    assert.equal(await kind.inputValue(),'train')
    await go('courses/4')
    const chapter=p.locator('.co-chapter .sp-row')
    await chapter.first().waitFor()
    const hrefs=()=>chapter.evaluateAll(links=>links.map(a=>a.hash))
    const rows=await hrefs()
    await visitProfileAndBack('.co-chapter .sp-row')
    assert.deepEqual(await hrefs(),rows)
    await profile(ids.slice(0,4),[4])
    assert.match(await page.innerText(),/1 из 2/)
    assert.equal(await page.locator('a[href="'+route(4)+'"]').count(),0)
    await profile(ids)
    assert.match(await page.innerText(),/0 из 47/)
    await go('')
    const landing=p.locator('.tr-learn')
    await landing.waitFor()
    assert.doesNotMatch(await landing.innerText(),/Сервер работает|магазин работает|HTTPS настроен/i)
    const all=criteria.map(([id])=>id)
    await profile(ids,all.filter(id=>![45,6,49].includes(id)))
    assert.match(await page.innerText(),/44 из 47/)
    const delayed=page.locator('a[href="'+route(45)+'"]')
    assert.match(await delayed.innerText(),/Урок 21/)
    await delayed.press('Enter')
    await server(45)
    await profile(ids,all)
    assert.match(await page.innerText(),/47 из 47/)
    assert.equal(await page.locator('a[href*="?lab=1"]').count(),0)
    await work.press('Enter')
    await p.getByText('На сервере сделано всё.',{exact:true}).waitFor()
    await search.fill('сети')
    await expand.waitFor()
    assert.equal(await p.locator('.tr-hits a').count(),0)
    await expand.press('Enter')
    await p.locator('.tr-hits a[href="#/net"]').waitFor()
    await fit(p)
    await p.context().close()
    console.log(w,'отложены 3 и 4, поиск, фильтр, глава и режим после профиля, зачёт, 49 разборов без работ, 44/47, 47/47 со старыми зачётами')
  }
})
