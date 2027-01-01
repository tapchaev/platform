// Synthetic messages only. No listener is bound and no agent or VM is started.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createAccountLink} from '../lab/practice-only/launcher/account-link.mjs'
import {catalogue} from '../lab/practice-only/launcher/course.mjs'
import {adapt} from '../lab/practice-only/desktop/adapt.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

const pair='00000000-0000-4000-8000-000000000001'
const ticket='x'.repeat(43),profile='aZ_-8',code='TEST2345',expires=Date.now()+180000
const waiting={state:'waiting',code,expires}
const consent={state:'confirm',pair,profile,expires}
const active={state:'active',pair,profile}
const task=tasks.find(t=>t.n===22)
const resultFor=lesson=>({passed:Object.keys(lesson.checks),installing:false,verified:!!lesson.restartCheck})
const live=async()=>true
function fixture(override={}){
  const events=[]
  const replies={start:waiting,refresh:consent,confirm:active,unlink:{state:'off'},
    begin:{ticket},result:{status:'confirmed'},...override}
  const link=createAccountLink({site:4173,fetch:async(url,params)=>{
    const op=url.split('/').pop(),body=JSON.parse(params.body)
    events.push({op,body})
    assert.equal(url,'http://127.0.0.1:4173/api/lab-device/'+op)
    assert.equal(params.method,'POST')
    assert.equal(params.redirect,'error')
    assert.equal(params.credentials,'omit')
    assert.deepEqual(params.headers,{'Content-Type':'application/json','X-Lab-Version':'1'})
    assert.ok(params.signal)
    const value=typeof replies[op]==='function'?await replies[op](body):replies[op]
    if(typeof value==='number')return Response.json({internal:'keep private'},{status:value})
    return Response.json(value)
  }})
  async function connect(){
    await link.manage('start')
    await link.manage('refresh')
    return link.manage('confirm')
  }
  return {link,connect,events,replies}
}

test('linking starts explicitly, exchanges one device key, shows only the short code and profile mark',async()=>{
  for(const site of [0,80,58618,58715,65536,'4173',null])assert.throws(()=>createAccountLink({site}))
  const {link,events,replies}=fixture({start:{...waiting,ticket,profile,pair,extra:'private'}})
  assert.deepEqual(link.view(),{state:'off'})
  assert.deepEqual(await link.manage('refresh'),{state:'off'})
  await assert.rejects(link.manage('confirm'),{status:409})
  assert.equal(events.length,0)
  assert.deepEqual(await link.manage('start'),waiting)
  const {key}=events[0].body
  assert.match(key,/^[a-zA-Z0-9_-]{43}$/)
  assert.deepEqual(await link.manage('refresh'),{state:'confirm',expires,profile})
  const copy=link.view()
  copy.profile='other'
  assert.equal(link.view().profile,profile)
  assert.deepEqual(await link.manage('confirm'),{state:'active',profile})
  await assert.rejects(link.manage('start'),{status:409})
  assert.deepEqual(await link.manage('unlink'),{state:'off'})
  assert.deepEqual(events,[{op:'start',body:{key}},{op:'refresh',body:{key}},
    {op:'confirm',body:{key,pair}},{op:'unlink',body:{key}}])
  replies.start=waiting
  await link.manage('start')
  assert.notEqual(events.at(-1).body.key,key)
})

test('bad replies cannot expose arbitrary fields or implicitly approve a different profile',async()=>{
  for(const reply of [{...waiting,code:'1AAAAAAA'},{...waiting,expires:'x'},active,{state:'unknown'},null]){
    const {link}=fixture({start:reply})
    await assert.rejects(link.manage('start'))
    assert.deepEqual(link.view(),{state:'off'})
  }
  for(const reply of [active,{...consent,profile:'private'},{...consent,pair:'bad'}]){
    const {link}=fixture({refresh:reply})
    await link.manage('start')
    await assert.rejects(link.manage('refresh'))
    assert.notEqual(link.view().state,'active')
  }
  const {link,replies}=fixture({start:{...waiting,expires:1}})
  assert.deepEqual(await link.manage('start'),{state:'off'})
  replies.start=waiting
  await link.manage('start')
  await link.manage('refresh')
  replies.confirm={...active,profile:'OTHER'}
  await assert.rejects(link.manage('confirm'),{status:409})
  assert.deepEqual(link.view(),{state:'off'})
})

