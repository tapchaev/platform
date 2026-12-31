import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// Use the same closure as the embedded chapter, with an empty progress book.
const source=readFileSync(new URL('../school/first-login.js',import.meta.url),'utf8')
const chapter=Function('localStorage',source.replace('return {Page,near,','return {Page,near,initial,attempt,replay,units,')+'\nreturn createChapter')({getItem:()=>null})
const {initial,attempt,replay,units,passed}=chapter({createElement(){}},()=>[],{history:[]})
const start=['ls','cd sites','mkdir catalog','cd catalog','pwd']
const project='/home/student/sites/catalog'

test('вводный урок · повторный просмотр текущей папки не является ошибкой',()=>{
  const ready=replay(2,[...start,'mkdir images'])
  for(const cmd of ['ls','ls .','ls -l ~/sites/catalog/']){
    const s=attempt(ready,cmd)
    assert.equal(s.error,'')
    assert.match(s.log.at(-1).out,/images/)
    assert.equal(s.cwd,project)
    assert.equal(s.step,ready.step)
    assert.match(s.feedback,/зайди/i)
    assert.deepEqual(s.commands,ready.commands)
  }
  assert.equal(attempt(ready,'ls images').log.at(-1).out,'')
  const s=attempt(ready,'ls imagse')
  assert.match(s.log.at(-1).out,/imagse.*No such file/)
  assert.match(s.error,/папк/i)
  assert.ok(passed(2,[...start,'mkdir images','ls','cd ./images/','pwd -P']))
})
test('вводный урок · тренажёр честно останавливает опечатку и отличает ошибку пути',()=>{
  const sites=replay(2,start.slice(0,2)),typo=attempt(sites,'mkdir catlog')
  assert.match(typo.error,/тренажёр/i)
  assert.match(typo.error,/Linux/)
  assert.deepEqual(typo.dirs,sites.dirs)
  assert.equal(typo.step,sites.step)
  assert.match(attempt(sites,'mkdir absent/catalog').log.at(-1).out,/No such file/)
  assert.match(attempt(sites,'cd ..').error,/остановил переход/)
  assert.match(attempt(sites,'cd ../..').error,/выше/)
  assert.doesNotMatch(JSON.stringify(units[1]),/справа/)
  assert.equal(attempt(typo,'mkdir catalog').step,3)
})
test('вводный урок · проверки и повторные cd не исчерпывают лимит сохранённых команд',()=>{
  let s=replay(2,[...start,'mkdir images'])
  const exists=attempt(s,'mkdir images')
  assert.match(exists.log.at(-1).out,/File exists/)
  assert.equal(attempt(s,'mkdir -p images').error,'')
  s=attempt(s,'cd images')
  for(let i=0;i<15;i++)s=attempt(s,'cd .')
  assert.equal(s.cwd,project+'/images')
  assert.ok(passed(2,attempt(s,'pwd').commands))
  assert.ok(passed(2,['ls','cd sites','mkdir portfolio','cd portfolio','pwd','mkdir images','cd images','pwd']))
  assert.ok(passed(1,['hostname','whoami','pwd','hostname']))
  assert.equal(attempt(initial(2),'ls').step,1)
})

test('границы учебного дерева не выдают за отсутствие реальной папки',()=>{
  const sites=replay(2,start.slice(0,2))
  for(const cmd of ['ls /home','ls /etc','mkdir /etc/catalog','cd /etc']){
    const r=attempt(sites,cmd)
    assert.match(r.error,/тренажёр/i,cmd)
    assert.deepEqual(r.log,sites.log,cmd)
    assert.deepEqual(r.dirs,sites.dirs,cmd)
  }
})

test('вводный урок · кавычки вокруг имени допустимы, внутри них дом не раскрывается',()=>{
  const valid=['ls "."','cd "sites"',"mkdir 'catalog'",'cd "./catalog"','pwd','mkdir "images"','cd images','pwd']
  assert.ok(passed(2,valid))
  assert.equal(attempt(initial(2),'ls "~"').step,0)
  assert.equal(attempt(initial(2),'ls ./~').step,0)
  assert.equal(attempt(initial(2),'ls "').step,0)
  const again=attempt(replay(2,start),'mkdir -p images/.')
  assert.ok(again.dirs.includes(project+'/images'))
  assert.equal(attempt(replay(2,start),'mkdir images/.').dirs.includes(project+'/images'),false)
})

test('сам исправил Whoami при знакомстве — можно сразу узнать рабочую папку',()=>{
  const s=replay(1,['hostname','Whoami','whoami'])
  assert.deepEqual(s.warm,['Whoami','whoami'])
  assert.deepEqual(s.commands,['hostname','whoami'])
  assert.equal(attempt(s,'pwd').step,3)
  assert.equal(replay(1,['hostname','whoami']).warm?.length||0,0)
  assert.equal(replay(1,['hostname','who am i','whoami']).warm?.length||0,0)
})

test('№2 · подробный список отражает структуру каталогов и владельца /home',()=>{
  const ready=replay(2,[...start,'mkdir images'])
  const home=attempt(ready,'ls -la ~').log.at(-1).out
  assert.match(home,/^d.{9} 4 student student .* \.$/m)
  assert.match(home,/^d.{9} 3 root root .* \.\.$/m)
  assert.match(home,/^d.{9} 3 student student .* sites$/m)
  const nested=attempt(ready,'ls -al').log.at(-1).out
  assert.match(nested,/^d.{9} 3 student student .* \.$/m)
  assert.match(nested,/^d.{9} 3 student student .* \.\.$/m)
  assert.match(nested,/^d.{9} 2 student student .* images$/m)
})
