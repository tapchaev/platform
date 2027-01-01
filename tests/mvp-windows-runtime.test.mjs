import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {binaries,diagnose,guestType,isChild,profile,valueOf,windowsPath,windowsVBox} from '../lab/pilot/platform.mjs'
import {expand} from '../lab/pilot/images.mjs'
import {adapt,practiceTarget} from '../lab/practice-only/desktop/adapt.mjs'

const win=profile('win32','x64','x86_64')
const base='D:\\Ученик & Группа (2027)\\DAYMAYR Lab'
const helper=base+'\\lab\\pilot\\bin\\lab-tool.exe'
const release='7.2.24r175303'
const hostReply=async()=>({stdout:'amd64\r\n'})
const run=(invoke,h=win,installed=true)=>diagnose((...args)=>invoke(args,10000),h,installed)

test('Only x64 Windows and x86 Linux guests, even under Node x64 emulation',async()=>{
 for(const machine of ['x64','AMD64','x86_64']){
  const h=profile('win32','x64',machine)
  assert.equal(h.image,'amd64')
  assert.equal(guestType(h,'ubuntu'),'Ubuntu24_LTS_64')
  assert.equal(guestType(h,'install'),'Debian12_64')
 }
 const absent=()=>assert.fail('an unsupported host must not start a helper')
 for(const h of [profile('win32','ia32'),profile('win32','arm64'),
  profile('win32','x64','ARM64'),profile('win32','x64','unknown')]){
  assert.equal(h.supported,false)
  assert.equal(await run(absent,h),'unsupported')
 }
 assert.equal(await run(absent,win,false),'package')
 const emulated=windowsVBox(helper,absent,async()=>({stdout:'unsupported\r\n'}))
 assert.equal(await run(emulated),'unsupported')
 await assert.rejects(emulated(['list','vms'],10000),{diagnosis:'unsupported'})
})

test('Helper and VBox paths stay on a local drive with spaces, Cyrillic and CRLF',async()=>{
 for(const bad of ['\\\\host\\share','\\\\?\\C:\\path','C:other','\\root','..\\VBox',
  'D:\\set\\..\\bin','D:\\bad.\\bin','D:\\dir\\file:sub','D:\\a"b','D:\\a\nb',null]){
  assert.equal(windowsPath(bad),false,String(bad))
 }
 const checked=[]
 const chosen=binaries(win,{VBOX_MSI_INSTALL_PATH:'\\\\share\\x',VBOX_INSTALL_PATH:base,
  ProgramFiles:'\\relative',ProgramW6432:'C:\\Apps'},file=>{checked.push(file);return true})
 assert.deepEqual(checked,[base+'\\VBoxManage.exe'])
 assert.deepEqual(chosen,{vbox:base+'\\VBoxManage.exe',manager:base+'\\VirtualBox.exe'})
 const fallback=binaries(win,{VBOX_INSTALL_PATH:'C:bin',ProgramFiles:'\\\\server\\bad'},()=>false)
 assert.equal(fallback.vbox,'C:\\Program Files\\Oracle\\VirtualBox\\VBoxManage.exe')
 const config=base+'\\Мои машины\\имя=один.vbox'
 const output='CfgFile="'+config.replaceAll('\\','\\\\')+'"\r\nVMState="poweroff"\r\n'
 assert.equal(valueOf(output,'CfgFile'),config)
 assert.equal(valueOf(output,'VMState'),'poweroff')
 assert.ok(isChild(base.toLowerCase(),config,path.win32))
 assert.equal(isChild(base,'E:\\Мои машины\\x.vbox',path.win32),false)
 const unavailable=()=>assert.fail('invalid helper cannot be started')
 assert.equal(await run(windowsVBox('\\\\other\\lab-tool.exe',unavailable,unavailable)),'package')
})

test('Preflight is lazy, single-flight, hidden and shell-free. It never requests a VM start',async()=>{
 const probes=[],calls=[]
 const invoke=windowsVBox(helper,async(args,timeout)=>{
  calls.push([args,timeout])
  return args[0]==='--version'?release+'\r\n':'private VM name'
 },async(...args)=>{probes.push(args);return hostReply()})
 assert.equal(probes.length+calls.length,0)
 const results=await Promise.all([run(invoke),run(invoke)])
 assert.deepEqual(results,['ready','ready'])
 assert.deepEqual(probes,[[helper,['host','windows-x64'],{windowsHide:true,shell:false,timeout:5000,maxBuffer:256}]])
 assert.deepEqual(calls,[[['--version'],10000],[['list','vms'],10000],[['list','vms'],10000]])
 assert.equal(JSON.stringify(results).includes('private'),false)
})

