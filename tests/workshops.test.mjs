// Only sandboxed JS models. None of the strings below is run by a shell.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workEnter,workState,workComplete} from '../school/workshops/engine.mjs'
import {talkMinutes} from '../school/talk-time.mjs'

const models=Object.assign({},...Object.values(workshops).map(create=>create()))
const order=chapters.flatMap(c=>c.ids)
test('каждый урок после главы 1 имеет одну самостоятельную модель с постоянным ID',()=>{
  assert.equal(Object.keys(workshops).length,14)
  assert.equal(Object.keys(models).length,45)
  for(const {id,ids} of chapters.slice(1)){
    const numeric=list=>list.map(Number).sort((a,b)=>a-b)
    const create=workshops[id]
    assert.deepEqual(numeric(Object.keys(create())),numeric(ids))
  }
})
function panels(lesson,state,name){
  const before=JSON.stringify(state)
  const pair=lesson.panels(state)
  assert.equal(pair.length,2,name)
  for(const [place,rows] of pair){
    assert.ok(place&&rows.length,name)
    for(const [k,v] of rows){
      assert.ok(k&&typeof v==='string'&&!v.includes('[object Object]')&&!v.includes('undefined'),name+' · '+k+' / '+v)
    }
  }
  assert.equal(JSON.stringify(state),before,name)
}
for(const [id,l] of Object.entries(models))test('урок '+(order.indexOf(Number(id))+1)+' · команды, доказательство результата, возврат на каждом шаге',()=>{
  assert.ok(l.steps.length>=8)
  assert.ok(l.steps.filter(t=>t.help==='show').length<l.steps.length/2)
  assert.ok(l.steps.filter(t=>t.help==='alone').length>=2)
  assert.equal(l.steps.at(-1).help,'alone')
  assert.ok(l.end?.[0]&&l.end[1])
  let s=workEnter(l,0,l.start)
  for(const [i,t] of l.steps.entries()){
    const name=id+' · '+(i+1)+' · '+t.name
    assert.ok(t.text&&t.text.length<=215,name+' · слишком длинно')
    assert.ok(t.help==='show'?t.parts?.length:t.hint,name+' · нужна помощь')
    assert.ok(!t.pass(s,''),name+' · засчитан заранее')
    assert.deepEqual(workState(l,i),s,name)
    const old=JSON.stringify(s)
    panels(l,s,name)
    for(const line of ['неверно','__proto__','без_ответа','-','!', 'не та команда && '+t.cmd]){
      const res=workRun(l,i,s,line)
      assert.ok(!res.passed&&res.advice,name+' · ложный зачёт '+line)
      assert.equal(JSON.stringify(s),old,name+' · команда испортила исходный объект')
    }
    const parts=t.form?[t.cmd]:t.cmd.split(' && ')
    if(t.form)assert.equal(t.cmd.split('|').length,t.form.length,name+' · число полей')
    let res
    for(const [j,line] of parts.entries()){
      assert.ok(line.length<=200,name)
      const before=JSON.stringify(s)
      res=workRun(l,i,s,line)
      assert.equal(JSON.stringify(s),before,name+' · побочное изменение')
      assert.equal(res.passed,j===parts.length-1,name+' · '+line+' · '+res.advice)
      assert.equal(typeof res.out,'string')
      s=res.state
      panels(l,s,name)
    }
    s=workEnter(l,i+1,s)
  }
  assert.deepEqual(workState(l,l.steps.length),s)
})
test('защита от ложных зачётов и отказ сохраняют состояние до предыдущей команды',()=>{
  const l=models[11],s=l.start
  assert.ok(!workRun(l,0,s,'pwd && команда').passed)
  assert.ok(!workRun(l,0,s,'pwd &&').passed)
  assert.ok(!workRun(l,0,s,"pwd '").passed)
  assert.equal(workRun(l,0,s,'    pwd  ').passed,true)
  assert.equal(workComplete(l,'cat .en').line,'cat .env_vars ')
  assert.deepEqual(workComplete(l,'cat нет'),{list:[],line:'cat нет'})
  const result=workRun(l,3,s,'cat .env_vars && команда')
  assert.equal(result.state.read,true)
  assert.equal(result.passed,false)
  assert.equal(l.start.read,false)
})
test('время интерактивного урока не зависит от объёма старой переписки',()=>{
  const docs=Object.fromEntries(order.map(id=>[id,{dialogue:[]}]))
  const a=talkMinutes(docs)
  for(const id of [3,4,...Object.keys(models)])docs[id].dialogue.push({text:'текст '.repeat(4000)})
  assert.deepEqual(talkMinutes(docs),a)
})
test('ссылка, загрузка, группа и маска проверяются на результате',()=>{
  const examples=[
    [35,'Проверь ремонт','ln -s autumn/cover.jpg images/cover.jpg'],
    [35,'Два имени одного файла','cp demo/shoot.conf demo/current.conf'],
    [36,'Сколько снимков на диске','find . -name "*.jpg" | wc -l'],
    [41,'Две роли Лейлы','sudo usermod -G developers leila.m'],
    [29,'Проверь запрет','sudo -u lena test -r settings.php'],
    [31,'Проверь на новом файле','sudo -u leila touch /srv/team/menu.js'],
    [43,'Должно быть запрещено','sudo -u dev_boris touch code/test.txt']
  ]
  for(const [id,name,line] of examples){
    const l=models[id],i=l.steps.findIndex(t=>t.name===name)
    assert.ok(i>=0,name)
    assert.equal(workRun(l,i,workState(l,i),line).passed,false,line)
  }
})

