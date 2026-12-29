import {readFile} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {spawn} from 'node:child_process'
import {pipeline} from 'node:stream/promises'
import {once} from 'node:events'
import {root,byID,guest,connection} from './vbox.mjs'
import {setupMonitor,setupRepository} from './grading.mjs'
import {media} from './media.mjs'

// Older machines have no package section on their seed. Only an explicit start
// may repair one. Inventory, lesson pages and the grader must remain read-only.
export async function ensureTools(vm,progress,exec=guest){
 if(vm.id!=='linux-01')return
 if(await exec(vm,'if command -v tree >/dev/null; then echo ready; fi')==='ready')return
 progress('Готовлю дерево папок · устанавливаю tree на linux-01')
 try{
  const result=await exec(vm,`set -e
sudo -n env DEBIAN_FRONTEND=noninteractive apt-get -o Acquire::Retries=2 update >/dev/null
sudo -n env DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=60 -y install tree >/dev/null
command -v tree >/dev/null && echo ready`,250000)
  if(result==='ready')return
 }catch{}
 throw Error('Не удалось подготовить tree на linux-01. Проверь интернет, затем перезапусти linux-01 в разделе «Мой сервер». Твои файлы останутся на месте.')
}

// A legacy cloud-init image renders /etc/hosts from this template at each
// boot. Persist only the entry the student has already configured and tested.
export async function preserveLessonName(vm,exec=guest){
 const name=vm.id==='final-01'?'daymayr.test':vm.id==='client-01'?'testapp.local':null
 if(!name)return
 await exec(vm,`set -e
sudo -n grep -Eiq '^manage_etc_hosts: +true *$' /var/lib/cloud/instance/cloud-config.txt || exit 0
tpl=/etc/cloud/templates/hosts.debian.tmpl
awk -v name='${name}' '{sub(/#.*/, ""); if($1=="127.0.0.1") for(i=2;i<=NF;i++) if(tolower($i)==name) found=1} END{exit !found}' /etc/hosts || exit 0
sudo -n awk -v name='${name}' '{sub(/#.*/, ""); for(i=2;i<=NF;i++) if(tolower($i)==name) found=1} END{exit !found}' "$tpl" && exit 0
sudo -n cp -n "$tpl" "$tpl.before-daymayr"
printf '\\n127.0.0.1 ${name}\\n' | sudo -n tee -a "$tpl" >/dev/null`)
}

export async function prepare(l,progress,beforePBX){
 if(l.n===47||l.n===48){
  if(l.n===47)await setupMonitor(progress)
  return setupRepository(l.ids[1],progress)
 }
 if(![37,38,45].includes(l.n))throw Error('Для этого урока подготовка не нужна.')
 const vm=byID(l.ids[0])
 const src=await readFile(root+'/scripts/prepare'+l.n+'.sh','utf8')
 let temp
 try{
  if(l.n===45){
   if(await guest(vm,'if test -f /etc/systemd/system/daymayr-pbx.service; then echo done; fi')){
    await beforePBX()
    await guest(vm,'sudo -n systemctl enable --now daymayr-pbx')
    return
   }
   progress('Проверяю образ Debian 12 amd64 для FreePBX')
   const file=await media('amd64',progress)
   temp=await guest(vm,'mktemp -d /tmp/daymayr.XXXXXXXX')
   if(!/^\/tmp\/daymayr\.[a-zA-Z0-9]{8}$/.test(temp)){temp=null;throw Error('Не удалось создать временную папку.')}
   progress('Копирую образ в pbx-01')
   const upload=spawn(...connection(vm,'umask 077; cat > '+temp+'/image'),{stdio:['pipe','ignore','ignore'],timeout:300000,windowsHide:true})
   try{
    const [[code]]=await Promise.all([once(upload,'exit'),pipeline(createReadStream(file),upload.stdin)])
    if(code!==0)throw Error()
   }catch{upload.kill();throw Error('Не удалось передать образ Debian в pbx-01. Повтори подготовку.')}
   await beforePBX()
   progress('Подготавливаю эмуляцию x86 и Debian')
  }else progress('Создаю учебный образ ext4')
  const log='/tmp/daymayr-prepare'+l.n+'.log'
  const cmd="umask 077\nsudo -n bash -s -- "+(temp?temp+'/image':'')+" >"+log+" 2>&1 <<'END_SETUP'\n"+src+"\nEND_SETUP"
  try{await guest(vm,cmd,900000)}
  catch(e){throw Error(e.code===40?'Учебные файлы уже существуют. Продолжи работу с ними.':'Ошибка подготовки. В терминале ВМ проверь '+log)}
  if(l.n===45){
   // Download and package installation can take minutes. Keep activation
   // outside the script so a fresh host check covers the actual start.
   await beforePBX()
   progress('Запускаю Debian в pbx-01')
   await guest(vm,'sudo -n systemctl enable --now daymayr-pbx')
  }
 }finally{
  if(temp)await guest(vm,'rm -f -- '+temp+'/image; rmdir '+temp).catch(()=>{})
 }
}
