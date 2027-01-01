// Functional smoke test only. Five isolated learner histories and two stale
// tabs, using the pilot's HTTP handlers and a new on-disk database.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {createServer,request} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openBase} from '../server/accounts.mjs'
import {createTesterSite} from '../server/tester-site.mjs'
import {inviteDigest} from '../server/testers.mjs'
import {runTesterAdmin} from '../server/tester-admin.mjs'

const root=process.env.PILOT_DIR
if(!root)throw Error('PILOT_DIR must contain free/web and full/web')
const free=join(root,'free','web'),full=join(root,'full','web')
const pepper=randomBytes(48).toString('base64url'),promo=randomBytes(24).toString('hex')
const settings={campaign:'pilot-2027',invite:inviteDigest(pepper,promo),limit:5}
const directory=mkdtempSync(join(tmpdir(),'pilot-parallel-')),file=join(directory,'accounts.db')
const admin=action=>runTesterAdmin([action,'--db',file])
const host='127.0.0.1',path='cyborg.linux.path.v1',display='cyborg.linux.display.v1'
const net='cyborg.linux.net.v1',app='cyborg.linux.app.v1',begin=Date.now()-60000
let db,api,socket,site
async function start(){
  db=openBase(file)
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal')
  socket=createServer()
  socket.listen(0,host)
  await once(socket,'listening')
  site='http://'+host+':'+socket.address().port
  api=createTesterSite({site,free,full,db,settings,pepper})
  socket.on('request',(req,res)=>api.emit('request',req,res))
  assert.equal((await call('readyz')).data.ok,true)
}
async function stop(){
  if(socket?.listening){
    const closed=once(socket,'close')
    socket.close()
    socket.closeAllConnections()
    await closed
  }
  api?.close()
  if(db?.isOpen)db.close()
  api=socket=db=undefined
}
function call(endpoint,{cookie,profile}={},method='GET',data,status=200,hold){
  const body=data?JSON.stringify(data):''
  const headers={origin:site,...(cookie?{cookie}:{}),...(profile?{'X-Profile':profile}:{}),
    ...(body?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}:{})}
  return new Promise((resolve,reject)=>{
    const req=request(site+'/api/'+endpoint,{method,headers,agent:false},res=>{
      let text=''
      res.setEncoding('utf8')
      res.on('data',part=>text+=part)
      res.once('error',reject)
      res.once('end',()=>{
        try{
          assert.equal(res.statusCode,status,method+' '+endpoint)
          assert.match(res.headers['cache-control'],/no-store/)
          const cookie=res.headers['set-cookie']?.[0]?.split(';')[0]
          resolve({data:text?JSON.parse(text):null,cookie})
        }catch(e){reject(e)}
      })
    })
    req.once('error',reject)
    req.setTimeout(8000,()=>req.destroy(Error('Local request timed out')))
    if(!hold)return req.end(body)
    req.flushHeaders()
    hold.then(()=>{if(!req.destroyed)req.end(body)})
  })
}
// The production request listener has already started reading every PUT
// when we release their bodies. One write per profile per round.
async function overlap(writes){
  const gate=Promise.withResolvers(),received=new Set()
  function observe(req){
    if(req.method!=='PUT'||req.url!=='/api/progress')return
    received.add(req.socket)
    if(received.size===writes.length)gate.resolve()
  }
  socket.on('request',observe)
  try{
    const responses=await Promise.all(writes.map(({who,body})=>call('progress',who,'PUT',body,200,gate.promise)))
    assert.equal(received.size,writes.length)
    return responses.map(r=>r.data)
  }finally{socket.off('request',observe);gate.resolve()}
}
const read=async who=>(await call('progress',who)).data
const decode=row=>JSON.parse(row.progress).data
const packet=(version,data)=>({baseVersion:version,progress:JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:Date.now(),data})})
const ids=(index,round,first)=>Array.from({length:round},(_,k)=>first+index+5*k)
function sample(index,round){
  const linux=ids(index,round,3),networks=ids(index,round,1)
  return {
    [display]:{name:'student-'+index},
    [path]:{history:linux.map(id=>({id,time:begin+id}))},
    [net]:{done:Object.fromEntries(networks.map(id=>[id,begin+id]))},
    [app]:{done:round===3?{[1+index%3]:begin+40}:{}}
  }
}
function check(row,index,round){
  const data=decode(row),expected=sample(index,round)
  assert.equal(row.version,round)
  assert.deepEqual(data[path].history,expected[path].history)
  assert.deepEqual(data[net].done,expected[net].done)
  // Untouched tracks are omitted by the normal browser backup merge.
  assert.deepEqual(data[app]?.done??{},expected[app].done)
  assert.deepEqual(data[display],expected[display])
}

