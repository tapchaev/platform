// Browser checks run in throwaway profiles. Only the local, read-only course
// can answer requests. There is no Lab agent, external API or learner profile.
import {keepSteps,reportFailure} from './preview-trace.mjs'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {serveCourse} from '../lab/pilot/web.mjs'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {playLessons} from '../school/play-lessons.mjs'
import {first} from '../school/recall-first.mjs'
import {changes} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'

const {chromium,webkit,firefox}=createRequire(import.meta.url)('playwright')
// On macOS WebKit includes links in the keyboard sequence with Option+Tab.
export const tabThroughLinks=process.platform==='darwin'&&process.env.CHAT_BROWSER==='webkit'?'Alt+Tab':'Tab'
const engine={webkit,firefox,chromium}[process.env.CHAT_BROWSER||'chromium']
assert.ok(engine,'CHAT_BROWSER must be webkit, firefox or chromium')
export const ids=chapters.flatMap(c=>c.ids)
export const lessonAt=n=>ids[n-1]
export const models=Object.assign({},playLessons,...Object.values(workshops).map(create=>create()))
export const checks=id=>[first[id],changes[id]||familiar[id]].filter(Boolean)
export const intro={
  1:['salam','hostname','whoami','Whoami','whoami','pwd','hostname'],
  2:['ls','cd Sites','cd sites','mkdir catalog','ls ~/sites','cd catalog','pwd','cd ..','cd catalog','mkdir images','cd images','pwd']
}
export async function preview(run){
  const supplied=process.argv[2]
  if(supplied)assert.match(supplied,/^(?:http:\/\/127\.0\.0\.1:\d+\/|file:\/\/.*\/index\.html)$/)
  const server=supplied?null:createServer(serveCourse).listen(0,'127.0.0.1')
  let browser
  try{
    if(server)await once(server,'listening')
    const url=supplied||'http://127.0.0.1:'+server.address().port+'/'
    const origin=new URL(url).origin,errors=[]
    browser=await engine.launch(engine===chromium?{channel:'chrome',args:['--disable-background-networking']}: {})
    async function open(width=1440,height=900,extra={}){
      const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',...extra})
      await keepSteps(ctx)
      await ctx.route('**/*',r=>{
        const req=r.request(),u=new URL(req.url())
        if(['GET','HEAD'].includes(req.method())&&(u.origin===origin||['data:','blob:'].includes(u.protocol)))return r.continue()
        return r.abort()
      })
      ctx.on('page',p=>{
        p.setDefaultTimeout(5000)
        p.on('pageerror',e=>errors.push(p.url()+' '+String(e.stack||e).slice(0,512)))
      })
      return ctx.newPage()
    }
    await run({open,url})
    assert.deepEqual(errors,[])
  }catch(error){
    await reportFailure(browser).catch(()=>console.error('Не удалось записать трассу'))
    throw error
  }finally{await browser?.close();server?.close()}
}
export async function go(p,url,id){
  await p.goto(url+'#/lesson/'+id)
  // During a hash change the previous lesson can still be on screen.
  await p.locator('[data-lesson="'+id+'"]:is(.sc,#finish-title)').first().waitFor()
}
export async function title(p,name){
  await p.waitForFunction(text=>document.querySelector('.sc-play h2')?.textContent===text,name,{timeout:3500})
}
export async function type(p,line,selector='#sc-in'){
  const field=p.locator(selector)
  await field.fill(line)
  await field.press('Enter')
}
export async function act(p,t){
  if(t.form){
    const inputs=p.locator('.sc-config input')
    assert.equal(await inputs.count(),t.form.length,t.name)
    for(const [i,v] of t.cmd.split('|').entries())await inputs.nth(i).fill(v)
    await p.locator('.sc-config button').press('Enter')
  }else{
    for(const cmd of t.cmd.split(' && '))await type(p,cmd)
    if(t.cmd.startsWith('cp -i '))await type(p,'n')
  }
}
export async function solve(p,id){
  for(const [i,t] of checks(id).entries()){
    await title(p,'Самопроверка · '+(i+1)+' из '+checks(id).length)
    await type(p,t.command,'#sc-check')
  }
  await title(p,'Самопроверка пройдена')
  await p.getByRole('button',{name:'К итогам',exact:true}).click()
  await p.locator('.tr-finish').waitFor()
}
export async function fit(p){
  const size=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)
  assert.ok(size<=1,p.url()+' · на '+size+' пикселей шире экрана')
}
export const history=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('cyborg.linux.path.v1'))?.history||[])
// Document width alone misses captions cut off by a fixed-height button and
// links sitting on top of one another. Compare the rendered text and hit areas.
export async function fitLabels(p,selector){
  await p.evaluate(()=>document.fonts.ready)
  const problems=await p.locator(selector).evaluateAll(items=>{
    const issues=[],range=document.createRange(),seen=[]
    for(const el of items){
      const box=el.getBoundingClientRect()
      if(!box.width||!box.height||getComputedStyle(el).visibility!=='visible')continue
      const label=(el.innerText||el.getAttribute('aria-label')||el.tagName).trim().slice(0,44)
      for(const [prev,b,name] of seen){
        if(el.contains(prev)||prev.contains(el))continue
        const dx=Math.min(b.right,box.right)-Math.max(b.left,box.left)
        const dy=Math.min(b.bottom,box.bottom)-Math.max(b.top,box.top)
        if(dx>1&&dy>1)issues.push([name,label,'пересечение',dx,dy])
      }
      seen.push([el,box,label])
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
      while(walker.nextNode()){
        const node=walker.currentNode
        if(!node.textContent.trim()||node.parentElement.closest('svg,.ed-sr,[hidden]'))continue
        range.selectNodeContents(node)
        for(const rect of range.getClientRects()){
          if(!rect.width||!rect.height)continue
          if(rect.left<box.left-2||rect.right>box.right+2||rect.left<-1||rect.right>innerWidth+1||
            rect.top<box.top-3||rect.bottom>box.bottom+3){
            issues.push([label,'текст за краем',Math.round(rect.left-box.left),Math.round(rect.right-box.right),
              Math.round(rect.top-box.top),Math.round(rect.bottom-box.bottom)])
          }
        }
      }
    }
    return issues
  })
  assert.deepEqual(problems,[],p.viewportSize().width+' '+p.url()+' '+JSON.stringify(problems))
}
