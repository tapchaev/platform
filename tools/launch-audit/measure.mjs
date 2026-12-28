import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Start the same local HTTP variant as the site. No external load or field telemetry.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve,join} from 'node:path'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {serveCourse} from '../../lab/pilot/web.mjs'

const out=resolve(process.argv[2]||'output/launch-audit')
const repeats=Number(process.argv[3]||3)
if(!Number.isInteger(repeats)||repeats<1||repeats>10)throw Error('Use 1–10 runs per mode')
mkdirSync(out,{recursive:true})
const modules=fileURLToPath(new URL('./node_modules/',import.meta.url))
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/'
const run=async args=>{
 const child=spawn(process.execPath,args,{env:{...process.env,NODE_PATH:modules},stdio:['ignore','pipe','inherit']})
 let data=''
 child.stdout.setEncoding('utf8').on('data',v=>{data+=v})
 const [code]=await once(child,'close')
 if(code!==0)throw Error('Measurement failed: '+args[0])
 return data
}
try{
 const results=[]
 for(let i=1;i<=repeats;i++){
  for(const mode of ['mobile','desktop']){
  await auditCheckpoint()
   const file=join(out,'lh-'+mode+'-'+i+'.json')
   await run([join(modules,'lighthouse/cli/index.js'),base,'--chrome-flags=--headless=new --disable-extensions','--only-categories=performance,accessibility,best-practices,seo','--output=json','--output-path='+file,'--quiet',...(mode==='desktop'?['--preset=desktop']:[])])
   const lh=JSON.parse(readFileSync(file,'utf8'))
   if(lh.runtimeError)throw Error(lh.runtimeError.message)
   const result={mode,run:i,version:lh.lighthouseVersion,score:Object.fromEntries(Object.entries(lh.categories).map(([k,v])=>[k,v.score])),metrics:Object.fromEntries(['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift','total-byte-weight'].map(id=>[id,lh.audits[id].numericValue])),notes:lh.runWarnings}
   results.push(result)
   console.log(JSON.stringify(result))
   writeFileSync(join(out,'lighthouse.json'),JSON.stringify(results,null,2)+'\n')
  }
 }
 const speed=await run(['tests/web-speed.mjs',base,'',String(repeats)])
 writeFileSync(join(out,'speed.jsonl'),speed)
 console.log(speed.trim())
}finally{server.close()}
