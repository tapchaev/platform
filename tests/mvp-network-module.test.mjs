import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readEdition,hash} from '../tools/mvp-edition.mjs'
import {trialTag} from '../school/trial-offer.mjs'
import {networkIndex} from '../school/net/web.mjs'
import {createNetBook} from '../school/net/engine.mjs'
import {lessons as networks} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'

test('Прогресс в каталоге совпадает с полной книгой до загрузки упражнений',()=>{
  let raw
  const store={getItem(){if(raw===undefined)throw Error('Storage unavailable');return raw}}
  for(const [key,lessons] of [['cyborg.linux.net.v1',networks],['cyborg.linux.app.v1',apps]]){
    const summary=lessons.map(({id,title,minutes})=>({id,title,minutes}))
    const book=createNetBook(lessons,store,key),index=networkIndex(summary,store,key)
    assert.equal(index.total,book.total)
    assert.equal(index.key,book.key)
    assert.equal(index.save,undefined)
    const check=()=>{
      assert.equal(index.count(),book.count())
      assert.equal(index.next(),book.next())
      assert.equal(index.read().last,book.read().last)
      assert.deepEqual(index.read().done,book.read().done)
    }
    for(raw of [undefined,null,'broken','[]','null','0','{"last":999,"done":{"1":0,"2":-1,"3":"7","99":123}}'])check()
    for(const done of [[null,1,1,1],{1:0.5,2:864e13,3:864e13-1}]){
      raw=JSON.stringify({done})
      check()
    }
    for(const {id:last} of lessons)for(let count=0;count<=lessons.length;count++){
      raw=JSON.stringify({last,done:Object.fromEntries(lessons.slice(0,count).map(({id})=>[id,123]))})
      check()
    }
  }
})

test('Выделенный модуль сетей допустим только в согласованной полной версии',t=>{
  const root=mkdtempSync(join(tmpdir(),'cyberobarg-network-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  mkdirSync(join(root,'assets'))
  function inspect(kind,mode){
    const files=[]
    function asset(stem,ext,text){
      const name=stem+'-'+hash(text).slice(0,20)+'.'+ext
      writeFileSync(join(root,'assets',name),text)
      files.push(name)
      return 'assets/'+name
    }
    const school=asset('school','js','const school=1')
    const lessons=[]
    for(let i=1;i<=(kind==='full'?49:4);i++)lessons.push(asset('lesson-'+i,'json','{"brief":"Цель","dialogue":[],"project":"Проверка"}'))
    if(kind==='full')lessons.push(asset('lesson-11','js','export default 1'))
    const split=mode.startsWith('views')
    const route=mode==='old'||split&&kind==='free'?'':asset('network','js','export const lessons=[]')
    const wrong='assets/network-00000000000000000000.js'
    const views=split?asset('views','js',JSON.stringify([mode==='views-network'?wrong:route,mode==='views-lesson'?lessons.pop():''])):''
    const page=mode==='views-course'?'assets/views-00000000000000000000.js':views
    const links=[...lessons,split?page:mode==='course'?wrong:route]
    if(mode==='views-stray')links.push(wrong)
    if(mode==='views-duplicate')links.push(route)
    const course=asset('course','js',JSON.stringify(links))
    const preload=mode==='html'?wrong:route
    writeFileSync(join(root,'.generated.json'),JSON.stringify(files))
    writeFileSync(join(root,'index.html'),'<meta name="course-edition" content="0000000000"><meta name="course-access" content="'+kind+'"><meta name="course-offer" content="'+trialTag+'">'+JSON.stringify([school,course,preload,mode==='views-html'?'':views]))
    return readEdition(root,kind)
  }
  for(const kind of ['free','full']){
    // A rollback may switch the web layout without changing the course edition.
    const previous=inspect(kind,'old'),current=inspect(kind,'views')
    assert.equal(current.id,previous.id)
    assert.notEqual(current.index,previous.index)
    assert.notEqual(current.course,previous.course)
    for(const mode of ['views-course','views-html'])assert.throws(()=>inspect(kind,mode),/Stale views links/)
    for(const mode of ['views-network','views-stray'])assert.throws(()=>inspect(kind,mode),/Stale network links/)
    assert.throws(()=>inspect(kind,'views-lesson'),/Stale course links/)
  }
  assert.throws(()=>inspect('full','views-duplicate'),/Stale network links/)
  assert.ok(inspect('full','ok'))
  for(const mode of ['course','html'])assert.throws(()=>inspect('full',mode),/Stale network links/)
  assert.throws(()=>inspect('free','ok'),/Stale network links/)
})
