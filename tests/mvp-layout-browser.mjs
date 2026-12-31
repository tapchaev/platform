import assert from 'node:assert/strict'
import {preview} from './preview.mjs'
await preview(async({open,url})=>{
  for(const [w,h] of [[320,568],[320,640],[375,812],[390,844],[430,932],[1440,900]]){
    const p=await open(w,h,{isMobile:w<600&&process.env.CHAT_BROWSER!=='firefox',hasTouch:w<600})
    await p.goto(url)
    const button=p.locator('#start-table button')
    await button.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    const box=await button.boundingBox()
    const bottom=w<600?(await p.locator('#school .tr-tabs').boundingBox()).y:h
    assert.ok(box.y+box.height<=bottom-8,w+'×'+h+' first action ends at '+(box.y+box.height)+' before '+bottom)
    if(w<600){
      const heading=await p.locator('#start-other h2').boundingBox()
      const first=await p.locator('#start-other a').first().boundingBox()
      assert.ok(heading.y>=bottom||first.y+first.height<=bottom,JSON.stringify({w,h,heading,first,bottom}))
    }
    assert.match(await p.locator('#school .tr-who small').textContent(),/Linux · 0 из 49/)
    await p.locator('#start-cmd').fill('mv IMG_202607* 07')
    await button.click()
    for(const id of [1,3,4,49]){
      await p.goto(url+'#/lesson/'+id)
      const input=p.locator(id===1?'#fl-in':'#sc-in')
      await input.waitFor()
      const field=await input.evaluate(el=>{
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.font=getComputedStyle(el).font
        return {size:ctx.measureText(el.placeholder).width,width:el.clientWidth}
      })
      assert.ok(field.size<=field.width,JSON.stringify({id,w,field}))
      const title=await p.locator('.sc-guide h1').boundingBox()
      const avatar=await p.locator('.sc-face').boundingBox()
      assert.ok(title.x>=avatar.x+avatar.width+4||title.y>=avatar.y+avatar.height+4,'focus crosses avatar '+id)
    }
    if(w<600)for(const id of ['foto','avariya']){
      await p.goto(url+'#'+id)
      const wrapper=p.locator('.play[data-entry="'+id+'"]')
      await wrapper.locator('.term input').waitFor()
      await p.evaluate(()=>document.fonts.ready)
      const prompt=await wrapper.locator('.term').boundingBox()
      const result=await wrapper.locator('.view').boundingBox()
      assert.ok(prompt.height<=120&&result.y+38<=h,JSON.stringify({id,w,h,prompt,result}))
      const input=wrapper.locator('.term input')
      await input.fill('ошибка')
      await input.press('Enter')
      await wrapper.locator('.out .line').first().waitFor()
      const expanded=await wrapper.locator('.term').boundingBox()
      assert.ok(expanded.height>=prompt.height+48,JSON.stringify({id,w,h,expanded}))
    }
    await p.close()
    console.log(w,h,'OK')
  }
})
