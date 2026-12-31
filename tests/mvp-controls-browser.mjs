// From course root with Playwright available. Local, fresh browser. No VM.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {preview,go,title,intro,models,act,type,solve,ids,fit,history} from './preview.mjs'
const file=process.env.CONTROL_REPORT
const mobile=process.env.MOBILE==='1'
const output=[]
const save=()=>{if(file)writeFileSync(file,JSON.stringify(output,null,2))}
await preview(async({open,url})=>{
  const p=await open(mobile?320:1440,mobile?670:900,{hasTouch:mobile,isMobile:mobile})
  const q=selector=>p.locator(selector)
  const guide=q('.sc-guide'),past=guide.locator('.sc-past summary')
  const tips=guide.locator('.sc-instruction button.sc-hint:visible')
  const instructions=q('.sc-instruction')
  const t=async s=>s.innerText()
  for (const [j,id] of ids.entries()){
    if(process.env.ONLY&&!process.env.ONLY.split(',').includes(String(j+1)))continue
    const steps=intro[id]||models[id].steps,r={no:j+1,id,steps:0,modes:0,hints:0,examples:0,past:0,answers:0,forms:0,commands:0,goal:0,return:0,errors:[]}
    output.push(r)
    try{
      await go(p,url,id)
      if(id>2){
        const modes=q('.vm-modes')
        const sequence=q('.vm-stages')
        assert.match(await sequence.innerText(),/Сейчас\s+Разбор в тренажёре.*После самопроверки/s)
        assert.equal(await modes.count(),0)
        assert.equal(await sequence.locator('a,button,[tabindex]').count(),0)
        const field=q('.sc-desk :is(input,textarea)').first()
        await field.fill('черновик')
        await p.goto(url+'#/lesson/'+id+'?lab=1')
        await q('.vm-room:visible').waitFor()
        await modes.locator('.vm-train').press('Enter')
        await q('.sc-desk').waitFor()
        assert.equal(await field.inputValue(),'черновик')
        await field.clear()
        assert.equal(await modes.locator('.vm-train').getAttribute('aria-pressed'),'true')
        r.modes=2
      }
      for(const [i,s] of steps.entries()){
        await q('.sc-road[aria-label="Шаг '+(i+1)+' из '+steps.length+'"]').waitFor()
        const heading=guide.locator('h2')
        if(id>2)await title(p,s.name)
        const current=await t(heading)
        const fields=q('.sc-desk :is(input,textarea)')
        const values=()=>fields.evaluateAll(xs=>xs.map(el=>el.value))
        const before=await values()
        if(i>0&&!r.past&&await past.count()){
          await past.press('Enter')
          assert.ok(await guide.locator('.sc-past[open] li').count()>=1)
          await past.press('Enter')
          assert.equal(await guide.locator('.sc-past[open]').count(),0)
          r.past+=2
        }
        let count=0
        while(await tips.count()){
          const help=tips.first(),name=await t(help)
          if(!['Подсказка','Показать команду','Показать пример'].includes(name))break
          const text=await t(instructions)
          assert.ok(count++<2,'Лишняя кнопка')
          const size=await help.boundingBox()
          assert.ok(size.height>=24&&size.width>=24,'Маленькая кнопка')
          await help.press('Enter')
          assert.notEqual(await t(instructions),text,'Нет отклика на '+name)
          assert.equal(current,await t(heading))
          assert.deepEqual(await values(),before,'Изменилось поле')
          if(name==='Подсказка'){
            r.hints++
            assert.ok(await instructions.locator('.sc-alone:visible').count())
          }else{
            r.examples++
            assert.ok(await instructions.locator('.sc-cmd:visible,.sc-sample:visible').count())
          }
        }
        if(mobile)await fit(p)
        if(id<3){await type(p,s,'#fl-in');r.commands++}
        else {
          await act(p,s)
          if(s.form)r.forms++
          else r.commands++
        }
        r.steps++
      }
      assert.equal(r.past,2,'Нет пути к истории')
      if(id>2){
        await title(p,models[id].end[0])
        await p.getByRole('button',{name:'К самопроверке',exact:true}).press('Enter')
        r.goal++
        await solve(p,id)
        r.answers+=2
      }
      await q('.tr-finish').first().waitFor()
      assert.equal((await history(p)).filter(z=>z.id===id).length,1)
      r.return++
      console.log(j+1,r.steps,r.hints,r.examples,r.past)
    }catch(error){
      r.errors.push([r.steps+1,error.message.slice(0,200)])
      console.log('ERROR',r.no,r.errors)
    }
    save()
  }
  if(!process.env.ONLY)assert.equal(output.length,49)
  console.log('Проверено уроков',output.length,'с замечаниями',output.filter(a=>a.errors.length).length)
  assert.ok(output.every(a=>a.errors.length===0))
})
