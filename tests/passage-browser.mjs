// All 49 browser lessons. Playwright only types into the simulator.
// node tests/passage-browser.mjs [local URL] [result.json] [optional index.html]
// MOBILE=1 uses a touch viewport, NAMED=1 starts with a local display name.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {preview,ids,intro,models,go,title,type,act,solve,fit,history,checks} from './preview.mjs'
const mobile=process.env.MOBILE==='1',name=process.env.NAMED==='1'?'Марьям':''
const [, , ,out,snapshot]=process.argv
const save=report=>{if(out)writeFileSync(out,JSON.stringify(report,null,2))}
await preview(async({open,url})=>{
  const p=await open(mobile?375:1440,mobile?812:900,{hasTouch:mobile,isMobile:mobile})
  if(snapshot)await p.route(url,r=>r.fulfill({path:resolve(snapshot),contentType:'text/html'}))
  if(name)await p.addInitScript(name=>{
    if(!localStorage.getItem('cyborg.linux.display.v1'))
      localStorage.setItem('cyborg.linux.display.v1',JSON.stringify({name}))
  },name)
  const report={mobile,named:!!name,viewport:p.viewportSize(),mode:url.startsWith('file:')?'file':'web',lessons:[],checks:0,forms:0,steps:0,errors:[]}
  for(const [index,id] of ids.entries()){
    const n=index+1,l=models[id],steps=l?.steps||intro[id]
    let step=0
    try{
      if(n>1&&n<=4){
        await p.locator('.tf-act a[href="#/lesson/'+id+'"]').press('Enter')
        await p.locator('.sc[data-lesson="'+id+'"]').first().waitFor()
      }else await go(p,url,id)
      if(n===1){
        report.edition=await p.locator('meta[name=course-edition]').getAttribute('content')
        console.log('Редакция',report.edition,report.mode,report.viewport,report.named?'с именем':'гость')
      }
      const heading=await p.locator('.sc-guide h1').innerText()
      const sequence=p.locator('.vm-stages')
      assert.equal(await p.locator('.vm-modes').count(),0)
      assert.equal(await sequence.count(),id>2?1:0)
      assert.equal(await p.locator('a[href*="?lab=1"]:visible').count(),0)
      if(name&&id===1)assert.match(await p.locator('.sc-guide').innerText(),/Марьям/)
      if(id>2){
        assert.match(await sequence.innerText(),/Сейчас\s+Разбор в тренажёре.*→.*После самопроверки\s+Задание на сервере в Lab/s)
        assert.equal(await sequence.locator('a,button,[tabindex]').count(),0)
      }
      for(const [i,t] of steps.entries()){
        step=i+1
        await p.locator('.sc-road[aria-label="Шаг '+step+' из '+steps.length+'"]').waitFor()
        if(mobile){
          const head=await p.locator('.sc-instruction h2').boundingBox()
          assert.ok(head.y>=-1&&head.y+head.height<=p.viewportSize().height+1,'Не видно начала шага '+n+'.'+step)
        }
        if(id<=2)await type(p,t,'#fl-in')
        else{
          await title(p,t.name)
          if(n>4&&i===2){await p.reload();await title(p,t.name)}
          if(t.form)report.forms++
          if(mobile||i===0||t.form)await fit(p)
          await act(p,t)
        }
        report.steps++
      }
      if(id>2){
        await title(p,l.end[0])
        assert.equal((await history(p)).length,index)
        await p.getByRole('button',{name:'К самопроверке',exact:true}).click()
        await p.locator('#sc-check').waitFor()
        assert.match(await sequence.innerText(),/Сейчас\s+Самопроверка в тренажёре.*Дальше/s)
        assert.equal(await p.locator('.vm-modes,.vm-room').count(),0)
        await solve(p,id)
        report.checks+=checks(id).length
      }
      await p.locator('.tr-finish').first().waitFor()
      await fit(p)
      const earned=(await history(p)).map(x=>x.id)
      assert.deepEqual(earned,ids.slice(0,n))
      const here=await p.locator('#finish-title').innerText()
      assert.ok(here.length)
      if(id>2){
        assert.equal(await p.locator('.vm-stages,.vm-modes').count(),0)
        const lab=p.locator('.tf-act a[href="#/lesson/'+id+'?lab=1"]')
        if(await lab.count()){
          assert.match(await lab.innerText(),/Перейти в Lab/)
          await lab.press('Enter')
          await p.locator('.vm-room:visible .sp-practice[data-lesson="'+id+'"]').waitFor()
          await fit(p)
          await p.locator('.vm-modes .vm-train').press('Enter')
          await p.locator('.tr-finish:visible').waitFor()
          assert.deepEqual((await history(p)).map(x=>x.id),earned)
        }else assert.match(await p.locator('.tf-place').innerText(),/Работа подождёт/)
      }
      if(n===4){
        // Finish the introductory chapter in the browser. Defer the two real
        // assignments and return to one through the visible profile link.
        await p.locator('.tf-later a[href="#/profile"]').press('Enter')
        const profile=p.locator('.co-profile')
        await profile.waitFor()
        assert.match(await profile.innerText(),/0 из 2/)
        await profile.locator('a[href="#/lesson/3?lab=1"]').press('Enter')
        await p.locator('.vm-room:visible .sp-practice[data-lesson="3"]').waitFor()
        assert.equal(await p.locator('.sc-term:visible').count(),0)
        assert.deepEqual((await history(p)).map(x=>x.id),earned)
        await fit(p)
      }
      report.lessons.push({position:n,id,heading,steps:steps.length,finish:here})
      console.log(n,id,steps.length,heading)
      save(report)
    }catch(error){
      const text=(await p.locator('body').innerText()).slice(0,600)
      report.errors.push({id,n,step,message:error.message,text});save(report)
      console.error({id,n,step,text})
      throw error
    }
  }
  await p.reload()
  await p.locator('.tr-finish').first().waitFor()
  assert.deepEqual((await history(p)).map(r=>r.id),ids)
  assert.equal(report.checks,94)
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('.vbox.earned.'))),false)
  console.log('Пройдено',report.lessons.length,'шагов',report.steps,'из них форм',report.forms,'самопроверок',report.checks)
})
