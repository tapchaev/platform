// Test the serialized React adapter with course data and synthetic receipts.
// No browser, Lab agent, network, or tools from the pilot are started.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {trialLab} from '../school/virtualbox/trial.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'
import {readLessons,editCourse} from '../school/course-copy.mjs'
import {materials} from '../school/virtualbox/inputs.mjs'
import {chapters} from '../school/path.mjs'

const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const path={order:chapters.flatMap(c=>c.ids),nextId:()=>3}
const work=lessons.map(practiceTask),cards=createLabCards(lessons)
const source=(free,pilot=false)=>trialLab(file,free,pilot)
const prefix='cyborg.linux.vbox.'
const last=id=>prefix+'last.v1.'+id
const earned=id=>prefix+'earned.v1.'+id
const pass=(total,time=1234)=>({passed:total,total,time,example:false})

function setup(free,{records={},ox,all=false,pilot=false}={}){
  const events=new Set(),reads=[]
  const window={
    addEventListener:type=>events.add(type),
    removeEventListener:type=>events.delete(type)
  }
  const React={
    Fragment:'fragment',
    createElement(type,props,...children){
      if(typeof type==='function')return type({...props,children})
      return {type,...props,children}
    },
    useState:value=>[value,()=>{}],
    useLayoutEffect:effect=>{
      const off=effect()
      assert.deepEqual([...events],['daymayr:vm-report','storage'])
      off()
      assert.equal(events.size,0)
    }
  }
  let query=''
  const globals={
    window,I_:()=>[new URLSearchParams(query)],checkoutUI:{Locked:'locked',route:next=>'/order?next='+encodeURIComponent(next).replaceAll('%2F','/')},
    localStorage:{getItem:key=>{reads.push(key);return JSON.stringify(records[key]??null)}}
  }
  if(ox)globals.ox=ox
  const create=runInNewContext(source(free,pilot)+'\ncreateCourseLab',globals)
  const lab=create(React,path,work.slice(0,free&&!all?2:47),cards.slice(0,free&&!all?2:47))
  const render=(component,props={},search='')=>{
    query=search
    return component(props)
  }
  return {lab,render,reads}
}

