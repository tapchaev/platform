// Inert DOM, fake clock and local request/response messages only. The Node
// catalogue's handler runs directly, with no sockets, browsers or VM imports.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createAccountLink} from '../lab/practice-only/launcher/account-link.mjs'
import {catalogue} from '../lab/practice-only/launcher/course.mjs'
import {practiceLinks,practiceTarget} from '../lab/practice-only/desktop/adapt.mjs'
import {tasks,groups} from '../lab/practice-only/desktop/tasks.mjs'

const read=name=>readFileSync(new URL('../lab/practice-only/desktop/'+name,import.meta.url),'utf8')
const html=read('client.html'),client=read('client.js')
const work=tasks.find(t=>t.n===22),restart=tasks.find(t=>t.n===49)
const code='KMTR75FD',profile='dL4q2',pair='00000000-0000-4000-8000-000000000001'
const ticket='j'.repeat(43),active={state:'active',profile}
function fixture({local=true,site=4173}={}){
  const target=practiceTarget([String(site),'58618','58715'])
  const page=practiceLinks(html,groups,tasks,target)
  const document={activeElement:null}
  const elements=new Map(),api=[],requests=[]
  for(const [,tag,id,rest] of page.matchAll(/<([a-z0-9]+)\b[^>]*\sid="([\w-]+)"([^>]*)>/g)){
    assert(!elements.has(id),'duplicate id '+id)
    const attrs=new Map()
    elements.set(id,{tag,id,textContent:'',href:/\bhref="([^"]+)"/.exec(rest)?.[1],hidden:/\bhidden\b/.test(rest),dataset:{},
      setAttribute(k,v){attrs.set(k,v)},removeAttribute(k){attrs.delete(k)},getAttribute:k=>attrs.get(k),
      focus(){document.activeElement=this},contains:el=>!!el&&el.id.startsWith('link-')&&el.id!=='link-toggle'})
  }
  function $(id){
    assert(elements.has(id),'missing #'+id)
    return elements.get(id)
  }
  const clock={at:1700000000000}
  const now=()=>clock.at
  const timers=new Map()
  class FakeDate extends Date{static now(){return now()}}
  const replies={
    start:{state:'waiting',code,expires:clock.at+600000},
    refresh:{state:'confirm',pair,profile,expires:clock.at+600000},
    confirm:{...active,pair,expires:clock.at+43200000},
    unlink:{state:'off'},begin:{ticket},result:{status:'review'}
  }
  const link=createAccountLink({site,now,fetch:async(url,init)=>{
    const action=url.split('/').pop()
    api.push({action,body:JSON.parse(init.body)})
    const answer=replies[action]
    if(typeof answer==='number')return Response.json({internal:'PRIVATE'},{status:answer})
    return Response.json({...answer,internal:'PRIVATE'})
  }})
  const handle=catalogue(()=>{throw Error('wrong path')},async()=>({}),()=>link).listeners('request')[0]
  let intercept
  const context={document,AbortSignal,Date:FakeDate,
    setTimeout(fn,delay){timers.set(fn,now()+delay);return fn},clearTimeout(fn){timers.delete(fn)},
    async fetch(url,init){
      const method=init.method||'GET'
      const body=init.body===undefined?undefined:JSON.parse(init.body)
      requests.push({url,method,body,init})
      if(intercept)return intercept()
      const headers={host:'127.0.0.1:58618','sec-fetch-site':'same-origin'}
      if(method==='POST')headers.origin='http://127.0.0.1:58618'
      for(const [k,v] of Object.entries(init.headers||{}))headers[k.toLowerCase()]=v
      const req={method,url,headers,socket:{localPort:58618},async *[Symbol.asyncIterator](){yield init.body}}
      const res={setHeader(){},writeHead(s){this.status=s},end(text){this.text=text}}
      await handle(req,res)
      return new Response(res.text,{status:res.status})
    }
  }
  const account=runInNewContext(client+'\npracticeAccount',context)($,site,local,n=>tasks.find(t=>t.n===n))
  function advance(ms){
    clock.at+=ms
    for(const [fn,time] of [...timers])if(time<=clock.at){timers.delete(fn);fn()}
  }
  function click(id){
    const button=$(id)
    assert.equal(button.hidden,false,'visible '+id)
    button.focus()
    return button.onclick()
  }
  const symbol=()=>$('link-first').textContent+$('link-rest').textContent
  async function connect(){
    await click('link-toggle')
    await click('link-main')
    await click('link-main')
    await click('link-main')
  }
  return {account,$,click,symbol,advance,connect,link,api,replies,requests,document,
    contents:()=>[...elements.values()].map(e=>e.textContent).join(' '),
    intercept(fn){intercept=fn}}
}

