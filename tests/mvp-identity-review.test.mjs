import test from 'node:test'
import assert from 'node:assert/strict'
import {startPreview} from '../server/account-preview.mjs'

// Two browsers share the synthetic Yandex ID. The actual preview implements
// every redirect locally. Never follow a redirect outside this exact origin.
async function fixture(t){
  let time=Date.now()
  const offer={product:'course',version:'1',title:'Учебный курс',description:'Практика',terms:'Проба',
    support:'https://example.invalid/help',currency:'RUB',amount:12000,opens:time}
  const {site,close}=await startPreview({port:0,course:{offer,now:()=>time}})
  t.after(close)
  assert.equal(new URL(site).hostname,'127.0.0.1')
  const {version,digest}=await (await fetch(site+'/api/consent',{redirect:'error'})).json()
  const agreed={consent:version,digest}
  function device(){
    const cookies=new Map()
    async function request(path,data,status=200,profile){
      const target=new URL(path,site)
      assert.equal(target.origin,site)
      const form=data instanceof URLSearchParams
      const result=await fetch(target,{method:data?'POST':'GET',redirect:'manual',
        headers:{origin:site,cookie:[...cookies.values()].join('; '),...(profile?{'X-Profile':profile}:{}),
          ...(!form&&data?{'Content-Type':'application/json'}:{})},body:form?data:JSON.stringify(data)})
      assert.equal(result.status,status,target.pathname)
      for(const row of result.headers.getSetCookie()){
        const pair=row.split(';')[0],name=pair.split('=')[0]
        if(pair.endsWith('='))cookies.delete(name)
        else cookies.set(name,pair)
      }
      return status===303?result.headers.get('location'):result.json()
    }
    const api=(path,...args)=>request('/api/'+path,...args)
    async function yandex(){
      const start=await api('login?next=/lesson/3',new URLSearchParams(agreed),303)
      const finish=await request(start,undefined,303)
      assert.equal(await request(finish,undefined,303),site+'/#/lesson/3?account=in')
      return api('me')
    }
    async function issue(email,profile){
      const response=await api('email/start',{...agreed,email,link:!!profile,remember:true},200,profile)
      assert.match(response.demoCode,/^\d{6}$/)
      return {code:response.demoCode}
    }
    async function email(address){
      assert.deepEqual(await api('email/verify',await issue(address)),{ok:true,linked:false})
      return api('me')
    }
    return {api,yandex,issue,email}
  }
  return {device,offer,tick:ms=>{time+=ms}}
}

test('две привязки к одному Яндекс ID требуют выбора одного адреса и не переносят второй профиль',async t=>{
  const {device,tick}=await fixture(t)
  const [a,b]=[device(),device()]
  const {profile}=await a.yandex()
  assert.equal((await b.yandex()).profile,profile)
  const first='first@example.test',second='second@example.test'
  const codeA=await a.issue(first,profile),codeB=await b.issue(second,profile)
  assert.deepEqual(await a.api('email/verify',codeA,200,profile),{ok:true,linked:true})
  await b.api('email/verify',codeB,409,profile)
  assert.equal((await b.api('me')).profile,profile)
  tick(61000)
  const original=await device().email(first),independent=await device().email(second)
  assert.equal(original.profile,profile)
  assert.notEqual(independent.profile,profile)
  assert.equal(original.temporary,false)
})

