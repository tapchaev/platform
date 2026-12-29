import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

// The course is assembled from text fragments. One stray comma stops every lesson.
test('every script inside the built course can be parsed',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const scripts=[...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m=>!/type="application/.test(m[1]||''))
  assert.ok(scripts.length>=2)
  for(const [,attributes='',code] of scripts){
    const kind=/type="module"/.test(attributes)?'module':'commonjs'
    const {status,stderr}=spawnSync(process.execPath,['--input-type='+kind,'--check','-'],{input:code,encoding:'utf8'})
    assert.equal(status,0,stderr.slice(-400))
  }
})
