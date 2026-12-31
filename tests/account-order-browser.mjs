// Local, synthetic checkout only. No account flag changes or external navigation.
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {openBase,createAccounts} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
const require=createRequire(import.meta.url)
const engine=process.env.ENGINE||'chromium'
const browser=await require('playwright')[engine].launch(engine==='chromium'?{channel:'chrome'}:{})
const pageHTML=readFileSync(new URL('../docs/handoff/order.html',import.meta.url),'utf8')
  .replace('import {mountOrder}', 'import {mountOrder,orderRequest}')
  .replace('  mountOrder(document',`  const me=await (await fetch('/api/me')).json()
    window.orderTest={request:orderRequest(me.profile),redirect:window.redirect,resume:()=>{location.hash='lesson'}}
    mountOrder(document`)
const moduleJS=readFileSync(new URL('../school/order.mjs',import.meta.url))
const consent={version:'test',text:'Тест'}
const digest=createHash('sha256').update(JSON.stringify(consent)).digest('base64url')
let api,db
const dir=mkdtempSync(join(tmpdir(),'order-browser-'))
const app=createServer((req,res)=>{
  if(req.url.startsWith('/api/'))return api.emit('request',req,res)
  if(req.url.startsWith('/authorize?')){
    const state=new URL(req.url,site).searchParams.get('state')
    res.writeHead(303,{Location:'/api/login/done?code=fixture&state='+state})
    return res.end()
  }
  if(req.url==='/start'){
    res.setHeader('content-type','text/html')
    return res.end('<form method="post" action="/api/login"><input type="hidden" name="digest" value="'+digest+'"><button name="consent" value="test">Sign in</button></form>')
  }
  res.setHeader('content-type',req.url==='/'?'text/html; charset=utf-8':'text/javascript')
  res.end(req.url==='/'?pageHTML:moduleJS)
})
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
const site='http://127.0.0.1:'+app.address().port
async function exercise(width){
  const file=join(dir,width+'.db')
  let p,r,creates=0,redirects=0,refunds=0
  const provider={
    ledger:async scope=>({...scope,complete:true,entries:[p]}),checkoutOrigin:'https://bank.invalid',find:async()=>p??null,
    create:async input=>{creates++;return p={...input,payment:'p',status:'pending',url:'https://bank.invalid/test'}},
    findRefund:async()=>r??null,
    refund:async input=>{refunds++;return r={...input,refund:'r',status:'refunded',refundedAt:Date.now()}}
  }
  const offer={title:'Пробный курс',product:'fixture',amount:12345,currency:'RUB',version:'test',
    opens:Date.now()+86400000,description:'Тестовый урок',terms:'Только для проверки',support:'https://support.invalid/'}
  async function start(path){
    db=openBase(path)
    const orders=createOrders({db,provider,offer,merchant:'test'})
    await orders.resumeAfterRestore()
    api=createAccounts({db,orders,site,oauth:site,client:'fixture',secret:'fixture',pepper:'x'.repeat(32),
      consent,
      fetch:async url=>Response.json(url.pathname==='/token'?{access_token:'test'}:{client_id:'fixture',psuid:'user'})})
  }
  await start(file)
  async function device(){
    const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<500,reducedMotion:'reduce'})
    page.setDefaultTimeout(5000)
    await page.route('**/*',route=>route.request().url().startsWith(site+'/')?route.continue():route.abort())
    await page.exposeFunction('redirect',url=>{
      assert.equal(url,p.url)
      redirects++;Object.assign(p,{status:'paid',paidAt:Date.now()})
    })
    await page.goto(site+'/start')
    await page.getByText('Sign in').click()
    return page
  }
  const first=await device()
  await first.getByText('Деньги спишутся при оплате предзаказа.').waitFor()
  assert.match(await first.locator('strong').innerText(),/123,45/)
  await first.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
  assert.deepEqual(await first.evaluate(async()=>(await axe.run()).violations.map(v=>v.id)),[])
  await first.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')
  await first.keyboard.press('Enter')
  await first.getByText('Проверяем оплату',{exact:true}).waitFor()
  await first.close()
  const copy=(from,to,...options)=>execFileSync(process.execPath,['server/copy.mjs',from,to,...options],{stdio:'pipe'})
  copy(file,file+'.bak')
  api.close();db.close()
  copy(file+'.bak',file+'.restored','--restore')
  await start(file+'.restored')
  const second=await device()
  const click=async name=>{
    const button=second.getByRole('button',{name,exact:true})
    if(width<500)await button.tap()
    else await button.click()
  }
  await click('Проверить статус')
  await second.getByText('Оплачено',{exact:true}).waitFor()
  assert.ok(await second.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await click('Вернуться к текущему уроку')
  assert.equal(new URL(second.url()).hash,'#lesson')
  await second.goBack()
  await second.setViewportSize({width:820,height:width})
  await click('Запросить возврат')
  await click('Отмена')
  assert.equal(await second.evaluate(()=>document.activeElement.textContent),'Запросить возврат')
  await click('Запросить возврат')
  await click('Подтвердить возврат')
  await second.getByText('Деньги возвращены',{exact:true}).waitFor()
  await second.reload()
  await second.getByText('Деньги возвращены',{exact:true}).waitFor()
  assert.deepEqual([creates,redirects,refunds],[1,1,1])
  await second.close()
  api.close();db.close()
  console.log(engine,width,'paid, refund, reload, axe OK')
}
try{
  for(const width of [1366,390,320])await exercise(width)
}finally{await browser.close();app.close();api?.close();if(db?.isOpen)db.close();rmSync(dir,{recursive:true,force:true})}