test('all 47 lessons submit exactly their own keys with the matching action, number and lesson id',async()=>{
  const {link,connect,events,replies}=fixture()
  await connect()
  const key=events[0].body.key
  let restarted=0,total=0
  for(const lesson of tasks){
    const {n,id}=lesson,action=lesson.restartCheck?n===49?'verify-shop':'verify-restart':'check'
    const result={...resultFor(lesson),details:'private',boot:'local',time:Date.now(),badPhotos:[1]}
    if(lesson.restartCheck){
      restarted++
      const count=events.length
      await link.check(lesson,'check',async()=>result,live)
      assert.equal(link.view().last,undefined)
      assert.equal(events.length,count)
    }
    const status=n%2?'review':'confirmed'
    replies.result={status,ticket,profile:'private'}
    const output=await link.check(lesson,action,async()=>{
      assert.deepEqual(events.at(-1),{op:'begin',body:{key,n,id,action}})
      return result
    },async observed=>observed===result)
    assert.equal(output,result)
    assert.deepEqual(events.at(-1),{op:'result',body:{key,ticket,passed:result.passed}})
    assert.deepEqual(link.view(),{state:'active',profile,last:{n,status}})
    total+=result.passed.length
  }
  assert.deepEqual([tasks.length,restarted,total],[47,5,250])
})

test('local and automated runs keep working independently of account confirmation',async()=>{
  const {link,connect,events,replies}=fixture()
  const result=resultFor(task)
  let calls=0
  const run=async()=>{calls++;return result}
  assert.equal(await link.check(task,'check',run,live),result)
  assert.equal(events.length,0)
  assert.deepEqual(link.view().last,{n:22,status:'closed'})
  await connect()
  const length=events.length
  for(const action of ['boot','prepare','project-check','project-pages','switch','start'])
    assert.equal(await link.check(task,action,run,live),result)
  assert.equal(calls,7)
  assert.equal(events.length,length)
  const partial={...result,passed:result.passed.slice(1)}
  replies.result={status:'partial'}
  assert.equal(await link.check(task,'check',async()=>partial,live),partial)
  assert.deepEqual(link.view().last,{n:22,status:'partial'})
  await assert.rejects(link.check(task,'check',async()=>{throw Error('Local check failed')},live),/Local check failed/)
  assert.equal(events.at(-1).op,'begin')
  assert.equal(link.view().last,undefined)
})

test('incomplete installation, unknown or duplicate keys, stale VM state and unverified restart never reach result',async()=>{
  const {link,connect,events}=fixture()
  await connect()
  const complete=resultFor(task),final=tasks.find(t=>t.n===49)
  for(const [lesson,action,result,isLive] of [
    [task,'check',{...complete,installing:true},live],
    [task,'check',{...complete,passed:['extra']},live],
    [task,'check',{...complete,passed:[complete.passed[0],complete.passed[0]]},live],
    [task,'check',complete,async()=>false],
    [task,'check',complete,async()=>{throw Error('stale')}],
    [final,'verify-shop',{...resultFor(final),verified:false},live]
  ]){
    assert.equal(await link.check(lesson,action,async()=>result,isLive),result)
    assert.equal(events.at(-1).op,'begin')
    assert.deepEqual(link.view().last,{n:lesson.n,status:'offline'})
  }
  await link.check(final,'check',async()=>resultFor(final),live)
  assert.equal(link.view().last,undefined)
})

test('remote errors preserve local results and distinguish offline from missing rights',async()=>{
  for(const op of ['begin','result'])for(const problem of [401,403,409,500,()=>{throw Error('private')},{status:'invalid'}]){
    const {link,connect,events}=fixture({[op]:problem})
    await connect()
    let count=0
    const result=resultFor(task)
    assert.equal(await link.check(task,'check',async()=>{count++;return result},live),result)
    assert.equal(count,1)
    assert.equal(events.at(-1).op,op)
    assert.deepEqual(link.view().last,{n:22,status:[401,403,409].includes(problem)?'closed':'offline'})
    if(problem===401)assert.equal(link.view().state,'off')
  }
})

test('a late check never sends results for a new binding, unlink also works locally on failure',async()=>{
  for(const step of ['begin','run','live','result']){
    const {link,replies,connect,events}=fixture()
    await connect()
    async function switchAt(phase){
      if(phase!==step)return
      replies.unlink=503
      await assert.rejects(link.manage('unlink'),{status:503})
      assert.deepEqual(link.view(),{state:'off'})
      await connect()
    }
    replies.begin=async()=>{await switchAt('begin');return {ticket}}
    replies.result=async()=>{await switchAt('result');return {status:'confirmed'}}
    const result=resultFor(task)
    assert.equal(await link.check(task,'check',async()=>{await switchAt('run');return result},
      async()=>{await switchAt('live');return true}),result)
    assert.deepEqual(link.view(),{state:'active',profile})
    assert.equal(events.filter(x=>x.op==='result').length,step==='result'?1:0)
  }
})