test('standalone catalogue has no account requests and does not restore marks from saved scores',async()=>{
  for(const local of [false,true]){
    const {account,$,requests,api}=fixture({local})
    assert.equal($('link-toggle').hidden,!local)
    assert.equal($('link-box').hidden,true)
    assert.equal($('delivery').hidden,true)
    await account.result(work,{verified:true,passed:6,total:6})
    assert.equal($('delivery').hidden,!local)
    if(local)assert.equal($('delivery').dataset.status,'local')
    account.leave()
    assert.equal($('delivery').hidden,true)
    assert.deepEqual([requests.length,api.length],[0,0])
  }
  assert.ok(html.indexOf('id="link-toggle"')<html.indexOf('href="@@WEBSITE@@/courses"'))
  assert.match(client,/const account=practiceAccount\(\$,site,local,byWork\)/)
  assert.match(client,/account\.result\(selected,saved\)/)
  assert.equal((html.match(/<input\b/g)||[]).length,1)
  assert.match(html,/<input id="query" type="search"/)
})

test('code, profile comparison, approval and unlink work end to end using only four catalogue actions',async()=>{
  const {$,click,api,requests,symbol,document,contents}=fixture()
  await click('link-toggle')
  assert.equal($('link-main').textContent,'Получить код')
  assert.equal(document.activeElement,$('link-title'))
  assert.equal($('link-profile').href,'http://127.0.0.1:4173/#/profile')
  assert.equal(api.length,0)
  await click('link-main')
  assert.equal(symbol(),code)
  assert.equal($('link-first').textContent,'KMTR')
  assert.match($('link-expires').textContent,/10 минут/)
  assert.equal($('link-main').textContent,'Проверить привязку')
  await click('link-main')
  assert.equal(symbol(),profile)
  assert.equal($('link-title').textContent,'Это твой профиль?')
  assert.equal($('link-main').textContent,'Да, связать')
  await click('link-main')
  assert.equal($('link-toggle').dataset.linked,'true')
  assert.match($('link-expires').textContent,/Привязка действует/)
  assert.doesNotMatch(contents(),/PRIVATE|00000000-0000|KMTR|75FD/)
  await click('link-unlink')
  assert.equal($('link-main').textContent,'Да, отвязать')
  await click('link-unlink')
  assert.equal($('link-toggle').dataset.linked,'true')
  await click('link-unlink')
  await click('link-main')
  assert.equal($('link-toggle').dataset.linked,'false')
  assert.equal(symbol(),'')
  assert.deepEqual(api.map(e=>e.action),['start','refresh','confirm','unlink'])
  assert.deepEqual(requests.filter(r=>r.method==='POST').map(r=>r.body),
    ['start','refresh','confirm','unlink'].map(action=>({action})))
  for(const {url,method,init} of requests){
    assert.equal(url,'/lab-account')
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.equal(init.cache,'no-store')
    if(method==='POST')assert.deepEqual({...init.headers},{'Content-Type':'application/json','X-Lab-Version':'1'})
    else assert.equal(init.body,undefined)
    assert.doesNotMatch(JSON.stringify(init),/PRIVATE|00000000-0000|KMTR|75FD|dL4q2/)
  }
  let prevented=false
  $('link-box').onkeydown({key:'Escape',preventDefault(){prevented=true}})
  assert(prevented&&$('link-box').hidden)
  assert.equal(document.activeElement,$('link-toggle'))
})

