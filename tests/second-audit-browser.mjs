// UI regression for the second batch of the Linux audit. Read-only lab frames.
// All drafts, downloads and simulated answers live in disposable browser contexts.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {openPracticeGuide} from './practice-guide.mjs'
import {chapters} from '../school/path.mjs'
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright')
const [url='http://127.0.0.1:58618/',out]=process.argv.slice(2)
const order=chapters.flatMap(c=>c.ids)
const engine={chromium,firefox,webkit}[process.env.ENGINE||'chromium']
const b=await engine.launch(engine===chromium?{channel:'chrome'}:{})
if(out)mkdirSync(out,{recursive:true})
const report=[],errors=[]
const samples=[
 [8,'id -Gn other','id -Gn'],[10,'ls -l ./main.html','ls -l ./index.html'],
 [13,'apt-cache show nginx','apt show nginx',/именно apt/],
 [25,'systemctl is-active ssh.service','systemctl is-active smbd.service'],
 [31,'ps -o pid,ni,comm -p 24','ps -o pid,ni,comm -p 42'],
 [32,'/sbin/ldconfig','/sbin/ldconfig -p'],
 [35,'lsblk --other','lsblk --tree'],[37,'lsblk --tree','lsblk --fs'],
 [46,'dig mail.daymayr.test','dig +short mail.daymayr.test',/полный ответ DNS/],
 [47,'systemctl is-active zabbix-server.service','systemctl is-active zabbix-agent.service']
]
const save=()=>out&&writeFileSync(join(out,'audit-browser.json'),JSON.stringify({report,errors},null,2))
try{
 for(const width of [1366,375]){
  const p=await b.newPage({viewport:{width,height:width>600?885:812},reducedMotion:'reduce'})
  await p.route('**/api/**',r=>r.request().method()==='GET'?r.continue():r.abort())
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  const q=sel=>p.locator(sel).first()
  const profile=()=>p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.path.v1']))
  const go=hash=>p.goto(url+'#/'+hash)
  const lesson=(n,suffix='')=>go('lesson/'+order[n-1]+suffix)
  const buttons=q('.vm-modes .vm-entry'),back=q('.vm-modes .vm-train')
  const result={width,tests:[],downloads:[],answers:[],links:[]}
  const ok=what=>{result.tests.push(what);console.log(width,what);save()}
  report.push(result)
  const snap=async name=>out&&p.screenshot({path:join(out,name+'-'+width+'.png')})
  const noOverflow=async id=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Document width '+id)
  // The same-lesson workspace replaces the retired modal. Switching between
  // modes must keep the current lesson and must not require a separate window.
  const opened=async n=>{
    await q('.vm-room:visible .sp-practice[data-lesson="'+order[n-1]+'"]').waitFor()
    assert.equal(await p.locator('.vm-room:visible').count(),1)
    assert.equal(await buttons.getAttribute('aria-pressed'),'true')
    assert.equal(await p.locator('dialog.vm-window[open]').count(),0)
    await noOverflow('practice '+n)
  }
  const closed=async()=>{
    await q('.vm-room:visible').waitFor({state:'hidden'})
    assert.equal(await back.getAttribute('aria-pressed'),'true')
  }
  await lesson(5)
  await buttons.waitFor()
  await lesson(5,'?lab=1')
  await opened(5)
  await p.goBack()
  await closed()
  await p.goForward()
  await opened(5)
  await back.click()
  await closed()
  assert.equal(new URL(p.url()).hash,'#/lesson/11')
  await buttons.focus()
  await p.keyboard.press('Enter')
  await opened(5)
  await p.reload()
  await opened(5)
  await back.focus()
  await p.keyboard.press('Enter')
  await closed()
  assert.ok(await back.evaluate(b=>b===document.activeElement),'mode focus')
  await lesson(5,'?practice=1&lab=1')
  await opened(5)
  await back.click()
  await closed()
  assert.equal(new URL(p.url()).hash,'#/lesson/11')
  ok('P05 Back, Forward, keyboard, reload and inline mode focus')
  for(let n=3;n<=49;n++){
    await lesson(n,'?lab=1')
    await opened(n)
    await back.click()
    await closed()
    assert.equal(new URL(p.url()).hash,'#/lesson/'+order[n-1])
    result.links.push(n)
  }
  ok('P05 all 47 same-lesson links')
  await go('')
  await q('.sp-cta').waitFor()
  await snap('student')
  for(const path of ['','courses','profile','admin','plans','lesson/11']){
    await go(path)
    await q(path==='admin'||path==='plans'?'main h1':path==='profile'?'.local-profile':path==='lesson/11'?'.reader-guide':path==='courses'?'.sp-catalog':'.ed-progress').waitFor()
    assert.doesNotMatch(await p.locator('body').innerText(),/Администратор|Тарифы|Управление(\n|$)|тестовые платежи|Перезагрузить демо|Логин · demo/i)
    assert.equal(await p.locator('a[href*="/author"],a[href="#/admin"],a[href="#/plans"]').count(),0)
    await noOverflow(path)
  }
  await go('author')
  await q('.author-preview h1').waitFor()
  assert.match(await q('.author-preview').innerText(),/Демонстрация для автора/)
  await q('.author-preview a[href="#/author/plans"]').click()
  await q('.author-preview h1').waitFor()
  assert.match(await q('.author-preview').innerText(),/тестовые платежи/)
  await q('.author-preview a[href="#/"]').click()
  await q('.sp-heading').waitFor()
  ok('U08 author preview and student routes')
  await go('courses')
  const filter=q('.sp-catalog input')
  const terms=[['tree',[3,5]],['PHP',[21,49]],['SSH',[24,43]],['ЗАББИХХ',[]],['№ 49',[49]],['Урок 05',[5]],['сети',[43]],['zabbix',[47,48]]]
  for(const lab of [false,true]){
    if(lab){
      await go('courses?tab=work')
      await q('.vm-catalog').waitFor()
    }
    const input=lab?q('.co-tools input[type=search]'):filter
    for(const [term,want] of terms){
      await input.fill(term)
      const hits=await p.locator(lab?'.vm-catalog a':'.sp-hit').evaluateAll(nodes=>nodes.map(a=>Number(a.hash.split('/').at(-1).split('?')[0])))
      const found=hits.map(id=>order.indexOf(id)+1)
      if(!want.length){
        assert.deepEqual(found,[])
        if(lab)assert.match(await q('.co-tools + [role=status]').innerText(),/Совпадений нет/)
        else {
          assert.match(await q('.sp-catalog [role=status]').innerText(),/Ничего не найдено.*SSH/)
          await p.getByRole('button',{name:'Сбросить',exact:true}).click()
          assert.equal(await input.inputValue(),'')
          assert.ok(await input.evaluate(el=>el===document.activeElement))
        }
      }
      if(term.match(/^№|^Урок/))assert.deepEqual(found,want)
      for(const n of want)assert.ok(found.includes(n),term+' missing '+n+' got '+found)
      if(term==='PHP'&&!lab)await snap('search')
      await noOverflow(term)
    }
    if(lab)await go('courses')
  }
  ok('U05 both searches, empty state and exact numbers')
  await lesson(4,'?practice=1')
  await openPracticeGuide(p,order[3])
  const more=q('.hw-extra')
  assert.equal(await more.evaluate(el=>el.open),false)
  await more.locator('summary').click()
  await lesson(43,'?practice=1')
  await openPracticeGuide(p,order[42])
  await q('a[href="#/lesson/4?blog=1"]').click()
  await q('.hw-extra[open]').waitFor()
  await q('a[href="#/lesson/16?practice=1"]').click()
  await q('.vm-room:visible .sp-practice[data-lesson="16"] .vm-scope').waitFor()
  assert.equal(new URL(p.url()).hash,'#/lesson/16?practice=1')
  ok('U07 extra work hidden at first and linked from lesson 43')
  for(const [n,words] of [[43,['Proxmox','VirtualBox']],[45,['FreePBX','15 секунд']],[46,['mail-lab','mail-01']],[47,['15 секунд','Zabbix']],[48,['фотографий','видео']],[49,['витрин','final-01']]]){
    await lesson(n,'?practice=1')
    await openPracticeGuide(p,order[n-1])
    const scope=q('.vm-room:visible .vm-scope')
    const text=await scope.innerText()
    for(const word of words)assert.ok(text.includes(word),n+' '+word)
    if([43,46,49].includes(n)&&out)await scope.screenshot({path:join(out,'scope-'+n+'-'+width+'.png')})
    await noOverflow(n)
  }
  for(const [n,s] of [[22,'test_download.html'],[29,'my_report.txt'],[43,'blog_backup.tar.gz']]){
    await lesson(n,'?practice=1')
    await openPracticeGuide(p,order[n-1])
    assert.ok((await q('.vm-room:visible .vm-temporary').innerText()).includes('/tmp/'+s))
  }
  ok('U09 and U10 six scope labels and three temporary file notices')
  const entry=q('.workbench textarea'),pass=q('.workbench .full'),log=q('.workbench [role=status]')
  for(const [n,bad,good,feedback] of samples){
    await lesson(n)
    if(width<600)await q('.mobileCode').click()
    const before=await log.innerText()
    await entry.fill(bad);await entry.press('Enter')
    await p.waitForFunction(text=>document.querySelector('.workbench [role=status]')?.innerText!==text,before)
    assert.equal(await pass.count(),0,'accepted '+bad)
    if(feedback)assert.match(await log.innerText(),feedback)
    await entry.fill(good);await entry.press('Enter')
    await pass.waitFor()
    await pass.click()
    await q('.sp-reward').waitFor()
    assert.ok((await profile()).history.some(x=>x.id===order[n-1]))
    result.answers.push(n)
  }
  ok('T08 positive and negative checks')
  for(let n=5;n<=49;n++){
    await lesson(n)
    // Each batch starts from a newly loaded document, just as on a return visit.
    if(n%8===5)await p.reload()
    if(width<600)await q('.mobileCode').click()
    const body='# '+n+' · проверка черновика'
    await entry.fill(body)
    const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Скачать',exact:true}).click()])
    assert.equal(download.suggestedFilename(),'lesson-'+n+'.sh')
    assert.equal(readFileSync(await download.path(),'utf8').trim(),body)
    result.downloads.push(download.suggestedFilename())
    await download.delete()
  }
  ok('P04 all 45 names and contents')
  assert.equal((await profile()).history.length,samples.length)
  await p.close()
 }
 assert.deepEqual(errors,[])
}finally{save();await b.close()}
