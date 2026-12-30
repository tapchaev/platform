// Lab replaces itself. The parts that decide what may be installed are run here for real.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {createUpdates,manifest,newer,own,appName} from '../lab/pilot/update.mjs'
import {desktop} from '../lab/pilot/desktop.mjs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const body=Buffer.from('the new program'),sha=createHash('sha256').update(body).digest('hex')
const offer=(version='9.0.0',more={})=>({version,notes:['Что нового'],files:{mac:{name:'DAYMAYR-Lab-mac-arm64.zip',sha256:sha,bytes:body.length,...more}}})

function room(t,{news=offer(),archive=body,look,now}={}){
  const dir=join(mkdtempSync(join(tmpdir(),'daymayr-update-')),'update'),log=[],asked=[]
  t.after(()=>rmSync(join(dir,'..'),{recursive:true,force:true}))
  const state={news,archive}
  const request=async(url,options)=>{
    asked.push({url,options})
    const value=url.endsWith('.json')?state.news instanceof Error?state.news:JSON.stringify(state.news):state.archive
    if(value instanceof Error)throw value
    return value instanceof Response?value:new Response(value)
  }
  const extract=async(zip,to)=>{mkdirSync(join(to,appName),{recursive:true});writeFileSync(join(to,appName,'program'),readFileSync(zip))}
  const updates=createUpdates({send:msg=>log.push(msg),version:'1.0.0',request,extract,look:look||(async()=>state.news.version),dir,...(now?{now}:{})})
  t.after(()=>updates.stop())
  return {dir,log,asked,state,updates}
}
const steps=log=>log.map(m=>m.update).filter((s,i,all)=>s!==all[i-1])

