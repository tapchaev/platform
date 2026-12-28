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
  assert.equal(await sheet.locator('.lp-criteria li').count(),task.count)
  assert.equal(await sheet.locator('.hw-work,.hw-guide,.hw-question').count(),0)
  const review=page.getByRole('button',{name:/^(Посмотреть учебный разбор без зачёта|Разобрать с Асланом)$/})
  if(!await review.count()){
    await page.evaluate(({id,count})=>{
      const key='cyborg.linux.vbox.last.v1.'+id
      localStorage.setItem(key,JSON.stringify({passed:0,total:count,time:Date.now(),example:false}))
      window.dispatchEvent(new Event('daymayr:vm-report'))
    },task)
  }
  await review.click()
  await sheet.locator('.hw-guide').waitFor()
}
