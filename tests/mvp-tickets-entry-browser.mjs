// The first action must be reachable before scrolling past the fixed navigation.
// Exercises the built-in visitor simulation only. No lesson command is submitted.
import assert from 'node:assert/strict'
import {preview,fit,fitLabels,tabThroughLinks} from './preview.mjs'

const settle=async p=>{
  await p.evaluate(()=>document.fonts.ready)
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
}

async function visible(p,control,focus=false){
  await settle(p)
  const state=await control.evaluate(el=>{
    const rect=el.getBoundingClientRect(),root=el.getRootNode()
    const shell=root.host.getRootNode()
    const head=shell.querySelector('.tr-head').getBoundingClientRect()
    const tabs=shell.querySelector('.tr-tabs').getBoundingClientRect()
    const style=getComputedStyle(el)
    return {
      id:el.id||el.dataset.test,top:Math.round(rect.top),bottom:Math.round(rect.bottom),
      from:Math.round(head.bottom),to:Math.round(tabs.height?tabs.top:innerHeight),
      width:Math.round(rect.width),height:Math.round(rect.height),
      hit:el.contains(root.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),
      focused:root.activeElement===el,ring:style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>=2,
    }
  })
  const note=p.url()+' '+JSON.stringify(state)
  assert.ok((state.id==='signal'||state.height>=44&&state.width>=44)&&state.hit,note)
  assert.ok(state.top>=state.from+3&&state.bottom<=state.to-3,note)
  if(focus)assert.ok(state.focused&&state.ring,note)
  return state.bottom
}

async function checkHelp(p,lab,control,mode){
  await control.press('Enter')
  await lab.locator('dialog[open][data-mode="'+mode+'"]').waitFor()
  await lab.locator('#close:focus').waitFor()
  await p.keyboard.press('Escape')
  await lab.locator('dialog[open]').waitFor({state:'hidden'})
  await visible(p,control,true)
}

async function checkMap(net){
  const crossesName=await net.locator('.board').evaluate(board=>{
    const node=board.querySelector('[data-host="dns"]')
    const range=document.createRange()
    range.selectNodeContents([...node.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()))
    const text=range.getBoundingClientRect()
    const wire=board.querySelector('#wire-old')
    const matrix=wire.getScreenCTM(),length=wire.getTotalLength()
    for(let i=0;i<length;i+=2){
      const {x,y}=wire.getPointAtLength(i).matrixTransform(matrix)
      if(x>=text.left-3&&x<=text.right+3&&y>=text.top-3&&y<=text.bottom+3)return true
    }
    return false
  })
  assert.equal(crossesName,false,'Линия запроса поверх названия DNS-сервера')
}

async function checkLinuxLabels(linux){
  const cramped=await linux.locator('.linux-tools button').evaluateAll(buttons=>buttons.filter(button=>{
    const range=document.createRange()
    range.selectNodeContents([...button.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()))
    const label=range.getBoundingClientRect(),box=button.getBoundingClientRect()
    return box.width<44||Math.min(label.left-box.left,box.right-label.right)<3
  }).map(button=>button.innerText))
  assert.deepEqual(cramped,[],'Подпись вплотную к краю кнопки')
}

// The target follows the visitor's report, even in a mixed case, without
// identifying a cause or prescribing a repair before the investigation.
async function checkNetworkGoal(net,i){
  const criteria=[/старой ссылке/,/браузер.*подключ/i,/ноутбуке Лейлы.*коллег/,
    /каталог.*502/,/предупреждени.*соединени/,/распродажи.*рассылки/]
  const symptoms=[/HTTP 200.*v1/,/Connection refused/,/HTTP 200.*v1/,/HTTP 502/,/TLS/,/HTTP 200.*v1/]
  const goal=await net.locator('#summary p').innerText()
  assert.match(goal,criteria[i-1])
  assert.match(goal,/\bv2\b/)
  assert.doesNotMatch(goal,/DNS|hosts|порт 443|proxy_pass|сертификат|192\.0\.2\./i)
  assert.match(await net.locator('#signal').innerText(),symptoms[i-1])
}

