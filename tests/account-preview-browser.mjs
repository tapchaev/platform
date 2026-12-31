// Each exercise has an isolated SQLite database and synthetic providers.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {startPreview} from '../server/account-preview.mjs'

const require=createRequire(import.meta.url)
const engine=process.env.ENGINE||'chromium'
const browser=await require('playwright')[engine].launch({
  ...(engine==='chromium'?{channel:'chrome'}:{}),headless:!process.env.SHOW_BROWSER
})
async function exercise(width,success){
  const app=await startPreview({port:0})
  const errors=[],network=[],captures=[]
  try{
    async function device(remember=false){
      const page=await browser.newPage({viewport:{width,height:860},hasTouch:width<500})
      page.setDefaultTimeout(5000)
      page.on('pageerror',err=>errors.push(err.message))
      await page.route('**/*',route=>{
        const url=new URL(route.request().url())
        if(url.origin!==app.site){network.push(url.origin);return route.abort()}
        if(url.pathname==='/api/order/simulate')captures.push(url.pathname)
        return route.continue()
      })
      await page.addInitScript({path:require.resolve('axe-core/axe.min.js')})
      await page.goto(app.site)
      const sign=page.getByRole('button',{name:'Войти с Яндекс ID'})
      await sign.waitFor()
      assert.equal((await page.context().cookies()).length,0)
      assert.equal(await page.locator(':checked').count(),0)
      assert.match(await page.locator('#mode').innerText(),/Один тестовый профиль/)
      await page.locator('a[href="#cookies"]').click()
      await page.locator('#cookies[open]').waitFor()
      await sign.click()
      assert.equal((await page.context().cookies()).length,0)
      await page.locator('[name=consent]').check()
      if(remember)await page.locator('[name=remember]').check()
      await sign.press('Enter')
      await page.locator('#order h2').waitFor()
      const cookies=await page.context().cookies()
      assert.equal(cookies.length,1)
      assert.ok(cookies[0].name.endsWith('-session')&&cookies[0].httpOnly&&cookies[0].sameSite==='Lax')
      assert.equal(cookies[0].expires>0,remember)
      assert.equal(await page.evaluate(()=>document.cookie),'')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      return page
    }
    if(width===1366){
      const guest=await browser.newPage()
      await guest.route('**/*',route=>new URL(route.request().url()).origin===app.site?route.continue():route.abort())
      await guest.goto(app.site)
      await guest.locator('#guest').click()
      await guest.getByText('Прогресс только в этом браузере',{exact:true}).first().waitFor({timeout:10000})
      assert.equal((await guest.context().cookies()).length,0)
      await guest.goto(app.site)
      await guest.locator('[name=consent]').check()
      await guest.locator('[name=digest]').evaluate(el=>{el.value='outdated'})
      await guest.getByRole('button',{name:'Войти с Яндекс ID'}).click()
      await guest.locator('#notice').filter({hasText:'Условия входа изменились'}).waitFor()
      assert.equal(await guest.locator('[name=consent]').isChecked(),false)
      assert.equal((await guest.context().cookies()).length,0)
      assert.equal(new URL(guest.url()).pathname,'/')
      await guest.close()
    }
    const a=await device()
    const click=async(page,name)=>{
      const button=page.getByRole('button',{name})
      if(width<500)await button.tap()
      else await button.click()
    }
    assert.deepEqual(await a.evaluate(async()=>(await axe.run()).violations.map(v=>v.id)),[])
    await click(a,/Перейти к оплате/)
    assert.equal(await a.locator('#bank').isVisible(),false)
    await a.locator('#order [type=checkbox]').check()
    await click(a,/Перейти к оплате/)
    await a.locator('#bank').waitFor()
    if(process.env.SHOTS)await a.screenshot({path:process.env.SHOTS+'/payment-'+width+'.png'})
    await click(a,'Вернуться к заказу')
    await a.reload()
    await click(a,'Проверить статус')
    await click(a,'Продолжить оплату этого заказа')
    await click(a,success?'Подтвердить тестовую оплату':'Отменить платёж')
    const expected=success?'Оплачено':'Оплата отменена'
    const status=page=>page.locator('#order [role=status]')
    await a.getByText(expected,{exact:true}).waitFor()
    if(process.env.SHOTS)await a.screenshot({path:process.env.SHOTS+'/order-'+width+'.png',fullPage:true})
    const b=await device(true)
    assert.equal(await status(b).textContent(),expected)
    assert.equal(captures.length,1)
    if(success){
      await click(b,'Запросить возврат')
      await click(b,'Подтвердить возврат')
      await b.getByText('Деньги возвращены',{exact:true}).waitFor()
      await a.reload()
      await a.getByText('Деньги возвращены',{exact:true}).waitFor()
    }
    await click(b,'Удалить аккаунт')
    await click(b,'Удалить профиль')
    await b.getByText(/Профиль не удалён/).waitFor()
    await b.locator('a[href="#cookies"]').click()
    await b.locator('#cookies[open]').waitFor()
    await click(b,'Выйти на всех устройствах')
    await b.locator('#login').waitFor()
    assert.equal((await b.context().cookies()).length,0)
    await a.reload()
    await a.locator('#login').waitFor()
    assert.deepEqual(errors,[])
    assert.deepEqual(network,[])
    await a.close();await b.close()
    console.log(engine,width,success?'paid + refund':'cancel','consents, cookies, two sessions, logout OK')
  }finally{await app.close()}
}
try{
  for(const width of [1366,390,320])await exercise(width,width!==390)
}finally{await browser.close()}
