import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {chapters} from '../school/path.mjs'
import {preview,fit} from './preview.mjs'
import {trialBrowser} from './mvp-trial-harness.mjs'
const output=process.env.MVP_CONTENTS_SHOTS
if(output)mkdirSync(output,{recursive:true})

async function overview({open,url},trial){
  for(const [w,h] of [[320,568],[375,812],[768,1024],[1366,768],[1440,900]]){
    const p=await open(w,h)
    await p.addInitScript({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
    await p.goto(url+'#/courses')
    const button=p.getByRole('button',{name:'Все 15 глав',exact:true})
    await p.locator('.co-tools input').waitFor()
    assert.equal(await button.count(),1)
    await button.press('Enter')
    const items=p.locator('.ch-overview li a'),item=items.nth(2)
    await item.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await fit(p)
    const list=await items.evaluateAll(links=>links.map(a=>{
      const r=a.getBoundingClientRect()
      return [a.hash,a.innerText,r.top,r.bottom,r.height,a.scrollWidth-a.clientWidth]
    }))
    assert.equal(list.length,chapters.length)
    for(const [i,[href,text,,,height,overflow]] of list.entries()){
      assert.equal(href,'#/courses/'+chapters[i].id)
      assert.ok(text.includes(chapters[i].topic))
      assert.ok(height>=44&&overflow<=1,JSON.stringify([w,i,height,overflow,text]))
    }
    const tall=Math.max(...list.map(l=>l[3]))-list[0][2]
    const space=await p.evaluate(()=>{
      const height=s=>document.querySelector('#root '+s)?.getBoundingClientRect().height||0
      return innerHeight-height('.tr-head')-height('.tr-tabs')
    })
    assert.ok(tall<=space*2,w+' оглавление занимает '+tall+' при высоте '+space)
    if(trial)await p.getByText('Первая глава бесплатна. Главы 2–15 входят в полный курс.',{exact:true}).waitFor()
    const issues=await p.evaluate(async()=>{
      const rows=await axe.run(document.querySelector('.ch-overview'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
      return rows.violations.map(r=>[r.id,r.nodes[0].target])
    })
    assert.deepEqual(issues,[])
    if(output)await p.screenshot({path:output+'/'+(trial?'trial':'regular')+'-'+w+'.png',animations:'disabled'})
    await item.press('Enter')
    await p.locator('.co-chapter h1').waitFor()
    assert.equal(await p.locator('.co-chapter h1').innerText(),chapters[2].title)
    const back=p.locator('.co-chapter .co-back').first()
    assert.equal(await back.getAttribute('href'),'#/courses?view=chapters')
    await back.press('Enter')
    await item.waitFor()
    await p.waitForFunction(()=>document.activeElement?.hash==='#/courses/3')
    const search=p.locator('.co-tools input')
    await search.fill('chmod')
    await p.locator('.co-line[data-id="29"]').first().waitFor()
    await search.fill('')
    await item.waitFor()
    await p.getByRole('button',{name:'Показать уроки',exact:true}).press('Enter')
    await p.locator('.ch-list').first().waitFor()
    assert.equal(await items.count(),0)
    assert.equal(new URL(p.url()).hash,'#/courses')
    console.log(trial?'Гость':'Полный',w,'15 глав, возврат к главе 3, поиск, высота',Math.round(tall),'из',Math.round(space*2))
    await p.context().close()
  }
}
if(process.env.MVP_FREE_WEB)await trialBrowser(({open,site})=>overview({open,url:site+'/'},true))
else await preview(args=>overview(args,false))
