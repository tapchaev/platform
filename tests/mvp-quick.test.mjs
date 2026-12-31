// Ввод передаём моделям заданий. Команды, файловая система и часы остаются внутри JS.
import test from 'node:test'
import assert from 'node:assert/strict'
import {practice,guide,unpack} from '../school/zahod/tools.mjs'
import {photoTask} from '../school/zahod/photos.mjs'
import {siteTask} from '../school/zahod/site.mjs'
import {shopTask} from '../school/zahod/shop.mjs'
import {serviceTask} from '../school/zahod/service.mjs'
import {chapters,developer} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'

function reach(m,key){
  const session=practice(m)
  for(let n=0;m.task()?.key!==key;n++){
    const t=m.task()
    assert.ok(t&&n<35,String(key))
    const result=session.enter(t.cmd||'',!!t.delay)
    assert.ok(!result.bad,result.note)
  }
  return line=>session.enter(line)
}

test('фото — до переноса можно проверить тот же шаблон, после переноса выборка пуста',()=>{
  const m=photoTask(),send=reach(m,2)
  assert.match(send('ls IMG_202607*').note,/41 снимок/)
  assert.match(send('ls IMG_2026071*').note,/16 снимков/)
  assert.deepEqual(m.state.moved,[])
  const wide=send('mv IMG_2026* 2026-07')
  assert.ok(wide.bad)
  assert.match(wide.note,/IMG_2026(?!07)\d{4}_\d+\.jpg/)
  assert.match(send('mv IMG_202607* 07').note,/год/)
  assert.deepEqual(m.state.moved,[])
  send('mv IMG_202607* 2026-07')
  assert.ok(send('ls IMG_202607*').bad)
  assert.match(send('ls *.jpg').note,/271 снимок/)
  assert.match(send('ls 2026-07').out,/IMG_202607/)
  assert.equal(m.task().key,3)
})

test('фото — момент первого запуска известен из выбора, у cron разобраны поля и звёздочка',()=>{
  const m=photoTask(),send=reach(m,7)
  assert.match(guide(m.task(),0),/воскресеньям.*03:00/i)
  const r=send('2')
  assert.match(r.out,/^0 3 \* \* 0 /)
  assert.match(r.note,/минут.*час.*день.*месяц.*недел/i)
  assert.match(r.note,/\*/)
})

test('фото — в выборке декабря можно найти новый снимок, в итоге видно выбранное время',()=>{
  const m=photoTask(),send=reach(m,7)
  send('2')
  const check=reach(m,9)
  const example=m.task().text.match(/IMG_202612\d{2}_\d{4}\.jpg/)?.[0]
  assert.ok(example)
  assert.ok(check('ls 2026-12').out.includes(example))
  assert.match(m.finish(),/3 января 2027 · 03:00/)
})

test('афиша — даже пустое перенаправление стирает страницу, копия восстанавливает заголовок',()=>{
  for(const cmd of ["echo '' > index.html",'echo > index.html']){
    const m=siteTask(),send=reach(m,4)
    assert.ok(send(cmd).bad)
    assert.equal(m.task().key,'restore')
    assert.equal(send('cat index.html').out,'')
    send('cp ~/index.html.bak index.html')
    assert.match(send('cat index.html').out,/<h1>.*<\/h1>/)
    assert.equal(m.task().key,4)
  }
})

test('афиша — ключ echo не выдаётся за строку, повторное чтение не переносит часы ещё раз',()=>{
  const m=siteTask(),send=reach(m,4)
  for(const option of ['-n','-e','-En']){
    assert.ok(send("echo '"+option+"' >> index.html").bad)
    assert.equal(m.task().key,4)
    assert.equal(m.state.text,'')
  }
  send("echo '<p>-n</p>' >> index.html")
  assert.match(send('cat index.html').note,/час/)
  assert.equal(send('cat index.html').note,'')
  assert.equal(m.task().key,6)
})

