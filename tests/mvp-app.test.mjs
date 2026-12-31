// Все строки ниже получает только JS-модель урока. Оболочка и сеть не нужны.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons,appWithSettings} from '../school/app/lessons.mjs'
import {begin,run} from '../school/net/engine.mjs'

const script='/opt/orders/app.py',unit='/etc/systemd/system/orders.service'
const env='/etc/orders.env',site='/etc/nginx/conf.d/orders.conf'
const restart='systemctl restart orders',shop='curl http://shop.lab'
const errorLog='tail -n 1 /var/log/nginx/error.log'
function task(id,step){
  const lesson=lessons[id-1]
  let state=begin(step-1)
  return {
    send(cmd){
      state=lesson.run(state,cmd,run)
      return state.log.at(-1)?.out
    },
    done:()=>state.done,
    history:()=>state.log,
    won:()=>state.won,
    server:()=>lesson.server(state),
    label:key=>lesson.schemeAt(state).nodes.find(n=>n.id===key)?.ns,
    resume(){
      const restored=lesson.replay(begin(step-1),state.moves,run)
      assert.deepEqual(restored.done,state.done)
      assert.deepEqual(lesson.server(restored),lesson.server(state))
      state=restored
    }
  }
}

test('Приложение · подпись окна не становится сетевым узлом, перенос строки не склеивает команды',()=>{
  const p=task(1,2)
  for(const cmd of ['ip netns exec Первое окно python3 '+script,'python3\n'+script]){
    assert.match(p.send(cmd),/окн|строк/)
    assert.equal(p.server().manual,0)
    assert.deepEqual(p.done(),[])
  }
  p.send('python3 '+script)
  p.send('ip netns exec Второе окно curl localhost:8000')
  assert.ok(!p.won())
  p.send('curl localhost:8000')
  assert.ok(p.won())
})

