// Run with the main course and the local agent. Do not start/stop VMs or run exercises.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {openPracticeGuide} from './practice-guide.mjs'
import {chapters} from '../school/path.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {byID} from '../lab/pilot/machines.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const staging=process.argv.includes('--staging')
const course='http://127.0.0.1:'+(staging?58718:58618)+'/',agent='http://127.0.0.1:'+(staging?58717:58715)
const order=chapters.flatMap(c=>c.ids)
const b=await chromium.launch({channel:'chrome'})
const page=await b.newPage({viewport:{width:1360,height:910}})
page.setDefaultTimeout(15500)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const go=route=>page.goto(course+'#/'+route)
const panel=page.frameLocator('iframe.vm-loaded')
const close=async()=>{await page.locator('.vm-train').click();await page.locator('.vm-room').waitFor({state:'hidden'})}
try{
 // Protect the user's current work even when a VM was running before the test.
 await page.route(agent+'/api/action',r=>r.fulfill({status:202,json:{serial:0}}))
 assert.equal((await page.request.get(agent+'/api/state')).status(),403)
 assert.equal((await page.request.get(agent+'/embed/2')).status(),403)
 assert.equal((await page.request.get(agent+'/')).headers()['x-frame-options'],'DENY')
 for(const route of ['','courses','courses/1']){
  await go(route)
  await page.locator('.ed-nav-courses').click()
  await page.locator('.co-tools a[href*="tab=plan"]').click()
  await page.locator('.lp-plan a[href*="tab=work"]').click()
  await page.locator('.vm-catalog a').first().waitFor()
  assert.deepEqual(await page.locator('.vm-catalog a').evaluateAll(a=>a.map(x=>x.hash)),lessons.map(l=>'#/lesson/'+order[l.n-1]+'?lab=1'))
  await page.locator('.co-courses .co-tools input[type=search]').fill('4')
  assert.equal(await page.locator('.vm-catalog a').count(),1)
  await page.locator('.co-courses .co-tools input[type=search]').fill('Zabbix')
  assert.deepEqual(await page.locator('.vm-catalog a i').allTextContents(),['Урок 47','Урок 48'])
  await page.locator('.co-courses .co-tools input[type=search]').fill('final-01')
  assert.equal(await page.locator('.vm-catalog a').count(),1)
  await page.locator('.co-courses .co-tools input[type=search]').fill('')
  await page.locator('.ed-nav-home').click()
 }
 for(const t of lessons){
  const id=order[t.n-1]
  await go('courses')
  await page.locator('.ed-nav-courses').click()
  await page.locator('.co-tools a[href*="tab=plan"]').click()
  await page.locator('.lp-plan a[href*="tab=work"]').click()
  await page.locator('.vm-catalog a').first().waitFor()
  await page.locator('.vm-catalog a[href="#/lesson/'+id+'?lab=1"]').click()
  await panel.locator('#lab[data-n="'+t.n+'"]').waitFor()
  assert.equal(await panel.locator('.vm-name b').innerText(),t.ids.join(' + '))
  assert.ok((await page.locator('.vm-brief').innerText()).includes(t.n===4?'с зелёным пиджаком':t.goal))
  if(await panel.locator('.vm-memory').count()){
   const need=t.ids.reduce((sum,id)=>sum+byID(id).ram,0)
   assert.equal(await panel.locator('.vm-memory b').innerText(),t.ids.length+' ВМ · '+need+' ГиБ ОЗУ')
  }
  assert.equal(await panel.locator('.check').count(),Object.keys(t.checks).length)
  assert.equal(await panel.locator('#route').isVisible(),false)
  assert.equal(await panel.locator('button[data-action=prepare]').count(),t.prepare?1:0)
  assert.equal(await panel.locator('[data-action=phones]').count(),t.n===44?1:0)
  if(!t.example)assert.equal(await panel.locator('[data-action=example]').count(),0)
  await close()
  assert.equal(new URL(page.url()).hash,'#/lesson/'+id)
  assert.equal(await page.locator('.sp-check input').count(),0)
  await page.locator('.vm-modes .vm-entry').click()
  await panel.locator('.vm-name').first().waitFor()
  await openPracticeGuide(page,id)
  const brief=await page.locator('.sp-practice .sp-brief').first().textContent()
  if(t.n===5)assert.match(brief,/sudo -iu d\.ivanov/)
  if(t.n===7)assert.match(brief,/useradd -m testuser/)
  if(t.n===8){assert.match(brief,/su - junior/);assert.doesNotMatch(brief,/your_server_ip/)}
  if(t.n===19){assert.match(brief,/data\/raw\/\*\.txt/);assert.match(brief,/\*data\*/)}
  if(t.n===20){assert.doesNotMatch(brief,/\\"|reload bind9/);assert.match(brief,/reload named/)}
  if(t.n===24){assert.match(brief,/secadmin@192\.168\.56\.24/);assert.doesNotMatch(brief,/АДРЕС_СЕРВЕРА/)}
  if(t.n===25)assert.match(brief,/smbclient/)
  if(t.n===29)assert.match(brief,/used \* 100 \/ total/)
  if(t.n===42){assert.match(brief,/Подключить диск с ключом/);assert.match(brief,/\/dev\/sr1/)}
  if(t.n===44){assert.doesNotMatch(brief,/IP_АТС/);assert.match(brief,/rtpend=16011/);assert.equal(brief.split('rewrite_contact=yes').length-1,3)}
  if(t.n===48){assert.match(brief,/root:zabbix/);assert.doesNotMatch(brief,/chmod 666/)}
  if(t.n===20){assert.match(brief,/192\.168\.56\.53/);assert.doesNotMatch(brief,/192\.168\.5\./)}
  if(t.n===49){assert.doesNotMatch(brief,/phpinfo\(|\$e->getMessage/);assert.match(brief,/htmlspecialchars/)}
  if(t.n===21)assert.doesNotMatch(brief,/18080/)
  if([35,36,37,38,42,43].includes(t.n))assert.ok(brief.includes(t.goal))
  if(t.n===38){
    const steps=['размонтируй','Подготовить задачу',t.goal,'Перенеси исправленную строку','Перезапустить и проверить'].map(s=>brief.indexOf(s))
    assert.ok(steps.every((p,i)=>p>=0&&(!i||p>steps[i-1])), 'prepare → inspect → apply → verify')
  }
  if(t.n===46)assert.doesNotMatch(brief,/Открыть почту\.command/)
  if(t.n===47)assert.doesNotMatch(brief,/192\.168\.10\.5|203\.0\.113\.20/)
  console.log('lesson',t.n,'→ export',id,'→',t.ids.join(', '))
 }
 for(const n of [1,2]){
  await go('lesson/'+order[n-1])
  await page.locator('.fl').first().waitFor()
  assert.equal(await page.locator('button.vm-entry').count(),0)
 }
 await go('lesson/'+order[13])
 const editor=page.locator('.workbench textarea').first()
 await editor.fill('test draft')
 await page.locator('.sp-rail .vm-entry').click()
 await panel.locator('.vm-name').first().waitFor()
 await close()
 assert.equal(await editor.inputValue(),'test draft')
 assert.equal(await page.locator('.sp-check input').count(),0)
 assert.deepEqual(errors,[])
 await page.setViewportSize({width:360,height:790})
 for(const n of [4,20,24,25,37,42,43,44,45,46,47,48,49]){
  await go('lesson/'+order[n-1]+'?lab=1')
  await panel.locator('#lab[data-n="'+n+'"]').waitFor()
  assert.equal(await panel.locator('html').evaluate(h=>h.scrollWidth-innerWidth),0,'Mobile overflow '+n)
  await close()
 }
 await go('lesson/14')
 await page.locator('.sp-rail .vm-entry').click()
 await panel.locator('.vm-name').first().waitFor()
 assert.equal(await panel.locator('html').evaluate(h=>h.scrollWidth-innerWidth),0)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
 await close()
 const fail=r=>r.abort()
 await go('lesson/3')
 await page.locator('.fl-nav').waitFor()
 await go('lesson/14')
 await page.route(agent+'/embed/*',fail)
 await page.locator('.sp-rail .vm-entry').click()
 await page.getByText('Подключиться снова',{exact:true}).waitFor()
 await page.unroute(agent+'/embed/*',fail)
 await page.getByText('Подключиться снова',{exact:true}).click()
 await panel.locator('.vm-name').first().waitFor()
 await close()
 console.log('No false completion, draft preserved, mobile + reconnect OK')
}finally{await b.close()}
