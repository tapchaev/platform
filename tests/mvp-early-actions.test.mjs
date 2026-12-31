import test from 'node:test'
import assert from 'node:assert/strict'
import {chapter02} from '../school/workshops/02.mjs'
import {chapter03} from '../school/workshops/03.mjs'
import {chapter04} from '../school/workshops/04.mjs'
import {chapter05} from '../school/workshops/05.mjs'
import {workRun,workState} from '../school/workshops/engine.mjs'

const {11:hidden,35:links,36:search}=chapter02(),{28:access,41:hr}=chapter03()
const {20:nginx}=chapter04(),{17:logs}=chapter05()
function run(model,n,cmd,state=workState(model,n-1)){
  return workRun(model,n-1,state,cmd??model.steps[n-1].cmd)
}

test('№5 · подробный и короткий запросы отсутствующего снимка дают тот же результат',()=>{
  for(const flag of ['','-l ','-la ']){
    const r=run(hidden,5,'ls '+flag+'images/cover.jpg')
    assert.ok(r.passed,flag)
    assert.match(r.out,/No such file/)
  }
  assert.ok(!run(hidden,5,'ls -l images/other.jpg').passed)
})

test('№6 · если два имени уже созданы, их можно подтвердить по inode после возврата',()=>{
  const early=run(links,7,'ln demo/shoot.conf demo/current.conf')
  assert.ok(!early.passed&&early.state.alias)
  const checked=run(links,7,null,early.state)
  assert.ok(checked.passed)
  const resume=structuredClone(checked.state)
  const retry=run(links,8,null,resume)
  assert.ok(!retry.passed&&retry.bad)
  assert.match(retry.advice,/ls -li demo/)
  assert.ok(!run(links,8,'ls -li demo').passed)
  const match=run(links,8,'ls -il ./demo/',resume)
  assert.ok(match.passed)
  assert.match(match.out,/318 .*current.conf\n318 .*shoot.conf/)
  assert.ok(run(links,9,null,match.state).passed)
})

test('№6 · рабочая ссылка на обложку раньше срока подтверждается проверкой цели',()=>{
  const early=run(links,5,'ln -s ../autumn/cover.jpg images/')
  assert.equal(early.passed,false)
  const original=run(links,5,null,early.state)
  assert.ok(original.passed)
  const repeat=run(links,6,null,original.state)
  assert.match(repeat.advice,/readlink/)
  assert.ok(run(links,6,'readlink images/cover.jpg',original.state).passed)
  const typo=run(links,6,'ln -s ../autumn/cvoer.jpg images/cover.jpg')
  assert.ok(!run(links,6,'readlink images/cover.jpg',typo.state).passed)
  assert.ok(!run(links,6,'ls -l images',typo.state).passed)
})

test('№6 · после ранней ссылки на программу повторная проверка не требует удалить её',()=>{
  const early=run(links,17,'ln -s light.sh demo/view')
  assert.ok(!early.passed)
  const mode=run(links,17,null,early.state)
  assert.ok(mode.passed)
  assert.match(run(links,18,null,mode.state).advice,/readlink/)
  assert.ok(!run(links,18,'readlink demo/view').passed)
  const proof=run(links,18,'readlink ./demo/view',mode.state)
  assert.ok(proof.passed)
  assert.equal(proof.out,'light.sh')
  assert.ok(run(links,19,null,proof.state).passed)
})

test('№7 · подготовка картинки до обновления индекса не лишает ученика исходной точки',()=>{
  const attempt=run(search,9,'make-cover autumn/cover.jpg images/cover_web.jpg')
  assert.ok(!attempt.passed&&attempt.bad&&!attempt.state.small)
  assert.match(attempt.advice,/индекс/)
  const fresh=run(search,9,null,attempt.state)
  assert.ok(fresh.passed)
  assert.match(run(search,9,null,{...attempt.state,small:true}).advice,/Восстановить по примеру/)
  assert.ok(run(search,12,null).passed)
})

test('№9 · пояснение можно дописать перед сверкой отчёта, но чтение остаётся обязательным',()=>{
  const ready=run(hr,15,hr.steps[15].cmd)
  assert.ok(!ready.passed&&ready.state.report.length===6)
  assert.match(ready.advice,/прочитай|проверь файл/i)
  const verified=run(hr,15,'cat ./hr_report.txt',structuredClone(ready.state))
  assert.ok(verified.passed)
  assert.equal(verified.next,hr.steps.length)
  assert.match(verified.out,/Пароль Руслана заблокирован$/)
  const invalid=structuredClone(ready.state)
  invalid.report[0]=invalid.report[1]
  assert.ok(!run(hr,15,'cat hr_report.txt',invalid).passed)
  const normal=run(hr,15,'cat hr_report.txt')
  assert.ok(normal.passed)
  assert.equal(normal.next??15,15)
  assert.ok(run(hr,16,null,normal.state).passed)
})

// A later typo must not undo the command that actually ran or earn credit by itself.
function interrupted(model,n){
  const res=run(model,n,model.steps[n-1].cmd+' && typo')
  assert.ok(!res.passed&&res.bad)
  return structuredClone(res.state)
}

