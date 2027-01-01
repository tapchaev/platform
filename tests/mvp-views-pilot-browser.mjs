// Synthetic invitation only, no owner keys. One disposable database, two sequential contexts.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {openBase} from '../server/accounts.mjs'
import {inviteDigest} from '../server/testers.mjs'
import {createTesterSite} from '../server/tester-site.mjs'
const engine=process.env.CHAT_BROWSER||'chromium'
const launcher=createRequire(import.meta.url)('playwright')[engine]
const root=process.env.PILOT_DIR
if(!root)throw Error('PILOT_DIR missing')
const free=join(root,'free','web'),full=join(root,'full','web')
const db=openBase(':memory:'),pepper=randomBytes(32).toString('hex')
const invite=randomBytes(15).toString('hex')
const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,invite),limit:5}
const errors=[]
const socket=createServer()
socket.listen(0,'127.0.0.1')
await once(socket,'listening')
const port=socket.address().port,site='http://127.0.0.1:'+port
const asset=JSON.parse(readFileSync(join(full,'.generated.json'))).find(f=>f.startsWith('views-'))
let api,browser
try{
  api=createTesterSite({site,free,full,db,pepper,settings})
  socket.on('request',(req,res)=>api.emit('request',req,res))
  browser=await launcher.launch(engine==='chromium'?{channel:process.env.CHAT_CHANNEL||'chrome',args:['--disable-background-networking']}:{})
  async function open(){
    const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'})
    const p=await ctx.newPage()
    p.setDefaultTimeout(4500)
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin===site||['data:','blob:'].includes(u.protocol))return route.continue()
      errors.push('external')
      return route.abort()
    })
    p.on('pageerror',err=>errors.push(err.name))
    return p
  }
  async function check(p,status){
    const res=await p.request.get(site+'/full/assets/'+asset,{maxRedirects:0})
    assert.equal(res.status(),status)
    assert.match(res.headers()['cache-control'],/no-store/)
    assert.equal((await p.request.get(site+'/assets/'+asset)).status(),404)
  }
  const guest=await open()
  await check(guest,401)
  let down=true
  await guest.route('**/assets/views-*.js*',r=>down?r.abort('failed'):r.fallback())
  await guest.goto(site+'/')
  await guest.getByRole('link',{name:'Получить доступ',exact:true}).first().click()
  const retry=guest.getByRole('button',{name:'Попробовать ещё раз',exact:true})
  await retry.waitFor()
  down=false
  await retry.press('Enter')
  await guest.locator('#tester-promo').fill(invite)
  await guest.locator('#tester-consent').check()
  await guest.locator('.tester-login button[type=submit]').click()
  await guest.locator('#tester-key').waitFor()
  const key=await guest.locator('#tester-key').inputValue()
  await guest.locator('#tester-saved').check()
  await guest.locator('.tester-login button[type=submit]').click()
  await guest.waitForURL(u=>u.pathname==='/full/',{waitUntil:'domcontentloaded'})
  assert.ok(!guest.url().includes(key))
  await check(guest,200)
  const id=(await (await guest.request.get(site+'/api/me')).json()).profile
  assert.ok(id)
  await guest.context().close()
  console.log('pilot restored views on signup and granted access OK')
  const p=await open()
  await p.goto(site+'/full/#/lesson/14')
  await p.locator('#tester-login-key').fill(key)
  await p.locator('#tester-consent').check()
  await p.locator('.tester-login button[type=submit]').click()
  await p.waitForURL(u=>u.pathname==='/full/'&&u.hash.startsWith('#/lesson/14'))
  await p.locator('#sc-in').waitFor()
  assert.ok((await (await p.request.get(site+'/api/me')).json()).profile===id)
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
  await p.goto(site+'/full/#/net/4')
  await p.locator('.nx[data-lesson="4"]').waitFor()
  await p.goto(site+'/full/#/app/1')
  await p.locator('.nx-app h1').first().waitFor()
  await p.goto(site+'/full/#/profile')
  await p.locator('.co-profile').waitFor()
  await p.locator('.cb-lab').waitFor({state:'attached'})
  console.log('pilot repeat key, same profile, lesson 47, net, app, Lab section OK')
  await p.route('**/assets/views-*.js*',r=>r.abort('failed'))
  await p.goto(site+'/full/#/profile?leave=1')
  await p.reload()
  const group=p.getByRole('group',{name:'Выход'})
  await group.waitFor()
  await group.getByText('Проверь, что личный ключ сохранён.',{exact:false}).waitFor()
  await group.getByRole('button',{name:'Выйти на всех устройствах',exact:true}).click()
  await p.waitForURL(url=>url.pathname==='/',{waitUntil:'domcontentloaded'})
  await check(p,401)
  assert.deepEqual(errors,[])
  console.log('pilot logout after lost views, asset denied OK')
}finally{
  await browser?.close()
  api?.close()
  socket.closeAllConnections()
  await new Promise(resolve=>socket.close(resolve))
  db.close()
}
