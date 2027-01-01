// Fixed tester target. No network, listeners, runtime packaging or VM imports.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import {practiceLinks,practiceTarget,adapt} from '../lab/practice-only/desktop/adapt.mjs'
import {tasks,groups} from '../lab/practice-only/desktop/tasks.mjs'
import {catalogue} from '../lab/practice-only/launcher/course.mjs'
import {createAccountLink} from '../lab/practice-only/launcher/account-link.mjs'

const read=path=>readFileSync(new URL('../lab/'+path,import.meta.url),'utf8')
const host='https://cyberobarg.ru'
const address=host+'/full/#'
const local='http://127.0.0.1:4173/#'
const target=site=>practiceTarget([site,'58618','58715'])

test('only explicit tester or a distinct loopback port can be a compiled site',()=>{
  const testing=target('tester'),regular=target('4173')
  assert.deepEqual(testing.config,{web:58618,agent:58715,site:'tester',protocol:'daymayr-practice-47-v1-58618-58715-tester'})
  assert.deepEqual(regular.config,{web:58618,agent:58715,site:4173,protocol:'daymayr-practice-47-v1-58618-58715'})
  for(const site of [host,host+'/',address,'https://other.invalid','http://127.0.0.1:4173','tester/',' TESTER','TESTER','tester ','','58618','58715','80','65536']){
    assert.throws(()=>target(site))
    assert.throws(()=>createAccountLink({site}))
  }
  for(const args of [[],['tester','58618','58618'],['tester','58618','58715',host],['tester',host,'58715']])
    assert.throws(()=>practiceTarget(args))
})

test('all 47 lessons, both profile links and the course open the correct edition with no external resources',()=>{
  const template=read('practice-only/desktop/client.html')
  for(const [site,base,suffix] of [['tester',address,'?lab=1'],['4173',local,'']]){
    const html=practiceLinks(template,groups,tasks,target(site))
    const links=[...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)]
    const expected=[base+'/courses',base+'/profile',base+'/profile',...tasks.map(({id})=>base+'/lesson/'+id+suffix)]
    assert.equal(tasks.length,47)
    assert.equal(new Set(expected).size,49)
    assert.deepEqual(links.map(([,url])=>url).sort(),expected.sort())
    for(const [tag] of links)assert.match(tag,/target="_blank" rel="noopener noreferrer"/)
    for(const {n,id} of tasks){
      const text=html.split('<li data-work="'+n+'" data-lesson="'+id+'">')[1].split('</li>')[0]
      assert.ok(text.includes('href="'+base+'/lesson/'+id+suffix+'"'))
    }
    assert.ok(html.includes(site==='tester'?'Тестовая версия · cyberobarg.ru':'Локальное приложение'))
    assert.match(html,/<meta http-equiv="x-dns-prefetch-control" content="off">/)
    assert.doesNotMatch(html,/<(?:img|link|iframe|script|source|object)\b[^>]*(?:src|href|data)="https?:/i)
    if(site!=='tester')assert.doesNotMatch(html,/cyberobarg/)
    else assert.doesNotMatch(html,/127\.0\.0\.1:4173/)
  }
  const client=read('practice-only/desktop/client.js')
  assert.deepEqual([...client.matchAll(/\bfetch\(([^,)]*)/g)].map(([,url])=>url).sort(),["'/lab-account'","'/lab-status'"])
  assert.doesNotMatch(client,/https:|cyberobarg|api\/lab-device/)
  const generator=read('practice-only/desktop/generate.mjs')
  assert.match(generator,/frame-src http:\/\/127\.0\.0\.1:\$\{agent\}; connect-src 'self'; base-uri 'none'; form-action 'none'/)
  assert.match(generator,/const html=practiceLinks\(own\('client.html'\),groups,tasks,target\)/)
})

test('the work button always opens the criteria exactly once, including lesson IDs different from work numbers',()=>{
  const client=read('practice-only/desktop/client.js')
  const start=client.indexOf('  function choose(row){'),end=client.indexOf('  for(const row of rows)',start)
  assert.ok(start>0&&end>start)
  const rows=tasks.map(t=>({...t,keys:Object.keys(t.checks)}))
  for(const [site,base] of [['tester',address],['4173',local]]){
    const active=target(site)
    const nodes=new Map()
    const $=id=>{
      if(!nodes.has(id))nodes.set(id,{focus(){}})
      return nodes.get(id)
    }
    const choose=runInNewContext(client.slice(start,end)+'\nchoose',{
      $,site:active.config.site,byWork:n=>rows.find(t=>t.n===n),local:true,
      reset(){},readResult(){},showResult(){},selected:null,source:null,activeResult:null
    })
    for(const {n,id,title} of tasks){
      choose({dataset:{work:String(n)},querySelector:q=>q==='a'?{href:active.lesson(id)}:{textContent:title}})
      assert.equal($('lesson').href,base+'/lesson/'+id+'?lab=1')
    }
  }
})

