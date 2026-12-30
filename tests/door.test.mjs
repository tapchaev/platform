import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {draw} from '../school/zahod/persona.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const console_=read('lab/pilot/desk/console.js'),app=read('lab/pilot/app.js'),ui=read('school/virtualbox/ui.js'),door=read('school/virtualbox/passage.js')

test('наружу выводит только сам ученик: exit и Ctrl+D, но не обрыв и не перезагрузка',()=>{
  const goodbye=new Function('return '+console_.match(/const goodbye=(.+)/)[1])()
  for(const tail of ['$ exit\r\nlogout\r\nConnection to 127.0.0.1 closed.\r\n','student@linux-01:~$ \r\nlogout\r\n','logout'])assert.match(tail,goodbye)
  for(const tail of ['Connection to 127.0.0.1 closed by remote host.\r\nConnection to 127.0.0.1 closed.\r\n','$ echo logout\r\nlogout\r\nstudent@linux-01:~$ ','client_loop: send disconnect: Broken pipe\r\n','$ man logout'])assert.doesNotMatch(tail,goodbye)
})
test('ноутбук рисуется только там, где он нужен',()=>{
  assert.match(draw({laptop:true}),/pz-lid/)
  assert.doesNotMatch(draw(),/pz-lid/)
})
test('страница, панель и терминал говорят об одних и тех же событиях',()=>{
  for(const event of ['enter','bar'])assert.ok(app.includes("tell('"+event+"'")&&ui.includes("msg.event==='"+event+"'"),event)
  for(const action of ['link','left'])assert.ok(console_.includes("channel('"+action+"')")&&ui.includes("msg.action==='"+action+"'"),action)
  assert.ok(ui.includes("'daymayr.lab.left'")&&app.includes("'daymayr.lab.left'"))
  assert.ok(ui.includes("'daymayr.desk.focus'")&&console_.includes("'daymayr.desk.focus'"))
})
test('вход не держит дольше сервера: заставку можно пропустить, при спокойном режиме её нет',()=>{
  assert.match(door,/if\(still&&!first\|\|!fits\(bar\)\)return/)
  assert.match(door,/onkeydown/);assert.match(door,/onclick/)
  // Кавычки и id приходят из курса, но в разметку журнала попадают только экранированными.
  assert.match(app,/logLine\(html\(line/)
})