test('expired code is erased without a network request, cancellation and another binding remain available',async()=>{
  const {$,click,requests,symbol,advance,replies,api}=fixture()
  await click('link-toggle')
  await click('link-main')
  const count=requests.length
  advance(600000)
  assert.equal(requests.length,count)
  assert.equal(symbol(),'')
  assert.match($('link-alert').textContent,/истёк/)
  assert.equal($('link-main').textContent,'Получить код')
  replies.start.expires+=600000
  await click('link-main')
  assert.equal(symbol(),code)
  await click('link-unlink')
  assert.equal(symbol(),'')
  assert.equal(api.at(-1).action,'unlink')
})

test('a different active tab cannot silently substitute the profile being confirmed',async()=>{
  const {click,$,api,intercept,symbol}=fixture()
  await click('link-toggle')
  await click('link-main')
  await click('link-main')
  assert.equal(symbol(),profile)
  intercept(()=>Response.json({state:'confirm',profile:'abcde'}))
  await click('link-main')
  assert.equal(symbol(),'abcde')
  assert.match($('link-alert').textContent,/изменилось/)
  assert.deepEqual(api.map(e=>e.action),['start','refresh'])
})

test('partial, review, confirmed, denied and disconnected are distinct from a local check and a restart',async()=>{
  const {connect,account,link,click,$,replies,requests}=fixture()
  await connect()
  await click('link-close')
  const keys=Object.keys(work.checks)
  const submit=async(status,expected,partial=false)=>{
    replies.result=typeof status==='number'?status:{status}
    const result={installing:false,passed:partial?keys.slice(1):keys}
    await link.check(work,'check',async()=>result,async()=>true)
    await account.result(work,{passed:result.passed.length,total:keys.length})
    assert.equal($('delivery').dataset.status,expected)
    assert.equal($('link-box').hidden,true)
    assert.equal($('link-latest').textContent,'Работа № 21 · '+$('delivery-title').textContent)
  }
  await submit('partial','partial',true)
  await submit('review','review')
  assert.equal($('delivery-title').textContent,'Ждёт подтверждения')
  await submit('confirmed','confirmed')
  assert.equal($('delivery-title').textContent,'Зачтено на сайте')
  await account.result(tasks[0],{})
  assert.equal($('delivery').dataset.status,'local')
  await submit(403,'closed')
  await submit(503,'offline')
  const count=requests.length
  await account.result(restart,{verified:false})
  assert.equal($('delivery').dataset.status,'restart')
  assert.equal(requests.length,count)
  account.leave()
  assert.equal($('delivery').hidden,true)
})

test('unknown response text and a delayed response cannot disclose codes after leaving the view',async()=>{
  const {account,$,click,intercept,contents,symbol}=fixture()
  let resolve
  intercept(()=>new Promise(done=>{resolve=done}))
  const loading=click('link-toggle')
  account.leave()
  resolve(Response.json({state:'waiting',code,expires:1700000600000}))
  await loading
  assert.equal(symbol(),'')
  assert.equal($('link-box').hidden,true)
  intercept(()=>Response.json({state:'confirm',profile:'PRIVATE'}))
  await click('link-toggle')
  assert.equal(symbol(),'')
  assert.doesNotMatch(contents(),/PRIVATE/)
  assert.match($('link-alert').textContent,/недоступна/)
  intercept(()=>{throw Error('PRIVATE')})
  await click('link-main')
  assert.doesNotMatch(contents(),/PRIVATE/)
})

test('tester UI stays local until a click and marks both reads and changes for its own edition',async()=>{
  const {$,requests,api,click,symbol}=fixture({site:'tester'})
  for(const id of ['link-profile','delivery-profile'])
    assert.equal($(id).href,'https://cyberobarg.ru/full/#/profile')
  assert.deepEqual([requests.length,api.length],[0,0])
  await click('link-toggle')
  assert.deepEqual([requests.length,api.length],[1,0])
  assert.equal(requests[0].method,'GET')
  await click('link-main')
  assert.equal(symbol(),code)
  assert.deepEqual(api.map(row=>row.action),['start'])
  for(const {url,init} of requests){
    assert.equal(url,'/lab-account')
    assert.equal(init.headers['X-Lab-Edition'],'tester')
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.doesNotMatch(JSON.stringify(init),/cyberobarg|https:|KMTR|75FD|ticket|pair|key/)
  }
})
