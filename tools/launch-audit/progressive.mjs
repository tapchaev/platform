import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Real browser actions only after the UI enables them. Marks belong to a disposable local browser.
import {chromium,webkit} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const local=file=>import(pathToFileURL(resolve(file)))
const {serveCourse}=await local('lab/pilot/web.mjs')
const {fullLpicBank:bank}=await local('school/review/lpic.mjs')
const {chapters}=await local('school/path.mjs')
const {lessons}=await local('lab/pilot/lessons.mjs')
const [destination='output/launch-audit/progressive',engine='chrome',suite='all',size='1440,390']=process.argv.slice(2)
const output=resolve(destination)
mkdirSync(output,{recursive:true})
const app=createServer(serveCourse)
app.listen(0,'127.0.0.1')
await once(app,'listening')
const host='http://127.0.0.1:'+app.address().port+'/'
const {browser,config}=engine==='webkit'?{browser:webkit,config:{}}:{browser:chromium,config:{channel:'chrome'}}
const runner=await browser.launch(config)
const ids=chapters.flatMap(c=>c.ids).slice(4)
const byID=new Map(bank.map(q=>[q.id,q]))
assert.equal(byID.size,125)
async function run(width) {
 const errors=[],results=[],small=width<620
 const ctx=await runner.newContext({viewport:{width,height:small?844:900},hasTouch:small,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'})
 const outputFile=join(output,[engine,suite,width].join('-')+'.json')
 await ctx.route('**/*',r=>r.request().url().startsWith(host)&&r.request().method()==='GET'?r.continue():r.abort())
 const p=await ctx.newPage()
 p.setDefaultTimeout(7500)
 p.on('pageerror',err=>errors.push(err.name))
 const hit=async l=>small?l.tap():l.click()
 const get=s=>p.locator(s).first()
 const button=name=>p.getByRole('button',{name,exact:true}).first()
 async function test(name,fn) {
  await auditCheckpoint(runner)
  const item={name}
  try {await fn(item);item.ok=true}
  catch(err) {
   item.ok=false
   item.error=err.name+': '+String(err.message).split('\n')[0].slice(0,120)
   console.log(width,item.name,item.error)
  }
  results.push(item)
  writeFileSync(outputFile,JSON.stringify({results,errors},null,2)+'\n')
 }
 const go=async route=>{await p.goto('about:blank');await p.goto(host+route,{waitUntil:'domcontentloaded'})}
 try{
  if(['all','demo','quick'].includes(suite)) {
   await test('last-shop-step',async row=>{
     await go('#/shop?demo=15')
     const next=button('Следующий этап')
     assert(await next.isDisabled())
     await hit(button('Предыдущий этап'))
     await p.waitForFunction(()=>document.querySelector('.dm-compare input')?.value==='14')
     await hit(next)
     await p.waitForFunction(()=>document.querySelector('.dm-compare input')?.value==='15')
     assert(await next.isDisabled())
     row.reversed=true
   })
   await test('current-only-plan',async row=>{
     await go('#/author/plans')
     assert(await button('Текущий тариф').isDisabled())
     row.displayOnly=true
   })
  }
  if(['all','reader','quick'].includes(suite)){
   for(const id of suite==='quick'?[ids[0],ids.at(-1)]:ids) await test('reader-'+id,async row=>{
     await go('#/lesson/'+id)
     const prev=button('К предыдущему сообщению'),first=get('button.reader-first')
     const submit=get('.execute')
     const send=get('.responses button')
     await send.waitFor()
     assert(await prev.isDisabled()&&await first.isDisabled())
     let turns=0
     do {
       await hit(send)
       await get('.chat-typing').waitFor({state:'hidden',timeout:14500})
       await p.waitForTimeout(140)
       turns++
     } while ((await prev.isDisabled()||await first.isDisabled())&&turns<6)
     row.turns=turns
     const messages=get('.thread')
     const content=await messages.innerText()
     const before=await messages.evaluate(e=>e.scrollTop)
     await hit(prev)
     await p.waitForFunction(top=>document.querySelector('.thread').scrollTop<top,before,{timeout:2600})
     assert.equal(await messages.innerText(),content)
     row.previous=true
     await hit(first)
     await hit(get('.restart').getByRole('button',{name:'Отмена'}))
     await get('.restart').waitFor({state:'hidden'})
     assert.equal(await messages.innerText(),content)
     row.cancelRestart=true
     if(small)await hit(get('.mobileCode'))
     const area=get('.codeArea textarea')
     const report=get('.workbench [role=status]')
     await area.waitFor()
     assert(await submit.isDisabled())
     const last=await report.innerText()
     await area.fill('oops')
     await hit(submit)
     await p.waitForFunction(old=>document.querySelector('.workbench [role=status]')?.innerText!==old,last)
     assert.equal(await p.locator('.workbench .full').count(),0)
     row.wrongRejected=true
   })
  }
  if(['all','lpic','quick'].includes(suite)) {
   await p.goto(host)
   await p.evaluate(receipts=>{
     localStorage.clear()
     const save=(k,v)=>localStorage.setItem('cyborg.linux.'+k,JSON.stringify(v))
     save('path.v1',{history:Array.from({length:49},(_,i)=>({id:i+1,time:1000+i})),last:49})
     save('investigations.v1',{medals:Array(6).fill(true)})
     for(const [id,total] of receipts)save('vbox.last.v1.'+id,{total,passed:total,time:Date.now(),example:false})
   },lessons.map(l=>[l.id,Object.keys(l.checks).length]))
   const jump=get('#lp-jump')
   for(const exam of ['','101','102']) await test('lp-choices-'+(exam||'all'),async row=>{
     await go('#/review?mode=lpic1'+(exam?'&exam='+exam:''))
     await jump.waitFor()
     const choices=await jump.locator('option:not(:disabled)').evaluateAll(rows=>rows.map(x=>x.value))
     const expected=bank.filter(x=>!exam||x.id.startsWith(exam+'.')).map(x=>x.id)
     assert.deepEqual([...choices].sort(),expected.sort())
     row.count=choices.length
     for(const id of exam===''||suite==='quick'?choices.slice(0,1):choices) {
      const q=byID.get(id)
      for(const correct of [false,true]) {
        await jump.selectOption({value:id})
        const form=get('[data-lpic="'+id+'"] form')
        const check=form.locator('button[type=submit]')
        await form.waitFor()
        assert(await check.isDisabled())
        if(q.fill)await form.locator('#lp-answer').fill(correct?q.fill[0]:'__wrong__')
        else {
          const opts=form.locator('label')
          const i=(await opts.allTextContents()).findIndex(txt=>(txt===q.answer)===correct)
          assert(i>=0)
          await hit(opts.nth(i))
        }
        await hit(check)
        const result=get('[data-lpic="'+id+'"] .lp-result[data-correct="'+correct+'"]')
        await result.waitFor()
        assert((await result.locator('.rv-answer').innerText()).includes(correct?'Верно':'Пока неверно'))
        assert((await jump.locator('option[value="'+id+'"]').innerText()).includes(correct?'Верно':'Ошибка'))
        const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)
        if(overflow)(row.overflow??=[]).push(id)
        row.submitted=(row.submitted||0)+1
        row.last=id
      }
     }
   })
   if(suite!=='quick')await test('lpic-restored',async row=>{
     await go('#/review?mode=lpic1')
     await jump.waitFor()
     row.restored=(await jump.locator('option').allTextContents()).filter(t=>t.includes('Верно')).length
     assert.equal(row.restored,125)
   })
  }
 }finally{await ctx.close()}
 const failures=results.filter(item=>!item.ok)
 console.log(width,results.length,'checks',failures.length,'failed',errors.length,'errors')
 if(failures.length||errors.length)process.exitCode=1
}
try{for(const width of size.split(','))await run(Number(width))}
finally{await runner.close();app.close()}
