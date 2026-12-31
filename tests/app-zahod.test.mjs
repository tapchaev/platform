// Команды — входные данные тренажёров, никакой оболочки или сервера здесь нет.
import test from 'node:test'
import assert from 'node:assert/strict'
import {practice,guide,unpack} from '../school/zahod/tools.mjs'
import {photoTask} from '../school/zahod/photos.mjs'
import {siteTask} from '../school/zahod/site.mjs'
import {shopTask} from '../school/zahod/shop.mjs'
import {serviceTask} from '../school/zahod/service.mjs'
import {lessons,appWithSettings} from '../school/app/lessons.mjs'
import {begin,run} from '../school/net/engine.mjs'

function reach(m,key){
  const session=practice(m)
  for(let n=0;m.task()?.key!==key;n++){
    const t=m.task()
    assert.ok(t&&n<32,String(key))
    assert.ok(!(t.delay?session.enter('',true):session.enter(t.cmd)).bad,t.title)
  }
  return line=>session.enter(line)
}

test('фото — неполная выборка не меняет папку, точный шаблон августа переносит все снимки',()=>{
  const m=photoTask(),send=reach(m,2)
  assert.match(send('mv IMG_2026071* 2026-07').note,/16 из 41/)
  assert.deepEqual(m.state.moved,[])
  send('mv IMG_202607* 2026-07')
  assert.doesNotMatch(guide(m.task(),0),/mkdir/)
  send('mkdir 2026-08')
  assert.match(send('mv IMG_202608??_????.jpg 2026-08/').note,/38 снимков/)
  assert.deepEqual(m.state.moved,[6,7])
})

test('сайт — до подсказки понятны >> и кавычки, пробелы в простом тексте допустимы',()=>{
  const m=siteTask(),send=reach(m,4)
  assert.match(m.task().text,/>>/)
  assert.match(m.task().text,/кавычк.*[<>]/)
  for(const unsafe of ['<p>Афиша</p>','слово | cat','время $HOME','текст && ls','слово; ls']){
    assert.ok(send('echo '+unsafe+' >> index.html').bad)
    assert.ok(m.state.intact)
  }
  send('echo Время работы > index.html')
  assert.equal(m.task().key,'restore')
  send('cp ~/index.html.bak index.html')
  send('echo Открыты  до 22 >> index.html')
  assert.match(send('cat index.html').out,/Скоро открытие<\/p>\nОткрыты до 22$/)
  send('sudo systemctl restart nginx.service')
  assert.equal(m.task(),null)
  assert.deepEqual(unpack(m.finish().match(/href="#s\/([\w-]+)"/)[1]).l,['Скоро открытие','Открыты до 22'])
})

const log='/var/log/shop/debug.log'
const journalMistakes=(unit,n)=>[
  '--unit'+unit+' -n '+n,'-u '+unit+' --lines'+n,'--unit'+unit+' --lines'+n
]
const journalForms=(unit,n)=>[
  '-u '+unit+' -n '+n,'-n'+n+' -u'+unit+'.service',
  '--unit '+unit+' --lines '+n,'--lines='+n+' --unit='+unit+'.service --no-pager'
]

test('авария — склеенный длинный ключ не открывает причину сбоя MySQL',()=>{
  for(const flags of journalForms('mysql',2)){
    const m=shopTask(),send=reach(m,'reason')
    for(const bad of journalMistakes('mysql',2)){
      const r=send('journalctl '+bad)
      assert.ok(r.bad,bad)
      assert.equal(r.out,'')
      assert.equal(m.task().key,'reason')
    }
    const r=send('journalctl '+flags)
    assert.match(r.out,/No space left on device\n.*Shutdown complete$/)
    assert.equal(r.out.split('\n').length,2)
    assert.equal(m.task().key,'disk')
  }
})

test('авария — чтение строк журнала не измеряет размер',()=>{
  for(const cmd of ['tail','cat','less','head','more']){
    const m=shopTask(),send=reach(m,'first')
    assert.match(send(cmd+' '+log).out,/DEBUG/)
    assert.doesNotMatch(guide(m.task(),0),/31|обнули/i)
    assert.match(m.task().text,/размер|объём/)
    assert.match(send('du -sh '+log).out,/31G/)
    assert.equal(m.task().key,'clear')
  }
})

