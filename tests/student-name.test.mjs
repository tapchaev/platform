import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const create=runInNewContext(readFileSync(new URL('../school/preferences.js',import.meta.url),'utf8')+'\ncreateDisplayPreferences')
test('one local display name, no change to technical accounts or employees',()=>{
  let saved=null
  const storage={getItem:()=>saved,setItem:(key,value)=>{saved=value}}
  const prefs=create({name:'',hints:false},storage)
  assert.equal(prefs.address('Саид, привет!'),'Привет!')
  assert.equal(prefs.address('Ну что, Саид, почти финиш.'),'Ну что, почти финиш.')
  assert.equal(prefs.address('«Саид, я скопировала обложку»'),'«Я скопировала обложку»')
  assert.equal(prefs.label(),'Ученик')
  prefs.save({name:'  Айша-Нур   Алиева  '})
  const restored=create({},storage)
  assert.equal(restored.label(),'Айша-Нур Алиева · ученик')
  assert.equal(restored.address('Саид, привет!'),'Айша-Нур Алиева, привет!')
  assert.equal(restored.address('Ну что, Саид, почти финиш.'),'Ну что, Айша-Нур Алиева, почти финиш.')
  const fixed='Саид Исаев (said.i). Сотрудник Саид тоже в группе. /home/student'
  assert.equal(restored.address(fixed),fixed)
  for(const name of [' ','<svg/onload=alert(1)>','x'.repeat(33),'\u202eName','---']){
    assert.equal(restored.normalize(name),'')
  }
  assert.equal(restored.normalize('О’Нил'),'О’Нил')
  assert.deepEqual(JSON.parse(saved),{name:'Айша-Нур Алиева',hints:false})
})
test('the school is dark even with a light choice saved by an older version',()=>{
  const seen={},setAttribute=(key,value)=>{seen[key]=value}
  const make=runInNewContext(readFileSync(new URL('../school/preferences.js',import.meta.url),'utf8')+'\ncreateDisplayPreferences',{document:{documentElement:{setAttribute}}})
  const prefs=make({},{getItem:key=>key==='cyborg.linux.theme.v1'?'light':null,setItem(){}})
  assert.equal(seen['data-theme'],'dark')
  assert.equal(prefs.theme,undefined)
  assert.doesNotMatch(readFileSync(new URL('../school/strict/ui.js',import.meta.url),'utf8')+readFileSync(new URL('../school/student.js',import.meta.url),'utf8'),/светлую тему/)
})
