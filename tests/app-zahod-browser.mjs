// Один чистый профиль. Только локальный preview и ввод в формы тренажёров.
import assert from 'node:assert/strict'
import {preview,type,fit} from './preview.mjs'
import {lessons} from '../school/app/lessons.mjs'
import {appCards} from '../school/app/cards.mjs'

const plain=text=>text.replaceAll('`','')
const frames=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const press=locator=>locator.press('Enter')
const stored=(p,key)=>p.evaluate(key=>JSON.parse(localStorage.getItem('cyborg.linux.'+key)),key)

async function shortLessons(p,url){
  const root=p.locator('#zahod'),goal=root.locator('#goal'),field=root.locator('.term input')
  const last=root.locator('.out .line').last(),finish=root.locator('.fin')
  async function open(id){
    await p.goto(url+'#'+id)
    await root.locator('.play[data-entry="'+id+'"]').waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await fit(p)
  }
  async function send(line,title){
    await field.fill(line)
    await press(field)
    if(title)assert.match(await goal.innerText(),title,line)
  }
  async function visible(){
    // Снимаем координаты до следующего fill, который сам прокрутил бы поле.
    await frames(p)
    const box=await field.evaluate(input=>{
      const root=input.getRootNode(),rect=input.getBoundingClientRect()
      return {focus:root.activeElement===input,top:rect.top,bottom:rect.bottom,height:innerHeight,
        goal:root.querySelector('#goal').getBoundingClientRect().top}
    })
    assert.ok(box.focus&&box.goal>=0&&box.top>box.goal&&box.bottom<=box.height,
      (await goal.innerText())+' '+JSON.stringify(box))
    await fit(p)
  }
  async function recall(){
    assert.equal(await root.locator('.say .sample').count(),0)
    await field.press('ArrowUp')
    assert.equal(await field.inputValue(),'')
  }
  async function done(title){
    await finish.waitFor()
    assert.match(await finish.locator('h2').innerText(),title)
    assert.ok(await field.isHidden())
    await fit(p)
    console.log(await finish.locator('h2').innerText())
  }
  await p.goto(url)
  await type(p,'mv IMG_202608* 08','#start-cmd')
  assert.ok(await p.locator('#start-cmd').isVisible())
  assert.match(await p.locator('.start-task').innerText(),/июль/)
  await open('foto')
  await send('ls',/июля/);await visible()
  await send('mkdir 2026-07',/только июль/);await visible()
  await send('mv IMG_2026071* 2026-07',/только июль/)
  assert.match(await last.innerText(),/16 из 41/)
  await send('mv IMG_202607* 2026-07',/август сам/);await visible();await recall()
  const narrow=p.viewportSize()
  await p.setViewportSize({width:1366,height:768})
  await frames(p)
  assert.ok(await root.locator('.bed i').evaluateAll(tiles=>{
    const boxes=tiles.map(t=>t.getBoundingClientRect())
    return boxes.length===312&&!boxes.some((a,i)=>boxes.some((b,j)=>j<i&&
      a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
  }),'Плитки июля пересеклись с неразобранными файлами')
  await p.setViewportSize(narrow)
  await send('mkdir 2026-08',/снимки августа/);await visible()
  await send('mv IMG_202608??_????.jpg 2026-08/',/Прочитай скрипт/)
  assert.match(await last.innerText(),/38 снимков/)
  await send('cat razbor.sh',/остальные снимки/);await visible()
  await send('bash razbor.sh',/новые фото/)
  await send('2')
  await goal.filter({hasText:'Проверь декабрь'}).waitFor()
  await send('ls 2026-12')
  await done(/326 снимков/)

  await open('sait')
  await send('Новая коллекция',/Найди страницу/)
  await send('ls',/посетители/)
  await send('cat index.html',/Включи сайт/);await visible()
  await send('sudo systemctl start nginx',/Добавь строку/);await visible()
  assert.match(await root.locator('.say').innerText(),/>>.*кавычк/)
  await send('echo Только текст > index.html',/Верни заголовок/)
  await send('cp ~/index.html.bak index.html',/Добавь строку/)
  await send('echo Открыты до 22 >> index.html',/Сверь афишу/);await visible()
  assert.match(await root.locator('.site').innerText(),/Новая коллекция[\s\S]*Открыты до 22/)
  await send('cat index.html',/нет ответа/);await visible();await recall()
  await send('sudo systemctl restart nginx.service')
  await done(/Открой афишу/)
  const link=await finish.locator('a[href^="#s/"]').getAttribute('href')
  assert.match(link,/^#s\/[\w-]+$/)
  await p.goto(url+link)
  assert.match(await root.locator('.phone .site').innerText(),/Новая коллекция[\s\S]*Открыты до 22/)

  await open('avariya')
  for(const cmd of ['systemctl --failed','journalctl -u mysql','df -h','du -ah /var',
    'sudo truncate -s 0 /var/log/shop/debug.log','df -h','sudo systemctl restart mysql',
    'cat /srv/shop/config.env','sudo nano /srv/shop/config.env','LOG_LEVEL=info','sudo systemctl restart shop']){
    await send(cmd);await visible()
  }
  await recall()
  assert.match(await root.locator('.say').innerText(),/POST.*201 Created/)
  await send('curl localhost/order',/Проверь заказ/)
  assert.match(await last.innerText(),/405/)
  await send('curl -XPOST 127.0.0.1/order')
  await done(/Пробный заказ принят/)
  await press(finish.locator('[data-retry]'))
  for(const tool of ['du -sh','df -h']){
    await send(tool+' /var/log/shop/debug.log',/диск полон/)
    assert.match(await last.innerText(),/No such file/)
  }
  await send('sudo lsof +L1',/Освободи удалённый/)
  assert.match(await last.innerText(),/deleted/)
  await send('sudo systemctl restart shop',/Место действительно/)
  await send('df -h',/Верни базу/)
  assert.match(await last.innerText(),/31G/)

  await open('sluzhba')
  await send('node app.js',/без терминала/)
  await send('1',/Кто поднимет/)
  await send('always',/Передай приложение/);await visible()
  await send('sudo systemctl enable app',/процесс стоит/)
  await send('sudo systemctl start app',/Останови один процесс/)
  await send('sudo systemctl kill -s KILL app')
  await goal.filter({hasText:'Проверь серию'}).waitFor()
  await send('3')
  await goal.filter({hasText:'Пятый сбой'}).waitFor({timeout:8000})
  await send('нет')
  await goal.filter({hasText:'Лимит исчерпан'}).waitFor()
  await send('sudo systemctl reset-failed app',/верни страницу/);await recall()
  await send('sudo systemctl start app',/автозагрузка/)
  await send('1')
  await goal.filter({hasText:'Проверь запуск'}).waitFor()
  await recall()
  const pid=await root.locator('.store b').innerText()
  await send('systemctl is-enabled app',/Проверь запуск/)
  await send('systemctl is-active app',/Проверь запуск/)
  await send('ps',/Проверь запуск/)
  assert.doesNotMatch(await last.innerText(),/node app\.js/)
  await send('ps aux')
  await done(/после загрузки/)
  assert.ok((await finish.innerText()).includes('Main PID: '+pid))
  await checkDeveloperRoute(p,url)
  await press(finish.locator('a[href="#/dev"]'))
  await p.locator('#root .dv-own h2').waitFor()
  await frames(p)
  const heading=await p.locator('#root .dv-own h2').boundingBox()
  assert.ok(heading.y>=50&&heading.y+heading.height<740,JSON.stringify(heading))
  assert.equal(await p.locator('#root .dv-own a[href^="#/app/"]').count(),3)
}

async function checkDeveloperRoute(p,url){
  await press(p.locator('#zahod .fin a[href="#/dev?from=sluzhba"]'))
  const top=p.locator('#root .tr-dev .tr-top')
  await top.locator('h1').waitFor()
  await frames(p)
  assert.match(await top.innerText(),/Linux для разработчика/)
  const title=await top.locator('h1').boundingBox()
  const header=await p.locator('#root .tr-head').boundingBox()
  assert.ok(title.y>=(header?.height||0)-1&&title.y+title.height<p.viewportSize().height,JSON.stringify({title,header}))
  const route=await p.locator('.dv-parts a.sp-row').evaluateAll(rows=>rows.map(a=>a.hash))
  assert.equal(new Set(route).size,18)
  assert.equal(await top.locator('.tr-go').getAttribute('href'),route[0])
  await fit(p)
  await press(p.locator('.dv-parts a.sp-row').first())
  await p.locator('.sc[data-lesson="29"]').waitFor()
  assert.equal((await stored(p,'path.v1')).route,'dev')
  assert.match(await p.locator('.sc-nav').innerText(),/1 из 18/)
  await p.goto(url+'#sluzhba')
  await p.locator('#zahod .fin').waitFor()
}

// Проверяем именно видимую часть многострочного ответа, включая переносы.
async function readable(p,words){
  const clipped=await p.locator('.nx-app .sc-line:last-child pre').evaluate((pre,words)=>{
    const pane=pre.closest('.sc-term').getBoundingClientRect()
    return words.filter(text=>{
      const start=pre.textContent.indexOf(text)
      if(start<0)return true
      const selection=document.createRange()
      selection.setStart(pre.firstChild,start)
      selection.setEnd(pre.firstChild,start+text.length)
      const rect=selection.getBoundingClientRect()
      return rect.top<pane.top||rect.bottom>pane.bottom||rect.left<pane.left||rect.right>pane.right
    })
  },words)
  assert.deepEqual(clipped,[],p.url()+' · важная строка за границей терминала')
}

async function cards(p,id){
  const round=p.locator('.nx-end .qz'),expected=appCards.filter(c=>c.app===id)
  // В первый раз ошибаемся. Этот вопрос должен вернуться после следующего урока.
  if(id===2)expected.push(appCards[1])
  for(const card of expected){
    const current=round.locator('.qz-card')
    assert.equal(await current.getAttribute('data-question'),card.id)
    const buttons=current.locator('.qz-options button')
    const choices=await buttons.allInnerTexts(),wrong=id===1&&card.id==='app-1-2'
    assert.deepEqual([...choices].sort(),card.options.map(plain).sort())
    await press(buttons.nth(choices.indexOf(plain(card.options[Number(wrong)]))))
    assert.equal(await current.locator('[data-is=yes] span').innerText(),plain(card.options[0]))
    assert.ok((await current.locator('.qz-why').innerText()).includes(plain(card.why)))
    assert.equal((await stored(p,'review.v1.'+card.id)).stage,wrong?0:1)
    await fit(p)
    await press(current.locator('.qz-act button'))
  }
  await round.locator('.qz-end').waitFor()
}

async function application(p,url,lesson){
  const {id,steps}=lesson
  await p.goto(url+'#/app/'+id)
  const screen=p.locator('#root .nx-app'),field=screen.locator('#app-command')
  const guide=screen.locator('.sc-guide'),sample=guide.locator('.sc-cmd')
  const state=won=>screen.locator('.sc-go').count().then(n=>assert.equal(n,Number(won),lesson.title))
  const send=async line=>type(p,line,'#app-command')
  const output=()=>screen.locator('.sc-line').last().locator('pre').innerText()
  await screen.waitFor()
  await frames(p)
  for(const [index,t] of steps.entries()){
    const which=id+'.'+(index+1)
    assert.equal(await screen.getAttribute('data-step'),String(index),which)
    assert.equal(await guide.locator('h2').innerText(),t.title,which)
    await fit(p)
    await state(false)
    if(t.do){
      if(t.recall){
        assert.equal(await screen.locator('.sc-line').count(),0,which)
        assert.equal(await sample.count(),0,which)
        await field.press('ArrowUp')
        assert.equal(await field.inputValue(),'',which)
      }
      for(const [i,beat] of t.do.entries()){
        const goal=await guide.locator('[aria-live] > p').first().innerText()
        assert.equal(goal,plain(beat.goal),which)
        if(which==='1.11')assert.doesNotMatch(goal,/sed|daemon-reload|restart|curl/)
        let line=beat.cmd
        if(which==='1.6'&&i===3)await send('curl localhost:8000/pay')
        if(which==='1.7'&&i===0){
          for(const again of [false,true]){
            if(again)await p.reload()
            await send('journalctl -u orders -n1')
            assert.match(await output(),/GET \/pay HTTP\/1\.1/)
            await state(false)
          }
        }
        if(which==='1.6'&&i===1){
          await send('systemctl enable orders');await state(false)
          assert.equal(await sample.innerText(),'systemctl start orders')
          line='systemctl start orders.service'
        }
        if(which==='1.11'&&i===0){
          const wrong="sed -i 's|/opt/order|/opt/other|' /etc/systemd/system/orders.service"
          await send(wrong);await state(false)
          await field.fill('черновик')
          await field.press('ArrowUp');assert.equal(await field.inputValue(),wrong)
          await field.press('ArrowDown');assert.equal(await field.inputValue(),'черновик')
          for(const name of ['Подсказка','Показать команду']){
            await press(guide.getByRole('button',{name}))
            await frames(p)
            assert.ok(await field.evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().bottom<=innerHeight))
          }
          line="sed -i 's|/opt/order|/opt/orders|' /etc/systemd/system/orders.service"
        }
        if(which==='2.3'&&i===1){
          await send('grep -n PAY_KEY /opt/orders/app.py')
          assert.match(await output(),/5:PAY_KEY = os.environ.get\("PAY_KEY"\)/)
        }
        if(which==='2.3'&&i===2){
          const diagram=screen.locator('.nt-scheme')
          assert.match(await diagram.getAttribute('aria-label'),/Служба orders порт 8000.*Временный процесс порт 9000/)
          assert.match(await diagram.innerText(),/8000[\s\S]*9000/)
          await send('curl localhost:8000')
          assert.match(await output(),/Заказы принимаем/)
          await state(false)
        }
        if(which==='2.10'&&i===1)line='systemctl start orders.service'
        if(which==='2.10'&&i===2){
          for(const path of ['/pay/','']){
            await send('curl localhost:8000'+path)
            assert.match(await output(),/Заказы принимаем/)
            await state(false)
          }
        }
        if(which==='3.6'&&i===0){
          await send('curl localhost:8000/pay')
          await send(line)
          assert.match(await output(),/GET \/pay HTTP\/1\.1/)
          await state(false)
          await p.reload()
          await field.waitFor()
          await state(false)
          await send('curl http://shop.lab')
        }
        if(which==='3.12'&&i===0)line="sed -i 's/PORT=8001/PORT=8000/' /etc/orders.env"
        if(which==='3.12'&&i===1){
          const app=screen.locator('[data-node=app] small')
          assert.match(await app.innerText(),/8001.*8000/)
          await send('systemctl stop orders')
          assert.match(await app.innerText(),/остановлено/)
          await send('curl http://shop.lab')
          assert.match(await output(),/502/)
          await state(false)
          line='systemctl start orders'
        }
        if(which==='3.12'&&i===2)assert.match(await screen.locator('[data-node=app] small').innerText(),/8000.*8000/)
        if(which==='3.12'&&i===3){
          await send('systemctl is-enabled orders')
          assert.equal(await output(),'enabled')
          await state(false)
          assert.match(await guide.innerText(),/Осталось проверить nginx/)
          line='systemctl is-enabled nginx'
        }
        await send(line)
        await state(i===t.do.length-1)
      }
      if(which==='1.9')await readable(p,["can't open file",'/opt/order/app.py'])
      if(which==='3.1'||which==='3.10')await readable(p,['State','Local Address:Port','127.0.0.1:'+(index?8001:8000),'python3'])
    }else if(t.pick){
      const answers=guide.locator('[role=group] button')
      await press(answers.nth((t.right+1)%t.pick.length))
      await state(false)
      await press(answers.nth(t.right))
    }else if(t.play==='sort'){
      const {items,bins}=t.with,buttons=screen.locator('.ns-bins button')
      const select=item=>press(buttons.nth(bins.findIndex(([id])=>id===item[1])))
      await press(buttons.nth(bins.findIndex(([id])=>id!==items[0][1])))
      for(const item of [...items.slice(1),items[0]]){
        assert.equal(await screen.locator('.ns-card b').innerText(),item[0])
        await select(item)
      }
    }else{
      assert.equal(t.play,'order')
      for(const [,label] of t.with.lines){
        await press(screen.locator('.ns-choices button').filter({hasText:label}).first())
      }
    }
    await state(true)
    assert.equal(await screen.locator('.sc-go').evaluate(b=>b===document.activeElement),true,which)
    if(!t.do){
      await p.reload()
      await screen.waitFor()
      await state(true)
      assert.equal(await screen.getAttribute('data-step'),String(index),which)
      await fit(p)
    }
    await press(screen.locator('.sc-go'))
  }
  await p.locator('.nx-end').waitFor()
  assert.ok((await stored(p,'app.v1')).done[id])
  await cards(p,id)
  console.log(lesson.title+' · '+steps.length+' шагов, зачёт и карточки')
}

await preview(async({open,url})=>{
  const p=await open(360,740,{hasTouch:true})
  try{
    await shortLessons(p,url)
    for(const lesson of lessons)await application(p,url,lesson)
    const progress=await stored(p,'app.v1')
    assert.deepEqual(Object.keys(progress.done),['1','2','3'])
    assert.deepEqual(progress.steps,{})
    await p.setViewportSize({width:1366,height:768})
    await p.goto(url+'#sluzhba')
    await checkDeveloperRoute(p,url)
    await press(p.locator('#zahod .fin a[href="#/dev"]'))
    await p.locator('#root .dv-own h2').waitFor()
    await frames(p)
    const box=await p.locator('#root .dv-own h2').boundingBox()
    assert.ok(box.y>=50&&box.y+box.height<768,JSON.stringify(box))
    assert.equal(await p.locator('#root .dv-own li.done').count(),3)
    await fit(p)
  }finally{await p.context().close()}
})
