// Exercise the homework in fresh browser profiles. No lab actions or shell execution.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {openPracticeGuide} from './practice-guide.mjs'
import {chapters} from '../school/path.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const base=process.argv[2]||'http://127.0.0.1:58618/'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const rows=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const ids=chapters.flatMap(c=>c.ids).slice(2,5)
const browser=await chromium.launch({channel:'chrome'})
async function run(width,height){
  const mobile=width<=768
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  p.setDefaultTimeout(7500)
  const errors=[]
  p.on('pageerror',error=>errors.push(error.message))
  await p.clock.install()
  const name='Айша-Нур'
  const jump=async path=>p.goto(base+'#/'+path)
  const el=selector=>p.locator(selector).first()
  const press=async target=>mobile?target.tap():target.click()
  const homework=el('.sp-practice .hw')
  try{
    await jump('register?next=%2Fcourses')
    await p.fill('.student-welcome input',name)
    await press(el('.student-welcome .primary'))
    await el('.sp-group').waitFor()
    for(const id of ids){
      const row=rows[id]
      await jump('lesson/'+id)
      if(id===11){
        const chat=el('.thread')
        await el('.responses button').waitFor()
        let sent=0
        while(await p.locator('.responses button').count()){
          assert.ok(++sent<row.dialogue.length)
          await press(el('.responses button'))
          await p.clock.fastForward(1400)
          await el('.chat-typing').waitFor({state:'hidden'})
          if(sent===5){
            const saved=await chat.textContent()
            await p.reload()
            await el('.responses button').waitFor()
            assert.equal(await chat.textContent(),saved)
          }
        }
        await el('.finalProject').waitFor()
        // The reader adds one final acknowledgement after the learner's last reply.
        const rendered=p.locator('.thread .turn')
        assert.equal(await rendered.count(),row.dialogue.length+1)
        assert.ok((await rendered.last().textContent()).includes(row.dialogue.at(-1).farewell))
        assert.doesNotMatch(await chat.innerText(),/Саид,|`/)
        if(!mobile)await press(el('.screenToggle:visible'))
        await press(el('.reader-homework'))
      }else{
        await press(el('.fl-nav .vm-entry'))
      }
      await openPracticeGuide(p,id)
      await homework.waitFor()
      assert.equal(await p.locator('.vm-room:not([hidden])').count(),1)
      assert.ok((await el('.vm-brief>h2').boundingBox()).y<height/2,'Assignment heading in view '+id)
      await press(homework.locator('.hw-dialogue summary').first())
      const intro=await homework.locator('.hw-dialogue').innerText()
      assert.ok(intro.includes(name)&&intro.includes('Аслан')&&intro.includes('Амина'))
      assert.doesNotMatch(intro,/Саид,|`/)
      assert.match(await homework.locator('.hw-home').innerText(),/\/home\/student/)
      assert.ok((await homework.locator('.hw-home').innerText()).includes(row.homework.project))
      const tree=homework.locator('.hw-result pre')
      assert.equal(await tree.textContent(),row.homework.tree)
      assert.ok(await tree.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1),'clipped tree '+id)
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow')
      const expected=Array.from(row.brief.split('## Что прислать')[0].matchAll(/^bash\n(.+(?:\n.+)*)/gm),m=>m[1])
      if(id===11)expected[0]='id d.ivanov || sudo useradd -m -s /bin/bash d.ivanov\nsudo -iu d.ivanov'
      const blocks=homework.locator('.hw-steps .snippet code')
      assert.deepEqual(await blocks.allTextContents(),expected)
      if(id===4){
        assert.equal(await homework.locator('.sp-files select').count(),8)
        assert.equal(await homework.locator('.hw-hint').count(),4)
        for(const hint of await homework.locator('.hw-hint').all()){
          assert.equal(await hint.locator('code').isVisible(),false)
          await press(hint.locator('summary'))
          assert.ok(await hint.locator('code').isVisible())
        }
        assert.deepEqual(await homework.locator('.hw-extra .snippet code').allTextContents(),
          ['tar -czf /tmp/blog_backup.tar.gz /var/www/blog/','tar -tzf /tmp/blog_backup.tar.gz'])
      }
      assert.equal(await p.locator('.sp-practice .sp-check input').count(),0)
      await press(el('.vm-train'))
      await homework.waitFor({state:'hidden'})
      assert.equal(await homework.isVisible(),false)
      assert.ok(await el(id===11?'.thread':'.pilot-thread').isVisible())
      await jump('lesson/'+id+'?practice=1')
      await p.reload()
      await openPracticeGuide(p,id)
      await homework.waitFor()
      assert.equal(await p.locator('.vm-next').count(),0)
      assert.equal(await p.evaluate(id=>JSON.parse(localStorage.getItem('cyborg.linux.path.v1')).history.some(h=>h.id===id),id),false)
      assert.equal(await p.locator('dialog.vm-window[open]').count(),0)
    }
    assert.deepEqual(errors,[])
    console.log('Homework, lesson 5 transcript, keyboard examples and independent practice OK',width)
  }finally{await p.close()}
}
try{
  await run(1360,844)
  await run(320,640)
}finally{await browser.close()}
