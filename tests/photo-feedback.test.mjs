import test from 'node:test'
import assert from 'node:assert/strict'
import {checkResult} from '../lab/pilot/grading.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'

const run=(id,...lines)=>{
  const task=lessons.find(x=>x.n===id)
  return checkResult(task,async()=>[...Object.keys(task.checks),...lines].join('\n'))
}

test('№4 · подсказка указывает на конкретный снимок, копия первого сохраняет балл',async()=>{
  const result=await run(4,'bad-photo:2','bad-photo:2','bad-photo:9','bad-photo:/private/path')
  assert.deepEqual(result.badPhotos,[2])
  assert.match(result.details.photos,/photo2\.png/)
  assert.doesNotMatch(result.details.photos,/photo[13]|private/)
  assert.equal(result.passed.length,4)
  assert.ok(result.passed.includes('copy')&&!result.passed.includes('photos'))
})

test('№4 · копирование подменённого первого снимка не подтверждает обложку',async()=>{
  const result=await run(4,'bad-photo:3','bad-photo:1')
  assert.deepEqual(result.badPhotos,[1,3])
  assert.equal(result.passed.length,3)
  assert.ok(!result.passed.includes('copy')&&!result.passed.includes('photos'))
})

test('Старые проверки и посторонние строки не добавляют сведения о снимках',async()=>{
  for(const [id,line] of [[4,''],[4,'bad-photo:0'],[3,'bad-photo:1']]){
    const result=await run(id,line)
    assert.equal(result.badPhotos,undefined)
    assert.equal(result.details,undefined)
    assert.equal(result.passed.length,Object.keys(lessons.find(x=>x.n===id).checks).length)
  }
})
