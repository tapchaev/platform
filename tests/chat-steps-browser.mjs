// TERM-01. Exercise the visible roll, including deliberately failed commands.
// The two warmups have grown since the audit. Cover all current commands.
import assert from 'node:assert/strict'
import {preview,tabThroughLinks,go,title,type,act,fit,solve,history,intro,models,lessonAt,checks} from './preview.mjs'
await preview(async({open,url})=>{
  for(const [w,h] of [[320,660],[390,844],[844,390],[900,600],[1280,720]]){
    const p=await open(w,h,{hasTouch:w<=900})
    let shown=0
    for(const id of [1,2]){
      await go(p,url,id)
      await p.evaluate(()=>document.fonts.ready)
      for(const [i,t] of intro[id].entries()){
        await type(p,t,'#fl-in')
        if(i===intro[id].length-1){
          await p.locator('.tr-finish').waitFor()
          assert.equal(await p.evaluate(()=>document.activeElement.id),'finish-title')
          const result=p.locator('.tf-proof code').last()
          assert.equal(await result.innerText(),id===1?'hostname → daymayr':'pwd → /home/student/sites/catalog/images')
          assert.equal(await p.locator('.tf-proof span').innerText(),id===1?'Имя сервера в тренажёре':'Как создать папку и узнать её путь')
          assert.ok(await result.evaluate(node=>{
            const r=node.getBoundingClientRect()
            return r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1
          }),'Конечный ответ виден без прокрутки на '+w)
          if(w===844)assert.ok(await p.locator('.tf-act .tr-go').evaluate(a=>{
            const r=a.getBoundingClientRect()
            return r.top>=0&&r.bottom+5<=innerHeight
          }),'В горизонтальном окне видно кнопку целиком до Tab')
          await p.keyboard.press(tabThroughLinks)
          const next=p.locator('.tf-act .tr-go:focus')
          assert.equal(await next.getAttribute('href'),'#/lesson/'+(id+1))
          assert.ok(await next.evaluate(el=>{
            const r=el.getBoundingClientRect()
            return r.top>=-1&&r.bottom<=innerHeight+1&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
          }),'Tab ведёт на доступное продолжение на '+w)
          continue
        }
        await p.locator('.sc-road[aria-label^="Шаг '+(i+2)+' "]').waitFor()
        const rect=await p.evaluate(()=>{
          const terminal=document.querySelector('.sc-term').getBoundingClientRect()
          const input=document.querySelector('#fl-in'),field=input.getBoundingClientRect()
          const output=document.querySelector('.sc-line:last-child pre')?.getBoundingClientRect()
          return {entry:field.top>=0&&field.bottom<=Math.min(innerHeight,terminal.bottom)+1,
            output:output?output.top>=Math.max(terminal.top,0)-1&&output.bottom<=input.form.getBoundingClientRect().top+1:null}
        })
        assert.ok(rect.entry,w+' · поле после '+t)
        if(rect.output!==null){
          assert.ok(rect.output,w+' · ответ после '+t)
          shown++
        }
        await fit(p)
      }
    }
    assert.equal(shown,10)
    console.log(w,h,'19 вводов ·',shown,'промежуточных ответов и 2 итоговых · оба итога доступны с клавиатуры')
    await p.context().close()
  }
  for(const [width,height] of [[1366,768],[390,844]]){
    const p=await open(width,height,{hasTouch:width<600})
    const button=name=>p.getByRole('button',{name,exact:true})
    const field=p.locator('#sc-in'),note=p.locator('.sc-term [role=status]')
    for(const id of [3,4]){
      const lesson=models[id]
      await go(p,url,id)
      for(const [i,t] of lesson.steps.entries()){
        await title(p,t.name)
        const wrong=async(line,pattern)=>{
          await type(p,line)
          await title(p,t.name)
          if(pattern)assert.match(await note.innerText(),pattern)
          await fit(p)
        }
        if(id===3){
          if(i===1){
            for(let j=1;j<=4;j++){
              await wrong('cd daymeyr')
              assert.equal(await p.locator('.sc-guide .sc-alone').count(),j>=2?1:0)
              assert.equal(await p.locator('.sc-guide .sc-cmd').count(),j===4?1:0)
            }
          }
          if(i===2){
            await wrong('mkdir src, assets, docs, backups',/запят/i)
            await button('Вернуть шаг к началу').press('Enter')
            await type(p,'mkdir {src,assets,docs,backups}')
            continue
          }
          if(i===5){
            await wrong('mv ~/logo.png assets/image',/имя/)
            await p.reload()
            await title(p,t.name)
            await button('Вернуть шаг к началу').press('Enter')
            await wrong('mv assets/images/ ~/logo.png',/порядок/)
          }
          if(i===7)await wrong('cp docs backups/',/omitting directory/)
          if(i===8){
            await wrong('cat docs/project_brief.txt',/оригинал.*backups\/docs/)
            await type(p,'cd docs')
            await type(p,'cat project_brief.txt')
            await button('Показать команду').press('Enter')
            assert.match(await p.locator('.sc-guide .sc-cmd').innerText(),/cat \.\.\/backups\/docs\/project_brief\.txt/)
            await button('Вернуть шаг к началу').press('Enter')
          }
          if(i===9){
            await type(p,'cp docs/project_brief.txt ~/notes.txt')
            const message=p.locator('.sc-instruction [role=status]')
            assert.match(await message.innerText(),/Порядок.*notes\.txt.*размерами.*Верни шаг к началу/)
            await p.reload()
            await title(p,t.name)
            assert.match(await message.innerText(),/Верни шаг к началу/)
            await button('Вернуть шаг к началу').press('Enter')
            await message.waitFor({state:'hidden'})
          }
          if(i===10)assert.match(await p.locator('.sc-lost s').innerText(),/46.*56/)
          if(i===11){
            await type(p,t.cmd)
            await p.reload()
            await title(p,t.name)
            assert.match(await p.locator('.sc-term form').innerText(),/overwrite/)
            await wrong('y',/Ответ y.*заменён/)
            assert.match(await p.locator('.sc-guide').innerText(),/остались в запасе.*cp backups/)
            await p.reload()
            await title(p,t.name)
            assert.match(await note.innerText(),/заменён/)
            assert.match(await p.locator('.sc-guide').innerText(),/остались в запасе.*cp backups/)
            await button('Вернуть шаг к началу').press('Enter')
          }
          if(i===13)await wrong('cp src/price.txt docs/',/перенос/)
        }
        if(id===4){
          if(i===1){
            await wrong('mv main.css css/',/папк/)
            assert.match(await p.locator('.sc-line:last-child pre').innerText(),/Not a directory/)
          }
          if(i===2)await wrong('mv css/ main.css',/папк/)
          if(t.name==='Проверь дерево папок'){
            for(const dir of ['css','js','images'])await type(p,'ls '+dir)
            continue
          }
          if(t.name==='Цена пропала'){
            await type(p,'mv price prices/')
            await button('Подсказка').press('Enter')
            await button('Показать команду').press('Enter')
            assert.match(await p.locator('.sc-guide .sc-cmd').innerText(),/mv prices\/price prices\/price\.txt/)
            await type(p,'mv prices/price prices/price.txt')
            continue
          }
          if(i===7){
            await type(p,'mv *.jpg *.svg images')
            continue
          }
        }
        await act(p,t)
      }
      await title(p,lesson.end[0])
      assert.equal((await history(p)).length,id-3)
      await button('К самопроверке').press('Enter')
      await solve(p,id)
      await button('Пройти урок ещё раз').press('Enter')
      await title(p,lesson.steps[0].name)
      await button('Сразу к самопроверке').press('Enter')
      if(id===3){
        const input=p.locator('#sc-check')
        await input.fill('моё начало')
        await p.locator('.vm-modes .vm-entry').press('Enter')
        await p.locator('.vm-room:visible').waitFor()
        await p.locator('.vm-train').press('Enter')
        assert.equal(await input.inputValue(),'моё начало')
        await type(p,'cd assets','#sc-check')
        await title(p,'Самопроверка · 1 из 2')
        await p.reload()
        await title(p,'Самопроверка · 1 из 2')
        await type(p,'mkdir fonts','#sc-check')
        await title(p,'Самопроверка · 2 из 2')
        await type(p,checks(id)[1].command,'#sc-check')
        await button('К итогам').press('Enter')
        await p.locator('.tr-finish:visible').waitFor()
      }else await solve(p,id)
      assert.equal((await history(p)).length,id-2)
    }
    async function until(n,at){
      const id=lessonAt(n),lesson=models[id]
      await go(p,url,id)
      for(const [i,t] of lesson.steps.entries()){
        await title(p,t.name)
        if(i===at-1)return t
        await act(p,t)
      }
    }
    await until(7,2)
    await type(p,'which -a make-cover')
    await title(p,models[lessonAt(7)].steps[3].name)
    await p.reload()
    await title(p,models[lessonAt(7)].steps[3].name)
    const step=await until(15,19)
    const inputs=p.locator('.sc-config input')
    for(const [i,text] of step.cmd.replace('8081','8080').split('|').entries())await inputs.nth(i).fill(text)
    await button('Применить').press('Enter')
    await title(p,step.name)
    assert.equal(await inputs.last().evaluate(x=>document.activeElement===x),true)
    assert.match(await p.locator('.sc-config [role=status]').innerText(),/8081|порт/)
    await act(p,step)
    for(const [lesson,index] of [[26,10],[29,8]]){
      const step=await until(lesson,index)
      await type(p,'clear')
      await type(p,'echo $?')
      await title(p,step.name)
      assert.match(await note.innerText(),/clear/)
      assert.equal(await p.locator('.sc-line:last-child pre').innerText(),'0')
      await type(p,models[lessonAt(lesson)].steps[index-2].cmd)
      await act(p,step)
      await title(p,models[lessonAt(lesson)].steps[index].name)
    }
    await until(30,2)
    const table=p.locator('.sc-term')
    assert.ok(await table.evaluate(el=>{
      const r=el.querySelector('pre').getBoundingClientRect(),t=el.getBoundingClientRect()
      return r.top>=t.top-1&&r.top<t.bottom
    }))
    await field.fill('ps aux')
    await field.evaluate(input=>input.setSelectionRange(2,2))
    if(width<600){
      assert.ok(await table.evaluate(el=>el.scrollHeight>el.clientHeight))
      const read=()=>table.evaluate(el=>el.scrollTop)
      const content=await table.locator('pre').first().innerText()
      const start=await read()
      await field.press('PageDown')
      assert.ok((await read())>start,'До конца таблицы можно дойти с клавиатуры')
      assert.ok(await table.evaluate(el=>{
        const reply=el.querySelector('pre').getBoundingClientRect()
        return reply.bottom<=el.querySelector('form').getBoundingClientRect().top+1
      }),'Строка ввода не закрывает конец таблицы')
      await field.press('PageUp')
      assert.ok((await read())<start+1)
      await table.evaluate(el=>el.scrollTop=(el.scrollHeight-el.clientHeight)*.41)
      const where=await read()
      for(const size of [{width:height,height:width},{width,height}]){
        await p.setViewportSize(size)
        await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
        assert.equal(await table.locator('pre').first().innerText(),content)
        await fit(p)
      }
      assert.ok(Math.abs((await read())-where)<=2,'После поворота сохранилась позиция в ответе')
    }
    assert.equal(await field.inputValue(),'ps aux')
    assert.equal(await field.evaluate(x=>x.selectionStart),2)
    console.log(width,'3–4 ошибки, помощь, восстановление, повтор без двойного зачёта · сразу два пути в 7 · форма 15 · коды после clear в 26 и 29 · таблица 30')
    await p.context().close()
  }
})
