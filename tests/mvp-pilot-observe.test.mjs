import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {observePilot} from '../tools/pilot-observe.mjs'
import {studentConsent,testerConsent} from '../school/owner.mjs'
import {contents} from '../tools/tester-package.mjs'

const cli=fileURLToPath(new URL('../tools/pilot-observe.mjs',import.meta.url))
const legacy='c14dbad0a872d6960ec1d0c7be01a96090560a4a'
const hash=(value,encoding='hex')=>createHash('sha256').update(value).digest(encoding)
const guest='<html>guest</html>',member='<html>full</html>'
const shared='{"asset":1}',privateBytes='{"asset":2}'
const open='/assets/lesson-3-'+hash(shared).slice(0,20)+'.json'
const closed='/assets/lesson-47-'+hash(privateBytes).slice(0,20)+'.json'
const marker='must-never-be-printed'
const student='/api/consent?student=1'
function policy(version,text=version==='pilot-1'?testerConsent.text:studentConsent.text){
  const data={version,text}
  return {...data,digest:hash(JSON.stringify(data),'base64url')}
}

// Use the packager's real file inventory format, with disposable bytes only.
function release(t,revision='local',extra){
  const dir=mkdtempSync(join(tmpdir(),'pilot-observe-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const manifest={revision,editions:{free:{edition:'a'.repeat(10),sha256:hash(guest)},
    full:{edition:'b'.repeat(10),sha256:hash(member)}},trees:{}}
  function write(file,value){
    const path=join(dir,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,value)
  }
  for(const name of ['public/web','app/free/web','app/full/web']){
    write(name+'/index.html',name==='app/full/web'?member:guest)
    write(name+open,shared)
  }
  write('app/full/web'+closed,privateBytes)
  if(extra)write('app/extra.txt',extra)
  for(const [name,folder] of [['site','public'],['accounts','app']]){
    write(folder+'/.revision',revision+'\n')
    const tree=contents(join(dir,folder))
    write(folder+'/files.sha256',tree)
    manifest.trees[name]=hash(tree)
  }
  write('manifest.json',JSON.stringify(manifest))
  return dir
}

async function stand(t,registration,overrides={}){
  const requests=[]
  const routes={
    '/':[200,guest,'text/html'],[open]:[200,shared],'/full/':[401],['/full'+closed]:[401],[closed]:[404],
    '/healthz':[200,'ok\n','text/plain'],'/api/readyz':[200,{ok:true}],
    '/api/me':[200,registration?{in:false,registration,tester:false}:{in:false}],
    '/api/consent':[200,policy('pilot-1')],[student]:registration?[200,policy('student-2')]:[404],
    '/api/login':registration?.yandex?[403,{error:'consent'}]:[404],'/api/order':[404],'/install':[404],
    ...overrides
  }
  const server=createServer((req,res)=>{
    requests.push({method:req.method,url:req.url,headers:req.headers})
    const route=routes[req.url]??[500]
    if(typeof route==='function')return route(res)
    const [status,data,type='application/json',headers]=route
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8',...headers})
    res.end(typeof data==='string'?data:JSON.stringify(data))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close()})
  return {port:server.address().port,requests}
}
const failures=report=>report.checks.filter(row=>!row.ok).map(row=>[row.name,row.result])

test('one guest pass, exact invitation or provider mode, no credentials or writes',async t=>{
  const bundle=release(t)
  for(const [mode,providers] of [['off',null],['email',{email:true,yandex:false}],
    ['yandex',{email:false,yandex:true}],['both',{email:true,yandex:true}]]){
    const {port,requests}=await stand(t,providers)
    const report=await observePilot(bundle,mode,{port})
    assert.deepEqual(failures(report),[])
    assert.equal(report.ok,true)
    assert.equal(report.local,true)
    assert.equal(report.registration,mode)
    for(const text of [marker,testerConsent.text,studentConsent.text])assert.ok(!JSON.stringify(report).includes(text))
    assert.deepEqual(requests.map(r=>r.method+' '+r.url),['GET /','GET '+open,'HEAD /full/','HEAD /full'+closed,
      'HEAD '+closed,'GET /healthz','GET /api/readyz','GET /api/me','GET /api/consent','GET '+student,
      'GET /api/login','GET /api/order','HEAD /install'])
    for(const {headers} of requests){
      assert.equal(headers.host,'127.0.0.1:'+port)
      assert.equal(headers['accept-encoding'],'identity')
      for(const field of ['cookie','authorization','origin','x-profile'])assert.ok(!(field in headers))
    }
  }
})

