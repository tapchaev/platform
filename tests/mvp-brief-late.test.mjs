import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {byID} from '../lab/pilot/machines.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'
import {editCourse,readLessons} from '../school/course-copy.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {lateInputs,lateSamples,diskStart} from '../school/virtualbox/inputs-late.mjs'
import {chapter11} from '../school/workshops/11.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const course=readLessons(editCourse(read('school/platform.html')))
const lesson=no=>lessons.find(l=>l.no===no)
const desktop=no=>tasks.find(t=>t.no===no)
const given=no=>[...diskStart.get(lesson(no).id)||[],...lateInputs.get(lesson(no).id)||[]].join('\n')
const samples=no=>lateSamples(lesson(no).id,course[lesson(no).id].brief)
const probe=no=>lesson(no).scripts.map(name=>read('lab/pilot/scripts/'+name+'.sh')).join('\n').replaceAll('\\.','.')

// Сверяем данные с текстами проверок. Сами проверки в гостевых системах не запускаем.
function shared(no,...values){
  const checker=probe(no),input=given(no)
  for(const value of values){
    assert.ok(checker.includes(value),'№'+no+' — в проверке нет '+value)
    assert.ok(input.includes(value),'№'+no+' — в задании нет '+value)
  }
}

test('№24–49 · дополнения связаны с той же работой Lab, без команд и повторов условий',()=>{
  for(const [id,lines] of [...lateInputs,...diskStart]){
    const row=lessons.find(l=>l.id===id),task=practiceTask(row)
    assert.ok(row.no>=24&&row.no<=49)
    assert.equal(desktop(row.no).id,id)
    assert.deepEqual(desktop(row.no).scripts,row.scripts)
    const visible=[task.goal,...task.conditions||[],...task.guide?.steps||[],...Object.values(row.checks)]
    for(const text of [...lines,...samples(row.no)]){
      assert.ok(text.trim()&&!visible.includes(text),'№'+row.no+' — '+text)
      assert.doesNotMatch(text,/\?|Подсказка|правильный ответ|^\s*(?:sudo|cat|echo|chmod|chown|rm|mkfs|losetup|pvcreate|gcc|PYEOF|CODE)\b/im)
    }
  }
  for(const no of [24,27,30,43])assert.ok(!lateInputs.has(lesson(no).id))
})

test('№25–29 · три роли, порядок входных папок, имена копий и формат показаний',()=>{
  shared(25,'/srv/samba',byID('net-01').ip,'root:users','root:designers','accountant:accountant',
    '.daymayr-smb','manager','designer1','accountant')
  assert.match(given(25),/username = \[.+\]\npassword = \[.+\]/)
  shared(26,'backup.sh','saad_store_backups','image1.jpg','image2.png','backup_')
  assert.match(given(26),/projects, images, backups/)
  shared(28,'/var/www/saad_store','/var/backups/saad_store','backup.sh','mysqldump','saad_store-backup-')
  for(const no of [26,28])assert.ok(given(no).includes('ГГГГ-ММ-ДД.tar.gz'))
  shared(29,'istore','--help','--mem','--disk','--output','/tmp/my_report.txt','дисков','памяти','CPU','сервисов','Топ-5')
  for(const heading of ['Проверка дисков','Проверка памяти','Загрузка CPU','Проверка сервисов','Топ-5 процессов по RAM']){
    assert.ok(course[lesson(29).id].brief.includes(heading)&&given(29).includes(heading))
  }
  assert.match(given(29),/%.*Load average.*\[число\][\s\S]*ssh.*cron.*PID/)
  assert.match(given(29),/на ВМ.*cron/i)
  assert.ok(given(25).includes('600'))
})

test('№31–34 · безопасная имитация, исходники на C и список пакетов',()=>{
  shared(31,'report.sh','/opt/scripts/cleaner.sh')
  assert.match(given(31),/не удаляй/)
  shared(32,'backup_full.sh')
  assert.match(given(32),/паузы в две секунды/)
  shared(33,'report-generator','/etc/ld.so.conf.d/missing-libs.conf','644')
  const [first,second,main]=samples(33)
  assert.deepEqual([first,second],['void missing1_func(){}','void missing2_func(){}'])
  assert.ok(course[lesson(33).id].brief.includes('\n'+main+'CODE\n'))
  for(const n of [1,2]){
    assert.ok(given(33).includes('libmissing'+n+'.so.'+n))
    assert.ok(main.includes('missing'+n+'_func();'))
  }
  shared(34,'curl','wget','git','htop','unzip','installed_packages.txt')
})

