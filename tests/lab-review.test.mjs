import test from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../lab/pilot/lessons.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'
const deck=createLabCards(lessons)
// A failed check opens one hint next to the task: a question and what to look at.
const topic=(n,key)=>{
  const l=lessons.find(l=>l.n===n)
  return deck.find(c=>c.lesson===l.id).topics.find(t=>t.keys.includes(key))
}
test('every one of the 250 VirtualBox criteria has exactly one hint',()=>{
  let count=0
  assert.equal(deck.length,47)
  for(const l of lessons){
    const card=deck.find(c=>c.lesson===l.id)
    assert.equal(card.id,'lab-'+l.id)
    assert.deepEqual(card.checks,l.checks)
    for(const key of Object.keys(l.checks)){
      count++
      const hints=card.topics.filter(t=>t.keys.includes(key))
      assert.equal(hints.length,1,l.n+' '+key)
      assert.ok(hints[0].question.endsWith('?')&&hints[0].answer.length>5)
    }
  }
  assert.equal(count,250)
})
test('a rubric without a hint stops the build',()=>{
  assert.throws(()=>createLabCards([{...lessons[0],checks:{...lessons[0].checks,extra:'Новая проверка'}}]),/Review mapping/)
})
test('a hint names the target of the failed check',()=>{
  assert.match(topic(9,'intern').answer,/id timur\.a/)
  assert.match(topic(10,'private').question,/settings\.php/)
  assert.match(topic(20,'game').answer,/game1\.game\.test A \+tcp/)
  assert.match(topic(20,'portal').answer,/portal\.game\.test/)
  assert.match(topic(21,'site').answer,/wordpress_db/)
  assert.match(topic(23,'dir').answer,/test_daymayr/)
  assert.match(topic(34,'export').answer,/installed_packages\.txt/)
})
test('the failed criterion selects a relevant recovery prompt',()=>{
  for(const [n,key,question,answer] of [
    [4,'copy',/отдельным файлом/,/-ef/],
    [12,'files',/принадлежать четыре файла/,/app\.py.*dev_boris.*mockup\.psd.*design_vera.*review\.txt.*dev_anna/],
    [12,'mask',/стажёра/,/027/],
    [15,'report',/отчёте/,/uptime/],
    [15,'http',/страницу/,/index\.html/],
    [19,'structure',/структуры/,/config\.env/],
    [19,'raw',/metrics\.txt/,/cpu=30 mem=45 disk=70.*0 до 100.*events\.log/],
    [24,'client',/вход/,/журнале/],
    [24,'admin',/secadmin/,/600/],
    [27,'site',/исходники/,/app\.js/],
    [27,'script',/сценарий/,/bash -n/],
    [28,'mysql',/отвечает ли MySQL/,/SHOW TABLES FROM saad_store_db/],
    [28,'dump',/с данными/,/CREATE TABLE.*INSERT/],
    [36,'auto',/недоступен/,/nofail/],
    [47,'trigger',/тревога/,/на тот же элемент/]
  ]){
    const hint=topic(n,key)
    assert.match(hint.question,question)
    assert.match(hint.answer,answer)
  }
})