test('афиша — символы вне BMP целиком проходят путь от заголовка до ссылки',()=>{
  const name='🌷'.repeat(28),line='👋'.repeat(31)
  const m=siteTask(),send=reach(m,0)
  assert.ok(send(name+'!').bad)
  assert.ok(!send(name).bad)
  const add=reach(m,4)
  assert.ok(!add('echo "'+line+'" >> index.html').bad)
  reach(m,undefined)
  const packed=m.finish().match(/href="#s\/([\w-]+)"/)[1]
  assert.deepEqual(unpack(packed),{n:name,l:['Скоро открытие',line]})
})

test('авария — смена каталога не игнорирует лишний путь или попытку выполнить cd через sudo',()=>{
  const m=shopTask()
  for(const cmd of ['cd /var /etc','sudo cd /var','cd --unknown']){
    assert.ok(m.run(cmd).bad,cmd)
    assert.equal(m.run('pwd').out,'/home/you')
  }
  assert.ok(!m.run('cd /var/log/../log/shop').bad)
  assert.equal(m.run('pwd').out,'/var/log/shop')
})

test('авария — через несуществующий каталог или обычный файл журнал не найти и не обнулить',()=>{
  const m=shopTask(),send=reach(m,'clear')
  for(const path of ['/var/нет/../log/shop/debug.log','/var/log/shop/debug.log/','/var/log/syslog/../shop/debug.log']){
    for(const cmd of ['df -h ','du -sh ','sudo truncate -s 0 ','sudo rm '])assert.ok(send(cmd+path).bad,cmd+path)
    assert.equal(m.state.log,31)
    assert.equal(m.task().key,'clear')
  }
  send('cd /var/log')
  assert.ok(!send('sudo truncate -s0 ./shop/debug.log').bad)
  assert.equal(m.task().key,'space')
})

test('авария — у df видны единицы и тип при запросе, после очистки проверено место',()=>{
  const m=shopTask(),send=reach(m,'disk')
  assert.match(send('df /').out,/1K-blocks[\s\S]*41943040/)
  assert.match(send('df -Th /').out,/Type[\s\S]*ext4\s+40G.*100%/)
  send('sudo truncate -s 0 /var/log/shop/debug.log')
  assert.match(send('df -h').out,/40G\s+9G\s+31G\s+23%/)
  assert.equal(m.task().key,'mysql')
})

test('авария — журнал и PID отражают запуск базы, смену процесса и сохранённый шаг',()=>{
  const m=shopTask(),send=reach(m,'mysql')
  const process=run=>run('ps aux').out.match(/(\d+) shop +node/)?.[1]
  const before=process(send)
  assert.match(send('journalctl -u mysql -n1').out,/Shutdown complete/)
  send('sudo systemctl start mysql')
  assert.match(send('journalctl -u mysql -n1').out,/ready for connections/)
  assert.match(send('tail -n1 /var/log/mysql/error.log').out,/ready for connections/)
  assert.match(send('journalctl -u mysql').out,/No space left/)
  reach(m,'test')
  const restored=shopTask(structuredClone(m.state)),check=reach(restored,'test'),after=process(check)
  assert.ok(before&&after&&before!==after)
  assert.ok(check('journalctl -u shop -n1').out.includes('shop['+after+']'))
  assert.match(check('journalctl -u shop -n1').out,/LOG_LEVEL=info/)
  check('sudo systemctl stop mysql')
  assert.match(check('journalctl -u mysql -n1').out,/Shutdown complete/)
  assert.equal(restored.task().key,'mysql')
})

test('авария — после повторов причина доступна, у процесса из старого снимка свой PID',()=>{
  const m=shopTask()
  for(let i=0;i<15;i++)m.run('sudo systemctl stop mysql')
  assert.match(m.run('journalctl -u mysql').out,/No space left/)
  assert.equal(m.task().key,'disk')
  const previous=shopTask({db:true,failed:false,log:0})
  previous.run('sudo systemctl restart shop')
  const rows=previous.run('ps aux').out.split('\n').slice(1)
  assert.equal(new Set(rows.map(line=>line.trim().split(' ')[0])).size,3)
})

