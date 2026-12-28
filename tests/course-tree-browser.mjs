// Check the public course tree and the way back in a fresh browser profile.
// No calls to the student's local agent, even when testing the public domain.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {serveCourse} from '../lab/pilot/web.mjs'
import {chapters} from '../school/path.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const names=['Сети','Linux','DevOps','Кибербезопасность']
const key='cyborg.linux.path.v1'
try{
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(9500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  await p.route('**/*',r=>r.request().url().startsWith(base)&&r.request().method()==='GET'?r.continue():r.abort())
  const q=s=>p.locator(s)
  const go=hash=>p.goto(base+'#'+hash)
  const click=s=>q(s).click()
  const checkTree=async()=>{
    await q('#nodes .node').first().waitFor()
    assert.deepEqual(await q('#nodes .node').allInnerTexts(),names)
    assert.equal(await q('#nodes .node svg:visible').count(),4)
    assert.equal(await q('.branch .wire').count(),4)
    assert.equal(await q('#nodes .node.soon').innerText(),'DevOps')
    const tree=p.getByRole('group',{name:'Дерево курсов. Выбери направление.',exact:true})
    assert.equal(await tree.getByRole('button').count(),names.length)
    for(const name of names){
      const status=name==='DevOps'?'Скоро':'Доступно'
      assert.equal(await tree.getByRole('button',{name:name+', '+status,exact:true}).count(),1)
    }
  }
  await go('map')
  await checkTree()
  assert.equal(await q('#nodes .dot:visible').count(),4)
  const linux=q('#nodes .node').filter({hasText:'Linux'})
  await linux.press('Enter')
  await q('#ridge[data-chapter="1"]').waitFor()
  assert.equal(new URL(p.url()).hash,'#ridge')
  assert.equal(await q('#launch-step').getAttribute('href'),'#/lesson/1')
  assert.equal(await q('#points a').count(),15)
  await click('.ridge-toolbar a')
  await q('#directions').waitFor()
  assert.deepEqual(await q('#directions strong').allInnerTexts(),['Linux','Сети','Кибербезопасность'])
  assert.match(await q('#upcoming').innerText(),/Скоро\s*DevOps/)
  await click('[data-course=secure]')
  await click('#info .choice:nth-of-type(2)')
  assert.match(await q('#answer').innerText(),/Верно/)
  await p.keyboard.press('Escape')
  await q('[data-course=secure]:focus').waitFor()
  await click('#upcoming')
  assert.match(await q('#info').innerText(),/DevOps/)
  await click('#info button.primary')
  await q('#ridge[data-chapter="1"]').waitFor()
  await click('#school .brand')
  await checkTree()
  await click('#nodes [data-index="0"]')
  assert.equal(await q('#info .program .link').count(),6)
  await click('#all')
  await q('#tracks').waitFor()
  await click('[data-course=network]')
  await click('.student-welcome .switch')
  await q('#netlab .lead').waitFor()
  await go('/profile')
  await click('.ed-brand')
  await checkTree()
  await go('/lab')
  await click('.ed-tree')
  await checkTree()
  const history=chapters[0].ids.map((id,i)=>({id,time:1000+i}))
  const next=chapters[1].ids[0]
  await p.evaluate(({key,history,next})=>localStorage.setItem(key,JSON.stringify({history,last:next})),{key,history,next})
  await p.reload()
  await linux.click()
  await q('#ridge[data-chapter="2"]').waitFor()
  assert.equal(await q('#launch-step').getAttribute('href'),'#/lesson/'+next)
  await go('/profile')
  await click('.ed-tree')
  await checkTree()
  assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).history,key),history)
  for(const width of [1024,999,390,320]){
    await p.setViewportSize({width,height:800})
    await go('map')
    await checkTree()
    if(width<1000){
      await click('.actions .subtle')
      assert.equal(await q('#info .row').count(),4)
      await click('#exit')
    }
    await go('tracks')
    await q('#directions').waitFor()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await click('[data-course=terminal]')
    await q('#ridge[data-chapter="2"]').waitFor()
    await go('ridge/7')
    await q('#ridge[data-chapter="7"]').waitFor()
    assert.equal(await q('#launch-step').getAttribute('href'),'#/lesson/'+chapters[6].ids[0])
    await go('/profile')
    await click('.ed-brand')
    await checkTree()
  }
  assert.deepEqual(errors,[])
  console.log('Four public directions, keyboard, quiz, networks, profile return, direct Linux entry, resumed chapter and narrow links OK')
}finally{await browser.close();server.close()}
