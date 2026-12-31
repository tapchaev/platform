// Separate profile. Exercise real controls, without touching the host clipboard or starting VMs.
import assert from 'node:assert/strict'
import {preview} from './preview.mjs'
import {openPracticeGuide} from './practice-guide.mjs'
import {works} from '../school/path.mjs'
import {changes,createChecker,matchesPractice} from '../school/recall.mjs'

const selfCheck=createChecker(changes)
const answers=new Map([
  [12,[['ls -la /srv/daymayr/']]],
  [19,[['grep -c "ERROR" data/raw/events.log','grep -c "WARNING" data/raw/events.log']]],
  [21,[['sudo nginx -t']]],
  [22,[['ip route show','ip route | grep default']]],
  [24,[['sudo ufw status verbose']]],
  [26,[['chmod +x ~/backup.sh']]],
  [29,[['~/istore/server_monitor.sh --help']]],
  [33,[['ps aux --sort=-%mem | head -n 6']]],
  [40,[['sudo lvs']]],
  [41,[['df -h /mnt/lvm_data']]],
  [44,[['sudo systemctl status asterisk'],['sudo systemctl status asterisk']]],
  [49,[['curl -I http://daymayr.test']]]
])
await preview(async({open:tab,url:base})=>{
  for(const width of [1360,320]){
    const page=await tab(width,820)
    const errors=[]
    await page.route('**/api/action',r=>{errors.push('Unexpected VM action');return r.abort()})
    await page.addInitScript(()=>{
      window.copies=[]
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copies.push(text)}})
    })
    for(const [n,groups] of answers){
      const id=works[n-1]
      await page.goto(base+'#/lesson/'+id+'?practice=1')
      await openPracticeGuide(page,id)
      const sheet=page.locator('.sp-practice[data-lesson="'+id+'"]').first()
      const questions=sheet.locator('.hw-question')
      await questions.first().waitFor()
      assert.equal(await questions.count(),groups.length)
      const lines=(await sheet.locator('.snippet code').allTextContents()).flatMap(s=>s.split('\n'))
      const accepted=line=>changes[id]?selfCheck(id,line).ok:matchesPractice(id,line,n===21?'nginx -t':'lvs')
      if(n===21||n===29){
        // A server-side config check is not a guest visit. Showing --help
        // is appropriate only for the trusted monitor from one's own lab.
        assert.ok(!accepted(groups[0][0]))
        assert.match(selfCheck(id,groups[0][0]).error,n===21?/гость/:/чужой код/)
        assert.ok(accepted(changes[id].command))
      }else if(n===49){
        // The homework requests HTTP headers. The self-check needs the actual HTTPS visit.
        assert.ok(!accepted(groups[0][0]))
        assert.match(selfCheck(id,groups[0][0]).error,/301|перенаправ/)
        assert.ok(accepted(changes[id].command))
      }else assert.ok(accepted(groups[0][0]),'Solution no longer passes '+n)
      assert.deepEqual(lines.filter(s=>accepted(s)||groups.flat().includes(s)),[],'Answer visible in '+n)
      if(n===19)assert.ok(lines.includes('grep -c "INFO" data/raw/events.log'))
      if(n===33)assert.ok(lines.includes('ps aux --sort=-%cpu | head -n 6'))
      if(n===44)assert.ok(lines.includes('sudo systemctl restart asterisk'))
      const progress=()=>page.evaluate(()=>localStorage.getItem('cyborg.linux.path.v1'))
      // Simply opening an assignment must not make it the current lesson.
      const before=await progress()
      for(const [i,commands] of groups.entries()){
        const q=questions.nth(i),response=q.locator('.hw-response')
        const button=name=>q.getByRole('button',{name,exact:true})
        const open=button('Покажи решение')
        const fits=()=>q.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth)
        assert.equal(await response.textContent(),'')
        assert.equal(await open.getAttribute('aria-expanded'),'false')
        const stages=[]
        for(const label of ['Намекни','Ещё подсказка']){
          await button(label).press('Enter')
          assert.equal(await button(label).getAttribute('aria-expanded'),'true')
          assert.equal(await button(label).getAttribute('aria-controls'),await response.getAttribute('id'))
          assert.equal(await sheet.locator('.hw-response .snippet').count(),0)
          const text=await response.innerText()
          assert.ok(text&&!commands.some(cmd=>text.includes(cmd)))
          stages.push(text)
          assert.ok(await fits(),'Hint overflow '+n)
        }
        assert.notEqual(stages[0],stages[1])
        await open.press('Enter')
        assert.deepEqual(await sheet.locator('.hw-response .snippet code').allTextContents(),commands)
        assert.ok(await fits(),'Solution overflow '+n)
        for(const [j,command] of commands.entries()){
          const copy=response.getByTitle('Скопировать команду').nth(j)
          await copy.click()
          assert.equal(await page.evaluate(()=>window.copies.at(-1)),command)
        }
        await page.keyboard.press('Escape')
        await open.waitFor()
        assert.ok(await open.evaluate(el=>el===document.activeElement))
        assert.equal(await response.textContent(),'')
        await open.press('Enter')
        await button('Скрыть решение').press('Enter')
        assert.equal(await response.textContent(),'')
      }
      assert.equal(await progress(),before,'Hints changed progress '+n)
      assert.equal(await sheet.locator('.sp-check input').count(),0)
      assert.equal(await page.locator('.sc-desk :is(input,textarea)').first().inputValue(),'')
      if(n===19){
        await questions.getByRole('button',{name:'Покажи решение'}).press('Enter')
        await page.locator('.vm-train').press('Enter')
        await sheet.waitFor({state:'hidden'})
        await page.locator('.vm-modes .vm-entry').press('Enter')
        await questions.getByRole('button',{name:'Скрыть решение'}).click()
        await questions.getByRole('button',{name:'Покажи решение'}).waitFor()
      }
    }
    assert.deepEqual(errors,[])
    await page.context().close()
    console.log(width,'· 12 lessons, 13 independent questions, 15 command copies, no auto-credit')
  }
})
