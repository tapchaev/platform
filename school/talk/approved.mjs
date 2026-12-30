import {monitoring,photoMonitoring} from './monitor-examples.mjs'
import {changes} from '../recall.mjs'
import {logMount,rescueTranscript,twoPartitions,checkVolume,mirror} from './storage-examples.mjs'
import {priorities,orderPriority} from './process-examples.mjs'
import {shopBackup} from './shop-backup.mjs'
// Approved changes to the technical examples, kept separate from the scripts.
// These are the export IDs.
export function alignExamples(id,lesson){
  const turns=lesson.dialogue
  if(id===14)monitoring(turns)
  if(id===15)photoMonitoring(turns)
  if(id===32)twoPartitions(turns)
  if(id===33)checkVolume(turns)
  if(id===34)logMount(turns)
  if(id===13)rescueTranscript(turns)
  if(id===22)mirror(turns)
  if(id===21)shopBackup(turns)
  if(id===18)priorities(turns)
  if(id===19)orderPriority(turns)
  // Lesson 15 speaks about services, so the learner sees what a service file is made of.
  if(id===12)turns[14].text+='\n\nСам файл службы тоже обычный текст. Вот главное из файла Nginx.\n\n```\n[Unit]\nAfter=network-online.target\n\n[Service]\nExecStart=/usr/sbin/nginx -g "daemon on; master_process on;"\n\n[Install]\nWantedBy=multi-user.target\n```\n\n`After` говорит, чего дождаться, `ExecStart` — что запустить, `WantedBy` — в чью папку положить ссылку при включении автозапуска. Целиком файл покажет `systemctl cat nginx`.'
  if(id===41)turns[83].text=turns[83].text.replace('\n\nexit\n\n','\n\nPLAINTEXT\nexit\n📋\n\n')
  if(id===29){
    for(const t of turns){
      t.text=t.text.replaceAll('/var/www/new-project/deploy.sh','/var/www/new-project/tools/deploy.sh')
        .replaceAll('index.html','index.php')
    }
    // ls of the project root shows the tools directory, not its contents.
    for(const i of [43,55,65]){
      const lines=turns[i].text.split('\n')
      const dir=lines.find(line=>line.endsWith(' uploads'))
      const script=lines.findIndex(line=>line.endsWith(' deploy.sh'))
      if(!dir||script<0)throw Error('Re-read listing '+i)
      lines.splice(script,1)
      lines.splice(lines.indexOf(dir),0,dir.replace(/uploads$/,'tools'))
      turns[i].text=lines.join('\n')
    }
  }
  if(id===31){
    for(const i of [74,80,109,113,159,168]){
      turns[i].text=turns[i].text.replace(/^su - (leila|said)$/m,'sudo -iu $1')
    }
    for(const i of [95,97]){
      turns[i].text=turns[i].text.replace(/^su - (leila|said) -c "([^"]+)"$/m,'sudo -u $1 $2')
    }
    turns[68].text=turns[68].text.replace('chmod g+s /srv/project_alpha','chmod 2770 /srv/project_alpha')
    for(const i of [71,173])turns[i].text=turns[i].text.replace('drwxr-sr-x','drwxrws---')
    turns[85].text=turns[85].text.replace('drwxr-sr-x','drwxr-s---')
    turns[160].text='Вывод: cat: /var/log/deploy.log: Permission denied'
    turns[179].text=turns[179].text.replace('-rwxr-sr-x','-rwxr-xr-x')
  }
  if(id===43)turns[73].text=`Вывод:
.
├── design
│   ├── assets
│   └── mockups
├── reports
└── texts
    └── readme.txt

6 directories, 1 file`
  if(id===26){
    for(const i of [59,63,91])turns[i].text=turns[i].text.replace('apt show mc','apt list --installed mc')
    turns[92].text='Вывод: Listing... Done'
  }
  if(id===12){
    for(const i of [76,81]){
      turns[i].text=turns[i].text.replace('используется ~40% от общего объема, имеется большой запас','занято 237 MiB из 1,9 GiB, доступно 1,5 GiB')
        .replace('занято менее 30%, достаточно свободного места','занято 22%, доступно 19G')
    }
  }
  if(id===17){
    for(const i of [8,13,27,40,57,63,68]){
      turns[i].text=turns[i].text.replace(/^(wc|grep|mkdir|mv|tar|rm) /m,'sudo $1 ')
    }
  }
  if(id===24){
    const t=turns[5]
    t.text=t.text.replaceAll('supergadgets.com','daymayr.test')
      .replace('Safari/537.36"192.168.1.1','Safari/537.36"\n192.168.1.1')
    const rows=t.text.split('access.log\n')[1].split('\nEOF')[0].split('\n')
    if(rows.length!==12)throw Error('Re-read the sample access log')
    for(const [i,n] of [[6,10],[77,5]]){
      const label=turns[i].text.split('\n')[0]
      turns[i].text=[label,...rows.slice(0,n)].join('\n')
    }
  }
  if(id===23){
    turns[62].text=turns[62].text.replace('serial 2024052101','serial 1')
    turns[90].text=turns[90].text.replace('serial 2024052302','serial 1')
    turns[98].text=turns[102].text.replace('git.office.local','portal.office.local').replace('10.0.1.21','10.0.1.20')
  }
  if(id===45){
    for(const i of [84,90,110])turns[i].text=turns[i].text.replace('\nls -l /home/dev_khalim/', '\nsudo ls -l /home/dev_khalim/')
    turns[86].text=turns[86].text.replace('dev_khalim:dev_khalim','dev_khalim:developers')
    for(const i of [91,111])turns[i].text=turns[i].text.replace('dev_khalim dev_khalim','dev_khalim developers')
  }
  if(id===7){
    turns[3].text=turns[3].text.replace('Выполнил. Вывод:','Вот заявка от DAYMAYR.')
      .replace('- Скрыть от остальных пользователей.','- В списке видят все, войти могут только дизайнеры.')
      .replace('- Полный доступ и видимость: только пользователь accountant.','- Папка скрыта из общего списка. Полный доступ только у accountant.')
    turns[30].text+='\nsudo usermod -aG users manager'
    turns[47].text=turns[47].text.replace('drwxrwx--- 2 accountant','drwx------ 2 accountant')
    const publicOnly=text=>text.replace(/read only = no(?=\n *guest ok = yes\n *write list = manager)/g,'read only = yes')
    turns[65].text=publicOnly(turns[65].text)
    lesson.brief=publicOnly(lesson.brief)
    turns[121].text=turns[121].text.replace('\nsmbclient ', '\nPLAINTEXT\nexit\n📋\n\nТеперь попробуй открыть ту же шару под `manager` из обычного терминала.\n\nsmbclient ')
  }
  if(id===5){
    const sample=i=>turns[i].text.split('\n\n').at(-1)
    turns[74].text+=' || exit 1'
    lesson.brief=lesson.brief.replace('tar -czf "$BACKUP_DIR/home_backup_$DATE.tar.gz" /home\n',
      'tar -czf "$BACKUP_DIR/home_backup_$DATE.tar.gz" /home || exit 1\n')
    const guard=turns[40].text.match(/#!\/bin\/bash\n[^]*?\nfi\b/)[0]
    const script=[guard,sample(67),sample(95),sample(99),
      [sample(69),sample(71),sample(108)].join('\n'),
      'tar -czvf "$DEST_FILE" "$SOURCE_DIR" || exit 1\n'+sample(113)].join('\n\n')
    for(const i of [122,142])turns[i].text='Вывод:\n\nBASH\n'+script+'\n📋'
    const dir='/home/user/daymayr_backups/'
    const list=["tar: Removing leading `/' from member names",dir+'projects/',dir+'projects/style.css',dir+'projects/index.html'].join('\n')
    for(const i of [60,80,102])turns[i].text='Вывод:\n'+list
    turns[132].text='Вывод:\n'+list+'\nБэкап успешно создан: '+dir+'backups/backup_2023-10-27.tar.gz'
    for(const i of [43,136]){
      const path=i===43?'/home/user/backup.sh':'./backup.sh'
      turns[i].text='Вывод:\nОшибка: Неверное количество аргументов.\nИспользование: '+path+' <source_directory> <destination_directory>'
    }
    turns[138].text="Ошибка: Исходная директория '/var/www/non-existent-site' не найдена!"
    turns[86].text=turns[86].text.replace('Вывод: tar:',"Вывод:\ntar: Removing leading `/' from member names\ntar:").replace(/errors\.$/,'errors')
  }
  if(id===10){
    const projects='/var/www/artfactor-site/projects'
    turns[13].text=turns[13].text.replace('rm -rf '+projects,'sudo mv '+projects+' '+projects+'.saved')
    // A fresh Ubuntu server has no unzip, so the archive needs it first.
    const unpack='sudo wget -O /var/www/artfactor-site/artfactor-site.zip'
    if(!turns[11].text.includes(unpack))throw Error('Missing archive command in lesson 10')
    turns[11].text=turns[11].text.replace('Подготовим папку, скачаем','Подготовим папку, поставим распаковщик `unzip`, скачаем').replace(unpack,'sudo apt install unzip\n\n\n'+unpack)
    turns[12].text=`Выполнил. Вывод:
total 36
-rw-r--r-- 1 root root 218 Nov 13 2025 README.md
-rw-r--r-- 1 root root 4209 Nov 13 10:06 artfactor-site.zip
-rw-r--r-- 1 root root 1075 Nov 13 2025 artfactor_request.txt
-rw-r--r-- 1 root root 130 Nov 13 2025 config.json
drwxr-xr-x 2 root root 4096 Nov 13 10:07 css
-rw-r--r-- 1 root root 691 Nov 13 2025 index.html
drwxr-xr-x 4 root root 4096 Nov 13 10:07 projects
-rw-r--r-- 1 root root 234 Nov 13 2025 script.js`
    turns[16].text=turns[12].text.replace(/ projects$/m,' projects.saved')
    turns[18].text=turns[18].text.replace('mkdir '+projects,'sudo mv '+projects+'.saved '+projects)
    turns[23].text=turns[12].text+'\n68K /var/www/artfactor-site/'
    for(const i of [123,127])turns[i].text=turns[i].text.replace('user user','student student')
    turns[129].text=turns[129].text.replace(/tar: \/var\/www\/artfactor-site:[^\n]+\n/,'')
    turns[136].text=turns[136].text.replace('sudo mv ./backup.sh','sudo install -o root -g root -m 755 ./backup.sh')
    turns[138].text=turns[138].text.replace('sudo nano /etc/sudoers.d/','sudo visudo -f /etc/sudoers.d/')
    turns[140].text=turns[140].text.replace('ALL ALL=(root) NOPASSWD: /usr/local/bin/artfactor-backup',
      'PLAINTEXT\nstudent ALL=(root) NOPASSWD: /usr/local/bin/artfactor-backup ""\n📋\n')
    turns[148].text='Вывод: no crontab for student'
    turns[151].text=turns[151].text.replace(/^\d+ 3 +\/usr\/bin\/sudo (.*)$/m,'PLAINTEXT\n0 3 * * * /usr/bin/sudo $1\n📋')
  }
  if(id===44){
    for(const t of turns)t.text=t.text.replace(/(?:~|\/home\/(?:developer|user|student|ВАШ_ПОЛЬЗОВАТЕЛЬ))\/webapp/g,'/srv/webapp')
    for(const i of [21,23,29,88,92,95,98,101,104]){
      turns[i].text=turns[i].text.replace(/^(mkdir|touch|ls|find) /m,'sudo $1 ')
    }
    turns[26].text=turns[26].text.replace(/^webapp/gm,'/srv/webapp').replace('/srv/webapp/:','/srv/webapp:')
    turns[37].text=turns[37].text.replace('ls -l ~','ls -l /srv')
    for(const i of [38,63,68,71])turns[i].text=turns[i].text.replace('student student','root root').replace('developer student','developer root')
    turns[118].text='Вывод:\ntotal 0\n-rw-r--r-- 1 developer webteam 0 Mar 05 15:10 app.js'
  }
  if(id===38){
    turns[61].text=turns[61].text.replace('Выполнил. Вот вывод:', 'Вот вывод первого запуска:')
    turns[85].text='Вывод: '+turns[61].text.match(/Filesystem UUID: (\S+)/)[1]
    turns[79].text=turns[15].text.replace('Выполнил. Вывод:','Вывод:')+'\n└─sdb1 8:17 0 100G 0 part /var/log_storage'
  }
  if(id===25){
    turns[26].text=turns[26].text.replace(/^vgcreate .+$/m,'vgs')
    turns[27].text=turns[29].text=turns[23].text
    turns[33].text=turns[33].text.replaceAll('<30.00 GiB','29.99 GiB')
    turns[36].text=turns[36].text.replace(/^lvcreate .+$/m,'lvs')
    turns[37].text=turns[39].text
    turns[51].text=turns[51].text.replace('../dm-2','../dm-0').replace('../dm-3','../dm-1')
    turns[76].text=turns[76].text.replace('/dev/sda1 ','/dev/sda2 ')
    turns[95].text=turns[76].text
    turns[98].text=turns[98].text.replace(/^└─sda1.*$/m,'├─sda1                      8:1    0    1M  0 part\n└─sda2                      8:2    0   20G  0 part /')
    turns[104].text=turns[104].text.replace('<29.99g <9.99g','29.99g 9.99g')
  }
  if(id===46)turns[11].text=turns[11].text.replace(/^x:1000:/,'student:x:1000:')
  if(id===27)turns[61].text=turns[61].text.replace('purge -y exim4*',"purge -y 'exim4*'")
  if(id===39){
    turns[149].text+='\n\nPLAINTEXT\nsudo mount /dev/sr1 /mnt && sudo bash /mnt/setup.sh\n📋'
    turns[156].text='Вывод: student'
    turns[180].text='Вывод:\n'+changes[id].output
  }
  if(id===16){
    for(const i of [160,209,220,228,237,245])turns[i].text=turns[i].text.replace(/^ssh (?:logitrack|user)@/m,'ssh student@')
    turns[153].text=turns[153].text.replace('scope global dynamic ens18','scope global ens18').replace('valid_lft 86313sec preferred_lft 86313sec','valid_lft forever preferred_lft forever')
    turns[89].text+=`\n\nPLAINTEXT
auto vmbr1
iface vmbr1 inet static
    address 10.10.10.1/24
    bridge-ports none
    bridge-stp off
    bridge-fd 0
    post-up iptables -t nat -A POSTROUTING -s '10.10.10.0/24' -o vmbr0 -j MASQUERADE
    post-down iptables -t nat -D POSTROUTING -s '10.10.10.0/24' -o vmbr0 -j MASQUERADE
📋`
    turns[287].text+=`\n\nPLAINTEXT
saad_store · Виртуальные машины
Панель Proxmox VE    https://[IP_ВАШЕГО_СЕРВЕРА]:8006/
Вход в панель        saad_store_client@pve
Пул                  saad_store_VMs

Из внутренней сети
app-server           ssh student@10.10.10.2
db-server            ssh student@10.10.10.3
📋`
  }
  if(id===49){
    const text=turns[3].text
    const task=text.slice(text.indexOf('\necho ')+1).replace(/^echo /,"printf '%b\\n' ")
    turns[3].text=text.split('\necho ')[0]+'\nPLAINTEXT\n'+task+'\n📋'
    turns[6].text='Вывод:\n'+task.split('"')[1].replaceAll('\\n','\n')
    turns[37].text=turns[37].text.replace(/^echo "[a-z]+:.*" \| sudo chpasswd$/gm,
      line=>'sudo passwd '+line.split('"')[1].split(':')[0])
    turns[30].text='Вывод: uid=1001(leila) gid=1002(leila) groups=1002(leila),1001(webdev)'
    turns[32].text='Вывод: uid=1002(said) gid=1003(said) groups=1003(said),1001(webdev)'
    turns[40].text='Вывод: uid=1003(carol) gid=1004(carol) groups=1004(carol)'
    turns[105].text=turns[105].text.replace('\ncd /var/www/project_alpha','\nls -1 /var/www/project_alpha\ncd /var/www/project_alpha')
  }

  if(id===35){
    // Interactive Bash expands ! even in double quotes.
    const script='#!/bin/bash\necho Backup completed successfully'
    lesson.brief=lesson.brief.replaceAll('echo -e "' + script + '"', "echo -e '" + script + "'")
  }
}
