// Deliberate mistakes and retry in every self-check in a disposable browser.
import assert from 'node:assert/strict'
import {preview,ids,models,checks,go,title,type,act,fit,history} from './preview.mjs'
await preview(async({open,url})=>{
  const small=process.env.MOBILE==='1'
  const p=await open(small?390:1366,small?844:800,{hasTouch:small,isMobile:small})
  const guide=p.locator('.sc-guide'),field=p.locator('#sc-check'),err=p.locator('.sc-term p[role=status]')
  const press=cmd=>type(p,cmd,'#sc-check')
  let actions=0,inserts=0
  for(const [position,id] of ids.slice(2).entries()){
    await go(p,url,id)
    if(id<=4){
      assert.equal(await guide.locator('.sc-skip').count(),0)
      for(const t of models[id].steps){await title(p,t.name);await act(p,t)}
      await guide.getByText('К самопроверке',{exact:true}).click()
    }else await guide.locator('.sc-skip').click()
    const tasks=checks(id)
    for(const [i,t] of tasks.entries()){
      const name='Самопроверка · '+(i+1)+' из '+tasks.length
      await title(p,name)
      if(i){
        await p.reload()
        await title(p,name)
      }
      assert.equal(await guide.locator('.sc-cmd').count(),0)
      await fit(p)
      if(t.insert){
        await field.fill('test')
        await guide.getByText('Вставить '+t.insert,{exact:true}).click()
        assert.equal(await field.inputValue(),'test '+t.insert)
        assert.ok(await field.evaluate(v=>v===document.activeElement))
        inserts++
      }
      for(let miss=1;miss<=4;miss++){
        await press('неверно'+miss)
        await field.waitFor()
        await title(p,name)
        assert.ok((await err.innerText()).length>0)
        assert.equal(await guide.locator('.sc-cmd').count(),Number(miss===4))
        assert.ok((await guide.locator('.sc-alone').count()>0)===(miss>=2))
        if(!small)assert.ok(await field.evaluate(v=>v===document.activeElement))
      }
      assert.equal(await guide.locator('.sc-cmd').innerText(),t.command)
      assert.equal((await history(p)).length,position)
      await press(t.command)
      actions++
    }
    await title(p,'Самопроверка пройдена')
    assert.equal((await history(p)).length,position+1)
    await guide.getByText('К итогам',{exact:true}).click()
    await p.locator('.tr-finish').first().waitFor()
    assert.equal((await history(p)).filter(e=>e.id===id).length,1)
  }
  assert.equal(actions,94)
  await p.reload()
  await p.locator('.tr-finish').first().waitFor()
  assert.equal((await history(p)).length,47)
  console.log('Самопроверка',actions,'ошибок',actions*4,'вставок пути',inserts,'зачётов',47)
})
