// The pilot has separate browser and Lab totals. Run the actual route and
// components in memory, including the restricted network UI seen by a guest.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,developer,minutes} from '../school/path.mjs'
import {lessons as networks,place as placeOfNet} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {createNetBook} from '../school/net/engine.mjs'
import {freeNetModule} from '../school/net/free.mjs'
import {sections,headerMarkup} from '../school/strict/header.mjs'
import {program,tasks} from '../school/trail/program.mjs'
import {testerHome} from '../school/tester-home.mjs'
import {entryModule} from '../school/zahod/build.mjs'

const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const createPath=new Function(file('school/progress.js')+';return createLinuxPath')()
const linux=chapters.flatMap(c=>c.ids),dev=developer.flatMap(g=>g.ids)
const net=networks.map(l=>l.id),app=apps.map(l=>l.id)
const react={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
  useRef:()=>({}),useState:value=>[value],useEffect(){},useLayoutEffect(){}}
const words=node=>node?.children?node.children.map(words).join(''):String(node??'')
const links=node=>node?.children?[...node.type==='a'?[node.props.href]:[],...node.children.flatMap(links)]:[]
const courses=chapters.map(({ids})=>({lessons:ids.map(id=>({id}))}))
function student({free=false,history=linux,nets=net,appsDone=app,route='all',place}={}){
  const data=new Map(),store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
  const save=(k,v)=>store.setItem('cyborg.linux.'+k,JSON.stringify(v))
  const done=ids=>Object.fromEntries(ids.map(i=>[i,i]))
  save('path.v1',{history:history.map(id=>({id,time:id})),route,place})
  save('net.v1',{done:done(nets)})
  save('app.v1',{done:done(appsDone)})
  const path=createPath(chapters,minutes,store,{3:6},[],minutes,dev,{free,net})
  const lab={supports:()=>false,useReceipt(){},closed:id=>free&&id>4}
  const studio=new Function('courseLab','$x','Ea','shopUI','strictUI','netUI',
    file('school/studio.js')+';return createStudio')(lab,()=>({}),()=>({choices:{}}),
    {useRefresh(){},current(){}},{Home:'home'},{count:()=>nets.length,total:15})(react,path)
  const home=()=>studio.Board({mode:'home',courses}).props
  const next=id=>studio.Next({id})
  function subject(key){
    const location={hash:''},items=key==='app'?apps:networks
    const script=free?freeNetModule(file):file('school/net/ui.js')
    const build=new Function('schoolPath','location','reviewUI','strictUI',...(free?[]:['createNetScenes']),
      script.replace('return {Page,Before,','return {Course,Finish,Page,Before,')+
      '\nreturn {createNetUI'+(free?',netLessons,createNetBook':'')+'}')
    const mod=build(path,location,{AtFinish:'review'},{Top:'top',scene(){}},()=>({}))
    const lessons=mod.netLessons||items
    const book=(mod.createNetBook||createNetBook)(lessons,store,'cyborg.linux.'+key+'.v1')
    const ui=mod.createNetUI(react,{lessons,place:key==='net'?placeOfNet:id=>id},{},book,
      {key,root:'#/'+key,list:key==='net'?'#/net':'#/dev',beyond:[key==='net'?'#networks':'#/lesson/49','Дальше']})
    return {ui,finish(id,chapter){
      location.hash='#/'+key+'/'+id+(chapter?'?linux='+chapter:'')
      return ui.Finish({lesson:lessons.find(l=>l.id===id)})
    }}
  }
  return {path,save,home,next,subject}
}

test('После salam продолжаем первый урок и до загрузки профиля, и после неё, без зачёта',()=>{
  for(const free of [false,true]){
    const {path,save}=student({free,history:[],nets:[],appsDone:[]})
    const label=new Function('schoolPath','Wn','courseLab',
      file('school/strict/catalog.js')+';return lessonCall')(path,{steps:{}},{})
    for(const ready of [false,true]){
      if(ready)path.initialize(structuredClone(courses),{history:[],choices:{},steps:{}})
      for(const [warm,begun] of [[[],false],[['salam'],true],['ошибка',false],[[],false]]){
        save('first.v1',{1:{commands:[],warm},last:1})
        const info=path.start()
        assert.equal(info.href,'#/lesson/1')
        assert.equal(info.begun,begun)
        assert.equal(info.continue,begun)
        assert.equal(label(1,{}),begun?'Продолжить урок 1':'Начать урок 1')
        assert.equal(label(2,{}),'Начать урок 2')
        assert.equal(path.completedLessons().size,0)
      }
    }
  }
})