test('№5 · после обрыва проверяем созданный логин и текущую учётку, не создавая вторую',()=>{
  const created=interrupted(hidden,14)
  assert.ok(!run(hidden,14,'id stylist').passed)
  assert.match(run(hidden,14,null,created).advice,/id stylist/)
  assert.ok(run(hidden,14,'id stylist',created).passed)
  const inside=interrupted(hidden,15)
  assert.ok(!run(hidden,15,'whoami').passed)
  assert.match(run(hidden,15,null,inside).advice,/whoami/)
  assert.ok(run(hidden,15,'whoami',inside).passed)
})

test('№6 · удаление и повторное создание ссылки подтверждаются по состоянию конкретного имени',()=>{
  const removed=interrupted(links,4)
  assert.ok(!run(links,4,'ls -l images').passed)
  assert.match(run(links,4,null,removed).advice,/ls -l images/)
  assert.ok(run(links,4,'ls -l images',removed).passed)
  const deleted=interrupted(links,11)
  assert.ok(!run(links,11,'ls -li demo').passed)
  assert.match(run(links,11,null,deleted).advice,/ls -li demo/)
  assert.ok(run(links,11,'ls -li demo',deleted).passed)
  const linked=interrupted(links,14)
  assert.match(run(links,14,null,linked).advice,/file demo\/preview.conf/)
  assert.ok(run(links,14,'file demo/preview.conf',linked).passed)
})

test('№8 · повторный exit из student не закрывает исходный сеанс, whoami подтверждает возврат',()=>{
  for(const n of [6,12]){
    // A prior release saved the exit as an unfinished step after a chained
    // typo. New sessions stop at exit and never execute that trailing command.
    const exited=run(access,n,'exit && typo')
    assert.ok(exited.passed&&!exited.bad)
    assert.equal(exited.out,'logout')
    const back=structuredClone(exited.state)
    assert.ok(!run(access,n,'whoami').passed)
    assert.match(run(access,n,null,back).advice,/whoami/)
    assert.ok(run(access,n,'whoami',back).passed)
  }
})

test('№16 · после сбоя продолжение требует увидеть единственную уже созданную ссылку',()=>{
  const attached=interrupted(nginx,17),show='ls -l /etc/nginx/sites-enabled/'
  assert.ok(!run(nginx,17,show).passed)
  assert.match(run(nginx,17,null,attached).advice,/ls -l/)
  const confirmed=run(nginx,17,show,attached)
  assert.ok(confirmed.passed&&!confirmed.state.tested)
  assert.match(confirmed.out,/fitting.conf -> /)
  assert.ok(!run(nginx,18,'sudo systemctl reload nginx',confirmed.state).passed)
  assert.ok(run(nginx,18,null,confirmed.state).passed)
})

test('№17 · повтор mv и rm после обрыва даёт проверку уже выполненного действия',()=>{
  const moved=interrupted(logs,9)
  assert.match(run(logs,9,null,moved).advice,/ls old_logs/)
  assert.ok(run(logs,9,'ls old_logs',moved).passed)
  const removed=interrupted(logs,12)
  assert.match(run(logs,12,null,removed).advice,/уже.*ls/)
  assert.ok(run(logs,12,'ls',removed).passed)
  assert.ok(!run(logs,12,'ls').passed)
})

test('№6 · если починить или удалить ссылку раньше опыта, тренажёр объясняет возврат',()=>{
  const good='ln -sf ../autumn/cover.jpg images/cover.jpg'
  for(const n of [1,2,3]){
    const fixed=run(links,n,good)
    assert.ok(!fixed.passed)
    assert.match(fixed.advice,/Вернуть шаг к началу/)
    if(n===2)assert.ok(!run(links,n,'ls -l images',fixed.state).passed)
  }
  for(const n of [2,3]){
    const removed=run(links,n,'rm images/cover.jpg')
    assert.ok(!removed.passed)
    assert.match(removed.advice,/Вернуть шаг к началу/)
  }
  const advanced=run(links,5,good)
  assert.ok(!advanced.passed)
  assert.doesNotMatch(advanced.advice,/началу/)
  assert.match(advanced.advice,/autumn/)
})

test('№6 · преждевременное удаление или восстановление имени объясняет, что ещё надо увидеть',()=>{
  const early=run(links,10,'rm demo/shoot.conf')
  assert.ok(!early.passed)
  assert.match(early.advice,/Вернуть шаг к началу/)
  const before=run(links,12,'ln demo/current.conf demo/shoot.conf')
  assert.ok(!before.passed)
  assert.match(before.advice,/Вернуть шаг к началу/)
})

test('№6 · подмена цели другой опечаткой не выдаётся за исходную причину сбоя',()=>{
  for(const [n,probe] of [[2,'ls -l images'],[3,'file images/cover.jpg']]){
    const typo=run(links,n,'ln -sf ../autumn/cvoer.jpg images/cover.jpg')
    const result=run(links,n,probe,typo.state)
    assert.ok(!result.passed)
    assert.match(result.advice,/Вернуть шаг к началу/)
    assert.doesNotMatch(result.advice,/открывается/)
  }
})
