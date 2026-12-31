import test from 'node:test'
import assert from 'node:assert/strict'
import {workshops} from '../school/workshops/index.mjs'
import {workEnter,workRun,workExample,workState} from '../school/workshops/engine.mjs'

const models=Object.assign({},...[12,13,14,15].map(n=>workshops[n]()))
const start=(id,n)=>workState(models[id],n-1)
const step=(id,n)=>models[id].steps[n-1]
const run=(id,n,line,state=start(id,n))=>workRun(models[id],n-1,state,line??step(id,n).cmd)
const hint=(id,n,state)=>workExample(models[id],n-1,state)

test('№43 · после отказа SSH сначала нужно увидеть отпечатки снова',()=>{
  const no=run(16,11,'no')
  assert.ok(no.state.declined&&!no.passed)
  const next=hint(16,11,no.state)
  assert.equal(next.cmd,'ssh student@10.10.10.2')
  const again=run(16,11,next.cmd,no.state)
  assert.ok(!again.passed&&again.state.challenge)
  assert.match(again.out,/ED25519/)
  assert.equal(hint(16,11,again.state).cmd,'yes')
  assert.ok(run(16,11,'yes',again.state).passed)
})

test('№43 · заново упаковать блог можно после изучения неполной копии',()=>{
  const pack=step(16,19).cmd.split(' && ')[0],list=step(16,18).cmd
  for(const line of [pack,pack+' && '+list]){
    const early=run(16,18,line)
    assert.ok(!early.passed&&early.bad)
    assert.match(early.advice,/архив|копи/)
    const show=run(16,18,list,early.state)
    assert.ok(show.passed)
    assert.match(show.out,/index\.html/)
    assert.doesNotMatch(show.out,/contact\.html/)
    assert.ok(!run(16,19,list,show.state).passed)
    const repaired=run(16,19,undefined,show.state)
    assert.ok(repaired.passed)
    assert.match(repaired.out,/contact\.html/)
  }
})

test('№44 · пример учитывает выбранные порты, направление звонка и занятую линию',()=>{
  let state=start(8,13)
  for(let n=13;n<=25;n++){
    const mistake={17:'102|101|Ответить',21:'101|103|Ответить',24:'101|102|Ответить'}[n]
    if(mistake){
      const wrong=run(8,n,mistake,state)
      assert.ok(!wrong.passed&&wrong.state.call)
      const sample=hint(8,n,wrong.state)
      assert.equal(sample.cmd,mistake.replace('Ответить','Отбой'))
      assert.match(sample.text,/отбой/i)
      const free=run(8,n,sample.cmd,wrong.state)
      assert.ok(!free.passed&&!free.state.call)
      state=free.state
    }
    const sample=hint(8,n,state)
    if([15,20,23].includes(n))assert.match(sample.cmd,/\|5091$/)
    const r=run(8,n,n===13?'101|127.0.0.1:5070|5092':sample.cmd,state)
    assert.ok(r.passed,n+' '+r.advice)
    state=workEnter(models[8],n,r.state)
  }
})

test('№45 · дата и время сохраняются, а действия и сравнение остаются за учеником',()=>{
  const s=start(9,22),values=step(9,22).values(s)
  assert.deepEqual(values,['пн','20:00','',''])
  assert.ok(!run(9,22,values.join('|'),s).passed)
  const repeat=run(9,22,undefined,s)
  assert.ok(repeat.passed)
  const readout=JSON.stringify(models[9].panels(repeat.state))
  assert.match(readout,/пн 20:00 · IVR/)
  assert.match(readout,/пн 20:00 · Объявление → почта 201/)
  assert.ok(!run(9,22,'пн|19:59|нет|нет',s).passed)
})

test('№46 · срок подтвердили продажи, публикацию разрешает директор',()=>{
  assert.match(step(30,11).text,/Продажи подтвердили директору срок/)
  const send=text=>run(30,13,'manager@daymayr.test|director@daymayr.test|Витрина готова|'+text).passed
  for(const q of ['Разрешаете публикацию витрины?','Можно ли опубликовать витрину?','Разрешите публикацию витрины?'])assert.ok(send(q),q)
  for(const text of ['Публикация витрины разрешена.','Разрешаете публикацию витрины.','Запрещаете публикацию витрины?'])assert.ok(!send(text),text)
})

test('№47–48 · пробел отделяет целый оператор от целого числа',()=>{
  for(const [id,n,ok,no] of [
    [14,22,['<20','< 20'],['<2 0','<=20']],
    [15,4,['>100','> 100','>= 101'],['>1 00','> =101','>=10 1']],
    [15,18,['>50','> 50','>= 51'],['>5 0','> =51','>=5 1']]
  ]){
    const fields=step(id,n).cmd.split('|')
    for(const text of [...ok,...no]){
      fields[1]=text
      assert.equal(run(id,n,fields.join('|')).passed,ok.includes(text),text)
    }
  }
})

test('№48–49 · длинные литералы можно вставить по частям, не решая всё одной кнопкой',()=>{
  for(const [id,n] of [[15,13],[49,5],[49,14]]){
    const t=step(id,n)
    assert.ok(t.insertions?.length>=2)
    for(const [label,literal] of t.insertions){
      assert.ok(label&&literal&&t.cmd.includes(literal))
      assert.ok(!run(id,n,literal).passed)
    }
    assert.ok(!run(id,n,t.insertions.map(([,text])=>text).join(' ')).passed)
  }
})

