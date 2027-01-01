import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {randomBytes,randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {AsyncLocalStorage} from 'node:async_hooks'
import {host,root,vbox,bundled,helper,valueOf as field,guestType,isChild,readyOnHost,windowsPath,windowsVBox} from './platform.mjs'
import {prepareTemplate} from './images.mjs'
export {root,vbox}
process.umask(0o077)
export const dir=path.join(os.homedir(),'.cyborg-obarg/pilot/vbox')
const vmroot=path.join(dir,'machines'),seedroot=path.join(dir,'seed')
import {machines,byID} from './machines.mjs'
import {media} from './media.mjs'
import {readMachineInfo,serviceGate} from './lifecycle.mjs'
import {requireBudget} from './host-memory.mjs'
const callService=serviceGate()
// A single explicit shutdown may re-read its own VM during the pause.
// Keep the background inventory, other requests and all starts blocked.
const stopScope=new AsyncLocalStorage()
export const duringStop=(m,fn)=>stopScope.run(m.id,fn)
export {machines,byID}
const secondary=new Set()
export function run(file,args,{input,timeout=30000,maxBuffer=1024*1024}={}){
 return new Promise((resolve,reject)=>{
  const p=execFile(file,args,{timeout,maxBuffer,windowsHide:true,env:host.win?process.env:{...process.env,PATH:'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8'}},(err,out,stderr)=>{
    if(err){const e=new Error((stderr.trim()||out.trim()||file+' exited '+err.code).slice(-1800));e.code=err.code;e.signal=err.signal;e.killed=err.killed;reject(e)}
    else resolve(out.trim())
  })
  p.stdin?.on('error',()=>{})
  p.stdin?.end(input)
 })
}
const executeVBox=(args,timeout)=>run(vbox,args,{timeout})
const invokeVBox=host.win?windowsVBox(host.supported&&bundled&&windowsPath(dir)&&helper,executeVBox):executeVBox
let windowsService=false
export async function vb(...args){
 // VirtualBox may still hold the medium or session lock just after cloning.
 const setup=['modifyvm','modifymedium','storagectl','storageattach'].includes(args[0])
 for(let attempt=0;;attempt++){
  try{
   const timeout=['showvminfo','list','--version'].includes(args[0])?10000:180000
   const output=await callService(args[0],()=>invokeVBox(args,timeout))
   if(host.win&&args[0]==='list'&&args[1]==='vms')windowsService=true
   return output
  }
  catch(e){
   if(host.win&&args[0]==='list'&&args[1]==='vms')windowsService=false
   if(!setup)throw e
   const locked=/locked for a session|being unlocked|locked for (read|writ)|VBOX_E_OBJECT_IN_USE|VERR_SHARING_VIOLATION|VBOX_E_INVALID_OBJECT_STATE|E_ACCESSDENIED|VBOX_E_INVALID_VM_STATE/i.test(e.message)
   if(locked&&attempt<3){await new Promise(r=>setTimeout(r,500*(attempt+1)));continue}
   const code=e.message.match(/\b(?:VBOX_E|VERR|NS_ERROR)_[A-Z_]+\b/)?.[0]
   if(args[0]==='storageattach'&&String(args.at(-1)).endsWith('.iso')&&args[args.indexOf('--port')+1]==='2')throw Error('Не удалось подключить ключ. Дождись загрузки установленной Debian и повтори подключение диска.')
   throw Error('Не удалось выполнить в VirtualBox команду '+args[0]+(code?' ('+code+')':'')+'. Дождись завершения операций в VirtualBox и нажми «Продолжить создание».')
  }
 }
}
export function vmName(m){
 if(!m.area)return m.id
 if(!/^(demo|own)-[1-9]\d?$/.test(m.area))throw Error('Неизвестный режим ВМ.')
 return m.area+'-'+m.id
}
const seed=m=>path.join(seedroot,vmName(m))
const registry=m=>path.join(seed(m),'record.json')
const read=async f=>JSON.parse(await fs.readFile(f,'utf8'))
const exists=async p=>{try{await fs.access(p);return true}catch{return false}}
async function save(m,r){
 await fs.writeFile(registry(m)+'.new',JSON.stringify(r))
 await fs.rename(registry(m)+'.new',registry(m))
}
export async function inspect(m){
 if(!await exists(registry(m)))return {state:'absent'}
 const rec=await read(registry(m))
 if(!/^[a-f0-9-]{36}$/.test(rec.uuid))throw Error('Повреждён идентификатор ВМ.')
 let info
 try{
  const args=['showvminfo',rec.uuid,'--machinereadable']
  info=stopScope.getStore()===m.id
   ?await callService('showvminfo',()=>invokeVBox(args,10000),true)
   :await readMachineInfo(()=>vb(...args))
 }
 catch(err){if(!rec.ready&&/VBOX_E_OBJECT_NOT_FOUND|Could not find|не найдена/i.test(err.message))return {state:'unfinished',rec};throw err}
 const cfg=field(info,'CfgFile')
 if(!cfg||host.win&&!windowsPath(cfg)||!isChild(await fs.realpath(vmroot),await fs.realpath(cfg))||field(info,'UUID')!==rec.uuid)throw Error('ВМ находится за пределами лаборатории.')
 return {state:rec.ready?field(info,'VMState'):'unfinished',rec,info,registered:true}
}
const sshPort=m=>String(secondary.has(m.id)?m.forward[0][0]:m.port)
const privateKey=m=>path.join(seed(m),'key')
export const sshArgs=m=>['-F','/dev/null','-p',sshPort(m),'-i',privateKey(m),'-o','IdentitiesOnly=yes','-o','BatchMode=yes','-o','ForwardAgent=no','-o','StrictHostKeyChecking=accept-new','-o','UserKnownHostsFile='+path.join(seed(m),'known_hosts'),'-o','ConnectTimeout=3','-o','LogLevel=ERROR','student@127.0.0.1']
export function forward(dest){
 const m=byID('net-01')
 if(bundled)return [helper,['workstation',privateKey(m),sshPort(m),dest]]
 if(!host.mac)throw Error('Открой готовую сборку курса.')
 return ['/usr/bin/ssh',['-T','-W',dest,...sshArgs(m)]]
}
export function connection(m,cmd,terminal){
 if(bundled)return [helper,terminal?
  ['pty',privateKey(m),sshPort(m),String(terminal.cols),String(terminal.rows)]:
  ['exec',privateKey(m),sshPort(m),cmd]]
 if(!host.mac)throw Error('Для этой системы открой готовую сборку курса.')
 if(!terminal)return ['/usr/bin/ssh',['-T','-oServerAliveInterval=10','-oServerAliveCountMax=2',...sshArgs(m),cmd]]
 const args=[root+'/desk/pty.py',String(terminal.cols),String(terminal.rows),'-tt','-e','none','-o','ClearAllForwardings=yes','-o','PermitLocalCommand=no','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',...sshArgs(m)]
 return ['/usr/bin/python3',['-I','-u',...args]]
}
export async function guest(m,script,timeout=14000){
 const {state}=await inspect(m)
 if(state!=='running')throw Error('Виртуальная машина выключена.')
 const execute=()=>run(...connection(m,'bash -s'),{input:script.replaceAll('\r\n','\n')+'\n',timeout})
 try{return await execute()}catch(e){
   if(m.id!=='guard-01'||e.code!==255)throw e
   if(secondary.has(m.id))secondary.delete(m.id)
   else secondary.add(m.id)
   return execute()
 }
}
export async function bootID(m){
 try{
   const nameCheck=m.id==='mail-01'?'':'test "$(hostname -s)" = '+m.id+' && '
   // Debian may keep /etc/sudoers.d at 0750. Check the installed rule as student.
   const gate=m.os==='install'?"test -s /etc/debian_version && sudo -n -l | grep -Fq 'NOPASSWD: /usr/bin/systemctl poweroff --no-block' && ":
    nameCheck+'test -f /var/lib/cloud/instance/boot-finished && '
   const ip='ip -o -4 addr show | grep -qF " '+m.ip+'/24 " && '
   const id=await guest(m,gate+ip+'cat /proc/sys/kernel/random/boot_id',6500)
   return /^[a-f0-9-]{36}$/.test(id)?id:''
 }catch{return ''}
}
export async function ready(m){return Boolean(await bootID(m))}
export function installerSetup(m,rec,pub){
 return `#!/bin/bash
set -eu
id student >/dev/null
test -d /home/student
install -d -m700 -o student -g student /home/student/.ssh
keys=/home/student/.ssh/authorized_keys
grep -qxF '${pub}' "$keys" 2>/dev/null || echo '${pub}' >> "$keys"
chown student:student "$keys"
chmod 600 "$keys"
# Only allow the course account to request a clean shutdown through the lab.
printf '%s\\n' 'student ALL=(root) NOPASSWD: /usr/bin/systemctl poweroff --no-block' | /usr/sbin/visudo -c -f - >/dev/null
printf '%s\\n' 'student ALL=(root) NOPASSWD: /usr/bin/systemctl poweroff --no-block' | install -m 0440 /dev/stdin /etc/sudoers.d/daymayr-poweroff
ifname=$(ls /sys/class/net | while read nic; do grep -qxi "${rec.mac2.match(/../g).join(':')}" /sys/class/net/$nic/address && echo "$nic" || true; done)
test -n "$ifname"
ip link set "$ifname" up
ip -4 addr show dev "$ifname" | grep -qF '${m.ip}/24' || ip addr add ${m.ip}/24 dev "$ifname"
mkdir -p /etc/network/interfaces.d
if [ ! -e /etc/network/interfaces.d/daymayr ]; then printf 'auto %s\niface %s inet static\n address ${m.ip}/24\n' "$ifname" "$ifname" > /etc/network/interfaces.d/daymayr; fi
echo 'DAYMAYR SSH ready'
`
}
export function guestDefaults(id){
 if(id==='final-01'||id==='client-01')return 'manage_etc_hosts: localhost'
 return 'manage_etc_hosts: true'+(id==='linux-01'?'\npackages: [tree]':'')
}
async function cloudInit(m,rec){
 const base=seed(m),source=path.join(base,m.os==='install'?'installer-key':'config')
 await fs.mkdir(source,{recursive:true})
 if(!await exists(privateKey(m))){
  if(bundled)await run(helper,['key',privateKey(m)])
  else await run('/usr/bin/ssh-keygen',['-q','-t','ed25519','-N','','-C','daymayr-'+m.id,'-f',privateKey(m)])
 }
 const pub=(await fs.readFile(base+'/key.pub','utf8')).trim()
 if(m.os==='install'){
  await fs.writeFile(source+'/setup.sh',installerSetup(m,rec,pub))
 }else{
  const config=`#cloud-config
hostname: ${m.id}
${guestDefaults(m.id)}
ssh_pwauth: false
disable_root: true
users:
  - name: student
    groups: [sudo]
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    lock_passwd: true
    shell: /bin/bash
    ssh_authorized_keys:
      - ${pub}
growpart:
  mode: auto
  devices: ['/']
resize_rootfs: true
final_message: "DAYMAYR Ubuntu ready"
`
  const mac=s=>s.match(/../g).join(':').toLowerCase()
  await fs.writeFile(source+'/user-data',config)
  await fs.writeFile(source+'/meta-data',`instance-id: ${rec.uuid}\nlocal-hostname: ${m.id}\n`)
  await fs.writeFile(source+'/network-config',`version: 2
ethernets:
  uplink:
    match:
      macaddress: "${mac(rec.mac1)}"
    dhcp4: true
    dhcp6: false
  lab:
    match:
      macaddress: "${mac(rec.mac2)}"
    dhcp4: false
    dhcp6: false
    addresses: [${m.ip}/24]
    optional: true
`)
 }
 const label=m.os==='install'?'student-key':'cidata',iso=path.join(base,label+'.iso')
 if(!await exists(iso)){
  const tmp=await fs.mkdtemp(path.join(base,'cd.'))
  try{
   const next=path.join(tmp,label+'.iso')
   if(bundled)await run(helper,['seed',source,label,next])
   else await run('/usr/bin/hdiutil',['makehybrid','-o',next,source,'-iso','-joliet','-default-volume-name',label])
   await fs.rename(next,iso)
  }finally{await fs.rm(tmp,{recursive:true,force:true})}
 }
 if(!host.mac)return
 const quote=t=>"'"+t.replaceAll("'","'\\''")+"'"
 await fs.writeFile(base+'/shell.command','#!/bin/bash\nexec /usr/bin/ssh '+sshArgs(m).map(quote).join(' ')+'\n',{mode:0o700})
}
export async function create(m,progress=()=>{}){
 if(!machines.includes(m))throw Error('Неизвестная ВМ')
 const guestOS=guestType(host,m.os)
 if(!readyOnHost())throw Error('Открой сборку курса для '+host.label+'. В ней есть программа подготовки ВМ.')
 const prev=await inspect(m)
 if(!['absent','unfinished'].includes(prev.state))return
 await fs.mkdir(vmroot,{recursive:true});await fs.mkdir(seed(m),{recursive:true})
 let iso
 const template=m.os==='debian'?'bookworm':'noble'
 if(m.os==='install'){
   progress('Проверяю установочный ISO Debian 12 · '+host.image)
   iso=await media('install',progress)
 }else if(!await exists(path.join(dir,template+'.vdi'))){
   progress('Подготавливаю системный диск '+(m.os==='debian'?'Debian 12':'Ubuntu 24.04'))
   await prepareTemplate(dir,template,progress)
 }
 const randomMac=()=>'080027'+randomBytes(3).toString('hex').toUpperCase()
 const rec=prev.rec||{uuid:randomUUID(),mac1:randomMac(),mac2:randomMac(),ready:false}
 await save(m,rec)
 if(!iso)await cloudInit(m,rec)
 const uid=rec.uuid
 if(!prev.registered)await vb('createvm','--name',vmName(m),'--uuid',uid,'--platform-architecture',host.image==='arm64'?'arm':'x86','--ostype',guestOS,'--basefolder',vmroot,'--groups','/DAYMAYR-Linux','--register')
 const {info}=await inspect(m)
 const disk=path.join(path.dirname(field(info,'CfgFile')),'system.vdi')
 const args=['modifyvm',uid,'--memory',String(m.ram*1024),'--cpus','2','--firmware','efi','--graphicscontroller','vmsvga','--vram','32','--boot1','disk','--boot2','dvd','--boot3','none','--boot4','none','--nic1','nat','--nictype1','virtio','--macaddress1',rec.mac1,'--nic2','intnet','--intnet2',m.ip.startsWith('10.')?'DAYMAYR-Pair':'DAYMAYR-Linux-Pilot','--nictype2','virtio','--macaddress2',rec.mac2,'--cableconnected1','on','--cableconnected2','on']
 if(host.image==='amd64')args.push('--ioapic','on')
 if(m.os==='install'&&host.image==='arm64')args.push('--usb-xhci','on','--keyboard','usb','--mouse','usbtablet')
 if(!info.includes('"labssh,tcp,'))args.push('--natpf1','labssh,tcp,127.0.0.1,'+m.port+',,22')
 if(m.http&&!info.includes('"labweb,tcp,'))args.push('--natpf1','labweb,tcp,127.0.0.1,'+m.http+',,80')
 for(const [local,remote,proto='tcp'] of m.forward){
  if(!info.includes('"lab'+local+','))args.push('--natpf1','lab'+local+','+proto+',127.0.0.1,'+local+',,'+remote)
 }
 await vb(...args)
 progress('Копирую системный диск и подключаю сеть')
 if(!await exists(disk)){
  if(iso)await vb('createmedium','disk','--filename',disk,'--size',String(m.size*1024),'--format','VDI')
  else await vb('clonemedium','disk',path.join(dir,template+'.vdi'),disk,'--format','VDI')
 }
 if(!iso)await vb('modifymedium','disk',disk,'--resize',String(m.size*1024))
 if(!info.includes('="LabSATA"'))await vb('storagectl',uid,'--name','LabSATA','--add','sata','--controller','IntelAhci','--portcount','5','--bootable','on')
 await vb('storageattach',uid,'--storagectl','LabSATA','--port','0','--device','0','--type','hdd','--medium',disk)
 await vb('storageattach',uid,'--storagectl','LabSATA','--port','1','--device','0','--type','dvddrive','--medium',iso||path.join(seed(m),'cidata.iso'))
 if(iso)await vb('storageattach',uid,'--storagectl','LabSATA','--port','2','--device','0','--type','dvddrive','--medium','emptydrive')
 for(const [i,mb] of m.disks.entries()){
  const file=path.join(path.dirname(disk),'practice-'+(i+1)+'.vdi')
  if(!await exists(file))await vb('createmedium','disk','--filename',file,'--size',String(mb),'--format','VDI')
  await vb('storageattach',uid,'--storagectl','LabSATA','--port',String(i+2),'--device','0','--type','hdd','--medium',file)
 }
 await save(m,{...rec,ready:true})
}
export async function mountInstallerKey(){
 const m=byID('install-01')
 const {state,rec,info}=await inspect(m)
 if(state!=='running')throw Error('Сначала запусти Debian.')
 const cd=field(info,'"LabSATA-2-0"')
 const iso=path.join(seed(m),'student-key.iso')
 if(cd===iso)return
 if(cd!=='emptydrive')throw Error('Второй привод занят. Извлеки диск из второго привода в VirtualBox.')
 if(field(info,'"LabSATA-1-0"')!=='emptydrive')throw Error('Дождись завершения установки. Извлеки установочный ISO из первого привода.')
 await cloudInit(m,rec)
 await vb('storageattach',rec.uuid,'--storagectl','LabSATA','--port','2','--device','0','--type','dvddrive','--medium',iso)
}
export async function start(m,inventory){
 const {state,rec,info}=await inspect(m)
 if(state==='running')return
 if(!['poweroff','aborted','saved'].includes(state))throw Error('Сначала создай виртуальную машину.')
 // The disk may have taken minutes to prepare. Re-read the actual VM size
 // and remeasure the host here, including when restoring saved RAM.
 const ram=Number(field(info,'memory'))/1024
 const current=(inventory||[]).map(v=>v.id===m.id?{...v,state,ram}:v)
 await requireBudget(current,[m.id])
 await vb('startvm',rec.uuid,'--type',m.os==='install'?'gui':'headless')
}
export async function stop(m){
 const {state,rec}=await inspect(m)
 if(state!=='running')throw Error('Машина уже выключена или занята.')
 if(m.id==='pbx-01'){
   // Let the nested service flush its disk before shutting down the enclosing VM.
   const shutdown=`if systemctl is-active --quiet daymayr-pbx; then
 timeout 15 ssh -n -F /dev/null -i "$HOME/.ssh/daymayr-pbx" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -p 2245 student@127.0.0.1 'sudo -n systemctl poweroff --no-block' || :
 for i in {1..150};do systemctl is-active --quiet daymayr-pbx || exit 0; sleep 1;done
 exit 1
fi`
   try{await guest(m,shutdown,180000)}
   catch{throw Error('Дождись загрузки Debian в pbx-01 или штатно выключи её из ~/pbx, затем повтори остановку.')}
 }
 try{await guest(m,'sudo -n systemctl poweroff --no-block')}catch{
   if((await inspect(m)).state==='running')await vb('controlvm',rec.uuid,'acpipowerbutton')
 }
}
export async function terminal(m){
 if(!host.mac)throw Error('Выбери «SSH в уроке», чтобы открыть терминал прямо на сайте.')
 if(!await ready(m))throw Error('Linux ещё не готов.')
 if(m.id==='guard-01'){
   const quote=t=>"'"+t.replaceAll("'","'\\''")+"'"
   await fs.writeFile(seed(m)+'/shell.command','#!/bin/bash\nexec /usr/bin/ssh '+sshArgs(m).map(quote).join(' ')+'\n',{mode:0o700})
 }
 await run('/usr/bin/open',['-a','Terminal',seed(m)+'/shell.command'])
}
export async function version(){
 const release=await vb('--version')
 // A direct agent request may precede the catalogue's /lab-status check.
 // Verify the service before creating a registry or preparing a disk.
 if(host.win&&!windowsService)await vb('list','vms')
 return release
}
