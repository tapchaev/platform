import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'
import {createFixture} from '../server/account-fixture.mjs'
import {createYooKassa} from '../server/yookassa.mjs'

// Two signed-in learners buy the same course under separately dated terms.
// All provider methods are bound to the in-memory bank.
test('EXT-06 · у двух учеников и повторной покупки остаются свои даты открытия',async t=>{
  const db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'one',1,1),(2,'two',1,1)")
  let time=1_000_000_000
  const now=()=>time,bank=createFixture(now)
  const provider=createYooKassa({db,shopId:'100500',key:'test_fixture',method:'sbp',now,
    returnUrl:'http://127.0.0.1:8123/',fetch:bank.fetch,shopCreatedAt:new Date(time-60000).toISOString()})
  const catalog=opens=>createOrders({db,provider,now,merchant:'100500',allowRepeat:true,requireAcceptance:true,
    offer:{product:'linux',version:'terms-'+opens,title:'Курс',description:'Материалы',terms:'Проба',
      amount:290000,currency:'RUB',support:'https://example.invalid/help',opens}})
  async function buy(shop,user,accepted){
    const info=await shop.run(user,'read')
    const {order}=await shop.run(user,'buy',{version:info.offer.version,
      accepted:info.reorder?.approval||info.approval,...(info.order?{replaces:info.order.id}:{})})
    const payment=db.prepare('SELECT payment FROM orders WHERE id=?').get(order.id).payment
    assert.ok(bank.decide(payment,accepted))
    return shop.run(user,'check',{id:order.id})
  }
  const first=time+60000,second=first+50000,third=second+40000
  const early=catalog(first),late=catalog(second)
  const a=await buy(early,1,true),cancel=await buy(early,2,false)
  assert.equal(cancel.order.status,'cancelled')
  const b=await buy(late,2,true)
  const rights=(shop,x,y)=>assert.deepEqual([1,2].map(user=>shop.access(user,'linux')),[x,y])
  time=first-1
  rights(late,'waiting','waiting')
  time=first
  rights(late,'open','waiting')
  time=second
  rights(early,'open','open')
  await late.run(1,'refund',{id:a.order.id})
  rights(late,'closed','open')
  const next=catalog(third),again=await buy(next,1,true)
  rights(early,'waiting','open')
  assert.deepEqual(again.history.map(row=>[row.id,row.status,row.offer.opens]),[[a.order.id,'refunded',first]])
  assert.deepEqual(b.history.map(row=>[row.id,row.status]),[[cancel.order.id,'cancelled']])
  time=third
  rights(next,'open','open')
  await next.run(2,'refund',{id:b.order.id})
  rights(next,'open','closed')
  assert.equal((await next.run(1,'read')).order.id,again.order.id)
  assert.deepEqual(bank.counts,{created:4,captured:3,refunded:2})
})

