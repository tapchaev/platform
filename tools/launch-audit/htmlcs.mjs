import {beginAudit,auditCheckpoint} from './audit-guard.mjs'
await beginAudit()
// Static local course, one clean browser per URL. Works without a VirtualBox app.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'node:http'
import {once} from 'node:events'
import pa11y from 'pa11y'

const {serveCourse}=await import(pathToFileURL(resolve('lab/pilot/web.mjs')))
const server=createServer(serveCourse)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/'
const dest=resolve(process.argv[2]||'output/launch-audit')
mkdirSync(dest,{recursive:true})
const report=[]
const paths=['','#ridge','#/','#/lesson/1','#/lesson/3','#/lesson/4?practice=1','#/courses?tab=plan','#/lab','#/review','#/review?mode=lpic1','#/project','#/shop','#/profile','#/register','#/author']
try{
 for(const hash of paths){
  await auditCheckpoint()
  const res=await pa11y(base+hash,{
    chromeLaunchConfig:{headless:true,executablePath:process.env.CHROME_PATH||undefined},
    timeout:35000,wait:630,standard:'WCAG2AA',runners:['htmlcs'],viewport:{width:1440,height:900}
  })
  const issues=res.issues.map(({code,message,selector,type})=>({code,message,selector,type}))
  console.log(hash||'/',issues.length)
  report.push({hash,title:res.documentTitle,issues})
  writeFileSync(join(dest,'htmlcs.json'),JSON.stringify(report,null,2)+'\n')
 }
} finally {server.close()}
