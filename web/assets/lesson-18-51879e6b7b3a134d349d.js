export default function chapter09(){
  const show=(name,text,cmd,parts,pass,options)=>({name,text,cmd,parts,pass,help:'show',...options})
  const goal=(name,text,cmd,hint,pass,options)=>({name,text,cmd,hint,pass,help:'goal',...options})
  const alone=(...args)=>({...goal(...args),help:'alone'})
  const edit=(...labels)=>labels.map((label,i)=>['field'+i,label])
  const fail=(error,out='')=>({error,out})
  const invalid=(field,error)=>({error,field})
  const seen=key=>(s,p)=>p===key
  const review=(cmd,text)=>({cmd,text,hint:'Сверь номер и состояние своей задачи.',parts:undefined})
  function readCrontab(c,entry){
    const cmd=c.replace(/^sudo /,'')
    if(!['crontab -l','crontab -u root -l','crontab -l -u root'].includes(cmd))return null
    if(c===cmd){
      if(cmd!=='crontab -l')return fail('Таблица принадлежит root. Для её просмотра нужен sudo.',"crontab: must be privileged to use -u")
      return fail('У student нет расписания. В задании нужна таблица root.','no crontab for student')
    }
    return entry?{out:entry,proof:'schedule'}:fail('Сначала сохрани расписание root.','no crontab for root')
  }
  const prompt='student@linux-01:~'
  const ssh={pid:731,ni:0,comm:'sshd',args:'/usr/sbin/sshd -D'}
  const script=(pid,ni,path)=>({pid,ni,comm:path.split('/').at(-1).slice(0,15),args:'/bin/bash '+path})
  const keyOf=pids=>pids.slice().sort((a,b)=>a-b).join(',')
  const term=c=>/^(?:sudo )?kill (?:(?:-15|-TERM|-SIGTERM|-s TERM) )?(\d+(?: \d+)*)$/.exec(c)?.[1].split(' ').map(Number)
  const unsafe=()=>fail('Проверь PID своего учебного процесса. Здесь разрешено только обычное завершение через SIGTERM. Системные службы и чужие задачи не трогаем.')

  // Только столбцы и процессы с учебного стенда. Сверяем именно те PID,
  // которые остались в выводе, даже если ученик запросил несколько сразу.
  function ps(c,jobs){
    const command=c.replace(/^sudo /,'')
    const all=/^ps (?:-eo|-e -o|axo) ([a-z,]+)$/.exec(command)
    const one=/^ps -p ([0-9,]+)(?: -o ([a-z,]+))?$/.exec(command)
    const reversed=/^ps -o ([a-z,]+) -p ([0-9,]+)$/.exec(command)
    if(!all&&!one&&!reversed)return null
    const columns=(all?.[1]||one?.[2]||reversed?.[1])?.split(',')
    if(columns&&!(columns.length===3&&columns.includes('pid')&&columns.includes('ni')&&columns.some(v=>['args','cmd','comm'].includes(v))))
      return fail('В этой выборке нужны PID, NI и команда. Для имени используй comm, для пути с аргументами — args.')
    const ids=all?[]:(one?.[1]||reversed[2]).split(',').map(Number)
    if(ids.some(n=>!Number.isInteger(n)||n<1))return fail('Перечисли положительные PID через запятую, без пробелов.')
    if(!all&&ids.some(id=>!jobs.some(job=>job.pid===id)&&![3186,3210,3260,4077,4381].includes(id)))return fail('Этот PID не входит в учебный снимок. Сверь номер задачи из вывода или заявки.')
    const list=all?jobs:jobs.filter(j=>ids.includes(j.pid))
    const pids=list.map(j=>j.pid)
    const row=j=>columns.map(col=>col==='pid'?String(j.pid).padStart(5):col==='ni'?String(j.ni).padStart(3):col==='comm'?j.comm:j.args).join(' ')
    const out=columns?[{pid:'PID',ni:'NI',args:'COMMAND',comm:'COMMAND'},...list].map(row).join('\n'):
      ['  PID TTY          TIME CMD',...list.map(j=>String(j.pid).padStart(5)+' pts/0    00:00:00 '+j.comm)].join('\n')
    return {out,pids,full:all!=null,paths:!!columns&&!columns.includes('comm'),proof:!list.length?'gone-'+keyOf(ids):(columns?'ni-':'pid-')+keyOf(pids),bad:!list.length}
  }
  const checkedNI=(proof,id)=>proof==='changed-'+id||proof.startsWith('ni-')&&proof.slice(3).split(',').includes(String(id))
  function renice(c,jobs){
    const m=/^(sudo )?renice (?:-n )?(-?\d+) (?:-p )?(\d+)$/.exec(c)
    if(!m)return null
    const ni=Number(m[2]),pid=Number(m[3]),job=jobs.find(j=>j.pid===pid)
    if(!job)return fail('В списке нет такой учебной задачи. Заново сверь PID с именем процесса.')
    if(ni< -20||ni>19)return fail('Для nice допустим диапазон от −20 до 19. Малое число повышает приоритет.')
    if(!m[1]&&ni<job.ni)return {out:'renice: failed to set priority for '+pid+' (process ID): Permission denied',bad:true,proof:'permission-'+pid,more:'Снижение NI повышает приоритет. Сверь PID и используй sudo для такого изменения.'}
    return {patch:{[job.key]:ni},proof:'changed-'+pid,out:pid+' (process ID) old priority '+job.ni+', new priority '+ni}
  }

  const check='/usr/local/bin/server_check.sh',watch='/var/log/serverwatch.log',history='/var/log/server_check.log'
  const heartbeat='/usr/local/bin/heartbeat.sh'
  function topFive(s,c){
    const m=/^ps aux --sort[= ]-(%mem|pmem|%cpu|pcpu)\s*\|\s*head (?:-n ?|-|--lines[= ])(\d+)$/.exec(c)
    if(!m)return null
    const cpu=m[1].endsWith('cpu')
    // One snapshot at 11:45:26 with 2,048,000 KiB of memory.
    const rows=[
      ['mysql',421,2.4,23.8,'1350000 488000 ? Sl 10:11 2:16 mysqld'],
      ['www-data',602,1.1,6,'223000 123000 ? S 10:14 1:01 php-fpm'],
      ['www-data',605,0.6,4.5,'196000 93000 ? S 10:14 0:33 php-fpm'],
      ['root',167,0.1,1.2,'85000 25000 ? Ss 10:09 0:06 systemd-journald'],
      ['www-data',530,0.2,0.9,'46000 19000 ? S 10:12 0:12 nginx'],
      ['student',912,72.1,0.7,'40000 14500 ? R 11:41 3:12 photo-export']
    ]
    const col=cpu?2:3
    if(+m[2]!==6)return fail('Нужны пять процессов и ещё одна строка для заголовка. Проверь число строк у head.')
    rows.sort((a,b)=>b[col]-a[col])
    const [user,pid,,mem,info]=rows[0]
    return {proof:cpu?'cpu':'mem',patch:cpu||s.memTop?undefined:{memTop:info.split(' ').at(-1)+' · '+mem+'%\n'+user+' · PID '+pid},
      out:'USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND\n'+rows.slice(0,5).map(r=>r.join(' ')).join('\n')}
  }
  const metrics=(time,load,memory)=>'=== Server Check: '+time+' ===\nLoad average: '+load+'\nMemory: '+memory+'%\nDisk: 70%'
  const samples=s=>[s.manual&&metrics('11:47:03','0.42, 0.38, 0.31',58),s.elapsed&&s.cron&&metrics('11:50:01','2.81, 1.05, 0.56',84),s.elapsed&&s.cron&&metrics('11:55:01','0.57, 0.82, 0.59',62)].filter(Boolean)
  const sleeper={pid:3186,ni:0,comm:'sleep',args:'sleep 600'}
  const stoppedSleep=(s,p)=>s.stopped&&s.identified&&['signal','gone-3186'].includes(p)
  const startWatch='Менеджер перечитал настройки. Теперь запусти serverwatch.service.'
  function watchRun(s,c,form){
    if(form){
      const f=c.split('|').map(v=>v.trim().replace(/ +/g,' '))
      if(s.readings&&f.length===2){
        if(!/^11:50(?::01)?$/.test(f[0]))return invalid('field0','Сравни первое число Load average у двух запусков cron. Укажи время большего значения в формате ЧЧ:ММ.')
        if(!/^(?:нет|нет замера|неизвестно)$/i.test(f[1]))return invalid('field1','Между двумя соседними запусками нет записи. Замеры до и после жалобы не доказывают её причину.')
        return {proof:'diagnosis'}
      }
      if(f.length!==2)return fail('Заполни оба поля. Время и команда или тип и путь вводятся раздельно.')
      if(s.manual&&s.edited){
        if(f[0]!=='*/5 * * * *')return invalid('field0','Повтор каждые пять минут задаётся шагом в первом поле. Просто 5 означает один запуск в пятую минуту каждого часа.')
        if(![check,'/bin/bash '+check,'/usr/bin/bash '+check].includes(f[1]))return invalid('field1','В личной таблице root после пяти полей нужен полный путь к server_check.sh без имени пользователя.')
        return {patch:{cron:f.join(' ')},out:'crontab: installing new crontab'}
      }
      if(f[0]!=='oneshot')return invalid('field0','Разовый юнит должен дождаться окончания команды. Укажи тип oneshot.')
      if(f[1]!==heartbeat)return invalid('field1','В ExecStart укажи полный путь к подготовленному heartbeat.sh в /usr/local/bin.')
      return {patch:{edited:true,loaded:false},out:'[Service]\nType=oneshot\nExecStart='+heartbeat}
    }
    const cmd=c.replace(/^sudo /,'')
    if(cmd.startsWith('ps aux --sort'))return topFive(s,cmd)
    if(cmd==='pgrep -ax sshd'||cmd==='pgrep -a -x sshd'||cmd==='pgrep -xa sshd')return {out:'731 /usr/sbin/sshd -D',proof:'process'}
    if(cmd==='pgrep -x sshd')return {out:'731',proof:'process'}
    if(/^systemctl (?:--no-pager )?is-active ssh(?:\.service)?(?: --no-pager)?$/.test(cmd))
      return {proof:'active',out:'active',more:'Служба активна. Для сверки Main PID нужна полная сводка status.'}
    if(/^systemctl (?:--no-pager )?status ssh(?:\.service)?(?: --no-pager)?$/.test(cmd))
      return {proof:'unit',out:'● ssh.service - OpenBSD Secure Shell server\n   Active: active (running)\n Main PID: 731 (sshd)'}
    if(/^sleep 600 ?&$/.test(c)){
      if(s.sleep||s.stopped)return fail('Повторно sleep не запускай. Проверь его PID через ps -p 3186.')
      return {patch:{sleep:true},proof:'started',out:'[1] 3186'}
    }
    const result=ps(c,s.sleep?[ssh,sleeper]:[ssh])
    if(result?.pids?.includes(sleeper.pid))return {...result,proof:'sleep',patch:s.identified?undefined:{identified:true}}
    if(result)return result
    if(cmd.startsWith('kill ')){
      const ids=term(c)
      if(!ids||ids.length!==1||ids[0]!==3186)return unsafe()
      if(!s.sleep)return fail(s.stopped?'Сигнал уже отправлен. Проверь завершение через ps -p 3186.':'Тестовый процесс не запущен. Перед отправкой сигнала проверь PID.','bash: kill: (3186) - No such process')
      if(!s.identified)return fail('Сначала сопоставь PID с именем своего sleep через ps.')
      return {patch:{sleep:false,stopped:true},proof:'signal'}
    }
    if(/^systemctl (?:--no-pager )?is-active serverwatch(?:\.service)?(?: --no-pager)?$/.test(cmd))
      return {out:s.ran?'inactive':'failed',bad:true,more:s.ran?'Разовая служба уже завершилась. Прочитай журнал отдельно через sudo cat '+watch+'.':'Для поиска причины сбоя посмотри systemctl status serverwatch.service.'}
    if(/^systemctl (?:--no-pager )?status serverwatch(?:\.service)?(?: --no-pager)?$/.test(cmd)){
      const done=s.ran?'inactive (dead)\n   Process: 3374 ExecStart='+heartbeat+' (code=exited, status=0/SUCCESS)':
        'failed (Result: exit-code)\n   Process: 3290 ExecStart=/opt/old/heartbeat.sh (code=exited, status=203/EXEC)'
      return {out:'○ serverwatch.service - DAYMAYR heartbeat\n   Active: '+done,proof:s.ran?'finished':'exec-error',bad:true,
        more:s.ran?'Код 0/SUCCESS относится к heartbeat.sh. Для inactive команда systemctl status возвращает ненулевой код, поэтому цепочка прерывается на &&. Прочитай журнал отдельно через sudo cat '+watch+'.':s.loaded?startWatch:'После правки перечитай юниты через sudo systemctl daemon-reload. В статусе пока виден предыдущий запуск.'}
    }
    if(cmd==='systemctl daemon-reload'){
      if(c===cmd)return fail('Для обновления системного менеджера нужен sudo.')
      return {patch:{loaded:s.edited},more:s.edited?startWatch:undefined}
    }
    if(/^systemctl (?:start|restart) serverwatch(?:\.service)?$/.test(cmd)){
      if(c===cmd)return fail('Для запуска системной службы нужен sudo.')
      if(!s.loaded)return fail('Сначала исправь ExecStart и попроси systemd перечитать юниты.','Job for serverwatch.service failed because the control process exited with error code.')
      return {patch:{ran:true},proof:'ran'}
    }
    if(/^journalctl -u serverwatch(?:\.service)?(?: -n 8)?(?: --no-pager)?$/.test(cmd))
      return {out:s.ran?'systemd[1]: Starting DAYMAYR heartbeat...\nsystemd[1]: serverwatch.service: Deactivated successfully.\nsystemd[1]: Finished DAYMAYR heartbeat.':'systemd[1]: serverwatch.service: Failed at step EXEC spawning /opt/old/heartbeat.sh: No such file or directory',proof:'journal'}
    if(cmd==='cat '+watch||cmd==='tail -n 1 '+watch)return s.ran?{out:'heartbeat: 2026-12-29 11:46:50 UTC',proof:'heartbeat'}:fail('Разовая служба ещё не записала отметку.','cat: '+watch+': No such file or directory')
    if(cmd===check){
      if(c===cmd)return fail('Для добавления строки в системный журнал запусти учебный сборщик с sudo.',check+': line 3: '+history+': Permission denied')
      if(s.manual)return {out:'Ручной замер уже сохранён. Проверь журнал или дождись автоматического запуска.'}
      return {patch:{manual:true}}
    }
    if(cmd==='systemctl is-active cron'||cmd==='systemctl is-active cron.service')return {out:'active',proof:'cron',patch:{checkedCron:true}}
    const table=readCrontab(c,s.cron)
    if(table)return table.error?table:{...table,patch:{listed:true},more:'Теперь прочти журнал замеров, чтобы убедиться в повторных запусках.'}
    if(cmd==='cat '+history||cmd==='tail -n 12 '+history){
      const rows=samples(s)
      return rows.length?{out:rows.join('\n'),proof:rows.length>=2?'repeated':'manual',patch:{readings:rows.length===3&&s.listed},more:'Сверь таблицу root, затем снова прочитай журнал.'}:fail('Выполни первый замер вручную.','cat: '+history+': No such file or directory')
    }
    return null
  }

  const watchLesson={
    start:{sleep:false,identified:false,stopped:false,edited:false,loaded:false,ran:false,manual:false,checkedCron:false,cron:'',elapsed:false,listed:false,readings:false},
    prompt,complete:['ssh','sshd','cron','serverwatch.service',heartbeat,check,watch,history],
    end:['В 11:52 замера не было','К 11:55 нагрузка снизилась. Чтобы выяснить причину зависания, сопоставь более частые замеры с журналом приложения за 11:52. После отправки сигнала процессу всегда проверь результат.'],
    panels:s=>[
      ['linux-01 · процессы и службы',[['Лидер по %MEM',s.memTop||'Нет снимка'],['Пробный процесс',s.stopped?'Завершён':s.sleep?'Работает':'Не запущен'],['serverwatch',s.ran?'Завершён успешно':s.edited?'Ожидает запуска':'Ошибка запуска',!s.ran],['Отметка службы',s.ran?'Есть':'Нет',!s.ran]]],
      ['DAYMAYR · замеры',[['Ручной',s.manual?'11:47':'Нет записи'],['Расписание',s.cron?'Сохранено':'Отсутствует',s.manual&&!s.cron],
        ['Запуски cron',String(samples(s).length-Number(s.manual))],...(s.readings?[['11:50 · 1 мин','2.81'],['11:55 · 1 мин','0.57']]:[['Последний замер',s.elapsed&&s.cron?'11:55':s.manual?'11:47':'Нет данных']])]]
    ],
    run:watchRun,
    steps:[
      show('Кто занял память','Амина жалуется на короткие зависания DAYMAYR. Пока жалоба свежая, покажи пять процессов с наибольшей долей памяти. Посмотри на владельца, PID и %MEM.',
        'ps aux --sort=-%mem | head -n 6',[['ps aux','Снимок процессов всех пользователей'],['--sort=-%mem','По убыванию доли памяти'],['|','Передаёт список следующей программе'],['head -n 6','Заголовок и пять процессов']],seen('mem')),
      goal('Сравни с процессором','Выведи пятёрку по загрузке CPU. У photo-export сравни доли CPU и памяти. В ps доля CPU усреднена с момента запуска процесса. Одного снимка мало, чтобы объяснить сбой.',
        'ps aux --sort=-%cpu | head -n 6','Измени только ключ сортировки на %cpu. Сохрани минус перед названием столбца.',seen('cpu')),
      show('Процесс входа','Прежде чем менять настройки, проверь процесс SSH. Найди точное имя sshd, покажи его PID. Это служба управления, посылать ей сигналы не будем.',
        'pgrep -ax sshd',[['pgrep','Находит процессы по имени'],['-a','Добавляет строку запуска'],['-x','Точное совпадение имени']],seen('process')),
      goal('Имя службы','Тот же процесс на Ubuntu запущен службой ssh. Проверь её статус через systemd. В полной сводке сравни Main PID с результатом поиска.',
        'systemctl status ssh --no-pager','Используй status для ssh. Флаг --no-pager оставляет вывод в текущем терминале.',seen('unit')),
      show('Свой тестовый процесс','Запусти безвредное ожидание на десять минут в фоне. Терминал останется доступным. Запомни число после квадратных скобок — PID твоего процесса.',
        'sleep 600 &',[['sleep 600','Ожидание 600 секунд без полезной нагрузки'],['&','Фоновый запуск. В скобках номер задания оболочки, дальше PID']],(s,p)=>s.sleep&&['started','sleep'].includes(p)||stoppedSleep(s,p),{next:(s,n)=>s.stopped?n+3:s.identified?n+2:undefined,example:s=>(s.sleep||s.stopped)&&review('ps -p 3186','Пробу уже запускали. Проверь её PID без второго запуска.')}),
      show('Проверь PID','Перед отправкой сигнала проверь имя и номер запущенного sleep. NI — уровень nice, он влияет на распределение процессорного времени при конкуренции.',
        'ps -p 3186 -o pid,ni,comm',[['-p','Выбирает процесс по его PID'],['-o','Определяет столбцы'],['pid,ni,comm','Номер, nice и короткое имя команды']],(s,p)=>s.sleep&&s.identified&&p==='sleep'||stoppedSleep(s,p),{checkNext:true}),
      show('Попроси завершиться','Отправь обычный сигнал завершения только своему sleep. Число из примера относится к этому стенду. На сервере всегда сверяй свой PID.',
        'kill 3186',[['kill','Отправляет сигнал. По умолчанию TERM даёт возможность завершиться штатно'],['3186','Проверенный номер своего процесса']],stoppedSleep,{checkNext:true,example:s=>s.stopped&&review('ps -p 3186','Сигнал уже отправлен. Подтверди, что строка sleep исчезла.')}),
      goal('Убедись, что он исчез','Повтори проверку по PID. Если остался только заголовок, процесс завершён. Сам по себе успешный вызов kill подтверждает лишь отправку сигнала.',
        'ps -p 3186','Передай ps номер своего процесса после -p.',(s,p)=>s.stopped&&p==='gone-3186'),
      goal('Почему нет отметки','Разовая проверка serverwatch.service не оставила отметки. Посмотри статус. Код 203/EXEC указывает, что systemd не смог выполнить команду. Найди старый путь в ExecStart.',
        'systemctl status serverwatch.service --no-pager','Повтори проверку статуса службы с именем serverwatch.service.',seen('exec-error')),
      show('Исправь разовый запуск','Открыт /etc/systemd/system/serverwatch.service. В секции [Service] задай тип для разового задания и исправь путь к исполняемому heartbeat.sh. Скрипт переехал в /usr/local/bin.',
        'oneshot|'+heartbeat,[['Type=oneshot','systemd ждёт окончания работы. Постоянный процесс здесь не нужен'],['ExecStart','Полный путь к выполняемой программе']],s=>s.edited,{form:edit('Type','ExecStart')}),
      goal('Загрузи правку','Попроси systemd перечитать файлы юнитов и запусти serverwatch.service. При успехе этот oneshot перейдёт в inactive, так как процесс уже закончил работу.',
        'sudo systemctl daemon-reload && sudo systemctl start serverwatch.service','Используй daemon-reload, затем start с полным именем службы.',(s,p)=>s.ran&&['ran','finished','heartbeat'].includes(p),{checkNext:true,more:'Сначала перечитай настройки через daemon-reload, затем запусти службу.'}),
      goal('Проверь результат службы','Прочти /var/log/serverwatch.log. Нужна строка heartbeat с временем. Сообщение о запуске в журнале systemd само по себе её не заменяет.',
        'sudo cat '+watch,'Выведи файл целиком с правами администратора.',seen('heartbeat')),
      goal('Первый замер','Heartbeat отметил время. Запусти /usr/local/bin/server_check.sh через sudo. В /var/log/server_check.log найди нагрузку, занятость памяти и диска.',
        'sudo '+check+' && sudo cat '+history,'Сначала выполни скрипт по полному пути, затем выведи его файл через cat.',seen('manual'),{more:'Прочти файл server_check.log после запуска сборщика.'}),
      goal('Планировщик','Load average за 1, 5 и 15 минут учитывает задачи на CPU, в очереди и в непрерываемом ожидании, например диска. Для повторных замеров проверь, активна ли служба cron.',
        'systemctl is-active cron','Спроси состояние cron через systemctl.',seen('cron')),
      show('Каждые пять минут','В редакторе личной таблицы root назначь запуск сборщика каждые пять минут. Он дописывает результаты через >>, поэтому предыдущие замеры сохранятся.',
        '*/5 * * * *|'+check,[['sudo crontab -e','Редактор расписания root'],['*/5','Каждая пятая минута по часам сервера'],['Остальные звёздочки','Любой час, день, месяц и день недели'],['Путь','Без поля пользователя в личной таблице']],s=>!!s.cron,{form:edit('Пять полей времени','Команда')}),
      alone('Сработало ли расписание','На часах 11:56. Сверь интервал и путь в расписании root, затем прочти журнал замеров. Убедись, что после ручного запуска появились ещё две записи.',
        'sudo crontab -l && sudo cat '+history,'Запроси список через crontab с правами root. Потом прочти /var/log/server_check.log.',(s,p)=>s.checkedCron&&s.readings&&p==='repeated',{set:{elapsed:true,listed:false}}),
      alone('Что случилось в 11:52','Амина заметила задержку в 11:52. В каком из двух замеров cron минутная нагрузка выше? Можно ли по ним установить причину задержки в 11:52?',
        '11:50|нет','Первое число относится к последней минуте. Проверь, есть ли запись за саму минуту жалобы.',seen('diagnosis'),{form:edit('Время большего значения · ЧЧ:ММ','Причина установлена · да или нет')})
    ]
  }

  const report='/home/student/report.sh',clean='/opt/scripts/cleaner.sh',archive='/opt/scripts/backup.sh'
  const cpuJobs=s=>[
    {...script(3104,s.archive,archive),key:'archive'},
    s.reportLive&&{...script(3210,s.report,report),key:'report'},
    s.cleanLive&&{...script(3260,s.clean,clean),key:'clean'},
    s.exporting&&{...script(3394,s.exportNI,'/opt/scripts/export.sh'),key:'exportNI'}
  ].filter(Boolean)
  const prioritiesOK=s=>s.report===-5&&s.clean===15
  const cpuReady=s=>s.reportLive&&s.cleanLive&&prioritiesOK(s)
  const cpuVerified=s=>s.verified&&prioritiesOK(s)
  const signalledPair=(s,p)=>cpuVerified(s)&&(!s.reportLive||!s.cleanLive)&&(p==='signal'||s.done&&p==='gone-3210,3260')
  function cpuRun(s,c,form,step){
    const jobs=cpuJobs(s),cmd=c.replace(/^sudo /,'')
    if(c==='nice')return {out:'0',proof:'base'}
    if(c==='ls -l ~/report.sh '+clean||c==='ls -l '+report+' '+clean)
      return {out:'-rwx------ 1 student student 164 Dec 29 09:00 '+report+'\n'+(s.executable?'-rwxr-xr-x':'-rw-r--r--')+' 1 root    root    130 Dec 29 09:00 '+clean,proof:'modes'}
    if(cmd.startsWith('chmod ')){
      if(cmd!=='chmod 755 '+clean&&cmd!=='chmod a+x '+clean&&cmd!=='chmod +x '+clean)return fail('Исправь только cleaner.sh. Его владелец root, пользователю student нужно право запуска без права записи.')
      if(c===cmd)return fail('Файл принадлежит root. Используй sudo только для изменения его режима.',"chmod: changing permissions of '"+clean+"': Operation not permitted")
      return {patch:{executable:true},proof:'chmod'}
    }
    const result=ps(c,jobs)
    if(result){
      if(!result.proof?.startsWith('ni-'))return result
      const matches=id=>result.pids.includes(id)
      result.patch={fullList:result.full&&result.paths,paths:result.paths,sawArchive:s.sawArchive||matches(3104),sawReport:s.sawReport||matches(3210),sawExport:s.sawExport||matches(3394)}
      if(matches(3210)&&matches(3260)&&cpuReady(s))result.patch.verified=true
      if(result.proof==='ni-3104'&&s.archive!==10)
        result.more='У копии сейчас NI '+s.archive+'. Верни значение 10 через renice по PID 3104 и снова проверь короткое имя.'
      return result
    }
    if(cmd.startsWith('renice ')){
      const change=renice(c,jobs)
      if(!change?.patch)return change
      if(change.patch.archive!==undefined&&!s.sawArchive||change.patch.report!==undefined&&!s.sawReport||change.patch.exportNI!==undefined&&!s.sawExport)return fail('Сначала сопоставь PID с именем процесса в выводе ps.')
      if(change.patch.clean!==undefined&&change.patch.clean<0)return fail('Учебной уборке нельзя отдавать приоритет над отчётом. Выбери положительное значение NI.')
      if(['report','clean'].some(key=>key in change.patch&&s[key]!==change.patch[key])){
        if(cpuVerified(s))return fail('Отчёт и уборка уже проверены. Для завершения опыта отправь только им обычный сигнал.')
        change.patch.verified=false
      }
      if('report' in change.patch&&change.patch.report!==-5){
        const ni=change.patch.report
        change.more='Теперь у отчёта NI '+ni+'. '+(ni>0?'Он уступает задачам с NI 0. ':ni===0?'Это исходный уровень. ':'Он уже получил преимущество. ')+'По заявке нужен NI −5. Сверь знак и число.'
      }
      return change
    }
    if(/^(?:nohup )?(?:~\/|\/home\/student\/|\.\/)report\.sh ?&$/.test(c)){
      if(s.verified&&!s.reportLive)return fail('Отчёт уже завершён. В этом опыте его запускают один раз. Проверь оставшиеся задачи через ps.')
      if(s.reportLive||s.done)return fail('Повторно отчёт не запускай. Проверь уже выданный PID через ps.')
      return {out:'[1] 3210'+(c.startsWith('nohup')?"\nnohup: ignoring input and appending output to 'nohup.out'":''),patch:{reportLive:true,report:0},proof:'started-report'}
    }
    const launch=/^nice (?:-n |--adjustment=)(-?\d+) \/opt\/scripts\/cleaner\.sh ?&$/.exec(c)
    if(launch){
      if(!s.executable)return fail('Сначала проверь права на cleaner.sh.','nice: ‘'+clean+'’: Permission denied')
      if(s.verified&&!s.cleanLive)return fail('Уборщик уже завершён. В этом опыте его запускают один раз. Проверь оставшиеся задачи через ps.')
      if(s.cleanLive||s.done)return fail('Уборщик уже запускали. Для живого процесса используй renice с его PID.')
      if(+launch[1]<0||+launch[1]>19)return fail('Для фоновой уборки выбери поправку от 0 до 19. Отрицательная повысила бы приоритет.')
      return {out:'[2] 3260',patch:{cleanLive:true,clean:+launch[1]},proof:'started-clean'}
    }
    if(c.includes('report.sh')||c.includes('cleaner.sh'))return fail('Учебные скрипты работают с паузой. Запускай их в фоне с & в конце, без sudo.')
    if(cmd.startsWith('kill ')){
      const ids=term(c)
      if(!ids||ids.some(i=>![3210,3260].includes(i)))return unsafe()
      if(!cpuVerified(s)||step&&!step.canStop)return fail('Не останавливай процессы до проверки обоих значений NI в одном выводе ps.')
      if(s.done)return fail('Обе задачи уже остановлены. Подтверди это через ps для двух номеров.')
      if(ids.some(id=>id===3210?!s.reportLive:!s.cleanLive))return fail('Один из процессов уже остановлен. Укажи только оставшийся проверенный PID.')
      const reportLive=s.reportLive&&!ids.includes(3210),cleanLive=s.cleanLive&&!ids.includes(3260)
      return {patch:{reportLive,cleanLive,done:!reportLive&&!cleanLive},proof:'signal'}
    }
    return null
  }

  function cleanerExample(s){
    if(!s.cleanLive)return
    const inspect='ps -p 3260 -o pid,ni,comm'
    const adjust=s.clean===15?'':' && '+(s.clean>15?'sudo ':'')+'renice -n 15 -p 3260'
    return review(inspect+adjust,'Уборщик уже запущен. Сначала сверь имя и PID. Если нужно, поправь приоритет.')
  }
  const cpuLesson={
    start:{archive:0,report:0,clean:0,exporting:false,exportNI:0,sawExport:false,sawArchive:false,sawReport:false,executable:false,reportLive:false,cleanLive:false,verified:false,done:false},
    prompt,complete:['~/report.sh',clean,archive],
    end:['Приоритеты проверены при работающих задачах','Изменили приоритет задач. Чтобы понять, помогло ли это покупателям, сравни время ответа сайта до и после. В практике сначала сдай проверку двух работающих процессов, затем заверши свои тесты.'],
    panels:s=>[
      ['DAYMAYR · процессор',[['Копирование','NI '+s.archive,s.archive!==10],['Отчёт',s.reportLive?'NI '+s.report:s.verified?'Завершён':'Нет процесса',s.reportLive&&s.report!==-5],
        ['Уборка',s.cleanLive?'NI '+s.clean:s.verified?'Завершена':'Нет процесса',s.cleanLive&&s.clean!==15],['Выгрузка',s.exporting?'NI '+s.exportNI:'По запросу',s.exporting&&s.exportNI!==10]]],
      ['linux-01 · проверка',[['Запуск уборки',s.executable?'Разрешён':'Нет права x',!s.executable],['Оба NI',cpuVerified(s)?'Сверены в ps':'Не сверены'],['Тестовые процессы',String(+s.reportLive + +s.cleanLive)]]]
    ],
    run:cpuRun,
    steps:[
      show('С чего начинается приоритет','Во время распродажи DAYMAYR копирование мешает сайту. Узнай исходный nice своего сеанса. Чем больше NI, тем охотнее обычная задача уступает CPU при конкуренции.',
        'nice',[['nice','Без аргументов показывает унаследованное значение'],['NI','Обычный диапазон от −20 до 19. Это не доля CPU в процентах']],seen('base')),
      show('Не перепутай задачу','Найди запущенный /opt/scripts/backup.sh в снимке учебных процессов. Сверь путь и PID до изменения. Останавливать копирование нельзя.',
        'ps -eo pid,ni,args',[['-e','Все процессы. На стенде показана учебная выборка'],['-o','Выбранные столбцы'],['args','Команда с аргументами, включая путь к скрипту']],(s,p)=>s.sawArchive&&s.fullList&&p.startsWith('ni-')),
      show('Пусть копия уступает','Задай работающему backup.sh уровень 10. Утилита renice на этом стенде устанавливает новое значение NI. Оно не прибавляется к старому.',
        'renice -n 10 -p 3104',[['renice','Меняет приоритет работающего процесса'],['-n 10','Положительное значение даёт другим задачам преимущество'],['-p 3104','PID именно этой копии']],(s,p)=>s.archive===10&&checkedNI(p,3104),{checkNext:true}),
      goal('Проверь изменение','Покажи для одного процесса копирования PID, NI и короткое имя. Убедись, что PID не сменился и процесс ещё выполняется.',
        'ps -p 3104 -o pid,ni,comm','Используй ps с -p и перечисли столбцы через запятую.',(s,p)=>p==='ni-3104'&&!s.paths&&s.archive===10,{example:s=>s.archive!==10&&{cmd:(s.archive>10?'sudo ':'')+'renice -n 10 -p 3104 && ps -p 3104 -o pid,ni,comm',
          text:'У копии сейчас NI '+s.archive+'. Верни значение 10 и снова проверь короткое имя.',parts:undefined},
          more:'Для короткого имени выбери comm вместо args. Оставь в выборке один PID архиватора.'}),
      goal('Отчёт и уборка','Менеджеры ждут отчёт. Одновременно понадобится уборка. Проверь права ~/report.sh и /opt/scripts/cleaner.sh. Здесь уборка только перечисляет файлы, оба скрипта ждут 600 секунд для проверки.',
        'ls -l ~/report.sh '+clean,'Передай оба пути длинному выводу ls. Обрати внимание на владельца уборщика.',seen('modes')),
      goal('Исправь право запуска','У cleaner.sh владелец root. Разреши ему менять и запускать файл, остальным оставь чтение и исполнение. Проверенный скрипт запускаем от student.',
        'sudo chmod 755 '+clean,'Через sudo задай режим rwxr-xr-x только файлу уборки.',(s,p)=>s.executable&&['chmod','modes'].includes(p)),
      goal('Запусти отчёт','Запусти ~/report.sh в фоне с обычным приоритетом. Запомни PID. Команда остаётся работать в текущем сеансе.',
        '~/report.sh &','Поставь знак & в конце строки. Возьми число после номера задания в скобках.',(s,p)=>s.reportLive&&['started-report','ni-3210','pid-3210'].includes(p),{example:s=>s.reportLive&&review('ps -p 3210','Отчёт уже запущен. Сверь имя и номер вместо повторного запуска.')}),
      goal('Узнай исходный NI','Запроси PID, NI и команду с аргументами только для запущенного отчёта. Сверь полный путь.',
        'ps -p 3210 -o pid,ni,args','После -p подставь новый номер. Последнее поле args поможет сверить путь.',(s,p)=>p==='ni-3210'&&s.reportLive&&s.paths),
      goal('Дай отчёту преимущество','По заявке отчёт должен получить NI −5. Уменьшение значения на этом стенде требует прав администратора, даже для своего процесса. Сам отчёт продолжит работать от student.',
        'sudo renice -n -5 -p 3210','Начни с sudo и renice. Сохрани знак минус перед числом. В конце укажи PID отчёта.',(s,p)=>s.report===-5&&checkedNI(p,3210),{parts:[['sudo','Разрешает повысить приоритет'],['-n -5','Новое значение со знаком минус'],['-p','Номер отчёта из проверки']],more:'Сверь PID отчёта и знак NI. При NI 5 отчёт уступает задачам с NI 0, а при −5 получает преимущество.'}),
      show('Новая задача с поправкой','Пусть уборка сразу стартует в фоне с NI 15. Утилита nice добавляет поправку к исходному значению, у этой оболочки оно равно нулю.',
        'nice -n 15 '+clean+' &',[['nice -n 15','Запуск с поправкой +15 к исходному NI'],[clean,'Исполняемый учебный файл'],['&','Возвращает управление терминалу']],(s,p)=>s.cleanLive&&s.clean===15&&(p==='started-clean'||checkedNI(p,3260)),{checkNext:true,example:cleanerExample,more:'Если уже запустил с другим числом, найди PID через ps и поправь NI работающего процесса через renice.'}),
      show('Две строки одновременно','Покажи отчёт и уборку вместе, пока оба работают. Сверь значения и команды. В практике именно в этот момент проверяют живые процессы.',
        'ps -p 3210,3260 -o pid,ni,args',[['-p 3210,3260','Два PID через запятую без пробела'],['pid,ni,args','Номер, уровень и строка запуска. Здесь достаточно и имён через comm']],(s,p)=>s.verified&&cpuReady(s)&&p.startsWith('ni-')&&p.endsWith('3210,3260')||signalledPair(s,p),{canStop:true,more:'Нужны два живых процесса в одном выводе и правильные значения NI. Ошибку исправляй по PID.'}),
      alone('Проверь исходный сеанс','Сравни с исходным уровнем nice своей оболочки. Останется ли у неё обычное значение после запуска двух программ?',
        'nice','Узнай унаследованный NI без указания программы и параметров.',seen('base'),{canStop:true}),
      alone('Заверши только опыт','Проверка двух значений принята. Попроси завершиться отчёт и уборщик обычным сигналом. Копирование сайта оставь работать. PID можно передать вместе через пробел.',
        'kill 3210 3260','После kill укажи только два проверенных номера тестовых задач.',(s,p)=>s.done&&['signal','gone-3210,3260'].includes(p),{canStop:true,example:s=>s.done?review('ps -p 3210,3260','Сигналы отправлены. Проверь, что обе задачи исчезли из списка.'):(!s.reportLive||!s.cleanLive)&&review('kill '+(s.reportLive?'3210':'3260'),'Одна задача уже завершена. Отправь сигнал только второй.'),more:'Проверь, какой тестовый процесс остался, и заверши его обычным сигналом.'}),
      alone('Сохрани работу сайта','Вместо уборки началась выгрузка export.sh. Покажи оставшиеся задачи с PID, NI и путём. Проверь, что у архиватора остался NI 10, и найди номер выгрузки.',
        'ps -eo pid,ni,args','Выведи список процессов так же, как при поиске backup.sh. Сверь путь и NI.',(s,p)=>s.done&&s.fullList&&p==='ni-3104,3394'&&s.archive===10,{set:{exporting:true},more:'Покажи всю учебную выборку с путями. Если приоритет архиватора менялся, верни NI 10 и повтори просмотр.'}),
      alone('Пусть выгрузка уступит','Дай выгрузке export.sh такой же уровень nice, как у работающего архиватора. Не прерывай ни одну из задач.',
        'renice -n 10 -p 3394','Используй номер новой задачи из списка, значение NI возьми из строки backup.sh.',(s,p)=>s.exportNI===10&&checkedNI(p,3394),{checkNext:true}),
      alone('Проверь выгрузку','Покажи номер, NI и имя только новой задачи. Сравни с заказанным уровнем и проверь, что PID не менялся.',
        'ps -p 3394 -o pid,ni,comm','Укажи новый PID после -p и нужные столбцы после -o.',(s,p)=>p==='ni-3394'&&s.exportNI===10&&s.archive===10)
    ]
  }

  const orders='/opt/scripts/archive_orders.sh',full='/home/student/backup_full.sh'
  const photoCopy='/opt/scripts/copy_photos.sh'
  const queue=s=>s.io==='idle'?'idle':'best-effort: prio '+s.level
  const ioReady=s=>s.orderNI===15&&s.live&&s.io==='best-effort'&&s.level===7&&s.fullNI===19
  const ioDone=s=>s.orderNI===15&&s.verified&&s.stopped&&!s.live&&s.io==='best-effort'&&s.level===7&&s.fullNI===19
  const queueSet=(s,p)=>s.sawIO&&s.io==='best-effort'&&s.level===7&&['priority','io-7','unchanged'].includes(p)
  const queueExample=s=>s.sawIO&&s.io==='best-effort'&&s.level!==7&&review('ionice -c 2 -n 7 -p 4381','Класс idle уже проверен и изменён. В обычной очереди выбери самый низкий приоритет.')
  const finishedCopy=s=>ioDone(s)&&review('ps -p 4381','Оба приоритета уже проверены, сигнал отправлен. Подтверди завершение полной копии.')
  function nextIOStep(s,n){
    let i=n+1
    for(const step of diskLesson.steps.slice(i)){
      if(step.set||step.form||!step.done?.(s))break
      i++
    }
    if(i>n+1)return i
  }
  function diskRun(s,c,form){
    if(form){
      const f=c.split('|').map(v=>v.trim().replace(/ +/g,' '))
      if(f.length!==2||!/^0{1,2} 23 \* \* \*$/.test(f[0]))return invalid('field0','В расписании root одна строка на каждый день в 23:00. Сначала минуты, затем часы и три звёздочки.')
      if(!/^\/usr\/bin\/nice (?:-n 15|--adjustment=15) \/opt\/scripts\/archive_orders\.sh$/.test(f[1]))
        return invalid('field1','Cron создаёт новый процесс. Укажи полный путь /usr/bin/nice с поправкой 15 и путь скрипта заказов. Вчерашний PID не подойдёт.')
      return {patch:{schedule:f.join(' ')},out:'crontab: installing new crontab'}
    }
    const cmd=c.replace(/^sudo /,'')
    const jobs=[{...script(4120,s.orderNI,orders),key:'orderNI'}]
    if(s.live)jobs.push({...script(4381,s.fullNI,full),key:'fullNI'})
    if(s.photos)jobs.push({...script(4512,10,photoCopy),key:'photoNI'})
    const status=ps(c,jobs)
    if(status){
      if(s.photos&&status.proof==='ni-4120,4512'&&status.paths)
        return {...status,patch:{photoSeen:true},proof:'photo-pid'}
      if(status.proof?.startsWith('ni-')){
        status.patch={fullList:status.full&&status.paths,paths:status.paths,identified:s.identified||status.pids.includes(4120),sawNI:s.sawNI||ioReady(s)&&status.pids.includes(4381)}
      }
      return status
    }
    if(cmd.startsWith('renice ')){
      const change=renice(c,jobs)
      if(change?.patch?.photoNI!==undefined)return fail('Для копии фотографий меняется только дисковая очередь. Приоритет CPU оставь прежним.')
      if(s.orderNI===15&&change?.patch?.orderNI!==undefined)return fail('У архиватора уже NI 15. Проверь его через ps с PID, NI и именем. Для других задач сверь их собственные PID.')
      if(!change?.patch)return change
      if(change.patch.orderNI!==undefined&&!s.identified)return fail('Сначала найди архиватор заказов в списке процессов.')
      if(change.patch.fullNI!==undefined&&!s.sawIO)return fail('Сначала проверь класс диска для своего PID, чтобы не перепутать две задачи.')
      if(change.patch.fullNI===undefined||change.patch.fullNI===s.fullNI)return change
      return {...change,patch:{...change.patch,sawNI:false,verified:false}}
    }
    const table=readCrontab(c,s.schedule||'0 23 * * * '+orders)
    if(table)return s.schedule||table.error?table:{...table,proof:'unadjusted'}
    if(cmd==='command -v ionice')return {out:'/usr/bin/ionice',proof:'tool'}
    if(cmd==='cat ~/backup_full.sh'||cmd==='cat '+full)return {proof:'script',out:'#!/bin/bash\nwork=$(mktemp) || exit 1\ntrap \'rm -f -- "$work"\' EXIT\ntrap \'exit 0\' TERM\nfor n in {1..300}; do\n  echo "test $n" >> "$work"\n  sleep 2\ndone'}
    const launch=/^ionice (?:-c ?|--class[= ])(3|idle) (?:~\/|\/home\/student\/|\.\/)backup_full\.sh ?&$/.exec(c)
    if(launch){
      if(s.live||s.stopped)return fail('Второй экземпляр создаст другой PID. Проверь класс текущей копии через ionice -p.')
      return {patch:{live:true,io:'idle'},proof:'started-copy',out:'[1] 4381'}
    }
    if(cmd.startsWith('ionice ')){
      const read=/^ionice (?:-p ?|--pid[= ])(\d+)$/.exec(cmd)
      const change=/^ionice (?:-c ?|--class[= ])(2|best-effort) (?:-n ?|--classdata[= ])(\d+) (?:-p ?|--pid[= ])(\d+)$/.exec(cmd)
      const idle=/^ionice (?:-c ?|--class[= ])(?:3|idle) (?:-p ?|--pid[= ])(\d+)$/.exec(cmd)
      const id=read?.[1]||change?.[3]||idle?.[1]
      if(s.photos){
        if(!s.photoSeen||id!=='4512')return fail('Сверь пути и PID обеих задач в списке. Укажи только номер копии фотографий через -p.')
        if(read)return {proof:'photo-class',out:s.photoIdle?'idle':'best-effort: prio 4',more:s.photoIdle?'Копия уже в классе простоя.':'Копия пока участвует в обычной очереди. Нужен класс для свободного диска.'}
        if(!idle)return fail('Даже последний уровень обычной очереди допускает конкуренцию. Выбери класс, который ждёт простоя.')
        return {patch:{photoIdle:true},proof:'changed-photo',more:'Проверь назначенный класс чтением по тому же PID.'}
      }
      if(!id)return fail('При запуске укажи класс idle и файл в фоне. Для изменения работающего процесса нужны класс 2, уровень через -n и PID через -p.')
      if(!s.live||id!=='4381')return fail('Дисковый опыт относится только к backup_full.sh. Возьми PID из строки его фонового запуска.')
      if(read)return {out:queue(s),proof:s.io==='idle'?'idle':'io-'+s.level,patch:{sawIO:true,verified:ioReady(s)&&s.sawNI}}
      if(!s.sawIO)return fail('Сначала прочти исходный класс запущенного процесса по его номеру.')
      if(idle)return {patch:{io:'idle',level:null,sawNI:false,verified:false},more:'Вернулся класс простоя. Для обычной очереди нужен best-effort.'}
      if(+change[2]>7)return fail('У best-effort восемь уровней от 0 до 7. Больше число — ниже приоритет. Запусти команду для того же PID с допустимым числом.','ionice: class data out of range')
      if(s.io==='best-effort'&&s.level===+change[2])return {out:'',proof:'unchanged'}
      return {patch:{io:'best-effort',level:+change[2],sawNI:false,verified:false},proof:'priority'}
    }
    if(cmd==='grep . /sys/block/sd*/queue/scheduler'||cmd==='cat /sys/block/sda/queue/scheduler')
      return {proof:'scheduler',out:'[mq-deadline] kyber bfq none'}
    if(cmd.startsWith('kill ')){
      const ids=term(c)
      if(!ids||ids.length!==1||ids[0]!==4381)return unsafe()
      if(s.stopped)return fail('Сигнал уже отправлен. Подтверди завершение через ps -p 4381.')
      if(!ioReady(s)||!s.verified)return fail('Сначала на работающем процессе проверь NI и следом класс диска для того же PID. В практике сначала сдай проверку.')
      return {patch:{live:false,stopped:true},proof:'signal'}
    }
    return null
  }

  const diskLesson={
    start:{orderNI:0,identified:false,schedule:'',live:false,stopped:false,io:'',level:null,fullNI:0,sawIO:false,sawNI:false,verified:false},
    prompt,complete:[orders,'~/backup_full.sh',photoCopy,'/usr/bin/nice','/sys/block/sda/queue/scheduler'],
    end:['Проверены два разных приоритета','NI влияет на распределение CPU. Эффект ionice зависит от планировщика диска. В практике проверь оба значения у работающего PID, останови только свой тест и убедись, что обработчик удалил временный файл.'],
    panels:s=>[
      ['DAYMAYR · архив заказов',[['Текущий NI',String(s.orderNI),s.orderNI!==15],['Следующий запуск',s.schedule?'С поправкой nice':'Без поправки',!s.schedule]]],
      s.photos?['linux-01 · копия фотографий',[['Процесс','В фоне · NI 10'],['Диск',s.photoIdle?'idle':'best-effort · 4',!s.photoIdle]]]:
      ['linux-01 · полная копия',[['Процесс',s.live?'В фоне':s.stopped?'Завершён':'Не запускали'],['Диск',s.live?queue(s):'Нет процесса',s.live&&s.io!=='idle'&&s.level!==7],
        ['Процессор',s.live?'NI '+s.fullNI:'Нет процесса'],['Проверка',s.verified?'Один PID подтверждён':'Ожидается']]]
    ],
    run:diskRun,
    steps:[
      goal('Номер из вчерашнего отчёта','У DAYMAYR во время архивации снова замедляется касса. В записи прошлой смены у архиватора PID 4077. Проверь его через ps, прежде чем менять приоритет. Не отправляй сигналы по старому номеру.',
        'ps -p 4077 -o pid,ni,comm','Задай PID из старого отчёта через -p. Если останется только заголовок, такого процесса уже нет.',seen('gone-4077')),
      goal('Два вида нагрузки','Вчерашнего процесса уже нет. Найди в учебной выборке процессов /opt/scripts/archive_orders.sh. Покажи номера, NI и команды с аргументами.',
        'ps -eo pid,ni,args','Выбери все процессы и перечисли столбцы pid, ni и args.',(s,p)=>s.identified&&s.fullList&&p.startsWith('ni-')),
      goal('Уступи процессор','Текущий архиватор запущен от имени student вручную. Понизь его приоритет по PID до NI 15. Расписание root разберём отдельно.',
        'renice -n 15 -p 4120','Команда renice меняет приоритет запущенной задачи. Проверь число после -p.',(s,p)=>checkedNI(p,4120)&&s.orderNI===15,{checkNext:true,example:s=>s.orderNI===15&&review('ps -p 4120 -o pid,ni,comm','Нужное значение уже задано. Проверь NI архиватора заказов.')}),
      alone('Проверь PID','Покажи номер, NI и короткое имя этого архиватора. Изменение действует до завершения процесса.',
        'ps -p 4120 -o pid,ni,comm','Задай процесс после -p, после -o перечисли pid,ni,comm.',(s,p)=>s.orderNI===15&&p==='ni-4120'&&!s.paths,{more:'Укажи PID архиватора и столбец comm для короткого имени вместо команды с полным путём.'}),
      show('Следующий запуск','В редакторе расписания root замени строку запуска архиватора в 23:00. Новому процессу тоже нужен NI 15. Здесь исходное значение cron равно нулю.',
        '0 23 * * *|/usr/bin/nice -n 15 '+orders,[['0 23 * * *','Каждый день в 23:00'],['/usr/bin/nice -n 15','Запустить новый процесс с поправкой +15'],[orders,'Проверенный скрипт заказов, а не вчерашний PID']],s=>!!s.schedule,{form:edit('Время','Команда с полными путями')}),
      goal('Проверь расписание','Прочти личную таблицу root. Сверь время, поправку и путь к архиватору. Утром у процесса будет уже другой номер.',
        'sudo crontab -l','Выведи расписание с правами root через crontab.',seen('schedule')),
      goal('Отдельная проба диска','Теперь Амина просит проверить полную копию. Прочти учебный ~/backup_full.sh. Он пишет в свой временный файл с паузой две секунды и при выходе убирает его через trap.',
        'cat ~/backup_full.sh','Прочти скрипт без выполнения. Найди sleep внутри цикла и обработчик EXIT.',seen('script')),
      show('Сначала класс idle','Запусти эту пробу в фоне. Класс idle просит обслуживать её диск в свободное время. CPU и очередь ввода-вывода настраиваются отдельно. Запомни новый PID.',
        'ionice -c 3 ~/backup_full.sh &',[['ionice','Назначает класс доступа к диску'],['-c 3','Класс idle без числового уровня'],['&','Фоновый запуск одного экземпляра']],(s,p)=>s.live&&(s.io==='idle'&&['started-copy','idle'].includes(p)||queueSet(s,p)),{next:(s,n)=>s.io==='best-effort'?n+3:s.sawIO?n+2:undefined,example:s=>queueExample(s)||s.live&&review('ionice -p 4381','Копия уже запущена. Проверь класс текущего процесса.')}),
      show('Подтверди класс','Посмотри действующий класс полной копии по PID. Ты запустил её от student. Для смены приоритета чужого процесса на этом стенде нужны права администратора.',
        'ionice -p 4381',[['-p или --pid','Выбирает уже запущенный процесс'],['Без -c','Чтение класса без изменений']],(s,p)=>p==='idle'||queueSet(s,p),{checkNext:true,example:queueExample}),
      show('Смени класс на ходу','Копии разрешили участвовать в обычной очереди, но с самым низким приоритетом внутри неё. Поставь класс best-effort тому же процессу, не запускай второй.',
        'ionice -c 2 -n 7 -p 4381',[['-c 2','Обычный класс best-effort'],['-n 7','Последний уровень из диапазона 0–7'],['-p','Изменяет уже работающий PID']],queueSet,{more:'В классе 2 уровень 0 имеет самое высокое предпочтение. Проверь значение -n.'}),
      show('Учитывает ли это диск','Проверь планировщик sda. Активный отмечен скобками. В этой конфигурации mq-deadline различает классы, а числовой уровень внутри best-effort учитывал бы BFQ. Измерений скорости мы не делали.',
        'grep . /sys/block/sd*/queue/scheduler',[['grep .','Выводит непустые строки'],['sd*','Устройства с именами, начинающимися на sd'],['queue/scheduler','Доступные планировщики очереди диска']],seen('scheduler')),
      alone('Теперь процессор копии','Установи полной копии самое большое значение NI, чтобы при конкуренции она уступала процессор. Класс диска оставь как есть.',
        'renice -n 19 -p 4381','Верхняя граница nice равна 19. Возьми PID именно backup_full.sh.',(s,p)=>ioDone(s)?['signal','gone-4381'].includes(p):ioReady(s)&&(checkedNI(p,4381)||s.sawNI&&p==='io-7'),{next:nextIOStep,example:finishedCopy}),
      alone('Сверь номер и NI','Запроси PID, NI и команду полной копии. Убедись, что продолжаешь работать с тем же backup_full.sh.',
        'ps -p 4381 -o pid,ni,comm','Используй ps с номером процесса и тремя столбцами.',(s,p)=>s.sawNI&&(ioDone(s)?['signal','gone-4381'].includes(p):ioReady(s)&&(checkedNI(p,4381)||p==='io-7')),{done:s=>s.sawNI&&(ioReady(s)||ioDone(s)),next:nextIOStep,example:finishedCopy}),
      alone('Сверь очередь диска','Для того же PID прочти текущие класс диска и уровень. Убедись, что они сохранились после изменения NI. На сервере проверку нужно сдавать именно сейчас.',
        'ionice -p 4381','Если настройки диска случайно изменены, восстанови класс 2 и уровень 7, затем снова проверь NI и класс.',(s,p)=>s.verified&&(ioDone(s)?['signal','gone-4381'].includes(p):ioReady(s)&&p==='io-7'),{done:s=>s.verified&&(ioReady(s)||ioDone(s)),next:nextIOStep,example:finishedCopy,more:'Нужны NI 19, класс best-effort и уровень 7. После исправления проверь NI и класс по порядку.',feedback:{'io-7':'Проверь через ps, что NI равен 19, затем снова прочитай класс через ionice.'}}),
      alone('Заверши пробу','Проверка принята. Отправь обычный сигнал завершения только учебной полной копии. Обработчик выхода уберёт её временный файл. Архиватор заказов не трогай.',
        'kill 4381','Укажи после kill проверенный PID backup_full.sh.',(s,p)=>ioDone(s)&&['signal','gone-4381'].includes(p),{done:ioDone,checkNext:true,example:finishedCopy}),
      alone('Проверь завершение','Проверь по PID, что процесс полной копии исчез из списка. Ожидается заголовок без строки процесса.',
        'ps -p 4381','Запроси у ps именно номер завершённой пробы.',(s,p)=>ioDone(s)&&p==='gone-4381'),
      alone('Другая копия','Теперь в фоне работает copy_photos.sh. Найди её PID и полный путь. Сравни с архиватором заказов, который должен остаться с NI 15.',
        'ps -eo pid,ni,args','Выведи учебные процессы с аргументами.',(s,p)=>ioDone(s)&&p==='photo-pid'&&s.photoSeen,{set:{photos:true,photoSeen:false,photoIdle:false}}),
      alone('Диск для фотографий','Пусть копия фотографий обращается к диску лишь в свободное время. Выбери подходящий класс для работающего процесса. Его NI оставь прежним.',
        'ionice -c 3 -p 4512','Понадобятся класс idle без числового уровня и PID из списка.',(s,p)=>p==='changed-photo'&&s.photoIdle,{checkNext:true}),
      alone('Проверь выбор','Узнай действующий класс диска по тому же PID без изменения приоритета. В списке процессов NI этого не показывает.',
        'ionice -p 4512','Передай ionice только ключ выбора процесса и его PID.',(s,p)=>ioDone(s)&&s.photoIdle&&p==='photo-class')
    ]
  }

  const libs=['libmissing1.so.1','libmissing2.so.2'],libDir='/opt/missing_libs',conf='/etc/ld.so.conf.d/missing-libs.conf'
  const generator='./report-generator'
  const both=arr=>libs.every(lib=>arr.includes(lib))
  const needed=names=>[...names,'libc.so.6'].map(lib=>' 0x0000000000000001 (NEEDED)  Shared library: ['+lib+']').join('\n')
  const modules=['wait','jobs']
  const shared=name=>'lib'+name+'.so.1'
  function buildProbe(s,c){
    if(/^readelf (?:-d|--dynamic) (?:\.\/)?snapshot$/.test(c))
      return s.linked?{proof:'probe-needed',out:needed(s.linkOrder||modules.map(shared))}:fail('Сначала свяжи snapshot.c с обеими библиотеками.')
    if(!/^(?:gcc|cc) /.test(c))return fail('Собираем отдельный пример в домашней папке без sudo. Здесь доступны gcc и readelf.')
    const args=c.split(' ').slice(1),pos=args.indexOf('-o')
    if(pos<0||!args[pos+1])return fail('Укажи новое имя результата после -o, чтобы не записать файл под стандартным именем a.out.')
    const [,output]=args.splice(pos,2)
    const name=modules.find(m=>output===shared(m))
    if(name){
      if(args.length!==3||!['-fPIC','-shared',name+'.c'].every(x=>args.includes(x)))return fail('Нужны исходник с тем же именем, код для загрузки по разным адресам и режим общей библиотеки.')
      return {proof:'built-'+name,patch:{[name]:true}}
    }
    if(output!=='snapshot')return fail('Укажи только новое имя из заявки. Исходники и готовые файлы магазина перезаписывать нельзя.')
    if(!s.wait||!s.jobs)return fail('Сначала собери обе библиотеки из исходников.')
    const inputs=args.join(' ').replace(/-L \./g,'-L.').split(' ')
    const source=inputs.indexOf('snapshot.c')
    const linked=inputs.slice(source+1).filter(arg=>arg.startsWith('-l:')).map(arg=>arg.slice(3))
    if(source<0)return fail('Какой файл содержит программу? Укажи `snapshot.c` перед библиотеками.')
    if(!inputs.includes('-L.'))return fail('Укажи папку поиска. Обе библиотеки лежат здесь, поэтому после `-L` нужна точка.')
    if(inputs.slice(0,source).some(arg=>arg.startsWith('-l:')))
      return fail('Поставь библиотеки после исходника. Тогда при поиске компоновщик уже знает, какие функции нужны программе.')
    if(!linked.includes(shared('wait')))return fail('Нужна библиотека времени ожидания. Сверь её имя на панели и укажи его после `-l:`.')
    if(!linked.includes(shared('jobs')))return fail('Не хватает библиотеки для числа задач. Сверь второе имя на панели и добавь его после `-l:`.')
    if(inputs.length!==4)return fail('Для этого примера достаточно исходника, одной папки поиска и двух библиотек.')
    return {patch:{linked:true,linkOrder:linked}}
  }
  function loader(s,c){
    if(s.build)return buildProbe(s,c)
    const privileged=c.startsWith('sudo ')
    const command=c.replace(/^sudo /,'').replace(/(^| )\/home\/student\//g,'$1~/')
    const test=command.replace(/(?:~\/|\/home\/student\/)report-generator/,'./report-generator')
    const missing=libs.filter(lib=>!s.cache.includes(lib))
    if(test===generator){
      if(privileged)return fail('Генератор запускается как student. Для проверки программы повышение прав не требуется.')
      if(missing.length)return {out:generator+': error while loading shared libraries: '+missing[0]+': cannot open shared object file: No such file or directory',proof:'missing-'+missing[0],bad:true}
      return {patch:{generated:true},out:'Report generation completed successfully.',proof:'generated'}
    }
    if(test==='readelf -d '+generator||test==='readelf --dynamic '+generator)
      return {proof:'needed',out:needed(libs)}
    if(test==='ldd '+generator){
      const paths=libs.map((lib,i)=>'    '+lib+' => '+(s.cache.includes(lib)?libDir+'/'+lib+' (0x00007fd0a5'+(4-i)+'00000)':'not found'))
      return {out:paths.join('\n')+'\n    libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6 (0x00007fd0a5000000)',proof:missing.length?'unresolved':'linked',patch:missing.length||s.pathsChecked?undefined:{pathsChecked:true}}
    }
    if(command.startsWith('ldd '))return fail('В этой задаче через ldd проверяем только свою доверенную сборку. Для чтения зависимостей без запуска используй readelf -d.')
    const pkg=/^apt-file (?:search|find) (libmissing[12]\.so\.[12]|libz\.so(?:\.1)?)$/.exec(command)
    if(pkg){
      if(libs.includes(pkg[1]))return {out:'',bad:true,proof:'no-package-'+pkg[1]}
      if(pkg[1].startsWith('libz'))return {out:'zlib1g: /usr/lib/x86_64-linux-gnu/libz.so.1\nzlib1g: /usr/lib/x86_64-linux-gnu/libz.so.1.3',proof:'package'}
      return null
    }
    const inputs=command.split(' ').slice(2)
    const listed=inputs.map(file=>file.replace(/^(~|\.)\//,''))
    if(command.startsWith('ls -l ')&&listed.length===2&&both(listed))
      return {out:inputs.map(path=>path.replace(/^~\//,'/home/student/')).sort().map(path=>'-rwxr-xr-x 1 student student 15024 Dec 29 10:00 '+path).join('\n'),proof:'sources'}
    if(/^mkdir (?:-p )?\/opt\/missing_libs\/?$/.test(command)){
      if(!privileged)return fail('Создание каталога под /opt требует sudo.',"mkdir: cannot create directory '/opt/missing_libs': Permission denied")
      if(s.beforeDiagnosis)return fail('Сначала выясни, каких библиотек не хватает программе. Проверь зависимости до изменения системных путей.')
      return {patch:{dir:true},proof:'dir'}
    }
    if(command.startsWith('install ')){
      if(!privileged)return fail('Копию с владельцем root можно установить только через sudo.')
      if(!s.dir)return fail('Сначала создай доверенный каталог для библиотек.','install: target \'/opt/missing_libs/\': No such file or directory')
      const args=command.split(' ').slice(1)
      const opts={}
      while(args[0]?.startsWith('-')){
        const flag=args.shift()
        if(flag==='-C'||flag==='--compare'){opts.compare=true;continue}
        const pair=/^-([ogm])(.*)$/.exec(flag)
        if(!pair||Object.hasOwn(opts,pair[1]))return fail('У install ожидаются владелец, группа и режим. Каждый ключ укажи один раз.')
        opts[pair[1]]=pair[2]||args.shift()
      }
      if((opts.o||'root')!=='root'||(opts.g||'root')!=='root'||!/^0?644$/.test(opts.m))return fail('Установи root:root и режим 644. Права записи сотрудникам здесь позволили бы подменить код. Бит запуска библиотеке не нужен.')
      if(![libDir,libDir+'/'].includes(args.pop()))return fail('Каталог назначения должен находиться в /opt/missing_libs. Домашние папки в системный поиск не добавляем.')
      const files=args.map(path=>path.replace(/^(~|\.)\//,''))
      if(!files.length||files.some(file=>!libs.includes(file)))return fail('Сверь точное имя из NEEDED с именем проверенной сборки. Номер после .so важен.')
      if(files.every(file=>s.installed.includes(file))){
        if(!opts.compare)return fail('Копии уже установлены. Ключ -C сравнит файлы и права без перезаписи совпадающих копий.')
        return {proof:files.includes(libs[1])?'same-second':'same-first'}
      }
      return {proof:'installed',patch:{installed:[...new Set([...s.installed,...files])]}}
    }
    if(/^ls -l \/opt\/missing_libs\/?$/.test(command)){
      if(!s.dir)return fail('Каталог ещё не создан.','ls: cannot access \'/opt/missing_libs\': No such file or directory')
      return {out:s.installed.slice().sort().map(lib=>'-rw-r--r-- 1 root root 15024 Dec 29 10:20 '+lib).join('\n')||'total 0',proof:'modes'}
    }
    if(command.startsWith('echo ')||c.includes('| sudo tee ')){
      if(!s.dir)return fail('Убедись, что каталог существует и принадлежит root.')
      if(!/^echo (['"]?)\/opt\/missing_libs\/?\1\s*\|\s*sudo tee \/etc\/ld\.so\.conf\.d\/missing-libs\.conf$/.test(c))
        return fail('В отдельный missing-libs.conf запиши только полный путь к каталогу. Права нужны команде записи tee. Основной файл загрузчика не меняй.')
      return {out:libDir,patch:{configured:true},proof:'config'}
    }
    if(command==='cat '+conf)return s.configured?{out:libDir,proof:'config'}:fail('Файл пути ещё не создан.','cat: '+conf+': No such file or directory')
    if(/^(?:\/(?:usr\/)?sbin\/)?ldconfig$/.test(command)){
      if(!privileged)return fail('Изменение системного кэша требует sudo. Для одного просмотра используй -p.',"ldconfig: Can't create temporary cache file /etc/ld.so.cache~: Permission denied")
      return {patch:{cache:s.configured?[...s.installed]:[]},proof:'rebuilt',more:both(s.installed)?'Сверь пути в кэше с каталогом.':'Обновление кэша не создаёт недостающие файлы. Сверь имена в каталоге с NEEDED.'}
    }
    const cache=/^(?:\/(?:usr\/)?sbin\/)?ldconfig -p(?:\s*\|\s*grep (?:-F )?(['"]?)(libmissing(?:[12](?:\.so\.[12])?)?)\1)?$/.exec(command)
    if(cache){
      const rows=s.cache.filter(lib=>!cache[2]||lib.includes(cache[2])).map(lib=>'    '+lib+' (libc6,x86-64) => '+libDir+'/'+lib)
      if(!cache[2])rows.push('    libc.so.6 (libc6,x86-64) => /lib/x86_64-linux-gnu/libc.so.6')
      const single=cache[2]&&cache[2]!=='libmissing'
      const patch=!single&&both(s.cache)&&!s.cacheShown?{cacheShown:true}:undefined
      return {out:rows.join('\n'),bad:!rows.length,proof:single?'single':'cache',patch}
    }
    if(/^(?:export )?LD_LIBRARY_PATH=/.test(c))return fail('Временная переменная действует только для отдельных запусков. Здесь проверяется постоянная настройка для доверенного каталога.')
    return null
  }

  const libraryLesson={
    start:{dir:false,installed:[],configured:false,cache:[],generated:false,beforeDiagnosis:true},
    prompt,complete:['~/report-generator','./report-generator',...libs,libDir+'/',conf,'wait.c','jobs.c','snapshot.c',...modules.map(shared)],
    end:['Генератор снова выпускает отчёт','У генератора проверены файлы, кэш и запуск. У snapshot мы сверили только ELF. Ключ -L задаёт поиск при сборке, при запуске путь снова нужен загрузчику.'],
    panels:s=>s.build?[
      ['Домашняя папка · библиотеки',[['Время ожидания',s.wait?shared('wait'):'wait.c'],['Число задач',s.jobs?shared('jobs'):'jobs.c'],['Генератор отчёта',libs.join('\n')]]],
      ['DAYMAYR · очереди',[['snapshot',s.linked?'Программа собрана':'Есть исходник'],['Генератор отчёта','Запуск проверен']]]
    ]:[
      ['DAYMAYR · отчёт',[['Программа','Доверенная сборка'],['Зависимости',s.cache.length+' из 2 найдены',!both(s.cache)],['Запуск',s.generated?'Отчёт готов':both(s.cache)?'Нужна проверка':'Не хватает библиотеки',!s.generated]]],
      ['linux-01 · загрузчик',[['Каталог',s.dir?'Создан в /opt':'Нет каталога'],['Копии root',String(s.installed.length)],['Путь поиска',s.configured?'Записан':'Не зарегистрирован',s.installed.length>0&&!s.configured],
        ['Кэш',s.cache.length===s.installed.length&&s.configured?'Обновлён':'Нет свежих путей',s.configured&&s.cache.length!==s.installed.length]]]
    ],
    run:loader,
    steps:[
      goal('Почему не готов отчёт','Для разбора задержек DAYMAYR Амине нужен отчёт о времени обработки заказов. В домашней папке запусти свой проверенный report-generator без sudo. На каком имени он остановился?',
        generator,'Ты в папке программы. Поставь ./ перед её именем.',seen('missing-libmissing1.so.1')),
      show('Что нужно программе','Общая библиотека хранит код, который загрузчик подключает к программе при запуске. Прочти динамический раздел исполняемого файла ELF без запуска. В NEEDED видны и другие зависимости.',
        'readelf -d ./report-generator',[['readelf','Читает структуру файла ELF'],['-d','Показывает динамический раздел, здесь сокращённо'],['NEEDED','Имя требуемой общей библиотеки с версией']],seen('needed')),
      show('Какие пути нашлись','Проверь, как загрузчик разрешает зависимости доверенной сборки. Обрати внимание на not found. Для неизвестных программ избегай ldd, в некоторых случаях возможен запуск кода.',
        'ldd ./report-generator',[['ldd','Показывает библиотеки и найденные пути'],['=>','Слева имя из программы, справа путь либо not found']],seen('unresolved')),
      show('Есть ли готовый пакет','Попробуй найти первую библиотеку в уже загруженном индексе пакетов Ubuntu. Пустой вывод означает отсутствие совпадений в этом индексе.',
        'apt-file search libmissing1.so.1',[['apt-file search','Ищет по именам файлов в пакетах'],['libmissing1.so.1','Важен номер версии. Похожее имя не гарантирует совместимость']],seen('no-package-libmissing1.so.1')),
      goal('Проверь сам поиск','Повтори поиск на известном примере libz.so.1. Убедись, что в локальном индексе есть пакет zlib1g. Устанавливать его для отчёта не требуется.',
        'apt-file search libz.so.1','Замени только имя искомого файла. Это контрольная проверка индекса.',seen('package')),
      goal('Найди свои сборки','Обе библиотеки собраны из учебных исходников и лежат в домашней папке. Посмотри права и имена libmissing1.so.1 и libmissing2.so.2. Не добавляй домашний каталог в системный поиск.',
        'ls -l ~/libmissing1.so.1 ~/libmissing2.so.2','Перечисли обе библиотеки после ls -l. Сверь имена со строками NEEDED.',seen('sources')),
      goal('Доверенный каталог','Создай новый каталог /opt/missing_libs от root. На этом стенде маска 022 даст режим 755. Обычные пользователи смогут читать файлы, но не подменять их.',
        'sudo mkdir -p /opt/missing_libs','Используй sudo и mkdir. В /opt сейчас нет каталога для этих библиотек.',(s,p)=>s.dir&&['dir','modes'].includes(p),{set:{beforeDiagnosis:false}}),
      show('Установи первую библиотеку','Положи первую библиотеку в новый каталог. Назначь владельцем и группой root. На запись имеет право только владелец, на чтение — все. Домашняя сборка останется на месте.',
        'sudo install -C -o root -g root -m 644 ~/libmissing1.so.1 /opt/missing_libs/',[['install','Копирует файл с указанными правами'],['-C','Сравнивает с готовой копией. Если содержимое, владелец, группа и права совпадают, файл не перезаписывает'],['-o и -g','Владелец и группа новой копии'],['-m 644','Чтение для всех, запись для владельца. Бит исполнения не нужен']],(s,p)=>s.installed.includes(libs[0])&&['installed','same-first','modes'].includes(p)),
      show('Добавь место поиска','Загрузчик пока не знает о новом каталоге. В этой учебной системе файл missing-libs.conf ещё не занят. Запиши в него только путь к каталогу, без имени библиотеки.',
        'echo /opt/missing_libs | sudo tee '+conf,[['echo','Выводит одну строку пути'],['| sudo tee','Записывает переданную строку с правами root и выводит её на экран'],['ld.so.conf.d','Подключённые файлы конфигурации загрузчика']],(s,p)=>s.configured&&p==='config'),
      show('Перестрой кэш','Обнови системный кэш. Он связывает имена библиотек с файлами. Одной записи каталога в конфигурацию недостаточно.',
        'sudo ldconfig',[['sudo','Запись в системный кэш требует прав администратора'],['ldconfig','Обходит каталоги поиска и обновляет кэш']],(s,p)=>p==='rebuilt'&&s.cache.includes(libs[0])),
      show('Прочти сохранённые пути','Выведи кэш и оставь строки libmissing. Посмотри, сколько учебных библиотек известно загрузчику. Одного найденного пути может не хватить.',
        'ldconfig -p | grep libmissing',[['-p','Печатает кэш без изменения'],['grep libmissing','Оставляет строки библиотек генератора']],seen('cache')),
      goal('Файл или кэш','В кэше могло не оказаться пути по двум причинам. Файла ещё нет или кэш устарел. Покажи, что лежит в /opt/missing_libs, и сравни имена с кэшем и NEEDED.',
        'ls -l /opt/missing_libs/','Проверь длинный список в каталоге установки. Сверь обе версии.',(s,p)=>p==='modes'&&s.cache.includes(libs[0])),
      alone('Вторая библиотека','Установи вторую сборку с теми же правами, что у первой. Если ты уже скопировал обе, сравни вторую с исходником без повторной записи.',
        'sudo install -C -o root -g root -m 644 ~/libmissing2.so.2 /opt/missing_libs/','Возьми второе имя из NEEDED. С ключом -C install пропустит совпадающую копию.',(s,p)=>both(s.installed)&&['installed','same-second'].includes(p)),
      alone('Права на диске','Покажи длинный список содержимого /opt/missing_libs. Проверь обе строки, root в двух столбцах и отсутствие записи у группы и остальных.',
        'ls -l /opt/missing_libs/','Проверь каталог назначения, а не файлы в домашней папке.',(s,p)=>p==='modes'&&both(s.installed)),
      alone('Оба пути в кэше','Если после последнего обновления появился новый файл, обнови кэш. Покажи в нём пути обеих библиотек. Если обе уже были в кэше, достаточно просмотра.',
        'sudo ldconfig && ldconfig -p | grep libmissing','Если кэш свежий, пропусти первую команду примера. Для просмотра нужен ключ -p и фильтр по общей части имён.',(s,p)=>both(s.cache)&&(p==='cache'||s.cacheShown&&s.pathsChecked),{next:(s,n)=>s.pathsChecked?n+(s.generated?3:2):undefined,more:'Сверь число копий и найденных путей. После обновления выведи обе строки кэша.'}),
      alone('Что найдёт загрузчик','Проверь зависимости доверенного report-generator ещё раз. Убедись, что вместо not found у обеих библиотек появились пути из /opt/missing_libs.',
        'ldd ./report-generator','Повтори проверку путей для самой программы. В выводе readelf есть имена, но нет найденных путей.',(s,p)=>p==='linked'||p==='generated'&&s.pathsChecked&&both(s.cache),{checkNext:true}),
      alone('Подтверди результат','Повтори обычный запуск генератора отчётов без временных переменных и без повышения прав. Проверь, что программа дошла до сообщения об успешном завершении.',
        generator,'Запусти тот же исполняемый файл из домашней папки, что и в начале.',seen('generated')),
      show('Откуда берётся зависимость','Для отчёта об очередях выдали отдельные проверенные исходники. В домашней папке собери первую библиотеку из wait.c. Компилятор установлен, имена свободны.',
        'gcc -fPIC -shared wait.c -o libwait.so.1',[['gcc','компилирует код на C'],['-fPIC','код для загрузки по разным адресам'],['-shared','собрать общую библиотеку'],['-o','имя выходного файла']],seen('built-wait'),{set:{build:true,wait:false,jobs:false,linked:false}}),
      goal('Счётчик задач','Собери общую библиотеку libjobs.so.1 из jobs.c. Дальше компоновщик свяжет программу с обеими библиотеками. Для этого ему понадобятся их имена с панели.',
        'gcc -fPIC -shared jobs.c -o libjobs.so.1','Сохрани оба ключа для общей библиотеки. После -o укажи новое имя.',seen('built-jobs')),
      alone('Свяжи программу','Собери snapshot из snapshot.c с обеими библиотеками. Порядок такой — исходник, папка поиска `-L.`, библиотеки по одному `-l:имя`, результат `-o snapshot`. Возьми имена с панели.',
        'gcc snapshot.c -L. -l:libwait.so.1 -l:libjobs.so.1 -o snapshot','Начни с gcc и исходника. Затем перечисли библиотеки, чтобы компоновщик уже знал, какие функции нужны. После -o задай имя программы.',s=>!!s.linked,{parts:[['-L.','искать в текущей папке при сборке'],['-l:имя','взять точное имя файла библиотеки'],['-o snapshot','имя исполняемого файла']]}),
      alone('Что записано в ELF','Без запуска snapshot покажи, какие библиотеки потребуются программе. Найди обе версии в списке зависимостей.',
        'readelf -d ./snapshot','Прочитай динамический раздел собранного файла и сравни NEEDED с именами библиотек.',seen('probe-needed'))
    ]
  }
  return {44:watchLesson,18:cpuLesson,19:diskLesson,40:libraryLesson}
}