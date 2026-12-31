// Read-only stand-in for a classroom laptop. Never issue an action on a real VM.
import assert from 'node:assert/strict'
import {keepSteps,reportFailure} from './preview-trace.mjs'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const files={'/':'view.html','/styles.css':'styles.css','/app.js':'app.js','/persona.js':'desk/persona.js','/persona.css':'desk/persona.css'}
import {machines} from '../lab/pilot/machines.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
const {chromium,webkit,firefox}=createRequire(import.meta.url)('playwright')
const [url='http://127.0.0.1:58715/',out]=process.argv.slice(2)
const engine={chromium,webkit,firefox}[process.env.ENGINE||'chromium']
const b=await engine.launch(engine===chromium?{channel:'chrome'}:{})
if(out)mkdirSync(out,{recursive:true})
const result=[],errors=[]
try{
 for(const [platform,ram,n,running,width,need,warning] of [
  ['win32',4,3,[],375,2,'Закрой тяжёлые приложения'],
  ['win32',4,47,[],1366,5,'более мощном компьютере'],
  ['linux',8,20,[],375,4,null],
  ['linux',8,45,[],1366,5,'Закрой тяжёлые приложения'],
  ['darwin',16,48,[],1366,5,null],
  ['win32',8,3,['pbx-01'],1366,2,'Сохрани файлы'],
  ['win32',8,20,['pbx-01'],1366,4,'Сохрани файлы'],
  ['win32',8,20,['client-01'],1366,4,null]
 ]){
  const p=await b.newPage({viewport:{width,height:width>600?885:812}})
  await keepSteps(p.context())
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  const state={version:'7.2.24r175303',ram,platform,arch:platform==='darwin'?'arm64':'x64',lessons,checks:{},examples:[],
    vms:machines.map(m=>({...m,state:running.includes(m.id)?'running':'absent',ready:running.includes(m.id)}))}
  await p.route('**/*',r=>{
    const loc=new URL(r.request().url())
    if(loc.origin!==new URL(url).origin||r.request().method()!=='GET'){
      errors.push(r.request().method()+' '+loc.pathname)
      return r.abort()
    }
    if(loc.pathname==='/api/state')return r.fulfill({json:state})
    const file=files[loc.pathname]
    if(file)return r.fulfill({path:fileURLToPath(new URL('../lab/pilot/'+file,import.meta.url))})
    errors.push(loc.pathname)
    return r.abort()
  })
  await p.goto(url+'#'+n)
  const info=p.locator('.intro .vm-memory')
  const note=await info.innerText()
  assert.ok(note.includes(need+' ГиБ ОЗУ. На компьютере '+ram+' ГиБ'))
  if(need>=ram)assert.ok(note.includes('памяти не хватает'))
  assert.equal(await p.locator('.vm-memory.tight').count(),warning?1:0)
  if(warning)assert.ok(note.includes(warning),note)
  assert.ok(await p.locator('.intro button').first().isEnabled())
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert.equal(await p.locator('button[data-action="terminal"]').count(),0)
  if(running.length&&n===3)assert.ok(note.includes('получится 7 ГиБ'))
  if(n===20&&running.includes('pbx-01'))assert.ok(note.includes('получится 9 ГиБ'))
  if(n===20&&running.includes('client-01'))assert.ok(!note.includes('уже запущенной'))
  if(out&&!running.length)await p.screenshot({path:join(out,'ram-'+n+'.png')})
  result.push({platform,ram,n,running,width,note})
  assert.deepEqual(errors,[])
  await p.close()
 }
 assert.deepEqual(errors,[])
 if(out)writeFileSync(join(out,'memory.json'),JSON.stringify(result,null,2))
 console.log('8 memory scenarios · isolated profiles · Windows, Linux, Mac responses · no action submitted')
}catch(error){
 await reportFailure(b).catch(()=>console.error('Не удалось записать трассу'))
 throw error
}finally{await b.close()}
