import assert from 'node:assert/strict'
import {preview,go,type,lessonAt,fit} from './preview.mjs'

// Keep the next attempt reachable when an error makes the terminal taller.
await preview(async({open,url})=>{
  // Shrink the available screen while typing. A real phone also fires the
  // visual viewport event when only the on-screen keyboard changes size.
  for(const [w,h,reduced] of [[320,640,355],[390,844,504]]){
    const p=await open(w,h,{isMobile:true,hasTouch:true})
    await go(p,url,lessonAt(3))
    const field=p.locator('#sc-in')
    await field.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    for(const cmd of ['mkdir daymayr_project','cd daymayr_project','mkdir backups docs assets src','mkdir assets/styles assets/images'])await type(p,cmd)
    await p.locator('.sc-cmd').filter({hasText:'touch src/main.js'}).waitFor()
    const domain=p.locator('.sc-bar>span').filter({hasText:'daymayr.test'})
    if(w===320)assert.ok(await domain.evaluate(el=>el.clientHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight))+1),
      'shop address must stay on one line')
    await field.tap()
    await p.setViewportSize({width:w,height:reduced})
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))))
    const box=await field.boundingBox()
    assert.ok(box.y>=0&&box.y+box.height<=reduced,[w,reduced,box.y,box.y+box.height].join(' · '))
    assert.ok(await field.evaluate(el=>document.activeElement===el))
    await field.pressSequentially('touch src/main.js')
    await p.setViewportSize({width:w,height:h})
    assert.equal(await field.inputValue(),'touch src/main.js')
    await p.context().close()
  }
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
