// Только модели заходов. Введённые строки остаются данными, shell не используется.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {entries,match} from '../school/zahod/index.mjs'
import {practice,guide,unpack,pack} from '../school/zahod/tools.mjs'
import {photoTask,photoScript} from '../school/zahod/photos.mjs'
import {siteTask} from '../school/zahod/site.mjs'
import {shopTask} from '../school/zahod/shop.mjs'
import {serviceTask} from '../school/zahod/service.mjs'

const exercise=mission=>{
  const session=practice(mission)
  const send=line=>session.enter(line)
  function good(...lines){
    let result
    for(const line of lines){
      result=send(line)
      assert.ok(result&&!result.bad,JSON.stringify([line,result,mission.task()]))
    }
    return result
  }
  function wrong(line){const r=send(line);assert.ok(r?.bad,line);return r}
  const tick=()=>session.enter('',true)
  const advance=()=>{for(let i=0;mission.task()?.delay;i++){assert.ok(i<20);tick()}}
  return {mission,session,send,good,wrong,tick,advance,task:mission.task,s:mission.state}
}
const photoStart=['ls','mkdir 2026-07','mv IMG_202607* 2026-07']
const august=['mkdir 2026-08','mv IMG_202608*.jpg 2026-08/']
const nginx='sudo systemctl start nginx'
const siteStart=['Витрина DAYMAYR','ls','cat index.html',nginx]
const log='/var/log/shop/debug.log',config='/srv/shop/config.env'
const light='sudo truncate -s 0 '+log
const db='sudo systemctl restart mysql',restart='sudo systemctl restart shop'
const order='curl -X POST http://localhost/order'
const enable='sudo systemctl enable --now app',start='sudo systemctl start app'
const kill='sudo systemctl kill -s KILL app'

