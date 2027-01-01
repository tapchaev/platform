import test from 'node:test'
import assert from 'node:assert/strict'
import {playLessons,playShell,playState} from '../school/play-lessons.mjs'
import {practiceSession} from './mvp-play-fixture.mjs'

for(const [id,index,bad] of [
  [3,2,'mkdir (src assets docs backups)'],
  [4,6,'mv ./script.js ./analytics.js js/ && ls (js)'],
  [4,6,'mv script.js analytics.js js/ && mkdir ('],
  [4,6,'mv script.js analytics.js js/ && pwd )']
]){
  const lesson=playLessons[id],step=lesson.steps[index]
  test('№'+id+' · ошибка синтаксиса оставляет все файлы на месте · '+bad,()=>{
    const start=playState(lesson,index),p=practiceSession(id,step.name)
    assert.equal(playShell(start,bad),null)
    const attempt=p.send(bad)
    assert.equal(attempt.advanced,0)
    assert.equal(p.reload().advanced,0)
    assert.deepEqual(p.saved().state,start)
    assert.equal(p.send(step.cmd).advanced,1)
  })
}

test('№3 · скобки в имени в кавычках допустимы',()=>{
  const state=playState(playLessons[3],2)
  for(const name of ["'папка (1)'",'"папка (1)"']){
    const result=playShell(state,'mkdir '+name)
    assert.equal(result.ok,true)
    assert.equal(result.state.files[state.cwd+'/папка (1)'],null)
  }
})

test('№4 · для переименованного файла достаточно одного переноса',()=>{
  const p=practiceSession(4,playLessons[4].steps[6].name)
  p.send('mv analytics.js js/')
  const second=p.send('mv script.js js_backup')
  assert.equal(second.advanced,0)
  assert.match(second.error,/js_backup/)
  assert.doesNotMatch(second.error,/Вернуть шаг|начать заново|сброс/i)
  assert.equal(p.reload().advanced,0)
  assert.equal(p.send('mv js_backup ./js/script.js').advanced,1)
})

const offer=p=>{
  const view=p.reload()
  if(view.example)return view.example
  p.click('Подсказка')
  return p.click('Показать команду').example
}
for(const [n,left,right,dir] of [[6,'script.js','analytics.js','js'],[7,'logo.svg','background.jpg','images']]){
  for(const [a,b] of [[left,right],[right,left]]){
    const open=()=>practiceSession(4,playLessons[4].steps[n].name)
    test('№4 · не потерять файлы при обмене именами · '+a,()=>{
      const p=open()
      p.send('mv '+a+' '+dir+'/'+b)
      p.send('mv '+b+' '+dir+'/'+a)
      const payloads=new Set(Object.values(p.saved().state.files))
      for(let i=0;i<3;i++){
        const command=offer(p)
        assert.ok(command,'Ожидался безопасный способ исправить перестановку')
        const next=p.send(command)
        assert.deepEqual(new Set(Object.values(p.saved().state.files)),payloads,command)
        if(next.advanced)return
      }
      assert.fail('После трёх переносов оба файла должны оказаться на месте')
    })
    test('№4 · подсказка называет нужный файл · '+a,()=>{
      const p=open()
      assert.doesNotMatch(p.send('cp '+a+' запас').error||'',/Вернуть шаг|получил такое имя/)
      const row=p.send('mv '+a+' '+dir+'/other')
      assert.ok(row.error.includes(a)&&!row.error.includes(b),row.error)
    })
  }
}

