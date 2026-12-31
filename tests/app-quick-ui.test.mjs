// Узкая проверка обработчиков Lesson. Рендер, размеры и клавиатура браузера здесь не эмулируются.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons,place} from '../school/app/lessons.mjs'
import {words} from '../school/app/words.mjs'
import {explainer} from '../school/net/words.mjs'
import {run,seat,begin,advance,createNetBook} from '../school/net/engine.mjs'

const source=readFileSync(new URL('../school/net/ui.js',import.meta.url),'utf8')
const key='cyborg.linux.app.v1'
function memory(){
  const data=new Map()
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
function mount(id,number,store=memory()){
  const slots=[],frames=[],layout=[]
  let cursor,tree
  const react={
    createElement(type,props,...children){return {type,props:props||{},children:children.flat(Infinity)}},
    useState(initial){
      const i=cursor++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]
    },
    useRef(current){return slots[cursor++]??={current}},
    useLayoutEffect(f){layout.push(f)}
  }
  const factory=new Function('$x','createNetScenes','PlayFace','PlayWindow','PlayTerminal','PlayCommand','matchMedia','requestAnimationFrame','localStorage',
    source+'\nreturn createNetUI')(()=>({id}),()=>({plays:{order:'order',sort:'sort'}}),'face','window','terminal','command',()=>({matches:true}),f=>frames.push(f),store)
  const book=createNetBook(lessons,store,key)
  if(number>1)book.save(id,number-1)
  const ui=factory(react,{lessons,place},{run,seat,begin,advance,explain:explainer(words)},book,{key:'app',root:'#/app'})
  const page=ui.Page()
  function elements(node){
    if(!node||typeof node!=='object')return []
    return [node,...node.children.flatMap(elements)]
  }
  const find=name=>tree.find(n=>n.type===name||n.props.className===name||n.children[0]===name)
  const term={scrollTop:300,getBoundingClientRect:()=>({top:200}),querySelector:()=>({getBoundingClientRect:()=>({top:104})})}
  function render(){
    cursor=0
    tree=elements(page.type(page.props))
    for(const n of tree)if(n.props.ref)n.props.ref.current={focus(){},scrollIntoView(){},querySelector:()=>term}
    for(const effect of layout.splice(0))effect()
    for(const frame of frames.splice(0))frame()
  }
  render()
  const send=cmd=>{find('terminal').props.run(cmd);render()}
  const click=name=>{find(name).props.onClick();render()}
  return {find,send,click,render,term,finished:()=>!!book.read().done[id],saved:()=>book.read().steps[id]||0,
    reopen:()=>mount(id,0,store),row:()=>elements(ui.Rows({})).filter(n=>n.type==='em')[id-1].children[0]}
}

test('экран приложения использует проверку двух окон, статус начинается с нужных строк',()=>{
  const ui=mount(1,2)
  ui.send('python3 /opt/orders/app.py && curl localhost:8000')
  assert.ok(!ui.find('Дальше'))
  assert.match(ui.find('terminal').props.log.at(-1).out,/окн/)
  for(const n of [6,7]){
    const u=mount(1,n)
    for(const b of lessons[0].steps[n-1].do)u.send(b.cmd)
    assert.ok(u.find('Дальше'))
    assert.match(u.find('terminal').props.log.at(-1).out,/Loaded:[\s\S]*Active:[\s\S]*Main PID:/)
    assert.equal(u.term.scrollTop,194)
  }
})

test('первая подсказка о перечитывании не выдаёт строку, без запуска урок не закрывается',()=>{
  const ui=mount(1,11)
  ui.send(lessons[0].steps[10].do[0].cmd)
  ui.click('Подсказка')
  assert.ok(!ui.find('command'))
  assert.doesNotMatch(JSON.stringify(ui.find('sc-alone')),/daemon-reload/)
  ui.click('Показать команду')
  assert.equal(ui.find('command').children[0],'systemctl daemon-reload')
  ui.send('systemctl daemon-reload')
  ui.send('curl localhost:8000')
  assert.ok(!ui.find('Завершить урок')&&!ui.finished())
  ui.send('systemctl restart orders')
  ui.send('curl localhost:8000')
  ui.click('Завершить урок')
  assert.ok(ui.finished())
})