test('глава 2 · имена с точкой, адрес каталога и прямой просмотр снимка',()=>{
  const l=models[11]
  const at=(i,c)=>workRun(l,i,workState(l,i),c)
  assert.ok(!at(1,'ls/').passed&&!at(2,'ls -a/').passed)
  assert.ok(at(7,'ls autumn/cover.jpg').passed)
  assert.ok(at(9,'cat ../documents/env_vars.bak').passed)
  assert.ok(at(11,'ls -a ../documents').passed)
})
test('глава 2 · дополнение путей и попытка выполнить шаг заранее',()=>{
  const l=models[35],run=(i,c)=>workRun(l,i,workState(l,i),c)
  assert.ok(run(1,workComplete(l,'ls -l im').line.trim()).passed)
  assert.ok(run(5,'ln -s ../autumn/cover.jpg images/').passed)
  const early=run(8,'ln -s current.conf demo/preview.conf')
  assert.ok(early.bad&&!early.state.preview)
  const copy=workRun(l,8,early.state,l.steps[8].cmd)
  assert.ok(copy.passed&&workRun(l,9,copy.state,'ls -li demo').passed)
  const final=workState(l,l.steps.length)
  assert.match(l.run(final,'ls -li demo').out,/preview.conf -> current.conf/)
})
test('глава 2 · старый индекс, свежие снимки, отчёт в две строки',()=>{
  const l=models[36],run=(i,c)=>workRun(l,i,workState(l,i),c)
  const early=run(6,'sudo updatedb')
  assert.ok(early.bad&&!early.state.fresh)
  assert.ok(run(7,'locate cover.jpg').passed)
  assert.ok(!run(10,'find . -type f -name "*.jpg" -mtime -1 | wc -l').passed)
  assert.match(run(13,'find . -name "*.jpg" | wc -l').advice,/ссылк/)
  const note=run(14,'echo /usr/local/bin/make-cover > /srv/docs/photo.txt')
  assert.match(note.advice,/Первая строка верна/)
  assert.ok(workRun(l,14,note.state,'echo /srv/photo/make-cover.conf >> /srv/docs/photo.txt').passed)
})

test('главы 1 и 2 · команда для проверки не подменяет запрос входа и не отменяет результат',()=>{
  const user=models[11],start=workState(user,14)
  const login=cmd=>workRun(user,14,start,cmd)
  assert.equal(login('whoami').passed,false)
  assert.equal(login('sudo -iu stylist && exit').passed,false)
  assert.equal(login('sudo -iu stylist && whoami').passed,true)
  const links=models[35],ln='ln -s ../autumn/cover.jpg images/cover.jpg'
  assert.equal(workRun(links,5,workState(links,5),ln+' && file images/cover.jpg').passed,true)
  assert.equal(workRun(links,5,workState(links,5),ln+' && rm images/cover.jpg').passed,false)
  const absolute=workRun(links,13,workState(links,13),'ln -s ~/project_catalog/demo/current.conf demo/preview.conf')
  assert.ok(absolute.passed)
  for(const cmd of ['file demo/preview.conf','ls -li demo'])
    assert.ok(links.run(absolute.state,cmd).out.includes('/home/student/project_catalog/demo/current.conf'))
  const files=models[36]
  assert.ok(workRun(files,14,workState(files,14),files.steps[14].cmd+' && cat /srv/docs/photo.txt').passed)
})

