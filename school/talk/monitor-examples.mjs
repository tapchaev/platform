// Manual Zabbix 7.0 LTS walkthrough. Keep the two VirtualBox assignments independent.
const repo='https://repo.zabbix.com/zabbix/7.0/ubuntu-arm64/pool/main/z/zabbix-release/zabbix-release_7.0-5%2Bubuntu24.04_all.deb'
const download=`wget -O zabbix-release.deb ${repo}
echo "0bda33ecb9ceb47afe0da42097ad257f1f3a318ae5956a10ad3436a8558e4285  zabbix-release.deb" | sha256sum -c -`
const connect='sudo mysql -u root'
const install='dpkg -i zabbix-release.deb'
const keys=['net.tcp.service[tcp,,80]','proc.num[mariadbd]','vfs.fs.size[/,pfree]','system.cpu.load[percpu,avg1]']
const [http,db,disk,load]=keys.map(k=>'/daymayr Webserver/'+k)
const expression=[`last(${http})=0`,`last(${db})=0`,`last(${disk})<20`,`min(${load},5m)>2`]
const block=text=>'\n\nPLAINTEXT\n'+text+'\n📋'
export function monitoring(t){
  const show=(index,text)=>{t[index].text+=block(text)}
  show(21,'sudo mysql_secure_installation')
  show(28,download)
  t[28].text+='\n\nЕсли видишь `OK`, установи пакет.'+block('sudo '+install)
  show(31,'sudo apt install zabbix-server-mysql zabbix-frontend-php zabbix-apache-conf zabbix-sql-scripts zabbix-agent -y')
  show(35,`CREATE DATABASE zabbix CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER 'zabbix'@'localhost' IDENTIFIED BY 'СВОЙ_ПАРОЛЬ_БД';
GRANT ALL PRIVILEGES ON zabbix.* TO 'zabbix'@'localhost';
SET GLOBAL log_bin_trust_function_creators = 1;
quit;`)
  show(37,'zcat /usr/share/zabbix-sql-scripts/mysql/server.sql.gz | mysql --default-character-set=utf8mb4 -uzabbix -p zabbix')
  show(39,connect)
  show(39,'SET GLOBAL log_bin_trust_function_creators = 0;\nquit;')
  show(41,'sudo nano /etc/zabbix/zabbix_server.conf')
  show(43,`sudo systemctl restart zabbix-server zabbix-agent apache2
sudo systemctl enable zabbix-server zabbix-agent apache2
sudo systemctl status zabbix-server`)
  show(63,download)
  show(65,install)
  show(69,'apt install zabbix-agent')
  show(73,'Server=192.168.10.5\nServerActive=192.168.10.5\nHostname=daymayr Webserver')
  for(const [i,index] of [117,148,183,210].entries())show(index,keys[i])
  for(const [i,index] of [139,175,202,236].entries())show(index,expression[i])
  show(288,`last(${disk})<99`)
  show(290,expression[2])
  show(294,`min(${load},5m)>-1`)
  show(298,expression[3])
}

export function photoMonitoring(t){
  const script='https://github.com/nik-kit-a-11-11f/yodo/blob/c787d91ab002936b1acf50b5bc9d15e519d8ce08/Zabbix/image_processor.py'
  t[2].text+='\n\n'+script+'\n↗'
  t[21].text=t[21].text.replace(/^root .*python image_processor\.py$/m,
    'zabbix      32  0.0  0.1  14388  8360 ?        S    14:26   0:00 /usr/bin/python3 /usr/local/bin/image_processor.py')
  const process=String.raw`proc.num[python3,,,image_processor\.py]`
  const queue='photostock.queue.size'
  const log='log[/var/log/photostock_errors.log,CRITICAL]'
  t[42].text+=block(process)
  t[62].text=`Получилось вот так. Правильно?\n\nlast(/daymayr Worker/${process})=0`
  t[105].text+=block(`last(/daymayr Worker/${queue})>100`)
  t[114].text+=block(log)
  t[132].text+=block(`find(/daymayr Worker/${log},,"like","CRITICAL")=1`)
  const parameter=t[73].text.split('\n').find(l=>l.startsWith('UserParameter='))
  if(!parameter)throw Error('Missing photo queue parameter')
  t[179].text+=block(parameter)
    +'\n\nСохрани конфиг. В сеансе администратора перезапусти агента.'
    +block('systemctl restart zabbix-agent')
    +'\n\n**В панели Zabbix**\n\nОткрой `Data collection → Templates` и нажми `Import`. Выбери `zbx_export_templates.xml` и подтверди импорт. Привяжи `daymayr Worker` к хосту с обработчиком.'
}