function links(node){
  if(!node||typeof node!=='object')return []
  const result=node.href?[node.href]:[]
  if(node.type==='a')assert.match(node.href,/^#\/(?:lesson\/\d+(?:\?lab=1)?|lab|courses\?kind=(?:train|exam|project))$/)
  return result.concat(...(node.children||[]).map(links))
}

test('Вставка содержит только чтение результатов и внутренние переходы',()=>{
  for(const free of [false,true]){
    const code=source(free)
    assert.doesNotMatch(code,/https?:|localhost|127\.0\.0\.1|\/lab-status|iframe|postMessage|XMLHttpRequest|fetch|WebSocket|EventSource|location|download|setItem|removeItem|\.clear\(|carryUI|labInventory|VirtualBox|createThing|createIndependentExam|createPracticePlan|(?:window|globalThis)\.open\b/i)
    assert.doesNotMatch(code,/onClick|dangerouslySetInnerHTML|\.src\b|\beval\b/)
    const {lab}=setup(free)
    assert.equal(lab.local,false)
    assert.equal(lab.canInstall,false)
    assert.equal(lab.Update(),null)
    assert.deepEqual(links(lab.Infrastructure()),['#/lab'])
    assert.equal(lab.instructions(3,'условие'),'условие')
  }
  const fake=change=>trialLab(name=>change(file(name)),true)
  assert.throws(()=>fake(text=>text.replace('  function saveCredit(','  function newCredit(')),/missing or repeated/)
  assert.throws(()=>fake(text=>text.replace('  const key=id=>','  const key=id=>fetch()||')),/unexpected effect/)
})

test('Каталог, кабинет и поиск используют номера из порядка курса и постоянные ID',()=>{
  const {lab}=setup(false)
  assert.deepEqual(path.order.filter(lab.supports),work.map(t=>t.id))
  assert.equal(lab.groups.length,3)
  assert.equal(lab.groups.reduce((sum,g)=>sum+g.tasks.length,0),47)
  assert.equal(lab.kind(3),'train')
  assert.equal(lab.kind(4),'exam')
  assert.equal(lab.kind(49),'project')
  assert.equal(lab.groups.find(g=>g.kind==='project').tasks.at(-1).id,49)
  assert.equal(lab.matches(11,'№ 05'),true)
  assert.equal(lab.matches(11,'урок 11'),false)
  assert.equal(lab.matches(4,'архив linux-01'),true)
  assert.equal(lab.matches(4,'Зачет фото'),true)
  assert.equal(lab.matches(1,'тренажер',['Тренажёр']),true)
  assert.equal(lab.duty(2),null)
  assert.equal(lab.served(),0)
  for(const task of work){
    assert.equal(lab.matches(task.id,'Урок №'+task.no),true)
    assert.equal(lab.href(task.id),'#/lesson/'+task.id+'?lab=1')
    assert.ok(lab.info(task.id).action)
    assert.ok(lab.duty(task.id).can)
    assert.equal(lab.passedAt(task.id),0)
  }
})

test('В каждой работе доступны описание и все критерии, из задания можно вернуться к уроку',()=>{
  for(const free of [true,false]){
    const {lab,render}=setup(free)
    const home=render(lab.LabRoute)
    assert.match(JSON.stringify(home),/Мой сервер.*имитирует Linux.*новая проверка недоступны/)
    assert.ok(links(home).includes(lab.href(3)))
    let count=0
    for(const task of work.slice(0,free?2:47)){
      const {id}=task,children='Диалог '+id,lesson='#/lesson/'+id
      const header=render(lab.LabRoute,{},'lesson='+id)
      assert.ok(links(header).includes(lab.href(id)))
      assert.deepEqual(links(render(lab.Launch,{id})),[lab.href(id)])
      assert.equal(render(lab.Launch,{id},'lab=1'),null)
      const original=JSON.stringify(render(lab.Workspace,{id,children}))
      assert.ok(original.includes(children))
      assert.ok(!original.includes('Критерии проверки'))
      for(const query of ['lab=1','practice=1','blog=1','practice=1&sample=1']){
        const node=render(lab.Workspace,{id,children},query),text=JSON.stringify(node)
        assert.ok(text.includes(JSON.stringify(task.goal)))
        assert.ok(text.includes(children))
        assert.deepEqual(links(node),[lesson,'#/lab'])
        for(const line of task.conditions||[])assert.ok(text.includes(JSON.stringify(line)))
        for(const check of Object.values(cards.find(c=>c.lesson===id).checks))assert.ok(text.includes(JSON.stringify(check)))
      }
      count+=task.count
    }
    assert.equal(count,free?11:250)
    assert.equal(render(lab.Workspace,{id:1,children:'Тренажёр'},'lab=1'),'Тренажёр')
    assert.equal(render(lab.Launch,{id:2}),null)
    assert.equal(lab.served(),0)
  }
})

test('Возврат к уроку расположен рядом с заголовком, цель и критерии помещены в обычный поток страницы',()=>{
  const {lab,render}=setup(true,{ox:{3:{homework:{request:'Заявка на папки'}}}})
  for(const id of [3,4])for(const mode of ['lab=1','practice=1']){
    const node=render(lab.Workspace,{id,children:'Диалог'},mode)
    const panel=node.children[1].children[0]
    // The global article rule in platform.html limits content to 54vh.
    assert.equal(panel.type,'div')
    assert.doesNotMatch(JSON.stringify(panel),/"(?:article|maxHeight|overflowY|overflow)"/)
    const [header,notice,layout]=panel.children
    assert.equal(header.style.flexWrap,'wrap')
    assert.deepEqual(links(header),['#/lesson/'+id])
    assert.equal(header.children[1].className,'sp-cta')
    assert.ok(header.children[1].children[0].includes('Вернуться к уроку'))
    assert.match(JSON.stringify(notice),/имитирует Linux/)
    assert.match(layout.style.gridTemplateColumns,/auto-fit.*min\(100%,/)
    const [goal,checks]=layout.children
    assert.equal(goal.children[0].children[0],'Цель задания')
    assert.equal(checks.children[0].children[0],'Критерии проверки')
    assert.equal(checks.children[1].children.length,work.find(t=>t.id===id).count)
    assert.equal(render(lab.Launch,{id},mode),null)
  }
})

test('В бесплатной версии закрытые маршруты ведут к заказу без обращения к уроку или его результатам',()=>{
  const ox=new Proxy({},{get(){assert.fail('Запрошена закрытая домашняя работа')}})
  const {lab,render,reads}=setup(true,{all:true,ox})
  assert.deepEqual(path.order.filter(lab.supports),[3,4])
  assert.equal(lab.groups.find(g=>g.kind==='project').tasks.length,0)
  for(const {id} of work.slice(2)){
    assert.equal(lab.info(id),undefined)
    assert.equal(lab.duty(id),null)
    assert.equal(lab.passedAt(id),0)
    const next='/lesson/'+id
    assert.deepEqual(render(lab.Workspace,{id}),{type:'locked',section:'lesson',id,next,children:[]})
    for(const node of [...['lab','practice','blog'].map(s=>render(lab.Workspace,{id},s+'=1')),render(lab.Practice,{id}),render(lab.LabRoute,{},'lesson='+id)]){
      assert.deepEqual(node,{type:'locked',section:'lesson',id,next:next+'?lab=1',children:[]})
    }
  }
  assert.equal(render(lab.LabRoute,{},'project=daymayr').id,49)
  assert.deepEqual(reads,[])
})

test('Домашнее задание необязательно и читается только после загрузки урока',()=>{
  const ox={3:{project:'проект'}}
  const {lab,render}=setup(true,{ox})
  assert.equal(lab.duty(3).title,work[0].workTitle)
  ox[3].homework={title:'Папки склада',request:'Нужны папки для накладных'}
  assert.equal(lab.duty(3).title,'Папки склада')
  assert.match(JSON.stringify(render(lab.Practice,{id:3})),/Нужны папки для накладных/)
})

test('Зачёт и последняя попытка независимы, пример и повреждённый результат не дают зачёт',()=>{
  const records={
    [earned(3)]:pass(6),[last(3)]:{...pass(6,1235),passed:5,failed:['dirs']},
    [last(4)]:{...pass(5),example:true},[last(11)]:pass(1),
    [last(35)]:pass(4),[earned(21)]:pass(5),[last(49)]:pass(9)
  }
  const {lab,render}=setup(false,{records})
  assert.equal(lab.passedAt(3),1234)
  assert.equal(lab.finished(3),true)
  assert.equal(lab.credited(4),false)
  assert.equal(lab.credited(11),false)
  assert.match(JSON.stringify(render(lab.Practice,{id:3})),/Повтори этот пункт.*Тренировка пройдена.*Последняя попытка.*5 из 6/)
  assert.match(JSON.stringify(render(lab.Practice,{id:4})),/Зачёта пока нет.*Пример проверки.*5 из 5/)
  for(const id of [35,21,49])assert.equal(lab.passedAt(id),1234)
  assert.equal(lab.served(),4)
  for(const bad of [{...pass(5),failed:['extra']},{...pass(5),passed:4,failed:['unknown']},pass(5,0),pass(5,Infinity)]){
    records[last(4)]=bad
    assert.equal(lab.useReceipt(4),null)
    assert.equal(lab.passedAt(4),0)
  }
  records[last(4)]=pass(5,2000)
  assert.equal(lab.passedAt(4),2000)
  assert.equal(lab.served(),5)
  assert.equal(setup(true,{records}).lab.served(),2)
  assert.equal(setup(false,{records}).lab.served(),5)
})

test('У тестеров старый отчёт на этом устройстве не даёт ни урок, ни результат Lab',()=>{
  const records={[last(3)]:pass(6),[earned(4)]:pass(5)}
  for(const free of [false,true]){
    const {lab,render,reads}=setup(free,{pilot:true,records})
    assert.equal(lab.pilot,true)
    assert.equal(lab.limited,free)
    for(const id of [3,4]){
      assert.equal(lab.useReceipt(id),null)
      assert.equal(lab.credited(id),false)
      assert.equal(lab.passedAt(id),0)
      const card=render(lab.Practice,{id})
      assert.doesNotMatch(JSON.stringify(card),/Повтори этот пункт|Зачёт сдан|Пройдено ранее/)
      const target=free?'/#/order?next=/lesson/'+id+'%3Flab%3D1':'#/profile'
      assert.ok(JSON.stringify(card).includes('"href":'+JSON.stringify(target)))
    }
    assert.equal(lab.served(),0)
    assert.deepEqual(reads,[])
  }
})

test('Ограничения дисковых работ видны до первой команды, у зачёта нет разбора ответа',()=>{
  const ox=readLessons(editCourse(file('school/platform.html'),materials))
  const {lab,render}=setup(false,{pilot:true,ox})
  for(const task of work.filter(t=>t.no>=35&&t.no<=42)){
    const card=JSON.stringify(render(lab.Practice,{id:task.id}))
    const limit=card.indexOf('снимок выключенной учебной ВМ ')
    assert.ok(limit>0&&limit<card.indexOf('"details"'),'№'+task.no)
    if(task.conditions){
      assert.ok(limit<card.indexOf(task.conditions[0]),'№'+task.no)
      for(const line of task.guide?.steps||[])assert.ok(!card.includes(line))
      assert.doesNotMatch(card,/sudo bash|sudo mount/)
    }
    if(task.no===42)assert.match(card,/setup\.sh/)
    assert.equal(card.match(/"details"/g)?.length,1)
  }
})

test('№17 и 23 · важная оговорка до раскрытия примеров и входных данных',()=>{
  const ox=readLessons(editCourse(file('school/platform.html'),materials))
  const {lab,render}=setup(false,{pilot:true,ox})
  for(const [id,warning] of [[17,'сохрани прежние журналы'],[37,'разреши SSH до включения UFW']]){
    const card=JSON.stringify(render(lab.Practice,{id}))
    assert.equal(card.split(warning).length,2)
    assert.ok(card.indexOf(warning)<card.indexOf('"details"'))
  }
})
