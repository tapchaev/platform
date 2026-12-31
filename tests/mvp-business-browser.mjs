import assert from 'node:assert/strict'
import {preview,go,title,type,act,fit,fitLabels,models,lessonAt,checks,solve,history} from './preview.mjs'

await preview(async({open,url})=>{
  for(const w of [320,1366]){
    const p=await open(w,800,{hasTouch:w<600})
    const guide=p.locator('.sc-instruction')
    const press=label=>guide.getByRole('button',{name:label,exact:true}).press('Enter')
    async function hint(form=false){
      for(const label of ['Подсказка',form?'Показать пример':'Показать команду']){
        if(await guide.getByRole('button',{name:label,exact:true}).count())await press(label)
      }
    }
    async function fillExample(){
      await hint(true)
      return (await guide.locator('.sc-sample dd').allTextContents()).join('|')
    }
    for(const [no,last] of [[43,11],[44,24],[45,22],[48,13],[49,35]]){
      const id=lessonAt(no),steps=models[id].steps
      await go(p,url,id)
      for(let n=1;n<=last;n++){
        const t=steps[n-1]
        await title(p,t.name)
        const submit=cmd=>act(p,{...t,cmd})
        if(no===43&&n===11){
          await submit('')
          assert.match(await p.locator('.sc-config [role=status]').innerText(),/Поле пустое/)
          assert.equal(await p.evaluate(()=>document.activeElement?.name),'answer')
          await submit('no')
          const again=await fillExample()
          assert.equal(again,'ssh student@10.10.10.2')
          await submit(again)
          assert.equal(await fillExample(),'yes')
        }
        if(no===44){
          if(n===13){await submit(t.cmd.replace('5091','5092'));continue}
          if([15,20,23].includes(n)){
            const line=await fillExample()
            assert.equal(line,t.cmd.replace('5092','5091'))
            await submit(line)
            continue
          }
          if([17,21,24].includes(n)){
            const wrong={17:'102|101|Ответить',21:'101|103|Ответить',24:'101|102|Ответить'}[n]
            await submit(wrong)
            assert.match(await guide.innerText(),/Отбой/)
            const hangup=await fillExample()
            assert.equal(hangup,wrong.replace('Ответить','Отбой'))
            await submit(hangup)
            assert.equal(await fillExample(),t.cmd)
          }
        }
        if(no===45&&n===22){
          const fields=p.locator('.sc-config input')
          assert.deepEqual(await fields.evaluateAll(xs=>xs.map(el=>el.value)),['пн','20:00','',''])
          for(const j of [2,3])await fields.nth(j).fill('нет')
          await p.locator('.sc-config button').press('Enter')
          await title(p,steps[n].name)
          const panel=await p.locator('.sc').innerText()
          assert.match(panel,/пн 20:00 · IVR/)
          assert.match(panel,/пн 20:00 · Объявление → почта 201/)
          continue
        }
        if(no===49&&n===3){
          for(const cmd of t.cmd.split(' && ')){
            assert.equal(await guide.locator('.sc-cmd').count(),0)
            await hint()
            assert.deepEqual(await guide.locator('.sc-cmd').allTextContents(),[cmd])
            await type(p,cmd)
          }
          continue
        }
        if(no===49&&n===34){
          const [trusted,sql]=steps[32].cmd.split(' && ')
          for(const cmd of ['curl -4ksS https://daymayr.test/',sql,'sudo tail -n 8 /var/log/nginx/daymayr_access.log'])await type(p,cmd)
          await p.reload()
          await title(p,t.name)
          await press('Подсказка')
          assert.match(await guide.innerText(),/--cacert/)
          for(const cmd of [trusted,sql,t.cmd]){
            await hint()
            const shown=await guide.locator('.sc-cmd').allTextContents()
            assert.deepEqual(shown,[cmd])
            await type(p,cmd)
          }
          continue
        }
        if(t.insertions){
          const field=p.locator('#sc-in')
          await fit(p)
          await fitLabels(p,'.sc-insert button')
          let draft=t.cmd
          for(const [,literal] of t.insertions)draft=draft.replace(literal,'___')
          await field.fill(draft)
          for(const [j,[,literal]] of t.insertions.entries()){
            const from=draft.indexOf('___')
            await field.evaluate((el,pos)=>el.setSelectionRange(pos,pos+3),from)
            const button=guide.locator('.sc-insert button').nth(j)
            if(w<600)await button.tap()
            else await button.press('Enter')
            draft=draft.replace('___',literal)
            assert.equal(await field.inputValue(),draft)
            assert.equal(await p.evaluate(()=>document.activeElement?.id),'sc-in')
            await title(p,t.name)
          }
          assert.equal(draft,t.cmd)
          await field.press('Enter')
          continue
        }
        await act(p,t)
      }
      await title(p,steps[last].name)
      await fit(p)
      console.log(w,'№'+no,'пройдено шагов',last)
    }
    for(const [no,placeholder] of [[42,'раздел и решение'],[46,'ящик и папка']]){
      await go(p,url,lessonAt(no))
      await press('Сразу к самопроверке')
      await title(p,'Самопроверка · 1 из 2')
      assert.equal(await p.locator('#sc-check').getAttribute('placeholder'),placeholder)
      await fit(p)
    }
    await go(p,url,lessonAt(43))
    await press('Сразу к самопроверке')
    await title(p,'Самопроверка · 1 из 2')
    await type(p,'hostname -I','#sc-check')
    await title(p,'Самопроверка · 2 из 2')
    await p.reload()
    await title(p,'Самопроверка · 2 из 2')
    assert.match(await guide.innerText(),/kassa-02.*ens19.*10\.20\.5\.14/)
    for(const host of ['10.10.10.3','10.20.5.14']){
      await type(p,'ping -c 4 '+host,'#sc-check')
      await title(p,'Самопроверка · 2 из 2')
    }
    await type(p,'ping -c 4 10.20.5.21','#sc-check')
    await title(p,'Самопроверка пройдена')
    await fit(p)
    await go(p,url,49)
    await press('Сразу к самопроверке')
    for(const [i,t] of checks(49).entries()){
      await title(p,'Самопроверка · '+(i+1)+' из 2')
      if(i)assert.match(await guide.innerText(),/301 Moved Permanently.*\nLocation: https:\/\/daymayr\.test\/index\.php/)
      await type(p,t.command,'#sc-check')
    }
    await title(p,'Самопроверка пройдена')
    await p.getByRole('button',{name:'К итогам',exact:true}).press('Enter')
    await p.locator('.tr-finish').waitFor()
    assert.match(await p.locator('#finish-title').innerText(),/Самопроверка проекта сдана/)
    assert.match(await p.locator('.tf-lead').innerText(),/закончи разбор проекта/)
    await fit(p)
    const earned=await history(p)
    const repeat=()=>p.getByRole('button',{name:'Пройти урок ещё раз',exact:true}).press('Enter')
    const resume=()=>p.getByRole('button',{name:'Продолжить разбор',exact:true}).press('Enter')
    const project=models[49].steps
    const outcome=async()=>{
      await p.goto(url+'#/courses/15')
      await p.reload()
      return p.locator('.tr-chapter h1 + p').first().innerText()
    }
    assert.match(await outcome(),/Самопроверка.*сдана.*разбор.*49/i)
    await go(p,url,49)
    await p.reload()
    await resume()
    await title(p,project[35].name)
    await act(p,project[35])
    await title(p,project[36].name)
    await press('Сразу к самопроверке')
    for(const [i,t] of checks(49).entries()){
      await title(p,'Самопроверка · '+(i+1)+' из 2')
      await type(p,t.command,'#sc-check')
    }
    await title(p,'Самопроверка пройдена')
    await p.reload()
    await p.locator('.tr-finish').waitFor()
    assert.match(await p.locator('#finish-title').innerText(),/Самопроверка проекта сдана/)
    await resume()
    await title(p,project[36].name)
    await p.reload()
    await title(p,project[36].name)
    await act(p,project[36])
    await p.getByRole('button',{name:'К самопроверке',exact:true}).press('Enter')
    await solve(p,49)
    await p.reload()
    await p.locator('.tr-finish').waitFor()
    assert.doesNotMatch(await p.locator('.tf-lead').innerText(),/закончи разбор проекта/)
    assert.doesNotMatch(await p.locator('#finish-title').innerText(),/Самопроверка проекта сдана/)
    assert.deepEqual(await history(p),earned,'Повтор не выдаёт второй зачёт')
    await fit(p)
    assert.match(await outcome(),/HTTPS.*визит/)
    await go(p,url,49)
    await repeat()
    await title(p,project[0].name)
    // A genuinely empty walkthrough can also follow a successful self-check.
    const first=lessonAt(5)
    await go(p,url,first)
    await press('Сразу к самопроверке')
    await solve(p,first)
    await p.getByRole('button',{name:'Начать разбор',exact:true}).press('Enter')
    for(const t of models[first].steps){
      await title(p,t.name)
      await act(p,t)
    }
    await p.getByRole('button',{name:'К самопроверке',exact:true}).press('Enter')
    await solve(p,first)
    assert.doesNotMatch(await p.locator('.tr-finish').innerText(),/разбор пройден не до конца/)
    assert.equal((await history(p)).filter(h=>h.id===first).length,1)
    await p.context().close()
  }
})