test('сохраняются четыре прежних маршрута и старый формат QR',()=>{
  assert.deepEqual(Object.keys(entries),['foto','sait','avariya','sluzhba'])
  for(const name of Object.keys(entries))assert.equal(match('#'+name)?.name,name)
  assert.equal(match('#/lesson/1'),null)
  assert.deepEqual(unpack(match('#s/WyJhIl0').code),{n:'a',l:[]})
})
test('помощь после 2 и 4 ошибок, ручная помощь и сброс на новой задаче',()=>{
  for(const make of [photoTask,siteTask,shopTask,serviceTask]){
    const {wrong,session,task}=exercise(make())
    for(const h of [0,1,1,2,2]){
      wrong('')
      assert.equal(session.book.help,h)
      const html=guide(task(),h)
      if(h===1)assert.match(html,/class="hint"/)
      if(h===2)assert.match(html,/class="sample"/)
    }
  }
  const {good,wrong,task,session}=exercise(photoTask())
  good(...photoStart)
  assert.doesNotMatch(guide(task(),0),/mkdir/)
  wrong('mkdir 08');wrong('mkdir 08')
  assert.equal(session.book.help,1)
  assert.doesNotMatch(guide(task(),1),/mkdir 2026-08/)
  session.hint()
  assert.match(guide(task(),2),/mkdir 2026-08/)
  good(august[0])
  assert.equal(session.book.help,0)
  assert.equal(session.book.misses,0)
})
test('история возвращает и исправленную строку, и черновик. Перенос начинается с пустой истории',()=>{
  const {good,wrong,session}=exercise(photoTask())
  good('ls');wrong('ьлвшк')
  assert.equal(session.recall(1,'текущая'),'ьлвшк')
  assert.equal(session.recall(1,''),'ls')
  assert.equal(session.recall(-1,''),'ьлвшк')
  assert.equal(session.recall(-1,''),'текущая')
  good(...photoStart.slice(1))
  assert.equal(session.recall(1,''),'')
  assert.doesNotMatch(JSON.stringify(session.book.rows),/202607\*/)
  good('clear');assert.equal(session.book.rows.length,0)
})
test('фото — чужой месяц, пропущенный просмотр скрипта и sh не получают зачёт',()=>{
  const {good,wrong,task,s}=exercise(photoTask())
  assert.match(good('ls').out,/IMG_20260714/)
  wrong('mkdir 07')
  good('mkdir 2026-07')
  wrong('mkdir 2026-01');wrong('mv IMG_202601* 2026-01')
  wrong('mv IMG_202608* 2026-07')
  assert.deepEqual(s.moved,[])
  assert.match(good(photoStart[2]).note,/41 снимок\./)
  assert.doesNotMatch(good('ls').out,/IMG_202607/)
  assert.match(good('ls 2026-07').out,/IMG_202607/)
  assert.match(good(...august).note,/38 снимков/)
  wrong('bash razbor.sh')
  assert.equal(task().step,5)
  assert.equal(good('cat razbor.sh').out,photoScript)
  wrong('sh razbor.sh')
  assert.match(good('bash razbor.sh').note,/233 снимка/)
  assert.equal(s.moved.length,12)
  assert.match(good('bash razbor.sh').note,/Новых снимков нет/)
  assert.match(photoScript,/\[ -f "\$f" \] \|\| continue/)
  assert.ok(photoScript.includes('${f:4:4}')&&photoScript.includes('${f:8:2}'))
  assert.match(photoScript,/dir="\$year-\$month"/)
  assert.match(photoScript,/mv -n/)
})
test('три времени cron, запуск из ~/Фото и самостоятельная проверка декабря',()=>{
  for(const [choice,spec,day] of [['1','0 3 * * *','31 декабря · 03:00'],['2','0 3 * * 0','3 января 2027 · 03:00'],['3','0 * * * *','30 декабря · 19:00']]){
    const {good,wrong,mission,s}=exercise(photoTask())
    good(...photoStart,...august,'cat razbor.sh','bash razbor.sh')
    wrong('4')
    assert.equal(good(choice).out,spec+' cd ~/Фото && bash razbor.sh')
    const restored=exercise(photoTask(JSON.parse(JSON.stringify(s))))
    assert.ok(restored.tick().out.includes(day))
    assert.equal(restored.task().step,9)
    assert.match(restored.good('ls 2026-12').note,/35/)
    assert.equal(restored.task(),null)
    assert.match(restored.mission.finish(),/326 снимков/)
    assert.equal(mission.task().step,8)
  }
})
test('сайт — сервер, права, исходник, восстановление после >, новая остановка и QR',()=>{
  const {good,wrong,s,mission,task,session}=exercise(siteTask())
  wrong('a'.repeat(29))
  good(...siteStart.slice(0,3))
  assert.equal(good('pwd').out,'/var/www/html')
  wrong('systemctl start nginx')
  good(nginx)
  wrong('echo "Только строка" > index.html')
  assert.equal(s.intact,false)
  assert.equal(good('cat index.html').out,'Только строка')
  const view={}
  mission.paint(view)
  assert.doesNotMatch(view.innerHTML,/Витрина DAYMAYR|Скоро открытие/)
  assert.equal(task().key,'restore')
  wrong('echo "Другая строка" >> index.html')
  good('cp ~/index.html.bak index.html')
  assert.match(good('cat index.html').out,/<h1>Витрина DAYMAYR<\/h1>/)
  wrong(`echo '<script>alert(1)</script>' >> index.html`)
  good(`echo '<p>Завтра в 10</p>' >> index.html`)
  const html=good('cat index.html').out
  assert.ok(html.endsWith('<p>Скоро открытие</p>\n<p>Завтра в 10</p>'))
  assert.doesNotMatch(html,/<\/html>[\s\S]+<p>/)
  assert.equal(s.live,false)
  assert.equal(session.recall(1,''),'')
  assert.doesNotMatch(guide(task(),0),/systemctl/)
  good('sudo systemctl restart nginx.service')
  assert.equal(task(),null)
  const finish=mission.finish(),code=finish.match(/href="#s\/([\w-]+)"/)[1]
  assert.deepEqual(unpack(code),{n:siteStart[0],l:['Скоро открытие','Завтра в 10']})
  assert.ok(finish.includes('https://cyberobarg.ru/#s/'+code))
  assert.match(finish,/<svg class="qr"/)
})
test('сайт — текст без разметки остаётся текстом, чужая разметка в названии экранируется',()=>{
  const {good,mission,wrong,task}=exercise(siteTask())
  good('<b>Афиша</b>',...siteStart.slice(1),'sudo systemctl stop nginx')
  assert.equal(task().key,'off')
  wrong('echo "Афиша" >> index.html')
  good(nginx,'echo "Пятница  14:00" >> index.html')
  const html=good('cat index.html').out
  assert.ok(html.endsWith('\nПятница  14:00'))
  assert.match(html,/&lt;b&gt;/)
  good(nginx)
  assert.doesNotMatch(mission.finish(),/<b>Афиша<\/b>/)
  assert.ok(mission.finish().includes(pack({n:'<b>Афиша</b>',l:['Скоро открытие','Пятница  14:00']})))
})