test('Приложение · обе версии Python объявляют готовность после открытия порта',()=>{
  for(const code of [task(1,1).send('cat '+script),appWithSettings]){
    assert.match(code,/HTTPServer\(\("127\.0\.0\.1", (8000|PORT)\), Orders\)\nprint\("Жду запросы.*\n\w+\.serve_forever\(\)/)
  }
})

test('Приложение · после закрытия окна по локальному IP виден отказ с указанным адресом',()=>{
  const p=task(1,3)
  assert.match(p.send('curl http://127.0.0.1:8000/'),/Failed to connect to 127\.0\.0\.1 port 8000/)
  assert.ok(p.won())
})

test('Приложение · Nginx и файл сайта появляются только в третьем уроке',()=>{
  for(const p of [task(1,11),task(2,10)]){
    for(const cmd of ['cat '+site,'grep -n proxy_pass '+site]){
      assert.match(p.send(cmd),/No such file/)
      assert.deepEqual(p.done(),[])
    }
  }
})

test('Служба · сверь путь, повторно прочитай журнал после ремонта и проверь новый PID',()=>{
  const p=task(1,11)
  assert.match(p.send('systemctl status orders'),/activating \(auto-restart\)/)
  assert.match(p.send('journalctl -u orders -n 3'),/can't open file/)
  p.send("sed -i 's|/opt/order/app\\.py|/opt/orders/app.py|' "+unit)
  assert.equal(p.server().unitPath,script)
  assert.equal(p.server().loadedPath,'/opt/order/app.py')
  p.send('systemctl daemon-reload')
  p.send(restart)
  p.resume()
  assert.match(p.send('journalctl -u orders -n 3'),/python3\[1001\].*8000/)
  for(const flags of ['-n3 -u orders.service','--lines=3 --no-pager --unit=orders']){
    assert.match(p.send('journalctl '+flags),/python3\[1001\].*8000/)
  }
  assert.deepEqual(p.done(),[0,1,2])
  p.send('curl localhost:8000')
  assert.ok(p.won())
})

test('Секреты · допустимы символьные права, чтение проверяется от нужной учётной записи',()=>{
  const p=task(2,5)
  p.send('ls -l '+env)
  p.send('sudo -u www-data cat '+env)
  p.send('chmod u=rw,g=r,o= '+env)
  assert.equal(p.server().mode,644)
  p.send('chmod u=rw,go= '+env)
  assert.equal(p.server().mode,600)
  p.resume()
  assert.match(p.send('sudo --user=www-data cat '+env),/Permission denied/)
  assert.ok(p.won())
})

test('Секреты · на сервере два процесса Python, осмотр портов не заменяет проверку страницы',()=>{
  const p=task(2,3)
  p.send('grep -n environ '+script)
  p.send('PORT=9000 python3 '+script)
  const ports=p.send('ss -lntp')
  assert.match(ports,/127\.0\.0\.1:8000.*python3/)
  assert.match(ports,/127\.0\.0\.1:9000.*python3/)
  assert.doesNotMatch(ports,/nginx/)
  assert.ok(!p.won())
  p.send('curl localhost:9000')
  assert.ok(p.won())
  assert.doesNotMatch(task(2,5).send('ss -tlnp'),/9000/)
})

test('Секреты · явное присваивание ключа не попадает в историю терминала и не включает оплату',()=>{
  const p=task(2,8)
  const marker='lesson-only-test-value'
  assert.match(p.send('PAY_KEY='+marker),/ключ/i)
  assert.ok(!JSON.stringify(p.history()).includes(marker))
  assert.deepEqual(p.done(),[])
  assert.equal(p.server().process.key,false)
})

test('Секреты · повторный sudo не превращает /pay/ в точный путь /pay',()=>{
  const p=task(2,8)
  p.send(restart)
  p.send('sudo sudo curl localhost:8000/pay/')
  assert.ok(!p.won())
  p.send('sudo curl localhost:8000/pay')
  assert.ok(p.won())
})

test('Секреты · схема до поиска не подсказывает новое имя, после запуска журнал относится к новому процессу',()=>{
  const p=task(2,9)
  p.send(restart)
  assert.doesNotMatch(p.label('conf'),/order\.env/)
  p.send('journalctl -u orders -n 4')
  p.send('ls -l /etc/order*')
  assert.match(p.label('conf'),/order\.env/)
  const q=task(2,10)
  q.send('mv /etc/order.env '+env)
  assert.match(q.send('journalctl -u orders -n 4'),/Failed to load environment/)
  q.send('systemctl start orders')
  q.resume()
  assert.match(q.send('journalctl -u orders -n 4'),/Жду запросы на порту 8000/)
  assert.ok(!q.won())
  q.send('curl localhost:8000/pay')
  assert.ok(q.won())
})

test('Прокси · имя из hosts ведёт на тот же сервер, прямой порт не доказывает исправность прокси',()=>{
  const p=task(3,10)
  assert.match(p.send('curl http://shop.lab:8001/'),/Заказы принимаем/)
  assert.match(p.send('curl localhost:8001'),/напрямую|мимо/i)
  assert.match(p.send('curl http://shop.lab:8000/'),/Failed to connect to shop\.lab port 8000/)
  assert.deepEqual(p.done(),[])
  assert.match(p.send(shop),/502/)
  p.send('systemctl status orders')
  p.send('ss -lntp')
  assert.ok(p.won())
})

test('Прокси · без фильтра видна страница, с фильтром только заголовок',()=>{
  const a=task(3,1),b=task(3,1)
  assert.doesNotMatch(a.label('app'),/8000/)
  assert.match(a.send(shop),/<html>[\s\S]*Welcome to nginx![\s\S]*<\/html>/)
  assert.equal(b.send(shop+' | grep title'),'<title>Welcome to nginx!</title>')
  assert.deepEqual(a.done(),b.done())
})

test('Прокси · дополнительная диагностика при повторном 502 доступна без зачёта, ошибка остаётся в журнале после починки',()=>{
  const first=task(3,7)
  first.send('systemctl stop orders')
  assert.doesNotMatch(first.send(errorLog),/Connection refused/)
  first.send(shop)
  assert.match(first.send(errorLog),/Connection refused/)
  assert.ok(first.won())
  const p=task(3,10)
  assert.match(p.send('systemctl status nginx'),/active \(running\)/)
  assert.equal(p.send('systemctl is-active nginx'),'active')
  assert.match(p.send('nginx -t'),/syntax is ok/)
  const refusal=p.send(errorLog)
  assert.match(refusal,/Connection refused.*127\.0\.0\.1:8000/)
  assert.deepEqual(p.done(),[])
  const q=task(3,12)
  q.send("sed -i 's/^PORT=.*/PORT=8000/' "+env)
  q.send(restart)
  q.resume()
  assert.match(q.send('journalctl -u orders -n 1'),/Жду запросы на порту 8000/)
  assert.equal(q.send(shop),'Заказы принимаем')
  assert.match(q.send('journalctl -u orders -n 1'),/GET \/ HTTP\/1\.0" 200/)
  assert.equal(q.send(errorLog),refusal)
  assert.deepEqual(q.done(),[0,1,2])
  q.send('systemctl is-enabled orders nginx')
  assert.ok(q.won())
})

test('Прокси · показываем поиск по началу строки, допускаем прежнюю запись и восстанавливаем старую закладку',()=>{
  const beat=lessons[2].steps[10].do[1]
  assert.match(beat.cmd,/\^PORT=/)
  for(const pattern of ['PORT','^PORT=',"'^PORT='"]){
    const p=task(3,11)
    assert.equal(p.send('grep '+pattern+' '+env),'PORT=8001')
    p.resume()
    p.send('grep proxy_pass '+site)
    assert.ok(p.won())
  }
})
