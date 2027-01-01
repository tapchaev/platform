// Paths and host capabilities are resolved locally. Browser input must never
// select a program, SSH destination, guest architecture or disk filename.
import {existsSync} from 'node:fs'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import os from 'node:os'
import path from 'node:path'

export function profile(platform,arch,machine=arch){
 const win=platform==='win32',mac=platform==='darwin',arm=mac&&arch==='arm64'
 const amd64=arch==='x64'&&(win?/^(?:x64|x86_64|amd64)$/i.test(machine):platform==='linux'&&!/arm|aarch/i.test(machine))
 const supported=arm||amd64
 return {
  win,mac,supported,platform,arch,
  label:arm?'macOS · Apple Silicon':amd64?(win?'Windows':'Linux')+' · Intel/AMD':platform+' · '+arch,
  image:supported?(arm?'arm64':'amd64'):null,
  launcher:mac?'Открыть курс.command':win?'Start.cmd':'./start.sh'
 }
}
export const host=profile(process.platform,process.arch,os.machine())
export const root=path.dirname(fileURLToPath(import.meta.url))
export const helper=path.join(root,'bin','lab-tool'+(host.win?'.exe':''))
// A drive-relative path, a share or a device namespace must never select
// a program or turn a local compatibility check into a network request.
export const windowsPath=value=>typeof value==='string'&&/^[a-z]:[\\/]/i.test(value)&&
 !/[\x00-\x1f"<>:|?*]/.test(value.slice(2))&&!value.slice(3).split(/[\\/]/).some(part=>/[ .]$/.test(part))
export const bundled=(!host.win||windowsPath(helper))&&existsSync(helper)
export const cache=path.join(host.mac?path.join(os.homedir(),'Library','Caches'):
 host.win?windowsPath(process.env.LOCALAPPDATA)?process.env.LOCALAPPDATA:path.join(os.homedir(),'AppData','Local'):
 process.env.XDG_CACHE_HOME||path.join(os.homedir(),'.cache'),'CyborgObarg','Linux')
export function binaries(h,env=process.env,exists=existsSync){
 if(h.mac)return {vbox:'/Applications/VirtualBox.app/Contents/MacOS/VBoxManage',manager:'/Applications/VirtualBox.app'}
 if(h.win){
  const paths=[env.VBOX_MSI_INSTALL_PATH,env.VBOX_INSTALL_PATH,
   ...[env.ProgramW6432,env.ProgramFiles,'C:\\Program Files'].filter(windowsPath).map(p=>path.win32.join(p,'Oracle','VirtualBox'))].filter(windowsPath)
  const dir=paths.find(p=>exists(path.win32.join(p,'VBoxManage.exe')))||paths.at(-1)
  return {vbox:path.win32.join(dir,'VBoxManage.exe'),manager:path.win32.join(dir,'VirtualBox.exe')}
 }
 const dir=['/usr/bin','/usr/lib/virtualbox','/opt/VirtualBox'].find(p=>exists(p+'/VBoxManage'))||'/usr/bin'
 return {vbox:dir+'/VBoxManage',manager:dir+(dir==='/usr/bin'?'/virtualbox':'/VirtualBox')}
}
export const {vbox,manager}=binaries(host)
export function setupHint(h=host,native=process.argv.includes('--desktop')){
 if(h.mac&&native)return 'Открой DAYMAYR Lab в строке меню Mac. Нажми «Установить VirtualBox» или дождись окончания установки, если она уже идёт.'
 return 'Если ты отложил установку, закрой окно запуска и снова открой '+h.launcher+'. Нажми Enter, чтобы установить VirtualBox.'
}
export function guestType(h,os){
 if(!h.supported)throw Error('Нужны Windows или Linux на Intel/AMD x64, либо Mac с Apple Silicon.')
 return (os==='ubuntu'?'Ubuntu24_LTS':'Debian12')+(h.image==='arm64'?'_arm64':'_64')
}
const windowsRelease=version=>/^7\.2\.\d+(?:r\d+)?$/.test(version)
// Only an explicit agent request reaches this gate. A process running under
// Windows on Arm can report x64. The packaged helper checks the native host.
// Share one probe across simultaneous requests and retry after a failed probe.
export function windowsVBox(file,execute,probe=promisify(execFile)){
 let checked=false,compatible=false,pending
 const failure=diagnosis=>Object.assign(Error('Проверь совместимость Windows, комплекта Lab и VirtualBox.'),{diagnosis})
 async function check(){
  compatible=false
  if(!checked){
   if(!windowsPath(file))throw failure('package')
   let native
   try{
    const result=await probe(file,['host','windows-x64'],{windowsHide:true,shell:false,timeout:5000,maxBuffer:256})
    native=result.stdout.trim()
   }catch{throw failure('package')}
   if(native==='unsupported')throw failure('unsupported')
   if(native!=='amd64')throw failure('package')
   checked=true
  }
  const release=(await execute(['--version'],10000)).trim()
  if(!windowsRelease(release))throw failure('version')
  compatible=true
  return release
 }
 return async(args,timeout)=>{
  if(!compatible||pending||args[0]==='--version'){
   pending??=check().finally(()=>{pending=undefined})
   const release=await pending
   if(args[0]==='--version')return release
  }
  return execute(args,timeout)
 }
}
export async function diagnose(call,h=host,installed=readyOnHost(),exists=existsSync){
 if(!h.supported)return 'unsupported'
 if(!installed)return 'package'
 let version
 try{version=await call('--version')}catch(error){
  return h.win&&['package','unsupported','version'].includes(error?.diagnosis)?error.diagnosis:'virtualbox'
 }
 if(typeof version!=='string'||(h.win?!windowsRelease(version.trim()):!/^7\.(?:[2-9]|\d{2,})\.|^[89]\./m.test(version)))return 'version'
 // Listing VMs actually contacts VBoxSVC. Never return inventory or host paths.
 try{await call('list','vms')}catch{return 'service'}
 if(h.platform==='linux'&&!exists('/dev/vboxdrv'))return 'driver'
 return 'ready'
}
export function readyOnHost(){
 if(!host.supported)return false
 return host.mac||bundled
}
// Windows uses drive letters, backslashes and CRLF in showvminfo. Check real
// paths after symlink resolution. Never operate on a VM outside this lab.
export function isChild(base,file,api=path){
 const relative=api.relative(base,file)
 return !!relative&&relative!=='..'&&!relative.startsWith('..'+api.sep)&&!api.isAbsolute(relative)
}
export function valueOf(s,key){
 const line=s.split(/\r?\n/).find(l=>l.startsWith(key+'='))
 if(!line)return undefined
 const field=line.slice(key.length+1).replace(/^"|"$/g,'')
 return /^[a-zA-Z]:\\/.test(field)?field.replaceAll('\\\\','\\'):field
}
export function openLocal(what){
 const browser=what==='course'
 if(!browser&&what!=='manager')throw Error('Неизвестное приложение.')
 const url='http://127.0.0.1:58618/#/courses'
 const app=host.mac?'/usr/bin/open':!browser?manager:host.win?
  path.win32.join(windowsPath(process.env.SystemRoot)?process.env.SystemRoot:'C:\\Windows','explorer.exe'):'/usr/bin/xdg-open'
 const args=browser?[url]:host.mac?[manager]:[]
 return new Promise((resolve,reject)=>{
  const child=spawn(app,args,{detached:true,stdio:'ignore',windowsHide:false})
  child.once('error',()=>reject(Error(browser?'Открой в браузере '+url:'Открой VirtualBox через меню приложений.')))
  child.once('spawn',()=>{child.unref();resolve()})
 })
}
