// Browser source in a Node VM. Learner input only reaches the two JS models.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {freeRecall} from '../school/free-recall.mjs'
import {first} from '../school/recall-first.mjs'
import {familiar} from '../school/recall-more.mjs'
import {changes,createChecker,terminalReply,matchesPractice,practiceResponse} from '../school/recall.mjs'

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const source=freeRecall(file),steps=file('school/recall-steps.js')
const graded={...changes,...familiar},check=createChecker(changes)
const plain=v=>JSON.parse(JSON.stringify(v))
function memory(values={}){
  return {values,getItem:k=>values[k]??null,setItem:(k,v)=>values[k]=v}
}
function preview(sessionStorage=memory()){
  return runInNewContext([file('school/recall-ui.js'),source,
    'const recallUI=createRecallUI(P,recallTasks,recallFirst)',
    ';({recallTasks,terminalReply,recallChecker,checkRecall,practiceResponse,matchesPractice,freshCredit,recallFirst,recallUI})'
  ].join('\n'),{sessionStorage,P:{}})
}
function full(sessionStorage=memory()){
  return runInNewContext(steps+'\n;recallFirst',
    {sessionStorage,RECALL_FIRST:first,recallChecker:createChecker,checkRecall:check,recallTasks:graded})
}

test('Блок вставляется между интерфейсами целиком. Сдвиг границ исходника останавливает отбор',()=>{
  const runtime=file('school/recall-ui.js')+source+'const recallUI=createRecallUI(P,recallTasks,recallFirst)'
  assert.equal(runInNewContext(runtime+'\n;typeof recallUI.Prompt',{P:{}}),'function')
  const replaceSteps=text=>path=>path==='school/recall-steps.js'?text:file(path)
  const end='    output(id,text){'
  assert.throws(()=>freeRecall(replaceSteps(steps.replace(end,''))),/recall-steps/)
  assert.throws(()=>freeRecall(replaceSteps(steps+'\n'+end)),/recall-steps/)
  assert.throws(()=>freeRecall(replaceSteps(steps.replace('RECALL_FIRST','{}'))),/recall-steps/)
  assert.equal(freeRecall(replaceSteps(steps.replace(end,end+'throw Error("PRIVATE_OUTPUT")'))),source)
})

test('Бесплатный JS содержит по два задания только для №3 и №4, без подсказок из закрытых проверок',()=>{
  const {recallTasks,recallFirst,recallUI,freshCredit}=preview()
  assert.deepEqual(plain(recallTasks),{3:changes[3],4:changes[4]})
  assert.deepEqual(plain(recallFirst.tasks),{3:first[3],4:first[4]})
  assert.equal(typeof recallUI.Prompt,'function')
  assert.equal(typeof recallUI.Feedback,'function')
  assert.equal(freshCredit.size,0)
  // Check keys too. The alternate answers are stored as keys in "other".
  const strings=data=>{
    const values=new Set()
    JSON.stringify(data,(k,v)=>{
      for(const text of [k,v])if(typeof text==='string'&&text.length>=8)values.add(text)
      return v
    })
    return values
  }
  // Public paths such as "ls -la ~/daymayr_project/assets" can begin with
  // an unrelated short command. Compare data exactly and scan the code apart.
  const publicData=[recallTasks,recallFirst.tasks]
  const handlers=publicData.reduce((js,data)=>js.replace(JSON.stringify(data).replaceAll('<','\\u003c'),''),source)
  const allowed=strings(publicData)
  const paid=Object.keys(graded).filter(id=>Number(id)>4).flatMap(id=>[first[id],graded[id]])
  assert.equal(paid.length,90)
  for(const text of strings(paid)){
    if(allowed.has(text))continue
    const encoded=JSON.stringify(text).slice(1,-1).replaceAll('<','\\u003c')
    assert.ok(!source.includes('"'+encoded+'"')&&!handlers.includes(text)&&!handlers.includes(encoded),text)
  }
  // These only appear inside the full implementations, outside the question bank.
  assert.doesNotMatch(source,/d\.ivanov|kassa-02|\.env_vars|winter\/coat|\.schedule|\.reverse|vdc1|mdstat|photos sudo|libphoto|video_converter|git\.office|nginx\.conf|zabbix_get|Проверь ключ|таблиц[ау] root|отпечатк|<\/script/i)
})

test('№4 · до перемещения снимка объясняется, почему копии недостаточно',()=>{
  const {recallFirst:s,checkRecall}=preview(),reference=full()
  for(const line of ['cp photo3.gif images/', 'cp ./photo3.gif ./images/', 'cp "photo3.gif" images/']){
    const result=s.run(4,line)
    assert.deepEqual(plain(result),plain(reference.run(4,line)))
    assert.equal(result.ok,false)
    assert.match(result.error,/исходный файл.*переместить.*не изменились/)
    assert.doesNotMatch(result.error,/\bmv\b/)
    assert.ok(s.open(4))
  }
  assert.ok(s.run(4,'mv photo3.gif images/').ok)
  assert.doesNotMatch(checkRecall(4,'cp photo3.gif images/').error,/переместить/)
})

