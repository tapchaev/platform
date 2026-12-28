// The inputs stay in the course simulator. A fresh profile gets no server
// credit, and equivalent commands must never award the same lesson twice.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {openPracticeGuide} from './practice-guide.mjs'
import {chapters} from '../school/path.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const url=process.argv[2]||'http://127.0.0.1:58618/'
const ids=chapters.flatMap(c=>c.ids)
const samples=[
 [17,'cat access.log | wc -l','sudo cat access.log | wc -l','sudo wc -l access.log'],
 [21,'sudo nginx','sudo nginx -t','nginx -t'],
 [40,'sudo lv','sudo lvs','lvs']
]
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1360,375]){
  const p=await browser.newPage({viewport:{width,height:815}})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(7500)
  const entry=p.locator('.codeArea textarea')
  const result=p.locator('.workbench [role=status]')
  const finish=p.locator('.workbench .full')
  for(const [n,bad,...good] of samples){
   const id=ids[n-1]
   for(const [i,answer] of good.entries()){
    await p.goto(url+'#/lesson/'+id)
    if(i)await p.reload()
    if(width<600)await p.locator('.mobileCode').click()
    await entry.waitFor()
    if(n!==17)assert.match(await p.locator('.workbench').innerText(),/под student используй sudo/)
    const before=await result.innerText()
    await entry.fill(bad)
    await entry.press('Enter')
    await p.waitForFunction(text=>document.querySelector('.workbench [role=status]')?.innerText!==text,before)
    assert.equal(await finish.count(),0,bad)
    if(n===17)assert.match(await result.innerText(),/Permission denied\s+0/)
    await entry.fill(answer)
    await entry.press('Enter')
    await finish.click()
    await p.locator('.sp-reward').waitFor()
    const history=await p.evaluate(()=>JSON.parse(localStorage.getItem('cyborg.linux.path.v1')).history)
    assert.equal(history.filter(step=>step.id===id).length,1,answer)
   }
  }
  for(const [n,words] of [[22,['/tmp/test_download.html','/tmp/network_summary.txt']],[29,['/tmp/my_report.txt']],[43,['/tmp/blog_backup.tar.gz']],[49,['200','Nginx','перенаправления']]]){
   await p.goto(url+'#/lesson/'+ids[n-1]+'?practice=1')
   await openPracticeGuide(p,ids[n-1])
   const note=p.locator('.sp-practice .hw-work p').filter({hasText:n===49?'Если сразу увидел 200':/после перезагрузки/i}).first()
   await note.waitFor({state:'attached'})
   const text=await note.innerText()
   for(const word of words)assert.ok(text.includes(word),n+' '+word)
   if(n===49){
    const work=p.locator('.sp-practice .hw-work').first()
    assert.ok(!(await work.innerText()).includes('curl -I http://daymayr.test'))
    await work.getByRole('button',{name:'Покажи решение',exact:true}).click()
    const body=await work.innerText()
    assert.ok(body.includes('curl -I http://daymayr.test')&&body.indexOf('curl -I http://daymayr.test')<body.indexOf(text))
    assert.ok(body.indexOf(text)<body.indexOf('curl -sk https://daymayr.test'))
   }
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,n+' practice overflow')
  }
  assert.deepEqual(errors,[])
  console.log(width,'· 17, 21, 40 · refusal, two valid forms, reload and single credit OK')
  await p.context().close()
 }
}finally{await browser.close()}
