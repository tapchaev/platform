// Deliberately separate from *.test.mjs. Two existing pairs of generated web/
// directories are required. No build, deployment, saved account or live service.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {openRehearsal,changes} from '../tools/mvp-observe.mjs'
import {createBackup} from '../school/backup.mjs'
import {chapters} from '../school/path.mjs'

function pair(prefix){
  const free=process.env[prefix+'FREE_WEB'],full=process.env[prefix+'FULL_WEB']
  assert.ok(free&&full,'Provide both '+prefix+'FREE_WEB and '+prefix+'FULL_WEB')
  return {free,full}
}
function asset(folder,stem,ext='js'){
  const files=JSON.parse(readFileSync(join(folder,'.generated.json')))
  const names=files.filter(name=>name.startsWith(stem+'-')&&name.endsWith('.'+ext))
  assert.equal(names.length,1,stem)
  return 'assets/'+names[0]
}
function client(site){
  let profile
  const cookies=new Map()
  async function request(path,status,method='GET',body){
    const headers={origin:site,cookie:[...cookies.values()].join('; ')}
    if(profile)headers['X-Profile']=profile
    if(body)headers['content-type']='application/json'
    const response=await fetch(site+path,{method,headers,body:body&&JSON.stringify(body),
      redirect:'manual',signal:AbortSignal.timeout(3000)})
    for(const row of response.headers.getSetCookie())cookies.set(row.split('=')[0],row.split(';')[0])
    assert.equal(response.status,status,method+' '+path)
    assert.ok(response.headers.get('cache-control')?.includes('no-store'))
    return response
  }
  async function api(path,body){
    const method=body?path==='progress'?'PUT':'POST':'GET'
    return (await request('/api/'+path,200,method,body)).json()
  }
  async function login(email){
    const {version,digest}=await api('consent')
    const {demoCode}=await api('email/start',{email,consent:version,digest})
    await api('email/verify',{code:demoCode})
    profile=(await api('me')).profile
    assert.ok(profile)
  }
  async function file(path,status,expected){
    const response=await request(path,status)
    if(expected)assert.ok(Buffer.from(await response.arrayBuffer()).equals(readFileSync(expected)),'Unexpected release bytes')
    else await response.body?.cancel()
  }
  return {api,login,file,request}
}

const key='cyborg.linux.path.v1'
function progress(count){
  const history=[{id:3,time:2000},{id:4,time:3000}].slice(0,count)
  return JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:4000+count,
    data:{[key]:{history,last:history.at(-1).id,steps:{},choices:{}}}})
}
async function checkProgress(buyer,saved){
  const result=await buyer.api('progress')
  assert.ok(result.version===saved.version&&result.progress===saved.progress,'Progress must survive release changes')
  const entries=new Map()
  const store={get length(){return entries.size},key:i=>[...entries.keys()][i],getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)}
  const backup=createBackup(store,chapters.flatMap(c=>c.ids))
  const opened=backup.open(result.progress)
  assert.ok(backup.add(opened))
  const history=JSON.parse(store.getItem(key)).history
  assert.deepEqual(history.map(entry=>entry.id),[3,4].slice(0,saved.version))
}

