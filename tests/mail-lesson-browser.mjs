// Compare the downloadable lab and actual copy controls with the tested Ubuntu blocks.
// The browser fixture is isolated from the Mac clipboard and never executes commands.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {terminal} from '../school/mail-commands.mjs'
import {mailTitle} from '../school/mail.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const base=process.argv[2]||'http://127.0.0.1:58618/'
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1360,height:840},locale:'ru-RU'})
const errors=[]
p.setDefaultTimeout(10500)
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith(base))errors.push(r.url())})
const zip=readFileSync(new URL('../lab/daymayr-mail.zip',import.meta.url))
const sha=b=>createHash('sha256').update(b).digest('hex')
const all=Object.values(terminal)
try{
  await p.addInitScript(()=>{
    localStorage.setItem('cyborg.recall.v1.30','dig +short mail.focus-event.pro')
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.lastCopy=text}}})
  })
  await p.goto(base+'#/lesson/30')
  await p.locator('.vm-modes .vm-entry').click()
  await p.locator('.mail-lab summary').click()
  assert.ok((await p.locator('#root main').innerText()).includes(mailTitle))
  const lab=p.locator('.mail-lab')
  assert.match(await lab.innerText(),/Apple Silicon/)
  assert.equal(await lab.locator('a[target]').getAttribute('href'),'http://127.0.0.1:18046/')
  const [file]=await Promise.all([p.waitForEvent('download'),lab.locator('[download]').click()])
  assert.equal(file.suggestedFilename(),'daymayr-mail.zip')
  assert.equal(sha(readFileSync(await file.path())),sha(zip))
  await lab.locator('summary').click()
  await p.locator('.vm-train').click()
  const draft=p.locator('.codeArea textarea')
  assert.equal(await draft.inputValue(),'dig +short mail.daymayr.test')
  await p.locator('.reader-toggle').click()
  const sheet=p.locator('.thread')
  await sheet.locator('.finalProject').waitFor()
  const blocks=sheet.locator('.turn .snippet')
  const texts=await blocks.locator('code').allTextContents()
  const missing=Object.entries(terminal).filter(([,v])=>!texts.includes(v)).map(([k])=>k)
  assert.deepEqual(missing,[],'not available to copy')
  assert.deepEqual(texts.filter(t=>!all.includes(t)),[],'unexpected command')
  for(const [i,t] of texts.entries()){
    await blocks.nth(i).locator('button').click()
    assert.equal(await p.evaluate(()=>window.lastCopy),t)
  }
  assert.doesNotMatch(await p.locator('#root main').textContent(),/Zimbra|mail\.test-domain\.pro|mail\.focus-event\.pro|sudo daymayr-mail/i)
  await p.locator('.vm-modes .vm-entry').click()
  const task=p.locator('.vm-room:not([hidden]) .sp-practice')
  const audit=await task.textContent()
  // The learner sees the assignment. The author answer stays in the source.
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const source=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))[30].brief
  for(const sample of [audit,...source.split('## Что прислать на проверку')]){
    assert.equal(sample.split('timedatectl show -p Timezone --value').length-1,1)
    assert.equal(sample.split("grep 'model name' /proc/cpuinfo").length-1,1)
  }
  assert.equal(source.split('## Что прислать на проверку').length,2)
  assert.doesNotMatch(audit,/Дай правильный ответ|Секретный код/)
  await p.locator('.vm-train').click()
  await p.locator('.reader-toggle').click()
  assert.equal(await sheet.locator('.turn.learner').count(),0)
  assert.deepEqual(errors,[])
  console.log('Mail lab archive',sha(zip),'verified',texts.length,'copy buttons,',all.length,'unique blocks, both audits and saved DNS draft')
}finally{await browser.close()}