// Use the serialized factory as the web course does, without imports or module globals.
const embedded02=Function('return ('+workshops[2]+')()')()
const chapterStep=(id,n,cmd,s=workState(embedded02[id],n-1))=>workRun(embedded02[id],n-1,s,cmd)
test('глава 2 · встроенная фабрика воспроизводит все шаги и состояния',()=>{
  for(const [id,count] of [[11,18],[35,19],[36,19]]){
    const l=embedded02[id]
    assert.equal(l.steps.length,count)
    for(const [i,t] of l.steps.entries()){
      const r=chapterStep(id,i+1,t.cmd)
      assert.ok(r.passed,t.name)
      panels(l,r.state,t.name)
    }
  }
})
test('глава 2 · пути в каталоге и владельцы черновиков',()=>{
  for(const [n,cmd] of [[3,'ls -a ./'],[4,'cat ././.env_vars'],[5,'ls ./images/'],[6,'ls -A /home/student'],
    [7,'cat ../.bash_history'],[8,'ls ./autumn/cover.jpg'],[8,'ls ~/project_catalog/./autumn/cover.jpg'],
    [9,'cp ./.env_vars ../documents/./env_vars.bak'],[10,'cat ~/documents/./env_vars.bak'],
    [11,'touch ../documents/.sample.png'],[12,'ls -a ~/documents/.'],[17,'touch /home/stylist/./.sample.png'],
    [18,'ls -a /home/stylist'],[18,'ls --all ~/'],[18,'ls -A ./']])assert.ok(chapterStep(11,n,cmd).passed,cmd)
  const long=chapterStep(11,18,'ls -la /home/stylist/')
  assert.ok(long.passed)
  assert.match(long.out,/stylist stylist.*\.sample\.png/)
  for(const [n,cmd] of [[4,'cat .env_vars/.'],[7,'cat ./~/.bash_history'],[8,'ls nowhere/../autumn'],[8,'ls autumn/cover.jpg/'],
    [9,'cp .env_vars ./~/documents/env_vars.bak'],[17,'touch /home/student/.sample.png'],[17,'touch ./~/.sample.png'],
    [17,'touch ~/.sample.png/'],[18,'ls -a /home/student'],[18,'ls -a ./~']]){
    const s=workState(embedded02[11],n-1),r=chapterStep(11,n,cmd,s)
    assert.ok(!r.passed,cmd)
    assert.deepEqual(r.state,s,cmd)
  }
  assert.equal(chapterStep(11,15,'touch .sample.png').state.draft,false)
  assert.ok(chapterStep(11,17,'touch ~/.sample.png').state.draft)
  assert.equal(chapterStep(11,18,'whoami').out,'stylist')
})
test('глава 2 · ln хранит текст цели, тильда в середине остаётся именем',()=>{
  const base='/home/student/project_catalog'
  for(const target of ['./~/project_catalog/autumn/cover.jpg','"~/project_catalog/autumn/cover.jpg"','autumn/cover.jpg']){
    const bad=chapterStep(35,6,'ln -s '+target+' images/cover.jpg')
    assert.ok(!bad.passed,target)
    assert.equal(bad.state.target,target.replaceAll('"',''))
    assert.match(chapterStep(35,7,'file images/cover.jpg',bad.state).out,/broken/)
    assert.equal(chapterStep(35,6,'readlink ./images/cover.jpg',bad.state).out,bad.state.target)
    assert.match(chapterStep(35,6,'ln -s ../autumn/cover.jpg images/cover.jpg',bad.state).out,/File exists/)
    assert.ok(chapterStep(35,6,'ln -sf ../autumn/cover.jpg images/cover.jpg',bad.state).passed)
  }
  for(const [src,expected] of [['./../autumn/cover.jpg','./../autumn/cover.jpg'],['~/project_catalog/autumn/cover.jpg',base+'/autumn/cover.jpg'],['../autumn/./cover.jpg','../autumn/./cover.jpg']]){
    const r=chapterStep(35,6,'ln -s '+src+' ./images/cover.jpg')
    assert.ok(r.passed,src)
    assert.equal(chapterStep(35,7,'readlink '+base+'/images/cover.jpg',r.state).out,expected)
    assert.ok(chapterStep(35,7,'file ./images/cover.jpg',r.state).passed)
  }
  for(const cmd of ['ln -s ../autumn/cover.jpg ./~/project_catalog/images/cover.jpg','ln -s ../autumn/cover.jpg images/cover.jpg/','ln -s ../absent/../autumn/cover.jpg images/cover.jpg'])
    assert.ok(!chapterStep(35,6,cmd).passed,cmd)
})
test('глава 2 · оба имени жёсткой ссылки, соседняя конфигурация и программа',()=>{
  assert.ok(chapterStep(35,8,'ln ./demo/shoot.conf ./demo/current.conf').passed)
  assert.ok(chapterStep(35,13,'ln ~/project_catalog/demo/current.conf ./demo/shoot.conf').passed)
  const preview=chapterStep(35,14,'ln -s ./current.conf ./demo/preview.conf')
  assert.ok(preview.passed)
  assert.match(chapterStep(35,15,'file ./demo/preview.conf',preview.state).out,/to \.\/current\.conf$/)
  assert.ok(!chapterStep(35,14,'ln -s ./~/project_catalog/demo/current.conf demo/preview.conf').passed)
  assert.ok(chapterStep(35,18,'ln -s ~/project_catalog/demo/light.sh ./demo/view').passed)
  assert.ok(!chapterStep(35,18,'ln -s demo/light.sh demo/view').passed)
})
test('глава 2 · первый результат which -a и реальная цель уменьшенной копии',()=>{
  const all=chapterStep(36,2,'which -a make-cover')
  assert.equal(all.out.split('\n')[0],all.state.bin)
  assert.ok(all.passed)
  assert.ok(!chapterStep(36,3,'which make-cover').passed)
  assert.ok(chapterStep(36,12,'make-cover ~/project_catalog/autumn/cover.jpg ./images/cover_web.jpg').passed)
  const path='/home/student/project_catalog/images/cover_web.jpg'
  for(const src of [path,'~/project_catalog/images/cover_web.jpg','./cover_web.jpg','../images/cover_web.jpg']){
    const r=chapterStep(36,13,'ln -sf '+src+' ./images/cover.jpg')
    assert.ok(r.passed,src)
    assert.equal(chapterStep(36,13,'readlink images/cover.jpg',r.state).out,src.startsWith('~')?path:src)
  }
  for(const src of ['images/cover_web.jpg','./~/project_catalog/images/cover_web.jpg','cover_web.jpg/','missing/../cover_web.jpg']){
    const r=chapterStep(36,13,'ln -sf '+src+' images/cover.jpg')
    assert.ok(!r.passed&&!r.state.live,src)
  }
  assert.match(chapterStep(36,13,'ln -s cover_web.jpg images/cover.jpg').out,/File exists/)
})
test('глава 2 · перенаправление не требует пробела, порядок и замена строк важны',()=>{
  const start=chapterStep(36,15,'echo "/usr/local/bin/make-cover">/srv/docs/photo.txt')
  assert.deepEqual(start.state.report,['/usr/local/bin/make-cover'])
  const wrong=chapterStep(36,15,'echo /srv/photo/make-cover.conf>/srv/docs/photo.txt',start.state)
  assert.ok(!wrong.passed)
  assert.deepEqual(wrong.state.report,['/srv/photo/make-cover.conf'])
  assert.ok(chapterStep(36,15,'echo /srv/photo/make-cover.conf>>/srv/docs/photo.txt',start.state).passed)
})

