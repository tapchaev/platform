import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {syncBuiltinESMExports} from 'node:module'
import {runInNewContext} from 'node:vm'
import {priceView} from '../school/course-price.mjs'
import {trialSummary} from '../school/trial-offer.mjs'
import {chapters} from '../school/path.mjs'
import {lessons as net} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {coursePreview} from '../server/course-preview.mjs'
import {startPreview} from '../server/account-preview.mjs'
import {verifyEdition} from '../tools/mvp-preview.mjs'
import {openBase} from '../server/accounts.mjs'
import {createOrders} from '../server/orders.mjs'

// Only the offer is under test. Avoid building or writing either edition.
function preview(t){
  t.mock.method(fs,'readFileSync',name=>name.endsWith('.generated.json')?'[]':Buffer.from('<html>'))
  t.mock.method(fs,'statSync',()=>undefined)
  syncBuiltinESMExports()
  try{return coursePreview({free:'free',full:'full',now:()=>1000}).offer}
  finally{t.mock.restoreAll();syncBuiltinESMExports()}
}

test('Оба экрана до входа показывают сумму сервера и объём действующей программы',t=>{
  const offer=preview(t)
  const price=(offer.amount/100).toLocaleString('ru-RU',{style:'currency',currency:offer.currency,minimumFractionDigits:0})
  assert.equal(trialSummary.price,price)
  const react={createElement:(tag,attrs,...text)=>text.filter(Boolean).join(' '),
    useRef:()=>({}),useState:value=>[value],useLayoutEffect(){},useEffect(){}}
  const script=fs.readFileSync(new URL('../school/checkout.js',import.meta.url),'utf8')
  const current=priceView(trialSummary,{...offer,now:1000,ends:trialSummary.ends})
  const make=runInNewContext(script+'\ncreateCheckout',{coursePrice:{get:()=>current},location:{protocol:'http:',hostname:'127.0.0.1'},
    yn:()=>({search:''}),URLSearchParams,courseIntent:()=>null,courseTitles:{},netLessons:net,appLessons:apps,topicMap:{}})
  const ui=make(react,{use:()=>({now:'out'})},{},{},'free',{},trialSummary)
  const screens=[ui.Order(),ui.Locked({section:'lesson',id:5})]
  for(const text of screens){
    assert.ok(text.includes(price))
    assert.ok(text.includes('Редакция условий 11'))
    assert.match(text,/на 1 год/)
    assert.match(text,/Деньги не спиш/)
  }
  for(const text of [...screens,offer.description]){
    assert.match(text,/пройди 67 занятий в браузере и выполни 47 работ на виртуальных машинах/)
    const counts=text.match(/(\d+) уроков Linux, (\d+) занятий по сетям и (\d+) [^.]*приложени/)
    assert.deepEqual(counts?.slice(1).map(Number),[new Set(chapters.flatMap(c=>c.ids)).size,net.length,apps.length])
  }
})

test('После изменения условий прежний заказ сохраняет сумму, снимок и момент исходного согласия',async t=>{
  const offer=preview(t),db=openBase(':memory:')
  t.after(()=>db.close())
  db.exec("INSERT INTO users VALUES(1,'first',1,1),(2,'second',1,1)")
  let time=1000,payment=null
  const provider={find:()=>payment,create:input=>payment={...input,payment:'synthetic',status:'pending'}}
  const store=offer=>createOrders({db,provider,offer,merchant:'local',requireAcceptance:true,allowRepeat:true,now:()=>time})
  const initial=store(offer),form={version:offer.version,accepted:(await initial.run(1,'read')).approval}
  for(const changes of [{description:'Другой состав'},{terms:'Новые условия'},{opens:offer.opens+1}]){
    await assert.rejects(store({...offer,...changes}).run(1,'buy',form),{status:409})
  }
  assert.equal(payment,null)
  const {order}=await initial.run(1,'buy',form)
  time+=5000
  const changed=store({...offer,version:'later',amount:offer.amount+100,description:'Другая программа'})
  const fresh=await changed.run(2,'read')
  assert.equal(fresh.order,null)
  await assert.rejects(changed.run(1,'buy',{version:fresh.offer.version,accepted:fresh.approval}),{status:409})
  const resumed=await changed.run(1,'buy',form)
  assert.equal(resumed.order.id,order.id)
  assert.equal(payment.amount,offer.amount)
  assert.deepEqual(resumed.order.offer,offer)
  assert.equal(resumed.approval,form.accepted)
  assert.deepEqual(db.prepare('SELECT sale,digest,accepted FROM order_acceptances').all().map(row=>({...row})),
    [{sale:order.id,digest:form.accepted,accepted:1000}])
})

test('Счётчика файлов и метки редакции недостаточно для показа',t=>{
  for(const [kind,count] of [['free',4],['full',49]]){
    const files=Array.from({length:count},(_,i)=>'lesson-'+(i+1)+'-ee.json')
    t.mock.method(fs,'readFileSync',name=>name.endsWith('.generated.json')?JSON.stringify(files):
      name.endsWith('index.html')?'<meta name="course-access" content="'+kind+'">':Buffer.from('{}'))
    syncBuiltinESMExports()
    try{assert.throws(()=>verifyEdition(kind,kind),/offer|release|asset/i)}
    finally{t.mock.restoreAll();syncBuiltinESMExports()}
  }
})

test('У отдельного стенда больше нет запасного предложения при отсутствии условий курса',async()=>{
  for(const course of [{},{serve(){}}]){
    await assert.rejects(async()=>{
      const app=await startPreview({port:0,course})
      await app.close()
    },/offer/i)
  }
})