try{
  await start()
  const {data:policy}=await call('consent')
  const enroll=(action,body,status=200)=>call('tester/'+action,{},'POST',{...body,remember:true,consent:policy.version,digest:policy.digest},status)
  const early=await enroll('prepare',{promo})
  const late=await enroll('prepare',{promo})
  admin('pause')
  await enroll('prepare',{promo},409)
  await enroll('create',{key:early.data.key},409)
  admin('resume')
  await enroll('create',{key:late.data.key},409)
  assert.equal(admin('status').issued,0)
  const people=await Promise.all(Array.from({length:5},async(_,index)=>{
    const {data:{key}}=await enroll('prepare',{promo})
    const {cookie}=await enroll('create',{key})
    const {data:me}=await call('me',{cookie})
    assert.ok(me.in&&me.profile&&cookie)
    assert.equal(me.version,0)
    return {index,cookie,profile:me.profile,key}
  }))
  assert.equal(new Set(people.map(p=>p.profile)).size,5)
  admin('pause')
  for(let round=1;round<=3;round++){
    const order=[...people.slice(round),...people.slice(0,round)]
    const writes=order.map(who=>({who,body:packet(round-1,sample(who.index,round))}))
    const results=await overlap(writes)
    results.forEach((row,i)=>check(row,order[i].index,round))
  }
  const snapshots=await Promise.all(people.map(read))
  snapshots.forEach((row,i)=>check(row,i,3))
  console.log('OK 5 distinct profiles, 3 overlapping rounds of 5 PUTs, separate Linux, network and app histories')

  // Two tabs share the same cookie and base version. Neither can silently
  // replace settings from the newer revision; both lesson results must survive.
  const who=people[0],base=snapshots[0]
  const tabs=[40,41].map((id,i)=>{
    const data=decode(base)
    data[path].history.push({id,time:begin+id})
    data[path].steps[49]=i?6:2
    data[display].name='tab-'+i
    return {who,body:packet(base.version,data)}
  })
  const results=await overlap(tabs)
  assert.deepEqual(results.map(r=>r.version).sort(),[4,5])
  const winner=results.findIndex(r=>r.version===4)
  const merged=await read(who),data=decode(merged)
  assert.equal(merged.version,5)
  assert.deepEqual(data[path].history.map(row=>row.id),[3,8,13,40,41])
  assert.equal(data[path].steps[49],6)
  assert.equal(data[display].name,'tab-'+winner)
  assert.deepEqual((await call('progress',who,'PUT',tabs[winner].body)).data,merged)
  await call('progress',{...who,profile:people[1].profile},'PUT',tabs[0].body,409)
  snapshots[0]=merged
  assert.deepEqual(await Promise.all(people.map(read)),snapshots)
  console.log('OK competing tabs produced revisions 4 and 5, stale replay idempotent, wrong profile rejected')

  await stop()
  await start()
  assert.equal(admin('status').paused,true)
  for(const person of people){
    const {cookie}=await enroll('login',{key:person.key})
    const {data:me}=await call('me',{cookie})
    assert.ok(me.in&&me.profile===person.profile&&cookie!==person.cookie)
    const fresh={cookie,profile:me.profile}
    assert.deepEqual(await read(fresh),snapshots[person.index])
    const {data:{outcome}}=await call('lab',fresh)
    assert.equal(outcome.browser.done,person.index===0?9:7)
    assert.equal(outcome.practice.done,0)
  }
  admin('resume')
  await enroll('prepare',{promo},409)
  assert.equal(admin('status').remaining,0)
  console.log('OK interrupted offers invalidated, paused enrollment preserves progress and sign-in across restart, reopening adds no seats')
  for(const table of ['users','tester_grants','progress'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,5)
  assert.equal(db.prepare('SELECT issued FROM tester_counts').get().issued,5)
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined)
  console.log('OK HTTP service and file reopened, 5 fresh logins, exact revisions 5/3/3/3/3, 5 seats, SQLite integrity')
}finally{
  try{await stop()}finally{rmSync(directory,{recursive:true,force:true})}
}
