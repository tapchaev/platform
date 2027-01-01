import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,renameSync,symlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {gzipSync} from 'node:zlib'
import {trialTag} from '../school/trial-offer.mjs'
import {recordPair} from '../tools/mvp-edition.mjs'
import {openRehearsal,changes} from '../tools/mvp-observe.mjs'
import {previewMvp} from '../tools/mvp-preview.mjs'

// A few bytes per lesson. The real release pairs are tested separately.
function pair(t,n=1,{stale=false,revision=n,different=false}={}){
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-ops-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  function edition(kind){
    const folder=join(root,kind,'web')
    mkdirSync(join(folder,'assets'),{recursive:true})
    const files=[]
    function asset(stem,ext,text){
      const name=stem+'-'+createHash('sha256').update(text).digest('hex').slice(0,20)+'.'+ext
      writeFileSync(join(folder,'assets',name),text)
      files.push(name)
      return 'assets/'+name
    }
    const school=asset('school','js','const school='+n)
    for(let i=1;i<=(kind==='free'?4:49);i++){
      const line=i===11?'Реплика '+revision:different&&kind==='full'&&i===4?'Старая реплика':'Пример'
      asset('lesson-'+i,'json',JSON.stringify({brief:'Занятие '+i,dialogue:[line],project:'пример'}))
    }
    if(kind==='full')asset('lesson-11','js','export default '+n)
    const links=files.filter(name=>name.startsWith('lesson-'))
    if(stale&&kind==='free')links.push('lesson-11-00000000000000000000.json')
    const course=asset('course','js','const course='+JSON.stringify({kind,revision,links}))
    writeFileSync(join(folder,'.generated.json'),JSON.stringify(files))
    const id=String(n).padStart(10,'0')
    writeFileSync(join(folder,'index.html'),'<meta name="course-edition" content="'+id+'"><meta name="course-access" content="'+kind+'"><meta name="course-offer" content="'+trialTag+'">'+
      '<script src="'+school+'"></script><script src="'+course+'"></script>')
    return folder
  }
  const pair={free:edition('free'),full:edition('full')}
  if(!stale)recordPair(pair)
  return pair
}
async function stand(t){
  const app=await openRehearsal(pair(t))
  t.after(()=>app.close())
  return app
}
test('OPS-02 · откат к другому составу условий не меняет текущий выпуск',async t=>{
  const app=await stand(t)
  const installed=app.release(),earlier=pair(t,2)
  for(const name of ['free','full']){
    const index=join(earlier[name],'index.html')
    writeFileSync(index,readFileSync(index,'utf8').replace(trialTag,'0'.repeat(64)))
  }
  assert.throws(()=>app.switchTo(earlier),/stale course offer/)
  assert.deepEqual(app.release(),installed)
})

test('OPS-02 · замена проверяется до переключения, ошибочная пара не вытесняет действующую',async t=>{
  const app=await stand(t)
  const target=pair(t,2),bad=pair(t,3)
  const old=app.release()
  assert.throws(()=>app.switchTo({free:target.full,full:target.free}))
  assert.throws(()=>app.switchTo({free:target.free,full:bad.full}))
  const staleLinks=pair(t,4,{stale:true})
  assert.throws(()=>app.switchTo(staleLinks),/Stale course links/)
  const gzip=join(bad.full,'index.html.gz')
  writeFileSync(gzip,gzipSync('stale'))
  assert.throws(()=>app.switchTo(bad))
  rmSync(gzip)
  const manifest=join(bad.free,'.generated.json')
  const entries=JSON.parse(readFileSync(manifest))
  writeFileSync(manifest,JSON.stringify([...entries,'extra.json']))
  assert.throws(()=>app.switchTo(bad))
  writeFileSync(manifest,JSON.stringify(entries))
  writeFileSync(join(bad.free,'assets',entries[0]),'stale')
  assert.throws(()=>app.switchTo(bad))
  assert.deepEqual(app.release(),old)
  assert.ok((await app.observe()).every(item=>item.ok))
  app.switchTo(target)
  assert.notDeepEqual(app.release(),old)
  assert.ok((await app.observe()).every(item=>item.ok))
})

