// Technical corrections to the exported dialogues, also when a new dialogue has
// moved them to the extra reading. The number of
// turns never changes: it is the learner's bookmark. Every phrase must be found
// exactly once, otherwise the build stops.
const uuid='7c9e6679-7425-40de-944b-e07fc1f90ae7'
export const corrections={
  36:[
    [24,'\n\nupdatedb',' Если команды в системе нет, поставь пакет `plocate`.\n\nsudo updatedb']
  ],
  41:[
    [42,'aslan.a:x:1001:1001','aslan.a:x:1002:1002'],[42,'leila.m:x:1002:1002','leila.m:x:1003:1003'],[42,'said.i:x:1003:1003','said.i:x:1004:1004'],
    [52,'interns:x:1006','interns:x:1007'],[52,'managers:x:1005','managers:x:1006'],[52,'developers:x:1004','developers:x:1005'],
    [82,'больше не получится.','больше не получится. А вот вход по ключу SSH эта метка не закрывает. Чтобы закрыть любой вход, учётке ставят прошедший срок: `usermod -e 1 ruslan.a`. Уже открытые сеансы завершает `loginctl terminate-user ruslan.a`.'],
    [104,'aslan.a:x:1001:1001','aslan.a:x:1002:1002'],[104,'leila.m:x:1002:1002','leila.m:x:1003:1003'],[104,'said.i:x:1003:1003','said.i:x:1004:1004']
  ],
  17:[[2,'Из istore пишут, что заказ то проходит, то отваливается на полпути.','Есть у нас ещё один клиент, интернет-магазин istore. Оттуда пишут, что заказ то проходит, то отваливается на полпути.']],
  29:[
    [43,' assets',' styles'],[65,' assets',' styles'],[55,' images',' styles'],
    [49,'У `775` первые','Каждая цифра складывается из трёх чисел: читать — 4, писать — 2, запускать или заходить — 1. Поэтому 7 = 4+2+1, а 5 = 4+1.\n\nУ `775` первые'],
    [91,'-rw-rw-r--','-rw-r--r--'],
    [92,'В этом примере с `-rw-rw-r--` Халим может менять содержимое.','Теперь Халим может прочитать загруженный файл как участник группы. Менять чужую загрузку ему не нужно, поэтому у группы только `r--`. Эти буквы у новых файлов задаёт `umask`, она ждёт в следующем уроке.']
  ],
  31:[
    // The request is a plain text file, asterisks only confuse a beginner.
    [2,'**ЗАЯВКА НА НАСТРОЙКУ СЕРВЕРА**','ЗАЯВКА НА НАСТРОЙКУ СЕРВЕРА'],[2,'**Проект:**','Проект:'],[2,'**Компания:**','Компания:'],[2,'**Требования:**','Требования:'],[2,'**Команда:**','Команда:'],[2,'**Безопасность совместной работы:**','Безопасность совместной работы:'],[2,'**Публичная папка для сборок:**','Публичная папка для сборок:'],[2,'**Доступ к логам:**','Доступ к логам:'],[2,'*свои собственные*','свои собственные'],
    [80,'а группу он получил от папки.','а группу он получил от папки. С маской `0027` коллеги файл читают, но не меняют. Если команда правит одни и те же файлы, ей ставят `0007`.']
  ],
  11:[
    [11,'В нашем примере кроме них пока ничего нет.','В нашем примере кроме них пока ничего нет.\n\nФлагов у команд много, и помнить их все не нужно. Короткую справку показывает `ls --help`, полную — `man ls`. Из неё выходят клавишей `q`. Так можно спросить почти любую команду.']
  ],
  26:[[32,'Слово `localhost` в адресе означает, что запрос пошёл на эту же машину.','Слово `localhost` в адресе означает, что запрос пошёл на эту же машину. Адрес приводит к серверу, а к нужной программе на нём ведёт порт — номер от 1 до 65535. Для сайтов договорились о порте 80, поэтому `curl` подставил его без подсказки.'],[78,'installed_packages.txt','installed_packages.txt  task.txt']],
  5:[
    [147,'Расписание — следующий отдельный шаг.','Расписание — следующий отдельный шаг. И запомни: наша копия лежит на том же диске, что и сами файлы. От опечатки она спасёт, от сломанного диска нет. В настоящей работе вторую копию держат на другой машине.']
  ],
  34:[
    [23,'a1b2c3d4-e5f6-7890-1234-567890abcdef',uuid],
    [24,'идентификатор файловой системы.','идентификатор файловой системы. Он не меняется, даже если диск получит другое имя.'],
    [51,'На этом стенде `/dev/sdb1` уже сверили.','Раздел записываем по `UUID` из вывода `lsblk -f`: имя `sdb1` после перезагрузки может достаться другому диску. У тебя будет своё значение.'],
    [51,'"/dev/sdb1 /var/log/nginx','"UUID='+uuid+' /var/log/nginx'],
    [54,'/dev/sdb1 /var/log/nginx','UUID='+uuid+' /var/log/nginx']
  ],
  22:[
    [67,'задаёт очередь проверки после корня.','задаёт очередь проверки после корня.\n\nСам массив тоже надо записать. Без этого после перезагрузки он может получить имя `/dev/md127`.\n\nPLAINTEXT\nsudo mdadm --detail --scan | sudo tee -a /etc/mdadm/mdadm.conf\nsudo update-initramfs -u\n📋']
  ]
}
// The recorded answers came from several machines. In one lesson it is one file and one link.
const link='1 user user 28 Jun 15 12:30 run -> /usr/local/bin/log_processor'
const config=(name,links)=>'-rw-r--r-- '+links+' user user 59 Jun 15 12:00 '+name
const answers={35:{
  28:'Вывод:\ntotal 4\n'+config('config.json',1)+'\nlrwxrwxrwx '+link,
  36:'Вывод: lrwxrwxrwx '+link,
  48:'Выполнил. Вывод:\ntotal 4\n'+config('config.json',1)+'\nlrwxrwxrwx '+link,
  56:'Вывод:\ntotal 8\n'+config('config.backup.json',2)+'\n'+config('config.json',2)+'\nlrwxrwxrwx '+link,
  62:'Вывод:\ntotal 4\n'+config('config.backup.json',1)+'\nlrwxrwxrwx '+link,
  71:'Вывод:\ntotal 8\n654321 '+config('config.backup.json',2)+'\n654321 '+config('config.json',2)+'\n123456 lrwxrwxrwx '+link,
  73:'Вывод: DAYMAYR Processor v1.2. Started successfully.'
}}
// ls never ends a name with a full stop, and the size of a link is the length of its path.
const listed=/^((?:Вывод: )?(?:\d+ +)?[-dl][-rwxsStT]{9}[.+]? .*)$/gm
export const honest=text=>text.replace(listed,line=>{
  if(!/ \.\.?$/.test(line))line=line.replace(/\.$/,'')
  return line.replace(/^(.*?l[-rwxsStT]{9}[.+]? +\d+ +\S+ +\S+ +)\d+( .* -> (\S+))$/,(_,a,b,to)=>a+to.length+b)
})
export function correct(id,lesson){
  for(const [i,text] of Object.entries(answers[id]||{})){
    if(lesson.dialogue[i]?.role!=='student'||!lesson.dialogue[i].text.includes('ывод'))throw Error('Re-read the answer '+id+'/'+i)
    lesson.dialogue[i].text=text
  }
  for(const turn of lesson.dialogue)if(turn.role==='student')turn.text=honest(turn.text)
  for(const [i,from,to] of corrections[id]||[]){
    const turn=lesson.dialogue[i]
    if(turn?.text.split(from).length!==2)throw Error('Re-read the correction '+id+'/'+i+': '+from)
    turn.text=turn.text.replace(from,()=>to)
  }
}