test('авария — у каждой подсказки свой наблюдаемый результат, команда читает текущую папку',()=>{
  const {good,wrong,task,s,mission}=exercise(shopTask())
  wrong(db)
  assert.equal(task().key,'reason')
  assert.match(good('journalctl -u mysql').out,/No space left/)
  assert.match(good('df -h').out,/100%/)
  assert.match(good('du -sh /var/*').out,/31\.4G\s+\/var\/log/)
  good('cd /var/log')
  assert.match(good('du -sh *').out,/31G\s+\/var\/log\/shop/)
  assert.match(good('du -sh shop/*').out,/debug\.log/)
  assert.equal(task().key,'clear')
  wrong('> '+log);wrong('sudo echo "" > '+log)
  wrong('truncate -s 0 '+log);wrong('sudo rm /var/backups/shop-2026-12-29.sql.gz')
  assert.equal(s.log,31)
  good('sudo truncate -s 0 shop/debug.log')
  assert.equal(task().key,'space')
  assert.match(good('df -h').out,/31G/)
  good(db)
  assert.equal(task().key,'config')
  good(order)
  assert.equal(s.done,false,'авария не закрыта, пока пишется debug')
  assert.match(good('cat '+config).out,/LOG_LEVEL=debug/)
  wrong('nano '+config)
  good('sudo nano '+config)
  wrong('LOG_LEVEL=verbose')
  good('Отмена')
  assert.equal(s.level,'debug')
  good('sudo nano '+config,'LOG_LEVEL=info')
  assert.equal(s.running,'debug')
  good('sudo systemctl start shop')
  assert.equal(s.running,'debug')
  good(restart)
  assert.equal(s.running,'info')
  assert.equal(task().key,'test')
  wrong('curl http://localhost/order')
  good('curl localhost')
  assert.equal(s.done,false)
  assert.match(good(order).out,/201 Created/)
  assert.equal(task(),null)
  assert.match(mission.finish(),/уровень info/)
})
test('авария — удалённый открытый файл, восстановление из сохранённого состояния и остановка nginx',()=>{
  const first=exercise(shopTask())
  first.good('sudo rm '+log)
  first.wrong(light)
  assert.equal(first.task().cmd,'sudo lsof +L1')
  assert.match(first.good('df -h').out,/100%/)
  assert.doesNotMatch(first.good('ls /var/log/shop').out,/debug\.log/)
  first.wrong(db)
  assert.match(first.good('sudo lsof +L1').out,/31G.*deleted/)
  const {good,wrong,task,s}=exercise(shopTask(JSON.parse(JSON.stringify(first.s))))
  assert.equal(task().cmd,restart)
  good(restart)
  assert.equal(s.held,0)
  assert.match(good('df -h').out,/31G/)
  good(db,'sudo nano '+config,'LOG_LEVEL=info',restart,'sudo systemctl stop nginx')
  assert.equal(task().key,'nginx')
  assert.match(good('systemctl status nginx').out,/inactive/)
  assert.doesNotMatch(good('cat /var/log/nginx/error.log').out,/upstream sent 500/)
  wrong(order)
  assert.equal(s.done,false)
  good(nginx,order)
  assert.equal(task(),null)
})
test('повтор аварии начинается с уже удалённого журнала. Подсказки доводят до результата',()=>{
  const {s,task,good}=exercise(shopTask(undefined,true))
  assert.equal(s.held,31)
  assert.equal(s.gone,true)
  const keys=[]
  while(task()){
    keys.push(task().key)
    assert.ok(keys.length<20)
    good(task().cmd)
  }
  assert.ok(keys.includes('held'))
  assert.ok(keys.includes('release'))
  assert.ok(!keys.includes('clear'))
})
test('служба — ручной запуск не включает её при загрузке, нельзя задеть другую службу',()=>{
  const {good,wrong,s,task}=exercise(serviceTask())
  good('node app.js','1')
  assert.equal(s.up,false)
  wrong('on-success');wrong('no')
  good('always',start)
  assert.equal(s.up,true)
  assert.equal(s.enabled,false)
  assert.equal(task().key,'enable')
  assert.equal(good('systemctl is-enabled app').out,'disabled')
  good('sudo systemctl enable app')
  assert.equal(task().key,'crash')
  wrong('sudo pkill -9 -f app.js')
  wrong('sudo systemctl kill -s KILL mysql')
  wrong('sudo kill -9 111')
  wrong('sudo systemctl start')
  assert.equal(s.crashes,0)
  good('sudo systemctl stop app')
  assert.equal(s.up,false)
  assert.equal(task().key,'start')
  good(start)
  assert.equal(task().key,'crash')
})
for(const [lang,cmd,path] of [['node','node app.js','/usr/bin/node app.js'],['python','python3 app.py','/usr/bin/python3 app.py'],['go','./app','/srv/app']]){
  test('служба '+lang+' — пять запусков, прогноз, сброс, восстановление, автозагрузка',()=>{
    const first=exercise(serviceTask()),view={}
    first.good(lang,cmd,'1','always')
    first.mission.paint(view)
    assert.match(view.innerHTML,/WorkingDirectory=\/srv\/app/)
    assert.ok(view.innerHTML.includes('ExecStart='+path))
    first.good(enable)
    const pid=first.s.pid
    first.wrong('systemctl kill -s KILL app')
    first.good(lang==='go'?'sudo kill -9 '+pid:kill)
    assert.equal(first.s.up,false)
    assert.equal(first.send(start),undefined)
    const {mission,s,good,wrong,task,tick,advance,session}=exercise(serviceTask(JSON.parse(JSON.stringify(first.s))))
    tick()
    assert.equal(s.up,true);assert.notEqual(s.pid,pid)
    assert.equal(s.starts.length,2)
    good('3');advance()
    assert.equal(s.crashes,4)
    assert.equal(s.starts.length,5)
    assert.equal(task().key,'forecast')
    wrong('да')
    assert.equal(s.crashes,4)
    good('нет');advance()
    assert.equal(s.crashes,5)
    assert.equal(s.up,false)
    assert.equal(task().key,'reset')
    assert.match(good('journalctl -u app').out,/start-limit-hit/)
    assert.match(good('systemctl status app').out,/start-limit-hit/)
    wrong(start)
    good('sudo systemctl reset-failed app')
    assert.equal(s.up,false)
    assert.equal(s.starts.length,0)
    assert.equal(session.recall(1,''),'')
    assert.doesNotMatch(guide(task(),0),/sudo systemctl start/)
    good(start)
    const before=s.pid
    good('1');advance()
    assert.notEqual(s.pid,before)
    assert.equal(s.enabled,true)
    assert.match(good('systemctl status app').out,/enabled[\s\S]+active \(running\)/)
    assert.equal(task(),null)
    assert.match(mission.finish(),/WorkingDirectory=\/srv\/app/)
    assert.doesNotMatch(mission.finish(),/ничего не заметили/)
  })
}

