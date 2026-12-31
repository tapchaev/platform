import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {works} from '../school/path.mjs'
import * as recall from '../school/recall.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {fullLpicBank} from '../school/review/lpic.mjs'

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const html=read('index.html')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={name:')))
// Номера в этом файле — постоянные номера работ, а не место урока в курсе.
const lesson=n=>data[works[n-1]]
const lab=n=>lessons.find(l=>l.n===n)
const check=recall.createChecker(recall.changes)

test('9 · одна команда на каждый логин с точкой, пароль задаёт ученик',()=>{
 const {brief,homework}=lesson(9)
 for(const login of ['zarema.m','timur.a']){
  const cmd='sudo adduser --allow-bad-names '+login
  assert.ok(brief.includes(cmd),cmd)
  assert.ok(JSON.stringify(homework).includes(cmd)||homework.steps[0].some(Number.isInteger))
 }
 assert.doesNotMatch(brief+JSON.stringify(homework),/12345|chpasswd/)
})
test('15 · оба unit-файла указывают пользователя, папку и исходный порт',()=>{
 const files=lesson(15).brief.match(/\[Service\][\s\S]*?(?=\[Install\])/g)
 assert.equal(files.length,2)
 for(const file of files)for(const option of ['User=www-data','WorkingDirectory=/var/www/html','ExecStart=/usr/bin/python3 -m http.server 8080','Restart=on-failure'])assert.ok(file.split('\n').includes(option),option)
})
test('16 · копируемый пример действительно содержит объявление UTF-8',()=>{
 const page=lesson(16).brief.split('\n').find(line=>line.includes('/var/www/client/html/index.html'))
 assert.match(page,/<meta charset="UTF-8">.*Сайт клиента работает!/)
})
test('17 · sudo требуется у того процесса, который открывает access.log',()=>{
 for(const cmd of ['wc -l access.log','wc --lines /var/log/nginx/access.log','wc -l < access.log','sudo wc -l < access.log','cat access.log | wc -l','cat access.log|sudo wc --lines']){
   const got=check(17,cmd)
   assert.equal(got.ok,false,cmd)
   assert.match(got.error,/Permission denied/)
   if(cmd.startsWith('cat')) assert.match(got.error,/\n0\n/)
 }
 for(const cmd of ['sudo wc -l access.log','sudo wc --lines ./access.log','sudo wc -l /var/log/nginx/access.log','sudo cat access.log | wc -l'])assert.equal(check(17,cmd).ok,true,cmd)
 assert.equal(check(17,'sudo wc -l error.log').ok,false)
})
test('Samba, Nginx и LVM · права учитываются для проверенных вариантов',()=>{
 for(const [id,cmd] of [[6,'nginx -t'],[25,'lvs']]){
  assert.ok(recall.matchesPractice(id,cmd,cmd))
  assert.ok(recall.matchesPractice(id,' sudo   '+cmd+' ',cmd))
  assert.ok(!recall.matchesPractice(id,'sudo '+cmd+' ; id',cmd))
  assert.ok(!recall.matchesPractice(id,'sudo sudo '+cmd,cmd))
 }
 assert.ok(recall.matchesPractice(7,'sudo systemctl is-active smbd','systemctl is-active smbd'))
 assert.ok(!recall.matchesPractice(7,'sudo systemctl restart smbd','systemctl is-active smbd'))
 assert.equal(check(20,'sudo nginx -t').ok,true)
})
test('22 · установку traceroute объясняем до запуска трассировки',()=>{
 const steps=JSON.stringify(lesson(22).homework.steps)
 assert.match(steps,/command -v traceroute.*apt install.*traceroute/)
 assert.ok(lab(22).steps.join(' ').includes('traceroute'))
})
test('29 и 33 · имена процесса и службы различаются',()=>{
 const a=lesson(29).brief,b=lesson(33).brief
 assert.equal((a.match(/local services=\("ssh" "cron"\)/g)||[]).length,2)
 assert.match(a,/LoadState/)
 assert.match(a,/not-found/)
 assert.match(a,/inactive/)
 assert.match(b,/grep sshd/)
 assert.match(b,/systemctl status ssh --no-pager/)
 assert.doesNotMatch(b,/systemctl status sshd/)
})
test('43 · имена страниц известны из домашки и подсказки лаборатории',()=>{
 for(const text of [JSON.stringify(lesson(43).homework),lab(43).steps.join(' ')])
  for(const name of ['/var/www/blog','index.html','about.html','contact.html','/tmp/blog_backup.tar.gz'])assert.ok(text.includes(name),name)
})
test('45 · в лаборатории есть отдельный этап ожидания и признак готовности FreePBX',()=>{
 const t=lab(45)
 assert.equal(t.installer,'https://github.com/FreePBX/sng_freepbx_debian_install')
 assert.ok(t.steps.some(s=>s.includes('2 ч')&&s.includes('32 мин')))
 assert.match(t.steps.join(' '),/Установлен FreePBX, Asterisk активен/)
})
test('48 · за открытый файл в редакторе работа конвертера не засчитывается',()=>{
 const key='proc.num[python3,,,video_converter.py]'
 for(const text of [lesson(48).brief,JSON.stringify(lesson(48).homework),lab(48).steps.join(' '),read('lab/pilot/scripts/check48-monitor-01.sh')]){
  assert.ok(text.includes(key))
  assert.doesNotMatch(text,/proc\.num\[(?:,,,)?video_converter\.py\]|proc\.num\[%video_converter/)
 }
 assert.ok(JSON.stringify(lesson(48).homework).includes('last(/VideoConverter Monitor/'+key+')=0'))
})
test('LPIC-1 · путь и условие есть в вопросе до ответа',()=>{
 assert.equal(fullLpicBank.length,125)
 for(const [id,match,answer] of [['102.54',/~\/\.ssh\/id_ed25519.*ssh-agent\?$/,'ssh-add ~/.ssh/id_ed25519'],['102.55',/~\/\.ssh.*authorized_keys.*исполняемым\?$/,'700 и 600']]){
   const item=fullLpicBank.find(q=>q.id===id)
   assert.match(item.question,match)
   assert.equal(item.answer,answer)
   assert.ok(item.options.includes(answer))
   assert.doesNotMatch(item.why,/\?$|^\/\.ssh/)
 }
})
test('9 · те же правила для аккаунтов в диалоге',()=>{
 const turns=lesson(9).dialogue.map(t=>t.text).join('\n')
 for(const login of ['aslan.a','leila.m','said.i'])assert.ok(turns.includes('adduser --allow-bad-names '+login))
 assert.doesNotMatch(turns,/12345/)
})
test('15 · папка создаётся до запуска, чужая страница остаётся на месте',()=>{
 const text=lesson(15).brief
 assert.ok(text.includes('sudo mkdir -p /var/www/html')&&text.includes('! -e /var/www/html/index.html'))
})
test('29 · в ответе приведён весь исходный скрипт',()=>{
 const text=lesson(29).brief
 const body=text.split("<< 'SCRIPT'\n")[1].split('\nSCRIPT')[0]
 assert.ok(body.startsWith('#!/bin/bash')&&body.endsWith('fi'))
 assert.equal(text.split(body).length,3)
})
test('22, 29 и 43 · рядом с временными файлами есть путь восстановления',()=>{
 for(const [n,names] of [[22,['test_download.html','network_summary.txt']],[29,['my_report.txt']],[43,['blog_backup.tar.gz']]]){
  const steps=JSON.stringify(lesson(n).homework.steps)
  assert.match(steps,/после перезагрузки/i)
  for(const name of names)assert.ok(steps.includes('/tmp/'+name),name)
 }
})
test('49 · пауза для Nginx и две проверки с разной целью',()=>{
 assert.match(JSON.stringify(lesson(49).homework),/сразу увидел 200.*повтори запрос.*правило перенаправления/)
 const l=lab(49)
 assert.equal(l.command,'curl -4ksS https://daymayr.test/')
 assert.equal(l.diagnostic.command,'curl -sk --resolve daymayr.test:443:127.0.0.1 https://daymayr.test/')
 assert.match(l.diagnostic.note,/напрямую/)
 assert.equal(Object.keys(l.checks).length,10)
})