// Feed the server's request handler directly. Do not start a socket or access the host.
function mockCatalogue(link){
  const server=catalogue(()=>{throw Error('wrong route')},async()=>({}),()=>link)
  const handle=server.listeners('request')[0]
  const origin='http://127.0.0.1:58618'
  return async(method,body,overrides={})=>{
    const headers={host:'127.0.0.1:58618','sec-fetch-site':'same-origin',
      ...method==='POST'?{origin,'content-type':'application/json','x-lab-version':'1'}:{},...overrides}
    const req={method,url:'/lab-account',headers,socket:{localPort:58618},
      async *[Symbol.asyncIterator](){yield typeof body==='string'?body:JSON.stringify(body)}}
    const out={}
    const res={setHeader(k,v){out[k]=v},writeHead(status){out.status=status},
      end(text){out.data=text?JSON.parse(text):null}}
    await handle(req,res)
    assert.equal(out['Cache-Control'],'no-store')
    assert.equal(out['Cross-Origin-Resource-Policy'],'same-origin')
    return out
  }
}

test('the catalogue accepts only its own four actions and exposes no secret or destination',async()=>{
  const {link,events,replies}=fixture()
  const call=mockCatalogue(link)
  const start={action:'start'}
  assert.equal((await mockCatalogue(null)('GET')).status,404)
  assert.deepEqual((await call('GET')).data,{state:'off'})
  assert.equal((await call('GET',null,{host:'127.0.0.1:4173'})).status,404)
  assert.equal((await call('GET',null,{'sec-fetch-site':'same-site'})).status,403)
  assert.equal((await call('HEAD')).status,405)
  for(const headers of [{origin:'http://127.0.0.1:4173'},{origin:undefined},{'sec-fetch-site':'cross-site'},
    {'x-lab-version':'wrong'},{'content-type':'text/plain'}])
    assert.equal((await call('POST',start,headers)).status,403)
  for(const body of ['','not json',null,[],{...start,key:'other'},{action:'result'},{action:'begin'},{action:'confirm',pair}])
    assert.equal((await call('POST',body)).status,400)
  assert.equal((await call('POST','a'.repeat(129))).status,413)
  assert.equal(events.length,0)
  assert.deepEqual((await call('POST',start)).data,waiting)
  assert.deepEqual((await call('POST',{action:'refresh'})).data,{state:'confirm',profile,expires})
  assert.deepEqual((await call('POST',{action:'confirm'})).data,{state:'active',profile})
  const count=events.length
  assert.deepEqual((await call('GET')).data,{state:'active',profile})
  assert.equal(events.length,count)
  replies.refresh=503
  const unavailable=await call('POST',{action:'refresh'})
  assert.equal(unavailable.status,503)
  assert.deepEqual(unavailable.data,{state:'active',profile})
  replies.refresh=401
  const invalid=await call('POST',{action:'refresh'})
  assert.equal(invalid.status,401)
  assert.deepEqual(invalid.data,{state:'off'})
})

test('practice adapter wires the actual returned grade only while all participating machines remain ready',async()=>{
  const source=readFileSync(new URL('../lab/pilot/server.mjs',import.meta.url),'utf8')
  const adapted=adapt('server.mjs',source,{web:58618,agent:58715,site:4173})
  assert.match(adapted,/checks\.set\(l\.n,result\)\s+return result/)
  assert.match(adapted,/return grade\(l,action!=='check',verified\)/)
  assert.match(adapted,/return grade\(l,false,true\)/)
  assert.match(adapted,/runAction\(action,l,m,body\)\.then\(/)
  const start=adapted.indexOf('let accountLink\n'),end=adapted.indexOf('function launch(body){')
  assert.ok(start>0&&end>start)
  const {link,events,connect}=fixture()
  const rows=task.ids.map((id,i)=>({id,epoch:'boot'+i,ready:true}))
  const get=id=>rows.find(r=>r.id===id)
  const seen=[],epoch=()=>rows.map(r=>r.epoch).join(';')
  const result={...resultFor(task),boot:epoch()},checks=new Map([[task.n,result]])
  const state={execute:async()=>result,checks,epoch,get,byID:get,bootID:async vm=>{seen.push(vm.id);return vm.epoch}}
  const code=adapted.slice(start,end).replace('export function connectAccount','function connectAccount')
  const api=runInNewContext(code+'\n;({connectAccount,runAction})',state)
  assert.throws(()=>api.connectAccount({site:4174,check(){}}))
  assert.equal(await api.runAction('check',task),result)
  assert.equal(events.length,0)
  api.connectAccount(link)
  assert.throws(()=>api.connectAccount(link))
  await connect()
  assert.equal(await api.runAction('prepare',task),result)
  assert.equal(events.length,3)
  assert.equal(await api.runAction('check',task),result)
  assert.deepEqual(seen,task.ids)
  assert.equal(link.view().last.status,'confirmed')
  state.bootID=async vm=>vm===rows[1]?'changed':vm.epoch
  assert.equal(await api.runAction('check',task),result)
  assert.equal(events.at(-1).op,'begin')
  assert.equal(link.view().last.status,'offline')
  rows[1].ready=false
  state.bootID=async vm=>vm.epoch
  await api.runAction('check',task)
  assert.equal(events.at(-1).op,'begin')
  rows[1].ready=true
  checks.set(task.n,{...result})
  await api.runAction('check',task)
  assert.equal(events.at(-1).op,'begin')
})
