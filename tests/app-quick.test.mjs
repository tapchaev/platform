import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../school/app/lessons.mjs'
import {appCards} from '../school/app/cards.mjs'
import {words} from '../school/app/words.mjs'
import {explainer} from '../school/net/words.mjs'
import {begin,run,seat} from '../school/net/engine.mjs'

const explain=explainer(words)
const restart='systemctl restart orders',reload='systemctl daemon-reload'
const shop='curl http://shop.lab',orders='curl localhost:8000',pay=orders+'/pay'
const access='sudo -u www-data cat /etc/orders.env',chmod='chmod 0600 /etc/orders.env'
const list='ls -l /etc/orders.env',move='mv /etc/order.env /etc/orders.env'

function practice(id,number){
  const l=lessons[id-1],step=l.steps[number-1]
  let s=begin(number-1)
  const send=cmd=>{
    s=l.run(s,cmd,run)
    return s.log.at(-1)
  }
  const good=cmd=>{
    const n=s.done.length,r=send(cmd)
    assert.ok(!r.slip&&s.done.length===n+1,JSON.stringify([id,number,cmd,r]))
    return r.out
  }
  const no=cmd=>{
    const before=s.done,r=send(cmd)
    assert.deepEqual(s.done,before,cmd)
    assert.equal(s.won,false,cmd)
    return r.out
  }
  return {good,no,step,server:()=>l.server(s),view:()=>l.schemeAt(s),seat:()=>seat(l,s),won:()=>s.won}
}

test('два окна — сервер на переднем плане не передаёт управление следующей команде',()=>{
  for(const [id,n,cmd,curl] of [[1,2,'python3 /opt/orders/app.py',orders],[2,3,'PORT=9000 python3 /opt/orders/app.py','curl localhost:9000']]){
    const p=practice(id,n)
    if(id===2)p.good(p.step.do[0].cmd)
    assert.match(p.no(cmd+' && '+curl),/окн/)
    p.no(cmd+'; '+curl)
    assert.equal(p.seat(),'Первое окно')
    p.good(cmd)
    assert.equal(p.seat(),'Второе окно')
    assert.equal(p.good(curl),'Заказы принимаем')
    assert.ok(p.won())
  }
})

test('путь в файле, копия systemd, процесс и проверка заказов меняются по очереди',()=>{
  const p=practice(1,11)
  p.no(restart);p.no(reload)
  p.no("sed -i 's| /opt/order/ | /opt/orders/ |' /etc/systemd/system/orders.service")
  assert.match(p.no(orders),/Failed to connect/)
  assert.equal(p.server().unitPath,'/opt/order/app.py')
  assert.match(p.no('cat /etc/systemd/system/orders.service'),/\/opt\/order\/app.py/)
  p.good(p.step.do[0].cmd)
  assert.equal(p.server().unitPath,'/opt/orders/app.py')
  assert.equal(p.server().loadedPath,'/opt/order/app.py')
  assert.match(p.no(restart),/на диске|changed on disk/)
  p.no('systemctl daemon-reload.service')
  p.good(reload)
  assert.equal(p.server().loadedPath,'/opt/orders/app.py')
  assert.equal(p.server().process,null)
  assert.match(p.no(orders),/Failed to connect/)
  p.good(restart)
  assert.match(p.no('systemctl status orders.service --no-pager'),/Active: active \(running\)[\s\S]*Main PID: 1001/)
  assert.equal(p.good('curl http://127.0.0.1:8000/'),'Заказы принимаем')
  assert.ok(p.won())
  assert.match(appCards[1].question,/счётчик/)
  assert.doesNotMatch(lessons[0].home.show,/sudo reboot/)
})

test('строгое чтение файла от имени www-data и актуальные права',()=>{
  const p=practice(2,5)
  p.no(chmod)
  assert.match(p.good(list),/^-rw-r--r--/)
  assert.match(p.no('-u www-data cat /etc/orders.env'),/sudo/)
  const key=p.good(access)
  assert.match(key,/^PORT=8000\nPAY_KEY=/)
  assert.equal(p.no(access),key)
  p.good(chmod)
  assert.match(p.no(list),/^-rw-------/)
  assert.equal(p.no('cat /etc/orders.env'),key)
  p.no('-u www-data cat /etc/orders.env')
  assert.match(p.good(access),/Permission denied/)
  assert.ok(p.won())
})

test('окружение процесса появляется при запуске. Только точный /pay проверяет ключ',()=>{
  const p=practice(2,7)
  p.good(p.step.do[0].cmd)
  assert.equal(p.server().loadedEnv,'')
  p.good(reload)
  assert.equal(p.server().loadedEnv,'/etc/orders.env')
  assert.equal(p.good(pay),'Нет ключа оплаты')
  const q=practice(2,8)
  assert.match(q.no(pay),/Нет ключа оплаты/)
  q.good(restart)
  for(const url of [pay+'/',pay+'?x=1',pay+'//',orders+'/test/pay',orders]){
    const out=q.no(url)
    assert.match(out,/Заказы принимаем/)
    assert.doesNotMatch(out,/Оплата включена/)
  }
  assert.equal(q.good('curl -s http://127.0.0.1:8000/pay'),'Оплата включена')
})

