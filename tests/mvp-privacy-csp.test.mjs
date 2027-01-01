import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {coursePreview} from '../server/course-preview.mjs'
import {startPreview} from '../server/account-preview.mjs'
import {chapters} from '../school/path.mjs'

// Compare the scripts read from the served document with its own policy.
// Do not generate any of these values from a second page or a saved list.
function checkScripts(policy,html){
  const rules=new Map(policy.split(';').map(rule=>{
    const [name,...values]=rule.trim().split(/\s+/)
    return [name,values]
  }))
  for(const name of ['default-src','connect-src','frame-src','form-action'])assert.deepEqual(rules.get(name),["'self'"],name)
  for(const name of ['frame-ancestors','object-src','base-uri','script-src-attr'])assert.deepEqual(rules.get(name),["'none'"],name)
  const hashes=[]
  for(const [,attrs,text] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    assert.doesNotMatch(attrs,/\bon\w+\s*=/i)
    if(/\bsrc\s*=/i.test(attrs))continue
    const sum=createHash('sha256').update(text.replace(/\r\n?/g,'\n')).digest('base64')
    hashes.push("'sha256-"+sum+"'")
  }
  assert.ok(hashes.length)
  assert.deepEqual(rules.get('script-src').sort(),["'self'",...hashes].sort())
}

test('Временный сервер выдаёт хеши только своего документа и ограничивает запросы к API и материалам',async t=>{
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-browser-policy-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const edition=label=>{
    const path=join(root,label)
    mkdirSync(join(path,'assets'),{recursive:true})
    writeFileSync(join(path,'index.html'),'<script>\r\nwindow.edition="'+label+'"\r\n</script><script src="assets/course.js"></script>')
    writeFileSync(join(path,'assets/course.js'),'// fixture')
    writeFileSync(join(path,'.generated.json'),'["course.js"]')
    return path
  }
  const course=coursePreview({free:edition('guest'),full:edition('full')})
  const {site,close}=await startPreview({course,port:0})
  t.after(close)
  assert.equal(new URL(site).hostname,'127.0.0.1')
  for(const [path,status,mime] of [['/',200,'text/html'],['/index.html',200,'text/html'],['/assets/course.js',200,'text/javascript'],
    ['/full/',401,'text/plain'],['/api/me',200,'application/json']]){
    const response=await fetch(site+path,{redirect:'error'})
    assert.equal(response.status,status,path)
    const head=name=>response.headers.get(name)
    assert.equal(head('Content-Type').split(';')[0],mime)
    assert.match(head('Cache-Control'),/no-store/)
    assert.equal(head('X-Content-Type-Options'),'nosniff')
    assert.equal(head('X-Frame-Options'),'DENY')
    assert.equal(head('Access-Control-Allow-Origin'),null)
    assert.equal(head('Permissions-Policy'),'camera=(), microphone=(), geolocation=()')
    assert.match(head('X-Robots-Tag'),/noindex/)
    if(path==='/api/me'){
      assert.equal(head('Referrer-Policy'),'no-referrer')
      assert.deepEqual(await response.json(),{in:false})
    }else{
      const text=await response.text()
      assert.match(head('Vary'),/\bCookie\b/)
      if(mime==='text/html')checkScripts(head('Content-Security-Policy'),text)
      else assert.doesNotMatch(head('Content-Security-Policy'),/sha256-/)
    }
  }
})

