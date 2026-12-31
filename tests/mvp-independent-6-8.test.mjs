// Новые действия выполняются только функциями модели урока.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workState,workExample} from '../school/workshops/engine.mjs'

const ids=chapters.flatMap(c=>c.ids)
const models={...workshops[6](),...workshops[7](),...workshops[8]()}
const lesson=no=>models[ids[no-1]]
const at=(no,n)=>workState(lesson(no),n-1)
const step=(no,n)=>lesson(no).steps[n-1]
const run=(no,n,line,s=at(no,n))=>workRun(lesson(no),n-1,s,line??step(no,n).cmd)
const resume=s=>JSON.parse(JSON.stringify(s))

test('№20–28 · связанные поля разделены на группы, служебные значения не дают готового решения',()=>{
  for(const [no,n,starts] of [[20,4,[0,2]],[20,12,[0,2]],[22,12,[0,3]],[24,19,[0,3,5]],[25,5,[0,3]],[26,5,[0,1,3]],[28,6,[0,1]]]){
    const t=step(no,n),s=at(no,n)
    assert.deepEqual(t.groups?.map(g=>g[0]),starts,t.name)
    assert.ok(t.groups.every(([i,title])=>t.form[i]&&title.trim()))
    const fields=(typeof t.values==='function'?t.values(s):t.values)??t.form.map(()=>'')
    assert.equal(fields.length,t.form.length)
    const raw=run(no,n,fields.join('|'),s)
    assert.ok(!raw.passed&&raw.field,t.name)
    assert.deepEqual(raw.state,s)
    const completed=fields.map((v,i)=>!v||v==='--no-data'?t.cmd.split('|')[i]:v)
    assert.ok(run(no,n,completed.join('|'),s).passed,t.name)
  }
  assert.deepEqual(step(20,4).values(at(20,4)),['2','','2',''])
  assert.deepEqual(step(22,12).values,['','','localhost','wp_',''])
  assert.deepEqual(step(24,19).values,['sshd','2222','','','','ufw'])
  assert.deepEqual(step(26,5).values,['','[ ! -d "$1" ]','','exit 1'])
  const backup=step(28,6)
  assert.deepEqual(backup.values,['--no-data','/var/www/saad_store','saad_store-backup-*.tar.gz'])
  for(const key of ['siteOnly','preview']){
    const early={...at(28,6),[key]:false}
    const blocked=run(28,6,backup.cmd,early)
    assert.ok(!blocked.passed)
    assert.deepEqual(blocked.state,early)
  }
  for(const [i,value] of [[0,'--no-data'],[1,'/var/www/saad_store/..'],[2,'*'],[2,'blog-*.tar.gz']]){
    const start=at(28,6),wrong=run(28,6,backup.cmd.split('|').with(i,value).join('|'),start)
    assert.ok(!wrong.passed)
    assert.equal(wrong.field,'field'+i)
    assert.deepEqual(wrong.state,start)
  }
})

test('№24 · оба редактора показывают правки относительно действующих настроек SSH',()=>{
  for(const [n,before,changes] of [[6,['22','without-password','6','yes','no'],[0,1,2]],[12,['22 2222','no','3','yes','no'],[0,3]]]){
    const t=step(24,n),s=at(24,n)
    assert.deepEqual(t.groups?.map(g=>g[0]),[0,3])
    assert.deepEqual(t.values(s),before)
    assert.ok(!run(24,n,before.join('|'),s).passed)
    const fields=t.values(s)
    for(const i of changes)fields[i]=t.cmd.split('|')[i]
    assert.ok(run(24,n,fields.join('|'),s).passed)
    assert.deepEqual(t.values(s),before)
  }
})

test('№21 · пример продолжает сводку без замены собранных разделов',()=>{
  const [addr,route,ports]=step(21,19).cmd.split(' && ')
  const first=run(21,19,addr)
  assert.ok(!first.passed)
  assert.match(first.advice,/1 из 3/)
  const again=workExample(lesson(21),18,resume(first.state))
  assert.equal(again.cmd,route+' && '+ports)
  const middle=run(21,19,ports,first.state)
  assert.match(middle.advice,/2 из 3/)
  assert.equal(workExample(lesson(21),18,middle.state).cmd,route)
  const done=run(21,19,route,middle.state)
  assert.ok(done.passed)
  assert.deepEqual(done.state.report,['addr','ports','route'])
  const typo=run(21,19,step(21,19).cmd+' && опечатка')
  assert.ok(!typo.passed)
  assert.ok(!run(21,19,'ip a',typo.state).passed)
  const read=workExample(lesson(21),18,resume(typo.state))
  assert.equal(read.cmd,'cat /tmp/network_summary.txt')
  assert.equal(run(21,19,read.cmd,typo.state).next,20)
  const reset=run(21,19,route.replace('>>','>'),middle.state)
  assert.match(reset.advice,/заменил/)
  const fix=workExample(lesson(21),18,reset.state)
  assert.equal(fix.cmd,addr.replace('>','>>')+' && '+ports)
  assert.ok(run(21,19,fix.cmd,reset.state).passed)
})

