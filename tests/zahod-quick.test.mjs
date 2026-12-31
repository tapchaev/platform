import test from 'node:test'
import assert from 'node:assert/strict'
import {practice,guide,play} from '../school/zahod/tools.mjs'
import {photoTask} from '../school/zahod/photos.mjs'
import {siteTask} from '../school/zahod/site.mjs'
import {shopTask} from '../school/zahod/shop.mjs'
import {serviceTask} from '../school/zahod/service.mjs'

// Идём тем же путём, что и форма, включая смену шага, историю и часы модели.
function until(mission,key){
  const session=practice(mission)
  for(let n=0;mission.task()?.key!==key;n++){
    const task=mission.task()
    assert.ok(task&&n<40,String(key))
    const r=task.delay?session.enter('',true):session.enter(task.cmd)
    assert.ok(!r.bad,task.title)
  }
  return cmd=>session.enter(cmd)
}

test('фото — выборка по именам, а не только по написанию звёздочки',()=>{
  for(const pattern of ['IMG_202608*jpg','IMG_202608*.jpg','IMG_202608??_????.jpg','IMG_2026*8*.jpg']){
    const m=photoTask(),send=until(m,4)
    const result=send('mv '+pattern+' 2026-08/')
    if(pattern==='IMG_2026*8*.jpg'){
      assert.ok(result.bad)
      assert.deepEqual(m.state.moved,[6])
    }else{
      assert.match(result.note,/38 снимков/)
      assert.deepEqual(m.state.moved,[6,7])
    }
  }
  const m=photoTask(),send=until(m,4)
  assert.ok(send('mv IMG_20260814* 2026-08').bad)
  assert.equal(m.task().step,4)
  send('mv -n ./IMG_202608*jpg ./2026-08/')
  assert.match(send('cat razbor.sh').out,/^#!.*bash/)
  const html=guide(m.task(),0)
  assert.match(html,/IMG_202612\d+_\d+.jpg/)
  assert.match(html,/2026-12/)
  assert.match(html,/continue/)
})

test('афиша — права и обе стрелки с простым словом в кавычках и без',()=>{
  for(const word of ['Открыто',"'Открыто'",'"Открыто"','Скидка 10%']){
    const text=word.replace(/['"]/g,'')
    const m=siteTask(),send=until(m,4)
    assert.equal(send('whoami').out,'you')
    assert.equal(send('sudo whoami').out,'root')
    assert.ok(send('echo '+word+' > index.html').bad)
    assert.equal(send('cat index.html').out,text)
    assert.equal(m.task().key,'restore')
    send('cp ~/index.html.bak index.html')
    assert.ok(!send('echo '+word+' >> index.html').bad)
    assert.ok(send('cat index.html').out.endsWith('<h1>День открытых дверей</h1>\n<p>Скоро открытие</p>\n'+text))
  }
})

test('авария — засчитываются только увиденные признаки неисправности',()=>{
  const m=shopTask(),send=until(m,'first')
  assert.equal(send('systemctl is-active shop').out,'active')
  assert.equal(m.task().key,'first')
  send('sudo systemctl stop shop')
  const stopped=send('systemctl is-active shop')
  assert.equal(stopped.out,'inactive')
  assert.doesNotMatch(stopped.note,/запущено/)
  send('sudo systemctl start shop')
  assert.match(send('systemctl --failed').out,/mysql/)
  assert.ok(send('tail -n /var/log/mysql/error.log').bad)
  assert.equal(send('journalctl -u mysql -n0').out,'')
  assert.equal(m.task().key,'reason')
  for(const line of ['journalctl -u mysql -n 1','tail -n1 /var/log/mysql/error.log']){
    assert.match(send(line).out,/^[^\n]+Shutdown complete$/)
    assert.equal(m.task().key,'reason')
  }
  assert.match(send('journalctl -n2 -u mysql.service').out,/No space left/)
  assert.equal(m.task().key,'disk')
})

test('авария — проверка диска после заказа не требует дубля, смена процесса отменяет замер',()=>{
  for(const restart of [false,true]){
    const m=shopTask(),send=until(m,'first'),order='curl -X POST http://localhost/order'
    assert.match(send('du -sh /var/log/shop/debug.log').out,/31G/)
    assert.match(send('journalctl -u mysql').out,/No space left/)
    for(const cmd of ['sudo truncate -s 0 /var/log/shop/debug.log','sudo systemctl start mysql',
      'sudo nano /srv/shop/config.env','LOG_LEVEL=info','sudo systemctl restart shop',order])assert.ok(!send(cmd).bad)
    assert.equal(m.task().key,'space')
    const restored=shopTask(structuredClone(m.state)),next=until(restored,'space')
    if(restart)next('sudo systemctl restart shop')
    assert.match(next('df -h').out,/31G/)
    assert.equal(restored.state.done,!restart)
    assert.equal(restored.state.orders,1)
    if(restart){assert.equal(restored.task().key,'test');next(order);assert.equal(restored.task(),null)}
  }
})

test('авария — каталог сам по себе и его дерево занимают разное место',()=>{
  const m=shopTask(),send=until(m,'dir')
  for(const cmd of ['ls -l /var','ls -lh /var','ll /var']){
    const r=send(cmd)
    assert.doesNotMatch(r.out,/31\.4G/)
    assert.match(r.out,/(4096|4(\.0)?K)\s+log/)
    assert.equal(m.task().key,'dir')
  }
  assert.ok(send('du --help /var/*').bad)
  assert.equal(m.task().key,'dir')
  assert.match(send('du -sh /var/*').out,/31\.4G\s+\/var\/log/)
  assert.equal(m.task().key,'logs')
  assert.match(send('ls -lh /var/log/shop').out,/31G\s+debug.log/)
  assert.equal(m.task().key,'clear')
  send('sudo truncate -s 0 /var/log/shop/debug.log')
  for(const cmd of ['df -i','df --help','df -h /nonexistent']){
    assert.ok(send(cmd).bad)
    assert.equal(m.task().key,'space')
  }
  send('df -h /')
  assert.equal(m.task().key,'mysql')
})

test('авария — фильтр служб и неверные ключи не подсказывают следующий шаг',()=>{
  const m=shopTask(),send=until(m,'first')
  assert.doesNotMatch(send('systemctl list-units --failed shop.service').out,/mysql/)
  assert.doesNotMatch(send('systemctl list-units nginx').out,/mysql/)
  assert.ok(send('systemctl restart shop --failed').bad)
  assert.equal(m.task().key,'first')
  assert.match(send('systemctl --failed list-units mysql.service').out,/mysql/)
  assert.equal(m.task().key,'reason')
  const read=until(m,'config')
  for(const cmd of ['cat -h','tail --bad','head -n 2 -Q','ls --bad','du --bad']){
    assert.ok(read(cmd+' /srv/shop/config.env').bad,cmd)
    assert.equal(m.task().key,'config')
  }
  assert.match(read('cat /srv/shop/config.env').out,/LOG_LEVEL=debug/)
  read('sudo nano /srv/shop/config.env');read('LOG_LEVEL=info')
  const back=shopTask(structuredClone(m.state))
  const again=until(back,'reload')
  assert.ok(again('sudo nano --bad /srv/shop/config.env').bad)
  assert.match(again('sudo nano /srv/shop/config.env').out,/LOG_LEVEL=info/)
  assert.match(back.task().text,/LOG_LEVEL=info.*Esc/)
  assert.match(again('LOG_LEVEL=debug').note,/info уже сохранён/)
  again('Отмена')
  assert.equal(back.task().key,'reload')
  again('sudo systemctl restart shop')
  assert.match(back.task().cmd,/curl -i /)
  assert.match(again(back.task().cmd).out,/^HTTP\/1\.1 201 Created/)
})

test('авария — du отличает сводку от обхода, шаблон от имени файла',()=>{
  const m=shopTask(),send=until(m,'dir')
  assert.match(send('du -sh /var').out,/^\s*34\.7G\s+\/var$/)
  assert.equal(m.task().key,'dir')
  const tree=send('du -h /var').out
  assert.match(tree,/31G\s+\/var\/log\/shop\n/)
  assert.match(tree,/31\.4G\s+\/var\/log\n/)
  assert.doesNotMatch(tree,/debug\.log/)
  assert.equal(m.task().key,'file')
  assert.ok(send('du -sh /var/log/shop/*.txt').bad)
  assert.ok(send('du -sh /var/log/shop/*.*g').bad)
  assert.equal(m.task().key,'file')
  assert.match(send('du -sh /var/log/shop/*.log').out,/31G\s+\/var\/log\/shop\/debug\.log/)
  assert.equal(m.task().key,'clear')
  const replay=shopTask(undefined,true)
  assert.ok(replay.run('du -sh /var/log/shop/*.log').bad)
  assert.equal(replay.task().key,'held')
})

test('авария — сетевой фильтр не находит исчезнувший журнал',()=>{
  const m=shopTask(undefined,true),send=until(m,'held')
  for(const cmd of ['sudo lsof -i','sudo lsof +L2','sudo lsof +L1 -i','lsof +L1']){
    const r=send(cmd)
    assert.doesNotMatch(r.out,/debug.log|deleted/)
    assert.equal(m.task().key,'held')
  }
  assert.match(send('sudo lsof +L1').out,/31G.*deleted/)
  assert.equal(m.task().key,'release')
  assert.match(send('df -h').out,/100%/)
  send('sudo systemctl restart shop')
  assert.doesNotMatch(send('df -h').out,/100%/)
  assert.doesNotMatch(send('sudo lsof +L1').out,/deleted/)
})

test('авария — только POST на точный путь создаёт заказ',()=>{
  for(const target of ['http://localhost/order','127.0.0.1:80/order','http://daymayr.test/order']){
    const m=shopTask(),send=until(m,'test')
    for(const cmd of ['curl -X POST http://localhost/test/order','curl -X POST localhost/order/',
      'curl -X POST https://localhost/order','curl -X POST localhost//order',
      'curl -X localhost/order POST','curl -I -X POST localhost/order','curl localhost/order']){
      assert.doesNotMatch(send(cmd).out,/201 Created/,cmd)
      assert.equal(m.state.orders,0,cmd)
      assert.equal(m.task().key,'test')
    }
    assert.match(send('curl -X POST '+target).out,/201 Created/)
    assert.equal(m.task(),null)
  }
})

test('служба — --no-pager до или после status, результат со сверкой PID',()=>{
  for(const cmd of ['systemctl --no-pager status app.service','sudo systemctl status app --no-pager']){
    const m=serviceTask(),send=until(m,'verify')
    const pid=m.state.pid
    assert.match(send(cmd).out,new RegExp('Main PID: '+pid))
    assert.equal(m.task(),null)
    assert.match(m.finish(),new RegExp('Main PID: '+pid))
    assert.match(m.finish(),/enabled[\s\S]*active \(running\)/)
  }
})

test('ручной перезапуск отменяет контрольный замер после загрузки',()=>{
  const m=serviceTask(),send=until(m,'verify')
  const first=m.state.pid
  assert.match(send('sudo systemctl restart app').note,/ручной запуск/)
  assert.equal(m.task().key,'boot')
  const verify=until(m,'verify')
  assert.ok(m.state.pid>first)
  verify('systemctl status app.service')
  assert.equal(m.task(),null)
})

test('узкий экран — на переходах к шагам 3–5 остаётся цель, у скрипта видна первая строка',t=>{
  const stubs={matchMedia:q=>({matches:q==='(max-width:900px)'}),localStorage:{getItem:()=>null,setItem(){}}}
  for(const [name,value] of Object.entries(stubs)){
    const saved=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(saved)Object.defineProperty(globalThis,name,saved);else delete globalThis[name]})
  }
  const nodes=new Map(),scrolled=[]
  const find=name=>{
    if(name==='.pz')return null
    if(!nodes.has(name))nodes.set(name,{
      classList:{toggle(){}},querySelector:find,setAttribute(){},insertAdjacentHTML(){},
      focus(opts){assert.ok(opts.preventScroll)},scrollIntoView(){scrolled.push(name)}
    })
    return nodes.get(name)
  }
  const enter=cmd=>{find('input').value=cmd;find('form').onsubmit({preventDefault(){}})}
  play(find('root'),'sluzhba',serviceTask)
  enter('node app.js')
  for(const cmd of ['1','always','sudo systemctl enable --now app']){
    scrolled.length=0
    enter(cmd)
    assert.deepEqual(scrolled,['#goal'])
  }
  const m=photoTask()
  until(m,5)
  // Для проверки направления прокрутки не нужно рисовать полотно со снимками.
  play(find('root'),'foto',()=>({...m,paint(){}}))
  const output=find('.out')
  output.scrollHeight=720
  output.lastElementChild={querySelector:q=>q==='pre'?{offsetTop:96}:null}
  enter('cat razbor.sh')
  assert.equal(output.scrollTop,96)
  assert.equal(find('form').hidden,false)
  enter('bash razbor.sh')
  assert.equal(output.scrollTop,720)
})
