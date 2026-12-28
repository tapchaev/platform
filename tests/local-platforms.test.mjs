import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {profile,binaries,diagnose,guestType,isChild,valueOf} from '../lab/pilot/platform.mjs'
import {expandedSize} from '../lab/pilot/images.mjs'
import {imageFile,verifyImage} from '../lab/pilot/media.mjs'
import {machines} from '../lab/pilot/machines.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'

const mac=profile('darwin','arm64')
const win=profile('win32','x64','x86_64')
const linux=profile('linux','x64','x86_64')

test('Одинаковые 47 работ и 22 профиля на Mac ARM и Windows/Linux x64',()=>{
 assert.equal(lessons.length,47)
 assert.equal(machines.length,22)
 assert.deepEqual([...new Set(lessons.flatMap(t=>t.ids))].sort(),machines.map(t=>t.id).sort())
 for(const h of [mac,win,linux]){
  const arm=h===mac
  assert.ok(h.supported)
  assert.equal(h.image,arm?'arm64':'amd64')
  for(const vm of machines){
   assert.equal(guestType(h,vm.os),(vm.os==='ubuntu'?'Ubuntu24_LTS':'Debian12')+(arm?'_arm64':'_64'))
  }
  for(const key of ['noble','install',h.image]){
   const info=imageFile(key,h.image)
   assert.ok(info.url.startsWith('https://')&&info.url.includes(h.image))
   assert.match(info.sum,/^[0-9a-f]{64}([0-9a-f]{64})?$/)
   assert.equal(path.basename(info.file),info.file)
   assert.notEqual(info.file,imageFile(key===h.image?arm?'amd64':'arm64':key,arm?'amd64':'arm64').file)
  }
 }
 for(const h of [profile('linux','arm64'),profile('win32','x64','ARM64'),profile('win32','ia32')]){
  assert.equal(h.supported,false)
  assert.throws(()=>guestType(h,'ubuntu'),/Intel/)
 }
})

test('VBoxManage · пробелы, кириллица, разные диски Windows и CRLF',()=>{
 const base='D:\\Ученик\\Диски ВМ'
 assert.deepEqual(binaries(win,{VBOX_MSI_INSTALL_PATH:base},()=>true),{
  vbox:base+'\\VBoxManage.exe',manager:base+'\\VirtualBox.exe'
 })
 assert.ok(binaries(win,{},()=>false).vbox.startsWith('C:\\Program Files\\Oracle\\'))
 assert.equal(binaries(linux,{},file=>file.startsWith('/opt/')).vbox,'/opt/VirtualBox/VBoxManage')
 assert.ok(binaries(mac).vbox.startsWith('/Applications/'))
 const file=base+'\\linux-01\\Мои=данные.vbox'
 const text='CfgFile="'+file.replaceAll('\\','\\\\')+'"\r\nVMState="running"\r\n'
 assert.equal(valueOf(text,'CfgFile'),file)
 assert.equal(valueOf(text,'VMState'),'running')
 assert.ok(isChild(base,file,path.win32))
 for(const wrong of [base,base+'2\\other',base+'\\..\\other','E:\\vm','\\\\server\\folder\\x']){
  assert.equal(isChild(base,wrong,path.win32),false)
 }
 assert.equal(isChild('/tmp/vbox','/tmp/vbox-copy/a',path.posix),false)
})

test('Подготовка проверяет доступность VirtualBox без создания ВМ и без передачи их списка в курс',async()=>{
 const log=[]
 const run=async(...args)=>{log.push(args);return args[0]==='list'?'private name':'7.2.24r175303'}
 assert.equal(await diagnose(run,win,true),'ready')
 assert.deepEqual(log,[['--version'],['list','vms']])
 assert.equal(await diagnose(run,linux,true,()=>false),'driver')
 assert.equal(await diagnose(run,linux,true,()=>true),'ready')
 assert.equal(await diagnose(run,linux,false),'package')
 assert.equal(await diagnose(async()=>{throw Error()},mac,true),'virtualbox')
 assert.equal(await diagnose(async k=>{if(k==='list')throw Error('IPC');return '7.2.0'},win,true),'service')
 assert.equal(await diagnose(async()=>'6.1',linux,true),'version')
 assert.equal(await diagnose(run,profile('linux','arm64'),true),'unsupported')
})
test('Диск без правильной суммы, размера или формата не попадёт в конвертер',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'учебный-диск-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const f=path.join(dir,'ubuntu.img')
 await writeFile(f,'abc')
 assert.equal(await verifyImage(f,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'),true)
 assert.equal(await verifyImage(f,imageFile('noble','amd64').sum),false)
 await assert.rejects(expandedSize(f),/формат/)
 const buf=Buffer.alloc(32)
 buf.writeUInt32BE(0x514649fb)
 await writeFile(f,buf)
 await assert.rejects(expandedSize(f),/формат/)
 buf.writeBigUInt64BE(3758096384n,24)
 await writeFile(f,buf)
 assert.equal(await expandedSize(f),3758096384)
 assert.throws(()=>imageFile('noble','../other'),/образа/)
})
test('Три входа запускают один и тот же локальный курс',async()=>{
 for(const h of [mac,linux,win]){
  const text=await readFile(new URL('../'+h.launcher,import.meta.url),'utf8')
  assert.match(text,/runtime[\\/]node/)
  assert.match(text,/lab[\\/]pilot[\\/]course\.mjs/)
  assert.doesNotMatch(text,/sudo|curl|Invoke-WebRequest/)
  if(h.win){
   assert.ok(text.includes('"%~dp0runtime\\node.exe" "%~dp0lab\\pilot\\course.mjs"'))
   assert.doesNotMatch(text,/pushd|(?<!\r)\n/)
  }
 }
 const scope={}
 for(const t of lessons){
  const ram=t.ids.map(id=>machines.find(m=>m.id===id).ram).join('+')
  ;(scope[ram]??=[]).push(t.n)
 }
 assert.equal(scope['2'].length,37)
 assert.deepEqual(scope['3'],[46])
 assert.deepEqual(scope['5'],[45])
 assert.deepEqual(scope['2+2'],[20,22,23,24,25,43])
 assert.deepEqual(scope['3+2'],[47,48])
})