test('Открытая шапка считает только семь доступных уроков, включая сети и старую историю',()=>{
  const {path,save}=student({free:true,history:[1,1,49],nets:[1,4,13],route:'dev'})
  assert.equal(path.headerText(),'Пройдено 2 из 7')
  path.initialize(structuredClone(courses),{history:[],choices:{},steps:{}})
  path.usePractice(id=>id===3?123:0)
  assert.equal(path.headerText(),'Пройдено 2 из 7')
  assert.ok(path.completedLessons().has(49))
  for(const done of [[0,1,2],{1:'3',2:0,3:864e13,'03':3},{'01':1,2:-1}]){
    save('net.v1',{done})
    assert.equal(path.headerText(),'Пройдено 1 из 7')
  }
  save('net.v1',{done:{1:1,2:2,3:3}})
  assert.equal(path.headerText(),'Пройдено 4 из 7')
  assert.equal(student({free:true}).path.headerText(),'Пройдено 7 из 7')
})

test('В полной программе шапка показывает Linux, а в открытой предзаписи учитывает и сети',()=>{
  assert.equal(student({history:[1,2,3,4]}).path.headerText(),'Linux · 4 из 49')
  assert.equal(student({route:'dev',history:[]}).path.headerText(),'Linux · 0 из 18')
  const store={getItem:k=>k==='cyborg.linux.net.v1'?'{"done":{"1":123,"5":99}}':null}
  const trial=createPath(chapters,minutes,store,{},[],minutes,dev,undefined,true)
  assert.equal(trial.headerText(),'Пройдено 1 из 7')
  assert.equal(trial.pilot,undefined)
  assert.equal(trial.mine().text,'0 из 49')
  for(const [total,free,text] of [[7,true,'Пройдено 0 из 7'],[49,false,'Linux · 0 из 49']]){
    const markup=headerMarkup(total,true,free)
    assert.ok(markup.includes('<small>'+text+'</small>'))
    assert.ok(markup.includes('aria-label="Мой прогресс, '+text+' уроков"'))
  }
})

test('Старая квитанция Lab не заменяет урок 3 ни до, ни после загрузки курса',()=>{
  for(const free of [false,true]){
    const {path,save}=student({free,history:[1,2],nets:[],appsDone:[]})
    save('vbox.earned.v1.3',{time:123,example:false,passed:6,total:6})
    assert.equal(path.start().href,'#/lesson/3')
    path.initialize(structuredClone(courses),{history:[],choices:{},steps:{}})
    path.usePractice(id=>id===3?123:0)
    assert.deepEqual([...path.completedLessons()],[1,2])
    assert.equal(path.start().href,'#/lesson/3')
  }
})

test('Гостю после урока 4 предлагают пропущенные открытые сети, затем вход для урока 5',()=>{
  const history=[1,2,3,4,49],free=true
  for(const [nets,href] of [[[],'#/net/1'],[[1,3],'#/net/2'],[[1,2,3],'/#/order?next=/lesson/11']]){
    const s=student({free,history,nets,appsDone:[],route:'dev',place:49})
    assert.equal(s.next(4).props.href,href)
    assert.equal(s.path.start().href,href)
    assert.equal(s.home().extra.href,href)
    assert.equal(s.home().c.id,1)
    assert.equal(s.path.start().finished,false)
  }
  assert.equal(student({free,history:[1,2,4],place:49}).next(4).props.href,'#/lesson/3')
})