test('глава 2 · подробный список показывает те же скрытые имена и сохранённую цель ссылки',()=>{
  for(const [n,cmd,pattern] of [[3,'ls -al ./',/student student.*\.env_vars/],[5,'ls -l images',/photo1\.jpg/],
    [6,'ls -la ~',/\.bash_history/],[8,'ls -l ./autumn/cover.jpg',/\.\/autumn\/cover\.jpg/],
    [12,'ls -la ../documents',/student student.*\.sample\.png/],[18,'ls -al ~',/stylist stylist.*\.sample\.png/]]){
    const r=chapterStep(11,n,cmd)
    assert.ok(r.passed,cmd)
    assert.match(r.out,pattern)
  }
  assert.ok(!chapterStep(11,3,'ls -l').passed)
  assert.ok(!chapterStep(11,18,'ls -l').passed)
  const bad=chapterStep(35,1,'ln -s ./autumn/cover.jpg ./images/')
  assert.ok(bad.passed)
  const link=chapterStep(35,2,'ls -la ./images/',bad.state)
  assert.ok(link.passed)
  assert.match(link.out,/cover\.jpg -> \.\/autumn\/cover\.jpg/)
  assert.match(link.out,/ \.\.\n/)
  assert.match(chapterStep(35,2,'ls -l ./images/cover.jpg',bad.state).out,/\.\/images\/cover\.jpg ->/)
  const gone=chapterStep(35,5,'ls -l images')
  assert.match(gone.out,/photo1\.jpg/)
  assert.doesNotMatch(gone.out,/cover\.jpg/)
})
test('глава 2 · неверная строка отчёта остаётся в файле до исправления',()=>{
  const ready=workState(embedded02[36],15)
  const typo=chapterStep(36,16,'echo "make-cover" > /srv/docs/photo.txt',ready)
  assert.deepEqual(typo.state.report,['make-cover'])
  assert.ok(!chapterStep(36,16,'cat /srv/docs/photo.txt',typo.state).passed)
  const fixed=chapterStep(36,16,embedded02[36].steps[14].cmd,typo.state)
  assert.ok(chapterStep(36,16,'cat /srv/docs/photo.txt',fixed.state).passed)
})

