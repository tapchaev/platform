import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter03} from '../school/workshops/03.mjs'
import {chapter04} from '../school/workshops/04.mjs'
import {chapter05} from '../school/workshops/05.mjs'
import {workRun,workExample,workState} from '../school/workshops/engine.mjs'

const models={...chapter03(),...chapter04(),...chapter05()}
const run=(id,n,line,state=workState(models[id],n-1))=>workRun(models[id],n-1,state,line??models[id].steps[n-1].cmd)

test('№8 · переход в другой сеанс и выход завершают ввод текущей оболочки',()=>{
  for(const n of [5,10]){
    const fromStudent=run(28,n,'exit')
    assert.equal(fromStudent.state.login,'student')
    const nested=run(28,n,'sudo -iu photoadmin && sudo whoami',fromStudent.state)
    assert.equal(nested.passed,false)
    assert.equal(nested.state.login,'photoadmin')
    assert.doesNotMatch(nested.out,/root|sudoers/)
    assert.ok(run(28,n,'sudo whoami',nested.state).passed)
  }
  for(const cmd of ['exit','logout'])assert.equal(run(28,6,cmd+' && whoami').out,'logout')
})

test('№14 · запуск монитора и выход из него требуют отдельных действий',()=>{
  const opened=run(27,9,'htop && q')
  assert.ok(opened.state.monitor&&opened.passed)
  assert.ok(run(27,10,'q',opened.state).passed)
})

test('№11 · проверка подсказки не сообщает об успешной записи до её выполнения',()=>{
  const {state}=run(31,5,'sudo chmod g+w /srv/team/cart.js')
  const help=workExample(models[31],4,state)
  assert.equal(state.edited,false)
  assert.doesNotMatch(help.recovery,/добавлена/)
  assert.match(help.recovery,/право записи/)
})

test('№12 · даже владелец не всегда может прочитать и записать свой файл',()=>{
  for(const name of ['code/app.py','design/mockup.psd','code/main.py','design/review.txt']){
    const {state}=run(43,15,'sudo chmod 000 '+name)
    const blocked=run(43,15,null,state)
    assert.equal(blocked.passed,false,name)
    assert.ok(blocked.advice.includes(name))
    const fixed=run(43,15,'sudo chmod u+rw '+name,blocked.state)
    assert.ok(run(43,15,null,fixed.state).passed)
  }
})

test('№12 · одна роль читает снимок и получает отказ на черновик, проверяются оба состояния',()=>{
  const check=(name,user='nobody')=>'sudo -u '+user+' test -r '+name
  assert.ok(models[43].steps.length>=17)
  const publicFile=check('shared/cover.jpg'),privateFile=check('design/draft.txt')
  const photo=run(43,16,publicFile)
  assert.ok(photo.passed&&!photo.bad)
  assert.match(photo.out,/0/)
  const draft=run(43,17,privateFile)
  assert.ok(draft.passed&&draft.bad)
  assert.match(draft.out,/1/)
  assert.match(run(43,17,check('design/mockup.psd')).advice,/сравнить два файла/)
  assert.match(run(43,17,check('design/draft.txt/')).advice,/слеш/)
  assert.ok(!run(43,17,check('design/draft.txt','intern_max')).passed)
  for(const cmd of ['sudo chmod 644 design/draft.txt','sudo chmod 000 shared/cover.jpg','sudo chmod 400 code/app.py','sudo chmod 700 shared']){
    const changed=run(43,17,cmd)
    assert.ok(!run(43,17,privateFile,changed.state).passed,cmd)
  }
})

test('№14 · область разрешённого удаления определена до применения маски',()=>{
  const done=run(27,14,"sudo apt purge 'exim4*'")
  assert.ok(done.passed)
  assert.match(models[27].steps[13].text,/все три|все совпадения/)
  assert.match(models[27].steps[13].text,/маск/i)
  assert.equal(done.state.pkgs.nginx,'ii')
})

test('№17 · имя архива идёт сразу за f, вторая f не является флагом',()=>{
  for(const [n,cmd] of [[10,'sudo tar -czff archived_logs.tar.gz old_logs/'],[11,'sudo tar -tzff archived_logs.tar.gz']])for(const bad of [cmd,cmd.replace('tar -','tar ')]){
    const before=workState(models[17],n-1)
    const result=run(17,n,bad,before)
    assert.ok(!result.passed)
    assert.match(result.advice,/имя архива/)
    assert.deepEqual(result.state,before)
    assert.ok(run(17,n,null,before).passed)
  }
})

test('№18 · первые строки сами по себе не отвечают на вопросы про все коды ошибок',()=>{
  for(const [n,cmd] of [[2,'head -n 2 ~/project/shop.log'],[3,'head -n 3 ~/project/shop.log | tail -n 2']]){
    const row=run(24,n,cmd)
    assert.ok(!row.passed&&row.out,cmd)
    const wrong=run(24,n,cmd+' | grep GET')
    assert.ok(!wrong.passed&&wrong.out)
    assert.match(wrong.advice,/всему журналу/)
    assert.ok(run(24,n,null).passed)
  }
})

test('№19 · mkdir без -p сообщает о существующей папке и прерывает цепочку',()=>{
  const start=run(42,2,'mkdir data/archive')
  const retry=run(42,2,'mkdir data/archive && mkdir data/processed',start.state)
  assert.equal(retry.passed,false)
  assert.ok(retry.bad)
  assert.match(retry.out,/File exists/)
  assert.deepEqual(retry.state.folders,['archive'])
  assert.ok(run(42,2,'mkdir -p data/archive && mkdir data/processed',retry.state).passed)
  const more=run(42,2,'mkdir data/archive data/processed',start.state)
  assert.ok(more.bad)
  assert.deepEqual(more.state.folders,['archive','processed'])
})
