import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const source=file=>readFileSync(new URL('../school/'+file,import.meta.url),'utf8')
const network=source('network.js')
const stand=Function(source('studio-stand.js')+'\nreturn createStudioStand()')()
const {fresh,check,tick,repair,tools,faults,hints}=stand
const observe=(s,...ids)=>ids.forEach(id=>check(s,id))
const apply=(s,id,pair)=>repair(s,id,faults[id].correct,pair)

// Run the actual form handler against the JS stand. No command leaves this process.
const terminal=Function('tools','execute','$','linux','render',
  'let error="";\n'+network.slice(network.indexOf('  function terminal('),network.indexOf('  function init()'))+
  '\nreturn e=>{terminal(e);return error}')
function enter(s,value){
  const field={value,focus(){}}
  const submit=terminal(tools,(id,typed)=>check(s,id,typed),()=>field,false,()=>{})
  return submit({preventDefault(){}})
}
function repairedProxy(){
  const s=fresh(3)
  observe(s,'client','config','app')
  assert.equal(apply(s,'proxy',['app','config']),'')
  return s
}

for(const cmd of ['curl -I https://daymayr.test','curl -I https://daymayr.test/','curl daymayr.test','curl daymayr.test/',
  'curl http://daymayr.test','curl http://daymayr.test/'])
  test('Поломки сети · запрос без содержимого по HTTPS не закрывает дело · '+cmd,()=>{
    const s=repairedProxy(),before=s.view
    enter(s,cmd)
    assert.equal(s.done,false)
    const last=s.history.at(-1)
    assert.equal(last.cmd,cmd)
    assert.doesNotMatch(last.text,/v[12]|коллекция|Монохром/i)
    assert.match(last.text,cmd.includes('-I')?/200.*заголовк|заголовк.*200/i:/HTTP.*80.*HTTPS/i)
    assert.deepEqual(s.view,before)
    assert.equal(s.observed.client,undefined)
    assert.equal(enter(s,'curl https://daymayr.test'),'')
    assert(s.done)
    assert.equal(s.history.at(-1).cmd,'curl https://daymayr.test')
    assert.match(s.history.at(-1).text,/HTTP 200 · v2 · Осенняя коллекция/)
  })

test('Поломки сети · модель проверяет метод, адрес и протокол даже при переданном id посетителя',()=>{
  const s=repairedProxy()
  for(const cmd of ['curl -I https://daymayr.test','curl daymayr.test',tools.new[1],'curl https://daymayr.test//']){
    check(s,'client',cmd)
    assert(!s.done,cmd)
    assert(!s.observed.client,cmd)
  }
  check(s,'client')
  assert(s.done)
})

test('Поломки сети · заголовки отражают ответ текущего адреса и не подменяют показанную страницу',()=>{
  for(const [i,result] of [[0,/200/],[1,/refused/],[3,/502/],[4,/expired/]]){
    const s=fresh(i)
    check(s,'client')
    const page=s.observed.client
    enter(s,'curl -I https://daymayr.test/')
    assert.equal(s.observed.client,page)
    assert.match(s.history.at(-1).text,result)
    assert.doesNotMatch(s.history.at(-1).text,/v[12]|Монохром/)
  }
})

test('Поломки сети · завершающий слеш допустим только у корня URL',()=>{
  const s=repairedProxy()
  for(const cmd of ['cat /etc/hosts/','ss -lnt/','dig daymayr.test +short/','date -u/','curl https://daymayr.test//',tools.app[1]+'/']){
    const before=structuredClone(s)
    assert(enter(s,cmd).includes(cmd),cmd)
    assert.deepEqual(s,before,cmd)
  }
  for(const id of ['old','new'])for(const cmd of [tools[id][1],tools[id][1].slice(0,-1)]){
    assert.equal(enter(s,cmd),'')
    assert.equal(s.observed[id].cmd,cmd)
    assert(!s.done)
  }
  enter(s,'curl https://daymayr.test/')
  assert(s.done)
})

