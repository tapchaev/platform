import fs from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {root,byID,guest} from './vbox.mjs'
const script=key=>fs.readFile(root+'/scripts/'+key+(key==='zsetup'?'.py':'.sh'),'utf8')
async function probe(key){
 const body=await script(key)
 if(key!=='check28')return body
 const model=await fs.readFile(root+'/scripts/backup_rows.py','utf8')
 return body+"\nverify_rows <<'DAYMAYR_ROWS'\n"+model+"\nDAYMAYR_ROWS\n"
}
// Inspect the very file uploaded over SMB before the client removes it.
async function checkSamba(lesson,exec,common){
 const [client,server]=await Promise.all(lesson.scripts.map(probe))
 const prefix=common+'\ndesign_file=daymayr-test-'+randomBytes(16).toString('hex')+'.txt\n'
 const run=(i,body)=>exec(byID(lesson.ids[i]),prefix+body,45000)
 const results=[]
 try{
  results.push(await run(0,client))
  results.push(await run(1,server))
 }finally{
  if(!results.length||/^credentials$/m.test(results[0]))results.push(await run(0,'cleanup_design=yes\n'+client))
 }
 return results
}
export async function checkResult(lesson,exec=guest,request=fetch){
 const common=await script("common")
 const results=lesson.n===25?await checkSamba(lesson,exec,common):
  await Promise.all(lesson.scripts.map(async (f,i)=>exec(byID(lesson.ids[i]),common+'\n'+await probe(f),lesson.n===45?85000:45000)))
 const passed=new Set(results.join('\n').split(/\r?\n/))
 const details={}
 const badPhotos=lesson.n===4?[1,2,3].filter(n=>passed.has('bad-photo:'+n)):[]
 if(badPhotos.length){
  passed.delete('photos')
  if(badPhotos.includes(1))passed.delete('copy')
  details.photos='Проверь в images файлы '+badPhotos.map(n=>['','photo1.jpg','photo2.png','photo3.gif'][n]).join(', ')+'. Сверь имена и содержимое с исходными снимками.'
 }
 if(lesson.n===3){
  if(passed.has('linked-config'))details.copy='Проверь, что config.prod — отдельная копия config.example. У двух имён одного файла изменения будут общими.'
  if(passed.has('linked-logs'))details.logs='В logs нужна отдельная копия папки config. По ссылке изменение исходного файла затронет и запасной.'
 }
 if(lesson.n===7){
  if(passed.has('owner')&&!passed.has('index'))details.index='Обнови индекс и посчитай заново: sudo updatedb, потом sudo locate "*.conf" | wc -l. Число запиши в строку «Шаг 3».'
  if(passed.has('owner')&&!passed.has('logs'))details.logs='Число в строке «Шаг 4» не похоже на то, что сейчас на сервере. Ищи через sudo, иначе часть папок не видна, и считай только файлы.'
 }
 if(lesson.n===9){
  if(passed.has('no-password'))details.locked='У vasiliy.k никогда не было пароля, поэтому блокировать нечего. Задай ему пароль через sudo passwd vasiliy.k, потом заблокируй.'
  if(passed.has('password-open'))details.locked='Пароль vasiliy.k всё ещё действует. Заблокируй его через usermod.'
  if(passed.has('account-open'))details.locked='Пароль заблокирован, но с ключом SSH человек ещё войдёт. Поставь учётке прошедший срок через usermod -e.'
 }
 if(lesson.n===10){
  // A legacy probe can describe the old layout. It cannot certify the new one.
  if(passed.has('legacy-group')){
    passed.delete('exec')
    passed.add('editor-service')
  }
  if(passed.has('editor-service'))passed.delete('gallery')
  if(passed.has('editor-service'))details.gallery='Служба всё ещё в web-team. На учебной web-01 оставь ей загрузку через uploads и убери её только из группы редакторов. Проверь id www-data.'
 }
 if(lesson.n===12&&passed.has('intern-code')){
  passed.delete('code')
  details.code='Проверь группы и права intern_max. Стажёр работает в design. В code ему нельзя читать список файлов, менять их или входить в папку.'
 }
 if(lesson.n===17&&passed.has('archive')&&!passed.has('warnings'))details.warnings='Не нашёл этих строк в журналах Nginx. Ночью сервер убирает старый access.log. Если строк с WARNING там уже нет, снова запиши access.log из первого шага и собери ~/warnings.log заново.'
 if(lesson.n===19&&!passed.has('archive'))details.archive='В data/archive нужны отдельные файлы с датой 2024-01-15. Ссылка меняется вместе с оригиналом. Скопируй каждый исходник из data/raw и сверь копию с ним через cmp.'
 if(lesson.n===22&&passed.has('route')&&!passed.has('summary'))details.summary='Сверь в /tmp/network_summary.txt адрес клиента 192.168.56.20, адрес шлюза по умолчанию и строки LISTEN с номерами портов.'
 if(lesson.n===25){
  if(passed.has('tool')&&!passed.has('credentials'))details.credentials='Проверь три файла в ~/.daymayr-smb на client-01. Каждый должен быть непустым, с правами 600. Ссылки не подходят.'
  if(passed.has('design')&&(passed.has('own-files')||!passed.has('team-files')||!passed.has('rw2'))){
   passed.delete('design')
   details.design=passed.has('rw2')
    ?'У новых файлов и plan.txt проверь группу designers и её права rw. Сверь права 2770 на папке и настройки [design]. Изменение маски не исправит права уже созданного файла.'
    :'Пока не удалось проверить права группы designers. Убедись, что designer1 может записать и прочитать файл в design через SMB.'
  }
  if(passed.has('rw2')&&passed.has('cleanup-failed')){
   passed.delete('rw2')
   details.rw2='Не удалось удалить пробный файл из design через SMB. Проверь права designer1.'
  }
 }
 if(lesson.n===26&&!passed.has('args')){
  details.args=passed.has('no-stop')
    ?'Скрипт сообщает об ошибке, но идёт дальше и собирает архив. После каждого такого сообщения останови его через exit 1.'
    :'Сравни $# с числом 3 прямо в условии. Для первого и второго пути по отдельности проверь, что это папки. При ошибке сообщи причину и остановись через exit 1.'
 }
 if([26,27,28].includes(lesson.n)){
  const key=lesson.n===28?'files':'archive'
  if(!passed.has(key)){
   const content=lesson.n===26?'Внутри нужны папка projects и по одной актуальной копии image1.jpg и image2.png из images.':'После правки сайта собери архив заново.'
   details[key]='Сверь дату в имени с датой изменения архива на сервере. Lab принимает архивы за сегодня и два предыдущих дня. '+content
  }
 }
 if(lesson.n===32){
  const issues=[]
  if(passed.has('loose-lib-dir'))issues.push('Проверь /opt/missing_libs. Нужен каталог без символьной ссылки. Владелец — root, запись только у root, а student может войти. Подойдут права 755.')
  if(passed.has('loose-libs'))issues.push('Проверь владельца, группу и права обеих библиотек в /opt/missing_libs. У каждой должны быть root:root и права 644.')
  for(const n of [1,2]){
   const file='/opt/missing_libs/libmissing'+n+'.so.'+n
   if(passed.has('missing-lib:'+n))issues.push('Установи '+file+' как обычный файл с владельцем и группой root:root и правами 644.')
   else if(passed.has('bad-elf:'+n))issues.push('Проверь '+file+'. Собери библиотеку заново и установи её по шагу 5. В заголовке ELF нужен тип DYN.')
  }
  if(issues.length){
   passed.delete('libs')
   details.libs=issues.join(' ')
  }
 }
 if(lesson.n===45&&passed.has('ivr')&&!passed.has('hours'))details.hours='Нужна группа времени с понедельника по субботу, с 10:00 до 19:59. Последняя минута входит в интервал. При совпадении времени звонок идёт в твоё меню.'
 if(lesson.n===45&&passed.has('hours')&&passed.has('utc-clock'))details.hours='Расписание есть, но часы АТС идут по UTC. В Москве магазин откроется в 13:00 вместо 10:00. Поставь свой часовой пояс.'
 if(lesson.n===28){
  // Structure and presence alone cannot prove identical training records.
  for(const key of ['dump','restore']){
   if(passed.has('rows-unavailable')){
    passed.delete(key)
    details[key]='Не удалось прочитать исходные данные saad_store_db для сравнения. Проверь доступ к таблицам и работу mysqldump на mysql-01.'
    continue
   }
   if(!passed.has(key))continue
   if(key==='restore'&&passed.has('restore-columns-differ')){
    passed.delete(key)
    details.restore='В saad_store_restore отличаются названия или порядок столбцов. Сравни структуру таблиц с saad_store_db.'
    continue
   }
   const differs=passed.has(key+'-rows-differ')
   if(!differs&&passed.has(key+'-rows-ok'))continue
   passed.delete(key)
   const where=key==='dump'?'в SQL из архива':'в saad_store_restore'
   if(differs)details[key]='Строки '+where+' отличаются от saad_store_db. Сверь значения и число повторов каждой записи.'
   else details[key]='Не удалось сверить строки '+where+'. '+(key==='dump'?'Проверь, что в архиве обычный текстовый дамп mysqldump с данными.':'Проверь доступ к восстановленным таблицам и повтори проверку.')
  }
  if(passed.has('loose-rotation'))details.script='Команда удаления не смотрит на имя файла и сотрёт чужие копии. Добавь в неё -name "saad_store-backup-*.tar.gz".'
  if(!details.dump&&passed.has('empty-dump')&&!passed.has('dump'))details.dump='В дампе есть структура, но строки найдены не для всех заполненных таблиц. Проверь, что mysqldump сохраняет данные, и собери архив заново.'
  if(!details.restore&&passed.has('empty-restore'))details.restore='Структура вернулась, но строки попали не во все заполненные таблицы. Сверь данные в saad_store_restore с исходными.'
  else if(!details.restore&&passed.has('dump')&&!passed.has('restore'))details.restore='Загрузи дамп из архива в отдельную базу saad_store_restore. В ней должны появиться те же таблицы и строки.'
 }
 if(lesson.n===29&&passed.has('ssh-false-alarm'))details.report='Сейчас ssh работает, а в отчёте тревога. Сверь имя службы ssh, затем заново сохрани /tmp/my_report.txt.'
 if(lesson.n===47&&passed.has('wrong-interval')&&!passed.has('item'))details.item='Метрика есть. Открой её настройки, поставь интервал опроса 15 секунд и сохрани изменения.'
 if(lesson.n===24&&(passed.has('firewall-extra')||passed.has('firewall-wide'))){
  passed.delete('firewall')
  details.firewall=passed.has('firewall-wide')?'Проверь правило по умолчанию для входящих соединений. Всё, что явно не разрешено, должно быть закрыто.':'Сверь все входящие разрешения UFW, включая IPv6. Нужны только порты 2222, 80 и 443. Сохрани текущий сеанс до проверки нового входа.'
 }
 if(lesson.n===24&&passed.has('client')&&!passed.has('login-confirmed')){
  passed.delete('client')
  details.client='Порты настроены. В журнале guard-01 пока нет подтверждения входа с client-01 по текущему ключу secadmin. Оставь первый сеанс открытым и повтори вход через 2222.'
 }
 if(lesson.n===43){
  const issues=[]
  for(const name of ['index','about','contact']){
   const page='/var/www/blog/'+name+'.html'
   if(passed.has('missing:'+name))issues.push('Не нашёл '+page+'.')
   else if(passed.has('heading:'+name))issues.push('Добавь заголовок в '+page+'.')
  }
  if(issues.length)details.pages=issues.join(' ')
  if(!passed.has('archive'))details.archive='После правки собери /tmp/blog_backup.tar.gz заново и проверь, что внутри все три страницы.'
 }
 if(lesson.n===49){
  if(passed.has('default-password'))details.secret='В index.php остался пароль из примера, его знает каждый, кто открыл урок. Придумай свой и смени его и в базе, и в файле.'
  if(passed.has('open-password'))details.secret='Файл index.php с паролем открыт лишним людям. Поставь владельца root, группу www-data и права 640.'
  if(passed.has('open-folder'))details.secret='Файл закрыт, но папка /var/www/daymayr доступна веб-серверу для записи. Он сможет удалить index.php и положить свой. Отдай папку root, группе www-data, с правами 750.'
 }
 if(lesson.n===49&&!passed.has('domain-ok')){
  details.redirect='На final-01 имя daymayr.test должно вести на 127.0.0.1. Проверь запись в /etc/hosts внутри ВМ. '+(passed.has('redirect')?'Сам Nginx отдаёт 301.':'Проверь также перенаправление Nginx.')
  passed.delete('redirect')
 }
 if(lesson.n===14){
  try{
   const r=await request(lesson.url,{redirect:'manual',signal:AbortSignal.timeout(3800)})
   if(r.status===200&&/^nginx\b/i.test(r.headers.get('server')||''))passed.add('http')
   await r.body?.cancel()
  }catch{}
 }
 const installing=lesson.n===45&&passed.has('debian')&&passed.has('installing-freepbx')
 return {passed:Object.keys(lesson.checks).filter(k=>passed.has(k)&&(!installing||k==='debian')),installing,...badPhotos.length?{badPhotos}:{},...Object.keys(details).length?{details}:{}}
}
export async function check(...args){
 return (await checkResult(...args)).passed
}
async function apply(id,key,exe='sudo -n bash -s',prefix=''){
  const m=byID(id)
  const log='/tmp/daymayr-'+key+'.log'
  const cmd=`umask 077\n${exe} >${log} 2>&1 <<'DAYMAYR_EOF'\n${prefix}${await script(key)}\nDAYMAYR_EOF`
  try{await guest(m,cmd,720000)}
  catch(e){throw Error(e.code===40?'В госте уже есть настройки. Чтобы сохранить их, пример не применён.':'Не удалось выполнить этап на '+id+'. Журнал в Ubuntu → '+log)}
}