test('упорядочение — каждый исчезнувший ответ передаёт фокус оставшейся кнопке',()=>{
  const ui=mount(2,11),click=ui.find('ns-stage').props.onClick
  let focus=0
  for(let n=0;n<5;n++){
    const button={isConnected:true}
    const currentTarget={querySelector:q=>n<4&&q==='.ns-choices button'?{focus:()=>focus++}:null}
    click({currentTarget,target:{closest:()=>button}})
    button.isConnected=false
    ui.render()
    assert.equal(focus,Math.min(n+1,4))
  }
})

test('перед повторной аварией история терминала пустая, готовый ответ не показан',()=>{
  const ui=mount(3,8)
  ui.send('systemctl restart orders')
  ui.send('curl http://shop.lab:80/')
  ui.click('Дальше')
  for(const code of ['502','500','504','502']){
    const {data,choose}=ui.find('sort').props
    choose(data.bins.findIndex(([id])=>id===code))
    ui.render()
  }
  assert.ok(ui.find('Дальше'))
  ui.click('Дальше')
  assert.equal(ui.saved(),9)
  assert.deepEqual(ui.find('terminal').props.log,[])
  assert.ok(!ui.find('command'))
  ui.send('curl http://shop.lab')
  assert.match(ui.find('terminal').props.log[0].out,/502/)
})

