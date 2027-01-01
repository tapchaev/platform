// Disposable browser profiles and synthetic mail only. Both editions run on loopback.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {trialBrowser,mailLogin} from './mvp-trial-harness.mjs'

const button=(root,name)=>root.getByRole('button',{name,exact:true})
const status=(page,state)=>page.locator('.ac-state[data-now="'+state+'"]').waitFor()
const copy=page=>page.locator('details').filter({hasText:'Получить копию'})
const focused=element=>element.evaluate(e=>document.activeElement===e)
const mark='cyborg.account.v1'

await trialBrowser(async({open,site,engine,jump,requests})=>{
  const go=(page,path)=>page.goto(site+'/#/'+path)
  const me=async page=>(await page.request.get(site+'/api/me')).json()
  const access=async page=>(await page.request.get(site+'/full/',{maxRedirects:0})).status()
  {
    const lost=await open(320,568)
    await lost.route('**/api/**',r=>r.abort('connectionfailed'))
    await go(lost,'order')
    await lost.getByRole('heading',{name:'Заказ пока недоступен'}).waitFor()
    await lost.getByText(/Не оплачивай повторно/).waitFor()
    await lost.unroute('**/api/**')
    await button(lost,'Повторить').press('Enter')
    await lost.getByRole('link',{name:'Войти и продолжить'}).waitFor()
    await lost.getByRole('heading',{name:/Linux и сети за 2\s900\s₽/}).waitFor()
    assert.ok(!requests.some(([method,path])=>method==='POST'&&path.startsWith('/api/order')))
    await lost.context().close()
  }
  async function login(page,address,state='in'){
    await go(page,'account?next=/profile')
    await mailLogin(page,address)
    await status(page,state)
    assert.equal((await me(page)).in,true)
  }
  async function logout(page,{interrupt=false}={}){
    await button(page.locator('.cb-who'),'Выйти').press('Enter')
    const confirm=page.getByRole('group',{name:'Выход'}),leave=button(confirm,'Выйти')
    if(interrupt){
      try{
        await page.context().setOffline(true)
        await leave.press('Enter')
        await confirm.getByText('Не удалось выйти.',{exact:true}).waitFor()
        assert.equal(await button(confirm,'Выйти и потерять').count(),0)
      }finally{await page.context().setOffline(false)}
      assert.equal((await me(page)).in,true)
    }
    await Promise.all([page.waitForEvent('load'),leave.press('Enter')])
    await page.waitForURL(site+'/#start')
    await page.getByRole('link',{name:'Войти',exact:true}).first().waitFor()
    assert.equal((await me(page)).in,false)
    await go(page,'profile')
    await status(page,'out')
    assert.equal(await copy(page).count(),0)
    assert.equal(await page.locator('.ob-identity').count(),0)
  }
  async function firstStep(page){
    await go(page,'lesson/1')
    const field=page.getByRole('textbox',{name:'Команда Linux'})
    await field.fill('salam')
    await field.press('Enter')
    await page.getByRole('img',{name:'Шаг 2 из 7'}).waitFor()
  }
  async function download(page){
    const row=copy(page)
    if(!await row.locator('button').isVisible())await row.locator('summary').press('Enter')
    const [file]=await Promise.all([page.waitForEvent('download'),button(row,'Сохранить в файл').press('Enter')])
    try{
      const buffer=readFileSync(await file.path())
      const raw=buffer.toString('utf8'),payload=JSON.parse(raw),name=file.suggestedFilename()
      assert.equal(payload.app,'cyborg-obarg-progress')
      assert.equal(payload.version,1)
      assert.match(name,/^cyberobarg-\d{4}-\d{2}-\d{2}\.json$/)
      assert.doesNotMatch(raw,/@example\.test|demoCode|accessToken|cookie|profileId|orderId|cyborg\.account|\/api\/|\/full\//i)
      assert.ok(!raw.includes((await me(page)).profile))
      return {data:payload.data,file:{name,mimeType:'application/json',buffer}}
    }finally{await file.delete()}
  }

  const owner=await open(320,568)
  await login(owner,'export')
  // The downloaded file must not carry the account's order or its access rights.
  jump(61000)
  await go(owner,'order')
  const order=owner.locator('.ob-sheet')
  await order.locator('form input').check()
  await order.locator('form button').click()
  await button(owner.locator('dialog.ob-bank'),'Подтвердить оплату').press('Enter')
  await order.getByText(/^Курс доступен до .+ по Москве\.$/).waitFor()
  const purchase=(await order.locator('.ob-number').innerText()).match(/[a-f0-9-]{36}/)?.[0]
  assert.ok(purchase)
  assert.equal(await access(owner),200)
  await firstStep(owner)
  await go(owner,'profile')
  const name=owner.locator('details').filter({hasText:'Назвать'}).first()
  await name.locator('summary').press('Enter')
  await name.getByRole('textbox').fill('Лада')
  await button(name,'Сохранить').press('Enter')
  await owner.locator('.cb-who').getByText('Лада',{exact:true}).first().waitFor()

  // A failed download must neither export the local guest nor lose keyboard focus.
  const row=copy(owner),save=button(row,'Сохранить в файл')
  await row.locator('summary').press('Enter')
  let downloads=0
  owner.on('download',()=>downloads++)
  try{
    await owner.context().setOffline(true)
    await save.press('Enter')
    await row.getByRole('status').filter({hasText:'Не удалось получить копию'}).waitFor()
    assert.equal(downloads,0)
    assert.ok(await focused(save))
    assert.notEqual(await save.getAttribute('aria-disabled'),'true')
  }finally{await owner.context().setOffline(false)}
  const saved=await download(owner)
  assert.equal(downloads,1)
  assert.ok(!saved.file.buffer.includes(purchase))
  assert.equal(saved.data['cyborg.linux.display.v1'].name,'Лада')
  assert.ok(saved.data['cyborg.linux.first.v1'][1].warm.includes('salam'))

  const guest=await open(1366,800)
  await go(guest,'profile')
  await status(guest,'out')
  const restore=guest.locator('details').filter({hasText:'Перенести или стереть'})
  await restore.locator('summary').press('Enter')
  await guest.locator('input[type=file]').setInputFiles(saved.file)
  await button(restore,'Добавить').press('Enter')
  await guest.locator('.cb-who').getByText('Лада',{exact:true}).first().waitFor()
  await go(guest,'lesson/1')
  await guest.getByRole('img',{name:'Шаг 2 из 7'}).waitFor()
  await go(guest,'lesson/11')
  await guest.locator('.ob-locked').waitFor()
  assert.equal((await me(guest)).in,false)
  assert.equal(await access(guest),401)
  await guest.context().close()
  await logout(owner)
  await login(owner,'another')
  assert.equal(await access(owner),403)
  const other=await download(owner)
  assert.doesNotMatch(JSON.stringify(other.data),/Лада|salam/)
  await owner.context().close()
  console.log(engine,'1/4 · сбой и повтор выгрузки, фокус, перенос шага без оплаты и доступа, чистый второй профиль')

  // localStorage still works if just the tab store is unavailable.
  const tab=await open(1366,800)
  await tab.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{
    get(){throw new DOMException('Tab storage blocked','SecurityError')}
  }))
  await login(tab,'no-tab')
  await firstStep(tab)
  await go(tab,'profile')
  await status(tab,'in')
  assert.ok(await tab.evaluate(k=>localStorage.getItem(k)!==null,mark))
  await logout(tab)
  assert.equal(await tab.evaluate(k=>localStorage.getItem(k),mark),null)
  await go(tab,'lesson/1')
  await tab.getByRole('img',{name:'Шаг 1 из 7'}).waitFor()
  await tab.context().close()
  console.log(engine,'2/4 · выход при запрете sessionStorage удаляет локальный профиль и возвращает гостевой урок')

  // A storage denial is not a denied cookie. The server session must remain revocable.
  const blocked=await open(375,812)
  await blocked.addInitScript(()=>{
    for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{
      get(){throw new DOMException('Storage blocked','SecurityError')}
    })
  })
  const before=requests.length
  await firstStep(blocked)
  await blocked.getByText(/Хранилище недоступно/).first().waitFor()
  await blocked.reload()
  await blocked.getByRole('img',{name:'Шаг 1 из 7'}).waitFor()
  await login(blocked,'no-storage','limited')
  assert.equal(await copy(blocked).count(),0)
  assert.match(await blocked.locator('.ac-state').innerText(),/прогресс не сохраняется в аккаунте/i)
  await go(blocked,'order')
  await blocked.getByRole('heading',{name:'Заказ пока недоступен'}).waitFor()
  await blocked.getByRole('link',{name:'К профилю'}).press('Enter')
  await status(blocked,'limited')
  await firstStep(blocked)
  await go(blocked,'profile')
  await status(blocked,'limited')
  await logout(blocked,{interrupt:true})
  assert.deepEqual(requests.slice(before).filter(([,path])=>path==='/api/progress'),[])
  const restored=await blocked.context().newPage()
  await go(restored,'profile')
  await status(restored,'out')
  jump(61000)
  await login(restored,'no-storage')
  await go(restored,'lesson/1')
  await restored.getByRole('img',{name:'Шаг 1 из 7'}).waitFor()
  await restored.context().close()
  console.log(engine,'3/4 · запрет обоих хранилищ, урок для гостя и после входа, повтор выхода, вход без чужих шагов')

  // The remaining space cannot hold another copy of the guest's data.
  jump(610000)
  const full=await open(320,640)
  await full.addInitScript(()=>{
    const set=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(key==='cyborg.account.paused.v1')throw new DOMException('Storage full','QuotaExceededError')
      return set.call(this,key,value)
    }
  })
  const start=requests.length
  await firstStep(full)
  await go(full,'account?next=/profile')
  await mailLogin(full,'no-space')
  const carry=full.locator('dialog.carry')
  await button(carry,'Не переносить').press('Enter')
  await carry.getByRole('alert').filter({hasText:'Не хватает места'}).waitFor()
  const exit=button(carry,'Выйти из аккаунта')
  await exit.scrollIntoViewIfNeeded()
  assert.ok(await exit.evaluate(el=>{
    const box=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
  }))
  await Promise.all([full.waitForEvent('load'),exit.press('Enter')])
  await full.waitForURL(site+'/#start')
  await full.getByText('Ты вышел из аккаунта.',{exact:true}).waitFor()
  assert.equal((await me(full)).in,false)
  await go(full,'lesson/1')
  await full.getByRole('img',{name:'Шаг 2 из 7'}).waitFor()
  assert.deepEqual(requests.slice(start).filter(([method,path])=>method==='PUT'&&path==='/api/progress'),[])
  await full.context().close()
  console.log(engine,'4/4 · при нехватке места можно выйти без переноса и продолжить с гостевого шага')
})
