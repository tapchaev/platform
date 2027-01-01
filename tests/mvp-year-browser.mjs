// Simulate calendar boundaries on the server. No local browser clock grants access.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {trialBrowser,mailLogin} from './mvp-trial-harness.mjs'
import {courseOpens} from '../school/trial-offer.mjs'

await trialBrowser(async({open,site,jump,engine,requests})=>{
  const until=Date.parse('2028-01-11T00:00:00+03:00')
  const buys=()=>requests.filter(([m,path])=>m==='POST'&&path==='/api/order/buy').length
  const screen=p=>p.locator('.ob-sheet')
  const button=(p,name)=>screen(p).getByRole('button',{name,exact:true})
  const access=async p=>(await p.request.get(site+'/full/',{maxRedirects:0})).status()
  const capture=async(p,id)=>{
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id)
    if(process.env.MVP_SHOTS){
      mkdirSync(process.env.MVP_SHOTS,{recursive:true})
      await p.screenshot({path:process.env.MVP_SHOTS+'/year-'+id+'.png',fullPage:true,animations:'disabled'})
    }
  }
  async function sign(){
    const p=await open(320,640)
    await p.goto(site+'/#/account?next=/order')
    await mailLogin(p,'year')
    await screen(p).locator('h1').waitFor()
    return p
  }
  async function pay(p){
    const sheet=screen(p)
    const box=sheet.getByRole('checkbox')
    assert.equal(await box.isChecked(),false)
    await box.check()
    await sheet.locator('form button').click()
    await p.getByRole('button',{name:'Подтвердить оплату',exact:true}).click()
    await sheet.getByText('Оплачено',{exact:true}).waitFor()
  }
  const guest=await sign()
  await screen(guest).getByText(/Доступ на 1 год с открытия/).waitFor()
  await pay(guest)
  const expected=/11 января 2028\sг\. в 00:00 по Москве/
  assert.match(await screen(guest).locator('.ob-term').innerText(),expected)
  const receipt=decodeURIComponent(await screen(guest).locator('.ob-receipts a').getAttribute('href'))
  for(const ms of [courseOpens,until])assert.ok(receipt.includes(new Date(ms).toISOString()))
  assert.equal(await access(guest),403)
  await capture(guest,'waiting')
  await guest.context().close()
  jump(until-courseOpens+60000-1)
  // Re-authenticate after the original session ended. A 401 would test the
  // cookie lifetime, not the end of the course entitlement.
  const owner=await sign()
  await screen(owner).getByText(/^Курс доступен до .+ по Москве\.$/).waitFor()
  assert.equal(await access(owner),200)
  assert.equal(await button(owner,'Купить ещё на год').count(),0)
  const idle=await owner.context().newPage()
  await idle.goto(site+'/#/order')
  await screen(idle).getByText(/^Курс доступен до .+ по Москве\.$/).waitFor()
  await owner.goto(site+'/full/#/lesson/11')
  await owner.locator('#sc-in').waitFor()
  jump(1)
  assert.equal(await access(owner),403)
  await idle.bringToFront()
  await button(idle,'Купить ещё на год').waitFor({timeout:3800})
  assert.equal(buys(),1)
  await idle.close()
  await owner.bringToFront()
  await owner.evaluate(()=>window.dispatchEvent(new Event('focus')))
  const renew=button(owner,'Купить ещё на год')
  await renew.waitFor()
  const expired=screen(owner)
  await expired.getByText('Доступ закончился',{exact:true}).waitFor()
  assert.match(await expired.locator('strong').innerText(),/4\s900\s₽/)
  assert.match(await expired.innerText(),/Оплачено за прошлый год · 2\s900\s₽/)
  assert.match(await expired.locator('.ob-waiting').innerText(),expected)
  await expired.getByText(/Прогресс сохранён. Автоматического продления нет/).waitFor()
  assert.equal(await expired.getByText(/^Курс доступен/).count(),0)
  assert.equal(buys(),1)
  await capture(owner,'expired')
  await renew.click()
  await expired.locator('form').waitFor()
  assert.match(await expired.locator('form button').innerText(),/4\s900\s₽/)
  assert.equal(buys(),1)
  await capture(owner,'renew')
  await pay(owner)
  await expired.getByText(/^Курс доступен до .+ по Москве\.$/).waitFor()
  assert.equal(buys(),2)
  assert.equal(await access(owner),200)
  assert.match(await expired.locator('.ob-term').innerText(),/11 января 2029/)
  await expired.locator('.ob-history>summary').click()
  assert.match(await expired.locator('.ob-history article').innerText(),expected)
  assert.equal(await expired.locator('.ob-history article').count(),1)
  await capture(owner,'active')
  await owner.context().close()
  console.log(engine,'год по Москве, истечение, согласие, новая оплата и история OK')
})
