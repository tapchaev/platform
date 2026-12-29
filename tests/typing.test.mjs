import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const source=read('school/pilot.js')
const from=source.indexOf('function sameCommand'),to=source.indexOf('function CommandLine')
const {sameCommand,commandHint}=new Function(source.slice(from,to)+';return {sameCommand,commandHint}')()
const html=read('index.html')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))

test('lessons 3 and 4 ask for every command, one line at a time',()=>{
  for(const [id,count] of [[3,16],[4,17]]){
    const asked=data[id].dialogue.filter(t=>t.type)
    assert.equal(asked.length,count)
    for(const turn of asked)for(const line of turn.type){
      assert.ok(turn.text.includes(line),id+': '+line)
      assert.ok(sameCommand(line,line))
      assert.ok(line.length<60,'too long to type: '+line)
    }
  }
  for(const [id,lesson] of Object.entries(data))if(id>4)assert.ok(!lesson.dialogue.some(t=>t.type))
  assert.doesNotMatch(JSON.stringify(data[3].dialogue),/username/)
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
})