test('Закрытые номера не дают ответа и не меняют сохранённое состояние полного курса',()=>{
  const key='cyborg.recall.first',store=memory({[key]:'[10,22,35]',[key+'.link']:'old'})
  const {recallFirst:s,checkRecall,matchesPractice,practiceResponse}=preview(store)
  for(const [id,t] of Object.entries(graded).map(([id,t])=>[Number(id),t])){
    if(id===3||id===4)continue
    assert.equal(s.open(id),false)
    assert.equal(s.current(id),undefined)
    assert.deepEqual(plain(s.proof(id)),[])
    assert.equal(checkRecall(id,t.command),null)
    assert.equal(matchesPractice(id,t.command,t.command),false)
    assert.equal(practiceResponse(id,t.command,t.command,t.output),null)
    assert.ok(!s.run(id,first[id].command)?.ok)
    s.reset(id)
  }
  assert.ok(s.run(4,first[4].command).ok)
  assert.deepEqual(JSON.parse(store.values[key]),[10,22,35,4])
  s.reset(4)
  assert.equal(store.values[key+'.link'],'old')
  assert.deepEqual(JSON.parse(store.values[key]),[10,22,35])
  assert.ok(!full(store).open(35))
})

for(const id of [3,4])test('№'+id+' · примеры, варианты, вывод и ошибки совпадают с полной версией',()=>{
  const free=preview(),reference=full(),s=free.recallFirst
  assert.equal(s.mark,reference.mark)
  assert.deepEqual(plain(s.proof(id)),plain(reference.proof(id)))
  const variants=t=>[t.command,...t.also||[],...Object.keys(t.other||{})]
  const other=['','неверно','ls','pwd','whoami','sudo whoami','id -un','hostname','uname -n','top','Whoami','мимо',
    'bad-name','???','$ ls','ls "assets','ls\nls','ls .','ls -R ..','ls -R ""','ls -R . extra','ls -r','ls -R | cat',
    'mkdir fonts','mkdir assets/font','mkdir ./~/assets/fonts','cd assets & & mkdir fonts','cd assets && mkdir fonts && pwd',
    'cp photo3.gif images/','mv photo2.png images/','mv photo3.gif image','mv ./photo3.gif ./images/',
    'mv /home/student/project_catalog/photo3.gif ~/project_catalog/images/','sudo mkfs.ext4 /dev/vda1']
  const paths=id===3?['assets','~/daymayr_project']:['images','~/project_catalog']
  const walk=['ls -R','ls -1R','ls --recursive ./','ls . -R','ls -R ./'+paths[0]+'/',
    'ls -CR1 '+paths[1],'ls '+paths[1]+' --recursive','ls -1R '+paths[1]+'/'+paths[0],'ls -R '+paths[1]+'/'+paths[0]+'/']
  for(const line of [...variants(first[id]),...variants(changes[id]),...other,...walk,
    ...[first[id].command,changes[id].command].flatMap(cmd=>[' && pwd','\nls',' | cat',' ; true','\0'].map(x=>cmd+x))]){
    s.reset(id);reference.reset(id)
    assert.deepEqual(plain(s.run(id,line)),plain(reference.run(id,line)),line)
    assert.equal(s.open(id),reference.open(id),line)
    assert.deepEqual(plain(free.checkRecall(id,line)),check(id,line),line)
    assert.equal(free.terminalReply(id,line,changes[id]),terminalReply(id,line,changes[id]),line)
    const {command,output}=changes[id]
    assert.equal(free.matchesPractice(id,line,command),matchesPractice(id,line,command),line)
    assert.equal(free.practiceResponse(id,line,command,output),practiceResponse(id,line,command,output),line)
    assert.equal(s.output(id,output),reference.output(id,output))
  }
})

test('№3 · возврат в assets после обновления, подсказки, сброс и независимый прогресс №4',()=>{
  const store=memory(),other=memory()
  for(const line of ['ls assets','cd ./assets/','pwd','mkdir assets/fonts','cd ..','cd assets','sudo mkdir fonts',
    'cd assets','ls -R','mkdir --parents ./fonts/']){
    const s=preview(store).recallFirst,ref=full(other)
    assert.deepEqual(plain(s.run(3,line)),plain(ref.run(3,line)),line)
    assert.deepEqual(plain(s.current(3)),plain(ref.current(3)))
    assert.equal(s.prompt(3),ref.prompt(3))
    assert.equal(s.open(3),ref.open(3))
    assert.equal(s.prompt(4),'$')
    assert.deepEqual(store.values,other.values)
  }
  const again=preview(store).recallFirst
  assert.ok(!again.open(3)&&again.open(4))
  assert.ok(again.run(4,'mv photo3.gif images/photo3.gif').ok)
  again.reset(3)
  const last=preview(store).recallFirst
  assert.ok(last.open(3)&&!last.open(4))
  assert.equal(last.prompt(3),'~/daymayr_project')
  assert.ok(last.run(3,'cd assets&&mkdir fonts').ok)
})

test('При недоступной или испорченной памяти вкладки остаются доступны оба задания',()=>{
  const blocked=()=>{throw Error('disabled')}
  const key='cyborg.recall.first'
  for(const store of [{getItem:blocked,setItem:blocked},memory({[key]:'broken'}),
    memory({[key]:'["03","04",null,true]'}),memory({[key]:'"34"'})]){
    const {recallFirst:s,checkRecall}=preview(store)
    assert.ok(s.open(3)&&s.open(4))
    assert.ok(s.run(3,'cd "assets"').ok)
    assert.match(s.run(3,'sudo mkdir fonts').error,/без .*sudo/)
    assert.ok(s.run(3,'mkdir fonts').ok)
    assert.ok(!s.open(3)&&checkRecall(3,'ls ./assets/').ok)
    assert.ok(s.run(4,'mv photo3.gif images/').ok)
    assert.ok(!s.open(4)&&checkRecall(4,'ls -l images').ok)
  }
  const saved=preview(memory({[key]:'["3",4]'})).recallFirst
  assert.ok(!saved.open(3)&&!saved.open(4))
})
