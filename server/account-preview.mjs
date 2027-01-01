// Isolated development entry point. Never part of the production server.
import {createServer} from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createAccounts,openBase} from './accounts.mjs'
import {createOrders} from './orders.mjs'
import {createLabAccount} from './lab-account.mjs'
import {pastLessons} from './past-lessons.mjs'
import {createYooKassa} from './yookassa.mjs'
import {createFixture} from './account-fixture.mjs'

const random=()=>randomBytes(32).toString('base64url')
const staticFiles=new Map([
  ['/',['docs/handoff/account-test.html','text/html']],
  ['/school/account-test.mjs',['school/account-test.mjs','text/javascript']],
  ['/school/order.mjs',['school/order.mjs','text/javascript']],
  ['/course',['index.html','text/html']]
])
const demoConsent={version:'demo-1',text:'Разрешаю хранить тестовый профиль, дату согласия и историю тестового заказа до остановки локального стенда. Для удаления профиля без заказа используй кнопку «Удалить аккаунт».'}
const demoOffer={title:'Курс Linux',product:'linux-demo',version:'demo-1',currency:'RUB',amount:12345,
  description:'Пример предзаказа для проверки оплаты и возврата. Доступ к настоящему курсу не меняется.',
  terms:'Учебный пример. Деньги не списываются. Можно проверить полный возврат в разделе «Мой заказ».',
  support:'https://example.invalid/support'}

function localIdentity(site){
  // Synthetic identity only. Exchange a one-use code with the same PKCE
  // challenge as the sign-in flow. No credentials entered in the browser.
  const codes=new Map()
  const client='preview'
  return {
    client,secret:random(),oauth:site,
    authorize(query){
      const params=new URLSearchParams({state:query.get('state')})
      if(query.get('client_id')!==client||query.get('redirect_uri')!==site+'/api/login/done'||
        query.get('code_challenge_method')!=='S256'||!query.get('code_challenge'))return null
      const code=random()
      for(const [k,v] of codes)if(v.until<Date.now())codes.delete(k)
      if(codes.size>=40)return null
      codes.set(code,{challenge:query.get('code_challenge'),until:Date.now()+60000})
      params.set('code',code)
      return '/api/login/done?'+params
    },
    async fetch(url,{body}){
      if(url.pathname==='/token'){
        const code=body.get('code'),entry=codes.get(code)
        codes.delete(code)
        const proof=createHash('sha256').update(body.get('code_verifier')).digest('base64url')
        if(!entry||entry.until<Date.now()||entry.challenge!==proof)return Response.json({},{status:400})
        return Response.json({access_token:random()})
      }
      return Response.json({client_id:client,psuid:'preview-student'})
    }
  }
}

export async function startPreview({port=4173,config={},course}={}){
  const {yandex,shop,consent=demoConsent,policy,offer}=config
  const external=!!(yandex||shop)
  if(course&&external)throw Error('Local course uses simulated accounts and orders only')
  if(course&&!course.offer)throw Error('Local course needs its own offer')
  if(external&&(!config.consent||!policy?.trim()||!config.pepper||shop&&!config.database))
    throw Error('Укажите consent, policy, pepper и путь к отдельной database для тестового контура')
  if(yandex&&(!yandex.client||!yandex.secret))throw Error('Нужны настройки тестового приложения Яндекса')
  if(shop&&(!yandex||!offer||offer.currency!=='RUB'||offer.amount<100||offer.amount>70000000))
    throw Error('Для тестового магазина нужны приложение Яндекса и тестовые условия в рублях')
  const host='127.0.0.1'
  let api,site,identity,db,settings
  const server=createServer((req,res)=>{
    const end=(status,body='',type='text/plain')=>{
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
      res.end(body)
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('X-Robots-Tag','noindex, nofollow')
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
    if(!api||req.headers.host!==new URL(site).host)return end(403)
    if(!URL.canParse(req.url,site))return end(400)
    const url=new URL(req.url,site)
    if(url.origin!==site)return end(403)
    if(url.pathname.startsWith('/api/')||course&&url.pathname!=='/authorize')return api.emit('request',req,res)
    if(req.method!=='GET')return end(405)
    if(url.pathname!=='/course')res.setHeader('Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
    if(url.pathname==='/authorize'&&!yandex){
      const location=identity.authorize(url.searchParams)
      if(!location)return end(400)
      res.writeHead(303,{Location:location})
      return res.end()
    }
    if(url.pathname==='/settings')return end(200,JSON.stringify(settings),'application/json')
    const file=staticFiles.get(url.pathname)
    if(!file)return end(404)
    return end(200,readFileSync(new URL('../'+file[0],import.meta.url)),file[1])
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,host,resolve))
  try{
    site='http://'+host+':'+server.address().port
    const fake=shop?null:createFixture(course?.now)
    identity=yandex?{client:yandex.client,secret:yandex.secret}:localIdentity(site)
    db=openBase(shop?config.database:':memory:')
    const shopId=shop?shop.shopId:'100500'
    const provider=createYooKassa({db,shopId,key:shop?shop.key:'test_fixture',returnUrl:site+'/?return=1',
      method:course||shop?'smart':'sbp',fetch:fake?.fetch,shopCreatedAt:shop?.createdAt,now:course?.now})
    await provider.ready()
    const terms=course?.offer||(shop?offer:{...demoOffer,opens:Date.now()+86400000})
    const orders=createOrders({db,merchant:shopId,offer:terms,change:course?.change,provider,requireAcceptance:true,allowRepeat:!!course,now:course?.now})
    if(fake)orders.simulate=async(user,body)=>{
      const row=db.prepare("SELECT payment FROM orders WHERE user=? AND id=? AND status='pending'").get(user,body?.id||'')
      if(!row||!fake.decide(row.payment,body?.success,body?.method))throw Object.assign(Error('decision'),{status:409})
      // Solely a bank simulation. A normal authenticated lookup verifies the result.
      return {ok:true}
    }
    settings={localLogin:!yandex,localBank:!!fake,policy:policy||
      'Вместо имени и почты используется синтетический профиль. В памяти стенда остаются отметка согласия, сессия и тестовый заказ. Они удаляются при остановке. Аналитики и рекламы нет.'}
    const past=course&&pastLessons({db,now:course.now,privateMailOnly:true})
    const lab=course&&createLabAccount({db,now:course.now,access:user=>orders.access(user,terms.product)==='open'})
    api=createAccounts({db,site,...identity,pepper:config.pepper||random(),consent:course?.consent||consent,orders,past:past?.read,lab,
      demoMail:!!course,serveCourse:course?.serve,now:course?.now,
      sessionChoice:true,cookieScope:'ext'+server.address().port+'-'})
    return {site,pastOperator:past?.operator,close:async()=>{
      await new Promise(resolve=>server.close(resolve))
      api.close()
      db.close()
    }}
  }catch(error){server.close();db?.close();throw error}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    process.umask(0o077)
    const config=process.argv[2]?JSON.parse(readFileSync(process.argv[2],'utf8')):{}
    const app=await startPreview({port:Number(process.env.EXT_PORT||4173),config})
    console.log('CyberObarg · тестовая ветка · '+app.site)
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close())
  }catch{
    console.error('Стенд не запущен. Проверьте порт и тестовую конфигурацию по docs/handoff/TESTING.md.')
    process.exitCode=1
  }
}
