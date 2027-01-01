import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {lessons} from '../lab/pilot/lessons.mjs'
import {byID} from '../lab/pilot/machines.mjs'
import {editCourse,readLessons} from '../school/course-copy.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {earlyInputs,earlySamples,earlyStart} from '../school/virtualbox/inputs-early.mjs'

const file=path=>new URL('../'+path,import.meta.url)
const ox=readLessons(editCourse(readFileSync(file('school/platform.html'),'utf8')))
const lesson=no=>lessons.find(l=>l.no===no)
const samples=({id})=>earlySamples(id,ox[id].brief)
const given=no=>[...earlyStart.get(lesson(no).id)||[],...earlyInputs.get(lesson(no).id),...samples(lesson(no))].join('\n')
const script=name=>file('lab/pilot/scripts/'+name+'.sh')

// Сверяем только фиксированные имена и значения. Состояние ВМ здесь неизвестно.
function shared(no,...values){
  const checker=lesson(no).scripts.map(name=>readFileSync(script(name),'utf8')).join('\n').replaceAll('\\.','.')
  const text=given(no)
  for(const value of values){
    assert.ok(checker.includes(value),'№'+no+' — в проверке нет '+value)
    assert.ok(text.includes(value),'№'+no+' — в данных нет '+value)
  }
}

test('Дополнения привязаны к ID, без повторов условий, команд и ответов',()=>{
  for(const [id,lines] of [...earlyInputs,...earlyStart]){
    const l=lessons.find(row=>row.id===id)
    assert.ok(l.no>=5&&l.no<=23)
    const task=practiceTask(l)
    const shown=[task.goal,...task.conditions||[],...task.guide?.steps||[],...Object.values(l.checks)]
    for(const text of [...lines,...samples(l)]){
      assert.ok(text.trim()&&!shown.includes(text),'№'+l.no+' — '+text)
      assert.doesNotMatch(text,/\?|Секретный код|Подсказка|^\s*(?:sudo|cat|echo|grep|awk|tar|chmod|chown|ln|mkdir|rm|EOF)\b/im)
    }
  }
  for(const no of [8,14,15,19]){
    assert.ok(!earlyInputs.has(lesson(no).id))
    assert.deepEqual(samples(lesson(no)),[])
  }
})

test('№5–13 и 16 дают названия и форматы, на которые опираются проверки',()=>{
  shared(5,'/home/d.ivanov/catalog','projects','images','styles','site1','site2')
  shared(6,'/usr/local/bin/backup_script','/srv/data','data.conf.backup','backup_dir=/var/backups','retention_days=7')
  assert.match(given(6),/^backup_dir=\/var\/backups\nretention_days=7$/m)
  const form=given(7).split('\n').filter(line=>line.startsWith('Шаг '))
  assert.deepEqual(form.map(line=>line.split(':')[0]),['Шаг 1','Шаг 2','Шаг 3','Шаг 4'])
  assert.match(form[3],/^Шаг 4: N файлов в \/var\/log$/)
  shared(9,'new_hr_report.txt','заблокирован')
  shared(10,'/var/www/daymayr-project','web-team','settings.php','600')
  shared(11,'/srv/secret_chat','message_1.txt','/etc/profile.d/secret_agents_umask.sh')
  shared(12,'code/app.py','/home/intern_max','.profile','.bashrc')
  assert.match(given(13),/apt.*«\/»/i)
  shared(16,'/var/www/client/html','/etc/nginx/sites-available/client.conf','/etc/nginx/sites-enabled','default')
})

test('№17 сохраняет исходные четыре строки и содержимое каждого старого журнала',()=>{
  const l=lesson(17),[access,...files]=samples(l)
  shared(17,'/var/log/nginx','warnings.log','old_logs','archived_logs.tar.gz','access.log.1.gz','access.log.2.gz','error.log.1.gz')
  const rows=access.trimEnd().split('\n')
  assert.equal(rows.length,4)
  for(const row of rows)assert.ok(ox[l.id].brief.includes('"'+row+'"'))
  assert.match(access,/WARNING slow response\n/)
  assert.match(access,/WARNING timeout\n/)
  assert.equal(files.length,3)
  for(const line of files){
    const [,name,body]=line.match(/^([\w.]+\.gz) — «(.+)»$/)
    assert.ok(ox[l.id].brief.includes('"'+body+'" | gzip > /var/log/nginx/'+name))
  }
})

test('№18 даёт только девять исходных запросов, включая повторные обращения робота',()=>{
  const l=lesson(18),[log]=samples(l)
  shared(18,'access.log','crawler_ips.txt','CrawlerBot','/docs/secret.pdf','.jpeg')
  assert.ok(ox[l.id].brief.includes('\n'+log+'EOF\n'))
  assert.equal(log.match(/\n/g).length,9)
  const rows=log.trimEnd().split('\n')
  assert.equal(rows.filter(row=>/\/secret\.pdf /.test(row)).length,3)
  const robots=rows.filter(row=>row.includes('CrawlerBot')).map(row=>row.split(' ')[0])
  assert.ok(robots.length>new Set(robots).size)
  assert.ok(rows.some(row=>row.split(' ')[6].endsWith('.jpeg')))
})

test('№18 с форматом GNU wc проходит только проверка входного файла, без готовых отчётов',{skip:process.platform==='win32'},t=>{
  const dir=mkdtempSync(join(tmpdir(),'daymayr-log-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const [raw]=samples(lesson(18))
  // В macOS wc -l выравнивает число пробелами. В учебной Ubuntu их нет.
  const setup=process.platform==='darwin'?'wc(){ command wc "$@" | sed "s/^ *//"; }\n':''
  const input=setup+readFileSync(script('check18'),'utf8')
  const check=log=>{
    writeFileSync(join(dir,'access.log'),log)
    return execFileSync('/bin/bash',['--noprofile','--norc'],{
      input,cwd:dir,encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',HOME:dir,LC_ALL:'C'}
    }).trim()
  }
  assert.equal(check(raw),'source')
  assert.equal(check(raw.trimEnd()),'')
})

test('№20–23 используют адреса и роли машин Lab, включая переставленные работы 21 и 22',()=>{
  shared(20,byID('net-01').ip,'192.168.56.10','192.168.56.21')
  assert.match(given(20),/net-01.*56\.168\.192\.in-addr\.arpa[\s\S]*client-01/)
  shared(21,'LISTEN',byID('client-01').ip)
  shared(22,'/var/www/html','wordpress_db','wp_','127.0.0.1:48021')
  assert.ok(given(22).includes(lesson(22).url))
  shared(23,'test_admin','/var/www/test_daymayr',byID('access-01').ip)
  assert.match(given(23),/access-01[\s\S]*SSH до включения UFW.*client-01/)
})