test('№21 · после перезаписи на шаге чтения пример достраивает файл и выводит его',()=>{
  const [addr,route,ports]=step(21,19).cmd.split(' && ')
  const read=step(21,20).cmd
  const lost=run(21,20,addr)
  assert.ok(!lost.passed)
  const partial=workExample(lesson(21),19,resume(lost.state))
  assert.equal(partial.cmd,[route,ports,read].join(' && '))
  assert.match(partial.text,/добав|дополни/i)
  const restored=run(21,20,partial.cmd,lost.state)
  assert.ok(restored.passed)
  assert.match(restored.out,/default via[\s\S]*LISTEN/)
  const crowded={...lost.state,report:Array(8).fill('addr')}
  const repair=workExample(lesson(21),19,crowded)
  assert.match(repair.text,/заменит/)
  assert.ok(run(21,20,repair.cmd,crowded).passed)
})

test('№22 · актуальная цена и добавленный размер подтверждаются только после чтения исправленной ссылки',()=>{
  assert.equal(lesson(22).steps.length,20)
  const early=run(22,19,step(22,19).cmd.replace('-i','-I'))
  assert.ok(!early.passed)
  assert.doesNotMatch(early.out,/8 900/)
  assert.ok(!run(22,20,'8900|52',early.state).passed)
  const correct=run(22,19,null,early.state)
  assert.ok(correct.passed)
  assert.match(correct.out,/8 900 ₽.*52/)
  const fromSaved=resume(correct.state)
  for(const [wrong,field] of [['9900|52',0],['8900|48',1],['8 9 0 0|52',0]]){
    const denied=run(22,20,wrong,fromSaved)
    assert.ok(!denied.passed)
    assert.equal(denied.field,'field'+field)
    assert.deepEqual(denied.state,fromSaved)
  }
  for(const value of ['8900|52','8 900 ₽|52','8\u00a0900|52']){
    const done=run(22,20,value,fromSaved)
    assert.ok(done.passed)
    assert.match(done.out,/8 900 ₽.*52/)
  }
  assert.ok(!run(22,20,'8900|52',{...fromSaved,mailId:'81'}).passed)
  assert.ok(!run(22,20,'8900|52',{...fromSaved,guest:{...fromSaved.guest,id:'17'}}).passed)
})

test('№28 · самостоятельный снимок примерок содержит схему и строку, пустой дамп не проходит',()=>{
  assert.equal(lesson(28).steps.length,20)
  assert.equal(step(28,20).help,'alone')
  assert.ok(!step(28,20).form&&!step(28,20).values)
  assert.doesNotMatch(step(28,20).text,/--single-transaction/)
  const s=at(28,20),good='mysqldump --single-transaction fitting_demo'
  assert.doesNotMatch(JSON.stringify(lesson(28).panels(s)),/--single-transaction/)
  const schema=run(28,20,'mysqldump --no-data fitting_demo',s)
  assert.ok(!schema.passed)
  assert.match(schema.out,/CREATE TABLE slots/)
  assert.doesNotMatch(schema.out,/INSERT INTO/)
  assert.match(schema.advice,/INSERT/)
  for(const wrong of ['mysqldump fitting_demo',good+' --no-data',good.replace('fitting_demo','saad_store_db'),good+' > /tmp/other','cat ~/backup.sh'])
    assert.ok(!run(28,20,wrong,s).passed,wrong)
  assert.ok(!run(28,20,good,{...s,slot:false}).passed)
  for(const line of [good,good+' slots','mysqldump --quick --single-transaction fitting_demo']){
    const result=run(28,20,line,resume(schema.state))
    assert.ok(result.passed,line)
    assert.match(result.out,/CREATE TABLE slots[\s\S]*INSERT INTO slots VALUES \(7\)/)
    assert.ok(result.state.imported&&result.state.slot)
  }
})

test('№29 · семь заказов проходят через копию монитора, статус относится к нужному порогу',()=>{
  assert.equal(lesson(29).steps.length,20)
  const script='~/istore/queue_monitor.sh',good=script+' --queue 6',s=at(29,19)
  const ok=run(29,19,script+' --queue 8',s)
  assert.ok(!ok.passed&&ok.state.code===0)
  assert.match(ok.out,/7.*8/)
  const same=run(29,19,script+' --queue 7',s)
  assert.ok(!same.passed&&same.state.code===1)
  const unrelated=run(29,20,'echo $?',same.state)
  assert.ok(!unrelated.passed)
  assert.match(unrelated.advice,/друг.*порог|друг.*лимит/)
  const bad=run(29,19,script+' --queu 6',s)
  assert.ok(!bad.passed&&bad.state.code===2)
  assert.ok(!run(29,19,good,{...s,queueCodes:undefined}).passed)
  for(const line of [good,'bash ./istore/queue_monitor.sh --queue "6"']){
    const alarm=run(29,19,line,resume(s))
    assert.ok(alarm.passed&&alarm.state.code===1)
    assert.match(alarm.out,/ВНИМАНИЕ.*7.*6/)
    assert.deepEqual(alarm.state.reports,s.reports)
    const clear=run(29,20,'clear',alarm.state)
    const wrong=run(29,20,'echo $?',clear.state)
    assert.ok(!wrong.passed)
    assert.match(wrong.advice,/--queue 6/)
    const repeat=run(29,20,good,wrong.state)
    const status=run(29,20,'echo "$?"',resume(repeat.state))
    assert.ok(status.passed)
    assert.equal(status.out,'1')
  }
})

