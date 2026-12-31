import test from 'node:test'
import assert from 'node:assert/strict'
import {practiceSession} from './mvp-play-fixture.mjs'

const start=name=>practiceSession(3,name).send

test('№3 · восстановление размеров не должно стирать последний экземпляр другого файла',()=>{
  for(const [name,source,final] of [
    ['Не та папка','src/price.txt','mv src/price.txt docs/'],
    ['Снимок куртки','~/jacket.jpg','cp ~/jacket.jpg assets/images/']
  ])for(const path of ['docs/project_brief.txt','backups/docs/project_brief.txt']){
    const p=practiceSession(3,name)
    p.send('mv '+source+' '+path)
    const next=p.reload()
    assert.match(next.text,/единственн/)
    assert.doesNotMatch(next.text,/\x60cp /)
    assert.equal(next.example,undefined)
    p.click('Вернуть шаг к началу')
    assert.equal(p.send(final).advanced,1)
  }
})

test('№3 · при отказе от cp -i выполненная часть строки остаётся в файлах и истории',()=>{
  for(const answer of ['n','no',''])for(const reload of [false,true]){
    const p=practiceSession(3,'Чтобы не повторилось')
    p.send('mkdir temp && cd docs && pwd && cp -i ~/notes.txt project_brief.txt')
    if(reload)p.reload()
    const done=p.send(answer)
    const {state,log}=p.saved()
    assert.equal(state.cwd,'/home/student/daymayr_project/docs')
    assert.equal(state.files['/home/student/daymayr_project/temp'],null)
    assert.match(log[0].out,/project\/docs/)
    assert.equal(done.advanced,answer?1:0)
    assert.match(state.files[state.cwd+'/project_brief.txt'],/Размеры/)
  }
})

test('№3 · после просмотра запаса путь в ответе терминала остаётся верным из docs',()=>{
  const send=start('Проверь запас')
  send('cd docs')
  assert.match(send('cat project_brief.txt').error,/оригинал.*`\.\.\/backups\/docs`/)
  const list=send('ls ../backups/docs')
  assert.equal(list.advanced,0)
  assert.match(list.error,/`\.\.\/backups\/docs`/)
  assert.equal(send('cat ../backups/docs/project_brief.txt').advanced,1)
})

test('№3 · внутри запаса после ls нужно только имя файла',()=>{
  const send=start('Проверь запас')
  send('cd backups/docs')
  assert.doesNotMatch(send('ls').error,/backups\/docs/)
  assert.equal(send('cat project_brief.txt').advanced,1)
})

test('№3 · вставка двух строк не создаёт папки, ответ объясняет порядок ввода',()=>{
  const send=start('Место для каждой вещи')
  const pasted=send('mkdir src assets\r\nmkdir docs backups')
  assert.equal(pasted.advanced,0)
  assert.match(pasted.error,/по одной команде/i)
  assert.doesNotMatch(send('ls').last.out,/src|assets|docs|backups/)
  assert.equal(send('mkdir src assets').advanced,0)
  assert.equal(send('mkdir docs backups').advanced,1)
})

test('№3 · несколько вставленных строк не подтверждают замену при cp -i',()=>{
  const send=start('Чтобы не повторилось')
  send('cp -i ~/notes.txt docs/project_brief.txt')
  const pasted=send('y\nmkdir wrong')
  assert.match(pasted.error,/только ответ/)
  assert.equal(pasted.advanced,0)
  assert.equal(send('n').advanced,1)
})
