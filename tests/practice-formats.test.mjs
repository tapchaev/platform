import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {lessons} from '../lab/pilot/lessons.mjs'
import {chapters} from '../school/path.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'

const work=lessons.map(practiceTask)
const order=chapters.flatMap(c=>c.ids)
const numbers=kind=>work.filter(t=>t.kind===kind).map(t=>t.n)
test('49 lessons · two simulator lessons and 47 distinct VM tasks in the approved chapters',()=>{
  assert.equal(order.length,49)
  assert.deepEqual(order.slice(2),work.map(t=>t.id))
  assert.deepEqual(numbers('train'),[3,5,6,8,9,10,11,13,14,16,17,18,20,23,26,30,31,32,34,35,37,40])
  assert.deepEqual(numbers('exam'),[4,7,12,15,19,22,24,27,33,36,38,42])
  assert.deepEqual(numbers('project'),[21,25,28,29,39,41,43,44,45,46,47,48,49])
  for(const c of chapters)assert.ok(work.some(t=>c.ids.includes(t.id)),c.title)
  for(const t of work){
    assert.equal(t.id,order[t.no-1])
    assert.equal(!!t.conditions?.length,t.kind==='exam')
    assert.equal(practiceTask({...t,n:100,checks:{}}).kind,t.kind,'Format follows stable id, not display order')
  }
})

test('All 247 VM checks match the rubric used in practice and review',()=>{
  const cards=createLabCards(lessons)
  assert.equal(work.reduce((n,t)=>n+t.count,0),247)
  for(const lesson of lessons){
    assert.deepEqual(cards.find(c=>c.lesson===lesson.id).checks,lesson.checks)
    const t=work.find(t=>t.id===lesson.id)
    assert.equal(t.count,Object.keys(lesson.checks).length)
    assert.deepEqual(t.ids,lesson.ids)
    assert.equal(t.goal,lesson.goal)
  }
  assert.deepEqual(work.at(-1).projectIds,['final-01','net-01','pbx-01','monitor-01'])
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const bundle=JSON.parse(html.split('const courseLab=createCourseLab(P,schoolPath,')[1].split(',reviewBook)')[0])
  assert.deepEqual(bundle,JSON.parse(JSON.stringify(work)))
})

test('Lesson 4 · the real grader rejects a link for the cover and accepts an independent copy',{skip:process.platform==='win32'},()=>{
  const home=mkdtempSync(join(tmpdir(),'daymayr-catalog-'))
  const dir=join(home,'project_catalog')
  const script=fileURLToPath(new URL('../lab/pilot/scripts/check4.sh',import.meta.url))
  const grade=()=>execFileSync('/bin/bash',[script],{cwd:home,env:{HOME:home,PATH:'/usr/bin:/bin'},encoding:'utf8'}).trim().split('\n')
  try{
    for(const [folder,files] of Object.entries({css:['style.css'],js:['script.js'],images:['photo1.jpg','photo2.png','photo3.gif'],catalog:['index.html','about.html','contacts.html']})){
      mkdirSync(join(dir,folder),{recursive:true})
      for(const file of files)writeFileSync(join(dir,folder,file),file)
    }
    const preview=join(dir,'catalog/preview.jpg')
    symlinkSync('../images/photo1.jpg',preview)
    const checks=Object.keys(lessons.find(t=>t.n===4).checks)
    assert.deepEqual(grade(),checks.filter(k=>k!=='copy'))
    unlinkSync(preview)
    copyFileSync(join(dir,'images/photo1.jpg'),preview)
    assert.deepEqual(grade(),checks)
  }finally{rmSync(home,{force:true,recursive:true})}
})
