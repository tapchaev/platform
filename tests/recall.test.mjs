import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {changes,createChecker} from '../school/recall.mjs'
const check=createChecker(changes)
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
const published=new Map([...html.matchAll(/\{id:(\d+),title:"[^"]*",task:("(?:\\.|[^"\\])*"),command:("(?:\\.|[^"\\])*")\}/g)]
  .map(([,id,task,command])=>[Number(id),[JSON.parse(task),JSON.parse(command)]]))
test('approved 29 lessons are mapped by syllabus number and use existing commands',()=>{
  const order=chapters.flatMap(c=>c.ids)
  assert.deepEqual(order.map((id,i)=>changes[id]?i+1:null).filter(Boolean),
    [3,4,5,6,7,9,12,14,15,16,17,18,19,20,22,23,24,26,28,29,33,36,41,42,43,44,46,48,49])
  for(const id of order){
    const ex=changes[id]
    if(!ex){assert.equal(check(id,''),null);continue}
    const lesson=data[id]
    assert.deepEqual(published.get(id),[ex.task,ex.command])
    assert.equal(lesson.output,ex.output)
    assert.ok([lesson.brief,...lesson.dialogue.map(t=>t.text)].some(t=>t.split('\n').includes(ex.command)),ex.command)
    assert.ok(ex.hint && ex.more && ex.success)
    assert.equal(ex.task.includes(ex.command),false)
  }
})
test('all examples and alternate answers produce their own output',()=>{
  for(const [id,ex] of Object.entries(changes)){
    const pairs=[[ex.command,ex.output],...(ex.also||[]).map(cmd=>[cmd,ex.output]),...Object.entries(ex.other||{})]
    for(const [cmd,out] of pairs){
      assert.deepEqual(check(+id,'  '+cmd+'  '),{ok:true,output:out},cmd)
      for(const suffix of [' && true','\nls','; echo foo',' | cat',' #oops']){
        assert.equal(check(+id,cmd+suffix).ok,false,cmd+suffix)
      }
    }
    const result=check(+id,'wrong')
    assert.ok(!result.ok&&result.error&&!result.error.includes(ex.command))
  }
})
test('log requires access, DNS accepts the earlier answer',()=>{
  assert.equal(check(17,'wc -l access.log').ok,false)
  for(const cmd of ['sudo wc -l access.log','sudo wc --lines access.log']){
    assert.deepEqual(check(17,cmd),{ok:true,output:'150425 access.log'})
  }
  for(const cmd of ['nslookup git.office.local 10.0.1.10','nslookup git.office.local']){
    assert.equal(check(23,cmd).ok,true)
  }
  assert.equal(check(23,'nslookup git.office.local 10.0.1.21').ok,false)
  assert.equal(check(17,'sudo wc -l error.log').ok,false)
})
test('paths, spacing, quotes and pipe syntax, including the literal archive date',()=>{
  for(const [id,line] of [[3,'ls   ./assets/'],[4,'ls "images"'],[11,'ls --all'],[24,'grep " 40[34] " ~/project/access.log'],[15,'ls /var/photostock/queue/|wc -l'],[42,"grep -c 'ERROR' data/raw/events.log"],[49,'curl -I http://daymayr.test/'],[12,'sudo systemctl is-enabled nginx.service']]){
    assert.equal(check(id,line).ok,true,line)
  }
  for(const [id,line] of [[3,'ls warehouse'],[4,'ls -a project_catalog'],[3,"ls 'assets"],[42,'grep -c ERROR'],[12,'systemctl is-active nginx'],[21,"tar -tzf '"+changes[21].insert+"'"],[15,"ls /var/photostock/queue '|' wc -l"],[16,'ping 10.10.10.3'],[49,'curl -I https://daymayr.test']]){
    assert.equal(check(id,line).ok,false,line)
  }
  assert.match(check(12,'systemctl status nginx').error,/автозапуск/)
  assert.equal(check(12,'systemctl status nginx').error.includes('is-enabled'),false)
  assert.equal(check(27,'dpkg -l | grep exim4').output,'')
})
