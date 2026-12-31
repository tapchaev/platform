import assert from 'node:assert/strict'
import {preview,go,type,lessonAt,fit} from './preview.mjs'

// Keep the next attempt reachable when an error makes the terminal taller.
await preview(async({open,url})=>{
  for(const [w,h] of [[320,660],[375,667],[844,390]]){
    const p=await open(w,h,{isMobile:true,hasTouch:true})
    for(const no of [1,3,4,5,49]){
      await go(p,url,lessonAt(no))
      const field=no<3?'#fl-in':'#sc-in'
      const input=p.locator(field)
      await input.waitFor()
      await p.evaluate(()=>document.fonts.ready)
      await input.click()
      for(const line of [no===3?'mkdir 7':'oops','ещёраз']){
        await type(p,line,field)
        const status=p.locator('.sc-term [role=status]')
        await status.waitFor()
        await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
        await fit(p)
        const note=await status.boundingBox(),box=await input.boundingBox()
        assert.ok(note.y>=0&&box.y+box.height<=h,[no,w,h,note.y,box.y+box.height].join(' · '))
        assert.ok(await input.evaluate(el=>document.activeElement===el))
      }
    }
    await p.context().close()
    console.log(w,h,'ответ и повторный ввод видны после двух ошибок')
  }
})
