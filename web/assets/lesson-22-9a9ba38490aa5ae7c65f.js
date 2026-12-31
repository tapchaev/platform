export default function chapter11(){
  const show=(name,text,cmd,parts,pass,extra)=>({name,help:'show',text,cmd,parts,pass,...extra})
  const goal=(name,text,cmd,hint,pass,extra)=>({name,help:'goal',text,cmd,hint,pass,...extra})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const saw=tag=>(s,p)=>p===tag
  const review=(cmd,text)=>({cmd,text,hint:'Проверь результат без повторной записи.',parts:undefined})
  const stop=(error,out='')=>({error,out})
  const invalid=(field,error)=>({error,field})
  const admin=()=>stop('Для этой операции нужны права администратора. Сверь устройство и добавь `sudo`.')
  const ls='lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS'
  const blk=(path,id)=>path+': UUID="'+id+'" TYPE="ext4"'
  const ext4=id=>'Filesystem UUID: '+id+'\nWriting superblocks and filesystem accounting information: done'
  const mountHeader='Filesystem                     Size  Used Avail Use% Mounted on\n'
  const rootUsage='/dev/vda1                       20G  6.1G   13G  33% /'
  const fsOptions=(dev,uuid)=>[['source','Источник · '+dev+' · '+uuid],['target','Папка и тип'],['flags','Опции, dump и очередь проверки']]
  const fstab=(id,dir)=>'UUID='+id+'|'+dir+' ext4|defaults,nofail 0 2'
  const addMount=(cmd,id,dir)=>{
    const fields=cmd.split('|').map(v=>v.trim().replace(/\s+/g,' '))
    if(![3,6].includes(fields.length))return stop('Заполни все поля записи fstab.')
    const [source,target,flags]=fields.length===6?[fields[0],fields.slice(1,3).join(' '),fields.slice(3).join(' ')]:fields
    if(source!=='UUID='+id)return invalid('source','Сверь UUID самой ext4 через blkid. Используй префикс UUID= и значение без кавычек.')
    if(target!==dir+' ext4'&&target!==dir+'/ ext4')return invalid('target','Проверь папку из заявки и тип файловой системы. Раздели их пробелом.')
    if(!['defaults,nofail 0 2','nofail,defaults 0 2'].includes(flags))return invalid('flags','Сохрани defaults и nofail через запятую, без пробелов. Отключи dump, проверку назначь после корня.')
    const entry=[source,target,flags].join(' ')
    return {patch:{entry},out:entry}
  }
  const checkMount=s=>{
    if(!s.entry)return stop('В таблице ещё нет нужной точки монтирования.')
    return {patch:{verified:true},proof:'verify',out:'Success, no errors or warnings detected'}
  }

  // The slot belongs to the member order chosen at creation. A replacement
  // occupies the vacant slot, but receives a new device number in mdstat.
  const mdUUID='1ab2c3d4:e5f6a7b8:c9d0e1f2:a3b4c5d6'
  const raidFS='a1b2c3d4-e5f6-47b8-a9d0-e1f2a3b4c5d6'
  const arrayLine='ARRAY /dev/md/0 metadata=1.2 name=raid-01:0 UUID='+mdUUID
  const saveArray='sudo mdadm --detail --scan | sudo tee -a /etc/mdadm/mdadm.conf'
  const archive='/srv/backup'
  const marker=archive+'/order.txt'
  const activeMirror=s=>s.phase==='ready'
  const mirrorExample=s=>s.phase&&review('cat /proc/mdstat','Массив уже создан на проверенной паре. Сверь имена и состояние, не создавая зеркало повторно.')
  const removedExample=s=>s.phase==='gap'&&review('cat /proc/mdstat','Неисправный диск уже исключён. Проверь, какой участник остался.')
  const pairChecked=(s,p)=>s.seen&&s.clear.length===2&&(p==='clear'||!!s.phase&&['created','status','waited'].includes(p))
  const raidMounted=s=>s.boot?s.fs&&s.config&&s.init&&s.entry&&s.verified&&s.reload&&activeMirror(s):s.mounted
  const degraded=s=>['fault','gap','recovery'].includes(s.phase)
  const syncing=s=>['resync','recovery'].includes(s.phase)
  const slots=s=>!degraded(s)?'[UU]':s.members[1]==='sdc'?'[U_]':'[_U]'
  const raidDevices=s=>s.test?['sda1','sdb1']:['sdb','sdc']
  const raidList=s=>{
    const header='NAME     SIZE TYPE  FSTYPE            MOUNTPOINTS\n'
    const system=s.test?'vda       20G disk\n└─vda1    20G part  ext4              /':'sda       20G disk\n└─sda1    20G part  ext4              /'
    const data=raidDevices(s).map(dev=>{
      const base=s.test?dev.slice(0,3)+'        2G disk\n└─'+dev+'    2G part':dev+'        2G disk'
      if(!s.phase||dev==='sdc'&&s.phase==='gap'&&s.replaced)return base
      if(dev==='sdc'&&s.phase==='gap')return base+'  linux_raid_member'
      return base+'  linux_raid_member\n'+(s.test?'  ':'')+'└─md0     2G raid1'+(s.fs?' ext4              '+(raidMounted(s)?archive:''):'')
    })
    return [header+system,...data].join('\n')
  }
  const inspectFault='Проверь отказ sdc и число работающих дисков через cat /proc/mdstat.'
  const faultChecked=(s,p)=>s.phase==='gap'
    ?s.readOnOne&&(p==='removed'||p==='status')
    :s.phase==='fault'&&s.faultSeen&&(p==='status'||p==='read')
  const afterFault=(s,n)=>n+(s.phase==='gap'?3:s.readOnOne?2:1)
  const raidStatus=(s,detail)=>{
    if(!s.phase)return detail?stop('Сначала создай массив на двух проверенных устройствах.','mdadm: cannot open /dev/md0: No such file or directory'):{proof:'empty',out:'Personalities : [raid1]\nunused devices: <none>'}
    const patch=s.phase==='fault'&&!s.faultSeen?{faultSeen:true}:undefined
    const count=degraded(s)?1:2
    const participants=s.members.map((d,i)=>{
      if(d==='sdc'&&s.phase==='gap')return ''
      const num=d==='sdc'&&(s.rebuilt||s.phase==='recovery')?2:i
      if(!detail)return d+'['+num+']'+(s.phase==='fault'&&d==='sdc'?'(F)':'')
      const mode=d!=='sdc'?'active sync':s.phase==='fault'?'faulty':s.phase==='recovery'?'spare rebuilding':'active sync'
      return '  '+num+'   '+(mode==='faulty'?'-':i)+'   '+mode+'   /dev/'+d
    }).filter(Boolean)
    const blocks=s.test?2094080:2095104
    if(detail){
      const state=({resync:'active, resyncing',ready:'clean',fault:'clean, degraded',gap:'clean, degraded',recovery:'active, degraded, recovering'})[s.phase]
      return {proof:'status',patch,out:'/dev/md0:\n  Raid Level : raid1\n  Raid Devices : 2\n  Total Devices : '+participants.length+'\n  State : '+state+'\n  Active Devices : '+count+'\n  Failed Devices : '+Number(s.phase==='fault')+'\n  UUID : '+(s.test?'4a5280bb:b8128be2:abd8a4bb:e4cc5865':mdUUID)+'\n  Number  RaidDevice  State\n'+participants.join('\n')}
    }
    return {proof:'status',patch,out:'Personalities : [raid1]\nmd0 : active raid1 '+participants.reverse().join(' ')+'\n      '+blocks+' blocks super 1.2 [2/'+count+'] '+slots(s)+(syncing(s)?'\n      [====>................]  '+s.phase+' = 25.0% ('+blocks/4+'/'+blocks+') finish=0.5min speed=48000K/sec':'')+'\nunused devices: <none>'}
  }
  const createRaid=(s,cmd,privileged)=>{
    if(s.phase)return stop('Массив уже создан. Повторный --create опасен. Для проверки используй --detail или /proc/mdstat.')
    const args=cmd.replace(/^mdadm (?:--create|-C) /,'').replace(/(?:--level|--raid-devices)=/g,m=>m.slice(0,-1)+' ').replace(/-(l|n)(?=\d)/g,'-$1 ').split(' ')
    const paths=[]
    let level='',number=''
    for(let i=0;i<args.length;i++){
      const arg=args[i]
      if(arg==='--verbose'||arg==='-v')continue
      if((arg==='--level'||arg==='-l')&&!level)level=args[++i]
      else if((arg==='--raid-devices'||arg==='-n')&&!number)number=args[++i]
      else if(arg.startsWith('/dev/'))paths.push(arg)
      else return stop('Допустимо только создание нового зеркала без принудительной перезаписи или пропуска синхронизации.')
    }
    if(!['1','raid1'].includes(level)||number!=='2')return stop('Для зеркала нужен уровень 1 и ровно два участника. RAID 0 не сохраняет вторую копию.')
    const members=paths.slice(1).map(d=>d.slice(5))
    if(paths[0]!=='/dev/md0'||members.length!==2||!raidDevices(s).every(d=>members.includes(d)))return stop('Сверь оба выделенных устройства на этом сервере. Системный диск и два пути к одному участнику исключены.')
    if(!s.seen||!members.every(d=>s.clear.includes(d)))return stop('Сначала проверь дерево устройств и сигнатуры каждого выделенного участника.')
    if(!privileged)return admin()
    return {proof:'created',patch:{phase:'resync',members},out:'mdadm: Defaulting to version 1.2 metadata\nmdadm: array /dev/md0 started.'}
  }
  const raidInitial={seen:false,clear:[],members:[],phase:'',fs:false,dir:false,mounted:false,config:false,init:false,entry:'',verified:false,reload:false,marked:false,replaced:false,rebuilt:false,boot:false}
  const raid={
    prompt:s=>s.test?'student@pair-02:~':'student@raid-01:~',
    start:{...raidInitial,test:false},
    complete:['/dev/sda','/dev/sdb','/dev/sdc','/dev/md0','/dev/sda1','/dev/sdb1','/proc/mdstat','/etc/mdadm/mdadm.conf','/etc/fstab',archive,marker],
    panels(s){
      const status=({resync:'Идёт начальная синхронизация',ready:'Синхронизация завершена',fault:'Один диск неисправен',gap:s.replaced?'Вставлен новый диск':'Один участник удалён',recovery:'Восстановление копии'})[s.phase]
      return [
        [s.test?'pair-02 · отдельное зеркало':'raid-01 · зеркальный архив',[
          ['Диски',s.seen?(s.test?'Два учебных раздела':'2 × 2 ГиБ'):'Не проверены',!s.seen],
          ...(!s.phase?[['Сигнатуры','Проверено '+s.clear.length+' из 2']]:s.replaced&&s.phase==='gap'?[['Замена sdc',s.clear.includes('sdc')?'Сигнатур не найдено':'Проверь сигнатуры']]:[]),
          ['Массив',s.phase?'md0 · RAID 1 · '+slots(s):'Ещё нет',(s.seen||!!s.phase)&&!activeMirror(s)],
          ['Синхронизация',status||'Не начата',!!s.phase&&!activeMirror(s)]
        ]],
        s.test?['Проверка двух пар',[
          ['Архив raid-01','Восстановлен и подключён'],
          ['Новая пара',activeMirror(s)?'Две копии':'Пока нет двух готовых копий',s.seen&&!activeMirror(s)]
        ]]:['DAYMAYR · копии заказов',[
          ['Полезный объём',s.fs?'ext4 · около 2 ГиБ':'Нет файловой системы',activeMirror(s)&&!s.fs],
          ['Архив',raidMounted(s)?archive:'Не подключён',s.fs&&!raidMounted(s)],
          ['Контрольный файл',s.marked&&raidMounted(s)?'Доступен':'Не проверен',s.reload&&(!s.marked||!raidMounted(s))],
          ['При загрузке',s.boot&&raidMounted(s)?'Подключён автоматически':s.init&&s.reload?'Настроено':'Не настроено',raidMounted(s)&&(!s.init||!s.reload)]
        ]]
      ]
    },
    run(s,c,form){
      if(form){
        if(!s.fs||!s.dir||s.entry)return stop('Для новой записи нужны готовая ext4, папка и отсутствие дублей.')
        return addMount(c,raidFS,archive)
      }
      const cmd=c.replace(/^sudo /,'').replace(/\/backup\/$/,'/backup')
      if(s.boot)s={...s,mounted:raidMounted(s)}
      if([ls,ls.replace('-o','--output'),ls.replace('-o ','--output='),'lsblk'].includes(cmd)){
        const out=cmd==='lsblk'?raidList(s).replace('FSTYPE            ','').replaceAll('  linux_raid_member','').replaceAll(/ ext4 +/g,' '):raidList(s)
        return {proof:'tree',patch:s.seen?undefined:{seen:true},out}
      }
      if(cmd==='lsblk -f'||cmd==='lsblk --fs')return stop('Режим -f не показывает размер дисков. Для безопасного выбора добавь столбцы SIZE и MOUNTPOINTS через -o.')
      if(cmd==='cat /proc/mdstat')return raidStatus(s,false)
      if(/^(?:mkfs|mke2fs)/.test(cmd)){
        if(s.test||!/^mkfs(?:\.ext4| -t ext4) \/dev\/md0$/.test(cmd))
          return stop('Не форматируй системный диск и участников RAID. Это уничтожит данные. Здесь ext4 создаём только на новом пустом зеркале raid-01.')
        if(s.fs)return stop('На зеркале уже есть ext4. Повторное форматирование уничтожит файлы.')
        if(!activeMirror(s))return stop('В этом упражнении ждём завершения синхронизации и двух исправных дисков.')
        if(c===cmd)return admin()
        return {proof:'ext4',patch:{fs:true},out:ext4(raidFS)}
      }
      if(cmd.startsWith('wipefs ')){
        if(!s.seen)return stop('Сначала отличи диски от корня и проверь размер.')
        const devices=cmd.replace(/^wipefs (?:-n |--no-act )?/,'').split(' ')
        if(!devices.every(v=>raidDevices(s).some(d=>v==='/dev/'+d)))return stop('Только просмотр сигнатур выделенных устройств. Очистка и системный диск заблокированы.')
        if(c===cmd)return admin()
        const checked=devices.map(v=>v.slice(5))
        const signed=checked.filter(d=>s.phase&&!(d==='sdc'&&s.replaced&&s.phase==='gap'))
        if(signed.length)return {proof:'signed',out:'DEVICE OFFSET TYPE\n'+signed.map(d=>d+' 0x1000 linux_raid_member').join('\n')}
        return {proof:'clear',patch:{clear:[...new Set([...s.clear,...checked])]}}
      }
      if(/^mdadm (?:--create|-C) /.test(cmd))return createRaid(s,cmd,c.startsWith('sudo '))
      if(cmd.startsWith('mdadm --zero-superblock'))return stop('У нас новый чистый носитель. Стирать метаданные не нужно. Сверь имя и сигнатуры замены.')
      if(/^(?:mdadm|mount|mkdir|blkid|update-initramfs|systemctl daemon-reload|findmnt --verify)/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(/^mdadm (?:--detail|-D) \/dev\/md0$/.test(cmd))return raidStatus(s,true)
      if(cmd==='mdadm --wait /dev/md0'){
        if(!s.phase)return stop('Зеркала пока нет.')
        if(!syncing(s))return stop('Сейчас фоновой операции нет. Запроси сводку без ожидания.')
        return {proof:'waited',patch:{phase:'ready',rebuilt:s.phase==='recovery'||s.rebuilt}}
      }
      if(s.test)return null
      if(cmd==='mkdir -p '+archive||cmd==='mkdir '+archive&&!s.dir)return {patch:{dir:true}}
      if(cmd==='mount /dev/md0 '+archive||cmd==='mount -t ext4 /dev/md0 '+archive){
        if(!s.fs||!s.dir)return stop('Проверь ext4 на массиве и наличие пустой папки /srv/backup.')
        if(s.mounted)return stop('Массив уже подключён. Проверь источник через df.')
        return {patch:{mounted:true}}
      }
      if(['findmnt --mountpoint '+archive,'findmnt -M '+archive,'findmnt '+archive,'findmnt -S /dev/md0'].includes(cmd))
        return s.mounted?{proof:'source',out:'TARGET      SOURCE   FSTYPE OPTIONS\n/srv/backup /dev/md0 ext4   rw,relatime',more:'Источник виден. Для размера файловой системы запроси место по папке.'}:{proof:'absent',bad:true}
      if(cmd==='df -h '+archive||cmd==='df --human-readable '+archive){
        if(!s.dir)return stop('Сначала подготовь точку монтирования.')
        return {proof:s.mounted?'volume':'root',out:mountHeader+(s.mounted?'/dev/md0                       2.0G   '+(s.marked?'28':'24')+'K  1.8G   1% /srv/backup':'/dev/sda1                       20G  6.1G   13G  33% /')}
      }
      if(cmd==='mdadm --detail --scan'||c===saveArray||c===saveArray.replace('--detail','-D')){
        if(!s.phase)return stop('Для сканирования нужен активный массив.')
        if(cmd==='mdadm --detail --scan')return {proof:'scan',out:arrayLine}
        if(s.config)return stop('В mdadm.conf уже есть строка ARRAY. Вторую не добавляй. Если образ ранней загрузки ещё не обновлён, обнови его.')
        return {patch:{config:true},out:arrayLine}
      }
      if(cmd==='update-initramfs -u'){
        if(!s.config)return stop('Сначала сохрани идентификатор массива в mdadm.conf.')
        return {proof:'init',patch:{init:true},out:'update-initramfs: Generating /boot/initrd.img-6.1.0-18-amd64'}
      }
      if(cmd==='blkid /dev/md0'||cmd==='blkid -s UUID -o value /dev/md0')return s.fs?{proof:'uuid',out:cmd.includes('-s')?raidFS:blk('/dev/md0',raidFS)}:stop('На новом массиве ещё нет ext4.')
      if(cmd==='findmnt --verify')return checkMount(s)
      if(cmd==='systemctl daemon-reload')return {proof:'reload',patch:{reload:s.verified}}
      if(/^echo (?:DAYMAYR-39|"DAYMAYR-39"|'DAYMAYR-39') \| sudo tee \/srv\/backup\/order\.txt$/.test(c)){
        if(!s.mounted)return stop('Иначе запись попала бы на корень. Сначала подключи зеркало.')
        if(s.marked)return stop('Метка уже есть. Сохрани исходное содержимое и прочитай файл.')
        return {patch:{marked:true},proof:'marked',out:'DAYMAYR-39'}
      }
      if(cmd==='cat '+marker){
        if(!s.mounted||!s.marked)return stop('Проверь, где был создан контрольный файл.','cat: '+marker+': No such file or directory')
        const fault=s.phase==='fault'
        return {proof:'read',out:'DAYMAYR-39',patch:fault&&!s.readOnOne?{readOnOne:true}:undefined,more:fault&&!s.faultSeen?inspectFault:undefined}
      }
      const member=cmd.match(/^mdadm (?:--manage )?\/dev\/md0 (--fail|-f|--remove|-r|--add|-a) (\/dev\/\w+)$/)
      if(member){
        if(member[2]!=='/dev/sdc')return stop('По заявке меняем только sdc. Номер слота зависит от порядка при создании.')
        if(s.phase==='gap'&&!['--add','-a'].includes(member[1]))return stop('Неисправный диск уже извлечён. Проверь состав массива через cat /proc/mdstat.')
        if(['--fail','-f'].includes(member[1])){
          if(s.phase==='fault')return stop('Диск уже помечен неисправным. '+inspectFault)
          if(!activeMirror(s)||!s.marked||!s.init||!s.reload||s.rebuilt)return stop('Имитация разрешена один раз на исправной, синхронизированной учебной паре с контрольным файлом и сохранёнными настройками.')
          return {patch:{phase:'fault',faultSeen:false,readOnOne:false},more:inspectFault,out:'mdadm: set /dev/sdc faulty in /dev/md0'}
        }
        if(['--remove','-r'].includes(member[1])){
          if(s.phase!=='fault')return stop('Исключать разрешено только помеченный неисправным участник. Проверь состояние.')
          if(!s.faultSeen)return stop(inspectFault)
          if(!s.readOnOne)return stop('До извлечения участника проверь чтение контрольного заказа с оставшегося диска.')
          return {proof:'removed',patch:{phase:'gap',clear:s.clear.filter(d=>d!=='sdc')},out:'mdadm: hot removed /dev/sdc from /dev/md0'}
        }
        if(s.phase==='recovery'||s.rebuilt)return stop('Замена уже добавлена. Проверь состояние массива через cat /proc/mdstat.')
        if(s.phase!=='gap'||!s.replaced||!s.clear.includes('sdc'))return stop('Нужен новый диск вместо снятого. Проверь его размер и отсутствие сигнатур до добавления.')
        return {proof:'added',patch:{phase:'recovery'},out:'mdadm: added /dev/sdc',more:'Замена уже добавлена. Прочитай сводку в /proc/mdstat и найди recovery.'}
      }
    },
    steps:[
      goal('Два диска под архив','Амина хочет читать архив DAYMAYR даже при отказе диска. В модели raid-01 выделены два пустых диска по 2 ГиБ. Найди их в дереве. На диске 20 ГиБ корень, его не трогай.',ls,'Покажи имя, размер, тип, файловую систему и точки монтирования через `lsblk`.',saw('tree')),
      show('Проверь сигнатуры','Посмотри признаки старой разметки на обоих дисках. Пустой вывод означает только отсутствие известных сигнатур. Разрешение на использование даёт опись учебных дисков.','sudo wipefs /dev/sdb /dev/sdc',[['wipefs без флагов стирания','только показать сигнатуры'],['/dev/sdb и /dev/sdc','два выделенных диска по 2 ГиБ']],pairChecked,{example:mirrorExample,checkNext:true,more:'Проверь каждый из двух дисков. Если видишь сигнатуру, остановись.'}),
      show('Создай зеркало','В модели установлен mdadm. Создай RAID 1 из проверенной пары. Одна запись идёт на оба диска. Полезный объём примерно равен одному диску. При неожиданном предупреждении остановись.','sudo mdadm --create /dev/md0 --level=1 --raid-devices=2 /dev/sdb /dev/sdc',[['mdadm --create','создать новый программный массив'],['/dev/md0','общее блочное устройство'],['--level=1','зеркальное хранение'],['--raid-devices=2','два рабочих участника'],['/dev/sdb /dev/sdc','только выделенная пара']],(s,p)=>!!s.phase&&['created','status','waited'].includes(p),{checkNext:true,example:mirrorExample}),
      show('Обе буквы уже есть','Проверь сводку ядра. Каждая U означает доступный слот, подчёркивание — пропуск. Даже с [UU] внизу может идти resync, начальная синхронизация.','cat /proc/mdstat',[['cat','вывести содержимое'],['/proc/mdstat','состояние программных массивов в ядре'],['[2/2]','два ожидаемых участника, два активных']],saw('status')),
      show('Дождись двух копий','Дождись окончания фоновой работы и снова прочитай сводку. Для продолжения нужны обе U и отсутствие строки с процентами.','sudo mdadm --wait /dev/md0 && cat /proc/mdstat',[['mdadm --wait','дождаться конца текущей синхронизации'],['/dev/md0','только наш массив'],['cat /proc/mdstat','убедиться, что прогресс исчез']],(s,p)=>activeMirror(s)&&p==='status'),
      goal('Одна файловая система','Создай ext4 только на пустом устройстве массива. На отдельных участниках уже находятся метаданные зеркала.','sudo mkfs.ext4 /dev/md0','Применяй `mkfs.ext4` к устройству с именем md, без путей участников.',(s,p)=>s.fs&&['ext4','uuid'].includes(p),{example:s=>s.fs&&review('sudo blkid /dev/md0','Файловая система уже создана. Проверь тип и UUID именно на массиве.')}),
      goal('Папка архива','Создай /srv/backup и подключи к ней массив. Сверь доступный объём по этой папке до записи данных.','sudo mkdir -p /srv/backup && sudo mount /dev/md0 /srv/backup && df -h /srv/backup','Подготовь папку, укажи для `mount` массив и путь. Затем запроси `df` с удобными единицами.',(s,p)=>s.mounted&&p==='volume'),
      show('Сборка при загрузке','На этом стенде один массив. Копии конфигов сохранены, записи ARRAY ещё нет. Добавь её один раз и обнови initramfs, образ ранней загрузки.',saveArray+' && sudo update-initramfs -u',[['mdadm --detail --scan','описать активные массивы строками ARRAY'],['tee -a','дописать в конец mdadm.conf'],['UUID в ARRAY','идентификатор самого RAID'],['update-initramfs -u','обновить загрузочный образ']],(s,p)=>s.config&&s.init&&p==='init'),
      goal('Второй идентификатор','Для подключения папки нужен UUID ext4. Прочитай его именно у /dev/md0. Сравни с идентификатором массива в предыдущем выводе.','sudo blkid /dev/md0','Запроси сигнатуру блочного устройства массива через `blkid`.',saw('uuid')),
      goal('Подключение при загрузке','В fstab добавь архив по UUID ext4. Нужны обычные опции и nofail, без dump, с проверкой после корня. Внутри полей ставь пробелы.',fstab(raidFS,archive),'Укажи `UUID=` со значением из blkid. После папки и типа идут `defaults,nofail`, 0 и 2.',s=>!!s.entry,{form:fsOptions('/dev/md0',raidFS)}),
      goal('Перед проверкой отказа','Проверь fstab, затем перечитай настройки systemd. На стенде есть отдельная проверенная копия архива. Зеркало повторит и случайное удаление файла.','sudo findmnt --verify && sudo systemctl daemon-reload','У `findmnt` попроси проверку. После успеха перечитай определения через `daemon-reload`.',(s,p)=>s.verified&&s.reload&&p==='reload'),
      show('Контрольный заказ','Сохрани в новом файле order.txt метку заказа. Запомни её. После имитации отказа проверим, по-прежнему ли читается этот файл.','echo DAYMAYR-39 | sudo tee /srv/backup/order.txt',[['echo','вывести метку в поток'],['sudo tee','записать в новый файл и вывести на экран'],[marker,'путь на подключённом зеркале']],(s,p)=>s.marked&&(['marked','read'].includes(p)||faultChecked(s,p)),
        {next:(s,n)=>s.faultSeen?afterFault(s,n+1):undefined,example:s=>removedExample(s)||s.marked&&review('cat '+marker,'Метка сохранена. Проверь содержимое файла без повторной записи.')}),
      show('Учебный отказ','Только на этой синхронизированной вымышленной паре имитируй отказ sdc и посмотри сводку. Метка (F) указывает на неисправный диск. До замены второй отказ приведёт к потере доступа.','sudo mdadm /dev/md0 --fail /dev/sdc && cat /proc/mdstat',[['mdadm /dev/md0','управлять участниками этого массива'],['--fail','пометить неисправным'],['/dev/sdc','диск из заявки на замену'],['/proc/mdstat','ищи [2/1] и один пропуск']],faultChecked,
        {next:(s,n)=>s.readOnOne?afterFault(s,n):undefined}),
      goal('Что с заказом','Покажи содержимое контрольного файла при одном работающем диске. Доступность файла и восстановленная защита — разные проверки.','cat '+marker,'Прочитай `order.txt` из папки архива.',(s,p)=>s.readOnOne&&faultChecked(s,p),{checkNext:true,example:removedExample}),
      show('Извлеки участника','Исключи из массива только диск с меткой (F). При добавлении замены используй --add, а затем обязательно проверь восстановление.','sudo mdadm /dev/md0 --remove /dev/sdc',[['--remove','исключить неисправного участника'],['/dev/sdc','сверь путь с меткой (F)'],['--add','добавить новый диск на место снятого']],(s,p)=>s.phase==='gap'&&['removed','status'].includes(p),{example:removedExample}),
      alone('Проверь замену','Техник поставил новый пустой диск. В этой модели он снова получил имя sdc. Сверь размер и сигнатуры нового носителя. Стирать метаданные на новом диске не нужно.',ls+' && sudo wipefs /dev/sdc','Сначала дерево устройств, затем просмотр сигнатур только замены.',(s,p)=>s.replaced&&s.seen&&s.clear.includes('sdc')&&(p==='clear'||(s.phase==='recovery'||s.rebuilt)&&['added','status','waited'].includes(p)),{set:{replaced:true,seen:false},checkNext:true,example:s=>(s.phase==='recovery'||s.rebuilt)&&review('cat /proc/mdstat','Новый диск уже в зеркале. Проверь состав массива и ход восстановления.')}),
      alone('Верни вторую копию','Добавь проверенный новый диск к существующему массиву. Выведи сводку. Пока идёт recovery, в зеркале лишь одна полная копия.','sudo mdadm /dev/md0 --add /dev/sdc && cat /proc/mdstat','Укажи массив, действие `--add` и проверенный диск. Затем прочитай сводку ядра.',(s,p)=>(s.phase==='recovery'||s.rebuilt)&&p==='status',{checkNext:true}),
      alone('Докажи восстановление','Дождись окончания восстановления. Покажи, что оба участника снова в строю и строки с процентами нет.','sudo mdadm --wait /dev/md0 && cat /proc/mdstat','Дождись конца через `mdadm --wait` и проверь состояние ещё раз.',(s,p)=>s.rebuilt&&activeMirror(s)&&p==='status'),
      alone('После перезапуска','Модель перезапустила raid-01. Не подключай ничего вручную. Проверь по папке архива, что её обслуживает массив, а не корневой диск.','df -h /srv/backup','Проверь папку через `df` или запроси точную точку монтирования в `findmnt`.',(s,p)=>s.boot&&raidMounted(s)&&s.rebuilt&&['volume','source','tree'].includes(p),{set:{boot:true,mounted:false},checkNext:true}),
      alone('Сравни метку','Прочитай контрольный заказ после замены и запуска. Сверь его с первоначальной меткой.','cat '+marker,'Выведи order.txt из папки архива.',(s,p)=>s.boot&&p==='read'),
      alone('Другая пара','На отдельном pair-02 корень на vda. Здесь выданы пустые разделы sda1 и sdb1. Проверь расположение и обе сигнатуры заново. На raid-01 эти имена брать нельзя.',ls+' && sudo wipefs /dev/sda1 /dev/sdb1','Сверь дерево. Для проверки сигнатур укажи оба раздела с номерами.',(s,p)=>s.test&&pairChecked(s,p),{example:mirrorExample,set:{...raidInitial,test:true,faultSeen:false,readOnOne:false}}),
      alone('Собери новое зеркало','На pair-02 собери из этих двух проверенных разделов новое зеркало /dev/md0. Дождись синхронизации.','sudo mdadm --create /dev/md0 --level=1 --raid-devices=2 /dev/sda1 /dev/sdb1 && sudo mdadm --wait /dev/md0','Для нового массива нужны `--create`, уровень 1, два участника и их пути. После запуска дождись конца синхронизации.',(s,p)=>s.test&&activeMirror(s)&&['waited','status'].includes(p),{checkNext:true,example:s=>activeMirror(s)&&mirrorExample(s)}),
      alone('Сдай обе копии','Выведи состояние новой пары. Проверь уровень, имена обоих разделов, число участников и отсутствие фоновой операции.','cat /proc/mdstat','Прочитай файл состояния программных массивов в /proc.',(s,p)=>s.test&&activeMirror(s)&&p==='status')
    ],
    end:['Зеркало восстановлено','На raid-01 нужны два диска по 2 ГиБ, рабочая пара без resync или recovery и /srv/backup после загрузки. В mdadm.conf хранится UUID массива, в fstab — UUID ext4. Удалённый файл вернёт только отдельная копия.']
  }

  // Both jobs use fresh image files. No device name outside this pair can
  // become a physical volume in either exercise.
  const images=['/tmp/disk1.img','/tmp/disk2.img']
  const loops=['/dev/loop10','/dev/loop11']
  const fileList='ls -l '+images.join(' ')
  const makeFiles=images.map(f=>'fallocate -l 200M '+f).join(' && ')
  const linkFiles=loops.map((v,i)=>'sudo losetup -P '+v+' '+images[i]).join(' && ')
  const remaining=(line,done)=>line.split(' && ').filter((_,i)=>!done.includes(i)).join(' && ')
  const filesExample=s=>s.files.length&&review(remaining(makeFiles,s.files)||fileList,
    s.files.length===2?'Оба файла уже созданы. Сверь имена и длину каждого файла.':'Один образ уже готов. Выдели место только для второго файла.')
  const linksExample=s=>{
    if(!s.attached.length)return
    const link=remaining(linkFiles,s.attached)
    return review([link,(!link||s.split)&&'sudo losetup -a'].filter(Boolean).join(' && '),
      link?'Одна привязка уже есть. Подключи только оставшийся образ.':'Оба образа подключены. Сверь действующие привязки.')
  }
  // Both jobs begin with the same pair of images. In the second job the
  // attachment check is part of step four and fdisk can already be open.
  function afterPrep(s,n){
    const checked=s.split?s.edit:s.checked
    const linked=s.split?s.checked:s.attached.length===2
    const next=checked?5:linked?4:s.files.length===2?3:2
    if(next>n+1)return next
  }
  const slotsChecked=(s,p)=>s.slots&&['loops','allocated','attached','links','editor'].includes(p)
  const filesReady=(s,p)=>s.files.length===2&&['files','allocated','attached','links','editor'].includes(p)
  const appPath='/dev/vg_daymayr/lv_app_logs'
  const dataPath='/dev/vg_storage/lv_data'
  const mountApp='/mnt/app_logs',mountData='/mnt/lvm_data'
  const part='/dev/loop10p1',storage='/mnt/storage1'
  // Конечный слеш допустим только у точек монтирования, не у устройств и файлов.
  const volumeCmd=c=>c.replace(/^sudo /,'').replace(/ (\/mnt\/(?:app_logs|storage1|lvm_data)|\/srv\/photos)\/+$/,' $1')
  const partUUID='3f0c9a52-6b1d-4a7e-9c55-0d2e8b7f41aa'
  const appUUID='df875a5b-45d7-4639-911f-dc3da8c08f33'
  const dataUUID='7f84b852-17ea-43ff-8520-ff26646e4824'
  const deviceFor=s=>s.split?dataPath:appPath
  const mountFor=s=>s.split?mountData:mountApp
  const mapper=s=>deviceFor(s).replace('/dev/','/dev/mapper/').replace(/\/(lv_)/,'-$1')
  const loopStart={vacant:false,slots:false,files:[],attached:[],checked:false,pvs:[],vg:false,pe:4,lv:0,fs:0,dir:false,mounted:false}
  const vgSize=s=>s.vg?s.pvs.length*(200-s.pe):0
  const loopInventory=s=>s.attached.map(i=>loops[i]+': [64513]:'+(92131+i)+' ('+images[i]+')').join('\n')
  const loopDisk=(s,i)=>{
    const prefix=loops[i].slice(5).padEnd(10)+'200M loop'
    if(!s.attached.includes(i))return ''
    if(i===0&&s.split)return prefix+(s.written?'\n└─loop10p1 198M part '+(s.partFS?'ext4 '+(s.partMount?storage:''):''):'')
    const hasLV=s.lv&&(s.split||!i||s.lv>200-s.pe)
    return prefix+(s.pvs.includes(i)?' LVM2_member':'')+(hasLV?'\n└─'+mapper(s).split('/').pop()+' '+s.lv+'M lvm '+(s.fs?'ext4 '+(s.mounted?mountFor(s):''):''):'')
  }
  const prep=(s,c)=>{
    const cmd=volumeCmd(c)
    if(/ \/dev\/\S+\/+(?: |$)/.test(cmd))return stop('Путь устройства заканчивается именем. Убери завершающую косую черту, она требует каталог.')
    if([fileList,'ls '+images.join(' '),'ls -l /tmp/disk{1,2}.img'].includes(cmd)){
      const vacant=s.files.length===0
      return {proof:vacant?'vacant':'files',bad:s.files.length<2,patch:{vacant:s.vacant||vacant},out:images.map((f,i)=>s.files.includes(i)?(cmd.startsWith('ls -l')?'-rw-r--r-- 1 '+(s.rootImages?.includes(i)?'root root':'student student')+' 209715200 Dec 29 10:00 ':'')+f:"ls: cannot access '"+f+"': No such file or directory").join('\n')}
    }
    if(cmd==='losetup -a'||cmd==='losetup --all'){
      if(!c.startsWith('sudo '))return admin()
      return {proof:s.attached.length===2?'links':'loops',patch:{slots:s.slots||!s.attached.length,checked:s.attached.length===2},out:loopInventory(s)}
    }
    const make=cmd.match(/^(?:fallocate -l|truncate -s) (\S+) (.+)$/)
    if(make){
      const i=images.indexOf(make[2])
      if(i<0){
        const missing=images.filter((_,idx)=>!s.files.includes(idx))
        return stop('Проверь имя файла. В команде '+make[2]+'. '+(missing.length?'Осталось создать '+missing.join(' и ')+'.':'Оба образа уже созданы.'))
      }
      if(!['200M','200MiB','209715200'].includes(make[1]))return stop('Проверь размер. На каждый образ нужно 200 МиБ.')
      if(s.files.includes(i))return stop('Этот файл уже существует. Повторно выделять место или менять его длину нельзя.')
      if(!s.vacant||!s.slots)return stop('До создания обоих файлов проверь, что имена свободны, а loop10 и loop11 не заняты.')
      if(!s.split&&cmd.startsWith('truncate '))return stop('Так получится разреженный файл. Для опыта с журналами нужно сразу выделить место через fallocate.')
      return {proof:'allocated',patch:{files:[...s.files,i],...(c.startsWith('sudo ')?{rootImages:[...s.rootImages||[],i]}:{})}}
    }
    const link=cmd.match(/^losetup (?:(-P|--partscan) )?(\S+) (\S+)$/)
    if(link){
      if(!c.startsWith('sudo '))return admin()
      const i=loops.indexOf(link[2])
      if(i<0||images[i]!==link[3])return stop('В модели разрешены только пары loop10 с disk1.img и loop11 с disk2.img. Сверь имена.')
      if(!s.files.includes(i))return stop('Сначала создай этот файл-образ.')
      if(s.attached.includes(i))return stop('Это устройство уже занято. Не отсоединяй его вслепую. Проверь привязки через losetup.')
      if(i===0&&s.split&&!link[1])return stop('Для раздела на первом образе в модели нужен режим сканирования разделов -P.')
      return {proof:'attached',patch:{attached:[...s.attached,i].sort()}}
    }
    if(/^losetup (?:-d|-D|--detach)/.test(cmd))return stop('Отсоединять носители до проверки и освобождения томов нельзя. Чужие устройства оставь без изменений.')
    if(['lsblk',ls,ls.replace('SIZE,TYPE','TYPE,SIZE')].includes(cmd.replace(/^lsblk --output[ =]/,'lsblk -o ').replace(/ \/dev\/loop10$/,''))){
      const only=cmd.endsWith('/dev/loop10')
      let out=['NAME      SIZE TYPE FSTYPE MOUNTPOINTS',!only&&'vda        20G disk\n└─vda1     20G part ext4 /',loopDisk(s,0),!only&&loopDisk(s,1)].filter(Boolean).join('\n')
      if(cmd.includes('TYPE,SIZE'))out=out.replace('SIZE TYPE','TYPE SIZE').replace(/(\d+[GM]) (loop|part|disk|lvm)/g,'$2 $1')
      if(cmd==='lsblk'||cmd==='lsblk /dev/loop10')out=out.replace(' FSTYPE','').replaceAll(' LVM2_member','').replaceAll(' ext4','')
      return {out,proof:only?'firstDisk':cmd.includes('FSTYPE')?'fs-layout':'layout',patch:s.split&&s.written&&!s.checkedPart&&cmd.includes('FSTYPE')?{checkedPart:true}:undefined}
    }
    if(cmd==='mkdir -p '+mountFor(s)||cmd==='mkdir '+mountFor(s)&&!s.dir)return c.startsWith('sudo ')?{patch:{dir:true}}:admin()
  }
  const lvListing=(s,devices)=>{
    const [, ,vg,name]=deviceFor(s).split('/')
    const label=devices?'VG            LV           LSize   Devices':'LV           VG            Attr       LSize'
    if(!s.lv)return {proof:'lvs',out:''}
    let out=label+'\n'+(devices?vg+' '+name:name+' '+vg+' '+(s.mounted?'-wi-ao----':'-wi-a-----'))+' '+s.lv.toFixed(2)+'m'
    if(devices)out+=' '+(s.split?loops[1]:loops[0])+'(0)'+(!s.split&&s.lv>200-s.pe?'\n'+vg+' '+name+' '+s.lv.toFixed(2)+'m '+loops[1]+'(0)':'')
    return {proof:'lvs',out,patch:s.lvInspected?undefined:{lvInspected:true}}
  }
  const dfVolume=s=>{
    if(!s.dir)return stop('Создай папку для подключения.',"df: "+mountFor(s)+": No such file or directory")
    if(!s.mounted)return {proof:'root',out:mountHeader+rootUsage}
    const usage={100:'93M   24K   86M   1%',150:'139M   24K  128M   1%',152:'141M   24K  130M   1%',300:'281M   24K  263M   1%'}
    const sizes=usage[s.fs].replace('24K',s.record?'28K':'24K')
    // Сравниваем именно вывод df после роста LV. Замер до resize2fs не доказывает рост ext4.
    const patch=!s.split&&s.lv===300&&s.measuredFS!==s.fs?{measuredFS:s.fs}:undefined
    return {proof:'space',out:mountHeader+mapper(s)+'  '+sizes+' '+mountFor(s),patch}
  }
  const lvOptions=cmd=>{
    const args=cmd.replace(/--(name|size)=/g,'--$1 ').replace(/ -([nL])(?=\S)/g,' -$1 ').split(' ')
    const result={verb:args.shift(),resize:false}
    while(args.length){
      const a=args.shift()
      if((a==='-n'||a==='--name')&&!result.name)result.name=args.shift()
      else if((a==='-L'||a==='--size')&&!result.size)result.size=args.shift()
      else if((a==='-r'||a==='--resizefs')&&result.verb==='lvextend')result.resize=true
      else if(!a.startsWith('-')&&!result.dest)result.dest=a
      else return null
    }
    return result
  }
  const capacity=(s,proof,out)=>{
    if(!s.vg||s.split||s.lv)return {proof,out}
    const both=s.capacity&&s.capacity!==proof
    return {proof:both?'capacity':proof,out,patch:{capacity:both?'both':proof},
      more:proof==='pvs'?'Теперь проверь размер и свободное место всей группы.':'Осталось сверить размер каждого физического тома через pvs.'}
  }
  const lvm=(s,c)=>{
    const cmd=volumeCmd(c)
    const dev=deviceFor(s),dir=mountFor(s),[, ,vg,name]=dev.split('/')
    const wanted=s.split?[1]:[0,1]
    if(/^(?:lvcreate|lvextend|resize2fs|mount )/.test(cmd)&&!c.startsWith('sudo '))return admin()
    if(cmd.startsWith('pvcreate ')){
      const indices=cmd.split(' ').slice(1).map(d=>loops.indexOf(d))
      if(!indices.every(i=>wanted.includes(i)))return stop('Проверь назначение устройств. Для PV разрешены только свободные образы LVM из заявки, без разделов и ext4.')
      if(!s.checked)return stop('Сначала проверь обе привязки через losetup -a.')
      if(s.split&&!partOK(s))return stop('Сначала проверь подключение раздела с копиями по UUID. Второй образ пока оставь пустым.')
      if(indices.some(i=>s.pvs.includes(i))||new Set(indices).size!==indices.length)return stop('Физический том уже существует. Перезапись метаданных LVM запрещена.')
      if(!c.startsWith('sudo '))return admin()
      return {proof:'pv',patch:{pvs:[...s.pvs,...indices].sort()},out:indices.map(i=>'  Physical volume "'+loops[i]+'" successfully created.').join('\n')}
    }
    if(cmd==='pvs'){
      let free=vgSize(s)-s.lv
      const rows=s.pvs.slice().reverse().map(i=>{
        const size=s.vg?200-s.pe:200,available=s.vg?Math.min(free,size):size
        free-=available
        return loops[i]+' '+(s.vg?vg:'')+' lvm2 '+(s.vg?'a--':'---')+' '+size.toFixed(2)+'m '+(available?available.toFixed(2)+'m':'0')
      }).reverse()
      return capacity(s,'pvs',rows.length?'PV           VG         Fmt  Attr PSize   PFree\n'+rows.join('\n'):'')
    }
    if(cmd.startsWith('vgcreate ')){
      if(s.vg)return stop('Группа уже создана. Проверь объём через vgs.')
      const match=cmd.match(/^vgcreate (?:(?:-s |--physicalextentsize[ =])([24])[Mm] )?(\w+) (.+)$/)
      if(!match||match[2]!==vg)return stop('Сверь имя группы и размер экстента. В этих заданиях используются 2 или 4 МиБ.')
      const members=match[3].split(' ').sort()
      if(members.join()!==wanted.map(i=>loops[i]).join()||s.pvs.length!==wanted.length)return stop('Укажи все подготовленные PV этой группы, каждый один раз. Сверь список через pvs.')
      if(!s.split&&match[1]!=='2')return stop('При экстенте 4 МиБ том на 150 МиБ округлится до 152 МиБ. Для точного размера задай шаг 2 МиБ через -s.')
      if(!c.startsWith('sudo '))return admin()
      return {proof:'vg',patch:{vg:true,pe:Number(match[1]||4)},out:'  Volume group "'+vg+'" successfully created'}
    }
    if(cmd==='vgs'){
      const total=vgSize(s)
      return capacity(s,'vgs',s.vg?'VG           #PV #LV #SN Attr   VSize   VFree\n'+vg+'    '+s.pvs.length+'   '+Number(!!s.lv)+'   0 wz--n- '+total.toFixed(2)+'m '+(total-s.lv).toFixed(2)+'m':'')
    }
    if(cmd==='lvs'||cmd==='lvs -o vg_name,lv_name,lv_size,devices')return lvListing(s,cmd!=='lvs')
    if(/^lv(?:create|extend) /.test(cmd)){
      const args=lvOptions(cmd)
      if(!args||!args.size||!/^\+?\d+[mM]$/.test(args.size))return stop('Задай размер в МиБ через -L. Здесь G означает 1024 МиБ.')
      if(!s.vg)return stop('Сначала собери группу из физических томов.')
      const n=parseInt(args.size,10),relative=args.size.startsWith('+')
      if(args.verb==='lvcreate'){
        if(s.lv)return stop('Том '+name+' уже создан, его размер '+s.lv+' МиБ. Сверь имя и размер через sudo lvs.')
        if(!s.split&&s.capacity!=='both')return stop('Проверь размеры физических томов и свободное место новой группы перед выделением.')
        if(args.dest!==vg||args.name!==name||relative||n!==(s.split?100:150))return stop('Сверь имя группы, имя нового тома и его начальный размер в заявке.')
        const size=Math.ceil(n/s.pe)*s.pe
        return {proof:'lv',patch:{lv:size},more:'Проверь имя и размер созданного тома через sudo lvs.',out:(size===n?'':'  Rounding up size to full physical extent '+size+'.00 MiB\n')+'  Logical volume "'+name+'" created.'}
      }
      if(args.name||![dev,mapper(s),vg+'/'+name].includes(args.dest)||!s.lv)return stop('Назови уже созданный том полным путём. Сверь его с lvs.')
      if(s.split)return stop('Для этого задания оставь lv_data размером 100 МиБ. Расширение выполняли на томе журналов.')
      const next=Math.ceil(((relative?s.lv:0)+n)/s.pe)*s.pe
      if(next>vgSize(s))return stop('Плюс означает прибавку. Для итогового размера укажи значение без плюса. Проверь свободное место через vgs.','Insufficient free space: '+(next-s.lv)/s.pe+' extents needed, but only '+(vgSize(s)-s.lv)/s.pe+' available')
      if(next!==300||s.lv===300)return stop('По заявке итоговый размер тома 300 МиБ. Сверь текущий размер через lvs.')
      if(!s.mounted||!s.record)return stop('До расширения подключи ext4 и убедись, что в журнале есть контрольная запись.')
      return {proof:'extended',patch:{lv:next,fs:args.resize?next:s.fs},out:'  Size of logical volume '+vg+'/'+name+' changed from '+s.lv+'.00 MiB to 300.00 MiB.\n  Logical volume '+vg+'/'+name+' successfully resized.'+(args.resize?'\nThe filesystem on '+dev+' is now 307200 (1k) blocks long.':'')}
    }
    const format=cmd.match(/^mkfs(?:\.ext4| -t ext4) (\S+)$/)
    if(/^(?:mkfs|mke2fs)/.test(cmd)){
      if(s.split&&s.fs)return stop('На разделе с копиями и на lv_data уже есть ext4. Повторное форматирование уничтожит данные. Проверь подключения.')
      if(!format||![dev,mapper(s)].includes(format[1])||!s.lv){
        if(s.split){
          const protectedDisks='На loop10p1 уже есть ext4 для копий. Не форматируй loop10, его раздел и '+(s.pvs.length?'физический том (PV) loop11. ':'выделенный для LVM образ loop11. ')
          if(!s.lv)return stop(protectedDisks+'Нового логического тома для фотографий пока нет.')
          return stop(protectedDisks+(s.lvInspected?'Для новой ext4 подходит только проверенный логический том '+dev+'.':'Сначала сверь имя нового тома и его размер через lvs.'))
        }
        return stop('Здесь ext4 можно создать только на новом логическом томе. Системный диск и PV защищены. Сверь путь через lvs.')
      }
      if(s.fs)return stop('ext4 уже есть. Форматирование уничтожит файлы. Для роста ext4 нужна resize2fs.')
      if(!s.lvInspected)return stop('Перед форматированием сверь имя нового тома, группу и размер через lvs.')
      if(!c.startsWith('sudo '))return admin()
      return {proof:'ext4',patch:{fs:s.lv},out:ext4(s.split?dataUUID:appUUID)}
    }
    if(cmd.startsWith('mount ')){
      if(![dev,mapper(s)].includes(cmd.replace(/^mount (?:-t ext4 )?/,'').split(' ')[0])||!/^mount (?:-t ext4 )?\S+ \S+$/.test(cmd)||!cmd.endsWith(' '+dir))return stop('Сверь путь к логическому тому и пустую папку из заявки.')
      if(!s.fs||!s.dir)return stop('Для подключения нужны готовая ext4 и точка монтирования.')
      if(s.mounted)return stop('Том уже подключён. Проверь свободное место по папке.')
      return {proof:'mounted',patch:{mounted:true}}
    }
    if(cmd==='df -h '+dir||cmd==='df --human-readable '+dir)return dfVolume(s)
    if(cmd==='resize2fs '+dev||cmd==='resize2fs '+mapper(s)){
      if(!s.fs)return stop('Сначала нужна готовая ext4.')
      if(s.fs===s.lv)return {proof:'same',out:'The filesystem is already '+s.fs*1024+' (1k) blocks long. Nothing to do!'}
      return {proof:'resized',patch:{fs:s.lv},out:'Filesystem at '+dev+' is mounted on '+dir+'; on-line resizing required\nThe filesystem on '+dev+' is now '+s.lv*1024+' (1k) blocks long.'}
    }
  }

  // Когда проверка выполнена в той же строке, следующий ввод зависит от размера увиденной ext4.
  const afterExtend=(s,n)=>{
    if(!s.measuredFS)return
    if(s.fs<300)return n+2
    return s.measuredFS===s.fs?n+4:n+3
  }
  const logsVG='vg_daymayr'
  const logsLV='lv_app_logs'
  const logsFile=mountApp+'/order.log'
  const orderLine='DAYMAYR-40'
  const shots='/dev/vg_photos/shots',mappedShots='/dev/mapper/vg_photos-shots'
  const photoFile='/srv/photos/order.txt'
  // Место внутри ext4, резерв VG и чтение файла подтверждаются разными командами.
  function nextPhotoStep(s,n){
    let i=n+1
    for(const step of grow.steps.slice(i)){
      if(step.set||step.form||!step.pass(s,''))break
      i++
    }
    if(i>n+1)return i
  }
  function photos(s,c){
    const cmd=volumeCmd(c)
    if(cmd==='vgs')return {proof:'vgs',patch:{photoFree:32-s.photo,reserveChecked:s.photo===24},out:'VG        #PV #LV #SN Attr   VSize  VFree\nvg_photos   1   1   0 wz--n- 32.00g '+(32-s.photo)+'.00g'}
    if(cmd==='lvs')return {proof:'photos',out:'LV    VG        Attr       LSize\nshots vg_photos -wi-ao---- '+s.photo+'.00g'}
    if(cmd==='cat '+photoFile)return {proof:'photo-file',patch:{photoRead:s.photoFS===24},out:'DAYMAYR-608'}
    if(cmd==='df -h /srv/photos'||cmd==='df --human-readable /srv/photos')
      return {proof:'photo-space',patch:{spaceChecked:s.photoFS===24},out:mountHeader+mappedShots+(s.photoFS===12?'  12G  10G  1.4G  88%':'  24G  10G   13G  44%')+' /srv/photos',
        more:s.photoFS<s.photo?'Место по папке не выросло. Расширь существующую ext4 до размера тома.':'Свободное место на ext4 отличается от резерва группы. Запроси VFree через vgs.'}
    if(/^(?:mkfs|mke2fs|lvcreate|lvreduce)/.test(cmd))return stop('Папка уже на томе с фотографиями. Сохрани файлы и увеличь существующий том без форматирования.')
    if(!/^(?:lvextend|resize2fs) /.test(cmd))return null
    if(c===cmd)return admin()
    if(cmd.startsWith('resize2fs ')){
      if(![shots,mappedShots].includes(cmd.slice(10)))return stop('Укажи подключённый том снимков с сервера photos-02.')
      if(s.photo===s.photoFS)return {out:'Nothing to do!',more:'Проверь место по папке. Размер ext4 уже совпадает с размером тома.'}
      return {patch:{photoFS:s.photo},out:'The filesystem on '+shots+' is now 6291456 (4k) blocks long.',more:'Сверь доступное место по папке фотографий.'}
    }
    const args=lvOptions(cmd)
    if(!args||args.name||![shots,mappedShots,'vg_photos/shots'].includes(args.dest))return stop('Сверь имя уже подключённого тома в lvs.')
    if(s.photo===24)return stop('Том уже вырос. Дальше проверь размер ext4.')
    if(s.photoFree!==20)return stop('Сначала проверь свободное место именно в группе фотографий.')
    const size=/^(\+?)(\d+)([mg])$/i.exec(args.size)
    const totalMiB=size&&(size[1]?s.photo*1024:0)+Number(size[2])*(size[3].toLowerCase()==='g'?1024:1)
    if(totalMiB!==24*1024)return stop('В группе 32 ГиБ. Оставь 8 ГиБ свободными. Знак + задаёт прибавку к текущему размеру. В одном ГиБ 1024 МиБ.')
    return {patch:{photo:24,photoFree:8,photoFS:args.resize?24:s.photoFS},out:'  Size of logical volume vg_photos/shots changed from 12.00 GiB to 24.00 GiB.'+(args.resize?'\nThe filesystem on '+shots+' is now 6291456 (4k) blocks long.':'')}
  }
  const ext4Example=s=>s.fs&&review(ls,'На логическом томе уже есть ext4. Сверь тип по дереву устройств без повторного форматирования.')
  const grow={
    prompt:s=>s.extra?'student@photos-02:~':'student@volume-01:~',
    start:{...loopStart,split:false,record:false,extra:false,capacity:''},
    complete:[...images,...loops,logsVG,logsLV,appPath,mountApp,logsFile,shots,photoFile],
    panels:s=>s.extra?[
      ['photos-02 · отдельная группа',[
        ['Объём vg_photos','32 ГиБ'],
        ['Свободно',(32-s.photo)+' ГиБ']
      ]],
      ['DAYMAYR · /srv/photos',[
        ['Логический том','shots · '+s.photo+' ГиБ'],
        ['Файловая система','ext4 · '+s.photoFS+' ГиБ',s.photoFS<s.photo],
        ['Копия фотографий','Проверена отдельно']
      ]]
    ]:[
      ['volume-01 · LVM',[
        ['Образы','Создано '+s.files.length+' из 2 · подключено '+s.attached.length,!s.checked],
        ['Физические тома',s.pvs.length+' из 2',s.checked&&s.pvs.length<2],
        ['Свободно в группе',s.vg?(vgSize(s)-s.lv)+' МиБ':'Группы нет',s.pvs.length===2&&!s.vg],
        ['Логический том',s.lv?s.lv+' МиБ':'Нет',s.vg&&(!s.lv||s.record&&s.lv<300)]
      ]],
      ['DAYMAYR · журнал приложения',[
        ['Размер ext4',s.fs?s.fs+' МиБ':'Файловой системы нет',s.lv!==s.fs],
        ['Запись в папку',s.mounted?'На том LVM':'На корневой диск',!!s.fs&&!s.mounted],
        ['Контрольная строка',s.record?'Сохранена':'Ещё не записана',s.mounted&&!s.record]
      ]]
    ],
    run(s,c){
      const cmd=c.replace(/^sudo /,'')
      if(s.extra)return photos(s,c)
      if(/^echo (?:DAYMAYR-40|'DAYMAYR-40'|"DAYMAYR-40") \| sudo tee \/mnt\/app_logs\/order\.log$/.test(c)){
        if(!s.mounted)return stop('Не записывай файл на корневой диск. Сначала подключи том к папке.')
        if(s.record)return stop('Контрольный файл уже есть. После расширения его нужно прочитать без перезаписи.')
        return {proof:'written',patch:{record:true},out:orderLine}
      }
      if(cmd==='cat '+logsFile)return s.mounted&&s.record?{proof:'record',out:orderLine}:stop('Сверь путь и подключение папки.','cat: '+logsFile+': No such file or directory')
      return prep(s,c)??lvm(s,c)
    },
    steps:[
      goal('Свободны ли имена','Журналы DAYMAYR растут. Амина просит добавить место без остановки приложения. Для опыта нужны новые /tmp/disk1.img и /tmp/disk2.img. Проверь оба пути. Ожидаем два сообщения об отсутствии.',fileList,'Вызови `ls -l` для обоих путей через пробел. Если файл существует, остановись.',saw('vacant')),
      show('Проверь loop','Loop представляет файл как блочное устройство. Посмотри все привязки. Если loop10 или loop11 заняты, продолжать нельзя. В этой модели оба свободны.','sudo losetup -a',[['losetup','управляет привязками образов'],['-a','показать все занятые loop-устройства']],slotsChecked,{next:afterPrep}),
      show('Выдели место','Только для этих свободных имён создай два образа по 200 МиБ. На учебной системе для них достаточно места. Каждый файл будет отдельным носителем LVM.',makeFiles,[['fallocate','выделить место под файл'],['-l 200M','длина 200 МиБ'],['/tmp/disk1.img и /tmp/disk2.img','два новых временных файла']],filesReady,{next:afterPrep,example:filesExample}),
      show('Подключи файлы','Свяжи loop10 с первым образом, loop11 со вторым. Это две независимые учебные привязки. Параметр сканирования разделов пригодится и в следующем задании.',linkFiles,[['sudo losetup','создать привязку'],['-P','разрешить сканирование разделов'],['/dev/loop10','свободное устройство'],['/tmp/disk1.img','исходный файл для первого устройства']],(s,p)=>s.attached.length===2&&['attached','links'].includes(p),{checkNext:true,example:linksExample}),
      goal('Сверь источники','Проверь, что у каждого loop свой файл и номера не перепутаны. Только после этой сверки можно писать метаданные.','sudo losetup -a','Запроси все привязки, как в начале.',(s,p)=>s.checked&&p==='links'),
      show('Физические тома','LVM уже установлен. Пометь оба проверенных образа как PV, физические тома. Это носители, на которых LVM сможет размещать данные. Не используй системный диск.','sudo pvcreate /dev/loop10 /dev/loop11',[['pvcreate','записать метаданные физического тома'],['/dev/loop10 /dev/loop11','два пустых учебных носителя']],(s,p)=>s.pvs.length===2&&['pv','pvs','capacity'].includes(p),{example:s=>s.pvs.length===2?review('sudo pvs','Оба физических тома уже готовы. Сверь их имена.'):s.pvs.length&&review('sudo pvcreate '+loops.find((_,i)=>!s.pvs.includes(i)),'Один физический том уже создан. Подготовь только второй.')}),
      show('Объедини место','Собери группу VG из двух PV. Место выделяется порциями, экстентами. Возьмём 2 МиБ, чтобы точно выделить 150 МиБ. При шаге 4 МиБ LVM округлил бы до 152.','sudo vgcreate -s 2M vg_daymayr /dev/loop10 /dev/loop11',[['vgcreate','создать группу томов'],['-s 2M','размер одного экстента'],['vg_daymayr','имя группы'],['/dev/loop10 /dev/loop11','оба проверенных PV']],(s,p)=>s.vg&&['vg','vgs','capacity'].includes(p),{example:s=>s.vg&&review('sudo vgs','Группа уже создана. Проверь доступный объём.')}),
      show('Сколько можно выделить','Посмотри размеры PV и общий запас VG. Из-за служебного места и округления VFree меньше суммы размеров файлов.','sudo pvs && sudo vgs',[['pvs','физические тома и свободное место на каждом'],['vgs','группы и их ёмкость'],['VSize и VFree','весь объём и свободный остаток группы']],(s,p)=>s.capacity==='both'&&['capacity','pvs','vgs','lv'].includes(p),{checkNext:true}),
      show('Выдели том','Выдели из группы логический том LV под приложение. Начни со 150 МиБ. Остаток оставь свободным для расширения.','sudo lvcreate -n lv_app_logs -L 150M vg_daymayr',[['lvcreate','создать логический том'],['-n lv_app_logs','имя тома'],['-L 150M','размер в МиБ, для ГиБ используют G'],['vg_daymayr','группа, из которой берём место']],(s,p)=>s.lv>=150&&['lv','lvs'].includes(p),{checkNext:true,example:s=>s.lv&&review('sudo lvs','Том уже выделен. Сверь его имя, группу и размер.')}),
      show('Проверь размер','Найди новый том в списке. В колонке LSize размер выделенного устройства. Путь строится из /dev, имени группы и имени тома.','sudo lvs',[['lvs','показать логические тома'],['LV и VG','том и группа, которой он принадлежит'],['LSize','текущий размер тома']],saw('lvs')),
      goal('Подготовь ext4','Создай ext4 на новом пустом логическом томе lv_app_logs. Входящие в группу loop-устройства не форматируй.','sudo mkfs.ext4 '+appPath,'Собери путь `/dev/группа/том` по выводу lvs.',(s,p)=>s.fs>0&&['ext4','fs-layout'].includes(p),{example:ext4Example}),
      goal('Открой папку журналов','Создай /mnt/app_logs и подключи к ней логический том. Посмотри, сколько места доступно по этому пути. Часть ёмкости занимает сама ext4.','sudo mkdir -p '+mountApp+' && sudo mount '+appPath+' '+mountApp+' && df -h '+mountApp,'Сначала `mkdir`, затем `mount` с путём тома и папкой. В конце проверь папку через `df -h`.',(s,p)=>s.mounted&&p==='space'),
      goal('До расширения','В новом order.log в папке приложения сохрани метку DAYMAYR-40. Проверим, останется ли она в журнале после расширения.','echo DAYMAYR-40 | sudo tee '+logsFile,'Передай строку через `echo` и запиши её с помощью `sudo tee`.',(s,p)=>s.record&&['written','record'].includes(p),{example:s=>s.record&&review('cat '+logsFile,'Контрольная строка уже записана. Проверь её чтением.')}),
      show('Дай место тому','Увеличь само устройство до 300 МиБ, оставляя его подключённым. Без плюса ставим конечный размер. С плюсом добавили бы указанный объём к текущему.','sudo lvextend -L 300M '+appPath,[['lvextend','расширить существующий том'],['-L 300M','итоговая ёмкость'],[appPath,'подключённый LV'],['-r','дополнительно расширить ext4 вместе с томом']],(s,p)=>s.lv===300&&['extended','space','resized','lvs'].includes(p),{next:afterExtend,example:s=>s.lv===300&&review('sudo lvs','Том уже вырос. Проверь его размер перед сверкой ext4.')}),
      goal('Что видит приложение','Проверь место по папке и сравни Size с исходным. Без -r вырос только том. С -r выросла и ext4, после проверки останется прочитать метку.','df -h '+mountApp,'Смотри на `df` по папке, а не только на `lvs`.',saw('space'),{next:(s,n)=>s.fs===300&&s.measuredFS===s.fs?n+3:undefined}),
      show('Расширь ext4','Сравни размеры на панели. Расширь ext4 на весь том без отключения. Если ext4 уже заняла весь том, достаточно проверить место по папке.','sudo resize2fs '+appPath,[['resize2fs','изменить размер существующей ext4 без форматирования'],[appPath,'без размера занять всё устройство'],['df -h '+mountApp,'после роста с -r сразу проверить место по папке']],(s,p)=>s.fs===300&&['resized','same','space'].includes(p),{checkNext:true}),
      alone('Проверь результат','Покажи место на файловой системе в папке журналов. Сравни размер с исходным. Убедись, что в первом столбце тот же том.','df -h '+mountApp,'Запроси место именно по /mnt/app_logs.',(s,p)=>s.fs===300&&p==='space'),
      alone('Сохранились ли записи','Не перезаписывая данные, прочитай контрольную запись из order.log.','cat '+logsFile,'Открой файл из папки приложения через `cat`.',(s,p)=>s.record&&s.fs===300&&p==='record'),
      alone('Новая группа','На photos-02 папка /srv/photos уже на томе shots в группе vg_photos. Посмотри запас группы. После расширения Амина просит оставить в ней 8 ГиБ.','sudo vgs','Нужны VSize и VFree именно группы фотографий.',s=>s.photoFree===20||s.photo===24,{next:nextPhotoStep,set:{extra:true,photo:12,photoFS:12,photoFree:null}}),
      alone('Том для фотографий','Увеличь существующий том снимков до размера, при котором в группе останется запрошенный резерв. Фотографии и подключение нужно сохранить.','sudo lvextend -L 24G '+shots,'Из общего размера группы вычти 8 ГиБ. Для итогового размера знак + не нужен. Сверь путь через lvs.',s=>s.photo===24,{next:nextPhotoStep,example:s=>s.photo===24&&review('sudo lvs','Том фотографий уже вырос. Проверь размер без повторного расширения.')}),
      alone('Что получит фотограф','Отдай существующей ext4 весь том и покажи доступное место по папке снимков. Если файловая система уже выросла вместе с томом, достаточно проверки.','sudo resize2fs '+shots+' && df -h /srv/photos','Сравни размеры на панели. Если ext4 меньше тома, понадобится `resize2fs`. Затем проверь папку через `df`.',s=>s.photoFS===24&&s.spaceChecked,{next:nextPhotoStep}),
      alone('Остаток группы','Проверь, сколько места осталось для других томов. Место внутри ext4 в этот резерв не входит.','sudo vgs','Посмотри VFree в группе vg_photos.',s=>s.photoFree===8&&s.reserveChecked,{next:nextPhotoStep}),
      alone('Файл после роста','Сверь запись /srv/photos/order.txt с номером из заявки DAYMAYR-608.','cat '+photoFile,'Прочитай существующий файл без записи.',s=>s.photoFree===8&&s.photoFS===24&&s.photoRead)
    ],
    end:['Место добавлено, журнал сохранился','В практике сначала сдай подключённый lv_app_logs на 300 МиБ. Только после проверки освободи свои образы и привязки по инструкции. В следующем задании понадобятся те же имена.']
  }

  const testFile=storage+'/test.txt'
  const testData='DAYMAYR copy 41'
  const plan='Disklabel type: gpt\nDevice          Start    End Sectors  Size Type\n/dev/loop10p1    2048 407551  405504  198M Linux filesystem'
  const toolsReady=s=>s.checked&&s.written&&s.checkedPart
  const partOK=s=>s.partFS&&s.partMount&&s.testFile&&s.viaTable&&s.verified&&s.reload
  const manualMount='Два пути в mount подключили раздел вручную. Отключи его и повтори подключение только по папке, чтобы проверить fstab.'
  const compare={
    prompt:s=>s.edit?'fdisk (/dev/loop10)':'student@volume-01:~',
    start:{...loopStart,split:true,edit:false,review:false,written:false,checkedPart:false,partFS:false,partDir:false,partMount:false,testFile:false,entry:'',verified:false,reload:false,viaTable:false},
    complete:[...images,...loops,part,storage,testFile,'/etc/fstab','vg_storage','lv_data',dataPath,mapper({split:true}),mountData],
    panels:s=>[
      ['Копии · первый образ',[
        ['Устройство',s.checked?'loop10 · 200 МиБ':s.attached.includes(0)?'Проверь привязку':'Не подключено',!s.checked],
        ['Раздел',s.partFS?'ext4':s.written?'Есть, без ФС':s.review?'GPT · /dev/loop10p1\nНачало 2048 · конец 407551\n405504 сектора · 198 МиБ':'Нет',s.checked&&!s.partFS],
        ['Папка',s.partMount?storage:'Не подключена',s.partFS&&!s.partMount],
        ['Повторное подключение',s.viaTable?'По UUID':s.entry?'Запись есть':'Нет записи',s.testFile&&!s.viaTable],
        ['Контрольный файл',s.testFile?(s.partMount?'Доступен':'На отключённом разделе'):'Отсутствует',s.partMount!==s.testFile]
      ]],
      ['Фотографии · второй образ',[
        ['Устройство',s.pvs.length?'Физический том':s.checked?'loop11 · 200 МиБ':'Не проверено',!s.checked||partOK(s)&&!s.pvs.length],
        ['Группа',s.vg?'Свободно '+(vgSize(s)-s.lv)+' МиБ':'Нет',s.pvs.length>0&&!s.vg],
        ['Том',s.lv?s.lv+' МиБ'+(s.fs?' · ext4':' · без ФС'):'Нет',s.vg&&!s.fs],
        ['Папка',s.mounted?mountData:'Не подключена',!!s.fs&&!s.mounted]
      ]]
    ],
    run(s,c,form){
      if(form&&!s.edit){
        if(s.entry||!s.partFS||!s.partDir)return stop('Добавляй только одну строку для уже подготовленной папки и ext4.')
        return addMount(c,partUUID,storage)
      }
      if(form){
        const answers=c.toLowerCase().split('|').map(v=>v.trim())
        if(answers.length!==6)return stop('Проверь действия и границы раздела в полях fdisk.')
        const [label,action,number,start,last,preview]=answers
        if(label!=='g')return invalid('label','Для новой таблицы GPT выбери действие g.')
        if(action!=='n')return invalid('new','Для создания раздела после GPT введи n.')
        if(!['1','enter',''].includes(number))return invalid('number','Это первый раздел. Укажи номер 1 или прими его через Enter.')
        if(!['2048','enter',''].includes(start))return invalid('first','Первый сектор должен быть 2048. Прими предложенную границу через Enter.')
        if(!['407551','enter',''].includes(last))return invalid('last','Последний сектор раздела — 407551. На весь образ приходится 200 МиБ, часть места нужна для GPT и выравнивания. Прими конечную границу через Enter.')
        if(preview!=='p')return invalid('print','Перед записью покажи план раздела через p.')
        return {patch:{review:true},out:'Disk /dev/loop10: 200 MiB, 209715200 bytes, 409600 sectors\n'+plan}
      }
      const cmd=volumeCmd(c)
      if(s.edit){
        if(c==='p')return s.review?{halt:true,out:plan,proof:'plan'}:stop('Сначала задай таблицу и границы раздела.')
        if(c==='q')return {patch:{edit:false,review:false},error:'Черновик закрыт без записи. Верни шаг к началу, чтобы снова сверить план.'}
        if(c==='w'){
          if(!s.review)return stop('Сначала проверь границы на первом образе в черновике fdisk.')
          return {halt:true,proof:'written',patch:{written:true,edit:false},out:'The partition table has been altered.\nCalling ioctl() to re-read partition table.\nSyncing disks.'}
        }
        return stop('Сейчас открыт fdisk. Сначала проверь черновик, затем запиши его через w.')
      }
      const setup=prep(s,c)
      if(setup)return setup
      if(/^(?:mount |umount |mkdir |blkid |findmnt --verify|systemctl daemon-reload|udevadm )/.test(cmd)&&!c.startsWith('sudo '))return admin()
      if(cmd.startsWith('fdisk ')){
        if(cmd!=='fdisk /dev/loop10'||!s.checked)return stop('Разметка разрешена только на проверенном первом образе. Сверь привязки через losetup.')
        if(s.written)return stop('Таблица уже записана. Проверь появление раздела, не создавай новую таблицу.')
        if(!c.startsWith('sudo '))return admin()
        return {halt:true,proof:'editor',patch:{edit:true},out:'Command (m for help):'}
      }
      if(cmd==='udevadm settle')return {out:''}
      if(!s.partFS&&/^(?:mkfs|mke2fs)/.test(cmd)){
        if(!toolsReady(s))return stop(s.written?'Таблица уже записана. Проверь в lsblk, что под loop10 появился раздел типа part с пустым FSTYPE.':'Готового раздела пока нет. Сначала проверь привязки и план разметки первого образа.')
        if(!/^mkfs(?:\.ext4| -t ext4) \/dev\/loop10p1$/.test(cmd))return stop('Проверь под loop10 ветку типа part. Разрешён только новый пустой loop10p1. Форматирование родителя уничтожит таблицу.')
        if(!c.startsWith('sudo '))return admin()
        return {proof:'ext4',patch:{partFS:true},out:ext4(partUUID)}
      }
      if(cmd==='mkdir -p '+storage||cmd==='mkdir '+storage&&!s.partDir)return {patch:{partDir:true}}
      if(cmd==='mount -a')return stop('Ключ -a обрабатывает все подходящие записи fstab. Проверь только папку '+storage+', указанную в задании.')
      if(cmd==='mount '+part+' '+storage||cmd==='mount -t ext4 '+part+' '+storage||cmd==='mount '+storage){
        if(!s.partFS||!s.partDir)return stop('Нужны готовая ext4 на разделе и пустая точка монтирования.')
        if(s.partMount)return stop(s.viaTable?'Раздел уже подключён по UUID. Прочитай метку в test.txt.':'Папка уже подключена. Проверь источник и дождись остановки записи перед отключением.')
        const viaTable=cmd==='mount '+storage
        if(viaTable&&(!s.verified||!s.reload))return stop('Сначала проверь строку по UUID и перечитай настройки systemd.')
        const more=viaTable?'Раздел подключён по UUID из fstab. Теперь прочитай метку в '+testFile+'.':
          s.quiet?manualMount:'Проверь источник папки через findmnt.'
        return {patch:{partMount:true,viaTable},more}
      }
      if(cmd.startsWith('mount ')&&(!s.viaTable||cmd.includes(part))){
        if(s.viaTable)return stop('Раздел уже подключён по UUID. Прочитай метку в '+testFile+'.')
        if(s.quiet)return stop(s.partMount?manualMount:'Чтобы найти источник по fstab, укажи только папку. Выполни sudo mount '+storage+', затем прочитай '+testFile+'.')
        return stop('Для прямого подключения укажи раздел '+part+' и папку '+storage+'.')
      }
      if(cmd==='umount '+storage||cmd==='umount '+part){
        if(!s.partMount)return stop('Раздел уже отключён. Подключи его по пути к папке.')
        if(!s.quiet||!s.testFile||!s.verified||!s.reload)return stop('Рано отключать раздел. Проверь таблицу, перечитай настройки и дождись остановки записи в папку.')
        if(s.viaTable)return stop('Подключение по UUID уже проверяем. Оставь раздел подключённым и прочитай метку.')
        return {patch:{partMount:false,viaTable:false},more:'Раздел отключён. Подключи его по fstab, указав только папку '+storage+'.'}
      }
      if(s.partFS&&/^lsblk (?:-f|--fs) \/dev\/loop10(?:p1)?$/.test(cmd)){
        const tree=cmd.endsWith('loop10')?'loop10\n└─':'  '
        return {proof:'part-fs',out:'NAME       FSTYPE UUID                                 MOUNTPOINTS\n'+tree+'loop10p1 ext4   '+partUUID+(s.partMount?' '+storage:'')}
      }
      if(cmd==='df -h '+storage||cmd==='df --human-readable '+storage){
        if(!s.partDir)return stop('Точки монтирования ещё нет.')
        return {proof:s.partMount?'part':'root',out:mountHeader+(s.partMount?part+'                  183M   '+(s.testFile?'28K':'24K')+'  169M   1% '+storage:rootUsage)}
      }
      if(['findmnt --mountpoint '+storage,'findmnt -M '+storage,'findmnt '+storage,'findmnt -S '+part,'findmnt --source '+part].includes(cmd))
        return s.partMount?{proof:'part',out:'TARGET        SOURCE        FSTYPE OPTIONS\n/mnt/storage1 /dev/loop10p1 ext4   rw,relatime'}:{bad:true,proof:'absent'}
      if(['"'+testData+'"',"'"+testData+"'",testData].some(value=>c==='echo '+value+' | sudo tee '+testFile)){
        if(!s.partMount)return stop('Пока нет подключения, файл попал бы на корень.')
        if(s.testFile)return stop('Файл уже был записан. Проверь его чтением, без перезаписи.')
        return {patch:{testFile:true},out:testData}
      }
      if(cmd==='cat '+testFile+'/')return stop('В конце пути к файлу оставь имя без косой черты. Отдельно прочитай метку.','cat: '+testFile+'/: Not a directory')
      if(cmd==='cat '+testFile)return s.partMount&&s.testFile?{proof:'file',out:testData,more:s.quiet&&!s.viaTable?manualMount:undefined}:stop('Сверь источник папки и наличие файла.','cat: '+testFile+': No such file or directory')
      if(cmd==='blkid '+part||cmd==='blkid -s UUID -o value '+part)return s.partFS?{proof:'uuid',out:cmd.includes('-s')?partUUID:blk(part,partUUID)}:stop('У раздела ещё нет файловой системы.')
      if(cmd==='findmnt --verify')return checkMount(s)
      if(cmd==='systemctl daemon-reload')return {proof:'reload',patch:{reload:s.verified}}
      return lvm(s,c)
    },
    steps:[
      alone('Проверь имена','Амине нужны отдельные папки для копий и фотографий DAYMAYR. Начни на чистом volume-01. Убедись, что /tmp/disk1.img и /tmp/disk2.img отсутствуют. При совпадении остановись.',fileList,'Проверь существование обоих файлов через `ls`. Нужны два сообщения об отсутствии.',saw('vacant')),
      alone('Проверь привязки','Выясни, свободны ли loop10 и loop11 после предыдущей работы. Если заняты, начинать нельзя.','sudo losetup -a','У `losetup` запроси все привязки.',slotsChecked,{next:afterPrep}),
      goal('Два новых образа','Подготовь два новых файла по 200 МиБ в /tmp с теми же именами. Объёма на учебном сервере достаточно.',makeFiles,'Вспомни `fallocate`, параметр длины и оба проверенных пути.',filesReady,{next:afterPrep,example:filesExample}),
      goal('Привязки с разделами','Подключи disk1.img к loop10 и disk2.img к loop11. Для первого образа нужно сканирование разделов, второй останется целым. Проверь обе привязки.',linkFiles+' && sudo losetup -a','У `losetup` есть флаг `-P`. Сначала устройство, затем путь к файлу. Сверь список через `-a`.',(s,p)=>s.checked&&['links','editor'].includes(p),{checkNext:true,example:linksExample}),
      goal('Диск для копий','Открой в fdisk первый проверенный образ. До записи таблица останется в памяти. Второй образ оставь для LVM.','sudo fdisk /dev/loop10','Назови устройство, связанное с disk1.img.',s=>s.edit),
      goal('Проверь план','Подготовь один раздел GPT на весь образ. Номер и границы уже предложены. `Enter` принимает значение fdisk. В конце запроси просмотр без записи.','g|n|1|Enter|Enter|p','Вспомни `g`, затем `n`. Для просмотра перед записью нажимают `p`.',s=>s.review,{
        form:[['label','Таблица GPT · действие'],['new','Новый раздел · действие'],['number','Номер'],['first','Первый сектор'],['last','Последний сектор'],['print','Показать план · действие']],
        groups:[[0,'Таблица и раздел'],[2,'Весь доступный диапазон'],[5,'Проверка без записи']],values:['','','1','Enter','Enter','']}),
      alone('Сохрани границы','Сверь GPT в окне первого образа. Нужен один раздел от сектора 2048 до 407551 включительно. Перед записью можно повторить просмотр через p. При расхождении выйди без записи через q.','w','Если план совпадает, запись в fdisk обозначена первой буквой write.',(s,p)=>s.written&&['written','firstDisk','layout'].includes(p)),
      show('Дождись раздела','Дай системе обработать изменения и проверь дерево. Под loop10 должен появиться пустой loop10p1 типа part. Если его нет, форматирование запрещено.','sudo udevadm settle && '+ls+' /dev/loop10',[['udevadm settle','дождаться обработки очереди событий устройств'],['lsblk -o','показать выбранные столбцы'],['TYPE и FSTYPE','тип устройства и находящаяся на нём файловая система'],['/dev/loop10','дерево только первого образа']],(s,p)=>toolsReady(s)&&['firstDisk','layout','fs-layout'].includes(p)),
      goal('Отформатируй раздел','Создай ext4 на проверенном новом разделе. Буква p отделяет номер раздела от номера loop. Родитель с таблицей должен остаться нетронутым.','sudo mkfs.ext4 '+part,'Возьми путь с окончанием p1 из дерева.',(s,p)=>s.partFS&&['ext4','part-fs','uuid'].includes(p),{example:s=>s.partFS&&review('lsblk -f /dev/loop10','Раздел уже отформатирован. Проверь тип и UUID без повторной записи.')}),
      goal('Прямое подключение','Создай /mnt/storage1, подключи к ней раздел и запроси фактический источник этой папки.','sudo mkdir -p '+storage+' && sudo mount '+part+' '+storage+' && findmnt --mountpoint '+storage,'Создай каталог, затем подключи раздел. В `findmnt` запроси конкретную точку монтирования.',(s,p)=>s.partMount&&['part','part-fs','layout','fs-layout','firstDisk'].includes(p)),
      goal('Оставь метку','Запиши в новый test.txt на разделе строку `'+testData+'` и прочитай файл. По этой метке узнаем раздел после повторного подключения.',"echo '"+testData+"' | sudo tee "+testFile+' && cat '+testFile,'Передай строку через `echo` в `sudo tee`, затем отдельно прочитай файл.',(s,p)=>s.testFile&&p==='file'),
      goal('Идентификатор раздела','Получи UUID созданной ext4. Он понадобится для повторного подключения в этом сеансе.','sudo blkid '+part,'Укажи `blkid` путь к разделу, включая p1.',(s,p)=>p==='uuid'||p==='part-fs'),
      goal('Одна строка в таблице','Копия fstab сохранена. Добавь /mnt/storage1 по UUID со стандартными опциями и nofail, без dump, с проверкой после корня. Внутри полей ставь пробелы.',fstab(partUUID,storage),'Вставь `UUID=` со значением из blkid. Укажи тип и `defaults,nofail`, затем 0 и 2.',s=>!!s.entry,{form:fsOptions(part,partUUID)}),
      goal('Проверь перед отключением','Пока в папку идёт запись, раздел должен оставаться подключённым. Проверь таблицу и попроси systemd перечитать определения.','sudo findmnt --verify && sudo systemctl daemon-reload','Используй `--verify`, затем `daemon-reload`.',(s,p)=>s.partMount&&s.verified&&s.reload&&p==='reload',{more:'После проверки перечитай настройки systemd. Оставь раздел подключённым.'}),
      alone('Тест по UUID','Запись в папку остановлена. Отключи раздел, подключи только по папке и снова прочитай test.txt. Не перезапускай систему, файлы в /tmp и привязки могут исчезнуть.','sudo umount '+storage+' && sudo mount '+storage+' && cat '+testFile,'Для `umount` и `mount` укажи одну и ту же папку, без устройства. Затем прочитай метку.',(s,p)=>partOK(s)&&p==='file',{set:{quiet:true},more:'Проверь подключение по fstab и прочитай метку в test.txt.'}),
      alone('Фотографии на LVM','Используй второй пустой образ целиком для физического тома. Выведи список PV и проверь номер устройства.','sudo pvcreate /dev/loop11 && sudo pvs','Свободен только loop11. Утилиты LVM уже установлены.',(s,p)=>s.pvs.includes(1)&&p==='pvs'),
      alone('Группа для фотографий','Собери vg_storage из единственного нового PV и запроси свободный объём группы. Должно хватить для 100 МиБ.','sudo vgcreate vg_storage /dev/loop11 && sudo vgs','В `vgcreate` сначала укажи группу, затем PV. Проверь группы через `vgs`.',(s,p)=>s.vg&&p==='vgs'),
      alone('Выдели место','В vg_storage создай lv_data ровно на 100 МиБ. Сверь размер и имя в списке томов.','sudo lvcreate -n lv_data -L 100M vg_storage && sudo lvs','Имя задаётся через `-n`, размер через `-L`. Затем запроси список LV.',(s,p)=>s.lv===100&&p==='lvs'),
      alone('Новая ext4','Подготовь ext4 на новом пустом логическом томе. Устройство PV и раздел с копиями не затрагивай.','sudo mkfs.ext4 '+dataPath,'Путь строится из /dev, группы и логического тома.',(s,p)=>s.fs===100&&['ext4','fs-layout'].includes(p),{example:ext4Example}),
      alone('Подключи фотографии','Создай /mnt/lvm_data и подключи к ней полученный логический том.','sudo mkdir -p '+mountData+' && sudo mount '+dataPath+' '+mountData,'У `mount` сначала укажи путь тома, затем папку.',(s,p)=>s.mounted&&['mounted','layout','fs-layout','space'].includes(p),{checkNext:true,example:s=>s.mounted&&review(ls,'Том уже подключён. Проверь обе точки монтирования по дереву.')}),
      alone('Два разных источника','Покажи дерево устройств с типами и точками монтирования. Проследи путь к каждой папке. Одна использует раздел, другая логический том.',ls,'Вспомни `lsblk`. Смотри на TYPE и MOUNTPOINTS.',(s,p)=>partOK(s)&&s.mounted&&['layout','fs-layout'].includes(p)),
      alone('Доступно фотографу','Покажи доступное место в /mnt/lvm_data в удобных единицах. Сверь источник и столбец Avail. До проверки задания оставь том размером 100 МиБ.','df -h '+mountData,'Запроси `df` с флагом удобного формата и путём к папке, а не к устройству.',(s,p)=>partOK(s)&&s.mounted&&s.fs===100&&s.lv===100&&p==='space')
    ],
    end:['Обе папки проверены','На первом образе ext4 находится на разделе, на втором — внутри lv_data. UUID позволил заново подключить раздел в текущем сеансе. Свободные экстенты группы пригодятся для роста после проверки.']
  }
  return {22:raid,25:grow,46:compare}
}