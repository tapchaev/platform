import assert from 'node:assert/strict'
import {preview,fit} from './preview.mjs'

// Only the information screen. Never open Lab or the installer.
await preview(async({open,url})=>{
  for(const [w,h] of [[320,568],[375,812],[1280,760]]){
    const p=await open(w,h,{isMobile:w<600&&process.env.CHAT_BROWSER!=='firefox',hasTouch:w<600})
    await p.goto(url+'#/lab')
    const onward=p.locator('.srv-act a[href="#/lesson/1"]')
    await onward.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await fit(p)
    const rect=await onward.boundingBox()
    assert.ok(rect.y+rect.height<=h-(w<600?64:0),w+' first lesson link ends at '+(rect.y+rect.height))
    assert.ok(await onward.evaluate(el=>{
      const b=el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    }))
    const second=await p.locator('.srv-act a[href="#/lab?lesson=3"]').boundingBox()
    assert.ok(second.y+second.height<=h-(w<600?64:0),w+' preparation link ends at '+(second.y+second.height))
    const summary=await p.locator('.srv-card').innerText()
    assert.match(summary,/браузер/i)
    assert.match(summary,/самопровер/i)
    await p.locator('.srv-act a[href="#/lab?lesson=3"]').click()
    await p.locator('.srv-for').first().waitFor()
    assert.match(await p.locator('.srv-head').innerText(),/VirtualBox.*память.*диск/)
    await fit(p)
    await p.goBack()
    await onward.press('Enter')
    await p.locator('#fl-in').waitFor()
    console.log(w,'видно первое действие, требования до установки, возврат к уроку с клавиатуры')
    await p.context().close()
  }
})