test('Поломки сети · формат DNS и введённая строка сохраняются в журнале и доказательствах',()=>{
  const s=fresh(0)
  check(s,'client')
  for(const cmd of ['dig daymayr.test','dig daymayr.test A',tools.dns[1],'nslookup daymayr.test','dig +short daymayr.test','  dig  daymayr.test +short  ']){
    assert.equal(enter(s,cmd),'')
    const row=s.history.at(-1)
    assert.equal(row.cmd,cmd)
    assert.deepEqual(s.observed.dns,row)
    if(cmd.includes('+short'))assert.equal(row.text,'192.0.2.10')
    else if(cmd.startsWith('nslookup'))assert.match(row.text,/Name:.*daymayr.test.*Address:.*192\.0\.2\.10/s)
    else assert.match(row.text,/60\s+IN\s+A\s+192\.0\.2\.10/)
  }
  assert.equal(apply(s,'dns',['dns','client']),'')
  assert.equal(s.fixes[0].proof[0].text,'192.0.2.10')
  enter(s,'dig +short daymayr.test')
  assert.equal(s.observed.dns.text,'192.0.2.20')
  check(s,'client')
  assert.equal(s.view.mode,'v1')
  tick(s)
  check(s,'client')
  assert(s.done)
})

test('Поломки сети · прокси требует замер порта приложения в выбранной паре, даже если всё уже проверено',()=>{
  const s=fresh(3)
  observe(s,'client','errors','new','config','app','ports')
  for(const pair of [['errors','client'],['errors','config'],['errors','new'],['client','app'],['ports','app']]){
    for(const ordered of [pair,pair.toReversed()]){
      const why=apply(s,'proxy',ordered)
      assert.match(why,/приложени/i)
      assert.match(why,/замени|второй|две проверки/i)
      assert(!s.fixes.length)
    }
  }
  assert(apply(s,'proxy',['config','app','ports']))
  for(const origin of ['config','errors'])for(const target of ['app','ports'])for(const pair of [[origin,target],[target,origin]]){
    const copy=structuredClone(s)
    assert.equal(apply(copy,'proxy',pair),'')
    assert.deepEqual(copy.fixes[0].proof.map(e=>e.id),pair)
    assert.deepEqual(copy.observed,{})
    observe(copy,'config','errors','new')
    assert.match(copy.observed.config.text,/127\.0\.0\.1:8080/)
    assert.doesNotMatch(copy.observed.errors.text,/8081/)
    assert(!copy.done)
    check(copy,'client')
    assert(copy.done)
  }
})

test('Поломки сети · одинаковые ответы DNS и системы не отличают hosts от кеша',()=>{
  const cached=fresh(0),hosts=fresh(2)
  observe(cached,'client','dns')
  assert.equal(apply(cached,'dns',['client','dns']),'')
  for(const s of [cached,hosts]){
    observe(s,'client','address','dns','hosts')
    for(const pair of [['address','dns'],['dns','address']])
      assert.match(apply(s,'hosts',pair),/hosts/i)
    assert(!s.done)
  }
  for(const id of ['address','dns'])assert.deepEqual(hosts.observed[id],cached.observed[id])
  assert(apply(cached,'hosts',['hosts','address']))
  assert.match(hints(hosts)[1],/hosts/i)
  for(const other of ['dns','client','address'])for(const pair of [['hosts',other],[other,'hosts']]){
    const copy=structuredClone(hosts)
    assert.equal(apply(copy,'hosts',pair),'')
    observe(copy,'hosts','address')
    assert.doesNotMatch(copy.observed.hosts.text,/daymayr.test/)
    assert.match(copy.observed.address.text,/192\.0\.2\.20/)
    assert(!copy.done)
    check(copy,'client')
    assert(copy.done)
  }
})

test('Поломки сети · совпадение имён проверок не заменяет фактические результаты',()=>{
  for(const [i,id,first,second] of [[0,'dns','dns','old'],[1,'port','ports','socket'],[2,'hosts','hosts','dns'],[3,'proxy','config','app'],[4,'cert','cert','date']]){
    const s=fresh(i)
    observe(s,'client',first,second)
    for(const k of [first,second])for(const field of ['id','cmd','text']){
      const copy=structuredClone(s)
      copy.observed[k][field]='посторонний результат'
      assert(apply(copy,id,[first,second]),id+' '+k+' '+field)
      assert.deepEqual(copy.fixes,[])
    }
    assert.equal(apply(s,id,[first,second]),'')
  }
})

