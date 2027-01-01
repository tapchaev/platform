import test from 'node:test'
import assert from 'node:assert/strict'
import {practiceSession as session} from './mvp-play-fixture.mjs'

test('№3 · после переноса заметок терминал и образец помогают вернуть домашнюю копию',()=>{
  const {send}=session(3,'Текст страницы')
  const row=send('mv ~/notes.txt docs/project_brief.txt')
  assert.doesNotMatch(row.error,/началу/)
  assert.match(row.error,/~\/notes\.txt/)
  assert.equal(row.example,'cp docs/project_brief.txt ~/notes.txt')
  assert.equal(send(row.example).step,'Запас')
})

test('№3 · копирование файлов без папки не описывается как переименование',()=>{
  const {send}=session(3,'Запас')
  const row=send('cp -r docs/* backups/')
  assert.equal(row.step,'Запас')
  assert.match(row.error,/папк.*docs/)
  assert.doesNotMatch(row.error,/получил такое имя|началу/)
  assert.equal(send('cp -r docs backups/').step,'Проверь запас')
})

test('№3 · при двух файлах в docs звёздочка по-прежнему копирует только содержимое',()=>{
  const {send}=session(3,'Текст страницы')
  send('cp ~/notes.txt docs/')
  send('cp ~/notes.txt docs/project_brief.txt')
  const row=send('cp -r docs/* backups/')
  assert.equal(row.step,'Запас')
  assert.match(row.error,/папк.*docs/)
  assert.doesNotMatch(row.error,/получил такое имя|началу/)
  assert.equal(send('cp -r docs backups/').step,'Проверь запас')
})

test('№3 · случайный ответ отменяет замену, но не доказывает умение отказаться',()=>{
  const cmd='cp -i ~/notes.txt docs/project_brief.txt'
  for(const answer of ['','pwd','да','нет','nonsense']){
    const {send,reload}=session(3,'Чтобы не повторилось')
    const question=send(cmd)
    assert.equal(question.example,'n')
    assert.match(question.text,/латинск.*Enter/)
    assert.doesNotMatch(question.text,/«нет»|перезагру|стрелка/i)
    const row=send(answer)
    assert.equal(row.step,'Чтобы не повторилось',answer)
    assert.match(row.text,/Файл цел.*ответ.*overwrite.*`n`/i)
    if(answer==='pwd')assert.match(row.text,/`pwd`/)
    assert.doesNotMatch(row.text,/обновлени|Стрелка|эта команда уже/i)
    assert.ok(!row.error)
    assert.equal(row.text.match(/`n`/g).length,1)
    assert.equal(row.example,cmd)
    assert.equal(reload().step,row.step)
    assert.match(send('cat docs/project_brief.txt').log.at(-1).out,/Размеры/)
    send(cmd)
    assert.equal(send('n').step,'Снимок куртки')
  }
})

test('№3 · явный отказ сохраняется, согласие требует восстановления размеров',()=>{
  const cmd='cp -i ~/notes.txt docs/project_brief.txt'
  for(const answer of ['N','no','NO']){
    const {send}=session(3,'Чтобы не повторилось')
    send(cmd)
    assert.equal(send(answer).step,'Снимок куртки')
  }
  const {send}=session(3,'Чтобы не повторилось')
  send(cmd)
  assert.match(send('yes').text,/нет размеров/)
  assert.equal(send('cp backups/docs/project_brief.txt docs/').step,'Чтобы не повторилось')
  send(cmd)
  assert.equal(send('n').step,'Снимок куртки')
})

test('№4 · папка css мешает опыту с переименованием, вместо переноса в себя доступен сброс',()=>{
  const {send,click,reload}=session(4,'Ошибка разработчика')
  send('mkdir css')
  const row=send('mv main.css css')
  assert.equal(row.step,'Ошибка разработчика')
  assert.equal(row.example,undefined)
  assert.match(row.text,/папк.*css.*перен/i)
  assert.equal(reload().example,undefined)
  const fresh=click('Вернуть шаг к началу')
  assert.equal(fresh.example,'mv main.css css')
  assert.equal(send(fresh.example).step,'Куда делся файл')
})

