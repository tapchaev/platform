// Строки ученика получает только учебная модель. Никакой оболочки и сети.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter03} from '../school/workshops/03.mjs'
import {chapter04} from '../school/workshops/04.mjs'
import {chapter05} from '../school/workshops/05.mjs'
import {workEnter,workRun,workState} from '../school/workshops/engine.mjs'

const models={...chapter03(),...chapter04(),...chapter05()}
const ids=[28,41,29,31,43,26,27,12,20,17,24,42]
function at(no,name,initial){
  const lesson=models[ids[no-8]],i=lesson.steps.findIndex(t=>t.name===name)
  assert.ok(i>=0,no+' · '+name)
  let state=initial??workState(lesson,i)
  const step=lesson.steps[i]
  function run(line=step.cmd,passes=false){
    const before=structuredClone(state)
    const result=workRun(lesson,i,state,line)
    assert.deepEqual(state,before,line)
    assert.equal(result.passed,passes,no+' · '+name+' · '+line+' · '+result.advice)
    if(!passes)assert.ok(result.advice,line)
    state=result.state
    return result
  }
  return {step,run,ok:line=>run(line,true),get state(){return state},
    next:()=>workEnter(lesson,i+1,state),panels:()=>JSON.stringify(lesson.panels(state))}
}

