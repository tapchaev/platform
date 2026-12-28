import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough,Readable} from 'node:stream'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {desktop} from '../lab/pilot/desktop.mjs'
import {profile,setupHint} from '../lab/pilot/platform.mjs'
import {alreadyInstalled,virtualBoxPackage} from '../lab/pilot/virtualbox-setup.mjs'
import {download} from '../lab/pilot/media.mjs'

const mac=profile('darwin','arm64')
const win=profile('win32','x64')
const linux=profile('linux','x64')
const empty=async()=>({running:[],sessions:0,busy:false,phones:false})

test('Установщик выбирает базовый пакет под систему и архитектуру, без Extension Pack',()=>{
 const packages=[virtualBoxPackage(mac),virtualBoxPackage(win)]
 assert.match(packages[0].url,/-macOSArm64\.dmg$/)
 assert.match(packages[1].url,/-Win\.exe$/)
 for(const [id,names] of [['debian',['bookworm','trixie']],['ubuntu',['jammy','noble','resolute']]]){
  for(const name of names){
   const pkg=virtualBoxPackage(linux,'ID="'+id+'"\nVERSION_CODENAME='+name+'\n')
   assert.ok(pkg.url.endsWith('~'+name+'_amd64.deb'))
   packages.push(pkg)
  }
 }
 for(const p of packages){
  assert.match(p.url,/^https:\/\/download\.virtualbox\.org\/virtualbox\/7\.2\.\d+\/[a-zA-Z0-9._~-]+$/)
  assert.match(p.sum,/^[a-f0-9]{64}$/)
  assert.doesNotMatch(p.url,/extpack|extension/i)
 }
 assert.equal(new Set(packages.map(p=>p.sum)).size,packages.length)
 for(const h of [profile('win32','x64','ARM64'),profile('darwin','x64'),profile('linux','arm64')]){
  assert.throws(()=>virtualBoxPackage(h),/системы/)
 }
 for(const release of ['','ID=debian\nVERSION_CODENAME=noble','ID=ubuntu\nVERSION_CODENAME=../../noble','ID=other\nVERSION_CODENAME=bookworm']){
  assert.throws(()=>virtualBoxPackage(linux,release),/Автоустановка/)
 }
})

test('Не затираем существующую или неполную установку. Подсказка ведёт в местную программу',()=>{
 for(const h of [mac,win,linux]){
  assert.equal(alreadyInstalled(h,()=>false),false)
  assert.equal(alreadyInstalled(h,p=>/VBoxManage/.test(p)),true)
 }
 assert.equal(alreadyInstalled(mac,p=>p==='/Applications/VirtualBox.app'),true)
 assert.equal(alreadyInstalled(linux,p=>p==='/opt/VirtualBox'),true)
 assert.match(setupHint(mac,true),/Установить VirtualBox/)
 assert.match(setupHint(win,false),/Start\.cmd/)
 assert.match(setupHint(linux,false),/\.\/start\.sh/)
})

test('Проверка, старый VirtualBox, работающая установка и произвольная строка не запускают установщик',async()=>{
 for(const state of ['version','ready','service','driver','unsupported','package']){
  const out=[]
  await desktop(async()=>state,empty,Readable.from(['status\ninstall-virtualbox https://example.test\ninstall-virtualbox\nquit\n']),value=>out.push(value),async()=>assert.fail('installer called'))
  assert.deepEqual(out,[{status:state},{status:state}])
 }
})

test('Пока идёт загрузка, повторное нажатие и выход не запускают второй процесс. Можно отменить',async()=>{
 const out=[]
 let count=0
 const input=new PassThrough()
 const result=desktop(async()=>'virtualbox',empty,input,frame=>out.push(frame),async(progress,signal)=>{
  count++
  progress('Загрузка пакета')
  return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
 })
 input.end('install-virtualbox\ninstall-virtualbox\nstatus\nquit\ncancel-download\n')
 await result
 assert.equal(count,1)
 assert.deepEqual(out.map(x=>x.status),['installing','installing','busy','virtualbox'])
 assert.match(out.at(-1).message,/отменена/)
})

test('После системного запроса отмена загрузки уже не прерывает установку. В конце виден результат',async()=>{
 const input=new PassThrough(),out=[]
 const result=desktop(async()=>'virtualbox',empty,input,msg=>out.push(msg),async(progress,signal)=>{
  progress('Запускаю установщик',false)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(signal.aborted,false)
  return 'ready'
 })
 input.end('install-virtualbox\ncancel-download\nquit\n')
 await result
 assert.equal(out[1].cancellable,false)
 assert.equal(out.at(-1).status,'ready')
})

test('Ошибка не выдаётся за успех, остаётся понятное сообщение',async()=>{
 const out=[]
 await desktop(async()=>'virtualbox',empty,Readable.from(['install-virtualbox\n']),m=>out.push(m),async()=>{
  throw Error('Файл не прошёл проверку.')
 })
 assert.deepEqual(out.at(-1),{status:'virtualbox',message:'Файл не прошёл проверку.'})
})

test('Загрузка прерывается по запросу и не переходит с HTTPS на HTTP',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daymayr-media-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const file=path.join(dir,'check')
 const source='https://download.virtualbox.org/file'
 const calls=[]
 t.mock.method(globalThis,'fetch',async target=>{
  calls.push(target.href)
  return Response.redirect('http://insecure.example/download')
 })
 await assert.rejects(download(source,file,()=>{},'VirtualBox',AbortSignal.abort()),{name:'AbortError'})
 assert.equal(calls.length,0)
 await assert.rejects(download(source,file,()=>{},'VirtualBox'),/скачать VirtualBox/)
 assert.deepEqual(calls,Array(3).fill(source))
 await assert.rejects(readFile(file),{code:'ENOENT'})
})