test('trusted Node alone targets the fixed HTTPS device API after explicit pairing',async()=>{
  const calls=[]
  const profile='ab_CD',code='TEST2345',expires=1800000000000
  const pair='00000000-0000-4000-8000-000000000001',ticket='x'.repeat(43)
  const replies={
    start:{state:'waiting',code,expires},refresh:{state:'confirm',profile,pair,expires},
    confirm:{state:'active',profile,pair,expires},begin:{ticket},result:{status:'review'},unlink:{state:'off'}
  }
  const link=createAccountLink({site:'tester',now:()=>1700000000000,fetch:async(url,init)=>{
    const action=url.split('/').pop()
    calls.push({url,action,init,body:JSON.parse(init.body)})
    return Response.json(replies[action])
  }})
  const lesson=tasks.find(t=>!t.restartCheck)
  const passed=Object.keys(lesson.checks)
  const run=async()=>({passed,installing:false})
  const live=async()=>true
  assert.deepEqual(link.view(),{state:'off'})
  await link.manage('refresh')
  await link.check(lesson,'check',run,live)
  assert.deepEqual(calls,[])
  assert.deepEqual(await link.manage('start'),{state:'waiting',code,expires})
  await link.check(lesson,'check',run,live)
  await link.manage('refresh')
  await link.check(lesson,'check',run,live)
  assert.deepEqual(calls.map(c=>c.action),['start','refresh'])
  await link.manage('confirm')
  await link.check(lesson,'check',run,live)
  assert.deepEqual(link.view(),{state:'active',profile,expires,last:{n:lesson.n,status:'review'}})
  await link.manage('unlink')
  assert.deepEqual(calls.map(c=>c.action),['start','refresh','confirm','begin','result','unlink'])
  const {key}=calls[0].body
  assert.match(key,/^[a-zA-Z0-9_-]{43}$/)
  assert.deepEqual(calls.map(c=>c.body),[{key},{key},{key,pair},{key,n:lesson.n,id:lesson.id,action:'check'},{key,ticket,passed},{key}])
  for(const {url,action,init} of calls){
    assert.equal(url,host+'/api/lab-device/'+action)
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.equal(init.cache,'no-store')
    assert.equal(init.method,'POST')
    assert.deepEqual(init.headers,{'Content-Type':'application/json','X-Lab-Version':'1'})
  }
})

test('a stale tab for the other edition cannot read the account or start a link',async()=>{
  for(const site of ['tester',4173]){
    let count=0
    const link=createAccountLink({site,fetch:async()=>{count++;throw Error('offline')}})
    const handle=catalogue(()=>{},async()=>({}),()=>link).listeners('request')[0]
    for(const method of ['GET','POST'])for(const edition of ['tester',undefined,'other']){
      const headers={host:'127.0.0.1:58618',origin:'http://127.0.0.1:58618',
        'sec-fetch-site':'same-origin','content-type':'application/json','x-lab-version':'1'}
      if(edition)headers['x-lab-edition']=edition
      const req={method,url:'/lab-account',headers,socket:{localPort:58618},async *[Symbol.asyncIterator](){yield '{"action":"start"}'}}
      const res={setHeader(k,v){this[k]=v},writeHead(s){this.status=s},end(text){this.text=text}}
      const before=count
      await handle(req,res)
      const same=edition===(site==='tester'?'tester':undefined)
      assert.equal(res.status,same?(method==='POST'?503:200):403)
      assert.equal(res['X-DNS-Prefetch-Control'],'off')
      assert.equal(count-before,same&&method==='POST'?1:0)
      assert.deepEqual(JSON.parse(res.text),same?{state:'off'}:{})
    }
  }
})

test('catalogue-only returns before loading device or VM services and the wired agent enforces the edition',()=>{
  const source=read('practice-only/launcher/course.mjs')
  const before=source.indexOf('if(only){console.log(url);return}')
  assert.ok(before>0)
  for(const mod of ['account-link','server','agent-health','vbox'])assert.ok(source.indexOf("import('./"+mod+".mjs')")>before)
  for(const value of ['tester','4173']){
    const {config}=target(value)
    const health=adapt('agent-health.mjs',read('pilot/agent-health.mjs'),config)
    assert.ok(health.includes(JSON.stringify(config.protocol)))
    const server=adapt('server.mjs',read('pilot/server.mjs'),config)
    const start=server.indexOf('let accountLink\n'),end=server.indexOf('async function liveResult')
    assert.ok(start>0&&end>start)
    const connect=runInNewContext(server.slice(start,end).replace('export function','function')+'\nconnectAccount',{})
    assert.throws(()=>connect({site:value==='tester'?4173:'tester',check(){}}))
    assert.throws(()=>connect({site:host,check(){}}))
    connect({site:config.site,check(){}})
  }
})

test('offline Python fixtures reject mixed destinations and wrong Mac/Linux identities',()=>{
  const path=fileURLToPath(new URL('./mvp-practice-tester.py',import.meta.url))
  const result=spawnSync('python3',['-I','-B','-S',path],{encoding:'utf8',timeout:10000})
  assert.equal(result.status,0,result.error?.message||result.stderr)
})
