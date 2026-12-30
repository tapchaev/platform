// Questions at the end of a lesson, the interview with Aslan, the Cabinet map and LPIC-1 in isolated Chrome profiles.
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
async function open({width=1440,ids=[],saved='light',blocked=false,net}={}){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'})
  await context.addInitScript(({ids,saved,blocked,net})=>{
    if(!localStorage.seeded){
      localStorage.seeded=1
      localStorage.setItem('cyborg.linux.theme.v1',saved)
      if(ids.length)localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:ids.map((id,i)=>({id,time:1000+i}))}))
      if(net)localStorage.setItem('cyborg.linux.net.v1',JSON.stringify(net))
    }
    const set=Storage.prototype.setItem
    if(blocked)Storage.prototype.setItem=function(k,v){if(/review|lpic1/.test(k))throw Error('quota');return set.call(this,k,v)}
  },{ids,saved,blocked,net})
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
// Answers in the conversation: true, false or null for «Не знаю».
async function reply(p,right){
  const sheet=p.locator('.iv-sheet'),id=await sheet.getAttribute('data-question'),q=questions.get(id),good=plain(q.options[0])
  const buttons=p.locator('.iv-options button'),texts=await buttons.allInnerTexts()
  assert.deepEqual(texts.slice(0,4).sort(),q.options.map(plain).sort(),id)
  assert.equal(texts[4],'Не знаю')
  const said=await p.locator('.iv-me').count()
  await press(buttons.nth(right===null?4:texts.findIndex((t,i)=>i<4&&(t===good)===right)))
  await p.waitForFunction(n=>document.querySelectorAll('.iv-me').length===n,said+1)
  assert.equal(await p.locator('.iv-me p').last().getAttribute('data-is'),right===null?null:right?'yes':'no')
  const words=await p.locator('.iv-msg:last-child .iv-text>p').innerText()
  assert.ok(words.includes(plain(q.why)),id)
  assert.equal(words.includes('Правильный ответ: '),!right,id)
  assert.equal(await p.evaluate(()=>document.activeElement===[...document.querySelectorAll('.iv-text h2')].at(-1)),true,id+': фокус')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.iv-options button,.iv-msg h2,.iv-msg p')].every(e=>e.scrollWidth<=e.clientWidth+1)),id+' не помещается')
  return id
}
// The page moves the focus to its heading once it has opened.
const enter=async(p,link)=>{await press(link);await p.locator('.iv-sheet').waitFor();await p.waitForFunction(()=>document.activeElement.tagName==='H1'&&scrollY===0)}
const point=(p,id)=>p.locator('[data-topic="'+id+'"]').getAttribute('data-is')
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
  // The missed question marks its topic on the map and opens the interview.
  await go(p,'profile')
  assert.match(await p.innerText('.cb-steps'),/Урок 2\.[\s\S]*Собеседование с Асланом\s+2 вопроса[\s\S]*Повторить: файлы и папки\s+1 вопрос/)
  assert.equal(await point(p,'files'),'here')
  assert.match(await p.innerText('.cb-topic'),/Здесь уже была ошибка/)
  assert.equal(await p.locator('#root .tr-nav a').count(),4)
  await enter(p,p.locator('.cb-step[href="#/review"]'))
  assert.equal(await p.locator('.iv-sheet').getAttribute('data-question'),missed)
  assert.equal(await p.locator('#root .tr-me').getAttribute('aria-current'),'page')
  return 'Конец урока: ошибка, верный ответ, разбор без записи, Кабинет'
}
async function cabinet(width,theme){
  const p=await open({width,saved:theme,ids:order.slice(0,16)})
  await go(p,'profile')
  assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),'dark')
  assert.equal(await p.locator('.cb-point').count(),12)
  // Lessons without a single answer are passed, not known.
  assert.deepEqual(await Promise.all(['files','rights','logs','shop'].map(id=>point(p,id))),['passed','passed','here','ahead'])
  await press(p.locator('[data-topic=rights]'))
  assert.match(await p.innerText('.cb-topic'),/Права доступа\s+Пройдено\s+Уроки 8–12 пройдены\. Вопросов без ответа: 6 из 6/)
  await enter(p,p.locator('.cb-topic .tr-quiet'))
  await p.waitForURL(/topic=rights$/)
  const first=[]
  for(let i=0;i<5;i++)first.push(await reply(p,i===1?false:i===3?null:true))
  await same(p,'Верно 3 из 5')
  assert.match(await p.innerText('.iv-sum'),/Подтянуть\s+Права доступа/)
  await snap(p,'interview-'+width+'-'+theme)
  await press(p.getByText('Ещё вопросы'))
  assert.ok(!first.includes(await p.locator('.iv-sheet').getAttribute('data-question')))
  await reply(p,true)
  await press(p.locator('.iv-back'))
  await p.locator('.cb-room').waitFor()
  assert.equal(await point(p,'rights'),'weak')
  assert.equal(await p.locator('.cb-missed li').count(),2)
  await snap(p,'cabinet-'+width+'-'+theme)
  // Right answers to the missed ones alone turn the point green.
  await enter(p,p.locator('.cb-step[href$="topic=rights"]'))
  await reply(p,true)
  await reply(p,true)
  await same(p,'Все ответы верные')
  await press(p.locator('.iv-act .tr-go'))
  await p.locator('.cb-room').waitFor()
  // A new conversation opens from its top, wherever the previous one ended.
  await enter(p,p.locator('.cb-step[href="#/review"]'))
  await press(p.locator('.iv-back'))
  await p.locator('.cb-room').waitFor()
  assert.equal(await point(p,'rights'),'know')
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.cb-point')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})&&document.documentElement.scrollWidth<=innerWidth),'карта не помещается')
  const tall=await p.evaluate(()=>{const all=[...document.querySelectorAll('.cb-point')].map(e=>e.getBoundingClientRect());return all.flatMap((a,i)=>all.slice(i+1).filter(b=>a.left<b.right&&b.left<a.right&&a.top<b.bottom-1&&b.top<a.bottom-1)).length})
  assert.equal(tall,0,'точки перекрываются')
  // Six rows of settings, each is opened by its own action.
  assert.deepEqual(await p.locator('.cb-set .cb-line b').allInnerTexts(),['Имя','Подсказки','Темп','DAYMAYR Lab','Застрял или нашёл ошибку','Прогресс в этом браузере'])
  assert.match(await p.locator('.cb-set .lab-update').textContent(),/curl -fsSL https:\/\/cyberobarg\.ru\/install \| sh/)
  assert.match(await p.locator('.cb-who .ac-state').innerText(),/^Прогресс только в этом браузере/)
  await p.locator('.cb-set summary',{hasText:'Имя'}).click()
  await p.fill('.cb-set input[name=name]','Марат')
  await p.locator('.cb-set form button').click()
  await p.waitForFunction(()=>document.querySelector('.cb-who h1').innerText==='Марат')
  await p.locator('.cb-set summary',{hasText:'Подсказки'}).click()
  await p.uncheck('.cb-check input')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cyborg.linux.display.v1')).hints===false)
  await p.locator('.cb-set summary',{hasText:'Прогресс в этом'}).click()
  assert.equal(await p.getByText('Стереть мои данные здесь').isVisible(),true)
  // On a phone the map opens at the student's place.
  if(width<700)assert.ok(await p.evaluate(()=>{const v=document.querySelector('.cb-view').getBoundingClientRect(),i=document.querySelector('.cb-point[data-is=here]').getBoundingClientRect();return i.top>=v.top&&i.bottom<=v.bottom}),'точка ученика не видна')
  await snap(p,'folds-'+width+'-'+theme)
  return 'Карта и собеседование, '+width+' px, в браузере записана тема '+theme
}
async function empty(){
  const p=await open({width:390})
  await go(p,'review?mode=demo')
  assert.match(await p.innerText('.qz-end'),/после урока 1/)
  await go(p,'review?mode=lpic1')
  assert.match(await p.innerText('.qz-end'),/Первый вопрос откроет урок 7/)
  await go(p,'profile')
  assert.match(await p.innerText('.cb-steps'),/Урок 1\.[\s\S]*После первого урока/)
  assert.equal(await point(p,'files'),'here')
  const q=await open({ids:[1,2,3],blocked:true})
  await go(q,'review')
  await reply(q,true)
  await q.locator('.qz-page [role=alert]').waitFor()
  return 'До первого урока и без хранилища'
}
async function every(width,theme){
  const done=Object.fromEntries(Array.from({length:15},(_,i)=>[i+1,1000]))
  const p=await open({width,saved:theme,ids:order,net:{steps:{},done,last:15}})
  await go(p,'review')
  const asked=new Set()
  for(let i=0;i<60&&asked.size<94;i++){
    for(let n=0;n<5;n++)asked.add(await reply(p,(n+i)%4?true:n%2?null:false))
    await press(p.getByText('Ещё вопросы'))
  }
  assert.equal(asked.size,94,'не все вопросы дошли до ученика')
  await go(p,'profile')
  await snap(p,'graduate-'+width+'-'+theme)
  assert.match(await p.innerText('.cb-steps'),/^Собеседование с Асланом[\s\S]*Повторить: [\s\S]*Вопросы LPIC-1\s+125 вопросов/)
  return 'Собеседование, '+width+' px, в браузере записана тема '+theme+': все 94 вопроса'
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
  for(const line of await Promise.all([finish(),empty(),cabinet(1440,'light'),cabinet(390,'dark'),cabinet(320,'light'),every(1440,'dark'),every(320,'light'),lpic(1280),lpic(360)]))console.log(line)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