test('№21 · семейство адресов можно указать после числа запросов',()=>{
  assert.ok(run(21,3,'ping -c 3 -4 192.168.56.10').passed)
  assert.ok(run(21,16,'ping -c 3 -4 10.0.2.2').passed)
})

test('№21 · все три раздела нужны в любом порядке, сокращённый вывод не заменяет полную сводку',()=>{
  const [addr,route,ports]=step(21,19).cmd.split(' && ')
  assert.match(step(21,19).text,/порядке/)
  const reverse=ports.replace('>>','>')+' && '+route+' && '+addr.replace('>','>>')
  assert.ok(run(21,19,reverse).passed)
  assert.ok(!run(21,19,reverse.replace('sudo ','')).passed)
})

test('№23 и 24 · многословная форма правила требует отдельных аргументов',()=>{
  for(const [no,n,port] of [[23,13,22],[24,5,2222]]){
    const rule='proto tcp to any port '+port
    const original=at(no,n)
    for(const quote of ["'",'"']){
      const wrong=run(no,n,'sudo ufw allow '+quote+rule+quote,original)
      assert.ok(!wrong.passed)
      assert.match(wrong.advice,/кавыч/)
      assert.deepEqual(wrong.state,original)
      assert.ok(run(no,n,'sudo ufw allow '+quote+port+'/tcp'+quote,original).passed)
    }
    assert.ok(run(no,n,'sudo ufw allow '+rule,original).passed)
  }
})

test('№24 · смена порта не подтверждается двумя противоречащими аргументами',()=>{
  for(const n of [10,15,24]){
    const cmd=step(24,n).cmd
    const wrong=run(24,n,cmd.replace('ssh ','ssh -p 22 '))
    assert.equal(wrong.passed,false)
    assert.match(wrong.advice,/один порт/)
    assert.ok(run(24,n,cmd,wrong.state).passed)
  }
})

test('№26 · отдельные кавычки вокруг тильды не раскрывают домашний каталог',()=>{
  for(const literal of ['"~"/','\'~\'/','~"/"','""~/']){
    const wrong=run(26,12,'~/backup.sh '+literal+'saad_store_backups/projects images backups')
    assert.ok(!wrong.passed,literal)
    assert.match(wrong.advice,/кавыч/)
  }
  assert.ok(run(26,12,'~/backup.sh ~/"saad_store_backups/projects" images backups').passed)
})

test('№27 и 28 · повторное создание каталога без -p не начинает распаковку после &&',()=>{
  for(const [no,n] of [[27,15],[28,12]]){
    const mkdir=step(no,n-1).cmd,extract=step(no,n).cmd
    const state=at(no,n)
    const repeat=run(no,n,mkdir+' && '+extract,state)
    assert.ok(!repeat.passed&&repeat.bad)
    assert.match(repeat.out,/File exists/)
    assert.deepEqual(repeat.state,state)
    assert.ok(run(no,n,extract,repeat.state).passed)
    assert.ok(run(no,n,mkdir.replace('mkdir ','mkdir -p ')+' && '+extract,state).passed)
  }
})

test('№29 · отсутствие файла проверяется в середине, обе версии сохраняются до проверки кода',()=>{
  const read='~/istore/file_stats.sh ',a='/tmp/my_report.txt',b='/tmp/evening.txt'
  for(const args of [[a,b,'/nonexistent'],['/nonexistent',b,a]]){
    const row=run(29,16,read+args.join(' '))
    assert.equal(row.passed,false)
    assert.match(row.advice,/между/)
  }
  assert.ok(run(29,16,read+b+' /nonexistent '+a).passed)
  for(const n of [19,20]){
    const s=at(29,n)
    const overwrite=run(29,n,'~/istore/server_monitor.sh --mem 100 --output '+b,s)
    assert.equal(overwrite.state.reports[b].code,1)
    assert.match(overwrite.advice,/вечерн/i)
    assert.ok(run(29,n,null,overwrite.state).passed)
    const earlier=resume(s)
    earlier.reports[b].code=0
    assert.ok(!run(29,n,null,earlier).passed)
  }
})
