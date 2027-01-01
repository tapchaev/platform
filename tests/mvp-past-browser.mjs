// Synthetic admissions are injected by the operator in this process only.
// There is no browser action, URL or imported progress field that can admit.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {trialBrowser,mailLogin,yandexLogin} from './mvp-trial-harness.mjs'

await trialBrowser(async({open,site,pastOperator:review,engine,requests})=>{
  const shot=async(p,id)=>{
    await p.evaluate(()=>document.fonts.ready)
    const problems=await p.evaluate(()=>{
      const cut=[...document.querySelectorAll('.cb-past :is(button,h3,p,pre,select,summary)')]
        .filter(el=>{
          if(!el.clientWidth||el.tagName==='SELECT')return false
          if(el.scrollHeight>el.clientHeight+2)return true
          if(el.scrollWidth<=el.clientWidth+2)return false
          const css=getComputedStyle(el)
          return !(el.tagName==='PRE'&&el.tabIndex===0&&el.getAttribute('aria-label')&&
            css.whiteSpace==='pre'&&css.overflowX==='auto')
        })
      const box=document.querySelector('.cb-past article')
      return [document.documentElement.scrollWidth-innerWidth,...cut.map(el=>el.tagName),
        ...(box&&box.scrollHeight>box.clientHeight+1?['nested article scroll']:[])]
    })
    assert.deepEqual(problems,[0],id)
    if(process.env.MVP_SHOTS){
      mkdirSync(process.env.MVP_SHOTS,{recursive:true})
      await p.screenshot({path:process.env.MVP_SHOTS+'/past-'+id+'.png',animations:'disabled'})
    }
  }
  const login=async(p,name)=>{
    await p.goto(site+'/#/account?next=/profile')
    if(name)await mailLogin(p,name)
    else await yandexLogin(p)
    await p.locator('.cb-who .ac-state[data-now="in"]').waitFor()
    return (await (await p.request.get(site+'/api/me')).json()).profile
  }
  const reader=await open(320,640)
  assert.equal((await reader.request.get(site+'/api/past')).status(),401)
  const owner=await login(reader,'returning')
  const ask=(page,profile,suffix='',method='GET')=>page.request.fetch(site+'/api/past'+suffix,
    {method,headers:profile?{'X-Profile':profile}:{},maxRedirects:0})
  assert.equal((await ask(reader,null)).status(),403)
  assert.equal((await ask(reader,owner,'/linux/11','POST')).status(),405)
  assert.deepEqual(await (await ask(reader,owner)).json(),{items:[]})
  const room=reader.locator('.cb-past'),toggle=room.locator(':scope > summary')
  await toggle.click()
  await room.getByText('Подтверждённых уроков пока нет.',{exact:true}).waitFor()
  await toggle.click()
  for(const [track,id] of [['linux',11],['net',12],['app',1]])review.confirm(owner,track,id,'verified-demo')
  for(const part of ['/linux/5','/net/7','/app/2','/net/012','/linux/0','/linux/11?user=1','/linux/11/','/all']){
    assert.equal((await ask(reader,owner,part)).status(),404,part)
  }
  const first=await ask(reader,owner,'/linux/11')
  assert.equal(first.status(),200)
  assert.match(first.headers()['cache-control'],/no-store/)
  const data=await first.json()
  assert.equal(data.title,'Скрытые файлы')
  assert.equal(data.number,5)
  assert.equal((await ask(reader,owner,'/linux/11','HEAD')).status(),200)
  assert.doesNotMatch(JSON.stringify(data),/verified-demo|mail\.returning|courseTitles|workshopLessons/)
  const denied=async()=>assert.equal((await reader.request.get(site+'/full/',{maxRedirects:0})).status(),403)
  await denied()
  const second=await open()
  const stranger=await login(second,'somebody-else')
  assert.equal((await ask(second,owner,'/linux/11')).status(),409)
  assert.equal((await ask(second,stranger,'/linux/11')).status(),404)
  await second.context().close()
  const shared=await open()
  const sharedId=await login(shared)
  assert.equal((await ask(shared,sharedId)).status(),403)
  assert.throws(()=>review.confirm(sharedId,'linux',11,'not-personal'))
  assert.equal(await shared.locator('.cb-past').count(),0)
  await shared.context().close()
  await reader.bringToFront()
  await toggle.click()
  const btn=(name)=>room.getByRole('button',{name,exact:true})
  const links=room.locator('ol button')
  await links.first().waitFor()
  assert.equal(await links.count(),3)
  await shot(reader,'list')
  for(const [idx,track] of ['linux','net','app'].entries()){
    await links.nth(idx).click()
    const step=room.locator('article')
    await step.waitFor()
    assert.equal(await step.getAttribute('data-track'),track)
    const answer=step.getByText('Показать разбор',{exact:true})
    assert.equal(await step.locator('pre').first().isVisible(),false)
    await answer.press('Enter')
    await step.locator('pre').first().waitFor()
    await step.locator('pre').first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    assert.equal(await step.locator('script,form,img,iframe').count(),0)
    await shot(reader,track)
    if(track==='app'){
      const code=step.locator('pre').last()
      assert.equal(await code.evaluate(p=>getComputedStyle(p).whiteSpace),'pre')
      assert.equal(await code.getAttribute('tabindex'),'0')
      const original=await code.textContent()
      assert.match(original,/class Orders\(BaseHTTPRequestHandler\):/)
      await code.focus()
      await code.press('ArrowRight')
      await reader.waitForFunction(()=>document.activeElement?.tagName==='PRE'&&document.activeElement.scrollLeft>0)
      await code.press('ArrowLeft')
      await reader.waitForFunction(()=>document.activeElement.scrollLeft===0)
      const wrap=step.getByRole('checkbox',{name:/Переносить строки.*результат/})
      await wrap.press('Space')
      await reader.waitForFunction(()=>[...document.querySelectorAll('.cb-past pre')].every(p=>p.scrollWidth<=p.clientWidth+1))
      assert.equal(await code.textContent(),original)
      const source=code.locator('.cb-code-row')
      assert.deepEqual(await source.allTextContents(),original.split('\n'))
      const offset=prefix=>source.filter({hasText:prefix}).locator('.cb-code-text').first().evaluate(s=>s.getBoundingClientRect().x)
      const method=await offset('def do_GET'),child=await offset('self.send_response')
      assert.ok(method>await offset('class Orders'))
      assert.ok(child>method)
      assert.ok(Math.abs(child-await offset('self.end_headers'))<1)
      await shot(reader,'wrapped')
    }
    if(track==='linux'){
      const path=step.locator('pre').last()
      assert.match(await path.textContent(),/\/project_catalog/)
      assert.equal(await path.evaluate(p=>p.clientWidth>=p.scrollWidth),true)
    }
    await btn('Следующий шаг').click()
    assert.equal(await step.locator('pre').first().isVisible(),false)
    await step.getByRole('combobox').selectOption({index:0})
    await btn('К пройденным урокам').click()
    await links.nth(idx).waitFor()
  }
  await links.first().click()
  await room.locator('article').waitFor()
  review.revoke(owner,'linux',11)
  await reader.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await room.locator('article').waitFor({state:'detached'})
  assert.equal((await ask(reader,owner,'/linux/11')).status(),404)
  await denied()
  assert.equal(requests.filter(([verb,url])=>verb==='POST'&&url.startsWith('/api/order')).length,0)
  await reader.context().close()
  console.log(engine,'past lessons · 3 tracks, exact rights, shared and other profiles, revocation OK')
})