// Run explicitly with the two real preview builds and a fresh Playwright profile.
if(process.env.MVP_ACCESS_BROWSER==='1')test('AUTH-01 · весь выпуск, потеря связи, вход с закладки, отзыв на двух устройствах',async t=>{
  const {trialBrowser,mailLogin}=await import('./mvp-trial-harness.mjs')
  await trialBrowser(async({open,site,files,jump,engine,requests})=>{
    const learner=await open(1280,800),reader=await open(375,812)
    const sheet=learner.locator('.ob-sheet')
    const button=(p,name)=>p.getByRole('button',{name,exact:true})
    const paths=dir=>['','index.html',...JSON.parse(readFileSync(join(dir,'.generated.json'))).map(name=>'assets/'+name)]
    const free=paths(files.free),full=paths(files.full)
    let checked=0
    async function edition(p,all,expected){
      const prefix=all?'/full/':'/',root=all?files.full:files.free
      const entries=all?full:free
      for(const file of entries){
        const path=prefix+file
        const options={maxRedirects:0,headers:{'Accept-Encoding':'identity'}}
        const response=expected===200?await p.request.get(site+path,options):await p.request.head(site+path,options)
        try{
          assert.equal(response.status(),expected,path)
          assert.match(response.headers()['cache-control'],/no-store/)
          assert.match(response.headers().vary,/Cookie/)
          if(expected===200)assert.ok((await response.body()).equals(readFileSync(join(root,file||'index.html'))),path)
          checked++
        }finally{await response.dispose()}
      }
    }
    await edition(reader,false,200)
    await edition(reader,true,401)
    await learner.goto(site+'/#/account?next=/order')
    await mailLogin(learner,'paidreader')
    await sheet.locator('form input').check()
    await sheet.locator('form button').click()
    await button(learner.locator('dialog.ob-bank'),'Подтвердить оплату').click()
    await sheet.locator('.ob-waiting').filter({hasText:'11 января 2027'}).waitFor()
    jump(59999)
    await edition(learner,true,403)
    jump(1)
    await edition(learner,true,200)
    const viewer=await open()
    await viewer.goto(site+'/#/account?next=/order')
    await mailLogin(viewer,'otherreader')
    await viewer.locator('.ob-sheet form').waitFor()
    await edition(viewer,true,403)

    const lesson=site+'/full/#/lesson/11'
    await reader.goto(lesson)
    await mailLogin(reader,'paidreader')
    await reader.locator('.ob-sheet').getByText(/^Курс доступен(?: до .+ по Москве)?\.$/).waitFor()
    await button(reader,'Вернуться к уроку').click()
    await reader.waitForURL(/\/full\//)
    assert.equal(reader.url(),lesson)
    await reader.locator('.sc[data-lesson="11"]').waitFor()
    let down=true
    await reader.route(site+'/full/',route=>down&&route.request().method()==='HEAD'?route.abort():route.fallback())
    const dialog=reader.locator('#ob-connection')
    await dialog.waitFor()
    assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)))
    down=false
    await button(dialog,'Проверить ещё раз').press('Enter')
    await dialog.waitFor({state:'hidden'})
    assert.equal(reader.url(),lesson)
    await button(sheet,'Запросить возврат').click()
    await button(sheet,'Подтвердить учебный возврат').press('Enter')
    await sheet.getByText('Учебный возврат подтверждён',{exact:true}).waitFor()
    await reader.bringToFront()
    await reader.locator('.ob-sheet').getByText('Учебный возврат подтверждён',{exact:true}).waitFor()
    await edition(reader,true,403)
    await edition(learner,true,403)
    await edition(reader,false,200)
    assert.equal(requests.filter(([method,path])=>method==='POST'&&path==='/api/order/buy').length,1)
    t.diagnostic(engine+' · адреса редакций '+free.length+' и '+full.length+' · проверено ответов '+checked)
  })
})

if(process.env.MVP_ACCESS_BROWSER==='1')for(const method of ['email','yandex']){
  test('EXT-06 · закладка на втором устройстве без sessionStorage, '+method,async()=>{
    const {trialBrowser,mailLogin,yandexLogin}=await import('./mvp-trial-harness.mjs')
    await trialBrowser(async({open,site,jump,requests})=>{
      const owner=await open(),reader=await open(320,640)
      const login=page=>method==='email'?mailLogin(page,'returning'):yandexLogin(page)
      const button=(p,name)=>p.getByRole('button',{name,exact:true})
      jump(61000)
      await owner.goto(site+'/#/account?next=/order')
      await login(owner)
      const sheet=owner.locator('.ob-sheet')
      await sheet.locator('form input').check()
      await sheet.locator('form button').click()
      await button(owner.locator('dialog.ob-bank'),'Подтвердить оплату').click()
      await sheet.getByText(/^Курс доступен(?: до .+ по Москве)?\.$/).waitFor()
      await reader.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{
        get(){throw new DOMException('Storage blocked','SecurityError')}
      }))
      jump(61000)
      const bookmark=site+'/full/#/lesson/11'
      await reader.goto(bookmark)
      await login(reader)
      await reader.locator('.ob-sheet').getByText(/^Курс доступен(?: до .+ по Москве)?\.$/).waitFor()
      await button(reader,'Вернуться к уроку').press('Enter')
      await reader.waitForURL(/\/full\//)
      assert.equal(reader.url(),bookmark)
      await reader.locator('.sc[data-lesson="11"]').waitFor()
      assert.equal(requests.filter(([method,p])=>method==='POST'&&p==='/api/order/buy').length,1)
    })
  })
}
