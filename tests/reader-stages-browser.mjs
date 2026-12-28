// Read every chapter in the new view in a disposable profile. No VM actions.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {chapters} from '../school/path.mjs'
import {stages} from '../school/reader-stages.mjs'
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright')
const [url='http://127.0.0.1:58618/',out]=process.argv.slice(2)
const order=chapters.flatMap(c=>c.ids)
const engine={chromium,firefox,webkit}[process.env.ENGINE||'chromium']
const b=await engine.launch(engine===chromium?{channel:'chrome'}:{})
if(out)mkdirSync(out,{recursive:true})
const report=[],errors=[]
try{
 for(const width of [1366,375]){
  const p=await b.newPage({viewport:{width,height:width>600?885:812},reducedMotion:'reduce'})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  const q=sel=>p.locator(sel).first()
  const profile=()=>p.evaluate(()=>JSON.parse(localStorage['cyborg.linux.path.v1']))
  const view=q('.reader-guide'),advance=q('.reader-stages button'),select=q('.reader-stages select')
  const transcript=()=>p.locator('.thread .turn').allTextContents()
  const snap=async name=>out&&p.screenshot({path:join(out,name+'-'+width+'.png')})
  const result={width,lessons:[],stages:0}
  report.push(result)
  for(const [section,stops] of Object.entries(stages)){
   const n=Number(section),id=order[n-1]
   if(process.env.QUICK&&![5,19,38,47,49].includes(n))continue
   await p.goto(url+'#/lesson/'+id)
   await view.waitFor()
   if(n===5){
    for(let i=0;i<3;i++){
     await q('.responses button').click()
     await q('.chat-typing').waitFor()
     await q('.responses button').waitFor()
    }
    const first=p.getByRole('button',{name:/^Сначала/})
    await first.focus()
    await p.keyboard.press('Enter')
    await q('.restart button[autofocus], .restart button:last-child').waitFor()
    await p.keyboard.press('Enter')
    assert.ok(await first.evaluate(el=>el===document.activeElement),'cancel returns focus')
    assert.equal((await profile()).choices[id],'nnn')
   }
   const original=await transcript()
   const before=(await profile()).choices[id]||''
   await view.click()
   assert.equal(await select.inputValue(),'0')
   assert.equal(await p.locator('.reader-stages option').count(),stops.length)
   let count=0
   for(let index=0;index<stops.length;index++){
    if(index)await advance.click()
    const label=stops[index][1]
    await q('.reader-stop[data-stage="'+index+'"]').waitFor()
    assert.equal(await select.inputValue(),String(index))
    const metric=await p.locator('.thread').evaluate(el=>{
     const node=el.querySelector('.reader-stop:last-of-type')||[...el.querySelectorAll('.reader-stop')].at(-1)
     const delta=node.getBoundingClientRect().top-el.getBoundingClientRect().top
     return {delta,tag:node.textContent,h:el.clientHeight,x:document.documentElement.scrollWidth-window.innerWidth,
      turns:el.querySelectorAll('.turn').length}
    })
    assert.equal(metric.tag,label)
    assert.ok(metric.x<=1&&metric.h>=130&&metric.delta>=-1&&metric.delta<metric.h&&metric.turns>count,
     'view '+width+' lesson '+n+' stage '+index+' '+JSON.stringify(metric))
    count=metric.turns
    if([5,47].includes(n)&&index===2){
     await p.reload()
     await select.waitFor()
     assert.equal(await select.inputValue(),String(index))
     assert.equal((await profile()).choices[id]||'',before)
    }
    if(n===47&&index===6)await snap('stages-47')
    if(n===47&&index===2){
     const down=p.getByRole('button',{name:/^Вниз/})
     await down.focus()
     await p.keyboard.press('Enter')
     await p.waitForFunction(()=>document.activeElement.matches('.thread'))
     const up=p.getByRole('button',{name:/^В начало/})
     await up.press('Enter')
     await p.waitForFunction(()=>document.querySelector('.thread').scrollTop<3)
    }
    result.stages++
   }
   const guided=await transcript()
   await q('.finalProject').waitFor({state:'attached'})
   await q('.reader-toggle').click()
   assert.deepEqual(await transcript(),guided,'Missing turn in guided reading, lesson '+n)
   await q('.reader-toggle').click()
   assert.deepEqual(await transcript(),original,'chat position after transcript')
   await view.click()
   await select.selectOption('1')
   assert.equal(await p.locator('.reader-stop').count(),2)
   await select.selectOption(String(stops.length-1))
   await advance.click()
   await p.waitForFunction(()=>document.activeElement.matches('textarea'))
   assert.equal(await q('.workbench textarea').inputValue(),'')
   if(width<600)await q('.mobileCode').click()
   await view.click()
   assert.equal((await profile()).choices[id]||'',before)
   assert.equal((await profile()).history.length,0)
   assert.deepEqual(await transcript(),original,'chat position after stages')
   result.lessons.push({n,stages:stops.length,turns:count})
   if(out)writeFileSync(join(out,'reader-tests.json'),JSON.stringify(report,null,2))
  }
  console.log(width,result.stages,'stages',result.lessons.length,'lessons')
  await p.close()
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
