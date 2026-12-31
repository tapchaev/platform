import assert from 'node:assert/strict'
import {preview,go,title,type,act,fit,models,lessonAt} from './preview.mjs'

await preview(async({open,url})=>{
  for(const w of [320,1366]){
    const p=await open(w,800,{hasTouch:w<600})
    for(const [no,ordinal] of [[33,20],[36,14],[41,6]]){
      const id=lessonAt(no),steps=models[id].steps,index=ordinal-1,here=steps[index]
      await go(p,url,id)
      for(const t of steps.slice(0,index)){await title(p,t.name);await act(p,t)}
      await title(p,here.name)
      const guide=p.locator('.sc-instruction')
      if(no===33){
        assert.doesNotMatch(await guide.innerText(),/libwait|libjobs/)
        await type(p,here.cmd.replace(' -L.',''))
        assert.match(await p.locator('.sc-term [role=status]').innerText(),/папку поиска/)
        await act(p,here)
      }
      if(no===36){
        for(const [j,cmd] of here.cmd.split(' && ').entries()){
          if(j&&w===320){await p.reload();await title(p,here.name)}
          assert.ok((await guide.innerText()).includes((j+1)+' из 3.'))
          assert.equal(await guide.locator('.sc-cmd').count(),0,'Новая цель сначала без готовой строки')
          for(const name of ['Подсказка','Показать команду'])await guide.getByRole('button',{name,exact:true}).press('Enter')
          assert.deepEqual(await guide.locator('.sc-cmd').allTextContents(),[cmd])
          await fit(p)
          await type(p,cmd)
        }
      }
      if(no===41){
        const fields=p.locator('.sc-config input')
        assert.deepEqual(await fields.evaluateAll(xs=>xs.map(x=>x.value)),['','','1','Enter','Enter',''])
        assert.equal(await p.locator('.sc-config fieldset').count(),3)
        await fit(p)
        for(const [i,v] of [[0,'g'],[1,'n'],[5,'w']])await fields.nth(i).fill(v)
        const submit=p.locator('.sc-config button')
        await submit.press('Enter')
        assert.equal(await p.evaluate(()=>document.activeElement?.name),'print')
        await fields.last().fill('p')
        await submit.press('Enter')
      }
      await title(p,steps[ordinal].name)
      await fit(p)
      console.log(w,'№'+no,'шаг',ordinal,'→',ordinal+1)
    }
    await p.context().close()
  }
})