test('№49 · после запуска служб требуется отдельная проверка адреса и порта',()=>{
  const [enable,check]=step(49,3).cmd.split(' && ')
  assert.ok(step(49,3).oneAtATime)
  const enabled=run(49,3,enable)
  assert.ok(!enabled.passed&&!enabled.bad)
  const sample=hint(49,3,enabled.state)
  assert.equal(sample.cmd,check)
  assert.match(sample.text,/3306/)
  assert.ok(run(49,3,check,enabled.state).passed)
})

test('пустое поле настроек не выдаёт ошибку синтаксиса оболочки',()=>{
  let checked=0
  for(const l of Object.values(workshops).flatMap(f=>Object.values(f()))){
    for(const [i,t] of l.steps.entries()){
      if(t.form?.length!==1)continue
      const state=workState(l,i),r=workRun(l,i,state,' ')
      assert.ok(!r.passed&&r.bad,t.name)
      assert.equal(r.field,t.form[0][0],t.name)
      assert.doesNotMatch(r.advice,/&&/)
      assert.match(r.advice,/поле/i)
      assert.deepEqual(r.state,state,t.name)
      checked++
    }
  }
  assert.ok(checked>=9)
})

test('№42–49 · раннее исправление не уничтожает следы исходной неисправности',()=>{
  for(const [id,n,fix,property,out] of [
    [39,19,20,'active',/inactive/],
    [8,1,2,'installed',/not be found/],
    [9,6,7,'local',/UTC/],
    [30,1,'sudo systemctl start stalwart && systemctl is-active stalwart','live',/inactive/],
    [15,8,10,'readable',/Permission denied/],
    [15,9,'sudo chmod g+r /var/log/video_converter_errors.log','readable',/rw-------/],
    [49,21,23,'hosts',/resolve/]
  ]){
    const state=start(id,n),action=typeof fix==='string'?fix:step(id,fix).cmd
    for(const line of new Set([action,action+' && '+step(id,n).cmd])){
      const early=run(id,n,line,state)
      assert.ok(!early.passed&&early.bad,id+'.'+n+' '+line)
      assert.match(early.advice,/сначала|до |перед/i)
      assert.equal(early.state[property],state[property])
      const inspect=run(id,n,null,early.state)
      assert.ok(inspect.passed,inspect.advice)
      assert.match(inspect.out,out)
    }
  }
})

test('№46 · директор разрешает публикацию витрины, различаем вопрос и решение',()=>{
  const send=body=>run(30,14,'director|'+body+' в пятницу в 10:00.').passed
  for(const text of ['Разрешаю публикацию витрины','Разрешаю публиковать витрину','Разрешаю публикацию'])assert.ok(send(text),text)
  for(const text of ['Разрешаю публикацию витрину','Разрешаю публиковать витрины','Не разрешаю публикацию витрины'])assert.ok(!send(text),text)
})

test('диагностику нельзя обойти, если применить будущую правку на более раннем шаге',()=>{
  for(const [id,n,fix,key] of [[9,6,7,'local'],[15,9,10,'readable'],[49,21,23,'hosts']]){
    const change=step(id,fix).cmd.split(' && ')[0]
    for(let k=1;k<=n;k++){
      if(step(id,k).form)continue
      const state=start(id,k)
      const early=run(id,k,change,state)
      assert.equal(early.state[key],state[key],id+' · '+k+' — '+change)
      assert.ok(!early.passed)
    }
    assert.ok(run(id,fix).passed)
  }
})

test('№49 · после последнего визита без доверия нужны новый GET, SQL и свежий журнал',()=>{
  const [verify,count]=step(49,33).cmd.split(' && ')
  const logs=step(49,34).cmd.replace('-n 2','-n 8')
  for(const n of [32,34,35]){
    let state=start(49,n)
    for(const cmd of ['curl -4ksS https://daymayr.test/',count,logs]){
      const r=run(49,n,cmd,state)
      assert.ok(!r.passed,n+' '+cmd)
      state=r.state
    }
    const guide=hint(49,n,state)
    assert.equal(guide.cmd?.split(' && ')[0],verify,n+' '+guide.recovery)
    assert.ok(guide.oneAtATime)
    const next=run(49,n,verify,state)
    assert.ok(!next.passed)
    assert.equal(hint(49,n,next.state).cmd?.split(' && ')[0],count)
    const pass=run(49,n,guide.cmd,state)
    assert.ok(pass.passed,n+' '+pass.advice)
    assert.ok(pass.state.certChecked&&pass.state.lastSQL===pass.state.visits)
  }
})

test('№49 · ещё один запрос в журнале не требует заново добавлять визит',()=>{
  const first=run(49,34,'curl -I http://daymayr.test/index.php')
  assert.ok(!first.passed)
  const tip=hint(49,34,first.state)
  assert.match(tip.cmd,/^sudo tail -n /)
  assert.ok(run(49,34,tip.cmd,first.state).passed)
})