test('выход со всех устройств отзывает обе сессии, повторный вход с почтой и через Яндекс ID находит тот же оплаченный заказ',async t=>{
  const {device,tick,offer}=await fixture(t)
  const a=device(),b=device()
  const {profile}=await a.yandex()
  const address='mixed@example.test'
  const code=await a.issue(address,profile)
  await a.api('email/verify',code,200,profile)
  tick(61000)
  const linked=await b.email(address)
  assert.equal(linked.profile,profile)
  assert.equal(linked.temporary,false)
  const {approval}=await b.api('order',undefined,200,profile)
  const {order:{id}}=await b.api('order/buy',{accepted:approval,version:offer.version},200,profile)
  await b.api('order/simulate',{id,success:true},200,profile)
  assert.equal((await a.api('order/check',{id},200,profile)).access,'open')
  assert.deepEqual(await a.api('forget',{confirm:true},409,profile),{error:'order'})
  assert.equal((await b.api('order',undefined,200,profile)).order.id,id)
  await b.api('logout-everywhere',{},200,profile)
  for(const user of [a,b]){
    assert.deepEqual(await user.api('me'),{in:false})
    await user.api('progress',undefined,401,profile)
    await user.api('order',undefined,401,profile)
  }
  tick(61000)
  assert.equal((await a.email(address)).profile,profile)
  assert.equal((await b.yandex()).profile,profile)
  assert.equal((await b.api('me')).temporary,true)
  tick(12*3600000)
  assert.equal((await b.api('me')).in,false)
  await b.api('order',undefined,401,profile)
  const saved=await a.api('order',undefined,200,profile)
  assert.equal(saved.order.id,id)
  assert.equal(saved.order.receipts.length,1)
  assert.equal(saved.access,'open')
})

if(process.env.MVP_IDENTITY_BROWSER==='1')test('удаление без заказа и сохранение профиля после отмены объяснены до подтверждения',async t=>{
  const {trialBrowser,mailLogin}=await import('./mvp-trial-harness.mjs')
  await trialBrowser(async({open,site,engine,requests})=>{
    for(const ordered of [false,true]){
      const page=await open(320,640)
      const me=async()=>(await page.request.get(site+'/api/me')).json()
      const deletions=()=>requests.filter(([method,path])=>method==='POST'&&path==='/api/forget').length
      await page.goto(site+'/#/account?next='+(ordered?'/order':'/profile'))
      await mailLogin(page,ordered?'with-order':'without-order')
      if(ordered){
        const sheet=page.locator('.ob-sheet')
        await sheet.locator('form input').check()
        await sheet.locator('form button').press('Enter')
        await page.getByRole('button',{name:'Отменить заказ',exact:true}).press('Enter')
        await sheet.getByText('Оплата отменена',{exact:true}).waitFor()
        await page.goto(site+'/#/profile')
      }
      await page.locator('.ac-state[data-now="in"]').waitFor()
      const before=await me(),count=deletions()
      assert.equal(before.in,true)
      const section=page.locator('details').filter({hasText:'Удалить аккаунт и прогресс?'})
      await section.locator('summary').press('Enter')
      const note=await section.innerText()
      assert.match(note,/остановк[еи] стенда/)
      assert.doesNotMatch(note,/напиши в поддержку/)
      assert.equal(deletions(),count)
      const [response]=await Promise.all([
        page.waitForResponse(r=>r.request().method()==='POST'&&r.url()===site+'/api/forget'),
        // The signed-out state appears both immediately and after reload.
        // Read storage only in the new guest document.
        !ordered&&page.waitForEvent('load'),
        section.getByRole('button',{name:'Удалить',exact:true}).press('Enter')
      ])
      assert.equal(response.status(),ordered?409:200)
      if(ordered){
        assert.match(await section.getByRole('alert').innerText(),/остановк[еи] стенда/)
        assert.equal((await me()).profile,before.profile)
        const saved=await page.request.get(site+'/api/order',{headers:{'X-Profile':before.profile}})
        assert.equal((await saved.json()).order.status,'cancelled')
      }else{
        await page.locator('.ac-state[data-now="out"]').waitFor()
        assert.equal((await me()).in,false)
        assert.equal(await page.evaluate(()=>localStorage.getItem('cyborg.account.v1')),null)
      }
      assert.equal(deletions(),count+1)
      await page.context().close()
    }
    t.diagnostic(engine+' 320×640 · два подтверждения удаления, HTTP 200 и 409')
  })
})
