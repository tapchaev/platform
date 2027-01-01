import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sections,headerMarkup} from '../school/strict/header.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('витрина и курс берут одни и те же разделы из одного файла',()=>{
  const markup=headerMarkup(49),page=read('index.html')
  for(const {text,href} of sections.map(s=>Array.isArray(s)?{text:s.find(x=>/[а-я]/i.test(x)),href:s.find(x=>x.startsWith?.('#'))}:{text:s.text||s.title||s.label,href:s.href})){
    assert.ok(markup.includes(text),text)
    if(href)assert.ok(markup.includes('href="'+href+'"'),href)
  }
  assert.ok(page.includes(markup.slice(0,200)))
  assert.doesNotMatch(read('school/landing.css')+read('school/trail/landing.css')+read('school/trail/theme.css'),/\.tr-nav\s*\{|\.tr-logo\s*\{/)
})
test('«Войти» есть в шапке, только когда вход включён',()=>{
  assert.match(headerMarkup(49,true),/class="tr-in" href="#\/account">Войти</);assert.doesNotMatch(headerMarkup(49),/Войти/)
})
test('старое правило выгрузки для nav не двигает меню на средних экранах',()=>{
  const nav=read('school/strict/header.css').match(/^\.tr-nav\{([^}]*)\}/m)[1]
  for(const rule of ['order:0','width:auto','height:auto'])assert.ok(nav.includes(rule),rule)
})
test('у всех уроков один финал',()=>{
  for(const name of ['school/first-login.js','school/pilot.js','school/reader-build.mjs'])assert.match(read(name),/strictUI\.Finish/,name)
})
test('финал рисуется для каждого из 49 уроков, включая обе проверки урока 45',async()=>{
  const {chapters}=await import('../school/path.mjs'),recall=await import('../school/recall.mjs')
  const {familiar}=await import('../school/recall-more.mjs'),{first}=await import('../school/recall-first.mjs')
  const graded={...recall.changes,...familiar},order=chapters.flatMap(c=>c.ids)
  const React={createElement:(type,props,...kids)=>({type,props,kids}),useRef:()=>({}),useLayoutEffect:()=>{}}
  const path={number:id=>order.indexOf(id)+1,label:id=>order.indexOf(id)+1,chapterOf:id=>chapters.find(c=>c.ids.includes(id)),format:n=>n+' мин',completedLessons:()=>new Set(),after:()=>0,mine:()=>({dev:false}),talk:{},saved:()=>true}
  const steps=new Function('RECALL_FIRST','recallChecker','checkRecall','recallTasks',read('school/recall-steps.js')+';return recallFirst')(first,recall.createChecker,recall.createChecker(graded),graded)
  const ui=new Proxy({},{get:()=>()=>null}),sure=new Set(),courseLab={useReceipt(){},supports:id=>id>2,credited:id=>sure.has(id),duty:id=>({label:'Тренировка',title:'Работа '+id,go:'Сделать на linux-01',can:id!==28}),href:id=>'#/lesson/'+id+'?lab=1'},args={courseLab,React,path,accountUI:{on:false,Saved:()=>null},parts:{plural:(n,a)=>a,scene:()=>'',freedom:Array(15).fill(''),thoughts:Array(15).fill(['','']),title:id=>'Урок '+id},recallFirst:steps,recallTasks:graded,studioUI:ui,netUI:ui,reviewUI:ui,shopUI:ui,pilotChoices:()=>[],ox:Array(50).fill({dialogue:[]}),Wn:{choices:{},history:order.map(id=>({id}))},window:{scrollTo(){}}}
  const Finish=new Function(...Object.keys(args),read('school/strict/finish.js')+';return createFinish(React,path,parts)')(...Object.values(args))
  const codes=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(codes):[...(node.type==='code'?node.kids:[]),...codes(node.kids)]
  for(const id of order.slice(2)){
    const lines=codes(Finish({id}))
    assert.equal(lines.length,first[id]?2:1,'урок '+(order.indexOf(id)+1))
    assert.equal(lines.at(-1),graded[id].command)
  }
  // Разбор это половина урока: пока сервер не проверил работу, главная кнопка ведёт к ней.
  const flat=node=>!node||typeof node!=='object'?String(node??''):Array.isArray(node)?node.map(flat).join(' '):flat(node.kids)
  const links=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(links):[...(node.type==='a'?[node.props.href]:[]),...links(node.kids)]
  assert.match(flat(Finish({id:29})),/Тренажёр пройден/)
  assert.match(flat(Finish({id:3})),/Linux.*Lab.*VirtualBox.*тренажёра/)
  assert.deepEqual(links(Finish({id:29})),['#/lesson/29?lab=1','#/profile'])
  // Там, где сервер не запустить, путь дальше остаётся главным.
  assert.deepEqual(links(Finish({id:28})),['#/profile'])
  assert.match(flat(Finish({id:28})),/подождёт в разделе\s+«Мой прогресс»/)
  sure.add(29)
  assert.match(flat(Finish({id:29})),/Урок \d+ пройден/)
  args.Wn.history=[]
  sure.add(49)
  const serverOnly=flat(Finish({id:49}))
  assert.match(serverOnly,/Работа на сервере зачтена/)
  assert.doesNotMatch(serverOnly,/Самопроверка.*сдана|Пример решения самопроверки/)

  // An account may already have confirmed the work on a different device.
  path.completedLessons=()=>new Set(order)
  path.after=()=>11
  Object.assign(courseLab,{pilot:true,limited:false,preview:true,howToLaunch:'Подключи Lab к профилю.',access:id=>'/#/order?next=/lesson/'+id+'%3Flab%3D1'})
  sure.clear()
  for(const id of [3,4]){
    const page=Finish({id})
    assert.match(flat(page),/Уроки главы пройдены/)
    assert.doesNotMatch(flat(page),/без подтверждения|зачёт .*выключены|Работа на сервере зачтена/)
    assert.match(flat(page),/Зачёты за работы на ВМ/)
    assert.deepEqual(links(page),['#/lesson/'+id+'?lab=1','#/profile'])
  }
  courseLab.limited=true
  const guest=Finish({id:4})
  assert.doesNotMatch(flat(guest),/без подтверждения|Урок 11|выключены/)
  assert.deepEqual(links(guest),['#/lesson/4?lab=1','/#/order?next=/lesson/4%3Flab%3D1'])
})
test('на экране урока одно дело: самопроверка ждёт конца разбора или явного выбора',()=>{
  const page=read('index.html')
  assert.match(page,/locked=!early&&!T&&!reader\.done&&!schoolPath\.completedLessons\(\)\.has\(o\.id\)/)
  assert.match(page,/locked\?p\.jsx\(ReaderGate/)
  // Прежнее правило для любого nav двигало переключатели на средних экранах.
  assert.doesNotMatch(page,/\}nav\{(?:order:3|width:100%;order:3)/)
  // На первом экране новичок пишет команду, у знакомого с терминалом и разработчика своя дверь.
  const start=read('school/trail/start.html')
  // Первую команду человек набирает сам.
  assert.doesNotMatch(start,/<input[^>]+value=/);assert.ok(start.includes('<code>mv IMG_202607* 07</code>'))
  for(const door of ['#avariya','#sluzhba'])assert.ok(start.includes('href="'+door+'"'),door)
  // Бесплатный модуль виден целиком: глава 1, сети и четыре задания.
  for(const href of ['#/courses/1','#/net','#foto','#sait','#avariya','#sluzhba'])assert.ok(page.includes('href="'+href+'"'),href)
})
