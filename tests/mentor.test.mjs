import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {applyMentor,openings} from '../school/mentor.mjs'
import {topics} from '../school/topics/index.mjs'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const data=JSON.parse(html.slice(html.indexOf('ox={"1":{"brief":')+3,html.indexOf(',Wn={login:')))
test('one visible opening and a matching learner reply for every dialogue',()=>{
  const answers=new Set()
  for(let id=3;id<=49;id++){
    const turns=data[id].dialogue
    const start=turns.findIndex(t=>t.role==='teacher'&&!/^(?:←|Fullscreen|Reload|Next)(?:\s|$)/.test(t.text.trim()))
    const student=turns.findIndex((t,i)=>i>start&&t.role==='student')
    const [lead,reply]=topics[id]?[topics[id].lead,topics[id].reply]:openings[id]
    assert.equal(turns[start].lead,lead)
    assert.equal(turns[student-1].reply,reply)
    assert.equal(turns[student].text,reply)
    assert.equal(turns.filter(t=>t.lead).length,1)
    answers.add(turns[student].text)
    assert.doesNotMatch(JSON.stringify(data[id]).replace(/https?:\/\/\S+?(?=\\n| |"|$)/g,''),/EcoSort|МойСклад|PixelPerfect|WoodCraft|ToyLand|LogiCore|LogStream|Космос|Бодрый Кекс|SuperGadgets|ТехноМир|DataSafe|Pixel Perfect|WebApp Solutions|Future Web/)
  }
  assert.equal(answers.size,47)
})
test('folder names, host keys and the local deployment agree with the examples',()=>{
  const third=data[3]
  assert.equal(third.dialogue.length,91)
  assert.match(third.dialogue[14].text,/\n\nmkdir daymayr_project$/)
  assert.match(third.dialogue[18].text,/^Вывод:\ndaymayr_project\n\nОтвет: /)
  assert.match(third.brief,/MySQL dump for daymayr_store/)
  assert.match(data[14].brief,/saad_store DB Backup:proc\.num/)
  assert.ok(data[15].dialogue.some(t=>t.text.includes('last(/daymayr Worker/photostock.queue.size)>100')))
  const final=JSON.stringify(data[49])
  assert.doesNotMatch(final,/launchpad|kosmos_task/i)
  for(const name of ['daymayr_task.txt','daymayr_db.* TO','daymayr_user','/var/www/daymayr','CN=daymayr.test','http://daymayr.test','https://daymayr.test'])assert.ok(final.includes(name),name)
})
test('an external URL and literal code survive editing the surrounding assignment',()=>{
  const url='https://example.org/launchpad/source'
  const code='BASH\necho "Создайте файл"\n📋'
  const lesson={output:'',project:'LaunchPad Digital',brief:'Создайте файл\n'+code+'\n'+url,dialogue:[
    {role:'teacher',text:'Задание'},{role:'student',text:'Начнём!'},{role:'teacher',text:'Заявка'}]}
  applyMentor(49,lesson)
  assert.equal(lesson.brief,'Создай файл\n'+code+'\n'+url)
})
test('the shop, catalogue and collection agree across briefs and the final application',()=>{
  for(const [id,lesson] of Object.entries(data)){
    assert.equal(/фотостуд|фотосайт|портфолио|portfolio|сатийсар|satiysar|studio\.test|Ривьера в цвете/i.test(JSON.stringify(lesson)),false,'legacy brief '+id)
  }
  assert.match(data[4].brief,/cp images\/photo1\.jpg catalog\/preview\.jpg/)
  assert.match(data[11].brief,/mkdir ~\/catalog/)
  assert.match(data[49].brief,/<h1>DAYMAYR Boutique<\/h1>/)
  assert.match(data[49].brief,/Осенняя коллекция/)
})