test('отсутствующий файл останавливает запуск. Переименование не запускает службу',()=>{
  const p=practice(2,9)
  assert.match(p.good(restart),/failed/)
  assert.equal(p.server().process,null)
  for(const action of ['systemctl start orders.service',restart]){
    const q=practice(2,10)
    q.no(restart)
    q.good(move)
    assert.equal(q.server().envName,'/etc/orders.env')
    assert.match(q.no(pay),/Failed to connect/)
    q.good(action)
    assert.equal(q.good(pay),'Оплата включена')
    assert.ok(q.won())
  }
})

test('Nginx — синтаксис до применения, запуск остановленной службы, явный :80',()=>{
  const p=practice(3,5)
  p.no('systemctl reload nginx')
  assert.match(p.no(shop),/Welcome to nginx/)
  p.good('sudo nginx -t')
  assert.match(p.no(shop),/Welcome to nginx/)
  p.good('systemctl reload nginx')
  assert.equal(p.good(shop+':80/'),'Заказы принимаем')
  const q=practice(3,8)
  assert.match(q.no(shop),/502/)
  q.good(restart)
  assert.equal(q.good(shop+':80/'),'Заказы принимаем')
})

test('самостоятельный ремонт — показания прокси, файла и процесса не подменяют друг друга',()=>{
  const p=practice(3,10)
  assert.match(p.good(shop),/502/)
  p.good('systemctl is-active orders')
  assert.match(p.good('ss -lntp'),/8001/)
  const nodes=p.view().nodes
  assert.match(nodes.find(n=>n.id==='app').ns,/8001/)
  assert.match(nodes.find(n=>n.id==='nginx').ns,/8000/)
  const q=practice(3,11)
  q.no('grep "proxy_pass /etc/nginx/conf.d/orders.conf"')
  assert.match(q.good(q.step.do[0].cmd),/8000/)
  q.no('grep "PORT /etc/orders.env"')
  assert.equal(q.good("grep '^PORT=' /etc/orders.env"),'PORT=8001')
  const r=practice(3,12)
  r.no(restart)
  r.no("sed -i 's/^PORT=.*/PORT=8002/' /etc/orders.env")
  r.good("sed -i 's/^PORT=.*/PORT=8000/' /etc/orders.env")
  assert.equal(r.server().envPort,8000)
  assert.equal(r.server().process.port,8001)
  assert.match(r.no('ss -tlnp'),/127\.0\.0\.1:8001/)
  assert.match(r.no(shop),/502/)
  r.no('systemctl is-enabled orders nginx')
  r.good(restart)
  assert.equal(r.server().process.port,8000)
  assert.match(r.no('ss -lntp'),/127\.0\.0\.1:8000/)
  assert.equal(r.good(shop),'Заказы принимаем')
  r.no('systemctl is-enabled orders orders')
  assert.equal(r.good('systemctl is-enabled nginx.service orders.service'),'enabled\nenabled')
  assert.ok(r.won())
})

test('эквивалентные правки и чтение с номерами строк сохраняют реальный вывод',()=>{
  const path=practice(1,11)
  path.no("sed -i 's|/opt/order|/opt/other|' /etc/systemd/system/orders.service")
  path.no("sed -i 's|order|orders|' /etc/systemd/system/orders.service") // Изменит и User=orders.
  path.good("sed -i 's|/opt/order|/opt/orders|' /etc/systemd/system/orders.service")
  assert.equal(path.server().unitPath,'/opt/orders/app.py')
  path.good(reload);path.good('systemctl start orders');path.good(orders)
  const env=practice(2,7)
  assert.match(env.good('grep -n EnvironmentFile /etc/systemd/system/orders.service'),/^\d+:EnvironmentFile=\/etc\/orders\.env$/)
  assert.match(practice(2,7).good('cat /etc/systemd/system/orders.service'),/\[Service\][\s\S]*EnvironmentFile=/)
  const lost=practice(2,9)
  lost.good(restart);lost.good('journalctl -u orders -n 4')
  assert.match(lost.good('ls -l /etc/order*'),/^-rw------- .*\/etc\/order\.env$/)
  const restore=practice(2,10)
  restore.no('mv -i /etc/orders.env /etc/order.env')
  restore.good('mv -i /etc/order.env /etc/orders.env')
  assert.equal(restore.server().process,null)
  const port=practice(3,12)
  port.no("sed -i 's/^PORT=8002/PORT=8000/' /etc/orders.env")
  port.good("sed -i 's/^PORT=8001/PORT=8000/' /etc/orders.env")
  assert.equal(port.server().envPort,8000)
  assert.equal(port.server().process.port,8001)
})

