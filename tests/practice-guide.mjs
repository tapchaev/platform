import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'

// A separate browser context for tests of the original course materials. The web
// build can open the study copy directly. Locally it requires a prior attempt.
export async function openPracticeGuide(page,id){
  const task=practiceTask(lessons.find(t=>t.id===id))
  const sheet=page.locator('.vm-room:visible .sp-practice[data-lesson="'+id+'"]')
  await sheet.waitFor()
  if(task.kind!=='exam')return
  if(id===4){
    const files=await sheet.locator('[data-check]').evaluateAll(nodes=>[...new Set(nodes.map(el=>el.dataset.check))])
    assert.equal(files.length,task.count)
  }else assert.equal(await sheet.locator('.lp-criteria li').count(),task.count)
  // Two exams need a prerequisite taught later or only on a second machine.
  // Show just that preparation, while the actual solution stays closed.
  assert.equal(await sheet.locator('.hw-work:not(.hw-preparation),.hw-guide,.hw-question').count(),0)
  const setup=sheet.locator('.hw-preparation')
  assert.equal(await setup.count(),Number(id===36||id===48))
  if(id===36||id===48){
    assert.ok(!await setup.evaluate(node=>node.open))
    await setup.locator('summary').press('Enter')
    assert.equal(await setup.locator('h4:visible').count(),id===36?1:2)
    assert.equal(await setup.locator('.hw-question').count(),0)
    await setup.locator('summary').press('Enter')
  }
  const review=page.getByRole('button',{name:/^(Сначала вместе с Асланом|Разобрать (?:вместе )?с Асланом)$/})
  if(!await review.count()){
    await page.evaluate(({id,count})=>{
      const key='cyborg.linux.vbox.last.v1.'+id
      localStorage.setItem(key,JSON.stringify({passed:0,total:count,time:Date.now(),example:false}))
      window.dispatchEvent(new Event('daymayr:vm-report'))
    },task)
  }
  await review.press('Enter')
  await sheet.locator('.hw-guide').waitFor()
}
