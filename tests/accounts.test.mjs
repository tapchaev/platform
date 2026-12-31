import test from 'node:test'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createOrders} from '../server/orders.mjs'
import {createAccounts,openBase,combine} from '../server/accounts.mjs'

const path='cyborg.linux.path.v1',display='cyborg.linux.display.v1'
const file=(ids,extra={})=>JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:1,data:{[path]:{history:ids.map(id=>({id,time:id*1000})),steps:{},choices:{},last:ids.at(-1)},...extra}})
const lessons=text=>JSON.parse(text).data[path].history.map(e=>e.id)

// Яндекс понарошку: помнит, какой код кому выдан и с каким ключом PKCE.
function yandex(){
  const codes=new Map(),state={down:false,client:'app'}
  const answer=(status,body)=>new Response(JSON.stringify(body),{status})
  return {state,grant(code,psuid,challenge){codes.set(code,{psuid,challenge})},
    async fetch(url,{body,headers}={}){
      if(state.down)throw Error('offline')
      if(url.pathname==='/token'){
        const row=codes.get(body.get('code'));codes.delete(body.get('code'))
        const proof=createHash('sha256').update(body.get('code_verifier')).digest('base64url')
        return row&&row.challenge===proof&&body.get('client_secret')==='секрет'?answer(200,{access_token:'t-'+row.psuid}):answer(400,{error:'invalid_grant'})
      }
      return answer(200,{id:'1',login:'marat.private',client_id:state.client,psuid:headers.Authorization.slice('OAuth t-'.length)})
    }}
}
async function stand(t,options={}){
  const dir=mkdtempSync(join(tmpdir(),'accounts-')),base=options.restore||join(dir,'a.db'),db=openBase(base),ya=yandex(),clock={now:Date.now()},logs=[]
  const orders=options.shop&&createOrders({...options.shop,db,now:()=>clock.now})
  const site=options.site||'http://127.0.0.1:1',consent={version:'test',text:'Тест'}
  const server=createAccounts({db,orders,site,consent,client:'app',secret:'секрет',pepper:'p'.repeat(32),fetch:ya.fetch,now:()=>clock.now,log:m=>logs.push(m),...options})
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  t.after(()=>{server.close();server.closeAllConnections();db.close();rmSync(dir,{recursive:true})})
  const root='http://127.0.0.1:'+server.address().port
  // Браузер с собственными cookie.
  const browser=()=>{
    const jar=new Map()
    let profile
    const call=async(method,at,{body,headers={},origin=site}={})=>{
      const res=await fetch(root+at,{method,redirect:'manual',headers:{...(profile?{'X-Profile':profile}:{}),cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),...(method==='GET'?{}:{origin}),...(body===undefined?{}:{'content-type':'application/json'}),...headers},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)})
      for(const line of res.headers.getSetCookie()){const [pair]=line.split(';'),at=pair.indexOf('='),value=pair.slice(at+1);value?jar.set(pair.slice(0,at),value):jar.delete(pair.slice(0,at))}
      const text=await res.text()
      return {status:res.status,to:res.headers.get('location'),set:res.headers.getSetCookie(),json:text?JSON.parse(text):null}
    }
    const start=async(next='/profile')=>{
      const {version,digest}=(await call('GET','/api/consent')).json
      return call('POST','/api/login?next='+encodeURIComponent(next),{headers:{'content-type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams({consent:version,digest,remember:'yes'}).toString()})
    }
    const begin=async next=>new URL((await start(next)).to).searchParams
    const login=async(psuid,next)=>{const p=await begin(next),code='c'+Math.random();ya.grant(code,psuid,p.get('code_challenge'));const result=await call('GET','/api/login/done?code='+code+'&state='+p.get('state'))
      profile=(await call('GET','/api/me')).json.profile
      return result}
    return {jar,call,begin,start,login}
  }
  return {browser,ya,clock,logs,db,dir,base}
}

test('прогресс двух устройств складывается, два ученика не видят друг друга',async t=>{
  const s=await stand(t),home=s.browser(),phone=s.browser(),other=s.browser()
  assert.deepEqual((await home.call('GET','/api/me')).json,{in:false})
  assert.equal((await home.call('GET','/api/progress')).status,401)
  assert.match((await home.login('marat','/lesson/3')).to,/#\/lesson\/3\?account=in$/)
  assert.equal((await home.call('GET','/api/progress')).json.progress,null)
  const first=await home.call('PUT','/api/progress',{body:{progress:file([1,2])}})
  assert.deepEqual([first.status,first.json.version],[200,1])
  await phone.login('marat');await other.login('amina')
  assert.deepEqual(lessons((await phone.call('PUT','/api/progress',{body:{progress:file([3])}})).json.progress),[1,2,3])
  assert.deepEqual(lessons((await home.call('GET','/api/progress')).json.progress),[1,2,3])
  assert.equal((await other.call('GET','/api/progress')).json.progress,null)
  // Повтор после обрыва связи ничего не удваивает и не меняет версию.
  assert.equal((await phone.call('PUT','/api/progress',{body:{progress:file([3])}})).json.version,2)
})
test('одновременная запись с двух устройств ничего не теряет',async t=>{
  const s=await stand(t),a=s.browser(),b=s.browser();await a.login('marat');await b.login('marat')
  await Promise.all([[a,1],[b,2],[a,3],[b,4],[a,11],[b,35]].map(([who,id])=>who.call('PUT','/api/progress',{body:{progress:file([id])}})))
  assert.deepEqual(lessons((await a.call('GET','/api/progress')).json.progress).sort((x,y)=>x-y),[1,2,3,4,11,35])
})
test('только с известной версии можно обновлять имя, в том числе при конфликте с другой вкладкой',async t=>{
  const {browser}=await stand(t),a=browser(),b=browser()
  await a.login('student');await b.login('student')
  const send=async(device,id,name,baseVersion)=>{
    const progress=file([id],{[display]:{name,hints:false}})
    const result=await device.call('PUT','/api/progress',{body:{progress,baseVersion}})
    assert.equal(result.status,200)
    return JSON.parse(result.json.progress).data[display].name
  }
  assert.equal(await send(a,1,'Альфа',0),'Альфа')
  assert.equal(await send(a,1,'Бета',1),'Бета')
  assert.equal(await send(b,2,'Гамма',1),'Бета')
  assert.deepEqual(lessons((await a.call('GET','/api/progress')).json.progress),[1,2])
})
test('вход чужой ссылкой, повторно, с опозданием и с чужим токеном не проходит',async t=>{
  const s=await stand(t),me=s.browser(),thief=s.browser()
  const p=await me.begin();s.ya.grant('c1','marat',p.get('code_challenge'))
  // Код и state подсмотрены, но cookie начала входа осталась в другом браузере.
  assert.match((await thief.call('GET','/api/login/done?code=c1&state='+p.get('state'))).to,/account=expired/)
  assert.equal((await thief.call('GET','/api/me')).json.in,false)
  const again=await me.begin(),done='/api/login/done?code=c2&state='+again.get('state');s.ya.grant('c2','marat',again.get('code_challenge'))
  s.clock.now+=11*6e4;assert.match((await me.call('GET',done)).to,/account=expired/)
  s.ya.state.client='другое приложение';assert.match((await me.login('marat')).to,/account=failed/);s.ya.state.client='app'
  s.ya.state.down=true;assert.match((await me.login('marat')).to,/account=failed/);s.ya.state.down=false
  const no=await me.begin();assert.match((await me.call('GET','/api/login/done?error=access_denied&state='+no.get('state'))).to,/account=cancelled/)
  assert.equal((await me.call('GET','/api/me')).json.in,false)
  for(const next of ['//evil.example','https://evil.example','/x?y=1','/../..','/lesson/3#x']){
    const p=await me.begin(next);s.ya.grant('n','marat',p.get('code_challenge'))
    assert.equal((await me.call('GET','/api/login/done?code=n&state='+p.get('state'))).to,'http://127.0.0.1:1/#/profile?account=in')
  }
})
test('чужой сайт не может записать, выйти или удалить',async t=>{
  const s=await stand(t),me=s.browser();await me.login('marat');await me.call('PUT','/api/progress',{body:{progress:file([1])}})
  for(const [m,at] of [['PUT','/api/progress'],['POST','/api/logout'],['POST','/api/forget'],['POST','/api/logout-everywhere']])
    assert.equal((await me.call(m,at,{origin:'https://evil.example',body:{progress:file([2])}})).status,403)
  assert.equal((await me.call('PUT','/api/progress',{body:{progress:file([2])},headers:{'content-type':'text/plain'}})).status,415)
  assert.equal((await me.call('PUT','/api/progress',{body:'{'})).status,400)
  assert.equal((await me.call('PUT','/api/progress',{body:{progress:'{"app":"другое"}'}})).status,422)
  assert.equal((await me.call('PUT','/api/progress',{body:{progress:'x'.repeat(2.1e6)}}).catch(()=>({status:413}))).status,413)
  assert.deepEqual(lessons((await me.call('GET','/api/progress')).json.progress),[1])
})
test('выход закрывает одно устройство или все, срок продлевается',async t=>{
  const s=await stand(t),a=s.browser(),b=s.browser(),c=s.browser();for(const x of [a,b,c])await x.login('marat')
  const stolen=a.jar.get('session');await a.call('POST','/api/logout')
  assert.equal(a.jar.has('session'),false);a.jar.set('session',stolen);assert.equal((await a.call('GET','/api/me')).json.in,false)
  assert.equal((await b.call('GET','/api/me')).json.in,true)
  s.clock.now+=60*864e5;assert.equal((await b.call('GET','/api/me')).set.length,1)
  s.clock.now+=60*864e5;assert.equal((await b.call('GET','/api/me')).json.in,true);assert.equal((await c.call('GET','/api/me')).json.in,false)
  await c.login('marat');await b.call('POST','/api/logout-everywhere');assert.equal((await c.call('GET','/api/me')).json.in,false)
})
test('после удаления в файлах базы ничего не остаётся, а сам Яндекс там не записан',async t=>{
  const s=await stand(t),me=s.browser(),phone=s.browser();await me.login('marat-psuid-777');await phone.login('marat-psuid-777')
  await me.call('PUT','/api/progress',{body:{progress:file([1],{[display]:{name:'ИмяДляПоиска',hints:true}})}})
  const all=()=>readdirSync(s.dir).map(f=>readFileSync(join(s.dir,f)).toString('utf8')).join('')
  assert.match(all(),/ИмяДляПоиска/)
  for(const word of ['marat-psuid-777','marat.private','t-marat',me.jar.get('session')])assert.equal(all().includes(word),false,word)
  assert.equal((await me.call('POST','/api/forget',{body:{confirm:false}})).status,400)
  assert.equal((await phone.call('GET','/api/me')).json.in,true)
  assert.equal((await me.call('POST','/api/forget',{body:{confirm:true}})).status,200)
  assert.equal(all().includes('ИмяДляПоиска'),false)
  assert.equal((await phone.call('GET','/api/me')).json.in,false)
  await me.login('marat-psuid-777');assert.equal((await me.call('GET','/api/progress')).json.progress,null)
})
test('аккаунт без единого визита за три года удаляется, а тот, куда заходят, остаётся',async t=>{
  const {browser,clock,db}=await stand(t),day=864e5,old=browser(),live=browser()
  await old.login('old');await live.login('live')
  await old.call('PUT','/api/progress',{body:{progress:file([1])}})
  for(let i=0;i<37;i++){clock.now+=30*day;await live.call('GET','/api/me')}
  await browser().begin()
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM progress').get().n,0)
  assert.equal((await live.call('GET','/api/me')).json.in,true)
})
test('cookie сайта закрыты от скриптов, поток входов останавливается',async t=>{
  const s=await stand(t,{site:'https://school.example'}),me=s.browser()
  const begin=await me.start();assert.match(begin.set[0],/^__Host-login=.*; Path=\/; .*HttpOnly; SameSite=Lax; Secure$/)
  let last;for(let i=0;i<31;i++)last=await me.start();assert.match(last.to,/account=busy/)
  s.clock.now+=600000
  assert.match((await me.start()).to,/^https:\/\/oauth.yandex.ru\//)
  assert.equal((await me.call('GET','/api/healthz')).json.ok,true)
  assert.equal((await me.call('GET','/api/users')).status,404)
})
test('сервер складывает прогресс по тем же правилам, что и браузер',()=>{
  assert.equal(combine(undefined,'не файл'),undefined)
  assert.deepEqual(lessons(combine(file([1,2]),file([2,3]))),[1,2,3])
  assert.equal(combine(undefined,file([1],{'private.other':{secret:1}})).includes('secret'),false)
})
test('старая вкладка не видит и не перезаписывает историю после смены профиля',async t=>{
  const s=await stand(t),a=s.browser(),b=s.browser()
  await a.login('one');await b.login('one')
  const profile=(await a.call('GET','/api/me')).json.profile
  assert.ok(profile)
  assert.equal((await b.call('GET','/api/me')).json.profile,profile)
  await a.login('two')
  const headers={'X-Profile':profile}
  for(const [method,path] of [['GET','progress'],['PUT','progress'],['POST','forget'],['POST','logout-everywhere']])
    assert.equal((await a.call(method,'/api/'+path,{headers})).status,409)
  assert.equal((await a.call('GET','/api/progress')).json.progress,null)
})
test('заказ переживает смену устройства, выход и очистку неактивных профилей',async t=>{
  const offer={product:'test',version:'a',title:'Тест',description:'Демо',terms:'Тест',support:'https://example.invalid',
    amount:100,currency:'RUB',opens:1}
  let payment
  const provider={find:async()=>payment??null,create:async input=>payment={...input,payment:'payment',status:'pending'}}
  const {browser,clock,db}=await stand(t,{shop:{provider,offer,merchant:'fixture'}})
  const a=browser(),b=browser(),other=browser()
  await a.login('one');await b.login('one');await other.login('two')
  const body={version:'a'}
  assert.equal((await a.call('POST','/api/order/buy',{body,origin:'https://other.invalid'})).status,403)
  const {order}= (await a.call('POST','/api/order/buy',{body})).json
  assert.ok(order.id)
  assert.equal((await other.call('GET','/api/order')).json.order,null)
  assert.equal((await other.call('POST','/api/order/check',{body:{id:order.id}})).status,404)
  assert.equal((await b.call('GET','/api/order')).json.order.id,order.id)
  provider.verify=async ({raw,headers})=>headers['x-test']==='local'&&raw.toString()==='{}'?payment.attempt:null
  assert.equal((await other.call('POST','/api/order/event',{body:{}})).status,403)
  Object.assign(payment,{status:'paid',paidAt:clock.now})
  for(let i=0;i<2;i++)assert.equal((await other.call('POST','/api/order/event',{body:{},headers:{'X-Test':'local'}})).status,200)
  assert.equal((await b.call('GET','/api/order')).json.order.receipts.length,1)
  assert.equal((await b.call('POST','/api/order/check',{body:{id:order.id}})).json.order.status,'paid')
  const access='/api/order/access?product=test'
  assert.equal((await a.call('GET',access)).json.access,'open')
  assert.equal((await other.call('GET',access)).json.access,'closed')
  assert.equal((await a.call('POST','/api/forget',{body:{confirm:true}})).status,409)
  await b.call('POST','/api/logout-everywhere')
  assert.equal((await a.call('GET','/api/order')).status,401)
  assert.equal((await a.call('GET',access)).status,401)
  clock.now+=1100*864e5
  await a.login('one')
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
  assert.equal((await a.call('GET','/api/order')).json.order.status,'paid')
})
test('копия на ходу, пустая БД, новый вход, потерянное событие, возврат и повтор',async t=>{
  const offer={product:'fixture',title:'Тест',description:'Материалы',version:'1',amount:12345,
    opens:1,terms:'Тестовые условия',currency:'RUB',support:'https://example.invalid/'}
  let p,r,creates=0,charges=0,refunds=0
  const provider={
    find:async()=>p??null,
    create:async input=>{creates++;return p={...input,status:'pending',payment:'test'}},
    verify:async()=>p.attempt,
    findRefund:async()=>r??null,
    refund:async input=>{refunds++;return r={...input,status:'refunded',refund:'test',refundedAt:Date.now()}}
  }
  const shop={offer,provider,merchant:'fixture'}
  const source=await stand(t,{shop}),a=source.browser()
  await a.login('one')
  await a.call('PUT','/api/progress',{body:{progress:file([1,2,3])}})
  const early=join(source.dir,'early.db')
  const copy=(from,to,...args)=>execFileSync(process.execPath,['server/copy.mjs',from,to,...args],{stdio:'pipe'})
  copy(source.base,early)
  const {order:{id}}=(await a.call('POST','/api/order/buy',{body:{version:'1'}})).json
  const start=performance.now()
  const snapshot=join(source.dir,'snapshot.db'),fresh=join(source.dir,'restored.db')
  copy(source.base,snapshot)
  charges++;Object.assign(p,{status:'paid',paidAt:Date.now()})
  await a.call('POST','/api/order/check',{body:{id}})
  const stale=join(source.dir,'stale.db')
  copy(early,stale,'--restore')
  const old=await stand(t,{shop,restore:stale}),visitor=old.browser()
  await visitor.login('one')
  assert.equal((await visitor.call('POST','/api/order/buy',{body:{version:'1'}})).status,503)
  assert.equal(creates,1)
  const ledger=entries=>({merchant:shop.merchant,product:offer.product,complete:true,entries})
  provider.ledger=async()=>({...ledger([]),complete:false})
  await assert.rejects(createOrders({...shop,db:old.db}).resumeAfterRestore(),{status:409})
  provider.ledger=async()=>ledger([p])
  await assert.rejects(createOrders({...shop,db:old.db}).resumeAfterRestore(),{status:409})
  assert.equal((await visitor.call('POST','/api/order/buy',{body:{version:'1'}})).status,503)
  copy(snapshot,fresh,'--restore')
  const restored=await stand(t,{shop,restore:fresh}),b=restored.browser()
  b.jar.set('session',a.jar.get('session'))
  assert.equal((await b.call('GET','/api/me')).json.in,false)
  await b.login('one')
  assert.deepEqual(lessons((await b.call('GET','/api/progress')).json.progress),[1,2,3])
  assert.equal((await b.call('GET','/api/order')).json.order.status,'pending')
  for(let i=0;i<2;i++)assert.equal((await b.call('POST','/api/order/event',{body:{}})).status,200)
  const recovered=createOrders({...shop,db:restored.db})
  assert.equal(recovered.access(1,'fixture'),'closed')
  await recovered.resumeAfterRestore()
  const before=(await a.call('GET','/api/order')).json
  assert.deepEqual((await b.call('GET','/api/order')).json,before)
  assert.equal(before.access,'open')
  for(const name of ['orders','receipts','progress'])
    assert.deepEqual(restored.db.prepare('SELECT * FROM '+name).all(),source.db.prepare('SELECT * FROM '+name).all())
  assert.equal((await b.call('POST','/api/order/refund',{body:{id}})).json.access,'closed')
  const after=join(source.dir,'after.db'),final=join(source.dir,'final.db')
  copy(fresh,after);copy(after,final,'--restore')
  const last=await stand(t,{shop,restore:final}),c=last.browser()
  await c.login('one')
  provider.ledger=async()=>ledger([{...p,status:'refunded',refund:r.refund,refundedAt:r.refundedAt}])
  await createOrders({...shop,db:last.db}).resumeAfterRestore()
  const result=(await c.call('POST','/api/order/refund',{body:{id}})).json
  assert.equal(result.order.status,'refunded')
  assert.equal(result.order.receipts.length,2)
  assert.deepEqual([creates,charges,refunds],[1,1,1])
  t.diagnostic('restore drill ms '+Math.round(performance.now()-start))
})