test('only the original invitation release returns the pilot policy for the student query',async t=>{
  const {port}=await stand(t,null,{[student]:[200,policy('pilot-1')]})
  assert.equal((await observePilot(release(t,legacy),'off',{port})).ok,true)
  assert.deepEqual(failures(await observePilot(release(t,'b'.repeat(40)),'off',{port})),[['student-consent','http-200']])
  const other=await stand(t,null,{[student]:[200,policy('student-1')]})
  assert.deepEqual(failures(await observePilot(release(t,legacy),'off',other)),[['student-consent','invalid']])
})

test('provider loss, unexpected registration and stale or mixed policy are failures',async t=>{
  const bundle=release(t),off=await stand(t,null)
  assert.deepEqual(failures(await observePilot(bundle,'both',off)),
    [['profile','invalid'],['student-consent','http-404'],['login','http-404']])
  const one=await stand(t,{email:false,yandex:true})
  const stale=await stand(t,{email:false,yandex:true},{[student]:[200,policy('student-1')]})
  assert.deepEqual(failures(await observePilot(bundle,'yandex',stale)),[['student-consent','invalid']])
  const changed=await stand(t,{email:false,yandex:true},{
    '/api/consent':[200,policy('pilot-1',marker)],[student]:[200,policy('student-2',marker)]})
  const mismatched=await observePilot(bundle,'yandex',changed)
  assert.deepEqual(failures(mismatched),[['pilot-consent','invalid'],['student-consent','invalid']])
  assert.ok(!JSON.stringify(mismatched).includes(marker))
  assert.deepEqual(failures(await observePilot(bundle,'both',one)),[['profile','invalid']])
  assert.deepEqual(failures(await observePilot(bundle,'off',one)),
    [['profile','invalid'],['student-consent','http-200'],['login','http-403']])
  const bad=await stand(t,{email:true,yandex:true},{'/api/consent':[200,{...policy('pilot-1'),text:'changed'}],
    [student]:[200,policy('pilot-1')],'/api/login':[403,{error:'unrelated'}]})
  assert.deepEqual(failures(await observePilot(bundle,'both',bad)),
    [['pilot-consent','invalid'],['student-consent','invalid'],['login','invalid']])
})

test('wrong hashes, accidental publication and blocked recovery fail separately',async t=>{
  const host=await stand(t,null,{'/':[200,member,'text/html'],[open]:[200,'{}'],'/full/':[200],
    ['/full'+closed]:[200],[closed]:[200],'/api/readyz':[503,{ok:false}],'/api/order':[200],'/install':[200]})
  const report=await observePilot(release(t),'off',host)
  assert.equal(report.ok,false)
  assert.deepEqual(failures(report),[['site','invalid'],['open','invalid'],['full','http-200'],
    ['protected','http-200'],['public-copy','http-200'],['ready','http-503'],['order','http-200'],['install','http-200']])
})

test('bounded body and timeout include the period after receiving headers',async t=>{
  const {port}=await stand(t,null,{'/api/readyz':res=>{
    res.writeHead(200,{'Content-Type':'application/json'})
    res.write('{"ok":')
  },'/api/consent':[200,'x'.repeat(65537)],'/api/me':[200,marker]})
  const report=await observePilot(release(t),'off',{port,timeout:500})
  assert.deepEqual(failures(report),[['ready','timeout'],['profile','invalid'],['pilot-consent','too-large']])
  assert.equal(report.timeoutMs,500)
  assert.equal(report.checks.find(c=>c.name==='ready').headersReceived,true)
  assert.ok(!JSON.stringify(report).includes(marker))
})

test('a guest timeout before the first response is distinguishable from a stalled body',async t=>{
  const {port}=await stand(t,null,{'/healthz':()=>{}})
  const report=await observePilot(release(t),'off',{port,timeout:500})
  const health=report.checks.find(c=>c.name==='health')
  assert.equal(health.result,'timeout')
  assert.equal(health.headersReceived,false)
  assert.ok(Date.parse(report.startedAt)<=Date.parse(report.finishedAt))
})

