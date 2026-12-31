// The discussion is now optional. Check the real keyboard, history, focus and
// reading position in place of waiting for a simulated typing animation.
import assert from 'node:assert/strict'
import {preview,go,title,type,act,fit,history,intro,models} from './preview.mjs'
await preview(async({open,url})=>{
  for(const [w,h,motion] of [[1360,768,'no-preference'],[1024,760,'reduce'],[390,844,'no-preference'],[320,660,'reduce']]){
    const touch=w<901
    const p=await open(w,h,{reducedMotion:motion,hasTouch:touch})
    const guide=p.locator('.sc-guide'),past=guide.locator('.sc-past')
    const focused=async field=>{
      if(!touch)await field.evaluate(input=>{if(document.activeElement!==input)throw Error('Фокус ушёл из терминала')})
    }
    for(const id of [1,2,3,11]){
      await go(p,url,id)
      const selector=id<3?'#fl-in':'#sc-in',field=p.locator(selector),step=async()=>p.locator('.sc-road').getAttribute('aria-label')
      await field.waitFor()
      await focused(field)
      assert.equal(await past.count(),0)
      // A submit action for assistive technology must stay out of the visual
      // terminal and its Tab order. The student types the command and presses Enter.
      assert.deepEqual(await p.locator('.sc-term button').evaluateAll(nodes=>nodes.map(el=>
        [el.type,el.tabIndex,getComputedStyle(el).clipPath,el.offsetWidth,el.offsetHeight])),
        [['submit',-1,'inset(50%)',1,1]])
      const initial=await step()
      if(id===1||id===3){
        if(id===3)assert.match(await p.locator('.sc-later').innerText(),/браузере.*самопроверки.*Lab.*VirtualBox.*Linux/)
        await field.fill('m')
        await field.evaluate(x=>x.blur())
        await p.locator('.sc-cmd code').first().click()
        assert.ok(await field.evaluate(x=>document.activeElement===x))
        assert.equal(await field.inputValue(),'m')
        assert.equal(await step(),initial)
        await field.clear()
      }
      if(id===2){
        await type(p,'ls documents',selector)
        assert.equal(await step(),initial)
        assert.match(await p.locator('.sc-term [role=status]').innerText(),/другую папку/)
      }
      if(id===3){
        await type(p,'ьлвшк',selector)
        assert.equal(await step(),initial)
        await focused(field)
        await field.fill('mkdir day')
        await field.press('ArrowUp')
        assert.equal(await field.inputValue(),'ьлвшк')
        await field.press('ArrowDown')
        assert.equal(await field.inputValue(),'mkdir day')
      }
      const steps=(intro[id]||models[id].steps).slice(0,id===1?5:id===2?6:5)
      for(const [i,t] of steps.entries()){
        if(id<=2)await type(p,t,selector)
        else{
          await title(p,t.name)
          if(id===3&&i===1){
            await field.fill('cd day')
            await field.press('Tab')
            assert.equal(await field.inputValue(),'cd daymayr_project/')
            await field.press('Enter')
          }else await act(p,t)
        }
        await focused(field)
        if(touch){
          const box=await guide.locator('h2').boundingBox()
          assert.ok(box.y>=-1&&box.y+box.height<=h+1,'Начало шага '+(i+2)+' в уроке '+id+' на '+w)
        }
        await fit(p)
      }
      const at=await step(),heading=await guide.locator('h2').innerText()
      assert.equal(await past.locator('summary').innerText(),'Прошлые шаги')
      assert.equal(await past.getAttribute('open'),null)
      await past.locator('summary').press('Enter')
      const previous=await past.locator('li').allTextContents()
      assert.ok(previous.length>=2)
      await past.locator('summary').press('Enter')
      await fit(p)
      assert.equal(await step(),at)
      if(id>2){
        const note=p.locator('.sc-reference')
        await note.locator(':scope > summary').press('Enter')
        await note.locator('section').first().waitFor()
        await fit(p)
        await note.locator(':scope > summary').press('Enter')
        assert.equal(await step(),at)
        // Pasted text emulates an unsupported but very long terminal input.
        await type(p,'x'.repeat(480))
        const term=p.locator('.sc-term'),bottom=()=>term.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<3)
        assert.ok(await bottom())
        const answer=term.locator('.sc-line').last()
        assert.equal(await answer.locator('b').innerText(),'x'.repeat(480))
        assert.ok((await term.locator('[role=status]').innerText()).trim())
        const command=id===3?'pwd':'ls images'
        await type(p,command)
        assert.equal(await answer.locator('b').innerText(),command)
        const reply=await answer.locator('pre').innerText()
        assert.ok(reply.trim())
        assert.equal(await answer.locator('button').count(),0)
        await term.evaluate(el=>el.scrollTop=0)
        assert.ok(!await bottom())
        const draft='команда пока не отправлена'
        await field.fill(draft)
        await term.evaluate(el=>el.scrollTop=0)
        for(let i=0;i<20&&!await bottom();i++)await field.press('PageDown')
        assert.ok(await bottom(),'Прокрутка возвращает последний ответ, '+w)
        assert.equal(await field.inputValue(),draft)
        assert.equal(await answer.locator('pre').innerText(),reply)
        assert.ok(await answer.locator('pre').evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.sc-term').querySelector('form').getBoundingClientRect().top+1))
        await field.clear()
        await fit(p)
      }
      await p.reload()
      await field.waitFor()
      // The short warm-ups in the first two lessons repeat on reload.
      if(id>2){
        assert.equal(await step(),at)
        assert.equal(await guide.locator('h2').innerText(),heading)
        assert.deepEqual(await past.locator('li').allTextContents(),previous)
      }
      assert.equal((await history(p)).length,0)
    }
    console.log(w,h,motion,'клавиатура, ввод, история, возврат')
    await p.context().close()
  }
})