test('глава 2 · исправление опечатки в имени снимка после создания ссылки',()=>{
  const typo=chapterStep(35,6,'ln -s ../autumn/cvoer.jpg images/cover.jpg')
  assert.ok(!typo.passed)
  assert.equal(typo.state.target,'../autumn/cvoer.jpg')
  assert.match(chapterStep(35,7,'file ./images/cover.jpg',typo.state).out,/broken/)
  const clear=chapterStep(35,6,'unlink ./images/cover.jpg',typo.state)
  assert.equal(clear.state.target,'')
  assert.ok(chapterStep(35,6,'ln -s ../autumn/cover.jpg images/',clear.state).passed)
  const unknown=chapterStep(35,6,'ln -sf /other/photo.jpg images/cover.jpg',typo.state)
  assert.ok(!unknown.passed&&unknown.bad)
  assert.deepEqual(unknown.state,typo.state)
})
test('глава 2 · в корне каталога нет jpg, оболочка передаёт несопоставленную маску в find',()=>{
  for(const name of ['*.jpg','"*.jpg"',"'*.jpg'"]){
    const fresh=chapterStep(36,11,'find . -type f -name '+name+' -mtime -1')
    assert.ok(fresh.passed,name)
    assert.equal(fresh.out,'./autumn/cover.jpg')
    const count=chapterStep(36,14,'find . -type f -name '+name+' | wc -l')
    assert.ok(count.passed)
    assert.equal(count.out,'3')
  }
})


test('clear заменяет код отказа скрипта, повтор запуска восстанавливает проверку',()=>{
  for(const [lesson,number] of [[26,10],[29,8],[29,10]]){
    const l=models[order[lesson-1]],n=number-1,before=workState(l,n)
    assert.ok(before.code>0)
    const result=workRun(l,n,before,'clear')
    assert.ok(result.cleared&&!result.passed&&!result.bad)
    const after=workRun(l,n,result.state,'echo $?')
    assert.equal(after.out,'0')
    assert.match(after.advice,/clear/)
    assert.equal(after.passed,false)
    const retry=workRun(l,n,after.state,l.steps[n-1].cmd)
    assert.ok(workRun(l,n,retry.state,'echo $?').passed)
  }
})


test('консоль перед редактором не применяет настройки, даже если туда вставить заполненные поля',()=>{
  let tries=0
  const changed=[]
  for(const [id,l] of Object.entries(models))for(const [n,task] of l.steps.entries()){
    if(!task.form)continue
    const terminal=l.steps.findLastIndex((s,i)=>i<n&&!s.form)
    if(terminal<0)continue
    const initial=workState(l,terminal),before=structuredClone(initial)
    // Use the entire preceding shell step as it appears during the lesson.
    const r=workRun(l,terminal,initial,task.cmd)
    tries++
    if(r.passed||JSON.stringify(r.state)!==JSON.stringify(before))
      changed.push([order.indexOf(Number(id))+1,terminal+1,task.name])
  }
  assert.ok(tries>100)
  assert.deepEqual(changed,[])
})

test('вставка строк не превращается в одну правильную команду и не меняет окружение',()=>{
  const lesson=models[11],i=lesson.steps.findIndex(s=>s.cmd==='touch .sample.png')
  assert.ok(i>=0)
  const before=workState(lesson,i)
  for(const cmd of ['touch\n.sample.png','touch\r\n.sample.png','pwd\nls','pwd &&\nls']){
    const result=workRun(lesson,i,before,cmd)
    assert.equal(result.passed,false)
    assert.equal(result.bad,true)
    assert.match(result.advice,/по одной команде/)
    assert.deepEqual(result.state,before)
  }
  assert.equal(workRun(lesson,i,before,'touch .sample.png').passed,true)
})
