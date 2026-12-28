// Text configuration only. Keep the deliberate mistakes in scratch copies.
const block=s=>'PLAINTEXT\n'+s+'\n📋'
const add=(turn,s)=>{turn.text+='\n\n'+block(s)}
const replace=(turn,s)=>{turn.text=turn.text.split('\n\n')[0];add(turn,s)}
export function logMount(t){
  const logs='/dev/sdb1 9.8G 45M 9.3G 1% /var/log/nginx'
  const root='/dev/sda1 20G 5.2G 14G 28% /'
  t[42].text=t[42].text.replace(/^\/dev\/vda1 .+$/m,root).replace(/^\/dev\/sdb1 .+$/m,logs)
  t[48].text=t[48].text.replace(/^UUID=0051-A52D .+\n/m,'').replace(/UUID=\S+ \/ /,'UUID=78b53665-cf10-478b-b34b-f52edb47836a / ')
  t[54].text=t[48].text+'\n/dev/sdb1 /var/log/nginx ext4 defaults 0 2'
  t[61].text=t[61].text.replace(/^\/dev\/sda1 .+$/m,root).replace(/^\/dev\/sdb1 .+$/m,logs)
  t[78].text='Вывод: '+logs
  const check='sudo findmnt --verify --tab-file '
  add(t[51],`sudo cp -a --backup=numbered /etc/fstab /etc/fstab.before-logs &&
sudo cp -a --backup=numbered /etc/fstab /etc/fstab.logs-check &&
echo "/dev/sdb1 /var/log/nginx ext4 defaults 0 2" | sudo tee -a /etc/fstab.logs-check &&
sudo findmnt --verify --tab-file /etc/fstab.logs-check`)
  replace(t[53],`sudo cp -a /etc/fstab.logs-check /etc/fstab &&
sudo systemctl daemon-reload &&
cat /etc/fstab`)
  add(t[62],`WORK=$(mktemp -d) && cp /etc/fstab "$WORK/fstab.36"`)
  for(const i of [64,68])add(t[i],'nano "$WORK/fstab.36"')
  for(const i of [66,70])add(t[i],check+'"$WORK/fstab.36"')
  add(t[72],check+'/etc/fstab')
}

export function rescueTranscript(t){
  const root='UUID=b4a2e266-34a8-48b4-9842-076933596162 / ext4 errors=remount-ro 0 1'
  const bad='00000000-0000-0000-0000-000000000000'
  t[20].text=t[20].text.replace(/^.*Timed out waiting for device.*\n/m,'').replaceAll('a1b2c3d4\\x2de5f6\\x2d7890\\x2dg1h2\\x2di3j4k5l6m7n8',bad.replaceAll('-','\\x2d'))
  t[23].text=t[23].text.replace(/^UUID=1234-ABCD .*$/m,root).replace(/^UUID=\S+ \/data/m,'UUID='+bad+' /data')
  for(const i of [39,69]){
    replace(t[i],'systemctl list-units --type=target --state=active')
    t[i+1].text='Вывод:\n…\nemergency.target loaded active active Emergency Mode\n…'
  }
  t[94].text=t[82].text.replace('deafults','defaults')
  t[111].text='Вывод:\nFilesystem Size Used Avail Use% Mounted on\n/dev/sda2 19G 4.5G 14G 25% /\n/dev/sda1 974M 139M 769M 16% /boot\n/dev/sdb1 9.8G 52M 9.3G 1% /data'

  const copy='WORK=$(mktemp -d) && cp /etc/fstab "$WORK/fstab.38"'
  const edit='nano "$WORK/fstab.38"'
  const check='findmnt --verify --tab-file "$WORK/fstab.38"'
  add(t[5],copy+' &&\n'+`printf '\\nUUID=00000000-0000-0000-0000-000000000000 %s ext4 defaults 0 2\\n' "$WORK" >> "$WORK/fstab.38"`)
  add(t[7],check)
  add(t[10],edit)
  add(t[11],check)
  add(t[87],copy+' &&\n'+edit)
  add(t[93],'cat "$WORK/fstab.38"\n'+check)
}