test('авария — рекурсивный du с файлами сокращает поиск, пустой каталог не выдаёт размер удалённого файла',()=>{
  for(const replay of [false,true]){
    const m=shopTask(undefined,replay),send=reach(m,'dir')
    const r=send('du -ah /var')
    assert.match(r.out,/\/var\/log\/shop/)
    if(replay)assert.doesNotMatch(r.out,/debug.log/)
    else assert.match(r.out,/31G\s+\/var\/log\/shop\/debug.log/)
    assert.equal(m.task().key,replay?'held':'clear')
  }
})

test('авария — удалённого имени нет и для df, и для du до нового запуска',()=>{
  const m=shopTask(undefined,true),send=reach(m,'first')
  for(const line of ['df -h '+log,'du -sh '+log,'tail '+log]){
    const result=send(line)
    assert.ok(result.bad,line)
    assert.match(result.out,/No such file/)
    assert.doesNotMatch(result.out,/sda1|31G/)
  }
  assert.ok(!m.state.seen.disk)
  send('cd /var/log/shop')
  assert.ok(send('df -h ./debug.log').bad)
  assert.match(send('df -h .').out,/100%/)
  assert.match(send('sudo lsof +L1').out,/31G.*deleted/)
  send('sudo systemctl restart shop')
  assert.match(send('df -h debug.log').out,/31G/)
  assert.match(send('du -sh debug.log').out,/^\s*0\s/)
})

test('авария — цель объясняет новые команды и результат отправки заказа',()=>{
  const m=shopTask()
  for(const [key,term] of Object.entries({first:'systemctl',reason:'journalctl',disk:'df',dir:'du',clear:'truncate',level:'nano',test:'curl'})){
    const send=reach(m,key)
    assert.ok(m.task().text.includes(term),key)
    if(key==='test'){
      assert.match(m.task().text,/POST.*201/)
      assert.match(send('curl localhost/order').out,/405/)
      assert.equal(m.state.done,false)
      assert.match(send('curl -XPOST 127.0.0.1/order').out,/201 Created/)
      assert.equal(m.task(),null)
    }
  }
})

test('служба — три независимых наблюдения одного запуска, включая повтор и восстановление',()=>{
  const checks=['systemctl is-enabled app','systemctl is-active app.service','ps aux']
  for(const first of checks)for(const second of checks.filter(c=>c!==first)){
    const m=serviceTask(),send=reach(m,'verify')
    send(first);send(first);send(second)
    assert.equal(m.task().key,'verify')
    const resumed=serviceTask(structuredClone(m.state))
    reach(resumed,'verify')(checks.find(c=>c!==first&&c!==second))
    assert.equal(resumed.task(),null)
    assert.match(resumed.finish(),new RegExp('Main PID: '+m.state.pid))
  }
  const m=serviceTask(),send=reach(m,'verify')
  send(checks[0]);send(checks[1])
  assert.doesNotMatch(send('ps').out,/node app\.js/)
  assert.equal(m.task().key,'verify')
  send('sudo systemctl restart app')
  const again=reach(m,'verify')
  again('ps aux')
  assert.equal(m.task().key,'verify')
  again('systemctl status app')
  assert.equal(m.task(),null)
})

function lessonAt(id,number){
  const lesson=lessons[id-1],step=lesson.steps[number-1]
  let state=begin(number-1)
  return {step,server:()=>lesson.server(state),scheme:()=>lesson.schemeAt(state),state:()=>state,
    send(line){state=lesson.run(state,line,run);return state.log.at(-1)}}
}
const orders='curl localhost:8000',shop='curl http://shop.lab',reload='systemctl daemon-reload'
const enable='systemctl enable orders',start='systemctl start orders.service',stop='systemctl stop orders'
const check='systemctl is-enabled ',fix="sed -i 's/PORT=8001/PORT=8000/' /etc/orders.env"

