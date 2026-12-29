import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {existsSync} from 'node:fs'
import {storyAssets} from '../school/story/art.mjs'
import {scenes,cardAlt} from '../school/story/scenes.mjs'

test('DAYMAYR has a unique scene for each lesson, and the former card pictures stay in the repository',()=>{
  const ids=chapters.flatMap(c=>c.ids)
  assert.deepEqual(new Set(Object.keys(scenes).map(Number)),new Set(ids))
  for(const id of Object.keys(cardAlt))assert.ok(existsSync(new URL('../assets/daymayr/story/'+id+'.webp',import.meta.url)),id)
  const {lessons}=storyAssets(chapters),all=Object.values(lessons)
  assert.equal(new Set(all.map(img=>img.src)).size,ids.length)
  assert.ok(all.every(img=>img.alt.length>12&&img.src.startsWith('data:image/webp;base64,')))
  assert.equal(lessons[ids[0]].name,'До открытия')
  assert.equal(lessons[ids.at(-1)].name,'Двери открыты')
  assert.match(lessons[27].copy,/Nginx/)
  assert.match(lessons[14].copy,/Zabbix/)
})
