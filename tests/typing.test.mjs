import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const source=read('school/pilot.js')
const from=source.indexOf('function sameCommand'),to=source.indexOf('function CommandLine')
const {sameCommand,commandHint}=new Function(source.slice(from,to)+';return {sameCommand,commandHint}')()
const html=read('index.html')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))

test('lessons 3 and 4 ask for every command, one line at a time',()=>{
  for(const [id,count] of [[3,23],[4,19]]){
    const asked=data[id].dialogue.filter(t=>t.type)
    assert.equal(asked.length,count)
    for(const turn of asked)for(const line of turn.type){
      // A skipped step names the task and keeps the command to itself.
      assert.equal(turn.text.split('\n').includes(line),!turn.gap,id+': '+line)
      assert.ok(sameCommand(line,line))
      assert.ok(line.length<60,'too long to type: '+line)
    }
  }
  assert.doesNotMatch(JSON.stringify(data[3].dialogue),/username/)
})
test('every later lesson with a terminal has commands to type',()=>{
  const typing=Object.keys(data).filter(id=>data[id].dialogue.some(t=>t.type)).map(Number)
  assert.deepEqual(Object.keys(data).map(Number).filter(id=>id>2&&!typing.includes(id)),[9])
  for(const id of typing)data[id].dialogue.forEach((turn,i)=>{
    if(!turn.type)return
    assert.equal(turn.role,'teacher',id+'/'+i)
    assert.equal(data[id].dialogue[i+1]?.role,'student',id+'/'+i+': nobody shows the output')
    for(const line of turn.type)if(!turn.gap)assert.ok(turn.text.includes(line),id+'/'+i+': '+line)
  })
})
test('a skipped step says what to do, has a hint and never shows the answer',()=>{
  const gaps=Object.entries(data).flatMap(([id,l])=>l.dialogue.filter(t=>t.gap).map(t=>[Number(id),t]))
  assert.deepEqual([...new Set(gaps.map(([id])=>id))].sort((a,b)=>a-b),[3,4,11,29,31,35,36,48,49])
  // In the first two chapters half of the commands come from memory.
  for(const id of [3,4,11,35,36])assert.ok(gaps.filter(([n])=>n===id).length*3>data[id].dialogue.filter(t=>t.type).length,id+'')
  for(const [id,turn] of gaps){
    assert.equal(turn.type.length,1)
    assert.ok(turn.gap.hint.length>20,id+': no hint')
    assert.ok(![turn.gap.hint,turn.text].some(t=>t.includes(turn.type[0]+'\n')||t.includes('`'+turn.type[0]+'`')),id+': the answer is visible')
  }
})
test('harmless differences pass and real mistakes do not',()=>{
  assert.ok(sameCommand('  mkdir  docs src  assets backups ','mkdir src assets docs backups'))
  assert.ok(sameCommand('mv ~/logo.png assets/images','mv ~/logo.png assets/images/'))
  assert.ok(sameCommand('cp -R src backups','cp -r src backups/'))
  assert.ok(sameCommand("echo 'Client notes for the project' > ~/notes.txt",'echo "Client notes for the project" > ~/notes.txt'))
  assert.ok(!sameCommand('mv css main.css','mv main.css css'))
  assert.ok(!sameCommand('ls -r','ls -R'))
  assert.ok(!sameCommand('cd project','cd daymayr_project'))
})
test('a hint names the actual slip',()=>{
  assert.match(commandHint('$ ls','ls'),/Приглашение/)
  assert.match(commandHint('ды','ls'),/раскладка/)
  assert.match(commandHint('LS','ls'),/большие и маленькие/)
  assert.match(commandHint('lsassets','ls assets'),/пробелы/)
  assert.match(commandHint('ls css','ls assets'),/Начало верное/)
  assert.match(commandHint('pwd','ls assets'),/нужна команда ls/)
  assert.match(commandHint('nginx -t','sudo nginx -t'),/прав не хватит/)
  assert.match(commandHint('ls /srv','sudo -u shop ls /srv'),/от другого имени.*sudo -u shop/)
})