test('Обновление · версии сравниваются числами, назад Lab не идёт',()=>{
  assert.ok(newer('0.3.10','0.3.9')&&newer('0.4.0','0.3.99')&&newer('1.0.0','0.9.9'))
  assert.equal(newer('0.3.10','0.3.10')||newer('0.3.9','0.3.10'),false)
})
test('Обновление · ответ сайта называет только файл этой же папки',()=>{
  assert.equal(manifest(offer(),'mac').name,'DAYMAYR-Lab-mac-arm64.zip')
  for(const bad of [null,{},offer('9.0'),offer('../9.0.0'),offer('9.0.0',{name:'../x.zip'}),offer('9.0.0',{name:'https://example.org/DAYMAYR-Lab-x.zip'}),
    offer('9.0.0',{sha256:'0'}),offer('9.0.0',{bytes:-1}),offer('9.0.0',{bytes:9e9}),{...offer(),files:{}}])assert.equal(manifest(bad,'mac'),null)
  assert.deepEqual(manifest({...offer(),notes:['a',5,'','b'.repeat(500)]},'mac').notes,['a'])
})
test('Обновление · от проверки до готовой копии, об ученике ничего не уходит',async t=>{
  const {dir,log,asked,updates}=room(t)
  await updates.start()
  assert.deepEqual(log,[{update:'available',version:'9.0.0',notes:['Что нового'],bytes:body.length}])
  assert.equal(updates.latest,'9.0.0')
  await updates.update()
  assert.deepEqual(steps(log),['available','loading','ready'])
  assert.equal(log.at(-1).asked,true)
  assert.equal(readFileSync(join(log.at(-1).app,'program'),'utf8'),String(body))
  assert.equal(existsSync(join(dir,'lab.zip'))||existsSync(join(dir,'new')),false)
  assert.deepEqual(asked.map(a=>a.url),['https://cyberobarg.ru/lab/latest.json','https://cyberobarg.ru/lab/9.0.0/DAYMAYR-Lab-mac-arm64.zip'])
  for(const {options} of asked){assert.equal(options.redirect,'error');assert.equal(options.headers||options.body||options.method,undefined)}
})
test('Обновление · подмена, обрыв и чужая программа оставляют прежнюю версию',async t=>{
  for(const archive of [Buffer.from('not that program'),Buffer.from('the new'),Buffer.concat([body,body]),Error('offline'),new Response('',{status:404})]){
    const {dir,log,updates}=room(t,{archive})
    await updates.start();await updates.update()
    assert.deepEqual(steps(log),['available','loading','failed'])
    assert.equal(existsSync(dir),false)
  }
  for(const look of [async()=>'8.0.0',async()=>{throw Error('signature')}]){
    const {dir,log,updates}=room(t,{look})
    await updates.start();await updates.update()
    assert.equal(log.at(-1).update,'failed');assert.equal(existsSync(dir),false)
  }
})
test('Обновление · после сбоя можно повторить, отмена возвращает кнопку',async t=>{
  const {log,state,updates}=room(t,{archive:Error('offline')})
  await updates.start();await updates.update()
  state.archive=body
  await updates.update()
  assert.equal(log.at(-1).update,'ready')
  const other=room(t),job=(await other.updates.start(),other.updates.update())
  other.updates.cancel();await job
  assert.equal(other.log.at(-1).update,'available');assert.equal(existsSync(other.dir),false)
})
test('Обновление · без интернета тихо, проверка раз в сутки',async t=>{
  let time=0
  const {log,asked,state,updates}=room(t,{news:offer('1.0.0'),now:()=>time})
  await updates.start();time+=3600e3;await updates.check()
  assert.equal(asked.length,1)
  time+=24*3600e3;state.news=offer('1.0.1');await updates.check()
  assert.equal(asked.length,2);assert.equal(log.at(-1).version,'1.0.1')
  const quiet=room(t)
  quiet.updates.stop();const silent=createUpdates({send:m=>quiet.log.push(m),version:'1.0.0',dir:quiet.dir,request:async()=>{throw Error('offline')}})
  await silent.start();await silent.stop()
  assert.deepEqual(quiet.log,[])
})
test('Обновление · на просьбу ученика Lab отвечает всегда',async t=>{
  const {log,asked,state,updates}=room(t,{news:offer('1.0.0')})
  await updates.start();assert.deepEqual(log,[])
  await updates.check(true);assert.deepEqual(log,[{update:'fresh'}]);assert.equal(asked.length,2)
  for(const broken of [Error('offline'),{}]){state.news=broken;await updates.check(true);assert.deepEqual(log.at(-1),{update:'offline'})}
  // The question may arrive while the daily check is still on its way.
  state.news=offer('1.0.1');const busy=room(t,{news:offer('1.0.0')}),first=busy.updates.check()
  await busy.updates.check(true);await first;assert.deepEqual(busy.log,[{update:'fresh'}])
  await updates.check(true);assert.equal(log.at(-1).version,'1.0.1')
})
test('Обновление · отложенная копия ждёт следующего запуска, старая стирается',async t=>{
  const {dir,log,updates}=room(t);mkdirSync(join(dir,appName),{recursive:true})
  await updates.start()
  assert.deepEqual(log,[{update:'ready',version:'9.0.0',app:join(dir,appName)}])
  // Asked at the very start: the copy on the disk answers first, nothing is downloaded again.
  const soon=room(t);mkdirSync(join(soon.dir,appName),{recursive:true})
  await Promise.all([soon.updates.start(),soon.updates.check(true)])
  assert.deepEqual(soon.log.map(m=>m.update),['ready'])
  const old=room(t,{look:async()=>'0.9.0',news:offer('1.0.0')});mkdirSync(join(old.dir,appName),{recursive:true})
  await old.updates.start()
  assert.deepEqual(old.log,[]);assert.equal(existsSync(old.dir),false)
})
test('Меню Mac · перезапуск спрашивает только про терминал, загрузка не мешает проверкам',async()=>{
  const idle={busy:false,sessions:0,phones:false,running:['linux-01'],terminals:[]},open={...idle,sessions:1,terminals:['linux-01']}
  async function run(commands,states){
    const log=[],calls=[]
    await desktop(async()=>'ready',async()=>states.shift()??{...idle,running:[]},Readable.from(commands.map(c=>c+'\n')),m=>log.push(m),undefined,
      {update:()=>{calls.push('update');return new Promise(()=>{})},cancel:()=>calls.push('cancel'),check:asked=>calls.push(asked?'ask':'check')})
    return {log,calls}
  }
  assert.deepEqual(await run(['check-update','update','status','cancel-update','leave','status'],[idle]),{log:[{status:'ready'}],calls:['ask','update','cancel']})
  assert.deepEqual((await run(['leave','leave-now','status'],[open,open])).log,[{update:'ask',terminals:['linux-01'],phones:false}])
  assert.deepEqual((await run(['leave','leave-now','quit'],[{...idle,busy:true},{...open,busy:true}])).log,[{status:'busy'},{status:'busy'}])
})
test('Обновление · номер и список нового одни для программы, архивов и сайта',()=>{
  const release=JSON.parse(read('lab/release.json'))
  assert.equal(own.version,release.version)
  assert.deepEqual(release.notes,own.notes)
  assert.deepEqual(JSON.parse(read('web/latest.json')),release)
  for(const kind of ['mac','linux'])assert.equal(manifest(release,kind).notes.length,own.notes.length)
  assert.ok(own.notes.length>0&&own.notes.length<=4);for(const line of own.notes)assert.ok(line.length<=90&&!line.endsWith('.'),line)
  assert.match(read('deploy/nginx.conf'),/location = \/lab\/latest\.json/)
  assert.match(read('deploy/site.yml'),/- web\/latest\.json[\s\S]+- lab\/latest\.json/)
  assert.match(read('lab/package-local.py'),/'version\.json'/)
})
test('Обновление · страница только открывает программу, адрес и файл выбирает Lab',()=>{
  const page=read('school/strict/lab-news.js')
  assert.deepEqual(page.match(/fetch\([^)]*/g),["fetch('/lab-version',{cache:'no-store',signal:AbortSignal.timeout(4000"])
  // One word without parameters, the same in the page, in the app and in its passport.
  for(const file of ['school/strict/lab-news.js','school/virtualbox/plan.js'])assert.deepEqual(read(file).match(/daymayr-lab:[^']*/g),['daymayr-lab://update'])
  assert.match(read('lab/mac/main.swift'),/absoluteString == "daymayr-lab:\/\/update"/)
  assert.match(read('lab/mac/build.py'),/CFBundleURLSchemes=\['daymayr-lab'\]/)
  const course=read('lab/pilot/course.mjs'),route=course.slice(course.indexOf('/lab-version'),course.indexOf('return serveCourse'))
  assert.doesNotMatch(route,/update\(|check\(|send\(/)
})
