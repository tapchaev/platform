import assert from 'node:assert/strict'
import {trialBrowser} from './mvp-trial-harness.mjs'
import {lessons,place} from '../school/net/lessons.mjs'
import {mkdirSync} from 'node:fs'

const output=process.env.MVP_SHOTS
if(output)mkdirSync(output,{recursive:true})
const routes=[
  ['','home','#start-table button'],['/courses','courses','.co-tools'],['/courses/2','chapter','.co-chapter h1'],
  ['/dev','dev','#root h1'],['/profile','profile','#root h1'],['/lab','lab','#root h1'],
  ['/lab?lesson=3','server3','#root h1'],['/lesson/3?lab=1','work3','.vm-room .sp-practice'],
  ['/lesson/4?practice=1','work4','.vm-room .sp-practice'],['/review','review','#root h1'],
  ['/review?mode=lpic1','exam','.ob-locked'],['/review?topic=rights','closedTopic','.ob-locked'],
  ['/lesson/11','linux5','.ob-locked'],['/lesson/49','linux49','.ob-locked'],
  ['/app/1','app1','.ob-locked'],['/shop','shop','.ob-locked'],
  ...lessons.slice(3).map(({id})=>['/net/'+id,'net'+place(id),'.ob-locked']),
  ['/project','project','.ob-locked'],['/net','net','#root h1'],['/account?next=/order','account','#ac-email'],
  ['/privacy','privacy','.ac-text'],['/consent','consent','.ac-text'],['/order','order','.ob-order'],
  ['networks/3','incident','.ob-order'],['linux-lab/1','ticket','.ob-order'],
  ...['foto','sait','avariya','sluzhba'].map(id=>[id,id,'.play input']),
  ...[1,2,3,4].map(id=>['/lesson/'+id,'lesson'+id,id<=2?'#fl-in':'.sc[data-lesson="'+id+'"]']),
  ...[1,2,3].map(id=>['/net/'+id,'net'+id,'.sc-guide'])
]
await trialBrowser(async({open,site,requests,errors})=>{
  const issues=[]
  for(const [w,h] of [[320,568],[375,812],[1440,900]]){
    const p=await open(w,h)
    for(const [path,key,ready] of routes){
      await p.goto(site+'/'+(path?'#'+path:''))
      const target=p.locator(ready).first()
      const before=errors.length
      try{
        await target.waitFor({timeout:2600})
        await p.evaluate(()=>document.fonts.ready)
        if(['net','courses','chapter','dev'].includes(key)){
          await p.locator('#root .tr-chapter > i').first().evaluate(async e=>{
            const image=new Image(),url=getComputedStyle(e).backgroundImage.match(/url\("([^"]+)"\)/)?.[1]
            if(!url)throw Error('Missing course cover')
            image.src=url
            await image.decode()
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
          })
        }
        if(path==='') {
          const rect=await target.boundingBox()
          const bottom=w<600?(await p.locator('#school .tr-tabs').boundingBox()).y:h
          assert.ok(rect.y+rect.height<=bottom-8,'первое действие '+(rect.y+rect.height)+' из '+bottom)
          const txt=await p.locator('#trial-access').innerText()
          assert.match(txt.replace(/\s/g,''),/2900/)
          assert.equal(await p.locator('a.trial-lead').getAttribute('href'),'/#/order')
          assert.equal(await p.locator('#start').getAttribute('data-back'),null,'новый посетитель')
          const caption=p.locator('#start-table .cap b')
          assert.match(await caption.innerText(),/312 фото для магазина Амины/)
          if(w<600)assert.ok(await caption.evaluate(e=>e.clientHeight<parseFloat(getComputedStyle(e).lineHeight)*1.5))
          const pixels=p.locator('#start-table .bed i')
          assert.equal(await pixels.count(),312)
          assert.ok(await pixels.evaluateAll(tiles=>tiles.every(e=>e.clientWidth>=3)),'все 312 меток отчётливо видны')
          const links=p.locator('.trial-options a')
          assert.equal(await links.count(),2)
          for(const link of await links.all()){
            const box=await link.boundingBox()
            assert.ok(box?.height>=44&&box.y+box.height<bottom,'выбор курса виден и занимает не меньше 44 px')
            await link.click({trial:true})
          }
          for(const route of ['/courses/1','/net'])
            assert.equal(await p.locator('#trial-access a[href="#'+route+'"]').count(),1)
          assert.equal(await target.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 116, 48)')
          await p.locator('#start-cmd').fill('mv IMG_202607* 07')
          const prompt=await p.locator('#start-cmd').evaluate(e=>({content:e.scrollWidth,width:e.clientWidth,start:e.scrollLeft}))
          assert.ok(prompt.content<=prompt.width+1&&prompt.start===0,'команда видна целиком '+JSON.stringify(prompt))
          if(output)await p.screenshot({path:output+'/'+w+'-command.png',animations:'disabled'})
          await p.locator('#start-cmd').fill('')
        }
        assert.equal(await p.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth)),0,'горизонтальная прокрутка')
        assert.equal(await p.locator('a:visible[href^="daymayr-lab:"],a:visible[href*="127.0.0.1:58618"],a:visible[href*="cyberobarg.ru/install"]').count(),0)
        if(key==='lab'){
          const card=p.locator('.srv-card')
          assert.equal(((await card.innerText()).match(/Только просмотр/g)||[]).length,1)
          assert.deepEqual(await card.locator('.srv-list a').allTextContents(),['Тренировки','Зачёты'])
          const links=await card.locator('.srv-list').boundingBox(),task=await card.locator('.srv-act').boundingBox()
          if(w>=1024)assert.ok(links.x>=task.x+task.width,'На широком экране разделы справа от текущего задания')
          if(w<=600)assert.ok(links.y>=task.y+task.height,'На телефоне первым идёт текущее задание')
        }
        if(ready==='.ob-locked')assert.ok(await p.locator('a[href*="order"]:visible').count())
        if(path.startsWith('/net/')&&ready==='.ob-locked'){
          const id=Number(path.split('/').at(-1))
          assert.equal(await target.locator('.tr-lead').innerText(),'Сети · '+place(id)+'. '+lessons.find(l=>l.id===id).title)
          assert.match(await p.title(),new RegExp('Урок '+place(id)+'(?![0-9])'))
          assert.equal(await target.locator('a[href*="order"]').getAttribute('href'),'/#/order?next='+path)
        }
        if(key==='closedTopic')assert.match(await target.innerText(),/Права доступа/)
        if(key==='review')assert.match(await p.locator('.qz-end').innerText(),/первого урока Linux или сетей/)
        if(key==='sait'){
          const note=await p.locator('.play .foot').innerText()
          assert.match(note,/Enter отправляет строку/)
          assert.doesNotMatch(note,/возвращает команду/)
        }
        if(key==='net2'&&w===320){
          const box=await p.locator('.nx-choices button').last().boundingBox()
          assert.ok(box.y+box.height<=h,'нижнее действие за границей на '+(box.y+box.height-h))
        }
        if(key==='chapter')assert.match(await p.locator('.sp-case').first().innerText(),/Входит в полный курс/)
        if(key==='net')assert.equal(await p.locator('.tr-switch a[aria-current="page"]').getAttribute('href'),'#/net')
        if(['ticket','incident'].includes(key)){
          assert.match(await target.locator('.ob-target').innerText(),key==='ticket'?/Пропала обложка коллекции/:/На ноутбуке старые цены/)
          assert.equal(new URL(p.url()).hash,'#/order?next='+path)
        }
        if(key==='chapter'||key==='dev'){
          const locks=await p.locator('.co-line[data-id]').evaluateAll(lines=>lines.map(line=>{
            const id=Number(line.dataset.id),tag=line.querySelector('a .ob-access')
            return {id,closed:tag?.textContent==='Входит в полный курс',active:line.querySelector('a')?.hash}
          }))
          assert.ok(locks.length>0)
          for(const row of locks){
            assert.equal(row.closed,row.id>4,'маркировка урока '+row.id)
            assert.equal(row.active,'#/lesson/'+row.id)
          }
        }
        if(['order','ticket','incident'].includes(key)||ready==='.ob-locked'){
          const primary=p.getByRole('link',{name:ready==='.ob-locked'?'Проверить доступ':'Войти и продолжить',exact:true})
          const action=await primary.boundingBox()
          const bottom=w<600?(await p.locator('#root .tr-tabs').boundingBox()).y:h
          assert.ok(action&&action.height>=44&&action.y+action.height<=bottom-8,'кнопка входа целиком видна над меню')
          assert.ok(await primary.evaluate(el=>{
            const {left,top,width,height}=el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(left+width/2,top+height/2))
          }),'кнопку не перекрывает меню')
        }
        if(key==='courses'){
          assert.equal(await p.locator('.co-line .ob-access:visible').count(),0)
          if(output)await p.screenshot({path:output+'/'+w+'-courses.png',animations:'disabled'})
          const search=p.locator('.co-tools input')
          await search.fill('урок 5')
          await p.locator('.co-line[data-id="11"] .ob-access').waitFor({timeout:1500})
          await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
          const hit=await p.locator('.co-line[data-id="11"] .ob-access').boundingBox()
          assert.ok(hit.y>=0&&hit.y+hit.height<h-(w<700?62:0),'результат поиска '+hit.y)
          if(output)await p.screenshot({path:output+'/'+w+'-search.png',animations:'disabled'})
          for(const term of ['chmod','права доступа к файлам','права к файлу']){
            await search.fill(term)
            const permissions=p.locator('.co-line[data-id="29"] a')
            await permissions.waitFor({timeout:1500})
            assert.match(await permissions.innerText(),/Урок 10\./)
            assert.match(await permissions.innerText(),/Входит в полный курс/)
            assert.equal(await permissions.getAttribute('href'),'#/lesson/29')
          }
          for(const [term,href,expected] of [
            ['lab','#/lab','Критерии'],['экзамен','#/review?mode=lpic1','Полный курс'],
            ['магазин','#/project','Полный курс'],['заявки','#linux-lab','Полный курс'],
            ...['оплата','цена','заказ','возврат','предзапись','сбп'].map(term=>[term,'#/order','Учебная оплата'])
          ]){
            await search.fill(term)
            const row=p.locator('.tr-hits a[href="'+href+'"]')
            await row.waitFor({timeout:1500})
            assert.ok((await row.innerText()).includes(expected),term)
          }
          if(output)await p.screenshot({path:output+'/'+w+'-order-search.png',animations:'disabled'})
          await search.fill('')
        }
      }catch(error){
        issues.push([w,path,error.message.slice(0,156),errors.slice(before).map(e=>e.split('\n')[0])])
        console.log('FAIL',issues.at(-1))
      }
      if(output&&key!=='courses')await p.screenshot({path:output+'/'+w+'-'+key+'.png',animations:'disabled'})
      if(!await p.locator('body').isVisible()||errors.length>before)await p.goto('about:blank')
    }
    for(const [next,expected,ready] of [
      ['/lesson/3','/lesson/3','.sc[data-lesson="3"]'],['/net/2','/net/2','.sc-guide'],
      ['/order','/courses','.tr-chapter'],['/account','/profile','.cb-who'],
      ['//example.invalid','/profile','.cb-who']
    ]){
      await p.goto(site+'/#/account?next='+encodeURIComponent(next))
      await p.getByRole('link',{name:'Продолжить без входа'}).press('Enter')
      await p.waitForURL(site+'/#'+expected)
      await p.locator(ready).first().waitFor()
    }
    await p.context().close()
    console.log(w,h,routes.length,'адресов')
  }
  assert.ok(!requests.some(([,path])=>path.startsWith('/full/')))
  assert.deepEqual(issues,[])
})
