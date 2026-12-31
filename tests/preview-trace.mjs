// Failure evidence for disposable profiles only. Never copy input, selectors,
// page text, names, query strings, invocations or storage to the report.
import {mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,basename} from 'node:path'

// A scenario may close the entire context before checking for page errors.
const firstError=new WeakMap(),recent=new WeakMap()
export async function keepSteps(context){
  const watch=p=>p.once('pageerror',()=>{
    const browser=context.browser()
    if(!firstError.has(browser))firstError.set(browser,{page:p,trace:pageTrace(p)})
  })
  context.on('page',watch)
  context.pages().forEach(watch)
  // Keep the last anonymous actions in the runner, so a page closing after
  // an error cannot interrupt a pending read from its DOM.
  await context.exposeBinding('__courseStep',({page},ms,kind,part,n)=>{
    if(!['click','submit','focusin','change','hashchange'].includes(kind))return
    if(!['A','BUTTON','TEXTAREA','INPUT','SELECT','SUMMARY','OTHER'].includes(part))return
    if(!Number.isSafeInteger(ms)||!Number.isSafeInteger(n))return
    if(!recent.has(page))recent.set(page,[])
    const steps=recent.get(page)
    if(steps.length>=50)steps.shift()
    steps.push([ms,kind,part,n])
  })
  await context.addInitScript(()=>{
    for(const kind of ['click','submit','focusin','change','hashchange'])
      window.addEventListener(kind,e=>{
        const el=e.target
        const part=['A','BUTTON','TEXTAREA','INPUT','SELECT','SUMMARY'].includes(el.tagName)?el.tagName:'OTHER'
        const pos=document.querySelector('.sc-road')?.getAttribute('aria-label')?.match(/\d+/)?.[0]
        window.__courseStep(Math.round(performance.now()),kind,part,Number(pos)||0).catch(()=>{})
      },true)
  })
}
function pageTrace(p){
  const route=p.url().split('#')[1]?.split('?')[0]||''
  const path=/^(?:\/(?:lesson|courses|net|app|profile|register|review|lab|project|level|shop|dev)?(?:\/\d+)?|\d+)$/.test(route)?route:''
  return {path,size:p.viewportSize(),steps:recent.get(p)?.slice()||[]}
}
export function collectPages(browser){
  const failed=firstError.get(browser)
  const traces=browser.contexts().flatMap(c=>c.pages()).filter(p=>p!==failed?.page).map(pageTrace)
  if(failed)traces.unshift(failed.trace)
  return traces
}
export async function reportFailure(browser){
  if(!browser)return
  const pages=await collectPages(browser)
  const dir=process.env.COURSE_REPORT||join(tmpdir(),'cyberobarg-tests')
  mkdirSync(dir,{recursive:true})
  const name=basename(process.argv[1],'.mjs').replace(/[^a-z0-9-]/gi,'')
  const output=join(dir,name+'-'+Date.now()+'.json')
  writeFileSync(output,JSON.stringify({browser:browser.version(),pages},null,2))
  console.error('Локальная трасса сбоя',output)
}
