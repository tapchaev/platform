// The main commands of lessons 5–49 are typed by the learner, the rest stay a
// conversation. [turn, first words]: a moved dialogue fails the build here.
// The FreePBX lesson (9) happens in the browser panel and has nothing to type.
export const typed={
  11:[[9,'ls -a'],[17,'mkdir projects'],[23,'cd projects'],[35,'mkdir src docs'],[55,'touch .env_vars'],[59,'ls -a']],
  35:[[23,'ln -s'],[27,'ls -l'],[53,'ln config.json'],[59,'rm config.json'],[70,'ls -li']],
  36:[[19,'which apache2'],[29,'find /etc'],[32,'grep -r'],[65,'tail /var/log'],[93,'php -v']],
  28:[[2,'whoami'],[29,'ls -la /root'],[34,'usermod -aG sudo'],[37,'groups intern'],[61,'sudo ls -la']],
  41:[[13,'id'],[45,'groupadd developers'],[55,'usermod -aG developers'],[63,'groups aslan.a'],[75,'usermod -L']],
  29:[[14,'ls -l /var/www'],[34,'sudo chown khalim:developers'],[72,'sudo usermod -aG'],[84,'sudo chmod g+s'],[105,'sudo chmod 640']],
  31:[[6,'umask'],[14,'ls -ld'],[62,'sudo chown :developers'],[68,'sudo chmod 2770'],[105,'sudo chmod +t'],[107,'ls -ld']],
  43:[[6,'id dev_boris'],[14,'sudo chown'],[24,'sudo chmod 770'],[30,'sudo -u design_vera'],[44,'sudo chmod g+s']],
  26:[[15,'sudo apt update'],[22,'apt show nginx'],[26,'sudo apt install'],[30,'curl'],[61,'sudo apt purge']],
  27:[[17,'apt show'],[24,'sudo apt install'],[28,'curl'],[57,'apt list'],[65,'dpkg -l']],
  12:[[2,'systemctl status'],[16,'systemctl is-enabled'],[20,'sudo systemctl enable'],[51,'free -h'],[56,'df -h']],
  20:[[13,'ls -l'],[15,'grep -n'],[38,'sudo nginx -t'],[42,'sudo systemctl restart'],[47,'curl']],
  17:[[2,'cd /var/log'],[8,'sudo wc -l'],[13,'sudo grep'],[57,'sudo tar -czvf'],[63,'sudo tar -tvf']],
  24:[[16,'grep'],[19,'grep'],[50,'grep "EvilBot"'],[58,'grep "EvilBot"'],[89,'grep -E']],
  42:[[8,'tail -n 5'],[12,'grep "ERROR"'],[14,'grep "ERROR"'],[30,'grep "12:00"'],[34,'find .']],
  23:[[2,'ping'],[21,'sudo systemctl status'],[59,'sudo named-checkconf'],[63,'sudo systemctl reload'],[97,'nslookup']],
  6:[[17,'sudo apt update'],[25,'sudo apt install'],[33,'sudo ufw status'],[57,'sudo nginx -t'],[59,'sudo systemctl restart'],[128,'sudo chown -R']],
  45:[[8,'ip -4 addr'],[16,'ip route'],[24,'ping -c 3'],[32,'ping -c 1'],[46,'curl -I'],[50,'sudo ss']],
  37:[[20,'groups admin_user'],[36,'sudo usermod -aG'],[59,'sudo chown'],[67,'sudo chmod 2775'],[91,'sudo ufw status']],
  48:[[12,'ssh-keygen'],[20,'sudo ufw allow'],[34,'ssh -i'],[46,'sudo ufw --force']],
  7:[[28,'sudo groupadd'],[37,'sudo chown'],[39,'sudo chmod 770'],[101,'sudo systemctl restart'],[105,'smbclient -L']],
  5:[[14,'touch'],[22,'chmod +x'],[50,'date'],[61,'tar -czvf'],[81,'ls -l']],
  10:[[28,'echo $SITE_DIR'],[62,'tar -czf'],[75,'date +%F'],[124,'chmod +x'],[128,'./backup.sh'],[147,'crontab -l']],
  21:[[18,'du -sh'],[24,'crontab -l'],[52,'chmod +x'],[76,'bash /root/backup.sh'],[78,'ls -l']],
  47:[[4,'df -h /'],[34,'bash -n']],
  18:[[11,'ps -eo'],[30,'sudo renice'],[34,'ps -o']],
  19:[[27,'ps aux'],[47,'sudo renice'],[65,'ps -o'],[78,'sudo crontab -l']],
  40:[[2,'./data-processor'],[10,'ldd'],[40,'ls -l'],[52,'sudo ldconfig'],[55,'ldconfig -p']],
  44:[[2,'ps aux'],[12,'ps -o'],[14,'kill 2140'],[18,'systemctl status'],[46,'grep "Server Check"']],
  38:[[2,'sudo apt update'],[10,'dpkg -S'],[16,'sudo ss'],[22,'sudo systemctl disable'],[32,'sudo apt purge']],
  32:[[9,'lsblk'],[23,'sudo fdisk'],[71,'sudo mkfs.ext4'],[81,'sudo blkid'],[84,'lsblk -f']],
  34:[[19,'lsblk'],[29,'sudo mkdir -p'],[35,'sudo mount'],[41,'df -h'],[58,'sudo mount -a']],
  33:[[8,'systemctl get-default'],[21,'lsblk'],[42,'fsck'],[73,'df -h']],
  13:[[19,'journalctl -xb'],[22,'cat /etc/fstab'],[31,'systemctl list-dependencies'],[110,'df -h']],
  22:[[2,'lsblk -f'],[33,'sudo mdadm --detail'],[36,'cat /proc/mdstat'],[54,'sudo mount'],[88,'sudo mdadm --manage']],
  25:[[8,'pvcreate'],[16,'pvs'],[34,'lvcreate'],[70,'sudo mount'],[107,'lvs']],
  46:[[6,'lsblk'],[16,'sudo mkfs.ext4'],[24,'sudo blkid'],[34,'sudo vgcreate'],[40,'sudo lvextend']],
  39:[[155,'whoami'],[161,'sudo apt update'],[165,'sudo apt install'],[179,'df -h']],
  16:[[152,'ip a'],[154,'ping -c 3'],[160,'ssh student'],[223,'ping -c 4']],
  8:[[8,'which asterisk'],[19,'sudo systemctl enable'],[28,'sudo head'],[53,'sudo systemctl restart'],[90,'sudo systemctl status']],
  30:[[20,'nslookup'],[44,'sudo ss']],
  14:[[19,'sudo apt install'],[75,'systemctl restart'],[77,'systemctl enable'],[79,'systemctl status']],
  15:[[20,'ps aux'],[22,'ls /var/photostock'],[24,'tail']],
  49:[[10,'grep -n'],[28,'sudo chown'],[42,'curl -I'],[48,'systemctl is-enabled']]
}
const mark=/^(?:bash|BASH|PLAINTEXT|📋|)$/
// The commands stand at the end of the message, fenced or on lines of their own.
export function commandsOf(text){
  const fence=text.match(/```\n([\s\S]*?)\n```/)
  if(fence)return fence[1].split('\n')
  const lines=text.trimEnd().split('\n'),found=[]
  while(lines.length&&(mark.test(lines.at(-1))||!/[А-Яа-яЁё]/.test(lines.at(-1)))){
    const line=lines.pop()
    if(!mark.test(line))found.unshift(line)
  }
  return found
}
export function askToType(id,lesson){
  for(const [i,start] of typed[id]||[]){
    const turn=lesson.dialogue[i],commands=turn?.role==='teacher'?commandsOf(turn.text):[]
    if(turn?.gap||lesson.dialogue[i+1]?.role!=='student'||!commands[0]?.startsWith(start)||commands.length>3)
      throw Error('Re-read the typed command '+id+'/'+i+': '+commands[0])
    turn.type=commands
  }
}
