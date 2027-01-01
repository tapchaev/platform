// The preview is loopback-only. All identities and payments here are fixtures.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {trialBrowser} from './mvp-trial-harness.mjs'
import {auditContrast,startOfPage} from './mvp-contrast.mjs'

const require=createRequire(import.meta.url),output=process.env.MVP_SHOTS
if(output)mkdirSync(output,{recursive:true})
const failures=[],report=[]
for(const [width,height] of [[320,568],[375,812],[1440,900]]){
  await trialBrowser(async({open,site,jump,engine,requests})=>{
    const p=await open(width,height)
    await p.addInitScript({path:require.resolve('axe-core/axe.min.js')})
    const button=(root,name)=>root.getByRole('button',{name,exact:true})
    const go=async path=>p.goto(site+'/#/'+path)
    const sheet=p.locator('.ob-sheet'),bank=p.locator('dialog.ob-bank')
    async function documentLink(){
      const doc=p.locator('dialog.ac-law[open]'),back=doc.locator('button').first()
      for(const to of ['start','end']){
        await doc.evaluate((d,to)=>{d.scrollTop=to==='end'?d.scrollHeight:0},to)
        const ok=await back.evaluate(b=>{
          const r=b.getBoundingClientRect(),box=b.closest('dialog').getBoundingClientRect()
          const s=getComputedStyle(b)
          return document.activeElement===b&&s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)>=2&&
            parseFloat(s.outlineOffset)<=-parseFloat(s.outlineWidth)&&r.top>=box.top&&r.bottom<=box.bottom
        })
        assert.ok(ok,'Видимый фокус кнопки возврата из документа · '+to)
      }
      await doc.evaluate(d=>{d.scrollTop=0})
    }
    async function returned(name){
      const state=sheet.locator(':scope > [role=status]')
      assert.ok(await state.evaluate(e=>e===document.activeElement))
      assert.ok(await state.evaluate(e=>{
        const range=document.createRange()
        range.selectNodeContents(e)
        const rect=range.getBoundingClientRect(),box=e.getBoundingClientRect()
        return box.width<=rect.width+4||rect.height>parseFloat(getComputedStyle(e).lineHeight)*1.5
      }),'Рамка однострочного статуса ограничена текстом')
      await p.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')
      assert.ok(await button(sheet,name).evaluate(e=>e===document.activeElement),'Фокус после учебного банка → '+name)
    }
    const mail=p.locator('form.ac-mail'),consent=p.locator('.ac-agree input:not([name])')
    async function check(step,target){
      await target.waitFor()
      await p.evaluate(()=>document.fonts.ready)
      if(output)await p.screenshot({path:output+'/'+width+'-'+step+'.png',animations:'disabled'})
      // Firefox may keep a keyboard-opened summary anchored when only
      // scrollTo() is used. Verify that Home scrolls back to the actions.
      if(engine==='firefox'&&await p.evaluate(()=>document.activeElement?.tagName==='SUMMARY'&&scrollY>0)){
        await p.keyboard.press('Home')
        await p.waitForFunction(()=>scrollY===0)
      }
      const origin=await startOfPage(p)
      const row=await p.evaluate(async y=>{
        // The real scroll position is captured above. Audit the entire
        // document from the top so sticky bars do not cover off-screen
        // controls. Check the focused actions in situ as well.
        window.scrollTo({top:0,behavior:'instant'})
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        const start=scrollY
        const audit=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
        const summary=items=>items.map(rule=>[rule.id,...rule.nodes.map(n=>n.target)])
        const html=document.documentElement
        const report={overflow:html.scrollWidth-innerWidth,violations:summary(audit.violations),
          incomplete:summary(audit.incomplete),focus:document.activeElement?.id||document.activeElement?.tagName,
          details:audit.violations.flatMap(rule=>rule.nodes.map(node=>({
            reason:node.failureSummary,target:node.target,position:document.querySelector(node.target[0])?.getBoundingClientRect().toJSON(),y,start,end:scrollY
          })))}
        window.scrollTo({top:y,behavior:'instant'})
        return report
      },origin)
      const targets=row.incomplete.filter(([id])=>id==='color-contrast').flatMap(item=>item.slice(1))
      row.contrast=await auditContrast(p,targets)
      const missed=targets.filter(([name])=>!row.contrast.some(c=>c.selector===name))
      const bad=row.contrast.filter(c=>!c.pass)
      if(bad.length||missed.length)console.log('Contrast',width,step,JSON.stringify({missed,bad}).slice(0,380))
      report.push({width,step,...row})
      if(row.overflow>0||row.violations.length||bad.length||missed.length){
        failures.push({width,step,...row})
        console.log('FAIL',width,step,row.overflow,JSON.stringify(row.violations).slice(0,320))
        if(row.details.length)console.log(JSON.stringify(row.details).slice(0,720))
      }
    }
    await go('account?next=/order')
    await check('login',mail.locator('input'))
    async function visibleAction(element){
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      const bounds=await element.evaluate(el=>{
        const rect=el.getBoundingClientRect()
        const bar=s=>document.querySelector('#root '+s)?.getBoundingClientRect()
        return {top:rect.top,bottom:rect.bottom,above:bar('.tr-head')?.bottom,below:bar('.tr-tabs')?.top||innerHeight}
      })
      assert.ok(bounds.top>=bounds.above&&bounds.bottom<=bounds.below,engine+' '+width+' '+JSON.stringify(bounds))
    }
    if(width===320){
      assert.ok((await p.locator('#root .tr-head').boundingBox()).height<=64,'Профиль перенесён на вторую строку')
      await visibleAction(p.locator('.ac-yandex'))
    }
    const toMail=p.getByRole('button',{name:'Свой профиль по почте',exact:true})
    const first=await toMail.boundingBox()
    assert.ok(first&&first.y+first.height<height-(width<600?63:0))
    await toMail.press('Enter')
    assert.ok(await p.locator('#ac-email').evaluate(e=>e===document.activeElement))
    await p.locator('.ac-yandex').click()
    await check('noConsent',p.locator('#ac-miss'))
    assert.equal(await consent.evaluate(e=>document.activeElement===e),true)
    await consent.check()
    const address='qa'+width+'.'+'mail'.repeat(10)+'@example.test'
    await mail.locator('#ac-email').fill(address)
    await p.locator('a[href^="#/consent"]').press('Enter')
    await p.locator('dialog[open]').getByText(/Разрешаю хранить пробный профиль/).waitFor()
    await check('document',p.locator('dialog[open] #ac-document'))
    await documentLink()
    await p.keyboard.press('Escape')
    await p.locator('dialog[open]').waitFor({state:'hidden'})
    assert.equal(await mail.locator('#ac-email').inputValue(),address)
    assert.ok(await consent.isChecked())
    await mail.locator('#ac-email').focus()
    await visibleAction(mail.locator('#ac-email'))
    await visibleAction(button(mail,'Получить код'))
    await check('address',mail.locator('#ac-email'))
    await button(mail,'Получить код').click()
    const otp=await mail.locator('output').innerText()
    assert.match(otp,/^\d{6}$/)
    await check('otp',mail.locator('#ac-code'))
    await p.locator('.ac-entry a[href^="#/privacy"]').press('Enter')
    await check('policy',p.locator('dialog[open] #ac-document'))
    await documentLink()
    await p.locator('dialog[open] button').press('Enter')
    await p.locator('dialog[open]').waitFor({state:'hidden'})
    assert.equal(await mail.locator('output').innerText(),otp)
    await mail.locator('#ac-code').fill(otp==='111111'?'222222':'111111')
    await button(mail,'Войти по коду').click()
    await check('typo',mail.getByRole('alert'))
    await mail.locator('#ac-code').fill(otp)
    await button(mail,'Войти по коду').press('Enter')
    await check('offer',sheet.locator('form'))
    const badge=await p.locator('.ob-identity').innerText()
    assert.match(badge,/Профиль по почте/)
    assert.doesNotMatch(badge,/@/)
    await sheet.locator('form button').click()
    await check('noTerms',sheet.locator('#ob-accept-error'))
    assert.equal(requests.filter(([,path])=>path==='/api/order/buy').length,0)
    await sheet.locator('input').check()
    assert.equal(await sheet.locator('#ob-accept-error').isVisible(),false)
    await check('terms',sheet.locator('form'))
    await sheet.locator('form button').click()
    await check('bank',bank)
    assert.equal(await bank.evaluate(e=>e.contains(document.activeElement)),true)
    await p.keyboard.press('Escape')
    const pending=button(sheet,'Продолжить оплату')
    await check('pending',pending)
    if(width===320){
      const action=await pending.boundingBox()
      assert.ok(action.y+action.height<=height-62,'Продолжить оплату за меню '+(action.y+action.height))
    }
    await pending.press('Enter')
    await button(bank,'Подтвердить оплату').click()
    await check('waiting',sheet.locator('.ob-waiting').filter({hasText:'11 января 2027'}))
    await returned('К бесплатным урокам')
    const resume=button(sheet,'К бесплатным урокам')
    const back=await resume.boundingBox(),refund=await button(sheet,'Запросить возврат').boundingBox()
    assert.ok(back.y<refund.y||back.y===refund.y&&back.x<refund.x)
    if(width===320)assert.ok(back.y+back.height<=height-62,'К бесплатным урокам за меню '+(back.y+back.height))
    jump(61000)
    await button(sheet,'Проверить статус').click()
    await check('open',sheet.getByText(/^Курс доступен до .+ по Москве\.$/))
    if(width===320){
      const a=await button(sheet,'Запросить возврат').boundingBox()
      const b=await p.locator('#root .tr-tabs').boundingBox()
      assert.ok(b.y-a.y-a.height>=8,'Возврат касается меню')
    }
    await sheet.locator('.ob-receipts summary').press('Enter')
    await visibleAction(sheet.locator('.ob-receipts summary'))
    await visibleAction(sheet.locator('.ob-receipts p'))
    await check('receipt',sheet.locator('.ob-receipts li').first())
    await sheet.getByRole('link',{name:'Поддержка'}).click()
    await check('support',p.getByText('Помощь с заказом',{exact:true}))
    await p.getByRole('link',{name:'К моему заказу'}).click()
    // On the narrowest screen this button sits exactly where the link was.
    // A real double tap here must not request a refund.
    await button(sheet,'Запросить возврат').press('Enter')
    await check('refund',button(sheet,'Подтвердить учебный возврат'))
    assert.equal(await button(sheet,'Отмена').evaluate(e=>e===document.activeElement),true)
    await button(sheet,'Подтвердить учебный возврат').press('Enter')
    await check('credited',sheet.getByText('Учебный возврат подтверждён',{exact:true}))
    await button(sheet,'К бесплатным урокам').waitFor()
    await button(sheet,'Новый учебный заказ').press('Enter')
    await check('reorder',button(sheet,'К прошлому заказу'))
    assert.ok(!await sheet.locator('input').isChecked())
    await sheet.locator('input').check()
    await sheet.locator('form button').press('Enter')
    await button(bank,'Отменить заказ').press('Enter')
    await check('cancelled',sheet.getByText('Оплата отменена',{exact:true}))
    await returned('Новый учебный заказ')
    const history=sheet.locator('.ob-history')
    await history.locator(':scope > summary').press('Enter')
    const oldNumber=history.locator('.ob-copy')
    await p.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')
    assert.ok(await oldNumber.evaluate(e=>document.activeElement===e))
    await visibleAction(oldNumber)
    await check('oldNumber',oldNumber)
    await history.locator('.ob-previous-receipts summary').press('Enter')
    assert.equal(await history.locator('.ob-old-terms').evaluate(e=>e.open),false)
    assert.ok(await history.locator('article').evaluate(node=>{
      const style=getComputedStyle(node),title=getComputedStyle(node.querySelector('h3'))
      return style.overflowY==='visible'&&node.scrollHeight<=node.clientHeight+1&&
        parseFloat(title.fontSize)>=18&&!node.innerText.includes('local-1')
    }),'История требует дополнительной прокрутки, заголовок мелкий или виден код версии')
    await visibleAction(history.locator('.ob-previous-receipts summary'))
    await visibleAction(history.locator('.ob-previous-receipts p'))
    await check('history',history.locator('a[download]'))
    await go('profile')
    await check('profile',p.locator('.ac-state[data-now="in"]'))
    assert.equal(await p.locator('.cb-who .ob-identity').innerText(),badge)
    assert.equal(await p.locator('.cb-set a[href^="mailto:"]').count(),0)
    await p.locator('.cb-set').getByRole('link',{name:'Помощь с заказом'}).press('Enter')
    await p.getByText('Помощь с заказом',{exact:true}).waitFor()
    await p.getByText(/На локальном стенде сообщения не отправляются/).waitFor()
    await go('profile')
    await p.locator('.ac-state[data-now="in"]').waitFor()
    await button(p.locator('.cb-who'),'Выйти').click()
    await check('logout',p.getByRole('group',{name:'Выход'}))
    assert.ok(await button(p.locator('.cb-who'),'Остаться').evaluate(e=>e===document.activeElement))
    console.log(engine,width,report.filter(r=>r.width===width).length,'экранов')
    if(output)writeFileSync(output+'/report.json',JSON.stringify(report,null,2))
  })
}
assert.equal(failures.length,0,'Проверь нарушения доступности и горизонтальную прокрутку')
