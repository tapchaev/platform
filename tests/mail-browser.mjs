// Run only on a fresh isolated DAYMAYR QA instance. No external domains or real mailboxes.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync,mkdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [mode,credentials,out] = process.argv.slice(2)
assert.ok(['send','inspect','reply'].includes(mode) && credentials && out,
  'Usage: node tests/mail-browser.mjs send|reply|inspect PRIVATE_TEST_LOGINS TEMP_DIRECTORY')
assert.equal(statSync(credentials).mode & 0o077,0,'Use a protected test login file')
const secrets=JSON.parse(readFileSync(credentials))
const names=['director','sales','manager']
assert.deepEqual(Object.keys(secrets).sort(),[...names].sort())
assert.equal(new Set(Object.values(secrets)).size,3)
const site='http://127.0.0.1:18046'
const address=name=>name+'@daymayr.test'
const messages=[
  ['director','sales','Старт продаж','Можем открыть продажи новой коллекции в пятницу?','Да, к пятнице всё готово.'],
  ['sales','manager','Размеры в наличии','Какие размеры куртки остались на складе?','На складе есть M и L. Обновлю остатки на витрине.'],
  ['manager','director','Витрина готова','Карточки новой коллекции готовы. Публикуем?','Публикуем в пятницу в десять утра.']
]
mkdirSync(out,{recursive:true})
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const errors=[], report={mode,accounts:{},exchanges:[],screenshots:{}}
async function login(name){
  const ctx=await browser.newContext({locale:'ru-RU',viewport:{width:1410,height:806},reducedMotion:'reduce'})
  await ctx.route('**/*',route=>{
    if(new URL(route.request().url()).origin===site)return route.continue()
    errors.push('non-local request')
    return route.abort()
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(15500)
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
  p.on('pageerror',e=>errors.push(e.name))
  await p.goto(site+'/')
  assert.match(await p.title(),/DAYMAYR Boutique/)
  await p.locator('#rcmloginuser').fill(address(name))
  await p.locator('#rcmloginpwd').fill(secrets[name])
  await p.locator('button[type="submit"]').first().click()
  await p.locator('#messagelist').waitFor({state:'attached'})
  await p.waitForLoadState('networkidle')
  assert.ok((await p.locator('body').innerText()).includes(address(name)),name)
  if(mode==='send')assert.equal(await p.locator('#messagelist tbody tr.message').count(),0,'Only run on empty QA accounts')
  report.accounts[name]={authenticated:true}
  return [name,p]
}
async function compose(p,to,topic,text){
  if(to){
    await p.locator('a.compose:visible').first().click()
    const field=p.locator('#composeheaders input:not([id]):visible,.recipient-input input:visible,.recipient-input-outer input:visible,.input-group input:not([id]):visible').first()
    await field.fill(address(to))
    await field.press('Enter')
    await p.locator('#compose-subject').fill(topic)
  }else{
    await p.locator('a.reply:not(.all):not(.disabled):visible').first().click()
    assert.equal(await p.locator('#compose-subject').inputValue(),'Re: '+topic)
  }
  const b=p.locator('#composebody')
  await b.fill(text+'\n\n'+(await b.inputValue()).trimStart())
  await p.locator('button.send').first().click()
  await p.locator('#messagelist').waitFor({state:'attached',timeout:33000})
}
async function openLetter(p,from,topic,body){
  const row=p.locator('#messagelist tbody tr.message').filter({hasText:topic})
  await row.first().waitFor()
  assert.equal(await row.count(),1,topic)
  assert.ok((await row.innerText()).includes(address(from)),topic)
  await row.click()
  const message=p.frameLocator('#messagecontframe').locator('body')
  await message.getByText(body,{exact:false}).first().waitFor()
  const opened=await message.innerText()
  assert.ok(opened.includes(address(from))&&opened.includes(topic)&&opened.includes(body),topic)
}
async function mailbox(p,name){
  if(name==='Sent'){
    await p.locator('#mailboxlist li.sent a').click()
    await p.locator('#mailboxlist li.sent.selected').waitFor()
    await p.locator('#messagelist tr.message').first().waitFor()
  }else await p.goto(site+'/?_task=mail&_mbox=INBOX')
  await p.waitForLoadState('networkidle')
  return p.locator('#messagelist tbody tr.message')
}
try {
  const box=Object.fromEntries(await Promise.all(names.map(login)))
  if(mode==='send'){
    for(const [from,to,topic,first] of messages){
      await compose(box[from],to,topic,first)
      console.log('Roundcube',from,'→',to,topic)
    }
  }
  if(mode!=='inspect'){
    for(const [from,to,topic,first,answer] of messages){
      await mailbox(box[to],'INBOX')
      await openLetter(box[to],from,topic,first)
      await compose(box[to],null,topic,answer)
      console.log('Roundcube',to,'→',from,'Re: '+topic)
    }
  }
  for(const name of names){
    const p=box[name]
    const sent=await mailbox(p,'Sent')
    const sentItems=await sent.allInnerTexts()
    assert.equal(sentItems.length,2,name+' Sent')
    for(const [from,to,topic] of messages){
      if(name===from)assert.ok(sentItems.some(t=>t.includes(topic)&&t.includes(address(to))))
      if(name===to)assert.ok(sentItems.some(t=>t.includes('Re: '+topic)&&t.includes(address(from))))
    }
    const inbox=await mailbox(p,'INBOX')
    assert.equal(await inbox.count(),2,name+' INBOX')
    const received=messages.find(x=>x[1]===name)
    await openLetter(p,received[0],received[2],received[3])
    const [from,to,topic,first,answer]=messages.find(x=>x[0]===name)
    await openLetter(p,to,'Re: '+topic,answer)
    await p.mouse.move(10,735)
    await p.waitForLoadState('networkidle')
    const png=await p.screenshot({path:join(out,'mail-'+name+'.png'),animations:'disabled'})
    report.screenshots[name]=createHash('sha256').update(png).digest('hex')
    report.accounts[name]={authenticated:true,inbox:2,sent:2}
    report.exchanges.push({from:address(from),to:address(to),subject:topic,
      message:first,reply:answer,originalOpened:true,replyOpened:true,bothSentCopies:true})
    console.log(name,'INBOX 2 · Sent 2 · verified sender, subject and content')
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(out,'roundcube-'+mode+'.json'),JSON.stringify(report,null,2)+'\n')
}finally{
  await browser.close()
}