// Explicit browser run only. Default Node checks also run in CI without Playwright.
if(process.env.MVP_CSP_BROWSER==='1')test('CSP в браузере, повтор первой загрузки и все уроки',async()=>{
  const {trialBrowser,mailLogin}=await import('./mvp-trial-harness.mjs')
  await trialBrowser(async({open,site,files,jump,engine})=>{
    const ids=chapters.flatMap(c=>c.ids)
    const violations=[]
    const monitored=async()=>{
      const page=await open()
      await page.exposeFunction('notePolicyViolation',(name,disposition)=>violations.push([name,disposition]))
      await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>{
        window.notePolicyViolation(e.effectiveDirective,e.disposition)
      }))
      return page
    }
    const visit=async(page,base,lessons)=>{
      for(const id of lessons){
        await page.goto(base+'#/lesson/'+id)
        await page.locator('[data-lesson="'+id+'"]:is(.sc,#finish-title)').first().waitFor()
      }
      assert.deepEqual(violations,[])
    }
    // Test the ordinary static edition locally before considering a change
    // to the web server. The collector counts events, never stores a report.
    const ordinary=fileURLToPath(new URL('../web/',import.meta.url))
    const local=coursePreview({free:ordinary,full:files.full})
    for(const mode of ['report-only','enforce']){
      const page=await monitored()
      const reports=[],unexpected=[]
      await page.route(site+'/**',async route=>{
        const {pathname}=new URL(route.request().url())
        if(pathname==='/local-csp-count'){
          reports.push(true)
          return route.fulfill({status:204})
        }
        const headers={}
        const response={
          setHeader:(key,value)=>{headers[key.toLowerCase()]=String(value)},
          hasHeader:key=>key.toLowerCase() in headers,
          end:bytes=>{response.body=bytes}
        }
        local.serve({headers:{},method:route.request().method()},response,{pathname},()=>'guest')
        if(response.statusCode!==200)unexpected.push(pathname)
        const policy='content-security-policy'
        if(mode==='report-only'){
          headers[policy+'-report-only']=headers[policy]+'; report-uri /local-csp-count'
          delete headers[policy]
        }
        return route.fulfill({status:response.statusCode,headers,body:response.body})
      })
      const first=await page.goto(site+'/')
      const key='content-security-policy'+(mode==='report-only'?'-report-only':'')
      checkScripts(first.headers()[key],readFileSync(join(ordinary,'index.html'),'utf8'))
      await visit(page,site+'/',ids)
      await page.context().close()
      assert.deepEqual(reports,[])
      assert.deepEqual(unexpected,[])
      console.log(engine,'обычный web, локально',mode,ids.length,'уроков')
    }
    const guest=await monitored()
    let school=0
    await guest.route('**/assets/school-*.js*',r=>school++===0?r.abort('failed'):r.continue())
    const root=await guest.goto(site+'/')
    checkScripts(root.headers()['content-security-policy'],readFileSync(join(files.free,'index.html'),'utf8'))
    await guest.waitForFunction(()=>typeof window.cyberObarg?.draw==='function')
    assert.equal(school,2)
    await visit(guest,site+'/',ids.slice(0,4))
    // On a direct link the lesson module may arrive before the second
    // request for the school script that supplies the guide character.
    const direct=await monitored()
    let attempts=0
    await direct.route('**/assets/school-*.js*',async request=>{
      if(++attempts===1)return request.abort('failed')
      await new Promise(resolve=>setTimeout(resolve,300))
      return request.continue()
    })
    await visit(direct,site+'/',[3])
    assert.equal(attempts,2)
    assert.equal(await direct.evaluate(()=>typeof window.cyberObarg?.draw),'function')
    for(const path of ['/','/#/lesson/3']){
      const failed=await monitored()
      let n=0
      await failed.route('**/assets/school-*.js*',r=>++n<=2?r.abort('failed'):r.continue())
      await failed.goto(site+path)
      const retry=failed.getByRole('button',{name:'Загрузить ещё раз',exact:true})
      await retry.waitFor()
      assert.equal(n,2)
      await retry.press('Enter')
      if(path==='/')await failed.locator('#school .tree img').first().waitFor()
      else await failed.locator('.sc[data-lesson="3"]').waitFor()
      assert.equal(failed.url(),site+path)
      assert.equal(n,3)
      assert.deepEqual(violations,[])
      await failed.context().close()
    }
    const buyer=await monitored()
    await buyer.goto(site+'/#/account?next=/order')
    await mailLogin(buyer,'policy')
    const sheet=buyer.locator('.ob-sheet')
    await sheet.locator('input').check()
    await sheet.locator('form button').click()
    await buyer.locator('dialog.ob-bank').getByRole('button',{name:'Подтвердить оплату'}).click()
    await sheet.getByText('Оплачено',{exact:true}).waitFor()
    jump(61000)
    const full=await buyer.goto(site+'/full/')
    assert.equal(full.status(),200)
    checkScripts(full.headers()['content-security-policy'],readFileSync(join(files.full,'index.html'),'utf8'))
    await visit(buyer,site+'/full/',ids)
    console.log(engine,'4 + 49 уроков, первая загрузка школьного скрипта со второй попытки, нарушений CSP',violations.length)
  })
})
