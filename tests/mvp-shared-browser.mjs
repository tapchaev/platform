// Follow one live lesson tab through a change of owner on a shared device.
import assert from 'node:assert/strict'
import {trialBrowser,mailLogin} from './mvp-trial-harness.mjs'
import {models,checks,act,type,title,history} from './preview.mjs'

const button=(root,name)=>root.getByRole('button',{name,exact:true})
const ready=page=>page.locator('.ac-state[data-now="in"]').waitFor()
const checkStep=(page,n)=>title(page,'Самопроверка · '+n+' из 2')

await trialBrowser(async({open,site,engine,jump})=>{
  const go=(page,path)=>page.goto(site+path)
  const lesson=id=>(id===11?'/full/':'/')+'#/lesson/'+id
  const synced=async page=>{
    const response=await page.waitForResponse(r=>r.url()===site+'/api/progress'&&r.request().method()==='PUT')
    assert.ok(response.ok())
    assert.equal(await response.finished(),null)
  }
  async function partial(page,id){
    await go(page,lesson(id))
    if(id===11)await button(page,'Сразу к самопроверке').click()
    else{
      for(const step of models[id].steps){
        await title(page,step.name)
        await act(page,step)
      }
      await button(page,'К самопроверке').click()
    }
    await checkStep(page,1)
    await type(page,checks(id)[0].command,'#sc-check')
    await checkStep(page,2)
    await page.reload()
    await checkStep(page,2)
    assert.deepEqual(await history(page),[])
  }
  async function fresh(page,id){
    await page.bringToFront()
    // Let the new owner see the initial screen before explicitly reloading.
    // Opening the full edition starts a new document and an initial sync.
    if(id===11)await Promise.all([synced(page),go(page,lesson(id))])
    else if(page.url()!==site+lesson(id))await go(page,lesson(id))
    await title(page,models[id].steps[0].name)
    await Promise.all([synced(page),page.reload()])
    await title(page,models[id].steps[0].name)
    assert.equal(await page.locator('#sc-check').count(),0)
    assert.deepEqual(await history(page),[])
  }
  for(const id of [3,4]){
    const student=await open(375,750)
    await partial(student,id)
    const account=id===3?student:await student.context().newPage()
    await go(account,'/#/account?next=/profile')
    await mailLogin(account,'decline'+id)
    await Promise.all([account!==student&&synced(student),button(account.locator('dialog.carry'),'Не переносить').click()])
    await ready(account)
    await fresh(student,id)
    await student.context().close()
    console.log(engine,'№'+id,'· ответ гостя сохранился при перезагрузке и сброшен после отказа от переноса',id===3?'в той же вкладке':'в другой вкладке')
  }

  // Two independent trial orders grant the same lesson to two different learners.
  jump(61000)
  async function purchase(page,address){
    await go(page,'/#/account?next=/order')
    await mailLogin(page,address)
    const sheet=page.locator('.ob-sheet')
    await sheet.locator('form input').waitFor()
    assert.equal(await page.locator('.ob-target').count(),0,'цель прежнего профиля не переносится')
    await sheet.locator('form input').check()
    await sheet.locator('form button').click()
    await button(page.locator('dialog.ob-bank'),'Подтвердить оплату').click()
    await sheet.getByText(/^Курс доступен до .+ по Москве\.$/).waitFor()
    return (await (await page.request.get(site+'/api/me')).json()).profile
  }
  const student=await open(1366,800)
  const first=await purchase(student,'student-a')
  await partial(student,11)
  const neighbour=await student.context().newPage()
  await go(neighbour,'/#/order?next=/net/4')
  await neighbour.locator('.ob-target').filter({hasText:'Сети · 4'}).waitFor()
  await go(neighbour,'/')
  await neighbour.locator('a.trial-lead').filter({hasText:'Мой заказ и оплата'}).waitFor()
  await go(neighbour,'/#/profile')
  await ready(neighbour)
  await button(neighbour.locator('.cb-who'),'Выйти').click()
  await Promise.all([neighbour.waitForEvent('load'),button(neighbour.getByRole('group',{name:'Выход'}),'Выйти').click()])
  await neighbour.waitForURL(site+'/#start')
  await neighbour.getByRole('link',{name:'Войти',exact:true}).first().waitFor()
  assert.equal((await student.request.get(site+'/full/',{maxRedirects:0})).status(),401)
  await neighbour.locator('a.trial-lead').filter({hasText:/2\s900\s₽/}).waitFor()
  await go(neighbour,'/#/order')
  await neighbour.getByRole('link',{name:'Войти и продолжить'}).waitFor()
  assert.equal(await neighbour.locator('.ob-target').count(),0)
  const second=await purchase(neighbour,'student-b')
  assert.ok(first&&second&&first!==second)
  await fresh(student,11)
  await button(student,'Сразу к самопроверке').click()
  await checkStep(student,1)
  await type(student,checks(11)[1].command,'#sc-check')
  await checkStep(student,1)
  assert.deepEqual(await history(student),[])
  await student.context().close()
  console.log(engine,'№5 · выход в соседней вкладке, новый профиль, отдельная покупка, второй ответ без первого не зачтён')
})
