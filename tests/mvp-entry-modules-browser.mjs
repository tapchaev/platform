// Run against a temporary pair. Check first-visit downloads and the same
// transitions after a lost request, with no external service or cache.
import assert from 'node:assert/strict'
import {trialBrowser,mailLogin} from './mvp-trial-harness.mjs'
import {models,act,title,checks,type} from './preview.mjs'

await trialBrowser(async({open,site,jump,engine})=>{
  const login=await open()
  await login.goto(site+'/#/account?next=/order')
  await mailLogin(login,'entry-modules')
  await login.locator('.ob-sheet form input').check()
  await login.locator('.ob-sheet form button').click()
  await login.getByRole('button',{name:'Подтвердить оплату',exact:true}).click()
  await login.getByText('Оплачено',{exact:true}).waitFor()
  const cookies=await login.context().cookies()
  await login.context().close()
  jump(61000)
  for(const id of [3,14]){
    const paid=id===14,base=site+(paid?'/full/':'/')
    const p=await open(390,844)
    if(paid)await p.context().addCookies(cookies)
    let landing=0,questions=0
    await p.route('**/assets/landing-*.js*',r=>++landing===1?r.abort('failed'):r.fallback())
    await p.route('**/assets/assessment-*.js*',r=>++questions===1&&paid?r.abort('failed'):r.fallback())
    await p.goto(base+'#/lesson/'+id)
    await p.locator('#sc-in').waitFor()
    assert.equal(questions,0)
    assert.equal(landing,0)
    if(paid){
      await p.getByRole('button',{name:'Сразу к самопроверке',exact:true}).click()
      await p.getByRole('button',{name:'Попробовать ещё раз',exact:true}).click()
    }else{
      assert.equal(await p.evaluate(()=>typeof window.coursePrice?.get),'function')
      for(const row of models[id].steps){await title(p,row.name);await act(p,row)}
      assert.equal(questions,1,'Typing should prepare the check')
      await p.getByRole('button',{name:'К самопроверке',exact:true}).click()
    }
    const [first,second]=checks(id)
    await title(p,'Самопроверка · 1 из 2')
    await type(p,first.command,'#sc-check')
    await title(p,'Самопроверка · 2 из 2')
    await p.reload()
    await title(p,'Самопроверка · 2 из 2')
    await type(p,second.command,'#sc-check')
    await title(p,'Самопроверка пройдена')
    await p.getByRole('button',{name:'К итогам',exact:true}).click()
    await p.locator('.tr-finish').waitFor()
    const total=paid?3:2
    await p.goto(base+'#/review')
    await p.locator('.co-review h1,.co-review h2').first().waitFor()
    await p.goto(base+'#/profile')
    await p.locator('.co-profile h1,.co-profile h2').first().waitFor()
    assert.equal(questions,total)
    assert.equal(landing,0)
    await p.goto(base+'#map')
    await p.locator('#school .tree img[src]').first().waitFor()
    assert.equal(landing,2)
    await p.goto(base+'#/lesson/'+id)
    await p.locator('.tr-finish').waitFor()
    assert.equal(questions,total)
    await p.context().close()
    console.log(engine,'lesson',id,'check, completion, review, profile and map OK')
  }
  const profile=await open(390,844)
  await profile.context().addCookies(cookies)
  let offline=true
  const attempts=[]
  await profile.route('**/assets/assessment-*.js*',r=>{
    attempts.push(r.request().url())
    return offline?r.abort('failed'):r.fallback()
  })
  await profile.goto(site+'/#/profile?leave=1')
  const question=profile.getByRole('group',{name:'Выход'})
  await question.waitFor()
  const resume=profile.getByRole('button',{name:'Попробовать ещё раз',exact:true})
  await resume.waitFor()
  offline=false
  await resume.click()
  await profile.locator('.cb-course').waitFor()
  await question.getByRole('button',{name:'Остаться'}).click()
  await profile.waitForURL(site+'/#/profile')
  assert.equal(await question.count(),0)
  assert.ok(attempts.length>=2)
  assert.ok(new URL(attempts.at(-1)).searchParams.has('retry'))
  await profile.context().close()
  // An exercise download must not lock a shared computer into the account.
  const exit=await open(390,844)
  await exit.context().addCookies(cookies)
  await exit.route('**/assets/assessment-*.js*',r=>r.abort('failed'))
  await exit.goto(site+'/#/profile?leave=1')
  await exit.getByText('Не получилось загрузить задания.',{exact:true}).waitFor()
  const confirm=exit.getByRole('group',{name:'Выход'})
  await confirm.waitFor({timeout:3000})
  await exit.locator('details').filter({hasText:'Получить копию'}).first().waitFor()
  assert.equal((await (await exit.request.get(site+'/api/me')).json()).in,true)
  await Promise.all([exit.waitForURL(site+'/#start'),confirm.getByRole('button',{name:'Выйти',exact:true}).press('Enter')])
  assert.equal((await (await exit.request.get(site+'/api/me')).json()).in,false)
  await exit.context().close()
  console.log(engine,'logout without assessment OK')

  const school=await open(320,568)
  // A preload and a dynamic import can share a request or independently
  // request the same asset. Fail both URLs, independent of transport timing.
  const loads=[]
  await school.route('**/assets/landing-*.js*',r=>{
    const url=new URL(r.request().url())
    const attempt=url.searchParams.get('retry')||'0'
    loads.push(attempt)
    return attempt==='2'?r.fallback():r.abort('failed')
  })
  await school.goto(site+'/#map')
  const retry=school.getByRole('button',{name:/Не удалось открыть главную/})
  await retry.waitFor()
  assert.deepEqual([...new Set(loads)],['0','1'])
  assert.ok(await retry.evaluate(b=>b.getRootNode().activeElement===b))
  const command=school.locator('#start-cmd')
  await command.fill('pwd')
  await command.press('Enter')
  assert.ok(await retry.evaluate(b=>b.getRootNode().activeElement===b))
  assert.equal(await command.inputValue(),'pwd')
  assert.equal(await school.locator('#start-table form button').innerText(),'Выполнить')
  await school.goto(site+'/#/lesson/3')
  await school.locator('#sc-in').waitFor()
  assert.equal(await retry.count(),0)
  await school.goto(site+'/#map')
  await school.locator('#school .tree img[src]').first().waitFor()
  assert.deepEqual([...new Set(loads)],['0','1','2'])
  assert.equal(loads.filter(n=>n==='2').length,1)
  await school.context().close()
  console.log(engine,'landing fallback and fresh request OK')
})
