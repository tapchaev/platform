import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const source=read('school/pilot.js')
const from=source.indexOf('function sameCommand'),to=source.indexOf('function Pilot(')
const {sameCommand,commandHint}=new Function(source.slice(from,to)+';return {sameCommand,commandHint}')()
const html=read('index.html')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))

test('lessons 3 and 4 ask for every command',()=>{
  for(const [id,count] of [[3,23],[4,19]])assert.equal(data[id].dialogue.filter(t=>t.type).length,count)
  assert.doesNotMatch(JSON.stringify(data[3].dialogue),/username/)
})
test('every later lesson with a terminal has commands to type, and each one is visible and whole',()=>{
  const typing=Object.keys(data).filter(id=>data[id].dialogue.some(t=>t.type)).map(Number)
  assert.deepEqual(Object.keys(data).map(Number).filter(id=>id>2&&!typing.includes(id)),[9])
  const lines=new Set()
  for(const id of typing)data[id].dialogue.forEach((turn,i)=>{
    if(!turn.type)return
    assert.equal(turn.role,'teacher',id+'/'+i)
    assert.equal(data[id].dialogue[i+1]?.role,'student',id+'/'+i+': nobody shows the output')
    for(const line of turn.type){
      assert.ok(turn.text.includes(line),id+'/'+i+': '+line)
      assert.ok(sameCommand(line,line))
      lines.add(line)
    }
  })
  assert.ok(lines.size>550,'набирают команд: '+lines.size)
  const bad=[...lines].filter(line=>spawnSync('bash',['-n'],{input:line+'\n',encoding:'utf8'}).status)
  assert.deepEqual(bad,[])
})
test('a command goes to the terminal: no guesses, no button instead of typing',()=>{
  for(const id in data)for(const turn of data[id].dialogue)assert.ok(!turn.gap&&!turn.guess,id)
  for(const file of ['pilot.js','reader.js','first-login.js','reader-build.mjs'])
    assert.doesNotMatch(read('school/'+file),/pilot-type|GuessReply|runLabel|now\?\.guess/,file)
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
