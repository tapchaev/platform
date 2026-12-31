// Check snapshots and browser-embedded functions without relying on the
// lexical scope of their authoring modules.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {playLessons,playState,playAdvice,playShell} from '../school/play-lessons.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {workRun,workEnter} from '../school/workshops/engine.mjs'

const source=readFileSync(new URL('../school/play.js',import.meta.url),'utf8')
function shelf(){
  const data=new Map(),localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
  const book=runInNewContext(source+'\nplayBook',{localStorage,playState})
  return [book,localStorage]
}
const plain=x=>JSON.parse(JSON.stringify(x))
test('все шаги и состояния терминала переживают восстановление, включая списки и пути',()=>{
  const models=Object.assign({},playLessons,...Object.values(workshops).map(fn=>fn()))
  for(const [id,l] of Object.entries(models)){
    const [book]=shelf()
    let state=l.run?workEnter(l,0,l.start):playState(l,0)
    for(let n=0;n<=l.steps.length;n++){
      const log=n?[{at:'$',cmd:l.steps[n-1].cmd,out:'вывод'}]:[]
      book.save(id,{n,start:state,state,log})
      const got=book.read(id,l)
      assert.ok(got,id+' · '+n)
      assert.equal(got.n,n)
      assert.deepEqual(plain(got.state),plain(state))
      assert.deepEqual(plain(got.log),log)
      if(n===l.steps.length)break
      state=l.run?workEnter(l,n+1,workRun(l,n,state,l.steps[n].cmd).state):playState(l,n+1)
    }
    book.save(id,{n:0,start:l.start,state:l.start,log:[]})
    assert.equal(book.read(id,l).n,l.steps.length,'запись из отстающей вкладки')
    book.save(id,null)
    assert.equal(book.read(id,l),null)
  }
})
test('старая закладка различает чтение css и возврат имени, повреждённая отбрасывается',()=>{
  const [book,store]=shelf()
  for(const [n,to] of [[2,2],[3,4],[11,12]]){
    store.setItem(book.key,JSON.stringify({4:{n}}))
    const got=book.read(4,playLessons[4])
    assert.equal(got.n,to)
    assert.deepEqual(got.state,playState(playLessons[4],to))
  }
  for(const value of ['{','false','{"4":{"model":2,"n":2,"start":{},"state":{}}}']){
    store.setItem(book.key,value)
    assert.equal(book.read(4,playLessons[4]),null)
  }
})
test('собранная функция объясняет отказ cp, даже без переменных из модуля урока',()=>{
  const advice=runInNewContext('('+playAdvice+')',{playShell})
  for(const [n,line,pattern] of [[5,'mv logo.png assets/images/',/дома/],[7,'cp docs backups/',/^$/]]){
    const l=playLessons[3],s=playState(l,n),r=playShell(s,line)
    assert.equal(r.ok,false)
    assert.match(advice(l.steps[n],s,line,r),pattern)
  }
})

test('№4 · старая закладка на шаге осмотра поддерживает три отдельных ls после обновления',()=>{
  const [book,store]=shelf(),lesson=playLessons[4],n=lesson.steps.findIndex(s=>s.listed)
  const {unlisted,...old}=playState(lesson,n)
  store.setItem(book.key,JSON.stringify({4:{model:2,n,start:old,state:old,log:[]}}))
  const got=book.read(4,lesson)
  assert.deepEqual(got.start.unlisted,unlisted)
  let state=got.state
  for(const name of ['css','js','images']){
    state=playShell(state,'ls '+name).state
    book.save(4,{...got,state})
    state=book.read(4,lesson).state
  }
  assert.deepEqual(plain(state.unlisted),[])
  assert.deepEqual(plain(book.read(4,lesson).start.unlisted),unlisted)
})
