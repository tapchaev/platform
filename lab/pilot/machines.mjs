// Fixed inventory. The first six entries retain their original UUID records, network and NAT ports.
function vm(id,num,title,extra={}){
 return {id,title,ram:2,size:20,os:'ubuntu',ip:'192.168.56.'+num,port:48100+num,disks:[],forward:[],...extra}
}
export const machines=[
 vm('linux-01',11,'Файлы, пользователи и Bash'),
 vm('web-01',10,'Nginx и журналы',{http:48080}),
 vm('net-01',53,'DNS и Samba'),vm('client-01',20,'Клиент'),
 vm('monitor-01',30,'Сервер Zabbix',{ram:3,http:48047}),vm('db-01',40,'MariaDB и агент'),
 vm('debian-01',12,'Пакеты Debian',{os:'debian',http:48012}),
 vm('blog-01',21,'WordPress',{http:48021}),
 vm('access-01',23,'Группы и UFW'),
 vm('guard-01',24,'SSH и Fail2ban',{forward:[[48224,2222]]}),
 vm('mysql-01',28,'Резервные копии MySQL'),
 vm('disk-01',35,'Разметка и монтирование',{disks:[5120]}),
 vm('rescue-01',37,'Восстановление ext4 и fstab'),
 vm('raid-01',39,'Дисковое зеркало',{disks:[2048,2048]}),
 vm('volume-01',41,'Логические тома'),
 vm('install-01',42,'Установка Debian',{os:'install',size:80,http:48042}),
 vm('app-server',62,'Приложение',{ip:'10.10.10.2'}),
 vm('db-server',63,'Вторая ВМ',{ip:'10.10.10.3'}),
 vm('voice-01',44,'Телефония Asterisk'),
 vm('pbx-01',45,'Стенд FreePBX',{ram:5,size:40,forward:[[48045,8045]]}),
 vm('mail-01',46,'Почта DAYMAYR',{ram:3}),
 vm('final-01',49,'Интернет-магазин',{http:48049,forward:[[48449,443]]})
]
export const byID=id=>machines.find(m=>m.id===id)

// The final project reuses the student's existing disks. Its workstation is
// the computer running the course, not the Linux client of lessons 20 and 25.
export const company=[
 {id:'final-01',role:'Магазин',checks:{nginx:'Nginx',php:'PHP-FPM',maria:'MariaDB'},url:'https://127.0.0.1:48449/',link:'Открыть магазин',
  guide:'Собери магазин по заданию 49. Внутри final-01 оставь daymayr.test на 127.0.0.1. Для остальных узлов адрес магазина — 192.168.56.49.'},
 {id:'net-01',role:'DNS, Samba и почта',checks:{dns:'DNS',smb:'Samba',mail:'Stalwart',webmail:'Roundcube'},url:'http://127.0.0.1:48446/',link:'Открыть почту',
  guide:'Проверь, что BIND и Samba из уроков 20 и 25 работают на этой ВМ. Добавь зону daymayr.test с адресом 192.168.56.49, а mail.daymayr.test направь на 192.168.56.53. На net-01 пройди установку Stalwart и Roundcube по уроку 46. Пропусти смену имени через hostnamectl. Оставь имя net-01 и порт 8846.'},
 {id:'pbx-01',role:'Телефония',checks:{pbx:'Asterisk и FreePBX',numbers:'Номера 201–203'},url:'http://127.0.0.1:48045/',link:'Открыть FreePBX',
  guide:'Используй станцию из урока 45. Дождись загрузки вложенной Debian. Проверь внутренние номера в FreePBX.'},
 {id:'monitor-01',role:'Мониторинг',checks:{zabbix:'Zabbix Server',panel:'Веб-интерфейс'},url:'http://127.0.0.1:48047/zabbix/',link:'Открыть Zabbix',
  guide:'Используй сервер Zabbix из уроков 47–48. Добавь узел final-01 с адресом 192.168.56.49. Проверь доступность магазина с сервера мониторинга.'}
]
