// The install command is run for real, against a local server, a temporary HOME and a tiny archive.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {installer} from '../lab/installer.mjs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const release=JSON.parse(read('lab/release.json')),template=read('lab/install.sh')

function room(t){
  const dir=mkdtempSync(join(tmpdir(),'daymayr-install-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const at=(...names)=>join(dir,...names)
  for(const name of ['home','bin','tmp','DAYMAYR/lab/pilot'])mkdirSync(at(name),{recursive:true})
  writeFileSync(at('bin/uname'),'#!/bin/sh\n[ "$1" = -m ] && echo ${FAKE_ARCH:-x86_64} || echo ${FAKE_OS:-Linux}\n')
  // A learner's other programs must not influence the result.
  writeFileSync(at('bin/pgrep'),'#!/bin/sh\n[ -n "${FAKE_OPEN:-}" ]\n')
  for(const name of ['uname','pgrep'])chmodSync(at('bin',name),0o755)
  const pack=text=>{
    writeFileSync(at('DAYMAYR/start.sh'),'#!/bin/sh\necho '+text+'\n');chmodSync(at('DAYMAYR/start.sh'),0o755)
    writeFileSync(at('DAYMAYR/lab/pilot/course.mjs'),'// '+text)
    execFileSync('tar',['-czf',at('lab.tar.gz'),'-C',dir,'DAYMAYR'])
    return readFileSync(at('lab.tar.gz'))
  }
  return {at,pack}
}
async function serve(t,state){
  const server=createServer((req,res)=>{state.asked=req.url;res.end(state.body)})
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  t.after(()=>server.close())
  return 'http://127.0.0.1:'+server.address().port
}
const script=(base,body)=>installer(template,{version:'9.9.9',files:{
  mac:{name:'mac.zip',sha256:'0'.repeat(64),bytes:1e6},
  linux:{name:'lab.tar.gz',sha256:createHash('sha256').update(body).digest('hex'),bytes:71e6}
}}).replace("FROM='https://cyberobarg.ru/lab","FROM='"+base+'/lab').replace("--proto '=https'","--proto '=http'")
function run(at,text,args=[],env={}){
  return new Promise(done=>{
    const p=spawn('sh',['-s','--',...args],{env:{PATH:at('bin')+':'+process.env.PATH,HOME:at('home'),TMPDIR:at('tmp'),...env}})
    let out='';for(const s of [p.stdout,p.stderr])s.on('data',d=>out+=d)
    p.on('close',code=>done({code,out}));p.stdin.on('error',()=>{});p.stdin.end(text)
  })
}

test('сайт отдаёт скрипт последней сборки, файлы берутся только по HTTPS',()=>{
  const ready=read('web/install')
  assert.equal(ready,installer(template,release))
  assert.match(read('lab/mac/build.py'),new RegExp("VERSION = '"+release.version.replaceAll('.','\\.')+"'"))
  assert.match(ready,/--proto '=https'/)
  assert.doesNotMatch(ready,/@[A-Z_]+@|sudo |spctl|quarantine|http:\/\/(?!127\.0\.0\.1)/)
  const nginx=read('deploy/nginx.conf'),rule=new RegExp(nginx.match(/location ~ "(\^\/lab\/[^"]+)"/)[1])
  for(const {name} of Object.values(release.files))assert.match('/lab/'+release.version+'/'+name,rule)
  assert.doesNotMatch('/lab/../etc/passwd',rule)
})
test('установка, обновление и удаление не трогают учебные серверы',async t=>{
  const {at,pack}=room(t),state={body:pack('one')},base=await serve(t,state)
  const home=at('home/.local/share/daymayr-lab'),command=at('home/.local/bin/daymayr-lab')
  mkdirSync(at('home/.cyborg-obarg'));writeFileSync(at('home/.cyborg-obarg/disk'),'work')
  let r=await run(at,script(base,state.body))
  assert.equal(r.code,0,r.out)
  assert.equal(state.asked,'/lab/9.9.9/lab.tar.gz')
  assert.equal(execFileSync(command,{encoding:'utf8'}),'one\n')
  state.body=pack('two')
  r=await run(at,script(base,state.body),[],{FAKE_OPEN:'1'})
  assert.equal(r.code,1);assert.match(r.out,/сейчас открыта/)
  assert.equal(execFileSync(command,{encoding:'utf8'}),'one\n')
  r=await run(at,script(base,state.body))
  assert.equal(r.code,0,r.out);assert.equal(execFileSync(command,{encoding:'utf8'}),'two\n')
  r=await run(at,script(base,state.body),['--uninstall'])
  assert.equal(r.code,0,r.out)
  assert.equal(existsSync(home)||existsSync(command),false)
  assert.equal(readFileSync(at('home/.cyborg-obarg/disk'),'utf8'),'work')
  assert.deepEqual(readdirSync(at('tmp')),[])
})
test('подменённый файл, оборванный скрипт и чужая папка ничего не меняют',async t=>{
  const {at,pack}=room(t),state={body:pack('good')},base=await serve(t,state)
  const text=script(base,state.body),empty=()=>assert.equal(existsSync(at('home/.local/bin/daymayr-lab')),false)
  state.body=Buffer.from('substituted')
  let r=await run(at,text)
  assert.equal(r.code,1);assert.match(r.out,/сумма не сошлась/);empty()
  assert.deepEqual(readdirSync(at('tmp')),[])
  state.asked=''
  for(const part of [.3,.6,.9,.99])await run(at,text.slice(0,Math.floor(text.length*part)))
  assert.equal(state.asked,'');empty()
  mkdirSync(at('home/.local/share/daymayr-lab'),{recursive:true});writeFileSync(at('home/.local/share/daymayr-lab/mine'),'x')
  r=await run(at,text)
  assert.equal(r.code,1);assert.match(r.out,/не трогаю/)
  assert.equal(readFileSync(at('home/.local/share/daymayr-lab/mine'),'utf8'),'x')
})
test('неподходящий компьютер получает понятный ответ, а не поломку',async t=>{
  const {at,pack}=room(t),body=pack('x'),text=script('http://127.0.0.1:9',body)
  for(const [env,say] of [[{FAKE_OS:'MINGW64_NT'},/Mac и Linux/],[{FAKE_ARCH:'aarch64'},/Intel\/AMD/]]){
    const r=await run(at,text,[],env)
    assert.equal(r.code,1);assert.match(r.out,say);assert.match(r.out,/в браузере/)
  }
  const r=await run(at,text,['--force'])
  assert.equal(r.code,1);assert.match(r.out,/Не знаю параметра/)
})