test('журнал orders — во всех трёх уроках длинный ключ требует пробела или знака равенства',()=>{
  for(const [id,number,index,n] of [[1,9,1,3],[2,9,1,4],[3,6,0,1]]){
    for(const flags of journalForms('orders',n)){
      const p=lessonAt(id,number)
      if(index)p.send(p.step.do[0].cmd)
      const {done,moves}=p.state()
      for(const bad of journalMistakes('orders',n)){
        const r=p.send('journalctl '+bad)
        assert.ok(r.slip,bad)
        assert.doesNotMatch(r.out,/can't open file|Failed to load environment|GET \//)
        assert.deepEqual(p.state().done,done)
        assert.deepEqual(p.state().moves,moves)
        assert.ok(!p.state().won)
      }
      assert.equal(p.send('journalctl '+flags).out,p.step.do[index].out)
      assert.equal(p.state().done.length,index+1)
    }
  }
})

test('приложение 1 — первое чтение файла службы и обновление исправленного пути различаются',()=>{
  for(const cmd of [start,'systemctl restart orders']){
    const p=lessonAt(1,6)
    const first=p.send(cmd)
    assert.ok(first.slip)
    assert.match(first.out,/systemd.*ещё не прочитал/)
    assert.doesNotMatch(first.out,/исправлен|прежн|changed on disk/)
    assert.deepEqual(p.state().done,[])
    assert.equal(p.server().process,null)
    assert.match(p.send('systemctl status orders').out,/ещё не прочитал/)
    p.send(reload)
    assert.match(p.send('systemctl status orders').out,/Loaded: loaded \(disabled\)/)
    assert.deepEqual(p.state().done,[0])
    const repair=lessonAt(1,11)
    repair.send(repair.step.do[0].cmd)
    assert.match(repair.send(cmd).out,/исправлен.*прежн/)
    assert.deepEqual(repair.state().done,[0])
  }
})

test('приложение 1 — автозапуск и запуск по отдельности, в обоих порядках',()=>{
  for(const first of [enable,start]){
    const p=lessonAt(1,6)
    p.send(first)
    assert.deepEqual(p.state().done,[])
    p.send(reload)
    const result=p.send(first)
    assert.ok(!result.slip,result.out)
    assert.equal(p.server().enabled,first===enable)
    assert.equal(p.send(check+'orders.service').out,first===enable?'enabled':'disabled')
    assert.equal(p.send('systemctl is-active orders').out,first===start?'active':'inactive')
    p.send('clear');p.send(first)
    assert.deepEqual(p.state().done,[0])
    p.send(first===enable?start:enable)
    assert.equal(p.server().pid,970)
    assert.equal(p.server().process.port,8000)
    assert.deepEqual(p.state().done,[0,1])
    assert.equal(p.send(orders).out,'Заказы принимаем')
    assert.match(p.send('systemctl status orders').out,/Main PID: 970/)
    assert.ok(p.state().won)
  }
})

test('приложение 1 — одна цель ремонта, замена пути с g и самостоятельная проверка',()=>{
  const p=lessonAt(1,11)
  for(const b of p.step.do){
    assert.equal(b.goal,p.step.do[0].goal)
    assert.doesNotMatch(b.goal,/sed|daemon-reload|restart|curl|заново/)
    assert.ok(!b.show)
  }
  const change="sed -i 's|/opt/order/|/opt/orders/|g' /etc/systemd/system/orders.service"
  p.send(change.replace('orders/|g','other/|g'))
  assert.equal(p.server().unitPath,'/opt/order/app.py')
  p.send(change)
  assert.equal(p.server().unitPath,'/opt/orders/app.py')
  assert.equal(p.server().loadedPath,'/opt/order/app.py')
  p.send(reload);p.send('systemctl restart orders');p.send(orders)
  assert.ok(p.state().won)
})

test('приложение 2 — после сбоя тренажёр направляет к доступной выборке из четырёх записей',()=>{
  const p=lessonAt(2,9)
  const failure=p.send('systemctl restart orders')
  assert.match(failure.out,/failed/)
  assert.doesNotMatch(failure.out,/-xeu/)
  const advice=p.send('journalctl -xeu orders.service')
  assert.ok(advice.slip)
  assert.match(advice.out,/тренажёр/i)
  assert.match(advice.out,/четыре.*journalctl -u orders -n 4/)
  assert.deepEqual(p.state().done,[0])
  assert.match(p.send('journalctl -u orders -n 4').out,/Failed to load environment files/)
  assert.deepEqual(p.state().done,[0,1])
})

test('приложение 2 — cat и оба grep читают одну версию приложения',()=>{
  const key='grep -n PAY_KEY /opt/orders/app.py'
  assert.match(lessonAt(2,1).send(key).out,/5:PAY_KEY = "pay-/)
  const p=lessonAt(2,3)
  assert.match(p.send('grep -n environ /opt/orders/app.py').out,/5:PAY_KEY = os.environ/)
  const expected=appWithSettings.split('\n').flatMap((line,i)=>line.includes('PAY_KEY')?[i+1+':'+line]:[]).join('\n')
  assert.equal(p.send(key).out,expected)
  assert.equal(p.send('cat /opt/orders/app.py').out,appWithSettings)
  assert.equal(lessonAt(2,10).send(key).out,expected)
})

test('приложение 2 — оба порта на схеме и два разных процесса',()=>{
  const p=lessonAt(2,3)
  p.send(p.step.do[0].cmd);p.send(p.step.do[1].cmd)
  const nodes=p.scheme().nodes
  for(const [name,port] of [[/служба/i,8000],[/временн/i,9000]]){
    assert.ok(nodes.some(n=>name.test(n.name)&&n.ns.includes(String(port))),JSON.stringify(nodes))
  }
  assert.match(p.send(orders).out,/Заказы принимаем/)
  assert.ok(!p.state().won)
  assert.equal(p.send('curl localhost:9000').out,'Заказы принимаем')
  assert.ok(p.state().won)
  assert.equal(lessonAt(2,4).server().manual,0)
})

test('приложение 3 — старые закладки с повторной проверкой автозапуска сохраняют ход ремонта',()=>{
  const lesson=lessons[2],restore=moves=>lesson.replay(begin(11),moves,run)
  for(const moves of [[0,'restart',3,'restart',2,3],[0,'restart',3,'restart',3,2],
    [0,'restart','orders','restart','orders',2,'nginx'],[0,'restart','orders','restart','nginx',2,'orders']]){
    const s=restore(moves)
    assert.ok(s.won,JSON.stringify(moves))
    assert.ok(restore(s.moves).won)
  }
  const pending=restore([0,'restart',3,'restart',2,'restart',3])
  assert.deepEqual(pending.done,[0,1,3])
  assert.equal(lesson.action(pending).cmd,shop)
  assert.ok(!pending.won)
  assert.ok(lesson.run(pending,shop,run).won)
  for(const invalid of [[0,3,'restart',2],[0,'restart',3,3],[0,'restart',3,'restart',2,'unknown']])
    assert.deepEqual(restore(invalid),begin(11))
})

test('приложение 3 — смена процесса отменяет ответ сайта и сохраняет проверку автозапуска',()=>{
  const p=lessonAt(3,12)
  p.send(fix)
  p.send(start)
  assert.equal(p.server().process.port,8001)
  assert.match(p.send(shop).out,/502/)
  p.send(stop)
  assert.equal(p.server().process,null)
  assert.doesNotMatch(p.send('ss -tlnp').out,/python3/)
  assert.equal(p.send('systemctl is-active orders.service').out,'inactive')
  assert.match(p.send(shop).out,/502/)
  p.send('clear');p.send(start)
  assert.equal(p.server().process.port,8000)
  assert.match(p.send('ss -tlnp').out,/127\.0\.0\.1:8000/)
  assert.equal(p.send(shop).out,'Заказы принимаем')
  p.send(check+'orders');p.send(stop);p.send(start)
  p.send(check+'nginx')
  assert.ok(!p.state().won)
  assert.deepEqual(p.state().done,[0,1,3])
  p.send(shop)
  assert.ok(p.state().won)
})

test('приложение 3 — две службы по одной в любом порядке, дубликат не закрывает шаг',()=>{
  for(const first of ['orders','nginx']){
    const p=lessonAt(3,12)
    p.send(fix);p.send('systemctl restart orders');p.send(shop)
    for(const line of [check+first,check+first+'.service --no-pager']){
      assert.equal(p.send(line).out,'enabled')
      assert.ok(!p.state().won)
    }
    p.send('clear')
    assert.equal(p.send(check+(first==='orders'?'nginx':'orders')).out,'enabled')
    assert.ok(p.state().won)
  }
})
