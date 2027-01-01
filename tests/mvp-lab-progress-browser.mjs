// One disposable course instance. Real account and Lab transports with a
// synthetic check result. Neither an operator nor a virtual machine is used.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {trialBrowser,mailLogin,yandexLogin} from './mvp-trial-harness.mjs'
import {courseOpens} from '../school/trial-offer.mjs'
import {createAccountLink} from '../lab/practice-only/launcher/account-link.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

await trialBrowser(async({open,site,engine,requests})=>{
  assert.equal(new URL(site).hostname,'127.0.0.1')
  const link=createAccountLink({site:Number(new URL(site).port),now:()=>courseOpens-60000})
  const p=await open(320,640),room=p.locator('.cb-lab'),toggle=room.locator(':scope > summary')
  const login=async(page,shared=false)=>{
    await page.goto(site+'/#/account?next=/profile')
    if(shared)await yandexLogin(page)
    else await mailLogin(page,'lab-learner')
    await page.locator('.cb-who .ac-state[data-now="in"]').waitFor()
  }
  const button=name=>room.getByRole('button',{name,exact:true})
  const visible=text=>room.getByText(text,{exact:true}).waitFor()
  const posted=op=>requests.filter(([verb,path])=>verb==='POST'&&path==='/api/lab/'+op).length
  async function checkLayout(id){
    await p.evaluate(()=>document.fonts.ready)
    const cut=await room.evaluate(box=>[document.documentElement.scrollWidth-innerWidth,
      ...[...box.querySelectorAll('button,summary,h3,input,li,label,strong,p')]
        .filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2))
        .map(el=>el.tagName)])
    assert.deepEqual(cut,[0],id)
    if(process.env.MVP_SHOTS){
      mkdirSync(process.env.MVP_SHOTS,{recursive:true})
      await p.screenshot({path:process.env.MVP_SHOTS+'/lab-'+engine+'-'+id+'.png',animations:'disabled'})
    }
  }

  await login(p)
  const owner=(await (await p.request.get(site+'/api/me')).json()).profile
  assert.ok(!requests.some(([,path])=>path==='/api/lab'))
  await toggle.click()
  const input=room.getByLabel('Код из Lab',{exact:true})
  await input.waitFor()
  assert.match(await room.innerText(),/«Аккаунт Lab».*«Получить код»/)
  assert.deepEqual(await room.locator('.cb-lab-row strong').allTextContents(),['0 из 67','0 из 47'])
  await checkLayout('enter')
  await input.fill('00')
  await input.press('Enter')
  await room.getByRole('alert').waitFor()
  assert.equal(posted('pair'),0)
  assert.ok(await input.evaluate(el=>document.activeElement===el))

  const {code}=await link.manage('start')
  await input.fill((code.slice(0,4)+' '+code.slice(4)).toLowerCase())
  await button('Связать с моим профилем').click()
  await visible('Подтверди в Lab')
  assert.match(await room.innerText(),/«Проверить привязку».*«Да, связать»/)
  const mark=await room.locator('.cb-lab-link strong').innerText()
  assert.equal(mark,owner.slice(0,5))
  assert.equal(mark,(await link.manage('refresh')).profile)
  assert.equal(posted('pair'),1)
  await checkLayout('confirm')
  assert.equal((await link.manage('confirm')).state,'active')
  const task=tasks.find(t=>t.no===3)
  const report=passed=>link.check(task,'check',async()=>({installing:false,passed}),()=>true)
  const keys=Object.keys(task.checks)
  await report(keys.slice(0,1))
  await button('Обновить статус').click()
  await visible('Lab привязана к профилю')
  await room.locator('.cb-lab-works > summary').click()
  const rows=room.locator('ol li')
  await visible('Нужно исправить · 1 из '+keys.length)
  assert.equal(await rows.count(),47)
  assert.match(await rows.nth(2).innerText(),/№ 5 · Скрытые файлы/)
  assert.match(await rows.last().innerText(),/№ 49/)
  await checkLayout('works')
  await report(keys)
  await button('Обновить статус').click()
  await visible('Ждёт подтверждения · '+keys.length+' из '+keys.length)
  await visible('0 из 47')
  const unlink=room.locator('.cb-lab-link summary')
  await unlink.click()
  await button('Отмена').click()
  assert.ok(await unlink.evaluate(el=>document.activeElement===el))
  assert.equal(posted('unlink'),0)
  await p.setViewportSize({width:1280,height:800})
  await unlink.click()
  await checkLayout('unlink')
  await button('Подтвердить отвязку').click()
  await input.waitFor()
  assert.equal(await input.inputValue(),'')
  assert.equal(posted('unlink'),1)
  await assert.rejects(link.manage('refresh'),{status:401})
  await visible('Ждёт подтверждения · '+keys.length+' из '+keys.length)
  // Only the rendered last-work message is simulated here. No attempt is approved.
  const finalWork=tasks.find(t=>t.no===5)
  const lastResult=status=>async route=>{
    const response=await route.fetch(),data=await response.json()
    data.outcome.browser={done:67,total:67,complete:true}
    data.outcome.practice={done:46,total:47,next:finalWork.id}
    data.works.push({id:finalWork.id,status,passed:1,total:1,credited:false})
    await route.fulfill({response,json:data})
  }
  await p.route(site+'/api/lab',lastResult('review'),{times:1})
  await button('Обновить статус').click()
  await visible('Работа № 5 ждёт проверки. Повторять её не нужно. После подтверждения курс будет завершён.')
  await p.route(site+'/api/lab',lastResult('partial'),{times:1})
  await button('Обновить статус').click()
  await visible('Осталась работа № 5. Выполни её на виртуальной машине и дождись подтверждения.')
  await p.route(site+'/api/lab',route=>route.fulfill({status:409,json:{error:'profile'}}))
  await button('Обновить статус').click()
  await room.getByRole('alert').filter({hasText:'Профиль изменился'}).waitFor()
  assert.equal(await rows.count(),0)
  assert.equal(await input.count(),0)
  await p.context().close()
  const shared=await open()
  await login(shared,true)
  assert.equal(await shared.locator('.cb-lab').count(),0)
  console.log(engine,'Lab profile, pairing, 47 rows, pending credit, unlink, stale and shared sessions passed')
})
