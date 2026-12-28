import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Read-only localhost audit. Fresh test contexts, no network to a student agent.
import {chromium,webkit,firefox} from 'playwright'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,appendFileSync,readFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'node:http'
import {once} from 'node:events'
const fromRoot=f=>import(pathToFileURL(resolve(f)))
const {serveCourse}=await fromRoot('lab/pilot/web.mjs')
const {chapters}=await fromRoot('school/path.mjs')
const {lessons}=await fromRoot('lab/pilot/lessons.mjs')
const require=createRequire(import.meta.url)
const [run='inventory',browserName='chrome',folder='output/launch-audit',widths='1440,390',slice='all']=process.argv.slice(2)
const output=resolve(folder)
mkdirSync(output,{recursive:true})
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/'
const browser=await ({chrome:chromium,firefox,webkit}[browserName]).launch(browserName==='chrome'?{channel:'chrome'}:{})
const ids=chapters.flatMap(c=>c.ids)
const samples=['','#map','#tracks','#ridge','#method','#networks','#linux-lab','#/','#/courses','#/courses?tab=plan','#/lab','#/lab?kind=train','#/lab?kind=exam','#/lab?kind=project','#/review','#/review?mode=lpic1','#/project','#/shop','#/shop?demo=15','#/profile','#/register','#/lesson/3?setup=1','#/lesson/4?lab=1&sample=1','#/author','#/author/plans']
const chaptersAndCases=[...chapters.map(c=>'#/courses/'+c.id),...Array.from({length:6},(_,i)=>['#linux-lab/'+(i+1),'#networks/'+(i+1)]).flat()]
const learn=ids.map(id=>'#/lesson/'+id)
const practice=ids.slice(2).map(id=>'#/lesson/'+id+'?practice=1')
const workspace=ids.slice(2).map(id=>'#/lesson/'+id+'?lab=1')
const extra=['#/review?mode=demo','#/review?mode=interview','#/review?mode=all','#/review?mode=lpic1&exam=101','#/review?mode=lpic1&exam=102','#/courses?q=nginx','#/courses?q=xyz000','#/lab?chapter=1','#/shop?demo=1','#/lesson/3','#/lesson/4','#/lesson/49','#/lesson/3?practice=1','#/lesson/4?practice=1','#/lesson/49?practice=1','#/courses/1']
const bank={main:samples,chapters:chaptersAndCases,learn,practice,workspace,extra,all:[...new Set([...samples,...chaptersAndCases,...learn,...practice,...workspace,...extra])],core:[...samples,...extra,...['#/courses/2','#/courses/15','#/lesson/1','#/lesson/2','#/lesson/17','#/lesson/30','#/lesson/4?lab=1','#/lesson/49?lab=1','#/lesson/42?practice=1','#/lesson/17?practice=1']],graduate:['#/','#/courses','#/courses/1','#/review','#/review?mode=lpic1','#/review?mode=interview','#/review?mode=all','#/review?mode=lpic1&exam=101','#/review?mode=lpic1&exam=102','#/project','#/shop','#/profile','#/lab','#/lesson/4?practice=1']}
// Second pass covers all additional hash destinations found in both initial inventories.
// Profile query values point at local sections only.
bank.links=[
  ...chapters.map(c=>'#ridge/'+c.id),
  ...chapters.slice(1).map(c=>'#/lab?chapter='+c.id),
  ...['','courses','lab','project','review'].map(route=>'#/register?next='+encodeURIComponent('/'+route)),
  '#/courses?tab=work','#/courses?tab=work&pending=1','#/lab?project=daymayr','#/lesson/4?blog=1',
  ...ids.map(id=>'#/review?from='+id)
]
bank.filters=[
  ...chapters.flatMap(c=>['train','exam','project'].map(k=>'#/lab?chapter='+c.id+'&kind='+k)),
  ...ids.map(id=>'#/review?mode=lpic1&from='+id)
]
const sel='button,a[href],summary,select,input:not([type=hidden]),textarea,[role=tab],[role=button],[role=link],[role=switch],[contenteditable=true]'
async function context(w) {
  const ctx=await browser.newContext({viewport:{width:w,height:w<620?844:900},hasTouch:w<620,locale:'ru-RU',reducedMotion:'reduce',acceptDownloads:false,serviceWorkers:'block'})
  const blocked=[],errors=[]
  await ctx.route('**/*',r=>{
    const url=r.request().url()
    if(url.startsWith(base)&&['GET','HEAD'].includes(r.request().method()))return r.continue()
    blocked.push(url.split('?')[0].slice(0,100))
    return r.abort()
  })
  if(slice==='graduate'){
    await ctx.addInitScript(receipts=>{
       if(location.protocol!=='http:'||window.top!==window)return
       const save=(k,v)=>localStorage.setItem('cyborg.linux.'+k,JSON.stringify(v))
       if(!localStorage.getItem('cyborg.linux.path.v1')){
         save('path.v1',{history:Array.from({length:49},(_,i)=>({id:i+1,time:1000+i})),last:49})
         save('investigations.v1',{medals:Array(6).fill(true)})
         for(const [id,total] of receipts)save('vbox.last.v1.'+id,{total,passed:total,time:Date.now(),example:false})
       }
    },lessons.map(l=>[l.id,Object.keys(l.checks).length]))
  }
  ctx.on('page',p=>{
    p.on('pageerror',err=>errors.push(err.message.slice(0,180)))
    p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url().slice(base.length)])})
    p.on('dialog',d=>d.dismiss())
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(4500)
  return {ctx,p,errors,blocked}
}
async function go(p,hash,delay=130) {
  await p.goto(base+hash,{waitUntil:'domcontentloaded',timeout:14500})
  const page=/^#\/lesson\/(\d+)/.exec(hash)
  if(page) await p.locator('#root h1:visible, #root .fl-page:visible, #root .fl-main:visible, #root .vm-room:visible').first().waitFor({timeout:2700}).catch(()=>{})
  else if(hash.startsWith('#/')) await p.locator('#root :is(h1,h2,.ed-side,.rv-heading):visible').first().waitFor({timeout:2800}).catch(()=>{})
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(delay)
}
async function inventory(p) {
 const opts=await p.locator(sel).evaluateAll(nodes=>nodes.map((e,i)=>{
   const rc=e.getBoundingClientRect(),effective=e.checkVisibility?.({opacityProperty:true,visibilityProperty:true})??true
   if(!effective||!rc.height||!rc.width||getComputedStyle(e).visibility!=='visible'||e.closest('[inert]'))return null
   const modal=e.getRootNode().querySelector('dialog[open]')
   if(modal&&!modal.contains(e))return null
   const label=(e.getAttribute('aria-label')||e.innerText||e.title||e.getAttribute('placeholder')||e.id||'').trim().replace(/\s+/g,' ').slice(0,90)
   return {i,tag:e.localName,c:[...e.classList].slice(0,3).join('.'),id:e.id,label,href:e.getAttribute('href')||'',type:e.type||'',disabled:e.matches(':disabled,[aria-disabled=true]'),rect:[rc.x,rc.y+scrollY,rc.width,rc.height].map(Math.round)}
  }).filter(Boolean))
 const summary=await p.evaluate(()=>({
   url:location.hash,title:document.title,
   heading:[...document.querySelectorAll('#root h1,#root h2')].filter(e=>e.getBoundingClientRect().width>0).map(e=>e.innerText).slice(0,2),
   overflow:document.documentElement.scrollWidth-innerWidth,
   brokenImages:[...document.images].filter(e=>e.getBoundingClientRect().width>0&&e.complete&&!e.naturalWidth).length
 }))
 return {...summary,controls:opts}
}
const slug=h=>h.replace(/[^0-9a-z-]+/ig,'_').replace(/^_+|_+$/g,'')||(h?'overview':'landing')
async function measure(w,hashes){
 const {ctx,p,errors,blocked}=await context(w)
 const out=join(output,[run,slice,browserName,w].join('-')+'.jsonl')
 writeFileSync(out,'')
 for(const hash of hashes){
  await auditCheckpoint(browser)
  try{
   await go(p,hash,run==='axe'?240:125)
   const page=await inventory(p)
   const result={hash,...page,errors:errors.splice(0),blocked:blocked.splice(0)}
   if(run==='axe'){
     if(!await p.evaluate(()=>!!window.axe))await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
     const audit=await p.evaluate(async()=>{
       const report=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},resultTypes:['violations','incomplete']})
       return {version:report.testEngine.version,passes:report.passes.length,incomplete:report.incomplete.map(x=>x.id),violations:report.violations.map(v=>({rule:v.id,impact:v.impact,url:v.helpUrl,issues:v.nodes.map(el=>({target:el.target,why:el.failureSummary?.slice(0,400)}))}))}
     })
     Object.assign(result,audit)
   }
   if(run==='capture')await p.screenshot({path:join(output,[browserName,w,slice,slug(hash)].join('-')+'.png'),animations:'disabled'})
   appendFileSync(out,JSON.stringify(result)+'\n')
   console.log(w,hash,page.url,page.controls.length,page.overflow,result.errors.length,result.violations?.length||0)
  } catch(e){if(!browser.isConnected())throw e;appendFileSync(out,JSON.stringify({hash,failure:e.message.slice(0,220)})+'\n')}
 }
 await ctx.close()
}

