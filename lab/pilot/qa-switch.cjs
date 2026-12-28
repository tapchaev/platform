// Start with the configured web VM. Stops only this pilot's machines.
const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const path=require("node:path")
const out=path.join(process.env.HOME,'.cyborg-obarg/pilot')
async function test(){
 const b=await chromium.launch({channel:'chrome'})
 const p=await b.newPage({viewport:{width:1376,height:975}})
 p.setDefaultTimeout(20000)
 p.on('pageerror',e=>console.log(e.message))
 try{
 await p.goto('http://127.0.0.1:58715/#14')
 const click=a=>p.locator('[data-action='+a+']').first().click()
 const wait=async n=>{
  await p.waitForFunction(n=>!data?.busy&&data?.checks[n],n,{timeout:230000})
  const stat=await p.evaluate(n=>[data.checks[n].passed.length,Object.keys(current().checks).length,data.notice?.text],n)
  console.log(n,stat);assert.equal(stat[0],stat[1])
 }
 await p.waitForSelector('.vm'); if(await p.locator('[data-action=boot]').count()){await click('boot')};await wait(14)
 console.log('invalid requests',await p.evaluate(async()=>Promise.all([{n:3,action:'create',id:'other'},{n:3,action:'start',id:'net-01'},{n:3,action:'shell',id:'linux-01'},{n:3,action:'create',id:'linux-01',text:'unexpected'}].map(async body=>(await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-Daymayr':key},body:JSON.stringify(body)})).status))))
 for(const n of [20,25,47]){
   await p.click('a.lesson[href="#'+n+'"]')
   await p.waitForSelector('#lab[data-n="'+n+'"]')
   if(n!==25){await click('switch');await p.click('#modal [value=ok]')}
   await wait(n)
   await p.screenshot({path:out+'/vb-'+n+'.png',fullPage:true})
 }
 await click('halt');await p.click('#modal [value=ok]')
 await p.waitForFunction(()=>data.notice?.action==='halt'&&!data.busy&&running().length===0,null,{timeout:120000})
 console.log("all stopped")
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
