import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters} from '../school/path.mjs'
import {lessons,place} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {createNetBook,netTraining,run} from '../school/net/engine.mjs'

// Expose the private finish screen only in this in-memory copy. No DOM or build.
const source=readFileSync(new URL('../school/net/ui.js',import.meta.url),'utf8')
const createUI=new Function('location','createNetScenes','reviewUI',
  source.replace('return {Page,Before,','return {Finish,Page,Before,')+'\nreturn createNetUI')
const react={createElement:(type,props,...children)=>({type,props,children}),useRef:()=>({}),useEffect(){}}
function nodes(tree){
  if(Array.isArray(tree))return tree.flatMap(nodes)
  return tree?.type?[tree,...nodes(tree.children)]:[]
}
const links=tree=>nodes(tree).filter(el=>el.type==='a').map(el=>el.props.href)
const words=tree=>Array.isArray(tree)?tree.map(words).join(''):tree?.type?words(tree.children):String(tree??'')
// Commands are strings consumed exclusively by the local JS model.
function solve(lesson,book){
  let s=book.restore(lesson)
  for(const part of lesson.steps){
    for(const beat of part.do||[])s=run(lesson,s,beat.cmd)
    for(let i=0;!s.won&&i<16;i++){
      const q=netTraining.task(lesson,s)
      s=netTraining.move(lesson,s,q.answer==='*'?q.options[0][0]:q.answer)
    }
    assert.ok(s.won,part.title)
    if(part.final)assert.ok(part.check(s.net))
    else s=netTraining.next(lesson,s)
  }
}
function course(key='net'){
  const items=key==='net'?lessons:apps,store=new Map(),location={hash:''}
  const book=createNetBook(items,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)})
  const ui=createUI(location,()=>({}),{AtFinish:'review'})(react,{lessons:items,place:key==='net'?place:id=>id},{},book,
    {key,root:'#/'+key,list:key==='net'?'#/net':'#/dev',beyond:[key==='net'?'#networks':'#/lesson/49','Дальше']})
  const before=chapter=>ui.Before({chapter})
  function finish(href){
    location.hash=href
    const id=Number(href.split('?')[0].split('/').at(-1))
    const lesson=items.find(l=>l.id===id)
    if(lesson.network)solve(lesson,book)
    book.finish(id)
    const saved=[...store]
    const tree=ui.Finish({lesson})
    assert.deepEqual([...store],saved)
    assert.equal(nodes(tree).find(el=>el.type==='review').props.next.props.href,links(tree)[0])
    return tree
  }
  return {ui,book,before,finish}
}

test('Сети 1–3 → первый веб-сервер или продолжение с урока 4',()=>{
  const {ui,before,finish}=course()
  assert.match(words(before(4)),/36 мин/)
  assert.deepEqual(links(before(4)),['#/net/1?linux=4','#/net'])
  let step=before(4)
  for(const n of [1,2,3]){
    assert.equal(links(step)[0],'#/net/'+n+'?linux=4')
    step=finish(links(step)[0])
    assert.equal(ui.count(),n)
    if(n<3)assert.equal(links(before(4))[0],links(step)[0])
  }
  assert.deepEqual(links(step),['#/courses/4','#/net/4'])
  assert.ok(words(step).includes(chapters[3].title))
  assert.equal(before(4),null)
  assert.equal(ui.next(),4)
})

test('Перед DNS доступны уроки 8 и 13 с нуля, без зачёта остальных',()=>{
  const {ui,before,finish}=course()
  let step=before(6)
  assert.match(words(step),/35 мин/)
  assert.match(words(step),/TCP.*UDP/)
  assert.deepEqual(links(step),['#/net/13?linux=6','#/net'])
  for(const n of [8,13]){
    const lesson=lessons[n-1]
    assert.equal(links(step)[0],'#/net/'+lesson.id+'?linux=6')
    assert.ok(words(step).includes('Урок '+n+'. '+lesson.title))
    assert.equal(ui.count(),n===8?0:1)
    step=finish(links(step)[0])
    if(n===8){
      assert.match(words(step),/nc/)
      assert.match(words(before(6)),/осталось 20 мин/)
      assert.doesNotMatch(words(before(6)),/уроке 8/)
      assert.equal(links(before(6))[0],links(step)[0])
    }
  }
  assert.deepEqual(links(step),['#/courses/6','#/net'])
  assert.ok(words(step).includes(chapters[5].title))
  assert.equal(before(6),null)
  assert.deepEqual(ui.learned().map(l=>l.id).sort(),['net-10','net-13'])
  assert.equal(ui.total,15)
})

test('Полный курс идёт по порядку, без перенаправления в Linux',()=>{
  const {ui,finish}=course()
  for(const [i,l] of lessons.entries()){
    const step=finish('#/net/'+l.id)
    assert.equal(links(step)[0],lessons[i+1]?'#/net/'+lessons[i+1].id:'#networks')
    if(i===2||i===12)assert.equal(links(step)[1],i===2?'#/courses/4':'#/courses/6')
    if(i===5)assert.equal(links(step)[1],'#/lesson/'+chapters.flatMap(c=>c.ids)[20])
    if(i===8)assert.equal(links(step)[1],'#/net')
    assert.equal(ui.count(),i+1)
  }
})

test('Пройденные шаги пропускаются, чужой параметр не меняет курс',()=>{
  const {before,finish,book}=course()
  book.finish(10)
  book.finish(12)
  assert.match(words(before(6)),/осталось 15 мин/)
  assert.doesNotMatch(words(before(6)),/TCP/)
  assert.equal(links(finish(links(before(6))[0]))[0],'#/courses/6')
  assert.equal(links(finish('#/net/4?linux=6'))[0],'#/net/5')
  assert.equal(before(5),null)
  for(const [chapter,id] of [[7,8],[15,14]]){
    const href=links(before(chapter))[0]
    assert.equal(href,'#/net/'+id+'?linux='+chapter)
    const step=finish(href)
    assert.equal(links(step)[0],'#/courses/'+chapter)
    assert.ok(words(step).includes(chapters[chapter-1].title))
    assert.equal(before(chapter),null)
  }
})

test('Прямая ссылка на последний шаг возвращает к главе, пропуски не засчитываются',()=>{
  const {before,finish,ui}=course()
  assert.equal(links(finish('#/net/10?linux=6'))[0],'#/courses/6')
  assert.equal(links(before(6))[0],'#/net/13?linux=6')
  assert.deepEqual(ui.learned(),[{id:'net-10'}])
})

test('У «Своего приложения» остаётся свой финал',()=>{
  const {before,finish}=course('app')
  assert.equal(before(4),null)
  for(const l of apps)assert.deepEqual(links(finish('#/app/'+l.id+'?linux=4')),[l===apps.at(-1)?'#/lesson/49':'#/app/'+(l.id+1),'#/dev'])
})
