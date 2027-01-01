// Hashes are routes or anchors in open shadow roots. HTML_CodeSniffer
// cannot follow them. Visit the actual targets rather than suppress that rule.
import assert from 'node:assert/strict'
import {preview,fit,fitLabels,ids,tabThroughLinks} from './preview.mjs'
import {chapters} from '../school/path.mjs'
const name='Ш'.repeat(32)
const hrefs=els=>els.evaluateAll(nodes=>nodes.map(el=>el.hash).filter(Boolean))
const pages=[
  ['','#school h1'],['map','#nodes button'],['/courses','.co-courses'],
  ['/lesson/1','#fl-in'],['/lesson/3','.sc[data-lesson="3"] #sc-in'],
  ['/lesson/3?lab=1','.vm-room:visible .sp-practice[data-lesson="3"]'],
  ['/lesson/4?lab=1','.vm-room:visible .sp-practice[data-lesson="4"]'],
  ['/lesson/49','.sc[data-lesson="49"] #sc-in'],
  ['/profile','.co-profile'],['/lab','.srv-head'],['/review','#root h1']
]
await preview(async({open,url})=>{
  const p=await open(1366,800),routes=new Set()
  const visit=async(hash,selector)=>{
    await p.goto(url+hash)
    await p.locator(selector).first().waitFor()
    if(hash)assert.equal(new URL(p.url()).hash,hash)
    assert.equal(await p.locator('.co-missing:visible').count(),0,hash)
    await fit(p)
  }
  for(const [route,selector] of pages){
    await visit(route?'#'+route:'',selector)
    for(const hash of await hrefs(p.locator('#root a[href^="#"]')))routes.add(hash)
  }
  for(const id of ids.slice(2))assert.ok(routes.has('#/lab?lesson='+id),'Ссылка на сервер '+id)
  // Only the first and last chapters are linked from the initial pages.
  // Check server actions in the other chapters as well.
  for(const chapter of chapters)routes.add('#/courses/'+chapter.id)
  const labelled=new Set()
  const fixed={
    '#map':'#nodes button','#start':'#school h1','#/':'.tr-learn','#/dev':'#root h1',
    '#/lab':'.srv-head','#/courses':'.co-courses','#/net':'#root h1',
    '#/project':'.tr-inside','#/profile':'.co-profile','#/review':'#root h1'
  }
  for(const hash of routes){
    const ref=new URL(url+hash),[path,query]=ref.hash.slice(1).split('?')
    const params=new URLSearchParams(query)
    if(path==='/lab'&&params.has('lesson')){
      const id=Number(params.get('lesson')),n=ids.indexOf(id)+1
      await visit(hash,'.srv-for a[href="#/lesson/'+id+'?lab=1"]')
      assert.ok((await p.locator('.srv-for').first().innerText()).includes('урока '+n+'.'),hash)
    }else if(path==='/courses'&&params.has('kind')){
      await visit(hash,'.co-kind select')
      assert.equal(await p.locator('.co-kind select').inputValue(),params.get('kind'))
    }else if(/^\/courses\/\d+$/.test(path)){
      const c=chapters[Number(path.split('/').pop())-1]
      await visit(hash,'.co-chapter')
      assert.equal(await p.locator('.co-chapter h1').innerText(),c.title)
      const labels=await p.locator('.co-marks a').evaluateAll(as=>as.map(a=>[Number(a.closest('.co-line').dataset.id),a.getAttribute('aria-label')]))
      for(const [id,label] of labels){
        assert.ok(label.startsWith('Сервер. Урок '+(ids.indexOf(id)+1)+'. '),label)
        labelled.add(id)
      }
    }else if(/^\/lesson\/\d+$/.test(path)){
      const id=Number(path.split('/').pop())
      await visit(hash,'.sc[data-lesson="'+id+'"]')
    }else if(/^\/net\/\d+$/.test(path))await visit(hash,'.sc.nx')
    else if(['#foto','#sait','#avariya','#sluzhba'].includes(hash))await visit(hash,'#zahod .play')
    else{
      assert.ok(fixed[hash],'Неизвестный переход '+hash)
      await visit(hash,fixed[hash])
    }
  }
  assert.deepEqual(labelled,new Set(ids.slice(2)))
  console.log(routes.size,'назначений ссылок, все 47 серверных карточек ведут в нужный урок')
  await p.context().close()

  for(const w of [1366,640,320]){
    const tab=await open(w,800)
    await tab.goto(url+'#/register')
    await tab.locator('input[name=name]').fill(name)
    await tab.getByRole('button',{name:'Познакомиться'}).press('Enter')
    await tab.locator('.student-welcome').waitFor({state:'hidden'})
    await tab.goto(url+'#/profile')
    await tab.locator('.co-profile').waitFor()
    const root=tab.locator('#root'),me=root.locator('.tr-me'),logo=root.locator('.tr-logo')
    const checkProfile=async()=>{
      const count=await me.locator('.tr-who small').textContent()
      assert.ok((await me.getAttribute('aria-label')).startsWith(name+', '+count))
      assert.equal(await me.locator('.tr-ava').getAttribute('data-initial'),name[0])
    }
    await checkProfile()
    assert.ok((await logo.getAttribute('aria-label')).includes('CyberObarg'))
    const bar='#root .tr-head a,#root .tr-tabs a'
    await fitLabels(tab,bar)
    await fitLabels(tab,'.cb-line summary,.cb-set div.cb-line>a')
    if(w>1000)assert.equal(await me.locator('.tr-who b').innerText(),name)
    await logo.focus()
    const headers=['#/profile','#/','#/courses','#/lab','#/project']
    const visited=[]
    for(let i=0;i<9;i++){
      // The WebKit test bundle on Mac skips links with plain Tab. Option+Tab
      // asks it to traverse all controls without changing the user's settings.
      await tab.keyboard.press(tabThroughLinks)
      const active=await tab.evaluate(()=>{
        const el=document.activeElement,box=el.getBoundingClientRect(),css=getComputedStyle(el)
        return {hash:el.hash,nav:!!el.closest('.tr-head,.tr-tabs'),x:box.x,w:box.width,h:box.height,
          shown:css.visibility!=='hidden'&&Number(css.opacity)>0&&box.right>0&&box.left<innerWidth}
      })
      if(!active.nav)break
      assert.ok(active.shown&&active.w>=24&&active.h>=24,w+' '+JSON.stringify(active))
      if(headers.includes(active.hash))visited.push(active.hash)
    }
    assert.deepEqual(visited,w<700?headers:[...headers.slice(1),headers[0]])
    await fit(tab)
    const file=tab.locator('.tr-move input[type=file]')
    if(await file.count()){
      await file.focus()
      assert.ok(await file.evaluate(el=>parseFloat(getComputedStyle(el.closest('label')).outlineWidth)>0))
    }
    for(const route of ['/courses/7','/lesson/49','/lab?lesson=49']){
      await tab.goto(url+'#'+route)
      await tab.locator(route.startsWith('/courses')?'.co-chapter':route.startsWith('/lab')?'.srv-for':'#sc-in').first().waitFor()
      await fit(tab)
      if(route==='/lesson/49')assert.ok(await root.locator('.sc-nav a').first().isVisible())
      else{
        await checkProfile()
        await fitLabels(tab,bar)
      }
    }
    await tab.goto(url+'#/profile')
    await tab.locator('.co-profile').waitFor()
    // Text-only magnification where navigation captions are most constrained.
    await tab.locator('.tr-tabs a').evaluateAll(nodes=>{
      for(const el of nodes)el.style.setProperty('font-size',2*parseFloat(getComputedStyle(el).fontSize)+'px','important')
    })
    await fitLabels(tab,bar)
    await fit(tab)
    const tabs=tab.locator('#root .tr-tabs')
    if(await tabs.isVisible()){
      await tab.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.co-profile')).paddingBottom)>=
        document.querySelector('#root .tr-tabs').offsetHeight)
      await tab.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
      const last=tab.locator('.co-profile .cb-line summary').last()
      await tab.waitForFunction(()=>Math.abs(window.scrollY+innerHeight-document.documentElement.scrollHeight)<2)
      const bottom=await last.evaluate(el=>el.getBoundingClientRect().bottom)
      assert.ok(bottom<=(await tabs.boundingBox()).y,w+' · последняя настройка за навигацией')
    }
    await tab.goto(url+'#/shop')
    await tab.locator('.dm-nav').waitFor()
    for(const [name,title] of [['Мои заказы','Мои заказы'],['Корзина 0','Корзина']]){
      const button=tab.locator('.dm-icons').getByRole('button',{name,exact:true})
      const box=await button.boundingBox()
      assert.ok(box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w)
      await button.press('Enter')
      const panel=tab.getByRole('dialog',{name:title,exact:true})
      await panel.waitFor()
      await tab.keyboard.press('Escape')
      await panel.waitFor({state:'hidden'})
      assert.ok(await button.evaluate(el=>document.activeElement===el))
    }
    await fit(tab)
    console.log(w,'· 32 буквы в имени, возврат, клавиатура, увеличенные подписи, заказы и корзина')
    await tab.context().close()
  }
  // The effective CSS viewport of a 1280 × 960 window at 200% and 400%.
  // Rendering density changes with it. No OS, browser or device settings change.
  for(const zoom of [2,4]){
    const tab=await open(1280/zoom,960/zoom,{deviceScaleFactor:zoom})
    await tab.addInitScript(({ids,name})=>{
      localStorage.setItem('cyborg.linux.path.v1',JSON.stringify({history:ids.map((id,i)=>({id,time:1000+i}))}))
      localStorage.setItem('cyborg.linux.display.v1',JSON.stringify({name}))
    },{ids,name})
    async function labels(path,ready,select){
      await tab.goto(url+'#/'+path)
      await tab.locator(ready).first().waitFor()
      await tab.evaluate(()=>document.fonts.ready)
      await fit(tab)
      await fitLabels(tab,select)
    }
    await labels('profile','.cb-who h1','.cb-who h1,.cb-two li,.cb-line summary')
    assert.equal(await tab.locator('.cb-who h1').innerText(),name)
    assert.equal(await tab.locator('.cb-two b').first().innerText(),'49 из 49')
    assert.equal(await tab.locator('.cb-two progress').count(),5)
    assert.equal(await tab.locator('.cb-two progress[aria-label="Своё приложение"]').getAttribute('max'),'3')
    for(const c of chapters){
      await labels('courses/'+c.id,'.tr-chapter h1','.tr-chapter h1,.co-chapter .sp-row')
      assert.equal(await tab.locator('.tr-chapter h1').innerText(),c.title)
    }
    for(const id of ids.slice(2))
      await labels('lab?lesson='+id,'.srv-for a[href="#/lesson/'+id+'?lab=1"]','.srv-card>.srv-for,.srv-card>h2,.srv-card>p')
    await tab.context().close()
    console.log(zoom*100+'% · эмуляция, 32 буквы, 5 показателей, 15 глав и 47 описаний машин')
  }
})