test('авария — один заказ после проверки настроек, в итоге видны статус, номер и свободное место',()=>{
  for(const flags of ['-iXPOST','-siX POST','-i --request POST']){
    const m=shopTask(),send=reach(m,'test')
    assert.ok(send('curl -IXPOST localhost/order').bad)
    assert.ok(send('curl -iXPOST localhost/other').bad)
    assert.equal(m.state.orders,0)
    assert.match(send('curl '+flags+' localhost/order').out,/^HTTP\/1.1 201 Created/)
    assert.equal(m.state.orders,1)
    assert.equal(m.task(),null)
    assert.match(m.finish(),/201 Created[\s\S]*№1[\s\S]*31 ГБ свободно/)
    assert.match(m.finish(),/href="#\/courses\/5"/)
  }
})

for(const [create,url] of [[serviceTask,'localhost:3000'],[shopTask,'localhost']]){
  test('curl · '+url+' · тихий режим скрывает ошибку соединения, -S её возвращает',()=>{
    const m=create(),p=practice(m)
    if(create===shopTask)p.enter('sudo systemctl stop nginx')
    const step=m.task().key
    for(const flags of ['-s','-si','-i -s','--silent']){
      const r=p.enter('curl '+flags+' '+url)
      assert.equal(r.out,'',flags)
      assert.match(r.note,/-sS/)
      assert.equal(m.task().key,step)
    }
    for(const flags of ['','-isS','-s -S','--show-error --silent']){
      assert.match(p.enter('curl '+flags+' '+url).out,/Connection refused/,flags)
      assert.equal(m.task().key,step)
    }
  })
}

test('служба — запуск только из выбранной папки, без прав администратора',()=>{
  const m=serviceTask(),send=reach(m,'node')
  assert.doesNotMatch(send('ls').out,/app\.py/)
  for(const cmd of ['python3 app.py','./app','sudo node app.js']){
    assert.ok(send(cmd).bad,cmd)
    assert.equal(m.task().key,'node')
    assert.equal(m.state.up,false)
  }
  send('python')
  assert.match(send('ls').out,/app\.py/)
  assert.match(send('python3 app.py').out,/listening/)
  assert.equal(m.task().key,'lid')
})

test('служба — рукописный ответ не смешивается с командой, время и PID можно сверить',()=>{
  const m=serviceTask(),reply=reach(m,'policy')
  assert.ok(reply('sudo always').bad)
  assert.equal(m.task().key,'policy')
  const reboot=reach(m,'boot'),previous=m.state.pid
  reboot('1')
  const resumed=serviceTask(structuredClone(m.state))
  const verify=reach(resumed,'verify')
  assert.notEqual(resumed.state.pid,previous)
  verify('systemctl status app')
  const html=resumed.finish()
  assert.ok(html.includes('PID '+previous))
  assert.ok(html.includes('Main PID: '+resumed.state.pid))
  assert.match(html,/по одной учебной секунде/)
})

test('из службы доступны 18 уроков маршрута и отдельно три урока про приложение',()=>{
  const m=serviceTask()
  reach(m,undefined)
  const html=m.finish()
  assert.match(html,/href="#\/dev\?from=sluzhba"[^>]*>Я пишу код · 18 уроков/)
  assert.match(html,/href="#\/dev"[^>]*>Своё приложение · 3 урока/)
  const ids=developer.flatMap(p=>p.ids)
  assert.deepEqual(ids,[29,26,27,12,20,17,24,23,45,6,37,48,5,10,21,47,44,49])
  const all=chapters.flatMap(p=>p.ids)
  assert.deepEqual(ids.map(id=>all.indexOf(id)+1),[10,13,14,15,16,17,18,20,21,22,23,24,26,27,28,29,30,49])
  assert.ok(ids.every(id=>courseTitles[id]))
})
