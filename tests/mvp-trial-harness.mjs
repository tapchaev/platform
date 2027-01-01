import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {courseOpens} from '../school/trial-offer.mjs'
import {buildTrial,previewMvp} from '../tools/mvp-preview.mjs'

const engines=createRequire(import.meta.url)('playwright')
export async function trialBrowser(run,{at=courseOpens-60000}={}){
  // Start one minute before launch to exercise both sides of the real boundary.
  let time=at
  const engine=process.env.CHAT_BROWSER||'chromium'
  assert.ok(['chromium','firefox','webkit'].includes(engine))
  const {MVP_FREE_WEB:free,MVP_FULL_WEB:full}=process.env
  assert.ok((!free&&!full)||(free&&full),'Set both MVP_FREE_WEB and MVP_FULL_WEB')
  const files=free&&full?{free,full}:buildTrial()
  let app,browser
  try{
    app=await previewMvp({editions:files,now:()=>time})
    const site=app.site,errors=[],outside=[],requests=[]
    browser=await engines[engine].launch(engine==='chromium'?{channel:'chrome',args:['--disable-background-networking']}:{})
    async function open(width=1280,height=800){
      const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',
        hasTouch:width<600,isMobile:width<600&&engine!=='firefox'})
      await ctx.route('**/*',r=>{
        const url=new URL(r.request().url())
        if(url.origin===site||['data:','blob:'].includes(url.protocol)){
          requests.push([r.request().method(),url.pathname])
          return r.continue()
        }
        outside.push(url.hostname)
        return r.abort()
      })
      ctx.on('page',p=>{
        p.setDefaultTimeout(7500)
        p.on('response',r=>{if(r.status()>=500)errors.push([r.status(),new URL(r.url()).pathname])})
        p.on('pageerror',e=>errors.push(p.url()+' '+String(e.stack||e).slice(0,480)))
        p.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|EvalError|ReferenceError|TypeError/i.test(m.text()))errors.push(m.text().slice(0,360))})
      })
      return await ctx.newPage()
    }
    const jump=ms=>{time+=ms}
    try{
      await run({open,site,jump,files,engine,requests,errors,pastOperator:app.pastOperator})
      assert.deepEqual(errors,[])
      assert.deepEqual(outside,[])
    }catch(error){
      console.error(errors.slice(-4),outside)
      for(const context of browser.contexts())for(const page of context.pages()){
        console.error(page.url(),(await page.locator('body').innerText({timeout:1500}).catch(()=>'' )).slice(0,420))
      }
      throw error
    }
  }finally{await browser?.close();await app?.close();files.clean?.()}
}

export async function mailLogin(page,address,{link=false}={}){
  if(link)await page.locator('summary').filter({hasText:'Вход по почте'}).click()
  const form=page.locator('.ac-mail')
  const box=page.locator(link?'.ac-mail-consent':'.ac-agree input:not([name])')
  await box.check()
  await form.locator('#ac-email').fill(address+'@example.test')
  await form.getByRole('button',{name:'Получить код',exact:true}).click()
  const code=await form.locator('output').innerText()
  assert.match(code,/^\d{6}$/)
  await form.locator('#ac-code').fill(code)
  await form.getByRole('button',{name:link?'Привязать почту':'Войти по коду',exact:true}).click()
  if(link)await page.getByText('Почта привязана.',{exact:false}).first().waitFor()
}

export async function yandexLogin(page){
  await page.locator('.ac-agree input:not([name])').check()
  await page.locator('.ac-yandex').click()
}
