// Real local account API and course client. The owner flag changes only in the
// intercepted page of the isolated browser. No third-party requests or VM.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {startPreview} from '../server/account-preview.mjs'

const engine=process.env.ENGINE||'chromium'
const original=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const enabled=original.replace('createAccountUI(P,account,{"accounts":false','createAccountUI(P,account,{"accounts":true')
assert.notEqual(original,enabled)
const browser=await createRequire(import.meta.url)('playwright')[engine].launch(engine==='chromium'?{channel:'chrome'}:{})
const app=await startPreview({port:0})
const profile=app.site+'/course#/profile',path='cyborg.linux.path.v1',display='cyborg.linux.display.v1'
const errors=[]
const mark='cyborg.account.v1'
async function device(width){
  const ctx=await browser.newContext({viewport:{width,height:860},hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'})
  ctx.setDefaultTimeout(12000)
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!==app.site)return route.abort()
    if(url.pathname==='/course')return route.fulfill({contentType:'text/html; charset=utf-8',body:enabled})
    return route.continue()
  })
  return ctx.newPage()
}
async function login(page,destination=profile){
  await page.goto(app.site)
  await page.locator('#signin [name=consent]').check()
  await page.locator('#signin button').click()
  await page.locator('#order h2').waitFor()
  await page.goto(destination+'?account=in')
}
const status=(page,state)=>page.locator('.ac-state[data-now="'+state+'"]').waitFor()
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const progress=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))?.history?.map(x=>x.id)||[],path)
const seed=(page,ids,name)=>page.evaluate(({key,display,ids,name})=>{
  const steps=ids.includes(3)?{3:515}:{}
  localStorage.setItem(key,JSON.stringify({history:ids.map(id=>({id,time:id*1000})),steps,last:ids.at(-1)}))
  if(name)localStorage.setItem(display,JSON.stringify({name,hints:true}))
},{key:path,display,ids,name})

try{
  const first=await device(1366)
  await first.goto(profile)
  await seed(first,[1,2,3],'Ученик')
  await login(first)
  await click(first,'Перенести в аккаунт')
  await status(first,'in')

  const second=await device(390)
  await login(second)
  await status(second,'in')
  assert.deepEqual(await progress(second),[1,2,3])
  await second.getByText('3 из 7',{exact:true}).first().waitFor()
  await second.goto(app.site+'/course#/lesson/3')
  await second.locator('#finish-title[data-lesson="3"]').waitFor()
  await second.goto(profile)
  await status(second,'in')

  // The lesson can render before the first sync response on a direct return.
  const direct=await device(390),gate=Promise.withResolvers()
  await direct.route('**/api/progress',async route=>{
    if(route.request().method()==='PUT')await gate.promise
    await route.continue()
  })
  await login(direct,app.site+'/course#/lesson/3')
  try{
    await direct.locator('.sc-play').waitFor()
    assert.deepEqual(await progress(direct),[])
  }finally{gate.resolve()}
  await direct.locator('#finish-title[data-lesson="3"]').waitFor()
  assert.equal(new URL(direct.url()).hash,'#/lesson/3')
  await direct.context().close()

  const a=await device(1366),b=await a.context().newPage()
  await b.goto(profile)
  await status(b,'out')
  await seed(b,[11],'Гость')
  await login(a)
  await a.locator('dialog.carry').filter({hasText:'Гость'}).waitFor()
  await seed(b,[11,12],'Сосед')
  await click(a,'Перенести в аккаунт')
  await a.locator('dialog.carry [role=alert]').waitFor()
  assert.match(await a.locator('dialog.carry').innerText(),/Сосед/)
  await click(a,'Не переносить')
  await Promise.all([status(a,'in'),status(b,'in')])
  assert.deepEqual(await progress(a),[1,2,3])

  // Export only the signed-in profile. The parked guest stays in this browser.
  await a.getByText('Получить копию',{exact:true}).click()
  const downloaded=a.waitForEvent('download')
  await click(a,'Сохранить в файл')
  const file=await downloaded
  try{
    const text=readFileSync(await file.path(),'utf8')
    assert.match(file.suggestedFilename(),/^cyberobarg-\d{4}-\d{2}-\d{2}\.json$/)
    assert.deepEqual(JSON.parse(text).data[path].history.map(h=>h.id),[1,2,3])
    assert.doesNotMatch(text,/Сосед|Гость|cyborg\.account|X-Profile/)
    assert.equal(await a.locator('input[type=file]').count(),0)
  }finally{await file.delete()}

  // Hold the final POST, then let a neighbouring tab write one more lesson.
  const release=Promise.withResolvers()
  await a.route('**/api/logout',async route=>{await release.promise;await route.continue()},{times:1})
  const started=a.waitForRequest(app.site+'/api/logout')
  await click(a,'Выйти')
  await click(a.getByRole('group',{name:'Выход'}),'Выйти')
  await started
  await seed(b,[1,2,3,4])
  const left=a.waitForEvent('load')
  release.resolve()
  await left
  await a.goto(profile)
  await Promise.all([status(a,'out'),status(b,'out')])
  assert.deepEqual(await progress(a),[11,12])
  await login(a)
  await click(a,'Не переносить')
  await status(a,'in')
  assert.deepEqual(await progress(a),[1,2,3,4])
  await second.bringToFront()
  await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await second.getByText('4 из 7',{exact:true}).first().waitFor()

  await second.locator('summary').filter({hasText:'Аккаунт'}).last().click()
  await click(second,'Удалить')
  await status(second,'out')
  await second.reload()
  await status(second,'out')
  assert.deepEqual(await progress(second),[])
  assert.equal(await second.evaluate(k=>localStorage.getItem(k),display),null)
  assert.equal(await second.evaluate(k=>localStorage.getItem(k),mark),null)
  await a.bringToFront()
  await a.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await status(a,'out')
  assert.deepEqual(await progress(a),[11,12])
  assert.deepEqual(errors,[])
  console.log(engine,'two devices, guest choice, delayed logout, visible progress, deletion and revocation OK')
}finally{
  await browser.close()
  await app.close()
}
