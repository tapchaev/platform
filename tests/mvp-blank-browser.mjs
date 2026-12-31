import assert from 'node:assert/strict'
import {preview,type,fit,go,models,act,title,history} from './preview.mjs'

// An accidental Enter does not count as a failed exercise or spoil the next hint.
await preview(async({open,url})=>{
  for(const w of [320,1366]){
    const p=await open(w,w<600?660:800,{hasTouch:w<600})
    async function blank(field){
      const box=p.locator(field)
      await box.waitFor()
      const terminal=p.locator('.sc-term:visible').first()
      const lines=terminal.locator('.sc-line')
      const before=await lines.count()
      const earned=await history(p)
      for(const value of ['','  ','','   '])await type(p,value,field)
      assert.match(await terminal.locator('[role=status]').innerText(),/пуст/i,field)
      assert.equal(await lines.count(),before)
      assert.deepEqual(await history(p),earned)
      assert.equal(await box.inputValue(),'')
      await fit(p)
      await box.fill('x')
      assert.doesNotMatch(await terminal.locator('[role=status]').innerText(),/пуст/i,field)
      await box.clear()
      console.log(w,field,'ответ на пустой ввод без изменения истории')
    }
    for(const [hash,field] of [['/lesson/1','#fl-in'],['/lesson/11','#sc-in'],['/net/3','#net-command'],['/app/1','#app-command']]){
      await p.goto(url+'#'+hash)
      await blank(field)
    }
    await go(p,url,3)
    await blank('#sc-in')
    await type(p,'mkdir 7')
    assert.doesNotMatch(await p.locator('.sc-term').innerText(),/command not found|нет такой команды/i)
    await p.getByRole('button',{name:'Вернуть шаг к началу',exact:true}).click()
    for(const t of models[3].steps){await title(p,t.name);await act(p,t)}
    await p.getByRole('button',{name:'К самопроверке',exact:true}).press('Enter')
    await blank('#sc-check')
    await p.context().close()
  }
})