test('Failed, timed out and malformed host checks block every VBox operation and can be retried',async()=>{
 for(const first of [async()=>{throw Object.assign(Error(helper),{code:'ENOENT'})},
  async()=>{throw Object.assign(Error(helper),{killed:true})},async()=>({stdout:'amd64\nunexpected'}),
  async()=>({stdout:''})]){
  const calls=[]
  let probes=0
  const invoke=windowsVBox(helper,async args=>{calls.push(args);return release},
   (...args)=>++probes===1?first(...args):hostReply())
  assert.equal(await run(invoke),'package')
  assert.deepEqual(calls,[])
  assert.equal(await run(invoke),'ready')
  assert.equal(probes,2)
  assert.deepEqual(calls,[['--version'],['list','vms']])
 }
})

test('An agent request before catalogue diagnostics is gated. A later bad version revokes readiness',async()=>{
 let value='7.1.0'
 const calls=[]
 const invoke=windowsVBox(helper,async args=>{calls.push(args);return value},hostReply)
 const requested=['showvminfo','synthetic','--machinereadable']
 await assert.rejects(invoke(requested,10000),{diagnosis:'version'})
 assert.deepEqual(calls,[['--version']])
 value=release
 await invoke(requested,10000)
 assert.deepEqual(calls.slice(-2),[['--version'],requested])
 for(value of ['7.1.9','7.2.1\nprivate content','7.2.','8.0.0',''])assert.equal(await run(invoke),'version')
 await assert.rejects(invoke(requested,10000),{diagnosis:'version'})
 assert.equal(calls.filter(args=>args[0]==='showvminfo').length,1)
 for(const [op,code] of [['--version','virtualbox'],['list','service']]){
  const fail=windowsVBox(helper,async args=>{
   if(args[0]===op)throw Error('private data '+helper)
   return release
  },hostReply)
  assert.equal(await run(fail),code)
 }
})

test('The two practice editions retain the Windows guard and omit the automatic installer',async()=>{
 const source=async name=>readFile(new URL('../lab/pilot/'+name,import.meta.url),'utf8')
 for(const target of ['4173','tester']){
  const {config}=practiceTarget([target,'58618','58715'])
  const platform=adapt('platform.mjs',await source('platform.mjs'),config)
  const vbox=adapt('vbox.mjs',await source('vbox.mjs'),config)
  assert.match(platform,/function windowsVBox\(/)
  assert.match(platform,/['"]windows-x64['"]/)
  assert.match(vbox,/windowsVBox\(.+helper,executeVBox\)/)
  assert.match(vbox,/if\(host\.win&&!windowsService\)await vb\('list','vms'\)/)
  assert.match(vbox,/host\.win&&!windowsPath\(cfg\)/)
  assert.doesNotMatch(platform,/Нажми Enter|PowerShell|cmd\.exe/i)
 }
})

test('Conversion failures release both child handles before cleanup, including failed second spawn',{timeout:3000},async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'windows-ученик-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const image=path.join(dir,'тестовый образ.qcow2'),destination=path.join(dir,'диск.vdi')
 const header=Buffer.alloc(32)
 header.writeUInt32BE(0x514649fb)
 header.writeBigUInt64BE(3221225472n,24)
 await writeFile(image,header)
 for(const mode of ['throw','error','short']){
  const closed=[],spawned=[]
  function launch(file,args,opts){
   const index=spawned.length
   spawned.push({file,args,opts})
   if(index===1&&mode==='throw')throw Error('EACCES')
   const child=new EventEmitter()
   Object.assign(child,{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null,signalCode:null})
   const finish=code=>{
    if(child.exitCode!==null)return
    child.exitCode=code
    child.stdin.destroy()
    child.stdout.destroy()
    setImmediate(()=>{closed.push(index);child.emit('close',code)})
   }
   child.kill=()=>finish(1)
   if(mode==='error'&&index===1)setImmediate(()=>{child.emit('error',Error('ENOENT'));finish(1)})
   if(mode==='short'){
    if(index===0){child.stdout.end(Buffer.alloc(10));child.stdout.once('end',()=>finish(0))}
    else child.stdin.once('finish',()=>finish(0))
   }
   return child
  }
  await assert.rejects(expand(image,destination,()=>{},launch),/диск|место/)
  assert.deepEqual(closed.sort(),mode==='throw'?[0]:[0,1])
  assert.equal(spawned.length,2)
  assert.deepEqual(spawned[1].args,['convertfromraw','stdin',destination,'3221225472','--format','VDI'])
  assert.ok(spawned.every(({opts})=>opts.windowsHide&&opts.shell===false&&opts.timeout===900000))
 }
})
