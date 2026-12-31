// Check references to the actual numbered assignments and to their prerequisites.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {chapters} from '../school/path.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {playLessons} from '../school/play-lessons.mjs'
import {first} from '../school/recall-first.mjs'
import {changes} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
const ids=chapters.flatMap(c=>c.ids)
const models=Object.assign({},playLessons,...Object.values(workshops).map(create=>create()))
const table=readFileSync(new URL('../docs/audit/2026-12-31/skills.tsv',import.meta.url),'utf8').trim().split('\n').slice(1)

test('Все критерии серверных работ связаны с доступными упражнениями или переносом',()=>{
  const keys=new Map(lessons.flatMap(l=>Object.keys(l.checks).map(key=>[l.no+'-'+key,l])))
  assert.equal(keys.size,250)
  assert.equal(table.length,keys.size)
  assert.ok(table.find(v=>v.startsWith('47\t14\t47\tprobe\t')).split('\t')[5].split(',').includes('47.С1'))
  for(const row of table){
    const [no,id,work,code,check,steps,names,kind,goal,...rest]=row.split('\t')
    const key=no+'-'+code,task=keys.get(key)
    assert.ok(task,key+' — пропущен или повторён')
    keys.delete(key)
    assert.equal(+id,ids[no-1])
    assert.equal(+id,task.id)
    assert.equal(+work,task.n)
    assert.equal(check,task.checks[code])
    assert.ok(['практика','перенос'].includes(kind))
    assert.ok(goal.length>10&&!rest.length)
    const referenced=steps.split(',').map(step=>{
      const [n,k]=step.split('.'),target=ids[n-1]
      assert.ok(n>=3&&+n<=+no,key+' → '+step)
      if(!k.startsWith('С')){
        const action=models[target].steps[k-1]
        assert.ok(action,key+' → '+step)
        return action.name
      }
      const checks=[first[target],changes[target]||familiar[target]].filter(Boolean)
      assert.ok(checks[k.slice(1)-1],key+' → '+step)
      return 'Самопроверка '+k.slice(1)
    })
    assert.equal(referenced.join(' · '),names,key)
  }
  assert.deepEqual([...keys.keys()],[])
})