// Click each initially rendered control on the test pages. The origins used by Lab and third parties are blocked.
// Compare in memory. Persist signal names only, never clipboard contents or form values.
async function signals(p) {
 return p.evaluate(()=>{
   const roots=[document]
   for(const root of roots)for(const e of root.querySelectorAll('*'))if(e.shadowRoot)roots.push(e.shadowRoot)
   let active=document.activeElement
   while(active?.shadowRoot?.activeElement)active=active.shadowRoot.activeElement
   const els=roots.flatMap(root=>Array.from(root.querySelectorAll('*')).filter(e=>e.getBoundingClientRect().width>0))
   const fingerprint=node=>[node.tagName,node.id,node.className,node.getAttribute('aria-selected'),node.getAttribute('aria-pressed'),node.getAttribute('aria-expanded'),node.getAttribute('aria-current'),node.getAttribute('open'),node.hasAttribute('disabled'),node.checked??null].join(':')
   const plain=[document.body.innerText,...roots.slice(1).map(s=>s.host.innerText+' '+Array.from(s.children).filter(el=>el.tagName!=='STYLE').map(el=>el.innerText).join(' '))]
   const offset=els.filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1)
   return {route:location.hash,copy:window.__labCopied??0,selection:!!String(getSelection()),
    text:plain.join('|'),ui:els.map(fingerprint).join('|'),state:JSON.stringify(localStorage),
    position:[scrollX,scrollY,...offset.map(e=>e.scrollTop+':'+e.scrollLeft)].join('|'),
    focus:active?els.indexOf(active)+' '+fingerprint(active):'',inputs:els.filter(e=>e.matches('input,textarea,select')).map(e=>[e.value,e.checked,e.selectedIndex].join(' ')).join('|')}
 })
}


