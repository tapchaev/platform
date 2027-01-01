// Only operational identifiers live here. The optional last column explicitly pairs
// checkers with two machines. Tests compare all fields with the original rubrics.
import {chapters,works} from '../../../school/path.mjs'
import {courseTitles} from '../../../school/lesson-titles.mjs'

const matrix=[
  [3,3,'linux-01','dirs dbdirs init dump copy logs'],
  [4,4,'linux-01','assets photos html copy moved'],
  [5,11,'linux-01','user dirs sites hidden'],
  [6,35,'linux-01','script soft data hard copy'],
  [7,36,'linux-01','owner ping nginx index logs'],
  [8,28,'linux-01','account password group policy'],
  [9,41,'linux-01','dev intern locked report'],
  [10,29,'web-01','base gallery private exec'],
  [11,31,'linux-01','team sgid mask message read'],
  [12,43,'linux-01','groups code design shared mask files'],
  [13,26,'debian-01','debian light tools removed report http'],
  [14,27,'web-01','package service syntax htop noexim http'],
  [15,12,'web-01','enabled active http report'],
  [16,20,'web-01','config port nginx page'],
  [17,17,'web-01','warnings archive clean'],
  [18,24,'linux-01','source pdf bots images'],
  [19,42,'linux-01','structure raw errors issues sort archive'],
  [20,23,'client-01 net-01','bind syntax zone ns portal game ptr1 ptr2','check20-client check20-server'],
  [21,6,'blog-01','services site post public'],
  [22,45,'client-01 net-01','route hosts download summary dns bind','check22-client-01 check22-net-01'],
  [23,37,'access-01 client-01','roles dir firewall ports ssh','check23-access-01 check23-client-01'],
  [24,48,'guard-01 client-01','admin sshd port firewall jail client','check24-guard-01 check24-client-01'],
  [25,7,'client-01 net-01','smbd public design contracts tool guest credentials rw1 rw2 rw3 denied','check25-client check25-server'],
  [26,5,'linux-01','script args source archive'],
  [27,10,'linux-01','site script archive'],
  [28,21,'mysql-01','mysql script files dump age restore'],
  [29,47,'linux-01','script options report stats'],
  [30,18,'linux-01','scripts report clean'],
  [31,19,'linux-01','running io nice'],
  [32,40,'linux-01','binary libs config cache'],
  [33,44,'linux-01','ssh unit cron log'],
  [34,38,'debian-01','packages nginx mc upgrade export'],
  [35,32,'disk-01','gpt parts first second ext'],
  [36,34,'disk-01','mount type persist auto'],
  [37,33,'rescue-01','clean mounted data boot'],
  [38,13,'rescue-01','sample fstab mounted data'],
  [39,22,'raid-01','raid sync mounted config auto'],
  [40,25,'volume-01','pv lv mounted expanded'],
  [41,46,'volume-01','part file persist lv mounted'],
  [42,39,'install-01','debian boot home var swap root tools'],
  [43,16,'app-server db-server','link nano data pages archive reverse key','check43-app-server check43-db-server'],
  [44,8,'voice-01','service transport rtp pjsip dial phones'],
  [45,9,'pbx-01','debian pbx numbers ivr hours route off'],
  [46,30,'mail-01','script reports hostname tz sections final'],
  [47,14,'monitor-01 db-01','maria agent zabbix probe host template item fresh trigger','check47-monitor check47-db'],
  [48,15,'monitor-01 web-01','server queue template process limit error fresh folders agent parameter','check48-monitor-01 check48-web-01'],
  [49,49,'final-01','nginx maria php db redirect cert shop counter logs secret'],
]
const services={13:48012,14:48080,16:48080,21:48021,34:48012,42:48042,45:48045,47:48047,48:48047,49:48449}
const order=chapters.flatMap(c=>c.ids)
function entry([n,id,machines,criteria,scripts='check'+n]){
  const no=order.indexOf(id)+1,keys=criteria.split(' '),ids=machines.split(' '),probes=scripts.split(' ')
  if(no<3||!courseTitles[id]||works[n-1]!==id||ids.length!==probes.length||
      keys.length!==new Set(keys).size||keys.some(k=>!/^\w+$/.test(k))||
      probes.some(s=>!/^check[0-9]+(?:-[a-z0-9-]+)?$/.test(s)||Number(s.match(/\d+/)[0])!==n)){
    throw Error('Несогласованный номер работы '+n)
  }
  const port=services[n]
  return {n,id,no,title:courseTitles[id],ids,scripts:probes,
    checks:Object.fromEntries(keys.map((k,i)=>[k,'Пункт '+(i+1)])),
    ...([25,45,49].includes(n)?{manual:true}:{}),
    ...([37,38,45,47,48].includes(n)?{prepare:true}:{}),
    ...([15,36,38,39,49].includes(n)?{restartCheck:true}:{}),
    ...([17,22,29,43].includes(n)?{temporary:n===17?'При ротации журналов часть данных может измениться.':'После перезапуска временные файлы могут исчезнуть.'}:{}),
    ...(n===49?{projectIds:['final-01','net-01','pbx-01','monitor-01']}:{}),
    ...(port?{url:(n===49?'https':'http')+'://127.0.0.1:'+port+([47,48].includes(n)?'/zabbix/':'/')}:{})}
}
export const tasks=matrix.map(entry).sort((a,b)=>a.no-b.no)
if(tasks.length!==47||tasks.some((t,i)=>t.no!==i+3)||new Set(tasks.map(t=>t.n)).size!==47){
  throw Error('Нужны все работы с третьего урока до последнего')
}
export const groups=chapters.map(({title,ids})=>({title,ids:ids.filter(id=>order.indexOf(id)>1)}))