test('После третьей открытой сети гость возвращается к пропуску Linux или ко входу',()=>{
  for(const [history,href] of [[[1,2],'#/lesson/3'],[[1,2,3,4],'/#/order?next=/lesson/11']]){
    const {finish,ui}=student({free:true,history,nets:[1,2,3]}).subject('net')
    for(const chapter of [undefined,4]){
      const step=finish(3,chapter)
      assert.equal(links(step)[0],href)
      assert.ok(!links(step).some(x=>/^#\/(net\/4|courses\/4)/.test(x)))
    }
    assert.equal(ui.Course().children[0].props.href,href)
  }
})

test('Все 67 занятий достижимы с главной. Номера сетей соответствуют порядку, а не ID',()=>{
  const s=student({history:[],nets:[],appsDone:[]})
  const history=[],done={net:{},app:{}}
  for(const [name,ids] of [['lesson',linux],['net',net],['app',app]]){
    for(const [index,id] of ids.entries()){
      const target=s.path.start(),href='#/'+name+'/'+id
      assert.equal(target.href,href)
      assert.equal(target.finished,false)
      if(name==='lesson'){
        history.push({id,time:id})
        s.save('path.v1',{history})
      }else{
        assert.equal(target[name],index+1)
        assert.equal(s.home().extra.href,href)
        assert.equal(s.next(49).props.href,href)
        done[name][id]=id
        s.save(name+'.v1',{done:done[name]})
      }
    }
  }
  assert.equal(history.length+Object.keys(done.net).length+Object.keys(done.app).length,67)
  assert.equal(s.path.start().href,'#/profile')
  assert.match(s.home().extra.note,/47/)
  assert.doesNotMatch(s.home().extra.title,/курс (пройден|завершён)/i)
  for(const node of [s.next(49),s.subject('net').finish(15),s.subject('app').finish(3)]){
    assert.equal(links(node)[0],'#/profile')
    assert.match(words(node),/47/)
  }
})

test('Конец любой части возвращает к незавершённым обязательным урокам',()=>{
  const missingNet=student({nets:net.filter(i=>i!==13)})
  assert.equal(links(missingNet.subject('app').finish(3))[0],'#/net/13')
  assert.match(words(missingNet.next(49)),/8 из 15/)
  const missingApp=student({appsDone:[1,3]})
  assert.equal(links(missingApp.subject('net').finish(15))[0],'#/app/2')
  assert.equal(missingApp.subject('net').ui.Course().children[0].props.href,'#/app/2')
  const missingLinux=student({history:linux.filter(i=>i!==11)})
  for(const [key,id] of [['net',15],['app',3]])
    assert.equal(links(missingLinux.subject(key).finish(id))[0],'#/lesson/11')
  const short=student({history:dev,nets:[],appsDone:[1],route:'dev'})
  assert.equal(short.next(49).props.href,'#/app/2')
  assert.equal(short.path.start().href,'#/app/2')
})

test('Подготовка по сетям сохраняет путь к следующей теме и обратно в главу',()=>{
  const {finish,ui}=student({history:[1,2,3,4],nets:[1,2,3,8,10,13,14]}).subject('net')
  for(const [chapter,id] of [[4,3],[6,10],[7,8],[15,14]]){
    assert.equal(links(finish(id,chapter))[0],'#/courses/'+chapter)
    assert.equal(ui.Before({chapter}),null)
  }
  const partial=student({nets:[13]}).subject('net')
  assert.equal(links(partial.finish(13,6))[0],'#/net/10?linux=6')
  const recap=student().subject('net')
  assert.deepEqual(links(recap.finish(10)),['#/profile','#/courses/6'])
})

function screens(s,query=''){
  const {path}=s,closed=id=>path.pilot.free&&id>4
  const group={kind:'exam',title:'Зачёты',label:'Зачёт',tasks:[{id:4}]}
  const lab={closed,preview:true,pilot:true,limited:path.pilot.free,groups:[group],
    kind:id=>id===4?'exam':undefined,info:id=>id===4?group:null,supports:id=>id===4,
    finished:()=>false,credited:()=>false,total:()=>0,href:id=>'#/lesson/'+id+'?lab=1'}
  const nav={useRoute(){},params:()=>new URLSearchParams(query),program:()=>'#/courses'}
  const source=file('school/strict/catalog.js')+'\n'+file('school/strict/ui.js')
  const context={schoolPath:path,courseLab:lab,courseNavigation:nav,Wn:{history:[],steps:{}},
    createCabinet:()=>({}),topicMap:{},createFinish:()=>({}),netUI:{total:15},appUI:{Rows:'app'},
    reviewUI:{},LabNews:'news',courseTitles:{},checkoutUI:{testers:true},walkthroughDone:()=>true,
    react,options:{sections,developer,freeTasks:tasks,lessonGoals:{}}}
  const strict=new Function(...Object.keys(context),
    source+';const strictUI=createStrictUI(react,schoolPath,[],[],options);return strictUI')(...Object.values(context))
  const home=s.home()
  const catalog=mode=>strict.Catalog({...home,mode,courses,tasks:[],active:home.c})
  return {catalog,home:()=>strict.Home(home),level:strict.Level}
}

test('На гостевых экранах видно, что доступно сейчас и как войти к уроку 5',()=>{
  const s=student({history:[1,2,3,4],nets:[1,2],free:true})
  const {level,home,catalog}=screens(s)
  assert.doesNotMatch(words(level()),/Все уроки открыты/)
  assert.match(words(level()),/без входа/i)
  assert.ok(links(home()).includes('/#/order?next=/lesson/11'))
  assert.equal(catalog('courses').children[0].props.href,'#/net/3')
  assert.ok(links(catalog('chapter')).includes('#/net/3'))
})

test('Каталог ведёт к обязательным занятиям и отделяет задания Lab от статуса в профиле',()=>{
  for(const [options,href] of [[{nets:[]},'#/net/1'],[{appsDone:[1,2]},'#/app/3'],[{},'#/profile']]){
    const s=student(options)
    const page=screens(s,'kind=exam').catalog('courses')
    assert.equal(page.children[0].props.href,href)
    assert.match(words(page),/Lab/)
    assert.doesNotMatch(words(page),/Готово 0|Осталось на сервере|проверка выключен/)
    const chapter=page.children.flatMap(n=>n?.children||[]).find(n=>n?.type==='ol').children[0]
    const content=chapter.type({...chapter.props,here:true})
    const row=content.children.find(n=>n?.props?.className==='ch-in').children.find(n=>n?.type?.name==='Row')
    assert.doesNotMatch(words(row.type(row.props)),/ещё не сдан|зачёт сдан/i)
    assert.ok(links(row.type(row.props)).includes('#/lesson/4?lab=1'))
  }
})

test('Лендинг полного курса до загрузки React показывает тот же номер и адрес, что урок',()=>{
  const landing=file('school/landing.html').replace('TRAIL_HEADER',headerMarkup(49,true))
    .replace('TRAIL_START',file('school/trail/start.html'))
    .replace('TRAIL_METHOD',file('school/trail/method.html').replace('TRAIL_PROGRAM',program(15,3,47)))
  const entries=entryModule(name=>file(name).replace("'https://cyberobarg.ru/#s/'","location.origin+location.pathname+'#s/'"))
  const {logic}=testerHome({free:false,landing,styles:'',logic:entries+'\n'+file('school/landing.js')})
  const start=logic.slice(logic.indexOf('function updateStart()'),logic.indexOf('// Whether the work'))
  const draw=new Function('window','$','linuxStart','lightLamps','persona','who',start+';updateStart()')
  const link=logic.split('\n').find(line=>line.includes('info.innerHTML +=')&&line.includes('start.href'))
  const popup=new Function('start','info','icon',link+';return info.innerHTML')
  for(const s of [student({nets:net.filter(i=>i!==13)}),student({appsDone:[1,2]}),student({})]){
    const controls={'#start':{toggleAttribute(){}},'#start-other':{},'#start-next':{},'#start-next strong':{},'#start-next small':{}}
    draw({linuxPath:s.path},key=>controls[key],s.path.start,()=>{},{say(){}},{})
    assert.equal(controls['#start-next'].href,s.next(49).props.href)
    assert.equal(controls['#start-next strong'].textContent,words(s.next(49)))
    assert.ok(popup(s.path.start(),{innerHTML:''},()=>'').includes(words(s.next(49))))
    assert.doesNotMatch(controls['#start-next small'].textContent,/после Linux для разработчика/)
  }
})

test('Повреждённая дата не заменяет урок в сетях и приложении',()=>{
  for(const [key,items,id] of [['net',networks,13],['app',apps,2]]){
    const clean=Object.fromEntries(items.map(l=>[l.id,1]))
    for(const bad of [0.5,8640000000000000,0,-1,'1',null,'array']){
      const s=student(),done=bad==='array'?Object.assign([],clean):{...clean,[id]:bad}
      s.save(key+'.v1',{done})
      assert.equal(s.path.start().href,'#/'+key+'/'+(Array.isArray(done)?items[0].id:id))
      const book=createNetBook(items,{getItem:()=>JSON.stringify({done})})
      assert.equal(book.count(),Array.isArray(done)?0:items.length-1)
    }
  }
})
