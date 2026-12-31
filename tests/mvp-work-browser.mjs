import assert from 'node:assert/strict'
import {preview,go,title,type,act,fit,models,lessonAt} from './preview.mjs'

await preview(async({open,url})=>{
  for(const w of [320,1366]){
    const p=await open(w,800,{hasTouch:w<600})
    async function until(no,index){
      const id=lessonAt(no),steps=models[id].steps
      await go(p,url,id)
      for(const t of steps.slice(0,index)){await title(p,t.name);await act(p,t)}
      await title(p,steps[index].name)
      return steps[index]
    }
    const user=await until(5,13)
    await type(p,user.cmd+' && oops')
    await p.reload()
    await title(p,user.name)
    assert.equal(await p.locator('.sc-cmd').count(),0)
    assert.match(await p.locator('.sc-alone[role=status]').innerText(),/id stylist/)
    await type(p,'id stylist')
    await title(p,models[lessonAt(5)].steps[14].name)
    const zone=await until(20,3)
    const groups=p.locator('.sc-config fieldset')
    assert.deepEqual(await groups.locator('legend').allTextContents(),zone.groups.map(([,label])=>label))
    for(let i=0;i<2;i++)assert.equal(await groups.nth(i).locator('input').count(),2)
    if(w>600)assert.equal(await p.evaluate(()=>document.activeElement?.name),'field1')
    await fit(p)
    await act(p,zone)
    await title(p,models[lessonAt(20)].steps[4].name)
    const backup=await until(28,5)
    assert.equal(await p.locator('.sc-config input').first().inputValue(),'--no-data')
    if(w>600)assert.equal(await p.evaluate(()=>document.activeElement?.name),'field0')
    await fit(p)
    await act(p,backup)
    await title(p,models[lessonAt(28)].steps[6].name)
    await p.context().close()
    console.log(w,'№5 восстановление · №20 две зоны и одна отправка · №28 первым исправляется режим копии')
  }
})
