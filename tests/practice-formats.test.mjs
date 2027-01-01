import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync,linkSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {checkResult} from '../lab/pilot/grading.mjs'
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

test('All 250 VM checks match the rubric used in practice and review',()=>{
  const cards=createLabCards(lessons)
  assert.equal(work.reduce((n,t)=>n+t.count,0),250)
  for(const lesson of lessons){
    assert.deepEqual(cards.find(c=>c.lesson===lesson.id).checks,lesson.checks)
    const t=work.find(t=>t.id===lesson.id)
    assert.equal(t.count,Object.keys(lesson.checks).length)
    assert.deepEqual(t.ids,lesson.ids)
    assert.equal(t.goal,lesson.goal)
  }
  assert.deepEqual(work.at(-1).projectIds,['final-01','net-01','pbx-01','monitor-01'])
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const offlineCards=JSON.parse(html.split('const labCards=')[1].split('\n')[0])
  assert.deepEqual(offlineCards,JSON.parse(JSON.stringify(cards)),'The regular course with integrated Lab still needs its targeted feedback')
  const bundle=JSON.parse(html.split('const courseLab=createCourseLab(P,schoolPath,')[1].split(',labCards)')[0])
  assert.deepEqual(bundle,JSON.parse(JSON.stringify(work)))
})

test('Lesson 4 · the real grader checks the originals, the cover and legacy photos',{skip:process.platform==='win32'},async()=>{
  const home=mkdtempSync(join(tmpdir(),'daymayr-catalog-'))
  const dir=join(home,'project_catalog')
  const script=fileURLToPath(new URL('../lab/pilot/scripts/check4.sh',import.meta.url))
  const run=()=>execFileSync('/bin/bash',[script],{cwd:home,env:{HOME:home,PATH:'/usr/bin:/bin'},encoding:'utf8'}).trim()
  const grade=()=>run().split('\n')
  try{
    const allBad=['bad-photo:1','bad-photo:2','bad-photo:3']
    assert.deepEqual(grade(),allBad)
    const photos=['photo1.jpg','photo2.png','photo3.gif']
    const captions=['Зелёный пиджак\n','Светлая рубашка\n','Кашемировый шарф\n']
    const originals=photos.map(name=>join(dir,'images',name))
    for(const [folder,files] of Object.entries({css:['style.css'],js:['script.js'],images:photos,catalog:['index.html','about.html','contacts.html']})){
      mkdirSync(join(dir,folder),{recursive:true})
      for(const [i,file] of files.entries())writeFileSync(join(dir,folder,file),folder==='images'?captions[i]:'')
    }
    const preview=join(dir,'catalog/preview.jpg')
    symlinkSync('../images/photo1.jpg',preview)
    const task=lessons.find(t=>t.n===4)
    const checks=Object.keys(task.checks)
    const report=()=>checkResult(task,run)
    assert.deepEqual(grade(),checks.filter(k=>k!=='copy'))
    unlinkSync(preview)
    linkSync(originals[0],preview)
    assert.deepEqual(grade(),checks.filter(k=>k!=='copy'))
    unlinkSync(preview)
    copyFileSync(originals[1],preview)
    assert.deepEqual(grade(),checks.filter(k=>k!=='copy'))
    copyFileSync(originals[0],preview)
    assert.deepEqual(grade(),checks)

    for(const [i,path] of originals.entries()){
      copyFileSync(originals[(i+1)%3],path)
      copyFileSync(originals[0],preview)
      assert.deepEqual(grade(),['assets','bad-photo:'+(i+1),'html','copy','moved'])
      writeFileSync(path,captions[i])
    }
    copyFileSync(originals[0],preview)
    writeFileSync(originals[1],captions[1]+'\n')
    writeFileSync(originals[2],'')
    assert.deepEqual(grade(),['assets','bad-photo:2','bad-photo:3','html','copy','moved'])
    unlinkSync(originals[1])
    writeFileSync(originals[2],captions[2])
    assert.deepEqual(grade(),['assets','bad-photo:2','html','copy'])
    writeFileSync(join(home,'shirt'),captions[1])
    symlinkSync(join(home,'shirt'),originals[1])
    assert.deepEqual(grade(),['assets','bad-photo:2','html','copy'])
    unlinkSync(originals[1])
    for(const path of [...originals,preview])writeFileSync(path,'')
    assert.deepEqual((await report()).passed,checks)
    const marker=join(dir,'.daymayr-photos')
    symlinkSync('missing',marker)
    assert.deepEqual((await report()).badPhotos,[1,2,3])
    unlinkSync(marker)
    mkdirSync(marker)
    for(const text of ['','подмена\n']){
      for(const path of [...originals,preview])writeFileSync(path,text)
      const result=await report()
      assert.deepEqual(result.passed,['assets','html','moved'])
      assert.deepEqual(result.badPhotos,[1,2,3])
    }
    originals.forEach((path,i)=>writeFileSync(path,captions[i]))
    copyFileSync(originals[0],preview)
    assert.deepEqual((await report()).passed,checks)
    renameSync(join(dir,'images'),join(home,'images'))
    symlinkSync(join(home,'images'),join(dir,'images'))
    assert.deepEqual(grade(),['assets',...allBad,'html'])
    renameSync(dir,join(home,'other'))
    symlinkSync(join(home,'other'),dir)
    assert.deepEqual(grade(),allBad)
  }finally{rmSync(home,{force:true,recursive:true})}
})