test('Поломки сети · измерение даты остаётся доказательством после минуты в тот же день',()=>{
  const s=fresh(4)
  observe(s,'client','date')
  tick(s)
  check(s,'cert')
  assert.equal(apply(s,'cert',['cert','date']),'')
  assert.match(s.fixes[0].proof[1].text,/10:00 UTC/)
  observe(s,'cert','date')
  assert.match(s.observed.cert.text,/30\.06\.2027/)
  assert.match(s.observed.date.text,/10:01 UTC/)
  check(s,'client')
  assert(s.done)
})

// A minimal in-memory host exercises the real restore, submit, log and save paths.
function mount(data,shared={value:JSON.stringify(data)}){
  const element=()=>({dataset:{},style:{setProperty(){}},classList:{toggle(){}},
    append(){},prepend(){},replaceChildren(){},toggleAttribute(){},focus(){},showModal(){},close(){},insertAdjacentHTML(){}})
  const nodes=new Map(),events={}
  function find(selector){
    if(!nodes.has(selector))nodes.set(selector,element())
    return nodes.get(selector)
  }
  const doc={...element(),querySelector:find,querySelectorAll:()=>[],addEventListener:(type,fn)=>{events[type]=fn}}
  const host={attachShadow:()=>doc,querySelector:()=>({content:{}})}
  const key='cyborg.network.investigations.v2'
  const storage={
    getItem:k=>{assert.equal(k,key);if(shared.denied)throw Error('disabled');return shared.value},
    setItem:(k,value)=>{assert.equal(k,key);shared.value=value}
  }
  const createLab=Function('createStudioStand','localStorage','document','window','matchMedia',network+'\nreturn createInvestigationLab')
  const lab=createLab(()=>stand,storage,{createElement:element},{studentDisplay:{address:q=>q}},()=>({matches:true}))(host)
  lab.show(true)
  return {
    lab,read:()=>JSON.parse(shared.value),signal:()=>find('#signal').textContent,
    type(value){find('#shell').value=value;find('form').onsubmit({preventDefault(){}})},
    journal(){
      events.click({target:{closest:()=>({id:'journal',dataset:{}})}})
      return find('#content').innerHTML
    }
  }
}

test('Поломки сети · отставшая вкладка видит сохранённый ремонт и продолжает с него',()=>{
  const shared={value:null}
  const a=mount(null,shared),b=mount(null,shared)
  a.type('curl https://daymayr.test/')
  a.type(tools.dns[1])
  const saved=a.read()
  assert.equal(apply(saved.cases[0],'dns',['client','dns']),'')
  shared.value=JSON.stringify(saved)
  b.type('curl https://daymayr.test/')
  assert.deepEqual(b.read().cases[0],saved.cases[0])
  assert.match(b.signal(),/другой вкладке/)
  b.type(tools.dns[1])
  const current=b.read().cases[0]
  assert.deepEqual(current.fixes,saved.cases[0].fixes)
  assert.equal(current.tests,saved.cases[0].tests+1)
})

test('Поломки сети · отказ чтения не позволяет перезаписать чужое расследование',()=>{
  const shared={value:null}
  const a=mount(null,shared)
  a.type('curl https://daymayr.test/')
  const original=shared.value
  shared.denied=true
  const b=mount(null,shared)
  b.type(tools.dns[1])
  assert.equal(shared.value,original)
  shared.denied=false
  b.type(tools.dns[1])
  assert.equal(shared.value,original)
  assert.match(b.signal(),/другой вкладке/)
})