test('№4 · папка css с прошлого шага требует восстановления учебного примера',()=>{
  const {send,click}=session(4,'Страница развалилась')
  send('cd project_alpha && mkdir css && ls')
  assert.equal(click('Восстановить по примеру').example,'mv main.css css')
  assert.equal(send('mv main.css css').step,'Куда делся файл')
})

test('№4 · правильное промежуточное имя цены сохраняется до переноса в prices',()=>{
  const {send,click,reload}=session(4,'Цена пропала')
  assert.doesNotMatch(reload().text,/исчезла со страницы/)
  const row=send('mv price price.txt')
  assert.equal(row.step,'Цена пропала')
  assert.equal(row.bad,false)
  assert.match(row.error,/price\.txt.*prices/)
  assert.doesNotMatch(row.error,/началу|получил такое имя/)
  click('Подсказка')
  assert.equal(click('Показать команду').example,'mv price.txt prices/price.txt')
  assert.equal(send('mv price.txt prices/').step,'Последняя просьба')
})

test('№3 · ошибка выбора cp или mv исправляется на месте без сброса всего шага',()=>{
  for(const [name,wrong,repair,meaning] of [
    ['Логотип','cp ~/logo.png assets/images/','mv ~/logo.png assets/images/',/перене|\bmv\b/],
    ['Не та папка','cp src/price.txt docs/','mv src/price.txt docs/',/перене|\bmv\b/],
    ['Запас','mv docs backups/','cp -r backups/docs .',/копи/],
    ['Перед показом','mv assets backups/','cp -r backups/assets .',/копи/]
  ]){
    const {send}=session(3,name)
    const result=send(wrong)
    assert.equal(result.step,name)
    assert.doesNotMatch(result.error,/началу|заново/)
    assert.match(result.error,meaning)
    assert.notEqual(send(repair).step,name)
  }
})

test('№4 · два переноса с одной опечаткой оставляют понятное объяснение зачёта',()=>{
  const {send}=session(4,'Кнопка не нажимается')
  assert.equal(send('mv script.js analitics.js js/').step,'Кнопка не нажимается')
  const result=send('mv script.js analytics.js js/')
  assert.equal(result.step,'Картинки')
  assert.match(result.error,/результат уже на месте|шаг зачтён/i)
  assert.match(result.log.at(-1).out,/script\.js/)
})

test('№3–4 · при переходе из соседней папки остаётся видна цель нового шага',()=>{
  const read=session(3,'Проверь запас')
  read.send('cd backups/docs')
  const ask=read.send('cat project_brief.txt')
  assert.match(ask.text,/Амина просит/)
  assert.match(ask.text,/daymayr_project/)
  assert.equal(read.send('cp ~/notes.txt ../../docs/project_brief.txt').step,'Размеры пропали')
  const list=session(4,'Проверь дерево папок')
  list.send('ls css js')
  list.send('cd images')
  const icon=list.send('ls')
  assert.match(icon.text,/значок магазина/)
  assert.match(icon.text,/project_alpha/)
  assert.equal(list.send('cp logo.svg ../favicon.svg').step,'Цена пропала')
})

test('№3 · дополнительный флаг -i меняет подсказку на выбор ответа до перезагрузки и после',()=>{
  for(const [name,cmd,next] of [
    ['Безобидная просьба','cp -i ~/notes.txt docs/project_brief.txt','Размеры пропали'],
    ['Размеры пропали','cp -i backups/docs/project_brief.txt docs/','Чтобы не повторилось']
  ]){
    const {send,reload}=session(3,name)
    const prompt=send(cmd)
    assert.match(prompt.text,/`y`.*`n`/)
    const again=reload()
    assert.match(again.text,/`y`.*`n`/)
    assert.equal(again.example,undefined)
    assert.equal(send('y').step,next)
  }
})