test('на любом шаге путь из подсказок достижим, состояние переживает каждый переход',()=>{
  for(const make of [photoTask,siteTask,shopTask,serviceTask]){
    let m=make(),steps=0
    while(m.task()){
      const t=m.task(),ses=practice(m)
      assert.ok(++steps<35,m.title)
      if(t.delay)ses.enter('',true)
      else{
        assert.ok(t.cmd,t.title)
        const r=ses.enter(t.cmd)
        assert.ok(!r.bad,JSON.stringify([t,r]))
      }
      m=make(JSON.parse(JSON.stringify(m.state)))
    }
    assert.ok(m.finish().includes('href='))
  }
})

test('другой порядок действий не оставляет тупиков. Проверяем подсказку после каждого отклонения',()=>{
  const variations=[
    [photoTask,[...photoStart,...august,'sh razbor.sh','bash razbor.sh','mv IMG_202607* 2026-08']],
    [siteTask,[nginx,'sudo systemctl stop nginx','echo "Замена" > index.html','cat index.html','cp ~/index.html.bak index.html']],
    [shopTask,[light,'sudo rm '+log,db,restart,'sudo systemctl stop nginx','sudo systemctl stop shop','sudo systemctl stop mysql',
      'df -h','du -sh /var/log/*','cd /srv/shop','sudo nano '+config,'LOG_LEVEL=info','sudo lsof +L1',order]],
    [serviceTask,[start,enable,kill,'sudo systemctl stop app','sudo systemctl restart app','sudo systemctl reset-failed app','no','1']]
  ]
  for(const [make,commands] of variations){
    const base=make(),path=practice(base)
    let n=0
    while(base.task()){
      const from=base.task()
      assert.ok(++n<40)
      if(!from.delay)for(const command of commands){
        const branch=make(structuredClone(base.state)),run=practice(branch)
        run.enter(command)
        let attempts=0
        while(branch.task()){
          const t=branch.task()
          const outcome=t.delay?run.enter('',true):run.enter(t.cmd)
          assert.ok(!outcome.bad&&++attempts<40,JSON.stringify([from.key,command,t.key,t.cmd,outcome]))
        }
      }
      if(from.delay)path.enter('',true)
      else path.enter(from.cmd)
    }
  }
})

test('слишком длинная QR-ссылка оставляет файл неизменным, строку можно сократить',()=>{
  const {s,good,wrong,mission}=exercise(siteTask())
  good('茶'.repeat(28),...siteStart.slice(1))
  assert.match(wrong(`echo "${'茶'.repeat(60)}" >> index.html`).note,/QR/)
  assert.equal(s.text,'')
  assert.equal(s.intact,true)
  good(`echo "${'茶'.repeat(54)}" >> index.html`,'cat index.html',nginx)
  assert.match(mission.finish(),/<svg class="qr"/)
})
