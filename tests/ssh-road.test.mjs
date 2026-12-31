import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {machines} from '../lab/pilot/machines.mjs'
import {dir} from '../lab/pilot/vbox.mjs'
import {homedir} from 'node:os'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')

// The course shows the student a command to try in an ordinary terminal.
// It has to be the command the laboratory really runs.
test('the SSH command in the course matches the laboratory',()=>{
  const seed='~'+dir.slice(homedir().length)+'/seed/'
  for(const file of ['school/virtualbox/plan.js','lab/pilot/desk/console.js'])assert.ok(read(file).includes(seed),file)
  const agent=read('lab/pilot/vbox.mjs')
  assert.match(agent,/seedroot=path\.join\(dir,'seed'\)/)
  assert.match(agent,/privateKey=m=>path\.join\(seed\(m\),'key'\)/)
  assert.match(agent,/'labssh,tcp,127\.0\.0\.1,'\+m\.port\+',,22'/)
})
test('every machine in the course inventory carries its own port',()=>{
  const list=JSON.parse(read('index.html').match(/labInventory=(\{"machines":\[.*?\]),"company"/)[1]+'}').machines
  assert.equal(list.length,machines.length)
  assert.equal(new Set(list.map(m=>m.port)).size,machines.length)
  for(const m of list)assert.equal(m.port,machines.find(x=>x.id===m.id).port)
})
test('the real terminal names the server and explains where commands run',()=>{
  const page=read('lab/pilot/desk/console.html'),code=read('lab/pilot/desk/console.js')
  for(const id of ['who','where','how','line','hint'])assert.ok(page.includes('id="'+id+'"'),id)
  assert.match(code,/SSH · Команды выполняются на этой виртуальной машине/)
  assert.match(page,/VirtualBox.*hostname/)
  assert.match(page,/exit.*продолжает работать.*Выключить/)
  assert.doesNotMatch(code,/readFile|PRIVATE KEY/)
})