test('8 · ранняя выдача прав не лишает ученика исходного замера',()=>{
  const entry=at(8,'Новый сеанс')
  entry.run('sudo usermod -aG sudo photoadmin')
  entry.ok()
  const check=at(8,'Доступ до изменения',entry.next())
  assert.match(check.run('sudo whoami').advice,/Восстановить по примеру/)
  assert.match(at(8,'Доступ до изменения').ok().out,/sudoers/)
  assert.equal(at(8,'Сравни с отказом').ok().out,'root')
})
test('8 · сохранить старые группы и проверить пароль без смены',()=>{
  const group=at(8,'Добавь группу')
  assert.match(group.run('sudo usermod -G sudo photoadmin').advice,/-a/)
  assert.ok(group.step.parts.some(([part])=>part==='-a'))
  assert.ok(group.step.parts.some(([part])=>part==='-G'))
  group.ok()
  const session=at(8,'Кто остался в оболочке')
  for(const key of ['-Gn','-nG'])assert.match(session.ok('id '+key).out,/photoadmin sudo/)
  const root=at(8,'Не открывай вход root')
  root.run('sudo passwd root')
  for(const key of ['--status','-S'])assert.match(root.ok('sudo passwd '+key+' root').out,/^root L /)
})
test('8 · другая заявка сохраняет обе группы редактора без выдачи sudo',()=>{
  const role=at(8,'Доступ к каталогу')
  role.run('sudo usermod -aG sudo editor')
  role.run('sudo usermod -G catalog editor')
  role.ok()
  const verify=at(8,'Проверь редактора',role.next())
  verify.run('groups')
  assert.match(verify.ok('id -nG editor').out,/photos catalog/)
})
test('9 · проверка группы, созданной заранее, и учётка с точкой',()=>{
  const view=at(9,'Смена перед съёмкой')
  view.run('sudo groupadd developers')
  view.ok()
  const group=at(9,'Одна группа на команду',view.next())
  assert.match(group.run(group.step.cmd).advice,/getent/)
  assert.match(group.ok('getent group developers').out,/^developers:/)
  at(9,'Одна группа на команду').run('getent group developers')
  const create=at(9,'Новая учётка')
  create.run('sudo adduser aslan.a')
  create.ok('sudo adduser --allow-bad-names aslan.a')
  at(9,'Новая учётка').ok('sudo useradd -m aslan.a')
})
test('9 · объяснение обеих промежуточных записей',()=>{
  for(const [name,next] of [['Не затри первую строку',/Саид/],['Оба подтверждения',/срок/i]]){
    const t=at(9,name),[a,b]=t.step.cmd.split(' && ')
    assert.match(t.run(a).advice,next)
    t.ok(b)
  }
})
test('9 · на проверке важны все пять блоков, их порядок и фактические данные',()=>{
  const t=at(9,'Прочитай отчёт')
  t.run('groups aslan.a > ~/hr_report.txt')
  for(let i=0;i<4;i++)t.run('groups leila.m >> ~/hr_report.txt')
  assert.match(t.run(t.step.cmd).advice,/Саид|отчёт|начал/i)
  const complete=at(9,'Прочитай отчёт')
  for(let j=0;j<5;j++){
    const broken=structuredClone(complete.state)
    broken.report[j]+=' extra'
    at(9,'Прочитай отчёт',broken).run(t.step.cmd)
  }
  assert.match(complete.ok().out,/Account expires.*1970/)
  const note=at(9,'Итог для отдела кадров')
  note.run('echo "Пароль Руслана действует" >> ~/hr_report.txt')
  assert.match(note.ok().state.report.at(-1),/заблокирован/)
})
test('10 · отказ получен от нужной роли на новой фотографии',()=>{
  const t=at(10,'Воспроизведи сбой')
  for(const role of ['nobody','lena'])assert.match(t.run('sudo -u '+role+' touch gallery/photo.jpg').out,/Permission denied/)
  assert.match(t.ok().out,/Permission denied/)
})
test('10 · смена владельца или режима отменяет пробу, новую запись нужно подтвердить',()=>{
  for(const change of ['sudo chmod 700 gallery','sudo chgrp web-team gallery']){
    const t=at(10,'Проверка снаружи')
    t.run(change)
    assert.doesNotMatch(t.panels(),/Запись в галерею","Проверена/)
    assert.match(t.run('sudo -u www-data touch gallery/photo.jpg').out,/Permission denied/)
    assert.match(t.panels(),/Запись в галерею","[^"]*отказ/i)
    assert.match(t.run(t.step.cmd).advice,/галере|gallery/i)
    t.run('sudo chown lena:uploads gallery')
    t.run('sudo chmod 775 gallery')
    t.run(t.step.cmd)
    t.run('sudo -u www-data touch gallery/photo.jpg')
    t.ok()
  }
})
test('11 · новый сеанс нужен при создании, повторный touch маску не применяет',()=>{
  for(const name of ['Проба Лейлы','Проверь на новом файле']){
    const t=at(11,name)
    assert.match(t.run(t.step.cmd.replace('-iu','-u')).advice,/сеанс|вход/)
    assert.match(t.run(t.step.cmd).advice,/Вернуть шаг к началу/)
    at(11,name).ok()
  }
})
test('11 · отказ при закрытом каталоге не доказывает режим файла',()=>{
  for(const name of ['Попробуй дописать строку','Закрой жалобу','Тот же коллега']){
    const t=at(11,name)
    t.run('sudo chmod 700 /srv/team')
    const no=t.run(t.step.cmd)
    assert.match(no.out,/Permission denied/)
    assert.match(no.advice,/вход|проход/)
    t.run('sudo chmod 2770 /srv/team')
    t.ok()
  }
})
test('11 · два повтора записи ok с переводом строки дают 6 байт',()=>{
  for(const name of ['Закрой жалобу','Тот же коллега']){
    const t=at(11,name),file=t.step.cmd.split(' ').at(-1).slice(0,-1)
    const list=()=>t.run('ls -l '+file).out
    assert.match(list(),/developers 0 /)
    t.ok()
    assert.match(list(),/developers 3 /)
    t.ok()
    assert.match(list(),/developers 6 /)
  }
})
test('11 · оба участника читают профиль, защита от удаления требует доступа к папке',()=>{
  const mask=at(11,'Новая сессия Лейлы')
  const noShell=mask.run('sudo -u leila umask')
  assert.equal(noShell.out,'')
  assert.match(noShell.advice,/оболочк/)
  assert.equal(mask.ok('sudo -i -u leila umask').out,'0007')
  const t=at(11,'Кто читает профиль')
  t.run('sudo -u leila cat /etc/profile.d/drafts.sh')
  assert.match(t.ok().out,/umask 0?007/)
  const sticky=at(11,'Саид проверяет защиту')
  sticky.run('sudo chmod 1700 /srv/builds')
  sticky.run(sticky.step.cmd)
  sticky.run('sudo chmod 1770 /srv/builds')
  sticky.ok()
})
test('12 · отказ Вере на существующем файле не доказывает запрет создания test.txt',()=>{
  const t=at(12,'Должно быть запрещено')
  for(const path of ['code/app.py','code/other.txt'])assert.match(t.run('sudo -u design_vera touch '+path).out,/Permission denied/)
  assert.match(t.ok('sudo -u design_vera touch /srv/daymayr/code/test.txt').out,/Permission denied/)
})
test('12 · после первой пробы Анны назван оставшийся отдел в обоих порядках',()=>{
  for(const reverse of [false,true]){
    const t=at(12,'Проверь Анну в обоих отделах')
    const commands=t.step.cmd.split(' && ')
    const [a,b]=reverse?commands.reverse():commands
    assert.match(t.run(a).advice,reverse?/code/:/design/)
    t.ok(b)
    assert.match(t.panels(),/Анна.*code.*design/)
  }
})
test('12 · 037 не даёт группе прохода, при входе нужен абсолютный путь',()=>{
  const mask=at(12,'Профиль стажёра')
  assert.match(mask.step.text,/пап|каталог/)
  assert.match(mask.run('037').advice,/0740.*0750|0750.*0740/)
  mask.ok('0027')
  const file=at(12,'Испытай новый профиль')
  assert.match(file.run('sudo -iu intern_max touch design/draft.txt').advice,/домашн|абсолютн/)
  file.ok('sudo -i -u intern_max touch /srv/daymayr/design/draft.txt')
  const wrong=at(12,'Испытай новый профиль')
  wrong.run('sudo -u intern_max touch design/draft.txt')
  assert.match(wrong.run(file.step.cmd).advice,/Вернуть шаг к началу/)
  const list=at(12,'Сдача папок')
  list.run('ls -l /srv/daymayr')
  for(const flags of ['-l -a','-a -l','-al','-la','-l --all','--all -l'])list.ok('ls '+flags+' /srv/daymayr')
})

test('13 · снимок показывает обе разницы и обновляется заменой',()=>{
  const purge=at(13,'Убери и настройки')
  purge.run('sudo apt remove nano')
  assert.match(purge.panels(),/лишн[^"]*nano/i)
  purge.ok()
  const add=at(13,'Добавь монитор')
  assert.doesNotMatch(add.panels(),/нет atop/)
  add.ok()
  assert.match(add.panels(),/лишн[^"]*nano[^"]*нет atop|нет atop[^"]*лишн[^"]*nano/i)
  const update=at(13,'Обнови отчёт')
  for(const prefix of ['','sudo ']){
    const res=update.run(prefix+'apt list --installed >> ~/my_packages.txt')
    assert.match(res.advice,/замен|допис/)
    assert.doesNotMatch(res.advice,/sudo/)
  }
  update.ok()
  assert.match(update.panels(),/совпадает/)
})
test('13 · база установленных пакетов, версия системы и отклик сервера',()=>{
  const t=at(13,'Проверь установку')
  t.run('apt show atop')
  t.run('apt list --installed lighttpd')
  for(const line of ['apt list --installed','apt list --installed atop','dpkg -l | grep atop'])assert.match(t.ok(line).out,/atop/)
  const http=at(13,'Ответ пробного сайта')
  http.run('systemctl status lighttpd')
  assert.match(http.ok().out,/Server: lighttpd/)
  const version=at(13,'Какая система')
  version.run('cat ~/my_packages.txt')
  assert.match(version.ok().out,/VERSION_ID="12"/)
})
test('14 · сначала четыре пакета, затем только три и лишь после сравнения ноль',()=>{
  const t=at(14,'Только метапакет')
  for(const targets of ["'exim4*'",'exim4 exim4-base exim4-config exim4-daemon-light']){
    assert.match(t.run('sudo apt purge '+targets).advice,/метапакет/)
    assert.match(t.panels(),/установлено","4"/)
  }
  t.ok()
  assert.match(t.panels(),/установлено","3"/)
  const left=at(14,'Кто остался',t.next())
  left.run("sudo apt purge 'exim4*'")
  left.run('dpkg -l exim4')
  assert.equal(left.ok("dpkg -l 'exim4*'").out.split('\n').length,3)
  const finish=at(14,'Заверши перенос почты',left.next())
  at(14,'Заверши перенос почты',left.next()).ok("sudo apt purge 'exim4*'")
  assert.match(finish.run('sudo apt remove exim4-base exim4-config exim4-daemon-light').advice,/rc|настройк/)
  finish.ok()
  const verify=at(14,'Проверь всю группу',finish.next())
  verify.run("apt list --installed 'exim4*'")
  verify.ok("dpkg -l 'exim4*'")
  assert.match(verify.panels(),/установлено","0"/)
})
test('15 · статус с --now не становится снимком после загрузки',()=>{
  const start=at(15,'Подготовь второй сайт')
  start.ok('sudo systemctl enable --now learning.service')
  const before=at(15,'Проверка настройки',start.next())
  const save='systemctl status learning.service --no-pager >> ~/learning_report.txt'
  assert.match(before.run(save).advice,/загрузк/)
  assert.match(before.panels(),/1 из 2/)
  before.ok()
  const after=at(15,'После загрузки',before.next())
  after.run('systemctl is-active learning')
  after.run('systemctl status learning.service')
  after.run(save.replace('>>','>'))
  after.ok(save)
  assert.match(after.panels(),/2 из 2/)
  assert.match(after.panels(),/disabled.*inactive.*enabled.*active/)
})
test('15 · load average объяснён, замер без сохранения не попадает в отчёт',()=>{
  const t=at(15,'Нагрузка'), info=t.step.text+JSON.stringify(t.step.parts)
  assert.match(info,/непрерываем/)
  assert.match(info,/1, 5 и 15/)
  t.run('uptime')
  t.ok()
  const unit=at(15,'Черновик для каталога')
  unit.run(unit.step.cmd.replace('preview','root'))
  unit.run(unit.step.cmd.replace('8081','8080'))
  unit.ok()
  const show=at(15,'Сверь черновик',unit.next())
  show.run('cat /etc/systemd/system/learning.service')
  assert.match(show.ok().out,/User=preview.*WorkingDirectory=.*ExecStart=.*8081/s)
})
test('16 · ошибочное поле и неуспешная проверка не применяют изменения',()=>{
  const t=at(16,'Исправь вторую строку')
  for(const name of ['worker_process','worker_proces']){
    const r=t.run(name+'|auto')
    assert.equal(r.field,'directive')
    assert.match(r.advice,/processes/)
    assert.doesNotMatch(r.advice,/кнопк|подсказк/i)
  }
  t.run('worker_processes|4')
  t.ok()
  const invalid=at(16,'Прочти результат теста',models[20].start)
  assert.match(invalid.run('sudo nginx -t&&sudo systemctl reload nginx').out,/failed/)
  assert.equal(invalid.state.tested,false)
  const valid=at(16,'Прочти результат теста')
  valid.run('nginx -t')
  valid.ok()
})
test('16 · условное применение с пробелами и без, отдельный успешный тест',()=>{
  const t=at(16,'Примени после проверки')
  t.run('sudo systemctl reload nginx')
  assert.match(t.run('sudo nginx -t').advice,/примен|перечит/i)
  t.ok('sudo systemctl reload nginx')
  for(const op of ['&&',' && ','&& ',' &&']){
    for(const reload of ['sudo nginx -s reload','sudo systemctl reload nginx.service']){
      const pair=at(16,'Примени после проверки')
      pair.ok('sudo nginx -t'+op+reload)
    }
  }
})
test('16 · отдельная примерочная требует кодировку, ссылку, свежий тест и тело страницы',()=>{
  const t=at(16,'Страница примерочной')
  t.run(t.step.cmd.replace('UTF-8','UTF-16'))
  t.ok()
  const link=at(16,'Подключи примерочную',t.next())
  link.run(link.step.cmd.replace('sites-enabled','sites-available'))
  link.ok()
  const reload=at(16,'Открой примерочную',link.next())
  assert.equal(reload.step.help,'alone')
  reload.run('sudo systemctl reload nginx')
  reload.ok()
  const body=at(16,'Проверка примерочной',reload.next())
  body.run('curl -I http://localhost:8081/')
  body.run('curl http://localhost/')
  assert.match(body.ok().out,/UTF-8.*Примерочная/s)
})

test('17 · выходной файл нельзя читать в том же перенаправлении',()=>{
  const t=at(17,'Проверь, что получит Амина')
  for(const cmd of ['cat ~/errors.log > ~/errors.log','grep ERROR ~/errors.log >/home/student/errors.log','sudo grep ERROR access.log > ./access.log']){
    const before=structuredClone(t.state)
    assert.match(t.run(cmd).advice,/обнул|исходн/)
    assert.deepEqual(t.state,before)
  }
  assert.equal(t.ok().out.split('\n').length,2)
  at(17,'Отчёт под своим именем').ok('sudo grep -F ERROR access.log > ~/errors.log')
})
test('17 · неверная запись названа сразу, восстановление без потери второй выборки',()=>{
  const t=at(17,'Новая заявка')
  assert.match(t.run('sudo grep WARNING access.log > ~/errors.log').advice,/errors\.log/)
  assert.match(t.run(t.step.cmd).advice,/errors\.log/)
  t.ok('sudo grep -F ERROR access.log > ~/errors.log')
  const count=at(17,'Сколько предупреждений',t.next())
  count.run('wc -l ~/errors.log')
  assert.match(count.ok().out,/^2 /)
})
test('18 · статус и адрес отделены от таких же чисел в запросе',()=>{
  const code=at(18,'Отдели код от имени')
  const loose=code.run("grep -E '403|404' ~/project/access.log")
  assert.match(loose.out,/coat-404/)
  for(const cmd of ["grep '\" 40[34] ' ~/project/access.log","awk '$9 == 403 || $9 == 404' ~/project/access.log"]){
    const precise=code.ok(cmd)
    assert.equal(precise.out.split('\n').length,2)
    assert.doesNotMatch(precise.out,/coat-404/)
  }
  const ip=at(18,'Один ли это адрес')
  assert.match(ip.run('grep 42 ~/project/access.log').out,/GET \/\S*42/)
  ip.run("grep '192\\.0\\.2\\.42 ' ~/project/access.log")
  assert.ok(ip.ok().out.split('\n').every(row=>row.startsWith('192.0.2.42 ')))
})
test('18 · расширение с точкой, только пути, без потери повторных запросов',()=>{
  const t=at(18,'Картинки для каталога')
  const wrong=t.run("awk '{print $7}' ~/access.log | grep '.jpeg$' > ~/jpeg_images.txt")
  assert.match(wrong.state.files['jpeg_images.txt'].join(' '),/Xjpeg/)
  assert.match(wrong.advice,/точк/)
  const right=t.ok("awk '$7 ~ /\\.jpeg$/ {print $7}' ~/access.log > ~/jpeg_images.txt")
  const rows=right.state.files['jpeg_images.txt']
  assert.ok(rows.every(v=>v.endsWith('.jpeg')))
  assert.ok(rows.length>new Set(rows).size)
  const count=at(18,'Вся ли выгрузка')
  count.run('wc -l ~/project/access.log')
  assert.match(count.ok().out,/^9 /)
})
test('18 · обращение к похожему файлу и потеря повторных IP меняют отчёт',()=>{
  const pdf=at(18,'Доступ к документу')
  pdf.run("grep '/docs/secret.pdf ' ~/access.log > ~/secret_access.log")
  assert.equal(pdf.ok().state.files['secret_access.log'].length,3)
  const bots=at(18,'Каждое обращение робота')
  bots.run("grep CrawlerBot ~/access.log | awk '{print $1}' | sort -u > ~/crawler_ips.txt")
  assert.equal(bots.ok().state.files['crawler_ips.txt'].length,4)
})
test('19 · совпадение байтов не исправляет перепутанные имена копий',()=>{
  const log='data/raw/events.log',stats='data/raw/metrics.txt'
  const a='data/archive/events_2024-01-15.log',b='data/archive/metrics_2024-01-15.txt'
  for(const [name,from,to,wrong] of [['Сверь копию по байтам',log,a,b],['Вторая сверка',stats,b,a]]){
    const t=at(19,name)
    t.run('cp '+stats+' '+a)
    t.run('cp '+log+' '+b)
    assert.match(t.run('cmp '+from+' '+wrong).advice,/имен|назначен/)
    t.run('diff '+wrong+' '+from)
    t.run('cmp '+from+' '+to)
    t.run('cp '+stats+' '+b)
    t.run('cp '+log+' '+a)
    t.ok('cmp '+to+' '+from)
    t.ok('diff '+from+' '+to)
  }
})
test('19 · счёт строк и защита исходной последовательности событий',()=>{
  const day=at(19,'События, а не слова')
  day.run('grep -cF WARNING data/raw/events.log')
  assert.equal(day.ok('grep -cF ERROR data/raw/events.log').out,'3')
  const late=at(19,'После закрытия')
  assert.equal(late.run('grep -o ERROR data/raw/evening.log | wc -l').out,'3')
  assert.equal(late.ok('grep ERROR data/raw/evening.log | wc -l').out,'2')
})
test('19 · заготовки и многострочная настройка следующей смены',()=>{
  const files=at(19,'Утренняя смена')
  files.run('touch scripts/morning.sh')
  files.ok('touch reports/morning.txt')
  const config=at(19,'Две строки настроек',files.next())
  config.run(config.step.cmd.replace('%s\\n','%s'))
  config.run(config.step.cmd.replace('morning.env','config.env'))
  config.ok()
  const check=at(19,'Проверь заготовку',config.next())
  check.run('cat scripts/config.env')
  assert.equal(check.ok().out.split('\n').length,2)
})

test('19 · после возврата к настройкам совет называет испорченный вечерний отчёт',()=>{
  const step='Проверь заготовку',save='grep ERROR data/raw/evening.log > reports/evening.txt'
  for(const line of [save.replace('grep','grep -c'),save.replace('ERROR','WARNING')]){
    const changed=at(19,step).run(line)
    const back=at(19,step,structuredClone(changed.state))
    assert.match(back.run('cat scripts/morning.env').advice,/reports\/evening\.txt.*ERROR/)
    back.run(save)
    back.ok('cat scripts/morning.env')
  }
})

test('8 · после выхода из вложенного сеанса проверяют нужного человека',()=>{
  const t=at(8,'Доступ до изменения')
  t.run('exit')
  assert.match(t.run(t.step.cmd).advice,/photoadmin/)
  t.run('sudo -iu photoadmin')
  t.ok()
})
test('10 · более ранний chmod не мешает верно назначить владельца',()=>{
  for(const [name,path,mode] of [['Верни страницу Лене','index.html','644'],['Раздели роли','gallery','775']]){
    const t=at(10,name)
    t.run('sudo chmod '+mode+' '+path)
    t.ok()
  }
  const inside=at(10,'Проверка изнутри')
  assert.match(inside.run('groups rita').out,/web-team/)
  assert.deepEqual(inside.run('sudo usermod -aG uploads rita').state.users.rita,['rita','web-team'])
  inside.run('sudo -u www-data test -x backup.sh')
  assert.match(inside.ok().out,/код выхода 0/)
})
test('11 · преждевременная правка объяснена, защита не может исчезнуть перед сдачей',()=>{
  const t=at(11,'Попробуй дописать строку')
  t.run('sudo chmod g+w /srv/team/cart.js')
  assert.match(t.run(t.step.cmd).advice,/групп|запис/)
  t.run('sudo chmod g-w /srv/team/cart.js')
  t.ok()
  const end=at(11,'Только чтение')
  end.run('sudo chmod 770 /srv/builds')
  end.run(end.step.cmd)
  end.run('sudo chmod +t /srv/builds')
  end.ok()
})
test('15 · сохранённый заранее замер можно подтвердить чтением файла',()=>{
  const t=at(15,'Нагрузка')
  t.run('free -h >> ~/learning_report.txt')
  t.ok()
  const next=at(15,'Доступная память',t.next())
  assert.match(next.run(next.step.cmd).advice,/прочти|покажи/i)
  assert.equal(next.ok('cat ~/learning_report.txt').out.match(/Mem:/g).length,1)
})
test('17 · создание каталога заранее можно подтвердить просмотром',()=>{
  const prev=at(17,'Записи прошлых дней')
  prev.run('sudo mkdir old_logs')
  prev.ok()
  const t=at(17,'Папка для упаковки',prev.next())
  assert.match(t.run(t.step.cmd).advice,/ls|покажи/)
  t.ok('ls old_logs')
})

test('15 · инструкция для повторения включает полномочия администратора',()=>{
  const t=at(15,'Как повторить настройку')
  assert.match(t.run(t.step.cmd.replace('sudo ','')).advice,/sudo/)
  t.ok('echo "sudo systemctl --now enable learning" >> ~/learning_report.txt')
})
test('19 · при повторной сверке видна именно испорченная копия',()=>{
  const verify=at(19,'Вторая сверка')
  verify.run('cp data/raw/metrics.txt data/archive/events_2024-01-15.log')
  assert.match(verify.run(verify.step.cmd).advice,/events_2024-01-15/)
  verify.run('cp data/raw/events.log data/archive/events_2024-01-15.log')
  verify.ok()
})
test('19 · строки настроек можно сохранить по одной без потери первой',()=>{
  const t=at(19,'Две строки настроек')
  t.run('echo "SHIFT=morning" > scripts/morning.env')
  t.run('echo "DEST=./reports" > scripts/morning.env')
  assert.match(t.run('echo SHIFT=morning > scripts/morning.env').advice,/допиши/i)
  t.ok('echo DEST=./reports >> scripts/morning.env')
})

test('8 · sudo меняет имя на одну команду, полный id подтверждает обе группы редактора',()=>{
  const t=at(8,'Чья это смена')
  assert.equal(t.run('sudo whoami').out,'root')
  assert.equal(t.ok().out,'student')
  const role=at(8,'Доступ к каталогу')
  role.ok('sudo gpasswd -a editor catalog && id -Gn editor')
  const check=at(8,'Проверь редактора',role.next())
  check.run('id student')
  assert.equal(check.ok('id -Gn editor').out,'editor photos catalog')
  const full=check.ok('id editor').out
  assert.match(full,/uid=\d+\(editor\).*groups=.*\(photos\).*\(catalog\)/)
  assert.doesNotMatch(full,/sudo/)
})
test('9 · группы двух коллег в одной команде дают те же строки и сохраняют обе роли Лейлы',()=>{
  const pair=at(9,'Не затри первую строку'),single=at(9,'Не затри первую строку')
  single.ok()
  const combined=pair.ok('groups leila.m said.i >> hr_report.txt && cat hr_report.txt')
  assert.deepEqual(pair.state.report,single.state.report)
  assert.match(combined.out,/leila\.m : leila\.m managers developers\nsaid\.i : said\.i interns$/)
  const proof=at(9,'Оба подтверждения',pair.next())
  proof.ok()
  at(9,'Прочитай отчёт',proof.next()).ok()
  for(const order of ['said.i leila.m','leila.m leila.m']){
    const wrong=at(9,'Не затри первую строку')
    const result=wrong.run('groups '+order+' >> hr_report.txt')
    assert.match(result.advice,/запись/)
    assert.equal(result.state.report.length,3)
    wrong.ok('groups aslan.a leila.m said.i > hr_report.txt')
  }
})
test('10 · слеш у файла не меняет ни режим, ни владельца, ни группу',()=>{
  const t=at(10,'Личные настройки'),start=t.state
  for(const cmd of ['sudo chmod 600 settings.php/','sudo chown root ./settings.php/','sudo chgrp uploads settings.php//','ls -ld settings.php/']){
    const fail=t.run(cmd)
    assert.match(fail.out,/Not a directory/)
    assert.deepEqual(t.state,start)
    assert.match(t.run('ls -l settings.php').out,/^-rw-r--r-- /)
  }
  assert.match(t.ok('sudo chmod 0600 ./settings.php && ls -l settings.php').out,/^-rw------- /)
  at(10,'Разреши добавлять фото').ok('sudo chmod 775 ./gallery/')
  const team=at(11,'Исправь существующий файл')
  team.run('sudo chmod g+w /srv/team/cart.js/')
  team.ok()
})
test('11 · цифры в терминале не меняют профиль, в форме нельзя выполнить команду',()=>{
  const create=at(11,'Проба Лейлы')
  create.run('007')
  assert.equal(create.run('sudo -iu leila umask').out,'0022')
  create.ok()
  assert.equal(create.state.files['/srv/team/cart.js'][2],'644')
  const edit=at(11,'Настрой новые файлы'),before=edit.state
  edit.run('sudo chmod 700 /srv/team')
  edit.run('umask 007')
  assert.deepEqual(edit.state,before)
  edit.ok('0007')
  const after=at(11,'Новая сессия Лейлы',edit.next())
  assert.ok(after.run('007').bad)
  assert.equal(after.ok().out,'0007')
  assert.equal(after.state.files['/srv/team/cart.js'][2],'664')
})
test('12 · профиль Максима меняется только в форме и применяется при входе',()=>{
  const t=at(12,'Два отдела перед запуском')
  t.run('027')
  assert.equal(t.run('sudo -iu intern_max umask').out,'0022')
  t.ok()
  const edit=at(12,'Профиль стажёра'),before=edit.state
  edit.run('sudo chmod 750 docs')
  assert.deepEqual(edit.state,before)
  edit.ok('027')
  const draft=at(12,'Испытай новый профиль',edit.next())
  assert.ok(draft.run('0027').bad)
  assert.equal(draft.run('sudo -i -u intern_max umask').out,'0027')
  draft.ok()
  assert.equal(draft.state.files['design/draft.txt'][2],'640')
})
test('12 · документацию могут читать и открывать все, изменять может только root',()=>{
  const t=at(12,'Открой макеты и общий раздел')
  t.run('sudo chmod 750 docs')
  assert.match(t.run('sudo chmod 775 design shared').advice,/docs.*вход/)
  assert.match(t.step.text,/docs.*остальн.*чтени.*вход/i)
  t.ok('sudo chmod 755 docs')
})
test('12 · одна проба Анны с двумя путями сохраняет оба результата, включая частичный отказ',()=>{
  const name='Проверь Анну в обоих отделах'
  const separate=at(12,name)
  separate.ok()
  for(const cmd of ['sudo -u dev_anna touch code/main.py design/review.txt',
    'sudo -u dev_anna touch ./design/review.txt /srv/daymayr/code/main.py',
    'sudo -iu dev_anna touch /srv/daymayr/code/main.py /srv/daymayr/design/review.txt']){
    const t=at(12,name)
    assert.deepEqual(t.ok(cmd).state.files,separate.state.files)
  }
  const t=at(12,name)
  t.run('sudo chmod 755 design')
  const partial=t.run('sudo -u dev_anna touch design/review.txt code/main.py')
  assert.match(partial.out,/design\/review.txt.*Permission denied/)
  assert.equal(t.state.files['code/main.py'][0],'dev_anna')
  assert.equal(t.state.files['design/review.txt'],undefined)
  t.run('sudo chmod 775 design')
  t.ok('sudo -u dev_anna touch code/main.py design/review.txt')
})
test('12 · путь к папке не подходит вместо логина, группы или режима',()=>{
  const view=at(12,'Два отдела перед запуском')
  view.run('groups /srv/daymayr/dev_anna')
  const role=at(12,'Добавь вторую роль')
  role.run('sudo usermod -aG /srv/daymayr/designers dev_anna')
  role.run('sudo usermod -aG designers /srv/daymayr/dev_anna')
  assert.deepEqual(role.state.users.dev_anna,['dev_anna','developers'])
  const rights=at(12,'Открой макеты и общий раздел')
  rights.run('sudo chmod /srv/daymayr/775 design shared')
  rights.ok('sudo chmod 775 /srv/daymayr/design/ ./shared')
  at(12,'Сверь результат').ok('ls -l /srv/daymayr/design/draft.txt')
})

test('13 · описание Lighttpd и первый ответ сайта можно понять до проверки службы',()=>{
  const first=at(13,'Первый кандидат')
  assert.match(first.ok('sudo apt show nginx').out,/Description: .*web/)
  const second=at(13,'Второй кандидат',first.next())
  assert.match(second.ok().out,/minimal memory footprint/)
  assert.match(second.step.text,/minimal memory footprint.*памят/)
  const install=at(13,'Подними пробную витрину')
  install.ok()
  assert.match(install.panels(),/HTTP 200.*успеш/)
  const verify=at(13,'Контрольный экземпляр')
  const stale=at(13,'Что попало в снимок').state.report
  at(13,'Контрольный экземпляр',{...verify.state,report:stale}).run(verify.step.cmd)
  verify.ok()
})
test('14 · dpkg очищает только точные имена, шаблон остаётся в запросах списка и у apt',()=>{
  const t=at(14,'Заверши перенос почты'),initial=t.state
  for(const option of ['-P','--purge']){
    for(const pattern of ["'exim4*'",'"exim4*"','exim4*',"exim4-base 'exim4*'"]){
      const res=t.run('sudo dpkg '+option+' '+pattern)
      assert.match(res.advice,/dpkg.*имен/)
      assert.deepEqual(t.state,initial)
      assert.equal(t.run('dpkg -l | grep exim4').out.split('\n').length,3)
    }
    at(14,'Заверши перенос почты').ok('sudo dpkg '+option+' exim4-daemon-light exim4-config exim4-base')
  }
  t.run('sudo dpkg -P -y exim4-base exim4-config exim4-daemon-light')
  assert.deepEqual(t.state,initial)
  t.ok("sudo apt purge 'exim4*'")
  const list=at(14,'Проверь всю группу',t.next())
  assert.match(list.ok("dpkg-query -l 'exim4*'").out,/no packages/)
  at(14,'Убери остаток').ok('sudo dpkg --purge mc')
})
test('15 · черновик указывает ошибочное поле и сохраняется только на экране формы',()=>{
  const t=at(15,'Черновик для каталога'),initial=t.state
  for(const [wrong,key] of [['root|/srv/samples|/usr/bin/python3 -m http.server 8081','User'],
    ['preview|/srv|/usr/bin/python3 -m http.server 8081','WorkingDirectory'],
    ['preview|/srv/samples|/usr/bin/python3 -m http.server 8080','ExecStart']]){
    assert.ok(t.run(wrong).advice.includes(key))
    assert.deepEqual(t.state,initial)
  }
  const before=at(15,'Проверка со стороны продавца')
  before.run(t.step.cmd)
  assert.equal(before.state.draft,'')
  t.ok()
  const check=at(15,'Сверь черновик',t.next())
  assert.match(check.ok().out,/ExecStart=\/usr\/bin\/python3 -m http\.server 8081/)
  assert.match(check.run('systemctl status nginx').out,/Loaded: .*enabled/)
})
test('16 · ls сохраняет цель ссылки и размер, чтение через ссылку и reload работают',()=>{
  const enabled='/etc/nginx/sites-enabled/'
  const copy=at(16,'Сохрани исходник')
  copy.ok(copy.step.cmd.replace('cp ','cp -n '))
  for(const from of ['../sites-available/fitting.conf','/etc/nginx/sites-available/fitting.conf']){
    const t=at(16,'Подключи примерочную')
    const result=t.ok('sudo ln -s '+from+' '+enabled+' && ls -l '+enabled)
    const link=result.out.split('\n').at(-1)
    assert.ok(link.endsWith('fitting.conf -> '+from),link)
    assert.ok(link.includes('root root '+from.length+' '),link)
    const reload=at(16,'Открой примерочную',t.next())
    assert.match(reload.run('cat '+enabled+'fitting.conf').out,/listen 8081/)
    reload.run('sudo systemctl reload nginx')
    reload.ok()
    const page=at(16,'Проверка примерочной',reload.next())
    assert.equal(page.run('ls -l '+enabled).out,result.out)
    assert.match(page.ok().out,/Примерочная открыта/)
  }
})

test('17 · оболочка обнуляет прежний отчёт до отказа grep, нужны обе выборки',()=>{
  const t=at(17,'Новая заявка')
  const original=t.state.files['~/errors.log']
  assert.equal(original.length,2)
  const denied=t.run('grep WARNING access.log > ~/errors.log')
  assert.match(denied.out,/Permission denied/)
  assert.match(denied.advice,/errors\.log.*обнул|обнул.*errors\.log/i)
  assert.deepEqual(t.state.files['~/errors.log'],[])
  assert.equal(t.run('cat ~/errors.log').out,'')
  assert.match(t.run(t.step.cmd).advice,/errors\.log/)
  assert.match(t.run('wc -l ~/warnings.log').out,/^2 /)
  at(17,'Сколько предупреждений',t.state).run('wc -l ~/warnings.log')
  t.ok('sudo cat access.log | grep ERROR > ~/errors.log && cat ~/errors.log')
  assert.deepEqual(t.state.files['~/errors.log'],original)
  at(17,'Сколько предупреждений',t.next()).ok()
})
test('17 · отказ до открытия выхода, пустой конвейер и счётчик различимы',()=>{
  const t=at(17,'Новая заявка'),original=t.state
  t.run('sudo wc -l < access.log > ~/errors.log')
  assert.deepEqual(t.state,original)
  t.run('grep WARNING access.log > warnings.log')
  assert.deepEqual(t.state,original)
  t.run('cat access.log | grep WARNING > /home/student/warnings.log')
  assert.deepEqual(t.state.files['~/warnings.log'],[])
  const zero=t.run('cat access.log | wc -l > ~/warnings.log')
  assert.match(zero.out,/Permission denied/)
  assert.doesNotMatch(zero.out,/\n0/)
  assert.deepEqual(t.state.files['~/warnings.log'],['0'])
  t.ok()
})
test('17 · слеш допустим у временной папки, но не у журналов или архива',()=>{
  const move=at(17,'Отдели старые файлы'),before=move.state
  move.run('sudo mv *.log.*.gz/ old_logs/')
  assert.deepEqual(move.state,before)
  move.ok()
  const pack=at(17,'Один архив',move.next())
  pack.run('sudo tar -czf archived_logs.tar.gz/ old_logs/')
  assert.equal(pack.state.archive,null)
  pack.ok()
  const list=at(17,'Что внутри',pack.next())
  list.run('sudo tar -tzf archived_logs.tar.gz/')
  assert.equal(list.state.checked,false)
  list.ok()
})
test('17 · отказ в конце цепочки отменяет зачёт и показывает пустой файл',()=>{
  const t=at(17,'Новая заявка')
  t.run(t.step.cmd+' && grep ERROR access.log > ~/errors.log')
  assert.deepEqual(t.state.files['~/errors.log'],[])
  assert.match(t.panels(),/errors\.log","[^"]*0 строк/)
  t.ok('sudo grep ERROR access.log > ~/errors.log && wc -l ~/warnings.log')
})
test('18 · имя снимка и код показаны отдельно, обе перестановки кодов дают те же запросы',()=>{
  const t=at(18,'Отдели код от имени')
  const rows=t.ok("grep -E '\" (404|403) ' ~/project/access.log").out
  assert.equal(t.ok("grep -E '\" (403|404) ' ~/project/access.log").out,rows)
  assert.match(t.run("grep -E ' (404|403) ' ~/project/access.log").out,/" 200 403 /)
  assert.doesNotMatch(rows,/coat-404/)
  assert.match(t.panels(),/coat-404\.jpeg[^"]*","HTTP 200/)
})
test('18 · оболочка снимает одну обратную черту вне кавычек, grep видит любой символ',()=>{
  const t=at(18,'Картинки для каталога')
  const save=pattern=>"awk '{print $7}' access.log | grep "+pattern+' > jpeg_images.txt'
  const images=()=>t.state.files['jpeg_images.txt']
  t.run(save("'.jpeg$'"))
  const four=images()
  assert.equal(four.length,4)
  assert.equal(four.at(-1),'/images/pocketXjpeg')
  assert.match(t.run(save('\\.jpeg$')).advice,/кавыч/)
  assert.deepEqual(images(),four)
  for(const pattern of ["'\\.jpeg$'",'"\\.jpeg$"','\\\\.jpeg$','"[.]jpeg$"']){
    t.ok(save(pattern))
    assert.deepEqual(images(),['/images/coat.jpeg','/images/coat.jpeg','/images/blue.jpeg'])
  }
  at(18,'Перед отправкой',t.next()).ok()
})
test('18 · повторная запись неточного отбора снимает зачёт, чтение не снимает',()=>{
  const t=at(18,'Картинки для каталога')
  t.run(t.step.cmd+' && '+t.step.cmd.replace("'\\.jpeg$'","\\.jpeg$"))
  assert.equal(t.state.files['jpeg_images.txt'].length,4)
  const file=t.ok(t.step.cmd+' && cat ~/jpeg_images.txt')
  assert.equal(file.out.split('\n').length,3)
})
test('19 · сравнение 9 и 100 помогает исправить порядок прямо под образцом',()=>{
  const t=at(19,'По величине нагрузки')
  const wrong=t.run(t.step.cmd.replace('-k2,2nr','-k2,2r'))
  const cpu=()=>t.state.files['data/processed/metrics_sorted.txt'].map(row=>Number(row.match(/cpu=(\d+)/)[1]))
  assert.ok(cpu().indexOf(9)<cpu().indexOf(100))
  assert.match(wrong.advice,/9.*100|100.*9/)
  assert.doesNotMatch(wrong.advice,/подсказ/i)
  t.ok()
  assert.deepEqual(cpu(),[100,91,88,79,41,32,28,17,15,9])
  at(19,'Время пика',t.next()).ok()
  const report=at(19,'Первый отчёт')
  report.run('grep ERROR ./data/raw/events.log > errors.txt')
  report.ok('grep ERROR ./data/raw/events.log > reports/errors.txt')
  assert.deepEqual(report.state.files['errors.txt'],report.state.files['reports/errors.txt'])
})
test('19 · ключ с собственным r перекрывает общий n, проверка после записи не теряет объяснение',()=>{
  const t=at(19,'По величине нагрузки')
  const result=t.run(t.step.cmd.replace('-k2,2nr','-n -k2,2r')+' && head -3 data/processed/metrics_sorted.txt')
  assert.match(result.out,/cpu=9 /)
  assert.doesNotMatch(result.out,/cpu=100 /)
  assert.match(result.advice,/9.*100|100.*9/)
  t.ok(t.step.cmd.replace('-k2,2nr','-nr -k2,2')+' && head -3 data/processed/metrics_sorted.txt')
})

test('17–19 · кавычки без пробела не создают новую команду, ключ или путь',()=>{
  for(const [no,name,line] of [
    [17,'Время сбоя','sudo grep"ERROR" access.log'],
    [17,'Отчёт под своим именем','sudo grep "ERROR"access.log > ~/errors.log'],
    [18,'Отдели код от имени',"grep' 40[34] ' ~/project/access.log"],
    [18,'Адрес каждого визита',"awk'{print $1}' ~/project/bot.txt"],
    [19,'Первый отчёт','grep "ERROR"data/raw/events.log > reports/errors.txt'],
    [19,'События, а не слова','grep -c"ERROR" data/raw/events.log'],
    [19,'Второй отчёт',"grep -E'ERROR|WARNING' data/raw/events.log > reports/issues.txt"]
  ]){
    const t=at(no,name),before=t.state
    assert.match(t.run(line).advice,/пробел.*кавыч|кавыч.*пробел/i)
    assert.deepEqual(t.state,before)
    t.ok()
  }
})
test('17–19 · части одного аргумента можно соединять, операторы могут примыкать к словам',()=>{
  const t=at(17,'Отчёт под своим именем')
  t.ok('sudo grep ER"RO"R ./access".log">~/errors.log')
  assert.equal(t.state.files['~/errors.log'].length,2)
  at(17,'Время сбоя').ok('sudo gr"ep" "ERROR" access.log')
  at(18,'Кто обходит витрину').ok('grep "Evil"Bot ~/project/"access.log">~/project/bot.txt')
  at(19,'Второй отчёт').ok("cat data/raw/events.log|grep -E 'ERROR|WARNING'>reports/issues.txt")
})
test('18 · оболочка может подставить номер поля до запуска awk',()=>{
  const t=at(18,'Отдели код от имени')
  for(const expr of ['"$9 == 403 || $9 == 404"','"\\$9 == 403 || $9 == 404"']){
    assert.match(t.run('awk '+expr+' ~/project/access.log').advice,/одинарн/)
  }
  const expected=t.ok("awk '$9==403 || $9==404' ~/project/access.log").out
  assert.equal(t.ok('awk "\\$9 == 403 || \\$9 == 404" ~/project/access.log').out,expected)
  assert.equal(t.ok("grep -E '\" (403|404) ' ~/project/access.log").out,expected)
  const bots=at(18,'Каждое обращение робота')
  const wrong=bots.run('grep CrawlerBot access.log | awk "{print $1}" > crawler_ips.txt')
  assert.match(wrong.advice,/\$1/)
  assert.equal(bots.state.files['crawler_ips.txt'],undefined)
  bots.ok('grep CrawlerBot access.log | awk "{print \\$1}" > crawler_ips.txt')
})
test('17–19 · домашний каталог не подставляется после ./ или внутри кавычек',()=>{
  for(const [no,name,line] of [
    [17,'Отчёт под своим именем','sudo grep ERROR access.log > ./~/errors.log'],
    [18,'Один запрос на строку','head -3 ./~/project/access.log'],
    [18,'Один запрос на строку','head -3 "~/project/access.log"'],
    [19,'Первый отчёт','grep ERROR ./~/filemaster/data/raw/events.log > reports/errors.txt'],
    [19,'Оригинал журнала','cp ./~/filemaster/data/raw/events.log data/archive/events_2024-01-15.log']
  ]){
    const t=at(no,name),before=t.state
    t.run(line)
    assert.deepEqual(t.state,before)
    t.ok()
  }
})
test('17–19 · ввод через < работает для доступных файлов, sudo не открывает файл за оболочку',()=>{
  const t=at(17,'Получить настоящий счёт')
  assert.match(t.run('sudo wc -l < access.log').out,/Permission denied/)
  assert.equal(t.ok('sudo cat access.log | wc -l').out,'7')
  assert.equal(at(17,'Сколько предупреждений').ok('wc -l < ~/warnings.log').out,'2')
  assert.equal(at(18,'Вся ли выгрузка').ok('wc -l <access.log').out,'9')
  const day=at(19,'События, а не слова')
  assert.equal(day.ok('wc -l reports/errors.txt').out,'3 reports/errors.txt')
  assert.equal(day.ok('wc -l < reports/errors.txt').out,'3')
  assert.match(day.ok('grep -F ERROR data/raw/events.log > errors.txt && wc -l errors.txt').out,/^3 /)
  day.run('grep WARNING data/raw/events.log > reports/errors.txt')
  assert.equal(day.run('wc -l reports/errors.txt').out,'3 reports/errors.txt')
})
test('19 · при пропуске -E объяснён пустой отчёт, при нуле совпадений && останавливается',()=>{
  const t=at(19,'Второй отчёт')
  const wrong=t.run("grep 'ERROR|WARNING' data/raw/events.log > reports/issues.txt")
  assert.match(wrong.advice,/-E/)
  assert.deepEqual(t.state.files['reports/issues.txt'],[])
  const noMatch=t.run('grep -c MISSING data/raw/events.log && '+t.step.cmd)
  assert.equal(noMatch.out,'0')
  assert.ok(noMatch.bad)
  assert.deepEqual(t.state.files['reports/issues.txt'],[])
  t.ok()
})
test('17–19 · ошибка входа не затирает отчёт, папка вместо выходного файла не даёт зачёт',()=>{
  const t=at(17,'Новая заявка'),before=t.state
  const blocked=t.run('sudo cat < access.log | wc -l')
  assert.match(blocked.advice,/оболочк/)
  assert.match(blocked.out,/Permission denied\n0/)
  t.run('wc -l < ~/warnings.log > ~/errors.log')
  assert.deepEqual(t.state,before)
  const code=at(18,'Отдели код от имени')
  code.run(code.step.cmd+' > ./')
  code.ok()
})

test('8, 9, 12 · прежнюю группу можно перечислить вместе с новой без лишних прав',()=>{
  const editor=at(8,'Доступ к каталогу')
  editor.run('sudo usermod -aG photos editor')
  editor.run('sudo usermod -aG catalog,sudo editor')
  assert.deepEqual(editor.state.users.editor,['editor','photos'])
  editor.ok('sudo usermod -aG photos,catalog editor')
  assert.equal(at(8,'Проверь редактора',editor.next()).ok('id -Gn editor').out,'editor photos catalog')
  at(9,'Две роли Лейлы').ok('sudo usermod -aG managers,developers leila.m')
  at(12,'Добавь вторую роль').ok('sudo usermod -aG developers,designers dev_anna')
})
test('10, 11 · путь ./ с четырьмя цифрами режима и обе формы кавычек для записи от Саида',()=>{
  at(10,'Пусть читают все').ok('sudo chmod 0644 ./index.html')
  const first=at(11,'Попробуй дописать строку')
  const cmd='sudo -u said sh -c "echo ok >> /srv/team/cart.js"'
  assert.match(first.ok(cmd).out,/Permission denied/)
  const t=at(11,'Закрой жалобу')
  t.run('sudo -u said echo ok >> /srv/team/cart.js')
  t.ok(cmd)
  assert.equal(t.state.files['/srv/team/cart.js'][4],3)
  at(11,'Тот же коллега').ok('sudo -u said bash -c "echo ok >> /srv/team/menu.js"')
})
test('11 · проверка записи в профиль отличает реальную возможность записи от отказа',()=>{
  const t=at(11,'Только чтение')
  t.run('sudo chmod g+w /etc/profile.d/drafts.sh')
  const allowed=t.run(t.step.cmd)
  assert.match(allowed.out,/код выхода 0/)
  assert.match(allowed.advice,/групп/)
  t.run('sudo chmod g-w /etc/profile.d/drafts.sh')
  assert.match(t.ok().out,/код выхода 1/)
  t.run('sudo chmod 600 /etc/profile.d/drafts.sh')
  assert.match(t.run(t.step.cmd).advice,/чтени/)
  t.run('sudo chmod g+r /etc/profile.d/drafts.sh')
  t.ok()
})
test('12 · ошибочный доступ Веры виден, повторная проба после исправления возможна',()=>{
  const t=at(12,'Должно быть запрещено')
  for(const dir of ['code','docs']){
    assert.match(t.run('sudo -u intern_max touch '+dir+'/test.txt').out,/Permission denied/)
    assert.match(t.run('sudo -u intern_max test -w '+dir).out,/код выхода 1/)
  }
  assert.match(t.run('sudo -u intern_max test -w design').out,/код выхода 0/)
  t.run('sudo chgrp designers code')
  const wrong=t.run(t.step.cmd)
  assert.match(wrong.advice,/Вера.*групп/)
  assert.equal(t.state.denied,false)
  assert.equal(t.state.files['code/test.txt'],undefined)
  t.run('sudo chgrp developers code')
  assert.match(t.ok().out,/Permission denied/)
  assert.doesNotMatch(at(12,'Сдача папок').step.text,/слева/)
})
test('13–15 · первый порт объяснён, точные имена пакетов и службы работают',()=>{
  assert.match(at(13,'Подними пробную витрину').step.text,/порт.*программ/i)
  at(14,'Заверши перенос почты').ok('sudo dpkg -P exim4-base exim4-config exim4-daemon-light')
  const t=at(15,'Исправь причину')
  t.ok('sudo systemctl enable --now nginx.service')
  assert.equal(at(15,'А прямо сейчас',t.next()).ok().out,'active')
})
test('15, 16 · школа остаётся на 8080, её ответ не доказывает работу двух сайтов Nginx',()=>{
  assert.match(at(15,'Второй сайт').run('curl localhost:8080').out,/Connection refused/)
  const check=at(15,'Проверка со стороны продавца')
  check.run('curl -I localhost:8080')
  const page=check.ok('curl localhost:8080').out
  assert.match(page,/Школа продавцов/)
  const edit=at(16,'Верни витрину')
  assert.match(edit.run('8080|/var/www/client/html').advice,/8080.*школ/)
  edit.ok()
  for(const step of ['Примени после проверки','Что увидит Амина','Проверка примерочной']){
    const t=at(16,step)
    assert.equal(t.run('curl http://127.0.0.1:8080/').out,page)
    assert.match(t.run('curl -I localhost:8080').out,/Server: SimpleHTTP/)
    t.ok()
  }
})

test('8 · группы текущего сеанса и запись по логину требуют разных подсказок',()=>{
  const record=at(8,'Сверь запись')
  assert.match(record.run('groups').advice,/логин.*photoadmin/)
  record.ok()
  const editor=at(8,'Проверь редактора')
  for(const cmd of ['groups','id -Gn','id -nG']){
    const r=editor.run(cmd)
    assert.equal(r.out,'student sudo catalog')
    assert.match(r.advice,/логин.*editor/)
    assert.doesNotMatch(r.advice,/photoadmin/)
  }
  assert.equal(editor.ok('groups editor').out,'editor : editor photos catalog')
  const session=at(8,'Кто остался в оболочке')
  session.run('exit')
  assert.match(session.run('groups').advice,/photoadmin/)
})
test('8, 9, 12 · полная замена списка сохраняет только явно названные дополнительные группы',()=>{
  for(const [no,name,user,old,role] of [
    [8,'Доступ к каталогу','editor','photos','catalog'],
    [9,'Две роли Лейлы','leila.m','managers','developers'],
    [12,'Добавь вторую роль','dev_anna','developers','designers']
  ]){
    const t=at(no,name),cmd=groups=>'sudo usermod -G '+groups+' '+user
    assert.ok(t.run(cmd(role)).advice.includes(old))
    t.run(cmd(old+','+role+',sudo'))
    assert.deepEqual(t.state.users[user],[user,old])
    assert.deepEqual(t.ok(cmd(role+','+old)).state.users[user],[user,old,role])
  }
})
test('10 · массовый chmod показывает потерю защиты настроек сразу и после возврата',()=>{
  const edit=at(10,'Право на запуск')
  const wrong=edit.run('sudo chmod 750 backup.sh settings.php')
  assert.match(wrong.advice,/settings\.php.*600/)
  assert.equal(wrong.state.files['settings.php'][2],'750')
  assert.equal(wrong.state.files['backup.sh'][2],'750')
  assert.match(edit.run('sudo chmod 750 backup.sh').advice,/settings\.php.*600/)
  edit.ok('sudo chmod 600 settings.php')
  const list=at(10,'Сверь три тройки',edit.next())
  list.run('sudo chmod 640 backup.sh')
  assert.match(list.run('ls -l backup.sh').advice,/backup\.sh.*750/)
  list.run('sudo chmod ug+x backup.sh')
  assert.match(list.ok('ls -la backup.sh').out,/^-rwxr-x--- /)
  for(const name of ['Проверка снаружи','Проверка изнутри']){
    const t=at(10,name,wrong.state)
    assert.match(t.run(t.step.cmd).advice,/settings\.php.*600/)
    t.run('sudo chmod 600 settings.php')
    t.ok()
  }
})
test('11 · t и T объясняют разницу между /tmp и builds без входа для остальных',()=>{
  const t=at(11,'Сохрани чужие имена')
  assert.match(t.run('ls -ld /tmp').out,/^drwxrwxrwt /)
  t.ok()
  assert.match(t.panels(),/drwxrwx--T/)
  const text=t.step.text+' '+at(11,'Саид проверяет защиту').step.text
  assert.match(text,/T.*(?:остальн|других).*(?:x|вход)/)
})
test('11 · поздний запрет записи в cart.js виден и не даёт сдать один исправный menu.js',()=>{
  const next=at(11,'Проверь на новом файле')
  next.run('sudo chmod 600 /srv/team/cart.js')
  next.ok()
  let state=next.next()
  for(const name of ['Тот же коллега','Сборки в общей папке','Сохрани чужие имена','Саид проверяет защиту','Кто читает профиль']){
    const t=at(11,name,state)
    t.ok()
    state=t.next()
  }
  const end=at(11,'Только чтение',state)
  assert.match(end.run("sudo -u said sh -c 'echo ok >> /srv/team/cart.js'").out,/Permission denied/)
  assert.match(end.run(end.step.cmd).advice,/cart\.js.*(?:запис|w)/)
  assert.match(end.panels(),/Правка Саида","[^"]*закрыт/i)
  end.run('sudo chmod 664 /srv/team/cart.js')
  assert.match(end.ok().out,/код выхода 1/)
})

test('13 · предложенный apt список показывает обновление до установки и пуст после неё',()=>{
  const start=at(13,'Откуда взять сервер')
  assert.match(start.ok().out,/apt list --upgradable/)
  const t=at(13,'Установи обновление',start.next()),before=t.state
  for(const cmd of ['apt list --upgradable','sudo apt list --upgradable']){
    const r=t.run(cmd)
    assert.equal(r.bad,false)
    assert.match(r.out,/tzdata\/bookworm .*all .*upgradable/)
    assert.doesNotMatch(r.advice,/sudo/)
    assert.deepEqual(t.state,before)
  }
  assert.match(t.ok().out,/Setting up tzdata/)
  const after=at(13,'Первый кандидат',t.next())
  assert.equal(after.run('apt list --upgradable').out,'Listing... Done')
})
test('13, 14 · неизвестная команда чтения не становится рекомендацией повысить права',()=>{
  for(const t of [at(13,'Установи обновление'),at(14,'Свежий список')]){
    const before=t.state
    for(const cmd of ['apt list --instaled','apt unknown','apt-get list --installed']){
      const r=t.run(cmd)
      assert.equal(r.bad,true)
      assert.doesNotMatch(r.advice,/sudo|администратор/)
    }
    assert.match(t.run(t.step.cmd.slice(5)).advice,/sudo/)
    assert.deepEqual(t.state,before)
  }
})
test('14 · список apt в Ubuntu доступен без sudo, он не показывает остатки настроек',()=>{
  const purge=at(14,'Заверши перенос почты')
  purge.run('sudo apt remove exim4-config exim4-base exim4-daemon-light')
  const before=purge.state
  const list=purge.run('apt list --installed')
  assert.equal(list.bad,false)
  assert.match(list.out,/htop\/noble.*\nnginx\/noble/)
  assert.doesNotMatch(list.out,/exim4|mc\//)
  assert.equal(purge.run('sudo apt list --installed').out,list.out)
  assert.deepEqual(purge.state,before)
  assert.equal(purge.run('dpkg -l | grep -F exim4').out.match(/^rc /gm).length,3)
  purge.ok()
  const verify=at(14,'Проверь всю группу',purge.next())
  assert.match(verify.run('apt list --installed').advice,/rc/)
  assert.equal(verify.ok('dpkg -l | grep -F exim4').out,'')
})
test('14 · точное имя метапакета не заменяет проверку всех компонентов в dpkg',()=>{
  for(const name of ['Что стоит за почтой','Кто остался','Проверь всю группу']){
    const t=at(14,name),before=t.state
    const r=t.run('dpkg -l exim4')
    assert.match(r.advice,/точн.*имя|одно имя/i)
    assert.match(r.advice,/grep|exim4\*/)
    assert.doesNotMatch(r.advice,/apt/)
    assert.deepEqual(t.state,before)
    t.ok("dpkg -l 'exim4*'")
  }
})
test('15 · после enable --now проверка active ведёт к HTTP, обычный enable оставляет запуск',()=>{
  for(const now of [true,false]){
    const t=at(15,'Исправь причину')
    t.ok(now?'sudo systemctl enable --now nginx.service':t.step.cmd)
    const current=at(15,'А прямо сейчас',t.next())
    const result=current.ok()
    assert.equal(result.out,now?'active':'inactive')
    const lesson=models[12],i=lesson.steps.indexOf(current.step)
    const next=result.next??i+1
    assert.equal(lesson.steps[next].name,now?'Проверь витрину':'Верни сайт к открытию')
    let state=workEnter(lesson,next,result.state)
    if(!now)state=at(15,'Верни сайт к открытию',state).ok().state
    assert.match(at(15,'Проверь витрину',state).ok().out,/200 OK/)
    assert.deepEqual(state,workState(lesson,i+2))
  }
})
test('15, 16 · неверные значения возвращают фокус в конкретное поле, данные не применяются',()=>{
  for(const [no,name,wrong] of [
    [15,'Черновик для каталога',['root','/srv','/usr/bin/python3 -m http.server 8080']],
    [16,'Исправь вторую строку',['worker_process','4']],
    [16,'Верни витрину',['8080','/var/www/client/html/index.html']],
    [16,'Страница примерочной',['UTF-16','<h1>Примерочная открыта</h1>']]
  ]){
    const t=at(no,name),before=t.state
    for(const [i,[key]] of t.step.form.entries()){
      const values=t.step.cmd.split('|')
      values[i]=wrong[i]
      assert.equal(t.run(values.join('|')).field,key,name+' · '+key)
      assert.deepEqual(t.state,before)
    }
    t.ok()
  }
})
test('16 · редактор показывает прежние значения, в основной строке достаточно исправить имя',()=>{
  const main=at(16,'Исправь вторую строку')
  const initial=t=>typeof t.step.values==='function'?t.step.values(t.state):t.step.values
  assert.deepEqual(initial(main),['worker_process','auto'])
  assert.doesNotMatch(main.step.text,/серым/)
  const [,value]=initial(main)
  main.ok('worker_processes|'+value)
  assert.match(main.state.mainCopy,/worker_process auto/)
  const site=at(16,'Верни витрину')
  assert.deepEqual(initial(site),['8081','/var/www/html/old'])
  site.ok()
  assert.match(site.state.siteCopy,/listen 8081;/)
  assert.equal(site.state.tested,false)
})

test('17 · полный путь внутри архива теряет только начальный слеш, сверка переживает возврат',()=>{
  for(const [source,prefix] of [
    ['/var/log/nginx/old_logs/','var/log/nginx/old_logs/'],['old_logs','old_logs/'],['./old_logs/','./old_logs/']
  ]){
    const pack=at(17,'Один архив')
    const created=pack.ok('sudo tar -czf archived_logs.tar.gz '+source)
    if(source.startsWith('/'))assert.match(created.out,/Removing leading/)
    else assert.equal(created.out,'')
    const list=at(17,'Что внутри',JSON.parse(JSON.stringify(pack.next())))
    const names=['','access.log.1.gz','access.log.2.gz','error.log.1.gz']
    assert.deepEqual(list.ok().out.split('\n'),names.map(n=>prefix+n))
    at(17,'Убери временную папку',list.next()).ok()
  }
})
test('17 · повторная упаковка меняет путь и требует новой сверки, старая закладка открывается',()=>{
  const list=at(17,'Что внутри')
  const old=at(17,'Что внутри',{files:list.state.files,old:list.state.old,archive:list.state.archive,checked:false})
  assert.match(old.ok().out,/^old_logs\/\nold_logs\/access.log.1.gz/)
  const remove=at(17,'Убери временную папку',old.next())
  remove.run('sudo tar -czf archived_logs.tar.gz /var/log/nginx/old_logs')
  assert.equal(remove.state.checked,false)
  assert.match(remove.run(remove.step.cmd).advice,/состав/)
  assert.match(remove.run('sudo tar -tf archived_logs.tar.gz').out,/^var\/log\/nginx\/old_logs\//)
  remove.ok()
})
test('18 · разбор на shop.log оставляет выбор исходного файла для самопроверки',()=>{
  const lesson=models[24],file='~/project/shop.log'
  assert.ok(lesson.complete.includes(file))
  assert.doesNotMatch(JSON.stringify([lesson.steps,lesson.complete]),/project\/access\.log/)
  assert.ok(lesson.steps.some(t=>t.cmd.includes(" 40[34] ")))
  assert.ok(lesson.steps.some(t=>t.cmd.includes("'\" [45]")))
  const sample=at(18,'Один запрос на строку')
  assert.equal(sample.step.cmd,'head -n 3 '+file)
  sample.run('head -n 3 ~/access.log')
  assert.equal(sample.ok().out,sample.ok('head -n 3 ~/project/access.log').out)
  const pair=at(18,'Отдели код от имени')
  assert.equal(pair.step.cmd,"grep '\" 40[34] ' "+file)
  assert.deepEqual(pair.ok().out.split('\n').map(row=>row.split(' ')[8]),['404','403'])
  const bots=at(18,'Кто обходит витрину')
  bots.ok('grep -F EvilBot '+file+' > ~/project/bot.txt')
  const second=at(18,'Вся ли выгрузка')
  second.run('wc -l '+file)
  second.ok('wc -l ~/access.log')
})
test('18 · размер 502 у успешного снимка не попадает в выборку по кодам или в отчёт',()=>{
  const t=at(18,'Все неудачные запросы')
  const wrong=t.run("grep -E ' [45][0-9][0-9] ' ~/project/shop.log")
  assert.equal(wrong.out.split('\n').length,6)
  assert.match(wrong.out,/coat-404\.jpeg HTTP\/1\.1" 200 502 /)
  assert.match(wrong.out,/" 200 403 /)
  assert.match(wrong.advice,/размер/)
  assert.match(t.run("grep ' 50[23] ' ~/project/shop.log | awk '{print $9}'").out,/^200$/)
  assert.equal(t.run("grep '\" 50[23] ' ~/project/shop.log").out,'')
  const errors=t.ok().out.split('\n')
  assert.deepEqual(errors.map(row=>row.split(' ')[8]),['404','403','500','401'])
  const save=at(18,'Передай время и путь',t.next())
  const extra=save.run("grep ' [45][0-9][0-9] ' ~/project/shop.log > ~/project/errors.log")
  assert.equal(extra.out,'')
  assert.match(extra.advice,/размер.*502/)
  assert.deepEqual(save.state.files['project/errors.log'],wrong.out.split('\n'))
  save.ok()
  assert.deepEqual(save.state.files['project/errors.log'],errors)
})
test('18 · смена размера в примере не требует переделывать сохранённый bot.txt',()=>{
  const name='Вся ли выгрузка'
  const saved=structuredClone(at(18,name).state)
  saved.files['project/bot.txt'][1]='192.0.2.13 - - [15/Jan/2024:09:04:12 +0000] "GET /images/coat.png HTTP/1.1" 200 1407 "-" "EvilBot/2.0"'
  at(18,name,saved).ok()
})
test('18 · образец задаёт место кода, порядок цифр в квадратных скобках не важен',()=>{
  const code=at(18,'Отдели код от имени')
  assert.ok(code.step.cmd.includes('" 40[34] '))
  const rows=code.ok().out
  for(const digits of ['34','43'])assert.equal(code.ok("grep -E '\" 40["+digits+"] ' ~/project/shop.log").out,rows)
  assert.equal(code.ok("awk '$9==404 || $9==403' ~/project/shop.log").out,rows)
})
test('19 · раздельные ключи grep и wc --lines считают строки днём и вечером',()=>{
  for(const [step,file,count] of [['События, а не слова','events.log','3'],['После закрытия','evening.log','2']]){
    const t=at(19,step)
    assert.equal(t.ok('grep -c -F ERROR data/raw/'+file).out,count)
    assert.equal(t.ok('grep ERROR data/raw/'+file+' | wc --lines').out,count)
  }
})

for(const [index,id] of ids.entries()){
  const lesson=models[id]
  for(const [i,step] of lesson.steps.entries()){
    if(!step.form)continue
    test((index+8)+' · терминал не сохраняет поля «'+step.name+'» ни отдельно, ни после &&',()=>{
      const prev=lesson.steps[i-1].cmd,start=workState(lesson,i-1)
      const prefix=workRun(lesson,i-1,start,prev)
      assert.ok(prefix.passed&&!prefix.bad)
      const opened=workEnter(lesson,i,prefix.state)
      const fields=step.cmd
      // Терминал может сохранить результат первой команды, но не значения полей.
      for(const [state,line,expected] of [
        [start,fields,start],
        [start,prev+' && '+fields,prefix.state],
        [start,prev+'&&'+fields,prefix.state],
        [prefix.state,fields,prefix.state],
        [opened,fields,opened]
      ]){
        const before=structuredClone(expected)
        const r=workRun(lesson,i-1,state,line)
        assert.deepEqual(r.state,before,line)
        assert.ok(!r.passed&&r.bad&&r.advice,line)
      }
      const shell=workRun(lesson,i,opened,prev)
      assert.ok(!shell.passed&&shell.bad&&shell.advice)
      assert.deepEqual(shell.state,workState(lesson,i))
      const result=workRun(lesson,i,shell.state,fields)
      assert.ok(result.passed)
      assert.deepEqual(workEnter(lesson,i+1,result.state),workState(lesson,i+1))
    })
  }
}
test('14, 17–19 · конвейеры в терминале сохраняют смысл вертикальной черты',()=>{
  assert.equal(at(14,'Что стоит за почтой').ok('dpkg -l | grep -F exim4').out.split('\n').length,4)
  assert.equal(at(17,'Получить настоящий счёт').ok('sudo cat access.log | wc -l').out,'7')
  const bots=at(18,'Кто обходит витрину')
  bots.ok('cat ~/project/shop.log | grep EvilBot > ~/project/bot.txt')
  assert.equal(bots.state.files['project/bot.txt'].length,3)
  const visits=at(18,'Адрес каждого визита',bots.next())
  visits.ok()
  at(18,'Список без повторов',visits.next()).ok("awk '{print $1}' ~/project/bot.txt | sort | uniq > ~/project/bot_ips.txt")
  at(19,'Второй отчёт').ok("cat data/raw/events.log | grep -E 'ERROR|WARNING' > reports/issues.txt")
})

test('8 · логин и основная группа совпадают по имени, для -aG хватает новой группы',()=>{
  const record=at(8,'Сверь запись')
  assert.equal(record.ok().out,'photoadmin : photoadmin sudo')
  assert.match(record.step.text,/логин.*основн.*дополнительн/)
  const add=at(8,'Доступ к каталогу'),before=add.state
  assert.equal(add.run('groups editor').out,'editor : editor photos')
  const copied=add.run('sudo usermod -aG editor,photos,catalog editor')
  assert.match(copied.advice,/основн.*-aG.*нов/i)
  assert.deepEqual(add.state,before)
  add.ok()
  const check=at(8,'Проверь редактора',add.next())
  assert.match(check.step.text,/дополнительн.*photos.*catalog/)
  assert.equal(check.ok().out,'editor : editor photos catalog')
})
test('9 · тренажёр подтверждает отдельную настройку пароля Аслана при обоих способах создания',()=>{
  for(const cmd of ['sudo adduser --allow-bad-names aslan.a','sudo useradd -m aslan.a','sudo useradd -m -s /bin/bash aslan.a']){
    const create=at(9,'Новая учётка')
    assert.match(create.ok(cmd).out,/тренажёр.*учебный пароль/i)
    at(9,'Допуск к проекту',create.next()).ok()
  }
})
test('10 · после восстановления проверенных прав настройки и итоговая панель согласованы',()=>{
  const fix=at(10,'Право на запуск')
  fix.run('sudo chmod 644 settings.php')
  assert.match(fix.panels(),/Читается службой/)
  fix.run('sudo chown root settings.php')
  fix.run('sudo chmod 600 settings.php')
  assert.doesNotMatch(fix.panels(),/Файл настроек","Получен отказ/)
  const restored=at(10,'Право на запуск',JSON.parse(JSON.stringify(fix.state)))
  restored.run('sudo chown lena settings.php')
  assert.match(restored.panels(),/Файл настроек","Получен отказ/)
  restored.ok()
  const list=at(10,'Сверь три тройки',restored.next())
  list.ok()
  const service=at(10,'Проверка снаружи',list.next())
  service.ok()
  const end=at(10,'Проверка изнутри',service.next())
  end.ok()
  assert.doesNotMatch(end.panels(),/Проверь от имени службы/)
})
test('10 · без подтверждённого отказа восстановленные цифры не заменяют пробу службы',()=>{
  const from=at(10,'Проверь запрет')
  from.run('sudo chmod 644 settings.php')
  from.run('sudo chmod 600 settings.php')
  assert.match(from.panels(),/Проверь от имени службы/)
  const t=at(10,'Право на запуск',from.state)
  assert.match(t.run(t.step.cmd).advice,/www-data test -r settings\.php/)
  assert.match(t.ok('sudo -u www-data test -r settings.php').out,/код выхода 1/)
})
test('11 · запись Саида не заменяет проверку владельца cart.js при сдаче',()=>{
  const t=at(11,'Только чтение')
  t.run('sudo chown root /srv/team/cart.js')
  assert.match(t.run('ls -l /srv/team/cart.js').out,/root developers/)
  assert.match(t.run(t.step.cmd).advice,/cart\.js.*leila/)
  t.run('sudo chown leila:developers /srv/team/cart.js')
  assert.match(t.run('ls -l /srv/team/cart.js').out,/leila developers/)
  const before=t.state
  t.run('sudo chown leila /etc/profile.d/drafts.sh')
  assert.deepEqual(t.state,before)
  t.ok()
})
test('12 · touch чужого черновика без права записи даёт отказ, ls требует вернуть владельца',()=>{
  const t=at(12,'Сверь результат')
  t.run('sudo chown root design/draft.txt')
  const before=t.state
  const retry=t.run('sudo -iu intern_max touch /srv/daymayr/design/draft.txt')
  assert.match(retry.out,/draft\.txt.*Permission denied/)
  assert.match(retry.advice,/владел|принадлежит/i)
  assert.deepEqual(t.state,before)
  const shown=t.run('ls -l design/draft.txt')
  assert.match(shown.out,/root intern_max/)
  assert.match(shown.advice,/draft\.txt.*intern_max/)
  t.run('sudo chown intern_max design/draft.txt')
  assert.match(t.ok().out,/^-rw-r----- 1 intern_max intern_max/)
  at(12,'Сдача папок',t.next()).ok()
})
test('12 · touch существующего файла проверяет вход в папку и право владельца или записи',()=>{
  const t=at(12,'Сверь результат')
  const touch='sudo -iu intern_max touch /srv/daymayr/design/draft.txt'
  t.run('sudo chmod 755 design')
  assert.equal(t.run(touch).bad,false)
  t.run('sudo chown root design/draft.txt')
  t.run('sudo chmod 660 design/draft.txt')
  assert.equal(t.run(touch).bad,false)
  t.run('sudo chmod 700 design')
  assert.match(t.run(touch).out,/Permission denied/)
  const other=at(12,'Сверь результат')
  const outsider=other.run('sudo -u design_vera touch design/draft.txt')
  assert.match(outsider.out,/Permission denied/)
  assert.doesNotMatch(outsider.advice,/undefined|маска/i)
  other.ok()
})
test('12 · последняя сверка называет повреждённый черновик и позволяет исправить его на месте',()=>{
  const t=at(12,'Сдача папок')
  t.run('sudo chown root:designers design/draft.txt')
  assert.match(t.run(t.step.cmd).advice,/draft\.txt.*intern_max/)
  t.run('sudo chown intern_max:intern_max design/draft.txt')
  t.run('sudo chmod 644 design/draft.txt')
  assert.match(t.run(t.step.cmd).advice,/draft\.txt.*640/)
  t.run('sudo chmod 640 design/draft.txt')
  const before=t.state
  t.run('sudo chown intern_max design')
  assert.deepEqual(t.state,before)
  t.ok()
})

test('13 · ранняя установка atop попадает в снимок, повторять установку и искать два отличия не нужно',()=>{
  const install=at(13,'Подними пробную витрину')
  install.ok('sudo apt install lighttpd atop')
  let state=install.next()
  for(const name of ['Сверь статус пакета','Работает ли служба','Список для Амины','Что с редактором','Убери и настройки']){
    const t=at(13,name,state)
    t.ok()
    state=t.next()
  }
  const card=at(13,'Инструмент наблюдения',state),result=card.ok()
  assert.equal(models[26].steps[result.next]?.name,'Проверь установку')
  assert.match(card.panels(),/лишн[^"]*nano/)
  assert.doesNotMatch(card.panels(),/нет atop/)
  const add=at(13,'Добавь монитор',card.next())
  assert.doesNotMatch(add.step.text,/оба отличия|дв[ае] расхождения|какой ещё нет/i)
  assert.match(add.ok().out,/already the newest version/)
  const verify=at(13,'Проверь установку',workEnter(models[26],result.next,result.state))
  verify.ok('apt list --installed')
  const snapshot=at(13,'Что попало в снимок',verify.next())
  assert.match(snapshot.ok().out,/atop\/.*\nlighttpd\/.*\nnano\//)
  const update=at(13,'Обнови отчёт',snapshot.next())
  update.ok()
  assert.match(update.panels(),/совпадает/)
  assert.equal(at(13,'Инструмент наблюдения').ok().next,undefined)
})
test('14 · маска в разборе ограничена сверенной выборкой, для точного плана нужны имена',()=>{
  const before=at(14,'Кто остался'),initial=before.state
  assert.match(before.run("sudo apt purge 'exim4*'").advice,/сравни/i)
  assert.deepEqual(before.state,initial)
  before.ok()
  const names=at(14,'Заверши перенос почты',before.next())
  assert.match(names.step.text,/имена.*маск.*(?:лишн|другие)/i)
  assert.match(names.run('sudo apt purge exim4*').advice,/имен/)
  const exact=names.ok('sudo apt purge exim4-config exim4-daemon-light exim4-base')
  const pattern=at(14,'Заверши перенос почты',before.next()).ok("sudo apt purge 'exim4*'")
  assert.deepEqual(pattern.state,exact.state)
  assert.equal(pattern.state.pkgs.mc,'rc')
  assert.equal(pattern.state.pkgs.nginx,'ii')
  assert.equal(pattern.state.pkgs.htop,'ii')
})
test('17 · оболочка student не может обнулить системный журнал даже при чтении через sudo',()=>{
  const t=at(17,'Отчёт под своим именем'),before=t.state
  for(const path of ['access.log','./access.log','/var/log/nginx/access.log']){
    const r=t.run('sudo grep ERROR access.log > '+path)
    assert.match(r.out,/bash: .*access\.log: Permission denied/)
    assert.match(r.advice,/student.*до запуска/i)
    assert.match(r.advice,/доступн.*запис.*обнул/i)
    assert.doesNotMatch(r.advice,/обнулит исходн/)
    assert.deepEqual(t.state,before)
  }
  assert.match(t.run('sudo grep ERROR access.log > errors.log').out,/Permission denied/)
  assert.match(t.run('sudo grep ERROR < access.log > access.log').advice,/при `<`/i)
  assert.equal(t.run('sudo cat ./access.log | wc -l').out,'7')
  t.ok()
  const copy=at(17,'Проверь, что получит Амина',t.next())
  const wrong=copy.run('cat ~/errors.log > ~/errors.log')
  assert.match(wrong.advice,/обнул/)
  assert.doesNotMatch(wrong.out,/Permission denied/)
  assert.equal(copy.ok().out.split('\n').length,2)
})

test('9 · чтение промежуточного отчёта объясняет следующую запись без лишнего сброса',()=>{
  const cat='cat ~/hr_report.txt'
  const pair=at(9,'Не затри первую строку')
  const start=pair.state
  for(const [name,next] of [
    ['Не затри первую строку',/Лейл.*Саид/],
    ['Оба подтверждения',/статус.*Руслан/i],
    ['Итог для отдела кадров',/блокиров|заблокирован/i]
  ]){
    const t=at(9,name),before=t.state,r=t.run(cat)
    assert.equal(r.out,before.report.join('\n'))
    assert.deepEqual(t.state,before)
    assert.doesNotMatch(r.advice,/Вернуть шаг|Восстановить по примеру/)
    assert.match(r.advice,next)
    t.ok()
  }
  const lost=pair.run('groups leila.m > ~/hr_report.txt')
  assert.match(lost.advice,/Аслан/)
  assert.notDeepEqual(lost.state,start)
  const back=at(9,'Не затри первую строку',start)
  assert.doesNotMatch(back.run(cat).advice,/Вернуть шаг/)
  back.ok('groups leila.m said.i >> ~/hr_report.txt')
  assert.match(at(9,'Оба подтверждения',back.next()).run(cat).advice,/статус/)
})
test('8, 9 · повторное создание учётки предлагает только доступное восстановление на шаге создания',()=>{
  for(const [no,prior,name,later] of [
    [8,'Чья это смена','Отдельное имя для входа','Настрой вход'],
    [9,'Одна группа на команду','Новая учётка','Допуск к проекту']
  ]){
    const make=at(no,name).step.cmd
    const early=at(no,prior)
    early.run(make)
    early.ok()
    const before=at(no,name,early.next())
    assert.match(before.run(make).advice,/Восстановить по примеру/)
    const here=at(no,name)
    here.run(make+' && неизвестно')
    assert.match(here.run(make).advice,/Вернуть шаг к началу/)
    const done=at(no,later),start=done.state
    const duplicate=done.run(make)
    assert.ok(duplicate.bad)
    assert.deepEqual(done.state,start)
    assert.doesNotMatch(duplicate.advice,/Вернуть шаг|Восстановить по примеру/)
    done.ok()
  }
})
test('8 · досрочная выдача sudo на шаге сравнения отличается от прав, полученных до него',()=>{
  const rights='sudo usermod -aG sudo photoadmin'
  const check=at(8,'Доступ до изменения')
  check.run('exit')
  check.run(rights)
  check.run('sudo -iu photoadmin')
  assert.match(check.run('sudo whoami').advice,/Вернуть шаг к началу/)
  const earlier=at(8,'Настрой вход')
  earlier.run(rights)
  earlier.ok()
  const next=at(8,'Новый сеанс',earlier.next()),start=next.state
  assert.doesNotMatch(next.run(rights).advice,/Вернуть шаг к началу/)
  assert.deepEqual(next.state,start)
})
test('10 · панель отличает чтение страницы до первой пробы от повторной проверки после правки',()=>{
  const first=at(10,'Посмотри глазами гостя')
  assert.match(first.panels(),/Пока не проверяли/)
  first.ok()
  const t=at(10,'Право на запуск')
  t.run('sudo chmod 600 index.html')
  assert.match(t.panels(),/Чтение страницы","После изменения не проверяли/)
  assert.equal(t.run('sudo -u nobody test -r index.html').bad,true)
  assert.match(t.panels(),/Чтение страницы","Получен отказ/)
  t.run('sudo chmod 644 index.html')
  assert.match(t.panels(),/Чтение страницы","После изменения не проверяли/)
  t.run('sudo -u nobody test -r index.html')
  t.run('sudo chmod 644 index.html')
  assert.match(t.panels(),/Чтение страницы","Проверено/)
  t.ok()
})
test('11 · touch чужого файла останавливает цепочку до проверки маски или записи Саида',()=>{
  for(const [name,file] of [['Что убрала маска','cart.js'],['Тот же коллега','menu.js']]){
    const t=at(11,name),path='/srv/team/'+file,touch='sudo -iu leila touch '+path
    t.run('sudo chown root '+path)
    if(file==='menu.js')t.run('sudo chmod 640 '+path)
    const before=t.state
    for(const input of [touch,touch+' && '+t.step.cmd]){
      const r=t.run(input)
      assert.match(r.out,/touch: .*Permission denied$/)
      assert.doesNotMatch(r.out,/0022/)
      assert.match(r.advice,/владел|запис/i)
      assert.deepEqual(t.state,before)
    }
    t.run('sudo chown leila:developers '+path)
    if(file==='menu.js')t.run('sudo chmod 660 '+path)
    const repeated=t.run(touch)
    assert.equal(repeated.bad,false)
    assert.doesNotMatch(repeated.advice,/Вернуть шаг|Восстановить по примеру/)
    t.ok(touch+'&&'+t.step.cmd)
  }
})
test('11 · для touch существующего файла хватает прохода и владения либо записи, для нового нужна запись в папку',()=>{
  const t=at(11,'Что убрала маска'),touch='sudo -iu leila touch /srv/team/'
  t.run('sudo chmod 2750 /srv/team')
  assert.equal(t.run(touch+'cart.js').bad,false)
  assert.match(t.run(touch+'menu.js').out,/Permission denied/)
  t.run('sudo chown root /srv/team/cart.js')
  t.run('sudo chmod g+w /srv/team/cart.js')
  assert.equal(t.run(touch+'cart.js').bad,false)
  t.run('sudo chmod 2700 /srv/team')
  assert.match(t.run(touch+'cart.js').out,/Permission denied/)
})
test('11, 12 · при потере владельца итог называет испорченный файл и его автора',()=>{
  for(const [no,name,file,user] of [
    [11,'Только чтение','/srv/team/menu.js','leila'],
    [12,'Сдача папок','code/main.py','dev_anna'],
    [12,'Сдача папок','design/mockup.psd','design_vera']
  ]){
    const t=at(no,name)
    t.run('sudo chown root '+file)
    const r=t.run(t.step.cmd)
    assert.ok(r.advice.includes(file)&&r.advice.includes(user),r.advice)
    t.run('sudo chown '+user+' '+file)
    t.ok()
  }
})
test('12 · до создания в новом сеансе ни chmod, ни повторный touch не подтверждают действие профиля',()=>{
  const t=at(12,'Испытай новый профиль'),start=t.state
  t.run('sudo -u intern_max touch design/draft.txt')
  const retry=at(12,'Испытай новый профиль',JSON.parse(JSON.stringify(t.state)))
  for(const cmd of ['ls -l design/draft.txt','sudo chmod 640 design/draft.txt','ls -l design/draft.txt',retry.step.cmd]){
    const r=retry.run(cmd)
    assert.match(r.advice,/Вернуть шаг к началу.*-iu intern_max/)
    assert.doesNotMatch(r.advice,/chmod|Восстановить по примеру/)
  }
  const fresh=at(12,'Испытай новый профиль',start)
  fresh.ok()
  const list=at(12,'Сверь результат',fresh.next())
  list.run('sudo chmod 644 design/draft.txt')
  assert.match(list.run(list.step.cmd).advice,/640.*chmod/)
  list.run('sudo chmod 640 design/draft.txt')
  list.ok()
})
test('12 · возврат к старому сохранению до и после пробы не путает создание с ремонтом прав',()=>{
  const name='Испытай новый профиль',wrong='sudo -u intern_max touch design/draft.txt'
  const legacy=state=>{
    const copy=structuredClone(state)
    delete copy.trial
    delete copy.changedHere
    return copy
  }
  const t=at(12,name,legacy(at(12,name).state))
  assert.match(t.run(wrong).advice,/Вернуть шаг к началу/)
  assert.match(t.run('ls -l design/draft.txt').advice,/Вернуть шаг к началу.*-iu intern_max/)
  const saved=at(12,name,legacy(t.state))
  for(const cmd of ['ls -l design/draft.txt','sudo chmod 640 design/draft.txt',saved.step.cmd]){
    const r=saved.run(cmd)
    assert.doesNotMatch(r.advice,/Вернуть шаг к началу|chmod/)
    assert.match(r.advice,/Восстановить по примеру.*-iu intern_max/)
  }
  const accepted=at(12,'Сверь результат',legacy(at(12,'Сверь результат').state))
  accepted.run('sudo chmod 644 design/draft.txt')
  assert.match(accepted.run().advice,/640.*chmod/)
  assert.doesNotMatch(accepted.run('sudo chmod 640 design/draft.txt').advice,/chmod|Вернуть шаг/)
  accepted.ok()
})
test('11, 12 · если файл был уже в начале шага, обычный сброс не предлагается',()=>{
  const leila=at(11,'Новая сессия Лейлы')
  leila.run('sudo -u leila touch /srv/team/menu.js')
  leila.ok()
  const anna=at(12,'Проверь Анну в обоих отделах')
  anna.run('sudo -u intern_max touch design/draft.txt')
  anna.ok()
  const mask=at(12,'Профиль стажёра',anna.next())
  mask.ok()
  for(const t of [at(11,'Проверь на новом файле',leila.next()),at(12,'Испытай новый профиль',mask.next())]){
    const before=t.state
    const r=t.run(t.step.cmd)
    assert.deepEqual(t.state,before)
    assert.doesNotMatch(r.advice,/Вернуть шаг к началу/)
    assert.match(r.advice,/Восстановить по примеру/)
  }
})

test('16 · редактор активен только на шаге формы, повторное открытие не изменяет конфигурацию',()=>{
  const main='/etc/nginx/nginx.conf',site='/etc/nginx/sites-available/client.conf'
  for(const [open,form,after,path,file] of [
    ['Открой файл','Исправь вторую строку','Прочти результат теста',main,'nginx.conf'],
    ['Подготовь правку сайта','Верни витрину','Примени после проверки',site,'client.conf']
  ]){
    const t=at(16,open)
    const chain=t.run(t.step.cmd+' && неизвестно')
    assert.equal(chain.state.edit,'')
    assert.match(t.panels(),/Редактор","закрыт/)
    t.ok('sudo vi '+path)
    const editor=at(16,form,t.next())
    assert.ok(editor.panels().includes('"Редактор","'+file+'"'))
    editor.ok()
    const verify=at(16,after,editor.next()),before=verify.state
    for(const cmd of ['nano','vi','vim']){
      const again=verify.run('sudo '+cmd+' '+path)
      assert.ok(again.bad)
      assert.match(again.advice,/сохран.*cat/i)
      assert.deepEqual(verify.state,before)
      assert.match(verify.panels(),/Редактор","закрыт/)
    }
    assert.match(verify.run('cat '+path).out,path===main?/worker_processes auto/:/listen 80/)
    verify.ok()
  }
})
test('16 · старый признак открытого client.conf не перекрывает страницу примерочной и не остаётся в итоге',()=>{
  const old={...at(16,'Что увидит Амина').state,edit:'site'}
  const view=at(16,'Что увидит Амина',old)
  assert.match(view.panels(),/Редактор","закрыт/)
  view.ok()
  const html=at(16,'Страница примерочной',view.next())
  assert.match(html.panels(),/Редактор","index\.html/)
  html.ok()
  let state=html.next()
  for(const name of ['Подключи примерочную','Открой примерочную','Проверка примерочной']){
    const t=at(16,name,state)
    t.run('sudo nano /etc/nginx/sites-available/client.conf')
    assert.equal(t.state.edit,'')
    assert.match(t.panels(),/Редактор","закрыт/)
    t.ok()
    state=t.next()
  }
})
test('17, 19 · ./ в исходном пути работает в конвейере, wc сохраняет указанное имя',()=>{
  const log=at(17,'Отчёт под своим именем')
  assert.match(log.run('cat ./access.log | grep ERROR > ~/errors.log').out,/Permission denied/)
  log.ok('sudo cat ./access.log | grep ERROR > ~/errors.log')
  const day=at(19,'Первый отчёт')
  day.ok('cat ./data/raw/events.log | grep ERROR > reports/errors.txt')
  const count=at(19,'События, а не слова',day.next())
  assert.equal(count.ok('grep ERROR ./data/raw/events.log | wc -l').out,'3')
  count.run('grep ERROR ./data/raw/events.log > errors.txt')
  assert.equal(count.ok('wc -l ./errors.txt').out,'3 ./errors.txt')
})
test('18 · размер 403 у ответа 200 не засчитывается как код, варианты с границей равноправны',()=>{
  const t=at(18,'Отдели код от имени')
  for(const pattern of ["grep ' 40[34] '","grep -E ' (403|404) '","grep -E ' (404|403) '"]){
    const loose=t.run(pattern+' ~/project/shop.log')
    assert.match(loose.out,/" 200 403 /)
    assert.match(loose.advice,/размер|байт/)
  }
  const precise=t.ok().out
  for(const suffix of ['(3|4)','(4|3)'])assert.equal(t.ok("grep -E '\" 40"+suffix+" ' ~/project/shop.log").out,precise)
  assert.deepEqual(precise.split('\n').map(line=>line.split(' ')[8]),['404','403'])
})
test('18 · фильтр по 168 байтам не доказывает выбор всех ошибок ни на экране, ни в файле',()=>{
  const select=at(18,'Все неудачные запросы')
  const bySize="grep ' 168 ' ~/project/shop.log"
  const wrong=select.run(bySize)
  assert.match(wrong.out,/" 200 168 /)
  assert.match(wrong.advice,/размер.*168/)
  const errors=select.ok("grep '\" [45][0-9][0-9] ' ~/project/shop.log").out.split('\n')
  assert.deepEqual(errors.map(row=>row.split(' ')[8]),['404','403','500','401'])
  const save=at(18,'Передай время и путь',select.next())
  const extra=save.run(bySize+' > ~/project/errors.log')
  assert.equal(extra.out,'')
  assert.match(extra.advice,/размер.*168/)
  assert.match(save.panels(),/errors\.log","проверь содержимое/)
  const end=at(18,'Вся ли выгрузка'),files={...end.state.files,'project/errors.log':save.state.files['project/errors.log']}
  const retry=at(18,'Вся ли выгрузка',{...end.state,files})
  assert.match(retry.run(retry.step.cmd).advice,/errors\.log/)
  retry.run(save.step.cmd)
  retry.ok()
  save.ok()
  assert.deepEqual(save.state.files['project/errors.log'],errors)
})

test('8–19 · маршрут сохраняет все шаги и проходит целиком без подмены состояния',()=>{
  assert.deepEqual(ids.map(id=>models[id].steps.length),[15,16,15,16,17,19,18,20,19,15,18,22])
  for(const id of ids){
    const lesson=models[id]
    let state=lesson.start
    for(const [i,step] of lesson.steps.entries()){
      const result=workRun(lesson,i,workEnter(lesson,i,state),step.cmd)
      assert.ok(result.passed,step.name+' · '+result.advice)
      state=result.state
    }
  }
})