// The teaching disk has the same capacity and layout as disk-01.
// Sector boundaries match fdisk 2.39.3 on a 512-byte-sector 5 GiB image.
export function twoPartitions(t){
  const disk='Disk /dev/sdb: 5 GiB, 5368709120 bytes, 10485760 sectors'
  const system=`NAME    MAJ:MIN RM  SIZE RO TYPE MOUNTPOINT
sda       8:0    0   20G  0 disk
├─sda1    8:1    0  512M  0 part /boot/efi
└─sda2    8:2    0 19.5G  0 part /
sdb       8:16   0    5G  0 disk`
  t[10].text='Вывод:\n'+system
  t[13].text=t[13].text.replace(/^Disk \/dev\/sda:.+$/m,'Disk /dev/sda: 20 GiB, 21474836480 bytes, 41943040 sectors')
    .replace(/^Disk \/dev\/sdb:.+$/m,disk)
  t[50].text=t[50].text.replace('700 GiB','2 GiB')
  t[56].text=t[56].text.replace('295.3 GiB','3 GiB')
  t[60].text=t[60].text.replace(/^Disk \/dev\/sdb:.+$/m,disk)
    .replace(/Device +Start[^]+$/m,`Device       Start      End Sectors Size Type
/dev/sdb1     2048  4196351 4194304   2G Linux filesystem
/dev/sdb2  4196352 10483711 6287360   3G Linux filesystem`)
  t[64].text='Вывод:\n'+system+`
├─sdb1    8:17   0    2G  0 part
└─sdb2    8:18   0    3G  0 part`
  t[78].text=`Вывод:
mke2fs 1.47.0 (5-Feb-2023)
Creating filesystem with 785920 4k blocks and 196608 inodes
Filesystem UUID: b2c3d4e5-f6a7-8901-2345-67890abcdef1
Superblock backups stored on blocks:
    32768, 98304, 163840, 229376, 294912

Allocating group tables: done
Writing inode tables: done
Creating journal (16384 blocks): done
Writing superblocks and filesystem accounting information: done`
}

export function checkVolume(t){
  t[22].text=t[22].text.replaceAll('100G','10G')
  t[52].text=t[52].text.replace('(12345)','(134217728)').replace('15/65536 files (6.7% non-contiguous), 15000/262144 blocks','15/655360 files (6.7% non-contiguous), 66760/2621440 blocks')
  t[58].text=t[58].text.replace('11/65536 files, 15300/262144 blocks','15/655360 files, 66760/2621440 blocks')
}

export function mirror(t){
  const array='1ab2c3d4:e5f6a7b8:c9d0e1f2:a3b4c5d6'
  const sampleIndex='1047552 (1023.00 MiB 1072.70 MB)'
  const header=t[34].text.split('Update Time')[0]
    .replaceAll(sampleIndex,'2095104 (2046.00 MiB 2145.39 MB)')
  t[3].text=t[3].text.replace('g7h8-i9j0-k1l2m3n4o5p6','4718-8910-91a2d3a48516')
  t[34].text=header+`State : active, resyncing
Active Devices : 2
Working Devices : 2
Failed Devices : 0
Spare Devices : 0
Resync Status : 15% complete
Name : DAYMAYR:0
UUID : `+array+`

Number Major Minor RaidDevice State
0 8 16 0 active sync /dev/sdb
1 8 32 1 active sync /dev/sdc`
  t[37].text=t[37].text.replace('1047552 blocks','2095104 blocks').replace(/resync = .+$/m,'resync = 16.2% (340784/2095104) finish=1.7min speed=17039K/sec')
  t[42].text='Вывод: mke2fs 1.47.0 (5-Feb-2023)'
  t[44].text=`Вывод:
Creating filesystem with 523776 4k blocks and 131072 inodes
Filesystem UUID: a1b2c3d4-e5f6-a7b8-c9d0-e1f2a3b4c5d6
Superblock backups stored on blocks:
    32768, 98304, 163840, 229376, 294912

Allocating group tables: done
Writing inode tables: done
Creating journal (8192 blocks): done
Writing superblocks and filesystem accounting information: done`
  t[58].text=t[58].text.replaceAll('1.9G     0%', '1.8G     1%')
  t[73].text=t[78].text='Вывод:\nFilesystem Size Used Avail Use% Mounted on\n/dev/md0 2.0G 24K 1.8G 1% /srv/logs'
  t[92].text=t[92].text.replace('1047552 blocks','2095104 blocks')
  const after=header.replace('Total Devices : 2','Total Devices : 1')+`State : clean, degraded
Active Devices : 1
Working Devices : 1
Failed Devices : 0
Spare Devices : 0
Name : DAYMAYR:0
UUID : `+array+`

Number Major Minor RaidDevice State
- 0 0 0 removed
1 8 32 1 active sync /dev/sdc`
  t[100].text=t[104].text=after
  t[106].text=t[95].text
  add(t[107],'sudo mdadm --detail /dev/md0')
  t[110].text=`Вывод:
Personalities : [raid1]
md0 : active raid1 sdc[1]
      2095104 blocks super 1.2 [2/1] [_U]`
}