test('Поломки сети · восстановление прежней истории, незавершённых проверок и медалей',()=>{
  const config={id:'config',cmd:'cat /etc/nginx/conf.d/studio.conf',path:'',tag:'',text:'listen 443 ssl;  proxy_pass http://127.0.0.1:8081;'}
  const app={id:'app',cmd:'curl http://127.0.0.1:8080/health',path:'',tag:'',text:'127.0.0.1:8080 → HTTP 200 · healthy · v2'}
  const visit={id:'client',cmd:'curl https://studio.test/',path:'new',tag:'HTTPS · 200',text:'192.0.2.20 → HTTP 200 · v2 · Ривьера в цвете'}
  const cases=stand.tickets.map((_,i)=>fresh(i))
  Object.assign(cases[3],{tests:2,history:[config,app],observed:{config,app}})
  Object.assign(cases[5],{issues:['hosts','proxy'],fixes:[{id:'hosts',value:'Удалить привязку',proof:[]},{id:'proxy',value:'8080',proof:[app,config]}],
    tests:5,history:[config,app,visit],observed:{client:visit},done:true,view:{id:'client',mode:'v2'}})
  const first=mount({index:3,cases,medals:[true]})
  assert(first.lab.links()[0].done&&first.lab.links()[5].done&&first.lab.links()[3].started)
  first.type('curl -I https://daymayr.test')
  const saved=first.read(),s=saved.cases[3]
  assert.equal(saved.cases[5].observed.client.cmd,'curl https://daymayr.test/')
  assert.match(saved.cases[5].observed.client.text,/Осенняя коллекция/)
  assert.equal(s.observed.config.cmd,tools.config[1])
  assert.equal(apply(s,'proxy',['app','config']),'')
  const second=mount(saved)
  second.type('curl daymayr.test')
  assert(!second.lab.links()[3].done)
  const third=mount(second.read())
  third.type('curl https://daymayr.test')
  assert(third.lab.links()[3].done)
  assert.deepEqual(third.read().medals,[true,false,false,true,false,true])
  assert.match(third.journal(),/curl -I https:\/\/daymayr\.test/)
})

test('Поломки сети · в журнале после перезагрузки видна краткая команда и её результат',()=>{
  const cases=stand.tickets.map((_,i)=>fresh(i))
  check(cases[0],'client')
  const first=mount({index:0,cases})
  first.type('dig daymayr.test +short')
  const journal=mount(first.read()).journal()
  assert.match(journal,/dig daymayr\.test \+short.*192\.0\.2\.10/)
  assert.doesNotMatch(journal,/\+noall|60\s+IN\s+A/)
})

test('Поломки сети · две улики во всех порядках и фактическое изменение настройки',()=>{
  const expectedPairs={
    dns:['dns old','dns client','dns new','dns address','dns cache'],
    hosts:['hosts address','hosts client','hosts dns'],
    port:['ports socket','ports client','ports new','ports config','config client','config new','config socket'],
    proxy:['config app','config ports','errors app','errors ports'],
    cert:['cert date','cert client','cert new']
  }
  const readings={dns:'dns',hosts:'hosts',port:'ports',proxy:'config',cert:'cert'}
  const keys=Object.keys(tools)
  function verify(initial){
    const s=structuredClone(initial)
    observe(s,...keys)
    for(const [cause,options] of Object.entries(expectedPairs))for(const a of keys)for(const b of keys){
      if(a===b)continue
      const current=s.issues.includes(cause)&&!s.fixes.some(f=>f.id===cause)
      const stale=['port','cert','proxy'].includes(cause)&&[a,b].includes('client')&&s.observed.client.path==='old'
      const supported=options.includes(a+' '+b)||options.includes(b+' '+a)
      const trial={...s,fixes:s.fixes.slice(),history:s.history.slice(),observed:{...s.observed}}
      const warning=apply(trial,cause,[a,b])
      assert.equal(!warning,current&&!stale&&supported,[...s.issues,cause,a,b,warning].join(' · '))
      if(warning){
        assert.deepEqual(trial.fixes,s.fixes)
        assert.deepEqual(trial.observed,s.observed)
        continue
      }
      assert.deepEqual(trial.fixes.at(-1).proof.map(e=>e.id),[a,b])
      assert.deepEqual(trial.observed,{})
      const reading=readings[cause]
      check(trial,reading)
      assert.notEqual(trial.observed[reading].text,s.observed[reading].text)
      for(const value of faults[cause].values)if(value!==faults[cause].correct)
        assert(repair(s,cause,value,[a,b]))
    }
  }
  for(let i=0;i<5;i++)verify(fresh(i))
  for(const entry of ['dns','hosts'])for(const web of ['port','proxy','cert']){
    const initial=fresh(5)
    initial.issues=[entry,web]
    verify(initial)
    for(const cause of initial.issues){
      const s=structuredClone(initial),pair=expectedPairs[cause][0].split(' ')
      observe(s,'client',...pair)
      assert.equal(apply(s,cause,pair),'')
      verify(s)
      if(cause==='dns'){
        tick(s)
        verify(s)
      }
    }
  }
})