test('последний ответ открывается с причины отказа Python и заголовка таблицы портов',()=>{
  for(const [id,n,pattern] of [[1,9,/can't open file/],[3,1,/127\.0\.0\.1:8000/],[3,10,/127\.0\.0\.1:8001/]]){
    const ui=mount(id,n)
    for(const b of lessons[id-1].steps[n-1].do)ui.send(b.cmd)
    assert.match(ui.find('terminal').props.log.at(-1).out,pattern)
    assert.equal(ui.term.scrollTop,194)
  }
})

test('диагностика в обратном порядке показывает только уже проверенные факты',()=>{
  const ui=mount(3,10)
  assert.ok(!ui.find('sc-alone'))
  ui.send('ss -lntp')
  assert.equal(ui.find('sc-alone').children[0],'python3 слушает порт 8001.')
  ui.send('systemctl status orders')
  assert.match(ui.find('sc-alone').children[0],/8001.*активна/)
  ui.send('curl -s shop.lab | grep title')
  assert.ok(ui.find('Дальше'))
})

test('цель и пример учитывают уже выполненную половину действия',()=>{
  for(const [first,rest] of [['enable','start'],['start','enable']]){
    const ui=mount(1,6)
    ui.send('systemctl daemon-reload')
    ui.send('systemctl '+first+' orders')
    assert.equal(ui.find('command').children[0],'systemctl '+rest+' orders')
  }
  const ui=mount(3,12)
  ui.send(lessons[2].steps[11].do[0].cmd)
  ui.send('systemctl stop orders')
  ui.click('Подсказка');ui.click('Показать команду')
  assert.equal(ui.find('command').children[0],'systemctl start orders')
  ui.send('systemctl start orders');ui.send('curl http://shop.lab')
  ui.send('systemctl is-enabled orders')
  ui.click('Подсказка');ui.click('Показать команду')
  assert.equal(ui.find('command').children[0],'systemctl is-enabled nginx')
})

test('при самостоятельном ремонте пошаговый разбор открывается только по запросу',()=>{
  for(const [id,n] of [[1,11],[2,10],[3,10],[3,11],[3,12]]){
    const ui=mount(id,n)
    for(let i=0;i<4;i++)ui.send('ошибка')
    assert.ok(!ui.find('command')&&!ui.find('sc-alone'))
    ui.click('Подсказка')
    assert.ok(ui.find('sc-alone'))
    ui.click('Показать команду')
    assert.equal(ui.find('command').children[0],lessons[id-1].steps[n-1].do[0].cmd)
  }
})

test('выход в каталог и новый вход продолжают все три ремонта, последний ответ ждёт подтверждения',()=>{
  for(const [id,n,alternate] of [[1,11,"sed -i 's|/opt/order|/opt/orders|' /etc/systemd/system/orders.service"],
    [2,10,'mv -i /etc/order.env /etc/orders.env'],[3,12,"sed -i 's/8001/8000/' /etc/orders.env"]]){
    const step=lessons[id-1].steps[n-1],store=memory()
    let ui=mount(id,n,store)
    ui.send(alternate)
    ui.send('PAY_KEY=private@example.test')
    assert.match(ui.row(),new RegExp('Продолжить.*шаг '+n))
    ui=ui.reopen()
    assert.match(ui.find('nx-note').children[0],new RegExp('шаг '+n+' .*выполнено 1 из'))
    assert.match(ui.find('nx-note').children[0],[/В памяти systemd пока старый путь/,/снова называется orders\.env/,/PORT=8000/][id-1])
    assert.equal(ui.find('window').props.note,'Выполнено 1 из '+step.do.length)
    assert.ok(!ui.find('command'))
    assert.doesNotMatch([...store.data.values()].join(''),/PAY_KEY|private|@|sed |mv |pay-|orders\.env/)
    for(const beat of step.do.slice(1)){ui.send(beat.cmd);ui=ui.reopen()}
    assert.ok(!ui.finished())
    ui.click(id===2?'Дальше':'Завершить урок')
    if(id===2)assert.equal(ui.reopen().saved(),10)
    else {assert.ok(ui.finished());assert.equal(ui.row(),'Пройден')}
    assert.deepEqual([...store.data.keys()],[key])
  }
})

test('после возврата цель ремонта оплаты соответствует имени файла и запущенной службе',()=>{
  for(const action of ['start','restart']){
    let ui=mount(2,10)
    assert.match(JSON.stringify(ui.find('p')),/\/etc\/order\.env/)
    ui.send('mv /etc/order.env /etc/orders.env')
    ui=ui.reopen()
    ui.send('ls /etc/order*')
    assert.equal(ui.find('terminal').props.log.at(-1).out,'/etc/orders.env')
    assert.match(JSON.stringify(ui.find('p')),/запусти.*orders/i)
    assert.doesNotMatch(JSON.stringify(ui.find('sc-guide')),/\/etc\/order\.env|systemctl |curl /)
    assert.ok(!ui.find('command'))
    ui.send('systemctl '+action+' orders')
    ui=ui.reopen()
    assert.match(JSON.stringify(ui.find('p')),/8000.*ключ/)
    assert.doesNotMatch(JSON.stringify(ui.find('sc-guide')),/\/etc\/order\.env|запусти|systemctl |curl /i)
    assert.ok(!ui.find('command'))
    ui.send('curl localhost:8000')
    assert.ok(!ui.find('Дальше'))
    ui.send('curl localhost:8000/pay')
    assert.ok(ui.find('Дальше'))
  }
})

test('повторный запуск сохраняет подтверждение автозапуска, сайт проверяется для нового процесса',()=>{
  const check='systemctl is-enabled ',restart='systemctl restart orders'
  for(const checks of [[check+'orders nginx'],[check+'nginx',check+'orders']]){
    for(const again of [[restart],['systemctl stop orders','systemctl start orders']]){
      let ui=mount(3,12)
      ui.send("sed -i 's/PORT=8001/PORT=8000/' /etc/orders.env")
      ui.send(restart)
      for(const line of checks)ui.send(line)
      assert.equal(ui.find('window').props.note,'Выполнено 3 из 4')
      for(const line of again){
        ui.send(line)
        ui=ui.reopen()
        assert.match(ui.find('sc-alone').children[0],/Автозапуск обеих служб/)
        if(line==='systemctl stop orders'){
          assert.equal(ui.find('window').props.note,'Выполнено 2 из 4')
          ui.send('curl shop.lab')
          assert.match(ui.find('terminal').props.log.at(-1).out,/502/)
        }
      }
      assert.equal(ui.find('window').props.note,'Выполнено 3 из 4')
      assert.match(JSON.stringify(ui.find('p')),/shop\.lab/)
      assert.doesNotMatch(JSON.stringify(ui.find('p')),/автозапуск/i)
      assert.ok(!ui.find('Завершить урок'))
      ui.send('curl localhost:8000')
      assert.ok(!ui.find('Завершить урок'))
      ui.send('curl shop.lab')
      assert.ok(ui.reopen().find('Завершить урок'))
    }
  }
})

test('сохраняются составные действия, остановка, частичная проверка и явный сброс',()=>{
  let ui=mount(1,6)
  ui.send('systemctl daemon-reload');ui.send('systemctl enable orders')
  ui=ui.reopen()
  assert.equal(ui.find('command').children[0],'systemctl start orders')
  ui.send('systemctl enable --now orders')
  assert.equal(ui.find('terminal').props.log.at(-1).out,'')
  ui=mount(3,12)
  ui.send(lessons[2].steps[11].do[0].cmd);ui.send('systemctl stop orders')
  ui=ui.reopen()
  assert.match(JSON.stringify(ui.find('window')),/остановлено/)
  ui.send('systemctl start orders');ui.send('systemctl is-enabled orders')
  ui=ui.reopen()
  ui.send('curl shop.lab')
  assert.match(JSON.stringify(ui.reopen().find('sc-guide')),/Осталось проверить nginx/)
  ui.send('systemctl restart orders')
  ui=ui.reopen()
  assert.equal(ui.find('window').props.note,'Выполнено 2 из 4')
  ui.send('systemctl is-enabled orders')
  assert.equal(ui.find('window').props.note,'Выполнено 2 из 4')
  ui.send('curl shop.lab')
  assert.match(JSON.stringify(ui.find('sc-guide')),/Осталось проверить nginx/)
  ui.click('Вернуть шаг к началу')
  assert.equal(ui.reopen().find('window').props.note,'Выполнено 0 из 4')
})

test('при возврате причина аварии остаётся у цели, для опечатки доступен исходный фрагмент',()=>{
  for(const [id,lines,re] of [[1,1,/Active: activating/],[2,2,/Failed to load environment files/]]){
    const ui=mount(id,9)
    for(const b of lessons[id-1].steps[8].do.slice(0,lines))ui.send(b.cmd)
    assert.match(ui.find('sc-alone').children[0],re)
    assert.match(ui.reopen().find('sc-alone').children[0],re)
  }
  const ui=mount(3,4).reopen(),log=ui.find('terminal').props.log
  assert.match(log[0].out,/2  listen 80;[\s\S]*3  server_name shop.lab;[\s\S]*6  proxy_pass http:\/\/127.0.0.1:8000\n7  proxy_set_header/)
  assert.ok(ui.find('terminal').props.busy)
})

test('закладка не хранит ключ, текст и ответ. Повреждение и запрет записи не ломают старые шаги',()=>{
  const store=memory(),draft=key+'.resume.1.2'
  const ui=mount(2,5,store)
  ui.send('ls -l /etc/orders.env');ui.send('sudo -u www-data cat /etc/orders.env')
  assert.match(ui.find('terminal').props.log.at(-1).out,/PAY_KEY=pay-/)
  const saved=store.getItem(draft)
  assert.deepEqual(JSON.parse(saved),{completed:0,version:2,step:4,moves:[0,1]})
  const main=store.getItem(key)
  for(const raw of ['{','null',...[[2],[0,0],[0,'orders'],['__proto__'],[3,2,1,0]].map(moves=>JSON.stringify({completed:0,step:4,moves}))]){
    store.setItem(draft,raw)
    assert.equal(ui.reopen().find('window').props.note,'Выполнено 0 из 4')
    assert.equal(store.getItem(key),main)
  }
  store.setItem(draft,saved)
  store.setItem=()=>{throw Error('disabled')}
  ui.send('chmod 600 /etc/orders.env')
  assert.ok(ui.find('nx-error'))
  ui.send('sudo -u www-data cat /etc/orders.env')
  assert.ok(ui.find('Дальше'))
})

test('поздняя вкладка не откатывает шаг, повтор после зачёта не меняет отметку',()=>{
  const store=memory(),book=createNetBook(lessons,store,key)
  const old=mount(1,2,store)
  book.save(1,5)
  const later=old.reopen()
  later.send('systemctl daemon-reload')
  old.send('python3 /opt/orders/app.py')
  assert.equal(old.reopen().find('window').props.note,'Выполнено 1 из 4')
  book.finish(1,123456)
  const replay=old.reopen()
  assert.equal(replay.find('window').props.note,'Выполнено 0 из 1')
  replay.send('cat /opt/orders/app.py');replay.click('Дальше')
  replay.send('python3 /opt/orders/app.py')
  assert.equal(replay.reopen().find('window').props.note,'Выполнено 1 из 2')
  assert.equal(book.read().done[1],123456)
  assert.deepEqual(book.read().steps,{})
})
