// Only the local launcher can request installation. No URLs, filenames or
// privileged commands come from the course, the browser or a remote manifest.
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {mkdtemp,readFile,rm,mkdir} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {createInterface} from 'node:readline/promises'
import {host,binaries,bundled,diagnose} from './platform.mjs'
import {download,verifyImage} from './media.mjs'
import {vb,run} from './vbox.mjs'

const version='7.2.24',build=version+'-175303'
const oracle='https://download.virtualbox.org/virtualbox/'+version+'/'
// https://download.virtualbox.org/virtualbox/7.2.24/SHA256SUMS · base package only
const debs=new Map([
 ['debian:bookworm','a8efc6ea9d15302a50845bb1000472b679efd6d2675772ee2d77b3e04c298ca4'],
 ['debian:trixie','22e1c125acc94d31e66aab345b0c448c3501b104fcce2c7cdcf33a6320318ee5'],
 ['ubuntu:jammy','22337d975714a7886e8d6561c8f2781a15bdff3afa7add68e0b0ab30f9cb35bd'],
 ['ubuntu:noble','31822c28b6ccbd4eb5bdc47a5a4311fdd9827cbe0177ba3073660af39b599291'],
 ['ubuntu:resolute','4198529e2e02d6006bf01b3c336fb65ddd5aaad31a1953091d0784117a6c516b']
])
export function virtualBoxPackage(h,release=''){
 if(!h.supported)throw Error('Для этой системы нет подходящей сборки DAYMAYR Lab.')
 const base='VirtualBox-'+build
 if(h.mac)return {url:oracle+base+'-macOSArm64.dmg',sum:'f3561eaeca926c4b06796c3b24b4dd30dac35f9b7488d4cd4e8744e22ccff755'}
 if(h.win)return {url:oracle+base+'-Win.exe',sum:'689ce8e01977ebbc083ff2b7ba330f827d96e4a2d571738ef7882edf2a454bb5'}
 const id=release.match(/^ID=["']?([a-z]+)["']?$/m)?.[1]
 const name=release.match(/^VERSION_CODENAME=["']?([a-z]+)["']?$/m)?.[1]
 const sum=debs.get(id+':'+name)
 if(!sum)throw Error('Автоустановка доступна для Ubuntu 22.04, 24.04 и 26.04 LTS и Debian 12 и 13 на Intel/AMD. На другой системе установи VirtualBox 7.2 из своего репозитория и снова запусти курс.')
 return {url:oracle+'virtualbox-7.2_'+build+'~'+(id==='ubuntu'?'Ubuntu':'Debian')+'~'+name+'_amd64.deb',sum}
}

export function alreadyInstalled(h=host,exists=existsSync){
 const {manager,vbox}=binaries(h,process.env,exists)
 return exists(vbox)||exists(manager)||h.platform==='linux'&&exists('/opt/VirtualBox')
}

async function getPackage(spec,dir,label,progress,signal){
 const file=path.join(dir,path.basename(spec.url))
 await download(spec.url,file,progress,label,signal)
 progress('Проверяю файл '+label)
 if(!await verifyImage(file,spec.sum))throw Error('Файл '+label+' не прошёл проверку. Установку остановил. Попробуй скачать ещё раз.')
 signal?.throwIfAborted()
 return file
}

// sudo reads from the controlling terminal. DAYMAYR never receives a password.
// Recheck the root-owned copy immediately before invoking APT.
async function installDeb(file,sum){
 if(!existsSync('/usr/bin/sudo'))throw Error('Установку должен подтвердить администратор компьютера с доступом к sudo.')
 const kernel=os.release()
 if(!/^[a-zA-Z0-9._+-]+$/.test(kernel))throw Error('Не удалось определить версию ядра Linux.')
 const script=[
  'export PATH=/usr/sbin:/usr/bin:/sbin:/bin',
  'umask 077',
  'dir=$(mktemp -d /var/tmp/daymayr.XXXXXXXX)',
  "trap 'rm -rf -- \"$dir\"' EXIT",
  'cp -- "$1" "$dir/virtualbox.deb"',
  'cd "$dir"',
  'echo "$2  virtualbox.deb" | sha256sum --check --status',
  'test ! -e /usr/bin/VBoxManage && test ! -e /usr/lib/virtualbox/VBoxManage && test ! -e /opt/VirtualBox || exit 3',
  'chmod 755 "$dir"; chmod 644 virtualbox.deb',
  'umask 022',
  'export DEBIAN_FRONTEND=readline',
  'echo "Обновляю список пакетов Linux…"',
  'apt-get -qq update',
  'echo "Ставлю зависимости и собираю драйвер VirtualBox. Это может занять несколько минут."',
  'apt-get -qq -o Dpkg::Use-Pty=0 -y --no-remove --no-install-recommends install "./virtualbox.deb" "linux-headers-$3" gcc make perl'
 ].join('\n')
 const result=await new Promise((resolve,reject)=>{
  const p=spawn('/usr/bin/sudo',['--','/bin/sh','-eu','-c',script,'daymayr',file,sum,kernel],{stdio:['inherit','pipe','inherit']})
  // Suppress only dpkg chatter. Keep stdin, the sudo prompt and stderr on
  // the terminal, and pass through questions that don't end with a newline.
  p.stdout.setEncoding('utf8').on('data',chunk=>{
   for(const line of chunk.split(/(?<=\n)/)){
    if(!/^(Selecting previously|Preparing to unpack|Unpacking |Setting up |Processing triggers|\(Reading database|Выбор ранее|Подготовка к распаковке|Распаковывается |Настраивается |Обрабатываются триггеры|\(Чтение базы)/.test(line))process.stdout.write(line)
   }
  })
  p.once('error',reject)
  p.once('exit',resolve)
 })
 if(result!==0)throw Error('Установка не завершена. Проверь доступ к sudo, репозиториям и заголовкам ядра linux-headers-'+kernel+'.')
}

export async function installVirtualBox(progress,signal){
 const current=await diagnose(vb,host,bundled)
 if(current!=='virtualbox')return current
 if(alreadyInstalled())return 'service'
 const spec=virtualBoxPackage(host,host.platform==='linux'?await readFile('/etc/os-release','utf8'):'')
 const dir=await mkdtemp(path.join(os.tmpdir(),'daymayr-vbox-'))
 try{
  const file=await getPackage(spec,dir,'VirtualBox',progress,signal)
  if(alreadyInstalled())return 'service'
  const authorize=()=>{
   signal?.throwIfAborted()
   progress('Подтверди установку в системном окне',false)
  }
  if(host.mac)await installMac(file,dir,authorize)
  else if(host.win)await installWindows(file,dir,spec.sum,progress,signal,authorize)
  else{
   progress('Для установки VirtualBox и драйвера нужен sudo. Если система попросит пароль, введи его в терминале.',false)
   await installDeb(file,spec.sum)
  }
  progress('Проверяю связь с VirtualBox',false)
  const status=await diagnose(vb,host,bundled)
  if(status==='virtualbox')throw Error('После установки VirtualBox пока не отвечает. Проверь, завершилась ли установка, затем повтори проверку.')
  return status
 }finally{
  await rm(dir,{recursive:true,force:true})
 }
}

export async function offerInstallation(){
 if(!bundled||!process.stdin.isTTY||!process.stdout.isTTY||!host.supported)return
 const state=await diagnose(vb,host,bundled)
 if(state==='ready')return
 if(state==='driver')return console.log('VirtualBox уже есть. Проверь драйвер ядра и подтверждение ключа Secure Boot, затем открой курс снова.')
 if(state==='version')return console.log('Для практики нужен VirtualBox 7.2. Обнови свою версию, когда будет удобно. Lab не будет её заменять.')
 if(state!=='virtualbox'||alreadyInstalled())return console.log('VirtualBox уже есть, но не отвечает. Открой его и проверь сообщение об ошибке.')
 const rl=createInterface({input:process.stdin,output:process.stdout})
 let answer
 try{
  console.log('\nДля практики нужен VirtualBox '+version+'. Lab бесплатно скачает базовую версию с сайта Oracle и проверит файл.')
  if(host.win)console.log('Если не хватает Microsoft Visual C++ x64, Lab сначала установит этот компонент Microsoft.')
  if(host.platform==='linux')console.log('Система установит и зависимости для драйвера. Нужен доступ к sudo.')
  answer=await rl.question('Нажми Enter, чтобы установить, или напиши «позже» и нажми Enter, чтобы открыть курс без установки. ')
 }finally{rl.close()}
 if(answer.trim())return
 try{
  const status=await installVirtualBox(message=>console.log(message))
  if(status==='ready')console.log('Готово! VirtualBox на связи.')
  else if(status==='driver')console.log('Драйвер VirtualBox не загрузился. Проверь сборку модуля и подтверждение ключа Secure Boot, затем перезапусти курс.')
  else console.log('Пока нет связи с VirtualBox. Если система запросила перезагрузку, перезагрузи компьютер и открой курс снова.')
 }catch(error){
  console.log('Не удалось установить VirtualBox. '+error.message+'\nПовторить установку можно при следующем запуске. Уроки 1 и 2 работают без виртуальной машины.')
 }
}

// Mount without privileges, inspect the signed component, then give only the
// validated Oracle package to Apple's installer. Used by the offline release test.
export async function withMacPackage(image,dir,operation){
 const mount=path.join(dir,'Oracle')
 await mkdir(mount)
 await run('/usr/bin/hdiutil',['attach','-quiet','-readonly','-nobrowse','-mountpoint',mount,image],{timeout:120000})
 try{
  const pkg=path.join(mount,'VirtualBox.pkg')
  const signature=await run('/usr/sbin/pkgutil',['--check-signature',pkg])
  if(!signature.includes('Developer ID Installer: Oracle America, Inc. (VB5E2TV963)'))throw Error('Oracle')
  await run('/usr/sbin/spctl',['--assess','--type','install',pkg],{timeout:90000})
  await operation(pkg)
 }finally{
  await run('/usr/bin/hdiutil',['detach','-quiet',mount],{timeout:60000})
 }
}

async function installMac(image,dir,authorize){
 let requested=false
 try{
  await withMacPackage(image,dir,async pkg=>{
   authorize()
   requested=true
   // The DMG belongs to the student. Never run a package from a writable
   // directory as root, even after checking its signature as the user.
   const script=[
    'umask 077',
    'dir=$(/usr/bin/mktemp -d /private/tmp/daymayr.XXXXXXXX)',
    "trap '/bin/rm -rf \"$dir\"' EXIT",
    '/bin/cp "$1" "$dir/VirtualBox.pkg"',
    'cd "$dir"',
    'echo "874fe5a8fcdf2ea709087db2536e6a37723b6e61c6cf11cded9a3301444b4e23  VirtualBox.pkg" | /usr/bin/shasum -a 256 -c -',
    'test ! -e /Applications/VirtualBox.app',
    '/usr/sbin/installer -pkg "$dir/VirtualBox.pkg" -target /'
   ].join('\n')
   const osa=['on run argv',
    'do shell script ("/bin/sh -eu -c " & quoted form of (item 1 of argv) & " daymayr " & quoted form of (item 2 of argv)) with administrator privileges with prompt "DAYMAYR Lab установит бесплатный VirtualBox от Oracle для учебных серверов."',
    'end run'].join('\n')
   await run('/usr/bin/osascript',['-e',osa,script,pkg],{timeout:900000})
  })
 }catch(error){
  if(error.name==='AbortError')throw error
  if(!requested)throw Error('Не удалось проверить установщик Oracle. Проверь интернет и свободное место на Mac. Повтори попытку.')
  if(error.message.includes('(-128)'))throw Error('Ты отменил установку. Можешь вернуться к ней позже.')
  throw Error('macOS не завершила установку. Проверь свободное место и доступ к учётной записи администратора.')
 }
}

// Microsoft.VCRedist.2015+.x64 14.52.37029.0, required by the Oracle Windows package.
const vcSum='9c02c9ed120f671b900e6b9471d890e3b2414117a7e53f4ae2e855466fa2b7c9'
const vc={sum:vcSum,url:'https://download.visualstudio.microsoft.com/download/pr/78d061c5-9ef3-42ab-98ed-3309d1095dc4/'+vcSum.toUpperCase()+'/VC_redist.x64.exe'}

async function installWindows(file,dir,sum,progress,signal,authorize){
 const system=path.win32.join(process.env.SystemRoot||'C:\\Windows','System32')
 const needsVC=['vcruntime140.dll','vcruntime140_1.dll','msvcp140.dll'].some(n=>!existsSync(path.win32.join(system,n)))
 if(needsVC)await getPackage(vc,dir,'Microsoft Visual C++',progress,signal)
 authorize()
 // No password passes through Node. Keep each verified file locked against
 // writes until UAC and its installer finish. Do not restart the computer.
 const script=[
  "$ErrorActionPreference='Stop'",
  'function Install-Verified($name,$hash,$publisher,$flags) {',
  ' $p=Join-Path $env:DAYMAYR_SETUP $name',
  ' $lock=[IO.File]::OpenRead($p)',
  ' try {',
  '  $sig=Get-AuthenticodeSignature -LiteralPath $p',
  "  if ($sig.Status -ne 'Valid' -or !$sig.SignerCertificate.Subject.Contains($publisher) -or (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $hash) {exit 12}",
  '  $proc=Start-Process -FilePath $p -ArgumentList $flags -Verb RunAs -Wait -PassThru',
  '  if ($proc.ExitCode -ne 0) {exit $proc.ExitCode}',
  ' } finally { $lock.Dispose() }',
  '}',
  needsVC?"Install-Verified 'VC_redist.x64.exe' '"+vcSum+"' 'Microsoft Corporation' '/install /passive /norestart'":'',
  "Install-Verified '"+path.basename(file)+"' '"+sum+"' 'Oracle America, Inc.' '--silent -msiparams REBOOT=ReallySuppress'"
 ].join('\n')
 const code=await new Promise((resolve,reject)=>{
  const p=spawn(path.win32.join(system,'WindowsPowerShell','v1.0','powershell.exe'),
   ['-NoProfile','-NonInteractive','-Command',script],
   {cwd:dir,env:{...process.env,DAYMAYR_SETUP:dir},stdio:'inherit'})
  p.once('error',reject)
  p.once('exit',resolve)
 })
 if(code===3010)throw Error('Windows просит перезагрузку. Сохрани работу, перезагрузи компьютер и снова открой Start.cmd.')
 if(code===12)throw Error('Windows не подтвердила подпись или целостность установщика.')
 if(code!==0)throw Error('Проверь, разрешил ли администратор установку в Windows. Код установки '+code+'.')
}
