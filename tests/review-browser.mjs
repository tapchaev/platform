// Questions at the end of a lesson, the practice page and LPIC-1 in isolated Chrome profiles.
// node tests/review-browser.mjs http://127.0.0.1:58618/ [screenshot directory]
import {createRequire} from 'node:module'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {cards} from '../school/review/cards.mjs'
import {netCards} from '../school/net/cards.mjs'
import {appCards} from '../school/app/cards.mjs'
import {fullLpicBank} from '../school/review/lpic.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const [base='http://127.0.0.1:58618/',screens]=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome'})
const order=chapters.flatMap(c=>c.ids),errors=[],questions=new Map([...cards,...netCards,...appCards].map(c=>[c.id,c]))
const plain=text=>text.replaceAll('`','')
async function open({width=1440,ids=[],theme='light',blocked=false,net}={}){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'})
  await context.addInitScript(({ids,theme,blocked,net})=>{
    if(!localStorage.seeded){
      localStorage.seeded=1
      localStorage.setItem('cyborg.linux.theme.v1',theme)
      if(ids.length)localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:ids.map((id,i)=>({id,time:1000+i}))}))
      if(net)localStorage.setItem('cyborg.linux.net.v1',JSON.stringify(net))
    }
    const set=Storage.prototype.setItem
    if(blocked)Storage.prototype.setItem=function(k,v){if(/review|lpic1/.test(k))throw Error('quota');return set.call(this,k,v)}
  },{ids,theme,blocked,net})
  const p=await context.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))errors.push(r.url())})
  return p
}
const go=async(p,hash)=>{await p.goto(base+'#/'+hash);await p.locator('#root h1').first().waitFor()}
const stored=(p,prefix)=>p.evaluate(prefix=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>[k.slice(prefix.length),JSON.parse(localStorage[k])])),prefix)
const fit=async(p,name)=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.qz-options button,.qz-card h2,.qz-why')].every(e=>e.scrollWidth<=e.clientWidth+1)),name+' не помещается')
const snap=(p,name)=>screens&&p.screenshot({path:join(screens,name+'.png')})
// A script click carries no pointer details, so the guard against double clicks lets it through.
const press=locator=>locator.evaluate(el=>el.click())
async function answer(p,right){
  const card=p.locator('.qz-card'),id=await card.getAttribute('data-question'),q=questions.get(id)||fullLpicBank.find(x=>x.id===id)
  const good=q.fill?q.fill[0]:q.answer??plain(q.options[0])
  if(q.fill){
    await p.fill('#qz-answer',right?good:'<test>')
    await p.press('#qz-answer','Enter')
  }else{
    const buttons=p.locator('.qz-options button'),texts=await buttons.allInnerTexts()
    assert.deepEqual([...texts].sort(),q.options.map(t=>q.answer?t:plain(t)).sort(),id)
    await press(buttons.nth(texts.findIndex(t=>(t===good)===right)))
    assert.equal(await p.locator('.qz-options [data-is=yes]>span').innerText(),good)
    assert.equal(await p.locator('.qz-options [data-is=no]').count(),right?0:1)
  }
  assert.ok((await p.locator('.qz-why').innerText()).includes(plain(q.why)),id)
  await fit(p,id)
  return id
}
const next=p=>press(p.locator('.qz-act button').first())
const same=(p,text)=>p.waitForFunction(text=>document.activeElement.innerText===text,text)