test('№35–42 · снимок, границы учебных носителей и переход между работами на volume-01',()=>{
  for(let no=35;no<=42;no++)assert.ok(diskStart.get(lesson(no).id)[0].includes('снимок выключенной учебной ВМ '+desktop(no).ids[0]))
  shared(37,'/var/lib/daymayr/37.img')
  shared(38,'/var/lib/daymayr/38.img')
  const raid=byID('raid-01')
  assert.deepEqual(raid.disks,[2048,2048])
  assert.ok(given(39).includes('два пустых диска по '+raid.disks[0]/1024+' ГиБ'))
  assert.ok(given(39).includes('Системный диск на '+raid.size+' ГиБ не трогай'))
  for(const no of [40,41]){
    const used=no===40?['/tmp/disk1.img','/tmp/disk2.img','loop10','loop11']:['/tmp/disk41-1.img','/tmp/disk41-2.img','loop12p1','loop13']
    for(const part of ['200 МиБ',...used,'остановись']){
      assert.ok(given(no).includes(part),'№'+no+' — '+part)
    }
  }
  assert.match(given(40),/150 МиБ.*ext4[\s\S]*Сдай работу[\s\S]*зачёт/)
  assert.match(given(41),/отличаются от тренажёра.*Файлы и устройства из №40 оставь/)
  const end=chapter11()[lesson(40).id].end[1]
  assert.doesNotMatch(end,/освободи|понадобятся те же/)
  assert.match(end,/300 МиБ.*№41/)
  assert.doesNotMatch(given(41),/loop1[01]|disk[12]\.img/)
  assert.match(given(34),/Lighttpd/)
  shared(41,'test.txt','saad_store test data')
})

test('№44–48 · существующие кнопки Lab, служебные адреса, номера и разделы аудита',()=>{
  const panel=read('lab/practice-only/desktop/panel.html')
  for(const no of [45,47,48]){
    assert.ok(desktop(no).prepare&&given(no).includes('Подготовить задачу'))
  }
  for(const no of [47,48])for(const vm of desktop(no).ids)assert.ok(given(no).includes(byID(vm).ip))
  for(const no of [36,38,39,49]){
    assert.ok(desktop(no).restartCheck&&given(no).includes('Перезапустить и проверить'))
  }
  for(const name of ['Подготовить задачу','Подключить телефоны','Перезапустить и проверить','Открыть сервис'])assert.ok(panel.includes(name))
  assert.match(given(44),/Подключить телефоны.*127\.0\.0\.1:5070.*UDP/)
  assert.ok(given(45).includes(lesson(45).installer))
  assert.match(given(45),/~\/pbx[\s\S]*1 → 202.*2 → 203/)
  shared(46,'audit/audit.sh','audit_report_','Имя хоста','IP-адреса','Версия ОС','Процессор',
    'Оперативная память','Дисковое пространство','Uptime и нагрузка')
  assert.ok(given(46).includes('ГГГГ-ММ-ДД_чч-мм-сс.txt'))
  assert.match(given(46),/Сохрани.*mail-01.*до настройки.*повтор/i)
  assert.ok(given(47).includes(desktop(47).url))
  assert.ok(given(47).includes('~/.daymayr-zabbix')&&read('lab/pilot/scripts/zserver.sh').includes('/home/student/.daymayr-zabbix'))
  shared(47,'mariadbd','mysqld','zabbix-agent','proc.num')
  shared(48,'/var/videoarchive/incoming','/var/videoarchive/converted','/var/log/video_converter_errors.log','videoarchive.incoming.size')
  const [python]=samples(48)
  assert.ok(course[lesson(48).id].brief.includes('\n'+python+'PYEOF\n'))
  assert.match(python,/^#!\/usr\/bin\/env python3\n[\s\S]*time\.sleep\(10\)\n$/)
  assert.match(given(48),/учебные папки.*разными именами/)
})

test('№33 и 48 · при повреждении исходника не подставляется код из ответов учителя',()=>{
  for(const [no,end] of [[33,'CODE'],[48,'PYEOF']]){
    const {id}=lesson(no),brief=course[id].brief
    assert.throws(()=>lateSamples(id,''),/исходник/)
    const incomplete=brief.replace('\n'+end+'\n','\n')+'\n## Что прислать на проверку\n'+brief
    assert.throws(()=>lateSamples(id,incomplete),/исходник/)
  }
})

test('№49 · проверяемая разметка, поля и имена журналов без паролей из примера',()=>{
  shared(49,'/var/www/daymayr/index.php','ip_address','visit_time','page','<h1>DAYMAYR Boutique</h1>',
    'Осенняя коллекция','Всего визитов:','/var/log/nginx/daymayr_access.log','/var/log/nginx/daymayr_error.log','www-data')
  assert.match(given(49),/id, ip_address, visit_time и page/)
  assert.deepEqual(samples(49),[])
  assert.doesNotMatch(given(49),/pass(word)?\s*=|CREATE USER|GRANT |INSERT INTO/i)
})