const refusal=()=>practiceSession(3,'Чтобы не повторилось')
test('№3 · кавычки вокруг копии в домашней папке не мешают восстановлению',()=>{
  const p=refusal()
  p.send('cp docs/project_brief.txt ~/v2')
  p.send('cp ~/notes.txt backups/docs/project_brief.txt')
  p.send('cp ~/notes.txt docs/project_brief.txt')
  const {text}=p.reload()
  const [command]=text.match(/cp [^`]+/)||[]
  assert.ok(command,text)
  assert.ok(p.send(command).last.bad!==true)
  assert.match(p.send('cat docs/project_brief.txt').last.out,/Размеры/)
})
test('№3 · третья копия не даёт разрешения затирать единственный файл цены',()=>{
  const p=practiceSession(3,playLessons[3].steps[13].name)
  p.send('cp docs/project_brief.txt prev')
  p.send('cp ~/notes.txt backups/docs/project_brief.txt')
  p.send('mv src/price.txt docs/project_brief.txt')
  const view=p.reload()
  assert.match(view.text,/единственн/)
  assert.doesNotMatch(view.text,/cp .*prev/)
})
for(const [id,index,commands] of [
  [3,12,['mv assets/images/logo.png assets/images/jacket.jpg']],
  [4,6,['mv logo.svg js/script.js']],
  [4,6,['mv script.js js/','mv logo.svg js/analytics.js']],
  [4,9,['mv js/analytics.js favicon.svg']]
]){
  test('Подсказка не затирает чужой файл · '+commands.join(' / '),()=>{
    const p=practiceSession(id,playLessons[id].steps[index].name)
    for(const cmd of commands)p.send(cmd)
    const payloads=new Set(Object.values(p.saved().state.files).filter(Boolean))
    for(let i=0;i<4;i++){
      const command=offer(p)
      assert.ok(command,'Требуется выполнимый пример для восстановления')
      const next=p.send(command)
      const after=new Set(Object.values(p.saved().state.files))
      for(const value of payloads)assert.ok(after.has(value),command)
      if(next.advanced)return
    }
    assert.fail('Учебный пример должен приводить к следующему заданию')
  })
}
test('№3 · третья копия размеров пригодна после двух замен и возврата в урок',()=>{
  const p=refusal()
  p.send("cp docs/project_brief.txt 'лето (2)'")
  p.send('cp ~/notes.txt backups/docs/project_brief.txt')
  p.send('cp ~/notes.txt docs/project_brief.txt')
  const view=p.reload()
  assert.match(view.text,/cp 'лето \(2\)' docs\/project_brief\.txt/)
  assert.equal(p.send("cp 'лето (2)' docs/project_brief.txt").advanced,0)
  p.send('cp docs/project_brief.txt backups/docs/')
  p.send('cp -i ~/notes.txt docs/project_brief.txt')
  assert.equal(p.send('n').advanced,1)
})
test('№3 · после перехода в docs повторять нужно лишь команду cp',()=>{
  const p=refusal()
  p.send('cd docs && cp -i ~/notes.txt project_brief.txt')
  const retry=p.send('pwd')
  assert.match(retry.text,/Файл цел/)
  assert.equal(retry.example,'cp -i ~/notes.txt project_brief.txt')
  assert.equal(p.send(retry.example).example,'n')
  assert.equal(p.send('n').advanced,1)
})
test('№3 · если копия заметок уцелела, подсказка возвращает их без сброса',()=>{
  const p=refusal()
  p.send('cp ~/notes.txt ~/a')
  p.send('cp -i docs/project_brief.txt ~/notes.txt')
  p.send('y')
  const restored=p.reload()
  assert.doesNotMatch(restored.text,/ерни шаг|восстанови/i)
  assert.match(restored.example,/^cp .*a .*notes\.txt$/)
  assert.equal(p.send(restored.example).advanced,0)
  p.send('cp -i ~/notes.txt docs/project_brief.txt')
  assert.equal(p.send('n').advanced,1)
})
test('№3 · во время восстановления по cp -i нужен ответ на вопрос, даже после обновления',()=>{
  const p=refusal()
  p.send('cp -i ~/notes.txt docs/project_brief.txt')
  p.send('y')
  p.send('cp -i backups/docs/project_brief.txt docs/')
  const current=p.reload()
  assert.match(current.text,/`y`.*`n`/)
  assert.doesNotMatch(current.text,/Выполни `cp|откажись/i)
  assert.equal(current.example,undefined)
  assert.equal(p.send('y').advanced,0)
  p.send('cp -i ~/notes.txt docs/project_brief.txt')
  assert.equal(p.send('n').advanced,1)
})

test('№4 · cat должен показать стили именно из css при чтении, а не из соседней копии',()=>{
  for(const bad of ['cat css spare','cat css && cat spare','cat css spare && cp spare css','cat spare && cp spare css && ls']){
    const p=practiceSession(4,'Куда делся файл')
    p.send('cp css spare')
    p.send('cp logo.svg css')
    assert.equal(p.send(bad).advanced,0,bad)
    assert.equal(p.reload().advanced,0)
    p.send('cp spare css')
    assert.equal(p.send('cat spare css').advanced,1)
  }
})

test('№3 и №4 · неверная запись после отказа в середине не выполняет и первую команду',()=>{
  for(const [id,index] of [[3,2],[4,6]]){
    const lesson=playLessons[id],step=lesson.steps[index],start=playState(lesson,index)
    const prefix=step.cmd+' && ls missing'
    for(const tail of ['ls "|"', 'ls "', "ls '", 'ls |', 'ls &', 'ls >', 'ls (', 'ls a"b"', 'ls && ']){
      const p=practiceSession(id,step.name)
      const line=prefix+' && '+tail
      assert.equal(playShell(start,line),null,line)
      assert.equal(p.send(line).advanced,0,line)
      assert.deepEqual(p.saved().state,start)
    }
    const partial=playShell(start,prefix)
    assert.equal(partial.ok,false)
    assert.equal(partial.changed,true)
  }
})

test('№3 и №4 · при верном тексте из другой копии подсказка объясняет, почему шаг остался',()=>{
  for(const id of [3,4]){
    const step=playLessons[id].steps.find(s=>s.read),p=practiceSession(id,step.name)
    const source=step.cmd.slice(4)
    p.send('cp '+source+' spare')
    const result=p.send('cat spare')
    assert.equal(result.advanced,0)
    assert.match(result.error,/Текст совпал.*другой файл/)
    assert.equal(p.send(step.cmd).advanced,1)
  }
})

test('№4 · в самостоятельном задании после первой части подсказываем цель, не решение',()=>{
  const task=playLessons[4].steps.at(-1)
  for(const [first,last] of [['mv ~/sale.js js/','cp ~/coat.jpg images/'],['cp ~/coat.jpg images/','mv ~/sale.js js/']]){
    const p=practiceSession(4,task.name)
    const result=p.send(first)
    assert.equal(result.advanced,0)
    assert.match(result.text,/на месте/)
    assert.doesNotMatch(result.text,/Скопируй|Перенеси|\bcp\b|\bmv\b/)
    assert.equal(p.send(last).advanced,1)
  }
})

for(const [folder,stepName] of [['docs','Запас'],['assets','Перед показом']]){
  for(const place of ['backup','src/',"'copy (1)'",'~/spare','./-files']){
    test('№3 · после возврата можно вернуть '+folder+' из '+place+' и закончить копирование',()=>{
      const p=practiceSession(3,stepName)
      p.send('mv '+folder+' '+place)
      p.reload()
      p.click('Подсказка')
      const row=p.click('Показать команду')
      assert.match(row.example,/^mv /)
      const next=p.send(row.example)
      assert.equal(next.advanced,0)
      assert.equal(next.last.bad,false)
      assert.equal(next.example,'cp -r '+folder+' backups/')
      assert.equal(p.send(next.example).advanced,1)
    })
  }
}
