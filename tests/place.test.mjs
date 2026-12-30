import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {chapters,minutes} from '../school/path.mjs'
const source=readFileSync(new URL('../school/progress.js',import.meta.url),'utf8')
const createPath=new Function(source+'\nreturn createLinuxPath')()
function path(saved,book){
  const m=new Map([['cyborg.linux.path.v1',JSON.stringify(saved)]])
  if(book)m.set('cyborg.linux.first.v1',JSON.stringify(book))
  return createPath(chapters,minutes,{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)})
}
const order=chapters.flatMap(c=>c.ids),history=order.slice(0,16).map((id,i)=>({id,time:i+1}))
test('просмотр дальнего урока не переносит место ученика',()=>{
  // Older versions stored the opening step of a lesson that was only looked at.
  const next=order[16]
  assert.equal(path({history,last:49,steps:{49:1},choices:{49:''}}).start().href,'#/lesson/'+next)
  // Ответ в далёком уроке дорогу тоже не меняет: дальше первый непройденный.
  assert.equal(path({history,last:49,steps:{49:2},choices:{49:'n'}}).start().href,'#/lesson/'+next)
  assert.equal(path({history:history.slice(0,2).concat({id:order[27],time:9}),last:order[27]}).start().href,'#/lesson/'+order[2])
  // Кто начал с середины, туда и возвращается.
  assert.equal(path({history:order.slice(12,15).map((id,i)=>({id,time:i+1}))}).start().href,'#/lesson/'+order[15])
})
test('новичок после просмотра остаётся на первом уроке, выбор старта переносит',()=>{
  const p=path({history:[],last:49,steps:{49:1},choices:{}})
  assert.deepEqual(p.start(),{href:'#/lesson/1',begun:false,continue:false,finished:false})
  p.setPlace(order[12])
  assert.equal(p.start().href,'#/lesson/'+order[12])
})
test('команда с главной продолжает урок 1',()=>{
  assert.deepEqual(path({},{1:{commands:['hostname']},last:1}).start(),{href:'#/lesson/1',begun:true,continue:true,finished:false})
})
