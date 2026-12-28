// Repeat the original landing-page network profiles in separate Chrome contexts.
// Only the local preview is measured. Output is one JSON record per navigation.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const [url='http://127.0.0.1:58618/',previous,repeats='3']=process.argv.slice(2)
for(const page of [url,previous].filter(Boolean))assert.equal(new URL(page).hostname,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome'})
async function run(base,round,width,kbps,delay){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},serviceWorkers:'block'})
 try{
  const p=await ctx.newPage(),net=await ctx.newCDPSession(p)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await net.send('Network.enable')
  await net.send('Network.setCacheDisabled',{cacheDisabled:true})
  if(kbps)await net.send('Network.emulateNetworkConditions',{offline:false,latency:delay,downloadThroughput:kbps*1000/8,uploadThroughput:kbps*1000/8})
  await p.addInitScript(()=>{
   window.webLCP=[]
   new PerformanceObserver(list=>{
    for(const entry of list.getEntries())window.webLCP.push(Math.round(entry.startTime))
   }).observe({type:'largest-contentful-paint',buffered:true})
  })
  const response=await p.goto(base,{waitUntil:'domcontentloaded',timeout:285000})
  assert.equal(response.status(),200)
  await p.locator('#school #nodes .node').first().waitFor({timeout:40000})
  const navigation=Math.round(await p.evaluate(()=>performance.now()))
  const tree=p.locator('#school .tree img').first()
  await tree.evaluate(img=>img.decode())
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForLoadState('load',{timeout:45000})
  await p.waitForTimeout(1000)
  assert.deepEqual(errors,[])
  const stats=await p.evaluate(()=>{
   const doc=performance.getEntriesByType('navigation')[0]
   const files=performance.getEntriesByType('resource')
   const paint=performance.getEntriesByType('paint').find(e=>e.name==='first-contentful-paint')
   return {doc:doc.encodedBodySize,bytes:doc.transferSize+files.reduce((s,f)=>s+f.transferSize,0),requests:files.length+1,
    fcp:Math.round(paint?.startTime||0),lcp:window.webLCP.at(-1),tree:document.querySelector('#school').shadowRoot.querySelector('.tree img').naturalWidth}
  })
  assert.ok(stats.tree&&stats.lcp)
  console.log(JSON.stringify({version:base===previous?'before':'after',round,kbps,delay,width,...stats,navigation}))
 }finally{await ctx.close()}
}
try{
 for(let i=1;i<=Number(repeats);i++){
  for(const [w,k,d] of [[1360,0,0],[1360,10240,40],[390,1638.4,150]]){
   for(const base of [url,previous].filter(Boolean))await run(base,i,w,k,d)
  }
 }
}finally{await browser.close()}