test('OPS-02 · выпуск и откат с действующими правами, возвратом и прогрессом',async t=>{
  const previous=pair('MVP_PREVIOUS_'),current=pair('MVP_')
  // A change to the landing page need not rebuild the lesson loader.
  const changed={}
  for(const kind of ['free','full']){
    changed[kind]=['course','school'].find(stem=>asset(previous[kind],stem)!==asset(current[kind],stem))
    assert.ok(changed[kind],'Expected two distinct '+kind+' releases')
  }
  let time=Date.now()
  const opens=time+60_000
  const app=await openRehearsal(previous,{now:()=>time,opens})
  t.after(()=>app.close())
  const guest=client(app.site),buyer=client(app.site),other=client(app.site)
  await buyer.login('first@example.test')
  await other.login('second@example.test')
  const {offer,approval}=await buyer.api('order')
  const {order}=await buyer.api('order/buy',{version:offer.version,accepted:approval})
  await buyer.api('order/simulate',{id:order.id,success:true})
  const paid=await buyer.api('order/check',{id:order.id})
  assert.equal(paid.order.status,'paid')
  let saved=await buyer.api('progress',{progress:progress(1),baseVersion:0})
  assert.equal(saved.version,1)

  async function verify(active,otherPair,access){
    assert.ok((await app.observe()).every(item=>item.ok))
    assert.equal((await buyer.api('order')).access,access)
    assert.equal((await other.api('order')).access,'closed')
    assert.ok((await other.api('progress')).progress===null)
    await checkProgress(buyer,saved)
    const full=active.full,allowed=access==='open'
    const protectedFiles=['', 'index.html',asset(full,'course'),asset(full,'lesson-11'),asset(full,'lesson-11','json'),asset(full,'lesson-49','json')]
    if(changed.full==='school')protectedFiles.push(asset(full,'school'))
    for(const file of protectedFiles){
      const path='/full/'+file
      await guest.file(path,401)
      await other.file(path,403)
      await buyer.file(path,allowed?200:403,allowed?join(full,file||'index.html'):null)
      if(file.startsWith('assets/'))await guest.file('/'+file,404)
    }
    const chapter='/full/'+asset(full,'lesson-11')
    await guest.request(chapter,401,'HEAD')
    await other.request(chapter,403,'HEAD')
    await buyer.request(chapter,allowed?200:403,'HEAD')
    await guest.file('/'+asset(otherPair.free,changed.free),404)
    await buyer.file('/full/'+asset(otherPair.full,changed.full),allowed?404:403)
  }
  await verify(previous,current,'waiting')
  app.switchTo(current)
  await verify(current,previous,'waiting')
  time=opens
  saved=await buyer.api('progress',{progress:progress(2),baseVersion:saved.version})
  assert.equal(saved.version,2)
  await verify(current,previous,'open')
  const before=app.release()
  assert.throws(()=>app.switchTo({free:previous.full,full:previous.free}))
  assert.throws(()=>app.switchTo({free:previous.free,full:current.full}))
  assert.deepEqual(app.release(),before)
  // The course edition labels alone cannot distinguish different web builds.
  await verify(current,previous,'open')
  app.switchTo(previous)
  await verify(previous,current,'open')
  app.switchTo(current)
  const refunded=await buyer.api('order/refund',{id:order.id})
  assert.equal(refunded.order.status,'refunded')
  await verify(current,previous,'closed')
  app.switchTo(previous)
  await verify(previous,current,'closed')
  const again=client(app.site)
  await again.login('first@example.test')
  await checkProgress(again,saved)
  assert.equal((await again.api('order')).access,'closed')
  await again.file('/full/'+asset(previous.full,'lesson-11'),403)
})

test('OPS-03 · текущая пара восстанавливается после имитации отказа сайта, главы и входа',async t=>{
  const app=await openRehearsal(pair('MVP_'))
  t.after(()=>app.close())
  const healthy=await app.observe()
  assert.ok(healthy.every(item=>item.ok))
  const failed=await app.observe({transport:(url,options)=>{
    const path=new URL(url).pathname
    return path==='/'||path.startsWith('/assets/lesson-3-')||path==='/api/login'
      ?new Response(null,{status:503}):fetch(url,options)
  }})
  const received=[...changes(healthy,failed),...changes(failed,failed),...changes(failed,await app.observe())]
  const names=['site','lesson','login']
  assert.deepEqual(received.map(x=>[x.name,x.state,x.result]),[
    ...names.map(name=>[name,'failure','http-503']),...names.map(name=>[name,'recovered','ok'])
  ])
  t.diagnostic(JSON.stringify(received))
})
