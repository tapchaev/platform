// Drives the local pilot in Chrome. Run only on a fresh course web-01.
const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const path=require("node:path")
const out=path.join(process.env.HOME,'.cyborg-obarg/pilot')
async function test(){
 const b=await chromium.launch({channel:'chrome'})
 const p=await b.newPage({viewport:{width:1376,height:940}})
 p.setDefaultTimeout(30000)
 p.on('pageerror',e=>console.log(e.message))
 try{
 await p.goto('http://127.0.0.1:58715/#14')
 await p.locator('.vm').first().waitFor()
 const btn=a=>p.locator('[data-action='+a+']').first()
 const snapshot=async tag=>p.screenshot({path:out+'/lab-'+tag+'.png'})
 await snapshot('before')
 const wait=async (action,max=240000)=>{await p.waitForFunction(a=>data?.notice?.action===a&&data.notice.n===current().n&&!data.busy,action,{timeout:max});const r=await p.evaluate(()=>data.notice);console.log(r.action,r.ok,r.text);assert(r.ok)}
 if(await btn('create').count()){await btn('create').click();await wait('create')}
 if(await btn('start').count()){await btn('start').click();await wait('start')}
 console.log('before',await p.locator('.check.pass').count())
 if(await btn('example').count()){
  await p.click('summary')
  await btn('example').click();await p.click('#modal [value=ok]')
  await wait('example',650000)
 }
 await btn('check').click();await wait('check')
 await snapshot('nginx')
 assert.equal(await p.locator('.check.pass').count(),6)
 console.log('passed',await p.locator('.check.pass').count())
 const site=await p.request.get('http://127.0.0.1:48080/')
 assert.equal(site.status(),200)
 console.log('HTTP',site.status())
 for(const width of [320,390,768,1024,1440]){
  await p.setViewportSize({width,height:900})
  for(const n of [3,14,20,25,47]){
   await p.goto('http://127.0.0.1:58715/#'+n)
   await p.waitForSelector('#lab[data-n="'+n+'"]')
   const diff=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
   if(diff)console.log('overflow',width,n,diff)
   if(width===390&&n===25)await snapshot('mobile')
  }
 }
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
