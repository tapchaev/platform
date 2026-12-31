// Проверяем переходы и обработчики без браузера. Все строки получает только учебная JS-модель.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,minutes,developer} from '../school/path.mjs'
import {freedom} from '../school/trail/freedom.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {sections} from '../school/strict/header.mjs'
import {lessons,place} from '../school/app/lessons.mjs'
import {words} from '../school/app/words.mjs'
import {explainer} from '../school/net/words.mjs'
import {run,seat,begin,advance,createNetBook} from '../school/net/engine.mjs'
import {serviceTask} from '../school/zahod/service.mjs'
import {shopTask} from '../school/zahod/shop.mjs'
import {practice} from '../school/zahod/tools.mjs'

const source=name=>readFileSync(new URL('../school/'+name+'.js',import.meta.url),'utf8')
const pathKey='cyborg.linux.path.v1',appKey='cyborg.linux.app.v1'
const ids=developer.flatMap(g=>g.ids),all=chapters.flatMap(g=>g.ids)
const createPath=new Function(source('progress')+';return createLinuxPath')()
const h=(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})
const react={createElement:h,useRef:()=>({}),useLayoutEffect(){},useEffect(){}}
const nodes=x=>x?.children?[x,...x.children.flatMap(nodes)]:[]
const render=node=>node.type(node.props)
const find=(tree,name)=>nodes(tree).find(n=>n.type===name||n.props.className===name||n.type?.name===name)
const text=x=>x?.children?x.children.map(text).join(''):typeof x==='string'||typeof x==='number'?String(x):''
const courseLab={supports:()=>false,info:()=>null,useReceipt(){}}
const studio=new Function('courseLab',source('studio')+';return createStudio')(courseLab)
function memory(){
  const data=new Map()
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
function road(history=[],route='dev',apps=[]){
  const store=memory(),book=createNetBook(lessons,store,appKey)
  store.setItem(pathKey,JSON.stringify({route,history:history.map(id=>({id,time:id}))}))
  for(const id of apps)book.finish(id,id)
  const open=()=>createPath(chapters,minutes,store,{},[],minutes,ids)
  const path=open(),ui=studio(react,path)
  const next=(id,props)=>ui.Next({id,...props})
  return {store,book,path,open,next}
}
function catalog(path,book){
  const create=new Function('appUI','strictUI','Ea','Wn','courseLab',source('strict/catalog')+';return createCatalog')(
    {next:book.next,Rows:'appRows'},{Top:'top',Frame:'frame'},()=>({choices:{}}),{steps:{}},courseLab)
  const {Dev}=create(react,path,null,{developer,scene:()=>''})
  return Dev({courses:[{lessons:all.map(id=>({id,title:'Урок '+id}))}]})
}

test('Итог каждой главы различает проверку по памяти и полный разбор без загрузки урока',()=>{
  const Wn={choices:{},history:all.map(id=>({id}))},ox={},number=id=>all.indexOf(id)+1
  const outcome=new Function('Wn','ox','pilotChoices',source('strict/finish')+source('strict/ui')+';return chapterOutcome')(Wn,ox,id=>'nnn')
  for(const c of chapters){
    for(const id of c.ids){ox[id]={turns:3}; Wn.choices[id]='nnn'}
    assert.equal(outcome(c,number,freedom),freedom[c.id-1])
    for(const id of c.ids.filter(id=>id>2)){
      Wn.choices[id]='nn'
      const short=outcome(c,number,freedom)
      assert.match(short,/самопроверк/i)
      assert.ok(short.includes('урока '+number(id)))
      assert.ok(!short.includes(freedom[c.id-1]))
      ox[id]={dialogue:[]}
      assert.equal(outcome(c,number,freedom),short)
      Wn.choices[id]='nnn'
    }
  }
  assert.match(freedom[14],/визит/)
  Wn.history=[]
  Wn.choices[49]=''
  assert.match(outcome(chapters[14],number,freedom),/Урок зачтён/)
  assert.doesNotMatch(outcome(chapters[14],number,freedom),/самопроверк/i)
  assert.doesNotMatch(freedom.join(' '),/за минуту|пришлёт тревогу|считает посетителей|письмо покупателю/i)
})

test('Начало пути разработчика не требует пропущенных уроков о пользователях',()=>{
  const {path,book}=road([],'all')
  const tree=catalog(path,book)
  const help=nodes(tree).find(n=>n.type==='a'&&n.props.href==='#/lesson/2')
  assert.ok(help)
  assert.match(text(help),/Урок 2 курса «С\sнуля»/)
  const firstLesson=workshops[3]()[ids[0]].steps
  assert.ok(firstLesson[1].parts.some(([cmd,why])=>cmd==='sudo'&&/администратор/.test(why)))
  const group=firstLesson.find(t=>t.name==='Добавь службу')
  assert.match(group.hint,/usermod/)
  assert.match(group.hint,/-a.*добав/)
  assert.match(group.hint,/-G.*групп/)
  assert.doesNotMatch(group.hint,/Лейл/)
  assert.match(text(tree),/полном разборе.*перезагрузки/)
})

test('Вход из каждой строки разработчика выбирает тот же путь, что и кнопка над списком',()=>{
  const {path,book,open}=road([],'all')
  const tree=catalog(path,book),top=find(tree,'top').props
  const rows=nodes(tree).filter(n=>n.type?.name==='Row').map(row=>find(render(row),'a').props)
  assert.equal(rows.length,18)
  assert.equal(rows[0].href,top.href)
  assert.equal(open().mine().dev,false)
  for(const [index,entry] of [top,...rows].entries()){
    path.setRoute('all')
    entry.onClick?.()
    const saved=open()
    assert.equal(saved.mine().dev,true,entry.href)
    const id=ids[Math.max(index-1,0)]
    assert.equal(entry.href,'#/lesson/'+id)
    assert.equal(saved.label(id),Math.max(index,1))
    assert.equal(saved.after(ids[0]),ids[1])
  }
})

test('У всех 17 переходов в маршруте совпадают номера в кнопке и заголовке следующего урока',()=>{
  for(let n=1;n<ids.length;n++){
    const {path,next}=road(ids.slice(0,n)),link=next(ids[n-1])
    assert.equal(link.props.href,'#/lesson/'+ids[n])
    assert.equal(text(link),'Дальше · Урок '+(n+1))
    assert.match(path.place(ids[n]),new RegExp('Урок '+(n+1)+' из 18'))
    assert.equal(text(next(ids[n-1],{quiet:true})),'Дальше, к уроку '+(n+1))
  }
  assert.equal(text(road(ids.slice(1)).next(49)),'К пропущенному уроку 1')
  assert.equal(text(road([29],'all').next(29)),'Дальше · Урок 11')
})

test('После 18 уроков кнопка на итогах, выбор из каталога и возврат идут к первому непройденному приложению',()=>{
  for(const [apps,first] of [[[],1],[[1],2],[[1,2],3],[[2,3],1],[[3,1],2]]){
    const {path,next,book,open}=road(ids,'dev',apps)
    const href='#/app/'+first
    for(const id of [49,29]){
      assert.equal(next(id).props.href,href)
      assert.match(text(next(id)),new RegExp('приложение.*'+first,'i'))
    }
    assert.equal(find(catalog(path,book),'top').props.href,href)
    assert.equal(open().start().href,href)
    const user={choices:{},steps:{},history:[]}
    path.initialize([{lessons:all.map(id=>({id}))}],user)
    assert.equal(path.start().href,href)
    book.save(first,4)
    assert.equal(path.start().begun,true)
    path.setRoute('all')
    assert.match(next(49).props.href,/^#\/lesson\//)
    assert.equal(book.count(),apps.length)
  }
  const done=road(ids,'dev',[1,2,3])
  assert.match(done.next(49).props.href,/^#\/lesson\//)
  assert.match(done.open().start().href,/^#\/lesson\//)
  assert.equal(road(all,'dev',[1,2,3]).next(49).props.href,'#/project')
})

const createUI=new Function('localStorage','$x','schoolPath','reviewUI','PlayFace','PlayCommand','PlayTerminal','PlayWindow',
  source('net/scenes')+'\n'+source('net/ui').split('// The fault simulator')[0].replace('return {Page,Before,','return {Finish,Page,Before,')+'\nreturn createNetUI')
function appUI({store,book,path},id=1,React=react){
  const create=createUI(store,()=>({id}),path,{AtFinish:'review'},'face','command','terminal','window')
  return create(React,{lessons,place},{run,seat,begin,advance,explain:explainer(words)},book,
    {key:'app',root:'#/app',list:'#/dev',beyond:['#/lesson/49','Дальше · сайт по HTTPS']})
}
test('После приложения HTTPS предлагают заново только как явный повтор, на основном пути пропускают сданные уроки',()=>{
  for(const history of [[],[49],ids,all]){
    const student=road(history,'dev',[1,2,3])
    const tree=appUI(student).Finish({lesson:lessons[2]})
    const [main,other]=nodes(tree).filter(n=>n.type==='a')
    assert.equal(main.props.href,find(tree,'review').props.next.props.href)
    if(!history.length)assert.equal(main.props.href,'#/lesson/49')
    else{
      assert.notEqual(main.props.href,'#/lesson/49')
      assert.equal(other.props.href,'#/lesson/49')
      assert.match(text(other),/повтор.*HTTPS/i)
    }
  }
  const student=road(ids,'dev',[3])
  student.book.save(2,2)
  assert.equal(appUI(student).next(),1)
})

test('На главной и в «Учиться» видно, что следующий урок относится к приложению',()=>{
  const {path}=road(ids,'dev',[1])
  const els=new Map(),$=key=>{
    if(!els.has(key))els.set(key,{toggleAttribute(){}})
    return els.get(key)
  }
  const landing=source('landing')
  const update=new Function('window','$','linuxStart','lightLamps','persona','who',
    landing.slice(landing.indexOf('function updateStart()'),landing.indexOf('// Whether the work'))+';return updateStart')(
      {linuxPath:path},$,path.start,()=>{},{say(){}},{})
  update()
  assert.equal($('#start-next').href,'#/app/2')
  assert.match($('#start-next strong').textContent,/приложение.*2/i)
  const lab={...courseLab,finished:()=>false}
  const create=new Function('courseLab','shopUI','strictUI','Ea','$x',source('studio')+';return createStudio')(
    lab,{useRefresh(){},current(){}},{Home:'home'},()=>({choices:{}}),()=>({}))
  const courses=chapters.map(c=>({lessons:c.ids.map(id=>({id}))}))
  const home=create(react,path).Board({courses,mode:'home'})
  assert.equal(home.props.extra?.href,'#/app/2')
  assert.match(home.props.extra?.title,/приложение/i)
  const args={createCatalog:()=>({}),createCabinet:()=>({}),topicMap:{},createFinish:()=>{},appUI:{Rows:'appRows'},netUI:{},reviewUI:{},LabNews:'news'}
  const strict=new Function(...Object.keys(args),source('strict/ui')+';return createStrictUI')(...Object.values(args))
  const view=strict(react,path,[],[],{sections}).Home(home.props)
  assert.ok(find(view,'appRows'))
  assert.ok(!find(view,'Stops'))
})

test('У итогов нет подписи от посторонней главы, ссылка после собеседования ведёт к тому же приложению',()=>{
  const {path}=road(ids,'dev',[2])
  const studioUI=studio(react,path)
  const args={courseLab,studioUI,accountUI:{},shopUI:{},netUI:{},reviewUI:{AtFinish:'review'},
    Wn:{choices:{}},ox:{49:{dialogue:[]}},pilotChoices:()=>[]}
  const create=new Function(...Object.keys(args),source('strict/finish')+';return createFinish')(...Object.values(args))
  const Finish=create(react,path,{plural:()=>'',scene:()=>'',thoughts:chapters.map(()=>['','']),title:id=>'Посторонний урок '+id})
  const tree=Finish({id:49,proof:[]})
  assert.doesNotMatch(text(find(tree,'tf-act')),/Посторонний урок/)
  assert.equal(render(find(tree,'review').props.next).props.href,'#/app/1')
})

function reach(m,key){
  const session=practice(m)
  for(let n=0;m.task()?.key!==key;n++){
    const t=m.task()
    assert.ok(t&&n<60,key)
    assert.ok(!session.enter(t.cmd||'',!!t.delay).bad,t.cmd)
  }
  return cmd=>session.enter(cmd)
}
const post='curl -iXPOST http://localhost/order',access='tail -n1 /var/log/nginx/access.log'
const truncate='sudo truncate -s 0 /var/log/shop/debug.log',restart='sudo systemctl restart shop'
test('Авария · после du с маской пустая папка ведёт к удерживаемому файлу без ошибочной подсказки',()=>{
  for(const previous of [[],['df -h'],['cd /var/log']]){
    const m=shopTask(undefined,true)
    for(const cmd of previous)assert.ok(!m.run(cmd).bad)
    const cmd=previous[0]==='cd /var/log'?'du -sh *':'du -sh /var/log/*'
    assert.match(m.run(cmd).out,/^\s*0\s+\/var\/log\/shop$/m)
    for(const p of [m,shopTask(structuredClone(m.state))]){
      const t=p.task()
      assert.equal(t.key,'held')
      assert.doesNotMatch(t.text,/много данных/)
      assert.match(t.text,/пуст|0/)
      assert.equal(t.cmd,'sudo lsof +L1')
      assert.match(p.run(t.cmd).out,/node.*31G.*debug\.log \(deleted\)/)
      assert.equal(p.task().cmd,restart)
      assert.ok(!p.run(restart).bad)
      assert.equal(p.state.held,0)
    }
  }
  const normal=shopTask()
  assert.match(normal.run('du -sh /var/log/*').out,/31G\s+\/var\/log\/shop/)
  assert.equal(normal.task().key,'file')
  assert.match(normal.run(normal.task().cmd).out,/31G.*debug\.log/)
})
function repair(m){
  for(const cmd of [m.state.replay?restart:truncate,'df -h','sudo systemctl start mysql',
    'sudo nano /srv/shop/config.env','LOG_LEVEL=info',restart,post])assert.ok(!m.run(cmd).bad,cmd)
}
for(const replay of [false,true]){
  const branch=replay?'удалённый открытый файл':'журнал на диске'
  test('Авария · '+branch+' · быстрый ремонт требует объяснения по данным до сбоя',()=>{
    const m=shopTask(undefined,replay)
    repair(m)
    assert.equal(m.state.done,false)
    assert.equal(m.state.orders,1)
    const t=m.task()
    assert.equal(t.key,'diagnose')
    assert.match(t.text,/No space left/)
    assert.match(t.text,/31/)
    const preview={}
    m.paint(preview)
    assert.match(preview.innerHTML,/201 Created/)
    assert.ok(t.options.every(([id,name])=>name.startsWith(id+'. ')))
    if(replay)assert.match(t.text,/node.*deleted/)
    assert.ok(t.options.length>=3)
    const right=t.options.find(([id])=>id===t.cmd)
    assert.match(right[1],replay?/держ|открыт/:/журнал/)
    const restored=shopTask(structuredClone(m.state))
    for(const [id] of t.options.filter(([id])=>id!==t.cmd)){
      assert.ok(restored.run(id).bad)
      assert.equal(restored.state.done,false)
    }
    assert.ok(!restored.run(right[0]).bad)
    assert.equal(restored.task(),null)
    assert.equal(restored.state.orders,1)
    assert.match(restored.finish(),/201 Created/)
  })
  test('Авария · '+branch+' · измерение причины до ремонта не надо повторять',()=>{
    const m=shopTask(undefined,replay)
    assert.match(m.run(replay?'sudo lsof +L1':'du -sh /var/log/shop/debug.log').out,/31G/)
    assert.match(m.run('journalctl -u mysql').out,/No space left/)
    repair(m)
    assert.equal(m.task(),null)
  })
}
test('Авария · нулевой размер после очистки не доказывает, что файл занимал 31 ГБ',()=>{
  const m=shopTask()
  m.run(truncate)
  assert.match(m.run('du -sh /var/log/shop/debug.log').out,/^\s*0\s/)
  m.run('journalctl -u mysql')
  repair(m)
  assert.equal(m.state.done,false)
})
test('Авария · журнал Nginx хранит последние ответы, включая неверный метод и недоступное приложение',()=>{
  let m=shopTask()
  const check=(cmd,line)=>{
    m.run(cmd)
    m=shopTask(structuredClone(m.state))
    assert.equal(m.run(access).out,line,cmd)
  }
  check(post,'"POST /order HTTP/1.1" 500')
  m.run(truncate)
  m.run('sudo systemctl start mysql')
  check(post,'"POST /order HTTP/1.1" 201')
  check('curl localhost/order','"GET /order HTTP/1.1" 405')
  check('curl -I localhost','"HEAD / HTTP/1.1" 200')
  m.run('curl localhost/private@example.test')
  assert.match(m.run(access).out,/404$/)
  assert.doesNotMatch(JSON.stringify(m.state),/private|@/)
  m.run('sudo systemctl stop shop')
  check(post,'"POST /order HTTP/1.1" 502')
  m.run('sudo systemctl start shop')
  assert.match(m.run('tail -n1 /var/log/nginx/error.log').out,/Connection refused/)
  m.run('sudo systemctl stop nginx')
  check('curl localhost','"POST /order HTTP/1.1" 502')
  assert.equal(m.state.orders,1)
})
test('Служба · GET возвращает страницу с текущим PID, HEAD только заголовки на всех языках',()=>{
  for(const [lang,name] of [['node','Node.js'],['python','Python'],['go','Go']]){
    const m=serviceTask()
    m.run(lang)
    const send=reach(m,'crash'),pid=m.state.pid
    const page=send('curl localhost:3000').out
    assert.match(page,/DAYMAYR.*Заказы/s)
    assert.ok(page.includes(name))
    assert.ok(page.includes('PID '+pid))
    assert.doesNotMatch(page,/HTTP\/1\.1/)
    for(const flag of ['-I','--head']){
      const head=send('curl '+flag+' http://127.0.0.1:3000/').out
      assert.match(head,/^HTTP\/1\.1 200 OK/)
      assert.doesNotMatch(head,/PID|Заказы/)
    }
    assert.match(send('curl -i app.dev:3000').out,/^HTTP\/1\.1 200 OK[\s\S]*Заказы/)
    const check=reach(m,'verify')
    assert.notEqual(m.state.pid,pid)
    check('systemctl is-active app')
    check('systemctl is-enabled app')
    check('curl -I localhost:3000')
    assert.equal(m.task().key,'verify')
    assert.ok(check('curl localhost:3000').out.includes('PID '+m.state.pid))
    assert.equal(m.task(),null)
  }
})

// Повторный монтаж очищает все локальные состояния. Остаются только записанные данные.
function mount(id,index,student=road()){
  const {book}=student,slots=[]
  if(index!==undefined)book.save(id,index)
  let cursor
  const React={...react,
    useState(initial){
      const i=cursor++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]
    },
    useRef(current){return slots[cursor++]??={current}}
  }
  const ui=appUI(student,id,React)
  function read(){
    cursor=0
    const tree=render(ui.Page()),stage=find(tree,'ns-stage')
    const body=stage?render(stage.children[0]):tree
    const buttons=nodes(body).filter(n=>n.type==='button'&&(stage||'data-wrong' in n.props))
    return {tree,body,buttons,won:tree.props['data-won'],step:tree.props['data-step'],go:find(tree,'sc-go')}
  }
  return {...student,read,click:i=>read().buttons[i].props.onClick(),
    reopen:()=>mount(id,undefined,student),send:line=>find(read().tree,'terminal').props.run(line)}
}
const choices=lessons.flatMap(l=>l.steps.flatMap((step,i)=>step.do?[]:[{id:l.id,i,step}]))
for(const {id,i,step} of choices){
  test('Приложение '+id+'.'+(i+1)+' · ошибка, каждый выбор и разбор переживают выход до кнопки продолжения',()=>{
    let p=mount(id,i)
    const good=step.pick?[step.right]:step.play==='order'?
      step.with.lines.map((_,n)=>step.with.show.filter(j=>j>=n).indexOf(n)):
      step.with.items.map(item=>step.with.bins.findIndex(([id])=>id===item[1]))
    const wrong=(good[0]+1)%p.read().buttons.length
    p.click(wrong)
    assert.equal(p.read().won,false)
    const feedback=view=>step.pick?text(nodes(view.body).find(n=>n.props.role==='status')):text(view.body)
    const reason=feedback(p.read())
    assert.ok(reason)
    p=p.reopen()
    assert.equal(p.read().won,false)
    assert.equal(feedback(p.read()),reason)
    assert.ok(!p.read().go)
    if(step.pick)assert.equal(p.read().buttons[wrong].props['data-wrong'],true)
    const answers=step.play==='sort'?[...good.slice(1),good[0]]:good
    for(const [n,answer] of answers.entries()){
      p.click(answer)
      const before=p.read()
      assert.equal(before.won,n===answers.length-1)
      p=p.reopen()
      const after=p.read()
      assert.equal(feedback(after),feedback(before))
      assert.equal(after.won,before.won)
      assert.equal(after.buttons.length,before.buttons.length)
      assert.equal(p.book.count(),0)
    }
    const {go,tree}=p.read()
    const last=i===lessons[id-1].steps.length-1
    assert.match(text(find(tree,'nx-note')),/Продолжение.*выполнен/)
    assert.ok(text(tree).includes(step.after.replaceAll('`','')))
    assert.equal(text(go),last?'Завершить урок':'Дальше')
    const raw=p.store.getItem(appKey+'.resume.1.'+id)
    assert.ok(JSON.parse(raw).moves.every(Number.isInteger))
    assert.doesNotMatch(raw,/won|right|hint|PAY_KEY|[а-яЁё]/i)
    go.props.onClick()
    if(last)assert.equal(p.book.count(),1)
    else assert.equal(p.reopen().read().step,i+1)
    assert.equal(p.store.getItem(appKey+'.resume.1.'+id),null)
  })
}
test('Сортировка · после многих ошибок очередь восстанавливается, уже разложенные карточки не возвращаются',()=>{
  let p=mount(1,3)
  p.click(0)
  for(let n=0;n<80;n++){
    const step=lessons[0].steps[3]
    const item=step.with.items.find(([label])=>text(find(p.read().body,'ns-card')).includes(label))
    assert.notEqual(item,step.with.items[0])
    p.click(step.with.bins.findIndex(([id])=>id!==item[1]))
  }
  assert.ok(!find(p.read().tree,'nx-error'))
  p=p.reopen()
  for(const answer of [1,2,1,1])p.click(answer)
  assert.ok(p.reopen().read().won)
})
test('Упорядочение · поддельные готовые ответы, повтор и повреждённая закладка не дают зачёт',()=>{
  const p=mount(2,10),key=appKey+'.resume.1.2'
  for(const moves of [[1,2,3,4,0],[0,0,1,2,3,4],[0,1,2,3,4,5],['0',1,2,3,4],[null],[{}],undefined]){
    p.store.setItem(key,JSON.stringify({completed:0,step:10,won:true,moves}))
    const q=p.reopen()
    assert.ok(!q.read().go)
    assert.equal(q.book.count(),0)
  }
})
const resetApp=p=>nodes(p.read().tree).find(n=>n.type==='button'&&text(n)==='Вернуть шаг к началу').props.onClick()
const conflict=p=>assert.match(text(find(p.read().tree,'nx-error')),/другой вкладке/i)
const appProgress=p=>find(p.read().tree,'window').props.note
test('Приложение · две вкладки на одном шаге не перетирают разные команды одинаковой длины',()=>{
  const first=mount(1,5),key=appKey+'.resume.1.1'
  first.send('systemctl daemon-reload')
  const late=first.reopen()
  assert.match(appProgress(late),/1 из 4/)
  first.send('systemctl enable orders')
  const before=first.store.getItem(key)
  late.send('systemctl start orders')
  assert.equal(first.store.getItem(key),before)
  conflict(late)
  assert.equal(text(find(late.read().tree,'command')),'systemctl start orders')
  late.send('systemctl start orders')
  assert.ok(!find(late.read().tree,'nx-error'))
  assert.match(appProgress(first.reopen()),/2 из 4/)
  first.send('curl localhost:8000')
  conflict(first)
  first.send('curl localhost:8000')
  assert.match(appProgress(late.reopen()),/3 из 4/)
})
test('Приложение · устаревший сброс заблокирован, свежий сброс действует и защищён от старых ответов',()=>{
  const first=mount(1,5),key=appKey+'.resume.1.1',blank=first.reopen()
  blank.read()
  first.send('systemctl daemon-reload')
  const late=first.reopen()
  late.read()
  first.send('systemctl enable --now orders')
  const before=first.store.getItem(key)
  resetApp(late)
  assert.equal(first.store.getItem(key),before)
  conflict(late)
  assert.match(appProgress(late),/2 из 4/)
  resetApp(late)
  assert.ok(!find(late.read().tree,'nx-error'))
  assert.match(appProgress(first.reopen()),/0 из 4/)
  first.send('curl localhost:8000')
  blank.send('systemctl daemon-reload')
  for(const p of [first,blank]){
    conflict(p)
    assert.match(appProgress(p),/0 из 4/)
  }
  assert.match(appProgress(first.reopen()),/0 из 4/)
})
test('Приложение · старая вкладка не заменяет выбор и при переходе сохраняет начатый следующий шаг',()=>{
  const first=mount(1,9),late=first.reopen()
  late.read()
  first.click(1)
  assert.ok(first.read().won)
  late.click(0)
  conflict(late)
  assert.ok(late.read().won)
  first.read().go.props.onClick()
  first.send(lessons[0].steps[10].do[0].cmd)
  late.read().go.props.onClick()
  conflict(late)
  assert.equal(late.read().step,10)
  assert.match(appProgress(late),/1 из 4/)
  assert.match(appProgress(late.reopen()),/1 из 4/)
})
test('Приложение · позднее завершение не удаляет новую попытку сданного урока',()=>{
  const first=mount(1,10)
  for(const beat of lessons[0].steps[10].do)first.send(beat.cmd)
  const late=first.reopen()
  assert.ok(late.read().go)
  first.read().go.props.onClick()
  const mark=first.book.read().done[1]
  assert.ok(mark)
  const replay=first.reopen()
  replay.send('cat /opt/orders/app.py')
  assert.ok(replay.read().won)
  late.read().go.props.onClick()
  conflict(late)
  assert.equal(first.book.read().done[1],mark)
  assert.equal(late.read().step,0)
  assert.ok(first.reopen().read().won)
})
test('Приложение · старый черновик без версии открывается и продолжает работу под защитой от перезаписи',()=>{
  const p=mount(1,5),key=appKey+'.resume.1.1'
  p.store.setItem(key,JSON.stringify({completed:0,step:5,moves:[0]}))
  const old=p.reopen()
  assert.match(appProgress(old),/1 из 4/)
  p.send('systemctl enable --now orders')
  assert.match(appProgress(p.reopen()),/2 из 4/)
  assert.equal(JSON.parse(p.store.getItem(key)).version,1)
  old.send('systemctl start orders')
  conflict(old)
  assert.match(appProgress(old),/2 из 4/)
})
test('Приложение · при отказе чтения черновика можно работать локально без записи поверх другой вкладки',()=>{
  const first=mount(1,5),key=appKey+'.resume.1.1'
  first.send('systemctl daemon-reload')
  const late=first.reopen()
  late.read()
  first.send('systemctl enable orders')
  const {store}=late,read=store.getItem,saved=read(key)
  store.getItem=k=>{if(k===key)throw Error('disabled');return read(k)}
  late.send('systemctl start orders')
  assert.equal(read(key),saved)
  assert.match(text(find(late.read().tree,'nx-error')),/не сохранился/)
  assert.equal(text(find(late.read().tree,'command')),'systemctl enable orders')
  store.getItem=read
  late.send('systemctl enable orders')
  conflict(late)
  assert.equal(read(key),saved)
  assert.equal(text(find(late.read().tree,'command')),'systemctl start orders')
})
test('Приложение · отказ чтения на переходе или завершении оставляет обе сохранённые записи нетронутыми',()=>{
  for(const index of [0,10]){
    const p=mount(1,index),{store}=p,key=appKey+'.resume.1.1'
    for(const beat of lessons[0].steps[index].do)p.send(beat.cmd)
    const read=store.getItem,main=read(appKey),draft=read(key)
    store.getItem=k=>{if(k===key)throw Error('disabled');return read(k)}
    p.read().go.props.onClick()
    assert.equal(read(appKey),main)
    assert.equal(read(key),draft)
    assert.match(text(find(p.read().tree,'nx-error')),/не сохранился/)
  }
})
test('Вопрос · отказ хранилища виден, верный ответ остаётся доступен в открытом уроке',()=>{
  const p=mount(1,9)
  p.store.setItem=()=>{throw Error('disabled')}
  p.click(1)
  assert.ok(p.read().go)
  assert.ok(find(p.read().tree,'nx-error'))
  assert.ok(!p.reopen().read().go)
})

const journal='journalctl -u orders -n 1',shop='curl http://shop.lab'
test('Приложение 1.6 и 1.7 · статус и журнал отражают один последний запрос к текущему процессу',()=>{
  const lesson=lessons[0]
  for(const [step,pid] of [[5,970],[6,978]]){
    let s=begin(step)
    for(const beat of lesson.steps[step].do.slice(0,-1))s=lesson.run(s,beat.cmd,run)
    s=lesson.run(s,'curl localhost:8000/pay',run)
    for(let view of [s,lesson.replay(begin(step),s.moves,run)]){
      view=lesson.run(view,'journalctl -u orders -n1',run)
      const line=view.log.at(-1).out
      assert.ok(line.includes('python3['+pid+']'))
      assert.match(line,/"GET \/pay HTTP\/1\.1" 200/)
      view=lesson.run(view,'systemctl status orders.service',run)
      assert.ok(view.won)
      const status=view.log.at(-1).out
      assert.ok(status.includes('Main PID: '+pid))
      assert.match(status.split('\n').at(-1),/"GET \/pay HTTP\/1\.1" 200/)
    }
  }
})
for(const [id,n,code,body] of [[1,11,200,'Заказы принимаем'],[2,10,200,'Оплата включена'],
  [3,10,502,'502 Bad Gateway'],[3,12,200,'Заказы принимаем']]){
  test('Приложение '+id+'.'+n+' · GET с заголовками подтверждает тело, HEAD не даёт зачёт',()=>{
    const lesson=lessons[id-1],step=n-1
    let s=begin(step)
    for(const beat of lesson.steps[step].do){
      if(beat.cmd.startsWith('curl '))break
      s=lesson.run(s,beat.cmd,run)
    }
    const url=lesson.action(s).cmd.slice(5)
    for(const flags of ['-i','-sSi','-i -sS','--include']){
      const a=lesson.run(s,'curl '+flags+' "'+url+'"',run)
      const line=a.log.at(-1)
      assert.ok(!line.slip,line.out)
      assert.equal(a.done.length,s.done.length+1)
      const [headers,...rest]=line.out.split('\n\n')
      assert.ok(headers.startsWith((id===3?'HTTP/1.1 ':'HTTP/1.0 ')+code+' '),headers)
      assert.match(headers,/\nServer: /)
      assert.ok(rest.join('\n\n').includes(body))
      assert.deepEqual(lesson.replay(begin(step),a.moves,run).done,a.done)
    }
    for(const flags of ['-I','-sSI','-iI','--head']){
      const a=lesson.run(s,'curl '+flags+' '+url,run)
      assert.deepEqual(a.done,s.done)
      assert.match(a.log.at(-1).out,/HEAD/)
    }
    for(const wrong of [url+'/other',id===3?'localhost:8001':'localhost:8999']){
      const a=lesson.run(s,'curl -i '+wrong,run)
      assert.deepEqual(a.done,s.done)
      assert.ok(a.log.at(-1).slip)
    }
  })
}
test('Приложение · заголовки не обходят фильтр, отказ соединения и повторную проверку через Nginx',()=>{
  const lesson=lessons[2]
  const title=lesson.run(begin(0),shop.replace('curl ','curl -i ')+' | grep title',run)
  assert.deepEqual(title.done,[0])
  assert.match(title.log.at(-1).out,/^<title>/)
  const unavailable=lesson.run(begin(5),'curl -is localhost:8999',run)
  assert.match(unavailable.log.at(-1).out,/скрыто/)
  const err=lesson.run(begin(5),'curl -isS localhost:8999',run)
  assert.match(err.log.at(-1).out,/^curl: \(7\)/)
  const direct=lesson.run(begin(5),'curl -i localhost:8000',run)
  assert.match(direct.log.at(-1).out,/^HTTP\/1\.0 200/)
  assert.ok(!lesson.run(direct,journal,run).won)
  const proxy=lesson.run(direct,'curl -i shop.lab',run)
  assert.match(proxy.log.at(-1).out,/^HTTP\/1\.1 200/)
  assert.ok(lesson.run(proxy,journal,run).won)
})
test('Приложение 1.6 → 1.7 · последний запрос сохраняется до перезапуска процесса',()=>{
  for(const [path,stored] of [['/pay','/pay'],['/pay/','/pay/'],['/one@example.test','/…']]){
    const ui=mount(1,5)
    for(const cmd of ['systemctl daemon-reload','systemctl --now enable orders','curl localhost:8000',
      'curl localhost:8000'+path,'systemctl status orders'])ui.send(cmd)
    const last=p=>find(p.read().tree,'terminal').props.log.at(-1).out
    assert.ok(last(ui).includes('GET '+stored+' HTTP/1.1'))
    ui.read().go.props.onClick()
    for(const p of [ui,ui.reopen()]){
      p.send('journalctl -u orders -n1')
      assert.ok(last(p).includes('GET '+stored+' HTTP/1.1'),last(p))
      assert.equal(p.read().won,false)
    }
    assert.doesNotMatch(ui.store.getItem(appKey+'.resume.1.1')||'',/example|@|curl|localhost/)
    ui.send('systemctl kill -s KILL orders')
    ui.send('journalctl -u orders -n1')
    assert.doesNotMatch(last(ui),/GET |970/)
  }
})

test('Приложение 3.6 · в журнал попадает фактический запрос. Нужна новая проверка через Nginx',()=>{
  const lesson=lessons[2]
  for(const [cmd,row] of [['curl localhost:8000/pay','/pay HTTP/1.1'],['curl shop.lab:8000','/ HTTP/1.1'],
    ['curl 127.0.0.1:8000/pay/','/pay/ HTTP/1.1'],['curl shop.lab/pay','/pay HTTP/1.0']]){
    let s=lesson.run(begin(5),cmd,run)
    assert.equal(lesson.server(s).lastGet,row)
    assert.deepEqual(s.done,[])
    s=lesson.replay(begin(5),structuredClone(s.moves),run)
    s=lesson.run(s,'journalctl -n1 --unit=orders.service',run)
    assert.ok(s.log.at(-1).out.includes('"GET '+row+'" 200'))
    assert.match(s.log.at(-1).out,/shop\.lab/)
    assert.equal(s.won,false)
    assert.equal(lesson.action(s).cmd,shop)
    s=lesson.run(s,'curl -s http://shop.lab:80/',run)
    assert.equal(s.log.at(-1).out,'Заказы принимаем')
    assert.equal(s.won,false)
    assert.equal(lesson.action(s).cmd,journal)
    s=lesson.run(s,journal,run)
    assert.match(s.log.at(-1).out,/GET \/ HTTP\/1\.0" 200/)
    assert.equal(s.won,true)
    assert.ok(lesson.replay(begin(5),s.moves,run).won)
  }
})
test('Приложение 3.6 · недоступный адрес не меняет журнал, возврат после прямого запроса не даёт готового зачёта',()=>{
  let ui=mount(3,5)
  for(let n=0;n<80;n++)ui.send('curl localhost:8000/private@example.test')
  assert.doesNotMatch(ui.store.getItem(appKey+'.resume.1.3')||'',/private|@|curl|localhost/)
  assert.ok(!find(ui.read().tree,'nx-error'))
  ui.send('curl localhost:8000/pay')
  ui.send('curl localhost:8999')
  ui=ui.reopen()
  ui.send(journal)
  assert.ok(!ui.read().go)
  assert.match(find(ui.read().tree,'terminal').props.log.at(-1).out,/GET \/pay HTTP\/1\.1/)
  ui.send(shop)
  ui=ui.reopen()
  ui.send(journal)
  assert.ok(ui.reopen().read().go)
})
test('Приложение 3.12 · отдельный запрос меняет журнал, запуск очищает его и требует новую проверку',()=>{
  const lesson=lessons[2]
  let s=begin(11)
  const send=cmd=>{s=lesson.run(s,cmd,run);return s.log.at(-1).out}
  send(lesson.steps[11].do[0].cmd)
  send('systemctl restart orders')
  send('curl localhost:8000/pay')
  assert.match(send(journal),/GET \/pay HTTP\/1\.1/)
  s=lesson.replay(begin(11),s.moves,run)
  assert.match(send(journal),/GET \/pay HTTP\/1\.1/)
  send(shop)
  assert.match(send(journal),/GET \/ HTTP\/1\.0/)
  send('curl 127.0.0.1:8000')
  assert.match(send(journal),/GET \/ HTTP\/1\.1/)
  send('systemctl restart orders')
  assert.match(send(journal),/Жду запросы/)
  s=lesson.replay(begin(11),s.moves,run)
  assert.match(send(journal),/Жду запросы/)
  send('systemctl is-enabled orders nginx')
  assert.ok(!s.won)
  send(shop)
  assert.ok(s.won)
})

test('Кабинет · после последнего шага Linux приложение остаётся доступным вместе с вопросами LPIC-1',()=>{
  const {path}=road(all,'dev',[1])
  assert.equal(path.start().href,'#/app/2')
  assert.equal(path.start().finished,true)
  const create=new Function('lessonStarted','courseTitles',source('cabinet/ui').replace('return {Cabinet,Row}','return {Cabinet,Row,Steps}')+';return createCabinet')(
    ()=>false,Object.fromEntries(all.map(id=>[id,'Урок '+id])))
  function entries(path){
    const {Steps}=create(react,path,null,{plural:()=>''})
    const next=path.nextId()
    return nodes(Steps({next,choices:{},topics:[],unlocked:1,exam:next?null:{total:125}}))
      .filter(n=>n.type==='a').map(n=>n.props.href)
  }
  assert.deepEqual(entries(path),['#/app/2','#/review','#/review?mode=lpic1'])
  assert.deepEqual(entries(road(all,'dev',[1,2,3]).path),['#/review','#/review?mode=lpic1'])
  const active=road(ids,'dev',[2,3])
  assert.equal(entries(active.path)[0],'#/app/1')
  assert.equal(active.path.start().finished,false)
  active.book.finish(1)
  assert.equal(entries(active.path)[0],'#/lesson/'+active.path.nextId())
  assert.equal(entries(road([29]).path)[0],'#/lesson/26')
  assert.equal(entries(road(ids,'all').path)[0],'#/lesson/31')
})
