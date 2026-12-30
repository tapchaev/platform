import fs from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {root,byID,guest} from './vbox.mjs'
const script=key=>fs.readFile(root+'/scripts/'+key+(key==='zsetup'?'.py':'.sh'),'utf8')
export async function checkResult(lesson,exec=guest,request=fetch){
 const common=await script("common")
 const results=await Promise.all(lesson.scripts.map(async (f,i)=>exec(byID(lesson.ids[i]),common+'\n'+await script(f),lesson.n===45?85000:45000)))
 const passed=new Set(results.join('\n').split(/\r?\n/))
 const details={}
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
 if(lesson.n===17&&passed.has('archive')&&!passed.has('warnings'))details.warnings='Не нашёл этих строк в журналах Nginx. Ночью сервер убирает старый access.log. Если строк с WARNING там уже нет, снова запиши access.log из первого шага и собери ~/warnings.log заново.'
 // Accepted as before. The hint shows what a colleague would change.
 if(lesson.n===25&&passed.has('design')&&passed.has('own-files'))details.design='Засчитано, но файл одного дизайнера другой пока не изменит. Поставь папке права 2770, а в секцию [design] добавь force group, create mask и directory mask из задания.'
 if(lesson.n===26&&passed.has('no-stop'))details.args='Скрипт сообщает об ошибке, но идёт дальше и собирает архив. После каждого такого сообщения останови его через exit 1.'
 if(lesson.n===32&&passed.has('libs')&&passed.has('loose-libs'))details.libs='Засчитано, но библиотеки принадлежат обычному пользователю, и он может их подменить. Отдай обе root с правами 644.'
 if(lesson.n===45&&passed.has('ivr')&&!passed.has('hours'))details.hours='Нужна группа времени с понедельника по субботу, с 10:00 до 19:59. Последняя минута входит в интервал. При совпадении времени звонок идёт в твоё меню.'
 if(lesson.n===45&&passed.has('hours')&&passed.has('utc-clock'))details.hours='Расписание есть, но часы АТС идут по UTC. В Москве магазин откроется в 13:00 вместо 10:00. Поставь свой часовой пояс.'
 if(lesson.n===28){
  if(passed.has('loose-rotation'))details.script='Команда удаления не смотрит на имя файла и сотрёт чужие копии. Добавь в неё -name "saad_store-backup-*.tar.gz".'
  if(passed.has('empty-dump')&&!passed.has('dump'))details.dump='В дампе есть таблицы, но нет строк. Из такой копии вернётся пустой магазин. Убери --no-data из mysqldump и собери архив заново.'
  if(passed.has('empty-restore'))details.restore='Таблицы вернулись, а строк в них нет. Открой дамп, найди INSERT INTO и загрузи его в saad_store_restore ещё раз.'
  else if(passed.has('dump')&&!passed.has('restore'))details.restore='Загрузи дамп из архива в отдельную базу saad_store_restore. В ней должны появиться те же таблицы и строки.'
 }
 if(lesson.n===29&&passed.has('ssh-false-alarm'))details.report='Сейчас ssh работает, а в отчёте тревога. Сверь имя службы ssh, затем заново сохрани /tmp/my_report.txt.'
 if(lesson.n===47&&passed.has('wrong-interval')&&!passed.has('item'))details.item='Метрика есть. Открой её настройки, поставь интервал опроса 15 секунд и сохрани изменения.'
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
 return {passed:Object.keys(lesson.checks).filter(k=>passed.has(k)&&(!installing||k==='debian')),installing,...Object.keys(details).length?{details}:{}}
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
