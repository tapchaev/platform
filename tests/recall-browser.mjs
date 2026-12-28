// Fresh browser profile. No commands from the page ever run on the host.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {changes} from '../school/recall.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const base=process.argv[2]||'http://127.0.0.1:58618/'
const page=await browser.newPage({viewport:{width:1360,height:910}})
page.setDefaultTimeout(4800)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const el=s=>page.locator(s)
const learner='Сулейман'
const go=async id=>{
  await page.goto(base+'#/lesson/'+id)
  await el('#recall-task').filter({hasText:changes[id].task.replace('Саид,',learner+',')}).waitFor({state:'attached'})
}
const field=el('.codeArea textarea')
const hints=el('.recall-tips button')
const help=el('.recall-panel')
const finish=el('.recall .full')
try{
  await page.goto(base+'#/register')
  await page.fill('.student-welcome input',learner)
  await page.click('.student-welcome .primary')
  await el('.sp-hero').waitFor()
  let completed=0
  for(const id of chapters.flatMap(c=>c.ids).filter(id=>changes[id])){
    const ex=changes[id]
    if(id===3||id===4){
      await page.goto(base+'#/lesson/'+id)
      await el('.pilot-mode').click()
      for(let i=0;i<(id===3?8:9);i++)await el('.pilot-next').click()
    }
    await go(id)
    assert.equal(await field.inputValue(),'')
    assert.equal(await help.isVisible(),false)
    assert.equal(await finish.count(),0)
    assert.equal(await hints.count(),3)
    assert.ok(!(await el('.recall').innerText()).includes(ex.command))
    for(const [i,t] of [ex.hint,ex.more,ex.command].entries()){
      await hints.nth(i).click()
      assert.ok((await help.innerText()).includes(t))
      assert.equal(await field.inputValue(),'')
      assert.equal(await finish.count(),0)
    }
    await help.getByRole('button').click()
    await field.fill(id===12?'systemctl status nginx':'oops')
    await field.press('Enter')
    await el('.recall-retry').waitFor()
    assert.equal(await finish.count(),0)
    if(id===12)assert.match(await el('.recall-retry').innerText(),/автозапуск/)
    const answer=id===12?'systemctl is-enabled nginx.service':ex.command
    if(ex.insert){
      const [left,right]=answer.split(ex.insert)
      await field.fill(left.trimEnd())
      await el('.recall-insert').click()
      if(right)await field.pressSequentially(right)
      assert.equal(await field.inputValue(),answer)
    }else await field.fill(answer)
    await el('.execute').click()
    await finish.waitFor()
    assert.ok((await el('.recall-log pre').textContent()).includes(ex.output))
    assert.ok((await el('.recall-done').innerText()).includes(ex.success))
    if(id===3){
      await field.fill('ls')
      assert.equal(await finish.count(),0)
      await field.fill(answer)
      await field.press('Enter')
    }
    await finish.click()
    await el('.sp-reward').waitFor()
    completed++
  }
  console.log('Checked all three hints, retries, outputs, path insertion, completion in',completed,'lessons')
  await page.reload()
  await go(3)
  await field.fill('ls ./assets/')
  await field.press('Enter')
  await finish.click()
  await page.getByText('Разбор повторён!').waitFor()
  await page.goto(base+'#/courses')
  await el('.sp-group').first().waitFor()
  assert.match(await el('.sp-stat').first().innerText(),/29 из 49/)
  await page.setViewportSize({width:375,height:812})
  for(const id of Object.keys(changes)){
    await go(id)
    if(+id>4)await el('.mobileCode').click()
    await hints.nth(2).click()
    const size=await page.evaluate(()=>[document.documentElement.scrollWidth,...['.recall','.recall-panel','.recall-task'].map(s=>{const el=document.querySelector(s);return el.scrollWidth-el.clientWidth})])
    assert.ok(size[0]<=375&&size.slice(1).every(d=>d<=1),id+' overflow '+size)
    await field.fill(changes[id].command)
    await field.press('Enter')
    await finish.waitFor()
    assert.ok(await finish.isVisible())
  }
  assert.deepEqual(errors,[])
  console.log('Reload, repeat XP, 29 mobile checks OK')
}finally{await browser.close()}