async function finish(){
  const p=await open()
  await go(p,'lesson/1')
  for(const cmd of ['hostname','whoami','pwd','hostname']){await p.fill('#fl-in',cmd);await p.press('#fl-in','Enter')}
  await p.locator('.qz-card').waitFor()
  // The painting keeps the focus: a question below never pulls the page to itself.
  assert.notEqual(await p.evaluate(()=>document.activeElement.closest('.qz')?.className),'qz')
  await snap(p,'finish')
  assert.deepEqual(await stored(p,'cyborg.linux.review.v1.'),{})
  const missed=await answer(p,false)
  await same(p,'Следующий вопрос')
  await next(p)
  await answer(p,true)
  await next(p)
  await same(p,'Верно 1 из 2')
  const before=await stored(p,'cyborg.linux.review.v1.')
  assert.deepEqual(Object.values(before).map(r=>r.stage).sort(),[0,1])
  // A repeated answer straight after the explanation is not recorded.
  await press(p.getByText('Разобрать ошибку сейчас'))
  assert.equal(await answer(p,true),missed)
  await next(p)
  await same(p,'Верно 1 из 1')
  assert.deepEqual(await stored(p,'cyborg.linux.review.v1.'),before)
  await press(p.locator('.qz .tr-go'))
  await p.waitForURL(/lesson\/2$/)
  // The missed question waits at the end of the next lesson: the queue says so.
  await go(p,'profile')
  assert.match(await p.innerText('.qz-entry'),/2 вопроса\. Начнём с тех, где была ошибка: 1/)
  assert.equal(await p.locator('#root .tr-nav a').count(),4)
  await press(p.locator('.qz-entry a'))
  await p.locator('.qz-card').waitFor()
  assert.equal(await p.locator('.qz-card').getAttribute('data-question'),missed)
  assert.equal(await p.locator('#root .tr-me').getAttribute('aria-current'),'page')
  return 'Конец урока: ошибка, верный ответ, разбор без записи, Кабинет'
}
async function empty(){
  const p=await open({width:390})
  await go(p,'review?mode=demo')
  assert.match(await p.innerText('.qz-end'),/после урока 1/)
  await go(p,'review?mode=lpic1')
  assert.match(await p.innerText('.qz-end'),/Первый вопрос откроет урок 7/)
  await go(p,'profile')
  assert.match(await p.innerText('.qz-entry'),/после урока 1/)
  const q=await open({ids:[1,2,3],blocked:true})
  await go(q,'review')
  await answer(q,true)
  await next(q)
  await q.locator('.qz-page [role=alert]').waitFor()
  return 'До первого урока и без хранилища'
}
async function every(width,theme){
  const done=Object.fromEntries(Array.from({length:15},(_,i)=>[i+1,1000]))
  const p=await open({width,theme,ids:order,net:{steps:{},done,last:15}})
  await go(p,'review')
  const asked=new Set()
  for(let i=0;i<30&&asked.size<94;i++){
    for(let n=0;n<10;n++){asked.add(await answer(p,(n+i)%3>0));if(n===4&&!i)await snap(p,'practice-'+width+'-'+theme);await next(p)}
    await press(p.getByText('Ещё вопросы'))
  }
  assert.equal(asked.size,94,'не все вопросы дошли до ученика')
  return 'Подготовка, '+width+' px, '+theme+': все 94 вопроса'
}
async function lpic(width){
  const p=await open({width,ids:order})
  await go(p,'review?mode=lpic1')
  assert.equal(await p.locator('#lp-jump option').count(),126)
  for(const [i,q] of fullLpicBank.entries()){
    await p.selectOption('#lp-jump',q.id)
    await p.locator('[data-question="'+q.id+'"]').waitFor()
    await answer(p,i%5>0)
    if(q.fill)await snap(p,'lpic-'+width)
  }
  const records=await stored(p,'cyborg.linux.lpic1.v1.')
  assert.equal(Object.keys(records).length,125)
  assert.equal(Object.values(records).filter(r=>!r.ok).length,25)
  assert.deepEqual(await stored(p,'cyborg.linux.review.v1.'),{})
  await go(p,'review?mode=lpic1&exam=102&retry=1')
  assert.equal(await p.locator('#lp-jump option').count(),61)
  assert.equal(records[await p.locator('.qz-card').getAttribute('data-question')].ok,false)
  return 'LPIC-1, '+width+' px: 125 вопросов, повтор ошибок'
}
try{
  for(const line of await Promise.all([finish(),empty(),every(1440,'dark'),every(320,'light'),lpic(1280),lpic(360)]))console.log(line)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