async function run(...args){
  try{
    const result=await promisify(execFile)(process.execPath,[cli,...args],{timeout:10000,env:{}})
    return {...result,code:0}
  }catch({code,stdout,stderr}){return {code,stdout,stderr}}
}
test('CLI follows no redirects, fails on cookies and never logs headers, URLs or response text',async t=>{
  const bundle=release(t),{port,requests}=await stand(t,null,{
    '/api/me':[200,{in:false},'application/json',{'Set-Cookie':'token='+marker}],
    '/api/login':[303,marker,'text/plain',{Location:'/'+marker}]})
  const result=await run(bundle,'--registration','off','--local-port',String(port))
  assert.equal(result.code,1)
  assert.ok(!JSON.stringify(result).includes(marker))
  assert.deepEqual(failures(JSON.parse(result.stdout)),[['profile','cookie'],['login','http-303']])
  assert.ok(requests.every(r=>!r.headers.cookie&&!r.url.includes(marker)))
  const normal=await stand(t,null)
  assert.equal((await run(bundle,'--registration','off','--local-port',String(normal.port))).code,0)
})

test('reject a stale bundle, invalid port, arbitrary target or missing explicit mode before HTTP',async t=>{
  const bundle=release(t),{port,requests}=await stand(t,null)
  const mode=['--registration','off'],local=['--local-port',String(port)]
  for(const args of [[],[...mode,'--local-port','65536'],[...mode,'--local-port','1234@'+marker],
    [...mode,'--url','http://127.0.0.1:'+port],['--registration','auto',...local],[...mode,...local,...local]]){
    const result=await run(bundle,...args)
    assert.equal(result.code,2)
    assert.ok(!result.stderr.includes(bundle)&&!result.stderr.includes(marker))
  }
  writeFileSync(join(bundle,'app/files.sha256'),marker)
  assert.equal((await run(bundle,...mode,...local)).code,2)
  assert.equal(requests.length,0)
})

test('a local build cannot target production or claim an incompatible registration mode',async t=>{
  const blocked=t.mock.method(globalThis,'fetch',()=>{throw Error('Network disabled')})
  await assert.rejects(observePilot(release(t),'off'),/манифест/)
  await assert.rejects(observePilot(release(t,legacy),'email'),/манифест/)
  assert.equal(blocked.mock.callCount(),0)
})

test('one failure, no duplicate, then recovery from consecutive reports of the same pilot',async t=>{
  let ready=true
  const bundle=release(t),previous=join(bundle,'previous.json')
  const {port,requests}=await stand(t,{email:false,yandex:true},{'/api/readyz':res=>{
    res.writeHead(ready?200:503,{'Content-Type':'application/json'})
    res.end(ready?'{"ok":true}':marker)
  }})
  const args=[bundle,'--registration','yandex','--local-port',String(port)]
  let last
  for(const [up,states] of [[true,[]],[false,['failure']],[false,[]],[true,['recovered']]]){
    ready=up
    const {code,stdout}=await run(...args,...(last?['--previous',previous]:[]))
    assert.equal(code,up?0:1)
    assert.ok(!stdout.includes(marker))
    const report=JSON.parse(stdout)
    assert.ok(report.startedAt<=report.finishedAt)
    assert.deepEqual(report.alerts.map(c=>[c.name,c.state]),states.map(s=>['ready',s]))
    if(last)assert.ok(last.finishedAt<=report.startedAt)
    writeFileSync(previous,stdout)
    last=report
  }
  const other=await stand(t,{email:false,yandex:true})
  const seen=requests.length
  for(const [dir,localPort] of [[bundle,other.port],[release(t,'local','different'),port]]){
    await assert.rejects(observePilot(dir,'yandex',{port:localPort,previous}))
  }
  const first=patch=>[{...last.checks[0],...patch},...last.checks.slice(1)]
  for(const change of [{local:false},{registration:'both'},{revision:'f'.repeat(40)},
    {finishedAt:'2099-01-01T10:00:00.000Z'},{checks:[]},{checks:first({ok:'true'})},
    {ok:false,checks:first({ok:false,result:''})},{ok:false,checks:first({ok:false,result:'http-200'})},
    {checks:first({headersReceived:false})},{checks:first({expectedStatus:401})},{checks:last.checks.slice(1)}]){
    writeFileSync(previous,JSON.stringify({...last,...change,private:marker}))
    const result=await run(...args,'--previous',previous)
    assert.equal(result.code,2)
    assert.ok(!JSON.stringify(result).includes(marker))
  }
  assert.equal(requests.length,seen)
  assert.equal(other.requests.length,0)
})