test('OPS-02 · в одном корне смешаны два выпуска с одинаковыми метками и условиями',async t=>{
  const app=await stand(t),old=app.release()
  assert.throws(()=>pair(t,2,{different:true}),/Different shared lessons/)
  const candidate=pair(t,2),other=pair(t,2,{revision:3})
  const file=join(candidate.free,'../../PAIR.json')
  async function rejected(){
    assert.throws(()=>app.switchTo(candidate),/PAIR\.json/)
    for(const start of [()=>openRehearsal(candidate),()=>previewMvp({editions:candidate})]){
      await assert.rejects(async()=>{
        const unexpected=await start()
        await unexpected.close()
      },/PAIR\.json/)
    }
    assert.deepEqual(app.release(),old)
  }
  for(const kind of ['free','full']){
    const saved=candidate[kind]+'.saved'
    renameSync(candidate[kind],saved)
    renameSync(other[kind],candidate[kind])
    await rejected()
    assert.throws(()=>recordPair(candidate),{code:'EEXIST'})
    renameSync(candidate[kind],other[kind])
    renameSync(saved,candidate[kind])
  }
  renameSync(file,file+'.saved')
  await rejected()
  symlinkSync(file+'.saved',file)
  await rejected()
  rmSync(file)
  renameSync(file+'.saved',file)
  assert.ok((await app.observe()).every(item=>item.ok))
  app.switchTo(candidate)
  assert.notDeepEqual(app.release(),old)
  const preview=await previewMvp({editions:candidate})
  try{assert.ok((await fetch(preview.site+'/')).ok)}finally{await preview.close()}
})

test('OPS-03 · учебный получатель видит отказ и восстановление каждого узла без тел, адресов и сеансов',async t=>{
  const app=await stand(t),seen=[]
  const healthy=await app.observe()
  assert.ok(healthy.every(x=>x.ok&&x.ms>=0))
  assert.deepEqual(healthy.map(x=>x.name),['site','school','course','lesson','api','ready','profile','login','access'])
  assert.deepEqual(changes([],healthy),[])
  const simulated=async(url,options)=>{
    const target=new URL(url)
    assert.equal(target.origin,app.site)
    assert.equal(options.redirect,'manual')
    seen.push(target.pathname)
    if(target.pathname==='/')return new Response('private failure details',{status:503})
    if(target.pathname==='/api/login')return Response.redirect('https://example.invalid/?secret=hidden',303)
    if(target.pathname.includes('lesson-3-'))return new Response('{}',{headers:{'Content-Type':'application/json'}})
    if(target.pathname==='/api/healthz')throw Error('profile=private')
    if(target.pathname==='/api/readyz')return Response.json({ok:false},{status:503})
    if(target.pathname==='/full/')return new Response('unexpected access')
    return fetch(url,options)
  }
  const outage=await app.observe({transport:simulated})
  const inbox=[]
  inbox.push(...changes(healthy,outage),...changes(outage,outage))
  assert.deepEqual(inbox.map(x=>[x.name,x.state]),['site','lesson','api','ready','login','access'].map(name=>[name,'failure']))
  assert.ok(seen.includes('/api/login'))
  assert.ok(!seen.includes('/authorize'))
  inbox.push(...changes(outage,await app.observe()))
  assert.equal(inbox.length,12)
  assert.deepEqual(inbox.slice(6).map(x=>x.state),Array(6).fill('recovered'))
  assert.doesNotMatch(JSON.stringify({inbox,outage}),/private|hidden|secret|example\.invalid|cookie|127\.0\.0\.1|authorize|@/i)
})

test('OPS-03 · истёкший срок ответа и ошибку согласия видно отдельно, переходы по ссылкам запрещены',async t=>{
  const app=await stand(t)
  let loginRequests=0
  const transport=async(url,opts)=>{
    const path=new URL(url).pathname
    if(path==='/api/consent')return new Response('{}',{headers:{'Content-Type':'application/json'}})
    if(path==='/api/login')loginRequests++
    if(path==='/api/me')return new Promise((resolve,reject)=>{
      opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true})
    })
    return fetch(url,opts)
  }
  const items=await app.observe({transport,timeout:250})
  assert.equal(items.find(x=>x.name==='profile').result,'timeout')
  assert.equal(items.find(x=>x.name==='login').result,'invalid')
  assert.equal(loginRequests,0)
  assert.ok(items.some(x=>x.name==='access'&&x.ok))
})
