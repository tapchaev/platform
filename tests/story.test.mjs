import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../school/path.mjs'
import {cards} from '../school/review/cards.mjs'
import {storyAssets} from '../school/story/art.mjs'
import {scenes,cardAlt} from '../school/story/scenes.mjs'

test('DAYMAYR has a unique scene for each lesson and an independent illustration for every review prompt',()=>{
  const ids=chapters.flatMap(c=>c.ids)
  assert.deepEqual(new Set(Object.keys(scenes).map(Number)),new Set(ids))
  assert.deepEqual(new Set(Object.keys(cardAlt)),new Set(cards.map(q=>q.id)))
  const {lessons,cards:review}=storyAssets(chapters,cards)
  const all=[...Object.values(lessons),...Object.values(review)]
  assert.equal(new Set(all.map(img=>img.src)).size,ids.length+cards.length)
  assert.ok(all.every(img=>img.alt.length>12&&img.src.startsWith('data:image/webp;base64,')))
  assert.equal(lessons[ids[0]].name,'До открытия')
  assert.equal(lessons[ids.at(-1)].name,'Двери открыты')
  assert.match(lessons[27].copy,/Nginx/)
  assert.match(lessons[14].copy,/Zabbix/)
})