export async function setupRepository(id,progress){
 if(!['db-01','web-01'].includes(id))throw Error('Неизвестный клиент Zabbix.')
 progress('Подключаю репозиторий Zabbix · '+id)
 await apply(id,'zrepo','sudo -n bash -s -- repo-only')
}
export async function setupMonitor(progress){
 const id='monitor-01'
 const existing=await guest(byID(id),'if systemctl is-active --quiet zabbix-server; then echo ready; fi')
 if(existing)return
 progress('Устанавливаю пакеты Zabbix 7.0 · '+id)
 await apply(id,'zrepo','sudo -n bash -s -- '+id)
 progress('Подготавливаю сервер Zabbix')
 await apply(id,'zserver')
}
export async function example(lesson,progress=console.log){
 if(!lesson.example)throw Error('Для этого задания нет готового примера.')
 const n=lesson.n,ids=lesson.ids
 if(n===25){
  const hasCreds=await guest(byID(ids[0]),'if test -e "$HOME/.daymayr-smb"; then echo yes; fi')
  if(hasCreds)throw Error('На клиенте уже есть учётные данные Samba. Используй «Проверить».')
  const prefix=['manager','designer1','accountant'].map(r=>r+'='+randomBytes(18).toString('hex')+'\n').join('')
  progress('Устанавливаю Samba и создаю три учебные роли')
  await apply(ids[1],'example25-server',undefined,prefix)
  progress('Подключаю клиент Samba')
  await apply(ids[0],'example25-client','bash -s',prefix)
 }else if(n===47){
  await setupMonitor(progress)
  progress('Устанавливаю пакеты Zabbix 7.0 · db-01')
  await apply(ids[1],'zrepo','sudo -n bash -s -- db-01')
  progress('Подключаю агент MariaDB')
  await apply(ids[1],'zdb')
  progress('Добавляю узел, метрику и триггер')
  await apply(ids[0],'zsetup','python3 -')
 }else{
  progress(n===3||n===4?'Создаю учебное дерево':n===14?'Устанавливаю Nginx и htop':'Настраиваю зоны BIND9')
  await apply(n===20?ids[1]:ids[0],'example'+n,n<=4?'bash -s':undefined)
 }
}