await preview(async({open,url})=>{
  for(const [w,h] of [[320,568],[320,640],[375,812],[1440,900]]){
    const p=await open(w,h,{hasTouch:w<600,isMobile:w<600&&process.env.CHAT_BROWSER!=='firefox'})
    const linux=p.locator('#linuxlab'),net=p.locator('#netlab')
    const entry=async(lab,path,button)=>{
      await p.goto(url+'#'+path)
      const action=lab.locator(button)
      await action.waitFor()
      await lab.locator('#summary .steps span').filter({hasText:'№ 0'+path.at(-1)}).waitFor()
      await settle(p)
      await fit(p)
      const host='#'+await lab.getAttribute('id')
      await fitLabels(p,host+' :is(.heading button,.cap button,.bar button,#begin,#visit,.device,.linux-tools button,#intro,#help)')
      return visible(p,action)
    }
    const start=await entry(linux,'linux-lab/1','#begin')
    const tour=linux.locator('#tour'),shell=linux.locator('#shell')
    await visible(p,tour)
    await checkHelp(p,linux,tour,'tour')
    await checkHelp(p,linux,linux.locator('#hint'),'hint')
    await p.keyboard.press(tabThroughLinks)
    await visible(p,linux.locator('#restart'),true)
    await p.keyboard.press(tabThroughLinks)
    await visible(p,linux.locator('#begin'),true)
    await p.keyboard.press('Enter')
    await visible(p,shell,true)
    const intro=linux.locator('#intro')
    await visible(p,intro)
    await checkHelp(p,linux,intro,'tour')
    await p.reload()
    await shell.waitFor()
    if(w<600){
      const jump=linux.getByRole('button',{name:/К терминалу/})
      await visible(p,jump)
      await jump.press('Enter')
    }else await shell.focus()
    await visible(p,shell,true)
    await fit(p)
    const site=await entry(net,'networks/1','#task #visit')
    await net.locator('#tickets').focus()
    await p.keyboard.press(tabThroughLinks)
    await visible(p,net.locator('#task #visit'),true)
    await p.keyboard.press('Enter')
    const visit=net.locator('#inspect [data-test="client"]')
    await visible(p,visit,true)
    await visible(p,net.locator('#signal'))
    await checkMap(net)
    await checkNetworkGoal(net,1)
    await p.keyboard.press('Space')
    await visible(p,visit,true)
    await p.reload()
    await visit.waitFor()
    await checkNetworkGoal(net,1)
    await visible(p,net.locator('#hint'))
    if(w<600){
      const jump=net.getByRole('button',{name:/К проверкам/})
      await visible(p,jump)
      await jump.press('Enter')
      await visible(p,visit,true)
      // Move back across the four devices and Restart before opening the hint.
      // A direct press on an offscreen locator can skip WebKit's focus scroll.
      for(let i=0;i<6;i++)await p.keyboard.press('Shift+'+tabThroughLinks)
    }else{
      await visible(p,visit)
      await net.locator('#tickets').focus()
      await p.keyboard.press(tabThroughLinks)
    }
    await visible(p,net.locator('#hint'),true)
    await checkHelp(p,net,net.locator('#hint'),'hint')
    await net.locator('#output').focus()
    await p.keyboard.press(tabThroughLinks)
    await visible(p,net.locator('#shell'),true)
    await fit(p)
    const outcomes=[/фото рубашки.*403/,/каталог.*открыва/,/загрузка.*заверш/i,/ссылке из письма/,/началу продаж/]
    for(let i=2;i<=6;i++){
      await entry(linux,'linux-lab/'+i,'#tour')
      assert.match(await linux.locator('#summary p').innerText(),outcomes[i-2])
      if(i===2)await checkLinuxLabels(linux)
      const label=await tour.innerText()
      assert.ok((await linux.locator('#output').innerText()).includes('«'+label+'»'))
      assert.equal(await intro.innerText(),label)
      if(w<600){
        const jump=linux.getByRole('button',{name:/К проверкам/})
        await visible(p,jump)
        await jump.press('Enter')
        await visible(p,linux.locator('#inspect [data-test="client"]'),true)
      }
      if(i===2)await checkHelp(p,linux,intro,'tour')
      await entry(net,'networks/'+i,'#task #visit')
      if(i===2&&w<600){
        await net.locator('#task #visit').tap()
        await visible(p,visit)
        await visible(p,net.locator('#signal'))
      }else await net.locator('#task #visit').press('Enter')
      await checkNetworkGoal(net,i)
      if(w===320&&h===568){
        await p.reload()
        await visit.waitFor()
        await checkNetworkGoal(net,i)
      }
    }
    await p.context().close()
    console.log(w+'×'+h,'Linux',start,'сеть',site,'· фокус, помощь, возврат')
  }
})