test('Nginx — заголовок подтверждает 502, пустая выборка не доказывает восстановление',()=>{
  const down=practice(1,3)
  assert.match(down.no('curl -s localhost:8000'),/скрыто/)
  assert.match(down.good('curl -sS localhost:8000'),/Failed to connect/)
  const title='curl -s http://shop.lab | grep title'
  assert.match(practice(3,1).good(shop),/Welcome to nginx/)
  const p=practice(3,7)
  p.good('systemctl stop orders')
  assert.match(p.good(title),/^<head><title>502 Bad Gateway<\/title><\/head>$/)
  const q=practice(3,10)
  assert.match(q.good('ss -t -lnp'),/8001/)
  q.no('ss -tlnp')
  q.no('curl localhost:8001')
  q.good(title)
  q.good('systemctl is-active orders')
  assert.ok(q.won())
  const r=practice(3,11)
  r.no('cat /etc/orders.env')
  assert.match(r.good('grep -n ^PORT= /etc/orders.env'),/^1:PORT=8001$/)
  assert.match(r.good('grep -n proxy_pass /etc/nginx/conf.d/orders.conf'),/^6: +proxy_pass/)
  const live=practice(3,8)
  live.good('systemctl start orders')
  live.no(title);live.good(shop)
})

test('после ремонта сайта обе проверки возможны в любом порядке, до перезапуска рано',()=>{
  const p=practice(3,12)
  p.good(p.step.do[0].cmd)
  p.no('systemctl is-enabled orders nginx')
  p.good(restart)
  p.no('systemctl is-enabled nginx')
  p.no('systemctl is-enabled nginx')
  p.good('systemctl is-enabled orders')
  assert.ok(!p.won())
  p.good(shop)
  assert.ok(p.won())
})

test('ссылка автозапуска создаётся один раз, перечитывание и mv не сбрасывают состояние systemd',()=>{
  const p=practice(1,6)
  p.good(reload)
  assert.match(p.no('systemctl enable orders'),/Created symlink/)
  assert.equal(p.good('systemctl enable --now orders'),'')
  assert.equal(p.server().process.port,8000)
  const q=practice(1,11)
  q.good(q.step.do[0].cmd)
  q.good(reload)
  assert.equal(q.no('systemctl is-active orders'),'activating')
  q.good(restart)
  assert.equal(q.no('systemctl is-active orders'),'active')
  const r=practice(2,10)
  assert.equal(r.no('systemctl is-active orders'),'failed')
  r.good(move)
  assert.match(r.no('systemctl status orders'),/Active: failed/)
  r.good('systemctl start orders')
  assert.equal(r.no('systemctl is-active orders'),'active')
})

test('порт 80 принимает запрос по IP, но только адрес магазина проверяет его правило',()=>{
  for(const n of [1,10]){
    const p=practice(3,n)
    for(const url of ['127.0.0.1/','http://localhost:80/']){
      const out=p.no('curl '+url)
      assert.match(out,/Welcome to nginx/)
      assert.doesNotMatch(out,/Failed to connect/)
    }
    assert.match(p.good(shop),n===1?/Welcome to nginx/:/502/)
  }
})

test('закладка воспроизводит каждое действие, варианты и порядок независимых проверок',()=>{
  for(const l of lessons)for(const [i,t] of l.steps.entries()){
    if(!t.do)continue
    const check=s=>{
      const restored=l.replay(begin(i),JSON.parse(JSON.stringify(s.moves)),run)
      assert.deepEqual(restored.done,s.done)
      assert.equal(restored.won,s.won)
      assert.deepEqual(l.server(restored),l.server(s))
      assert.deepEqual(l.action(restored),l.action(s))
      return restored
    }
    let s=begin(i)
    for(const beat of t.do){
      for(const alt of beat.alt||[])check(l.run(s,alt,run))
      s=check(l.run(s,beat.cmd,run))
    }
    assert.ok(s.won,t.title)
    if(t.checksFrom!==undefined){
      s=begin(i)
      for(const b of [...t.do.slice(0,t.checksFrom),...t.do.slice(t.checksFrom).reverse()])s=check(l.run(s,b.cmd,run))
      assert.ok(s.won)
    }
  }
})

function* permutations(ids){
  if(!ids.length)yield []
  for(const n of ids)for(const rest of permutations(ids.filter(i=>i!==n)))yield [n,...rest]
}
test('у каждого шага работают все команды, перестановка зависимых действий не даёт зачёт',()=>{
  for(const l of lessons)for(const [i,t] of l.steps.entries()){
    if(!t.do)continue
    for(const beat of t.do){
      assert.equal(explain(beat.cmd).map(([k])=>k).join(' '),beat.cmd)
      assert.ok(beat.goal)
      if(t.recall)assert.ok(!beat.show,beat.cmd)
    }
    const lines=t.do.map(b=>b.cmd)
    for(const order of permutations([...lines.keys()])){
      const seq=order.map(j=>lines[j]),right=seq.every((cmd,i)=>cmd===lines[i])
      let s=begin(i),basic=begin(i)
      for(const cmd of seq){s=l.run(s,cmd,run);basic=run(l,basic,cmd)}
      const diagnosis=l.id===3&&([9,10].includes(i)||i===11&&order[0]===0&&order[1]===1)
      assert.equal(s.won,right||diagnosis,l.id+' / '+t.title+' / '+seq)
      assert.equal(basic.won,right,l.id+' / '+t.title+' / '+seq)
    }
  }
})
