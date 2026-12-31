// Use NET_PREVIEW_HTML=/absolute/path/to/index.html for an offline standalone
// build, or pass a local preview URL. The typed strings stay in the simulator.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {lessons,place} from '../school/net/lessons.mjs'
import {lessons as application} from '../school/app/lessons.mjs'
import {netTraining as training,run} from '../school/net/engine.mjs'

const snapshot=process.env.NET_PREVIEW_HTML
const base=new URL(snapshot?'http://127.0.0.1/':process.argv[2]||'http://127.0.0.1:58618/')
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname)&&/^https?:$/.test(base.protocol))
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:snapshot?['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']:[]})
const errors=[]
let p,field
async function fresh(width,height){
  if(p)await p.close()
  p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.route('**/*',r=>{
    const url=new URL(r.request().url())
    if(url.origin!==base.origin)return r.abort()
    if(!snapshot)return r.continue()
    return url.pathname==='/'&&r.request().isNavigationRequest()?
      r.fulfill({path:snapshot,contentType:'text/html; charset=utf-8'}):r.abort()
  })
  field=p.locator('#net-command')
}
const open=async hash=>{const url=new URL(base);url.hash=hash;await p.goto(url.href)}
// The common route keeper lands on the heading two animation frames after
// a hash change. Start keyboard input once that navigation has finished.
const landed=()=>p.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
})
const keyboard=async (locator,key='Enter')=>{await locator.focus();await p.keyboard.press(key)}
async function focus(loc){
  const actual=await loc.evaluate(el=>{
    const active=el.getRootNode().activeElement
    if(active===el)return null
    const s=el.closest('.nx')?.dataset
    return {element:active?.tagName,id:active?.id,button:active?.dataset?.test,lesson:s?.lesson,step:Number(s?.step)+1,actions:s?.actions}
  })
  assert.equal(actual,null,'ожидался фокус на '+loc+' · '+JSON.stringify(actual))
}
const width=async label=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'выход за край · '+label)
const type=async (el,cmd)=>{await el.fill(cmd);await el.press('Enter')}
const state=(lesson,s)=>p.locator('.sc.nx[data-lesson="'+lesson.id+'"][data-step="'+s.step+'"][data-actions="'+s.actions.length+'"][data-won="'+s.won+'"]')
async function inView(selector,label){
  const box=await p.locator(selector).boundingBox()
  assert(box&&box.height>0&&box.y>=0&&box.y+box.height<=p.viewportSize().height,
    label+' · за границей окна '+selector+' · '+JSON.stringify(box))
  return box
}
async function singleLine(locator,expected){
  const lines=await locator.evaluateAll(els=>els.map(el=>{
    const range=document.createRange()
    range.selectNodeContents(el)
    return [el.textContent,range.getClientRects().length,el.getBoundingClientRect().y]
  }))
  assert.deepEqual(lines.map(([text,n])=>[text,n]),expected.map(text=>[text,1]))
  return lines
}
async function compact(number,s){
  const label=number+'.'+(s.step+1)+' · '+s.actions.length
  const step=lessons[number-1].steps[s.step]
  if(training.beat(step,s)){
    await inView('#net-command',label)
    if(!step.recall&&!step.typo)await inView('.sc-guide .sc-cmd',label)
  }
  if(s.won){
    await inView('#net-heading',label)
    await inView('.nx .sc-go',label)
  }
  if(number===2&&s.step===1&&!s.actions.length){
    await focus(p.locator('#net-heading'))
    assert.equal(await p.locator('.nx-previous').innerText(),'Есть сигнал')
    const h=await inView('#net-heading',label),note=await inView('.nx-previous',label)
    assert(note.y>=h.y+h.height&&note.y-h.y-h.height<=16)
    console.log('Сигнал · y',note.y)
  }
  if(number===5&&s.step===9&&s.actions.length===1){
    const rows=await singleLine(p.locator('.nx-star .nx-row code'),['192.168.50.1','192.168.50.2','192.168.50.3'])
    assert.equal(new Set(rows.map(r=>r[2])).size,3)
    assert.match(await p.locator('.nx-star').innerText(),/br-sklad · DOWN/)
  }
  if(number===9&&s.step===1&&!s.actions.length){
    await singleLine(p.locator('.sc-guide .sc-cmd .nx-flag'),['-t','-A','-s','-o','-j'])
    assert.equal(await p.locator('.sc-guide .sc-cmd code').textContent(),lessons[8].steps[1].do[0].cmd)
  }
  if(number===10&&!s.step&&s.actions.length===1){
    await focus(field)
    assert.match(await p.locator('.sc-term label').innerText(),/@kassa/)
    await inView('.sc-guide .nx-note',label)
    assert.match(await p.locator('.sc-guide .nx-note').innerText(),/7777, 8080/)
    console.log('После ss · y',(await inView('#net-command',label)).y)
  }
  if(number===11&&s.step===3&&!s.actions.length){
    await inView('#net-heading',label)
    await inView('#net-command',label)
    await inView('.sc-term',label)
    const note=await inView('.nx-previous',label)
    assert.match(await p.locator('.nx-previous').innerText(),/12 байтов/)
    const bottom=await p.locator('.sc-term .sc-line:last-child pre').evaluate(el=>{
      const range=document.createRange(),text=el.firstChild
      range.setStart(text,text.textContent.lastIndexOf('length 12'))
      range.setEnd(text,text.length)
      const r=range.getBoundingClientRect(),t=el.closest('.sc-term').getBoundingClientRect()
      return r.top>=t.top&&r.bottom<=t.bottom?r.bottom:0
    })
    assert(bottom>note.y&&bottom<=p.viewportSize().height)
    console.log('12 байтов · пояснение y',note.y,'· конец вывода',bottom)
  }
}
async function course(){
  const small=p.viewportSize().width<=600
  let actions=0,steps=0
  for(const l of lessons){
    const number=place(l.id)
    await open('/net/'+l.id)
    let s=training.start(l),restored=false
    const wait=async()=>{
      await state(l,s).waitFor()
      assert.equal(await p.locator('#net-heading').innerText(),l.steps[s.step].title)
      assert.equal(await p.locator('.nx .sc-nav span').first().innerText(),'Сети · урок '+place(l.id)+' из 15')
      await width(number+'.'+(s.step+1)+' · '+s.actions.length)
      if(small)await compact(number,s)
    }
    await wait()
    await landed()
    await width(l.title)
    assert.equal(await p.locator('.sc.nx [id]').evaluateAll(els=>new Set(els.map(e=>e.id)).size===els.length),true)
    for(let n=0;n<100;n++){
      const step=l.steps[s.step],beat=training.beat(step,s)
      if(!s.actions.length)steps++
      if(s.won){
        const next=p.locator('.sc.nx .sc-go')
        await focus(next)
        await p.keyboard.press('Enter')
        if(step.final)break
        s=training.next(l,s)
      }else if(beat){
        if(!s.actions.length&&step.recall){
          assert.equal(await p.locator('.sc-term .sc-line').count(),0)
          await field.press('ArrowUp')
          assert.equal(await field.inputValue(),'')
          assert.equal(await p.locator('.sc-guide .sc-cmd').count(),0)
        }
        if(l.id===3&&step.final&&!s.actions.length){
          for(let i=1;i<=4;i++){
            await type(field,'ping -c 1 10.0.0.2')
            await p.locator('.sc-term .sc-line').nth(i-1).waitFor()
            assert.equal(await p.locator('.sc-guide .sc-cmd').count(),Number(i===4))
            if(i===2)assert.match(await p.locator('.sc-guide').innerText(),/ограничением числа запросов/)
          }
          await field.press('ArrowUp')
          assert.equal(await field.inputValue(),'ping -c 1 10.0.0.2')
        }
        const key=number+'.'+s.actions.length
        let cmd=beat.cmd
        if(small&&step.final){
          const miss={
            '4.1':'ip addr add 10.0.0.2/24 dev veth-sklad',
            '5.2':'ping -c 2 192.168.50.2',
            '6.1':'ip route add 10.0.1.0/24 via 10.0.2.254',
            '9.1':'iptables -t nat -A POSTROUTING -s 10.0.1.0/24 -o vr-site -j MASQUERADE',
            '10.1':'iptables -D INPUT 1',
            '11.1':'tcpdump -r web.pcap',
            '13.1':'dig shop.lab +short',
            '14.2':'curl -i "http://10.0.2.1:8080/orders/"'
          }[key]
          if(miss){
            await type(field,miss)
            await p.locator('.sc-term p[role=status]:not(:empty)').waitFor()
            await state(l,s).waitFor()
            await inView('#net-command',key+' · после ошибки')
          }
          cmd={
            '3.0':'ping -c 5 10.0.0.3',
            '4.0':'ip link set veth-sklad up',
            '5.0':'bridge link',
            '6.1':'ip route add 10.0.1.0/24 via 10.0.2.253',
            '10.1':'iptables -D INPUT -p tcp -m tcp --dport 8080 -j DROP',
            '11.1':'tcpdump -A -r web.pcap',
            '13.0':'ss -lntp',
            '13.1':'dig shop.lab',
            '14.2':'curl -i "http://10.0.2.1:8080/orders"'
          }[key]||cmd
        }
        if(number===9&&step.final&&s.actions.length===2){
          assert.match(await p.locator('.sc-term label').innerText(),/@main/)
          const rule=p.locator('.sc-line:last-child b')
          assert.equal(await rule.textContent(),step.do[1].cmd)
          await singleLine(rule.locator('.nx-flag'),['-t','-A','-s','-o','-j'])
          await field.press('ArrowUp')
          assert.equal(await field.inputValue(),step.do[1].cmd)
          await field.press('ArrowDown')
          assert.equal(await field.inputValue(),'')
          await type(field,'tcpdump -c 1 -tnr before.pcap')
          await state(l,s).waitFor()
          assert.match(await p.locator('.sc-line:last-child pre').innerText(),/^IP 10\.0\.1\.1\.38182 > 10\.0\.2\.1\.5555:/)
          assert.match(await p.locator('.nx-note').innerText(),/before\.pcap.*первая касса/)
          assert.equal(await p.locator('#net-prompt,.nx .sc-go').count(),0)
        }
        await type(field,cmd)
        s=run(l,s,cmd)
        assert(!s.error,cmd+' · '+s.error)
        actions++
        if(s.won&&!step.final){
          // A run of commands continues directly, while recorded observations
          // can be read before the next exercise clears history.
          const following=training.next(l,s)
          await state(l,s).or(state(l,following)).waitFor()
          if(await state(l,following).count())s=following
        }
      }else{
        const task=training.task(l,s)
        let answer=task.answer==='*'?(task.answers?.[0]??task.options[0][0]):task.answer
        if(number===7&&s.step===0)answer=['8','3'][s.actions.length]
        if(number===7&&s.step===1&&!s.actions.length){
          assert.deepEqual(task.answers,['3','8'])
          await keyboard(p.locator('.nx-board [data-move="1"]'))
          const error=p.locator('.nx-board .nx-error')
          await error.waitFor()
          assert.match(await error.innerText(),/уже получена/)
          assert.equal(await p.locator('.nx .sc-go').count(),0)
          await wait()
        }
        if(small&&step.final){
          const wrong={'1.0':'site','2.0':'dns','3.2':'10.0.0.2','7.1':'7237','8.2':'inside','9.3':'10.0.3.1',
            '11.2':'both','12.1':'0','13.4':'dns','14.3':'16','15.4':'ping'}[number+'.'+s.actions.length]
          if(wrong){
            if(task.input)await type(p.locator('#net-ack'),wrong)
            else await keyboard(p.locator('.nx-board [data-move="'+wrong+'"]'))
            await p.locator('.nx-board .nx-error').waitFor()
            await state(l,s).waitFor()
            assert.equal(await p.locator('.nx .sc-go').count(),0)
          }
        }
        if(task.input)await type(p.locator('#net-ack'),answer)
        else await keyboard(p.locator('.nx-board [data-move="'+answer+'"]'),n%2?'Space':'Enter')
        s=training.move(l,s,answer)
        actions++
        if(s.won&&step.level&&step.level<7)s=training.next(l,s)
      }
      await wait()
      if(small&&beat&&training.beat(l.steps[s.step],s)){
        await focus(field)
        await inView('#net-command',number+'.'+(s.step+1)+' · '+s.actions.length)
      }
      if(step.final&&number===14&&s.actions.length===3){
        const response=await p.locator('.sc-line:last-child pre').innerText()
        assert.match(response,/HTTP\/1\.1 200 OK[\s\S]*Заказы: 17/)
      }
      if(step.final&&s.actions.length&&!restored){
        await p.reload()
        await wait()
        await landed()
        await width(l.title+' · финал')
        restored=true
      }
    }
    assert(restored)
    await p.locator('.nx-end .nt-done').waitFor()
    assert(await p.evaluate(id=>!!JSON.parse(localStorage.getItem('cyborg.linux.net.v1')).done[id],l.id))
    console.log('Сети',place(l.id),'· ID',l.id,'·',l.title)
  }
  assert.equal(steps,lessons.reduce((sum,l)=>sum+l.steps.length,0))
  console.log(p.viewportSize(),'· шагов',steps,'· действий',actions)
}
async function checks(){
  await open('networks/2')
  const lab=p.locator('#netlab'),inspect=id=>lab.locator('#inspect [data-test="'+id+'"]')
  await keyboard(lab.locator('#task [data-test=client]'))
  await focus(inspect('client'))
  await p.keyboard.press('Enter')
  await focus(inspect('client'))
  await p.keyboard.press('Tab')
  await focus(inspect('address'))
  await p.keyboard.press('Space')
  await focus(inspect('address'))
  await p.keyboard.press('Tab')
  await focus(inspect('hosts'))
  await keyboard(lab.locator('[data-host=new]'))
  await keyboard(inspect('ports'))
  await focus(inspect('ports'))
  await keyboard(lab.locator('#diagnose'))
  await lab.locator('#reason').selectOption('port')
  await lab.locator('#setting').selectOption('443')
  for(const key of ['client','ports'])await lab.locator('#proof input[value="'+key+'"]').check()
  await keyboard(lab.locator('#apply'))
  await keyboard(lab.locator('#task [data-test=client]'))
  await lab.locator('dialog[open][data-mode=report]').waitFor()
  await focus(lab.locator('dialog #close'))
  await p.keyboard.press('Escape')
  console.log('Схема · эквивалентная проверка, Tab, фокус диалога')
}
try{
  await fresh(1440,900)
  await course()
  await open('/app/1')
  await p.getByRole('heading',{name:application[0].title}).first().waitFor()
  assert.equal(await p.locator('.nx[data-lesson]').count(),0)
  for(const [w,h] of [[375,812],[320,640]]){
    await fresh(w,h)
    await course()
  }
  for(const w of [1024,390,320]){
    await p.setViewportSize({width:w,height:820})
    for(const id of [1,2,3,5,7,8,9,12,15]){
      await open('/net/'+id)
      await p.locator('.nx[data-lesson="'+id+'"]').waitFor()
      await landed()
      await width(id+' · '+w)
    }
  }
  await p.setViewportSize({width:1440,height:900})
  await checks()
  assert.deepEqual(errors,[])
}finally{await browser.close()}