async function clickMatrix(w) {
 const deep=run==="effects"
 const file=join(output,'inventory-'+slice+'-'+browserName+'-'+w+'.jsonl')
 const pages=readFileSync(file,'utf8').trim().split('\n').map(s=>JSON.parse(s))
 const makeKey=el=>JSON.stringify([el.tag,el.c,el.id,el.label,el.href,el.type])
 const all=[],seen=new Set()
 for(const page of pages){
   const counts=new Map()
   for(const e of page.controls||[]){
    const k=makeKey(e),nth=counts.get(k)||0
    counts.set(k,nth+1)
    const unique=JSON.stringify([k,nth])
    all.push({hash:page.hash,target:e,ordinal:nth,first:!seen.has(unique),key:k})
    seen.add(unique)
   }
 }
 const target=join(output,[run,slice,browserName,w].join('-')+'.jsonl')
 const resume=existsSync(target)?new Map(readFileSync(target,'utf8').trim().split('\n').filter(Boolean).map(s=>{const r=JSON.parse(s);return [r.n,r]})) : new Map()
 const prior=deep?new Map(readFileSync(join(output,['clicks',slice,browserName,w].join('-')+'.jsonl'),'utf8').trim().split('\n').filter(Boolean).map(s=>{const r=JSON.parse(s);return [r.n,r]})):null
 const todo=all.map((r,n)=>({...r,n})).filter(e=>!deep||prior.get(e.n)?.delta==='observe').filter(e=>!resume.has(e.n)||process.env.RECHECK==='1'&&!['disabled','activated'].includes(resume.get(e.n)?.status))
 todo.sort((a,b)=>Number(b.first)-Number(a.first))
 console.log(w,all.length,seen.size,todo.length)
 const stat=async p=>p.evaluate(()=>{
   const root=[...document.querySelectorAll('body *')].filter(e=>e.shadowRoot&&e.getBoundingClientRect().width).map(e=>e.shadowRoot)
   const txt=[document.body.innerText,...root.map(sh=>sh.textContent?.slice(-400))].join('')
   const states=[document,...root].flatMap(e=>[...e.querySelectorAll('dialog[open],details[open],[aria-selected="true"],[aria-expanded="true"],[aria-pressed="true"],[role=alert]')].map(e=>e.className+e.id+e.tagName))
   return [location.hash,txt.length,states.join('/').slice(-100),document.activeElement?.tagName]
 })
 const worker=async()=>{
   let batch=0,c
   while(todo.length){
    await auditCheckpoint(browser)
    const row=todo.shift(),e=row.target
    const rec={n:row.n,hash:row.hash,action:e.label,tag:e.tag,css:e.c,href:e.href,unique:row.first}
    if(e.disabled)rec.status='disabled'
    else try{
     if(!c||batch++>=(process.env.RECHECK==='1'?0:30)){
      await c?.ctx.close()
      c=await context(w)
      batch=0
      await c.ctx.addInitScript(()=>{
        // Isolated browser. Simulate copy without writing to the system clipboard.
        try {Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{window.__labCopied=(window.__labCopied||0)+1}},configurable:true})} catch{}
      })
      c.ctx.on('page',t=>{if(t!==c.p)t.on('load',()=>t.close().catch(()=>{}))})
     }
     const {p,ctx,errors,blocked}=c
     errors.splice(0);blocked.splice(0)
     if(process.env.REPLAY==='1'){
       // Inventory follows a browse flow. Replay the two relevant recent pages if the resume target has moved.
       // A preview no longer marks the lesson as started in the reviewed branch.
       for(const recent of ['#/lesson/6','#/lesson/49','#/lesson/6?lab=1','#/lesson/49?lab=1'])await go(p,recent,240)
       rec.replayed=true
     }
     await p.goto('about:blank')
     await go(p,row.hash,process.env.RECHECK==='1'?390:65)
     let page=await inventory(p),hit=page.controls.filter(x=>makeKey(x)===row.key)[row.ordinal]
     if(!hit){
       await p.waitForTimeout(330)
       page=await inventory(p)
       hit=page.controls.filter(x=>makeKey(x)===row.key)[row.ordinal]
     }
     if(!hit)rec.status='changed'
     else{
      const locator=p.locator(sel).nth(hit.i)
      if(process.env.RECHECK==='1'&&e.c!=='co-skip')await locator.evaluate(node=>node.scrollIntoView({block:'center',inline:'center'}))
      let detected=[]
      const reportDownload=()=>detected.push('download'),reportTab=()=>detected.push('popup'),reportDialog=()=>detected.push('dialog')
      const detail=deep?await signals(p):null
      if(deep){
       p.on('download',reportDownload)
       p.on('popup',reportTab)
       p.on('dialog',reportDialog)
      }
      const before=await stat(p)
      if(e.c==='co-skip'){
        await locator.focus()
        await locator.press('Enter')
        rec.activation='keyboard'
      }else if(w<620){
        await locator.tap({timeout:2800})
        rec.activation='tap'
      }else{
        await locator.click({timeout:2800})
        rec.activation='click'
      }
      await p.waitForTimeout(deep?675:85)
      if(deep){
       const end=await signals(p)
       p.off('download',reportDownload)
       p.off('popup',reportTab)
       p.off('dialog',reportDialog)
       detected.push(...Object.keys(end).filter(k=>detail[k]!==end[k]))
       if(blocked.length)detected.push('blocked')
       rec.signals=[...new Set(detected)]
      }
      const after=await stat(p)
      rec.status='activated'
      rec.next=after[0]
      rec.delta=before[0]!==after[0]?'navigation':before[2]!==after[2]?'state':before[1]!==after[1]?'text':'observe'
      if(blocked.length)rec.blocked=[...new Set(blocked)]
      if(errors.length)rec.errors=errors.slice(0,3)
     }
     for(const tab of ctx.pages())if(tab!==p)await tab.close().catch(()=>{})
    }catch(error){
       if(!browser.isConnected())throw error
       rec.status='failed';rec.detail=error.message.slice(0,1550)
       if(!c||c.p.isClosed()) {await c?.ctx.close().catch(()=>{});c=null}
    }
    appendFileSync(target,JSON.stringify(rec)+'\n')
    if(todo.length%200===0)console.log(w,todo.length,'remaining')
   }
   await c?.ctx.close()
 }
 await worker()
}


try{
 console.log(browserName,browser.version())
 for(const w of widths.split(',').map(Number)) await (['effects','clicks'].includes(run)?clickMatrix(w):measure(w,bank[slice]))
} finally {await browser.close();server.close()}
