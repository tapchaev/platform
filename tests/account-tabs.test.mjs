import test from 'node:test'
import assert from 'node:assert/strict'
import {guardLessonTab} from '../school/account.mjs'

const mark='cyborg.account.v1',erased='cyborg.forgotten'
const owner=(profile,version=1)=>JSON.stringify({profile,version})
const keys=['cyborg.recall.first','cyborg.recall.first.assets','cyborg.recall.first.schedule','cyborg.recall.first.link',
  'cyborg.recall.first.reverse','cyborg.linux.play.v3.repeat.11','cyborg.linux.practice.step.v1.4']
function memory(){
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k),
    get length(){return data.size},key:i=>Array.from(data.keys())[i]}
}
function browser(){
  const localStorage=memory(),sessionStorage=memory(),listeners=new Map()
  let resets=0
  const win={localStorage,sessionStorage,addEventListener:(key,f)=>listeners.set(key,f),location:{reload:()=>resets++}}
  const change=key=>listeners.get('storage')({key})
  const resume=()=>listeners.get('pageshow')({persisted:true})
  const write=()=>keys.forEach(k=>sessionStorage.setItem(k,'1'))
  const check=present=>keys.forEach(k=>assert.equal(sessionStorage.getItem(k),present?'1':null,k))
  return {win,localStorage,sessionStorage,change,resume,write,check,resets:()=>resets}
}

test('Прежний ученик может перезагрузить страницу и синхронизировать версию, не потеряв шаг',()=>{
  const b=browser()
  b.localStorage.setItem(mark,owner('first'))
  guardLessonTab(b.win)
  b.write()
  b.localStorage.setItem(mark,owner('first',2))
  b.change(mark)
  b.resume()
  guardLessonTab(b.win)
  b.check(true)
  assert.equal(b.resets(),0)
})

test('Открытая вкладка сбрасывает промежуточный ответ при смене владельца и при отказе от переноса',()=>{
  for(const key of [mark,erased,null]){
    const b=browser()
    if(key!==erased)b.localStorage.setItem(mark,owner('first'))
    guardLessonTab(b.win)
    b.write()
    b.sessionStorage.setItem('checkout.return.path','/lesson/11')
    b.sessionStorage.setItem('cyborg.account.paused.v1','saved')
    if(key===mark)b.localStorage.setItem(mark,owner('second'))
    else if(key===erased)b.localStorage.setItem(erased,'42')
    else b.localStorage.removeItem(mark)
    b.change(key)
    b.check(false)
    assert.equal(b.sessionStorage.getItem('checkout.return.path'),key===erased?'/lesson/11':null)
    assert.equal(b.sessionStorage.getItem('cyborg.account.paused.v1'),'saved')
  }
})

test('Выбор гостя доходит до оформления, затем остаётся только в его профиле',()=>{
  const b=browser(),bind=guardLessonTab(b.win)
  b.sessionStorage.setItem('checkout.return.path','/net/4')
  b.localStorage.setItem(mark,owner('first'))
  bind()
  b.resume()
  assert.equal(b.sessionStorage.getItem('checkout.return.path'),'/net/4')
  b.localStorage.setItem(mark,owner('first',2))
  b.change(mark)
  assert.equal(b.sessionStorage.getItem('checkout.return.path'),'/net/4')
  b.localStorage.setItem(mark,owner('other'))
  b.resume()
  assert.equal(b.sessionStorage.getItem('checkout.return.path'),null)
})

test('До запуска курса очищаются чужие решения, даже если событие смены владельца пропущено',()=>{
  for(const frozen of [false,true]){
    const b=browser()
    b.localStorage.setItem(mark,owner('first'))
    guardLessonTab(b.win)
    b.write()
    b.localStorage.setItem(mark,owner('second'))
    if(frozen)b.resume()
    else guardLessonTab(b.win)
    b.check(false)
    assert.equal(b.resets(),Number(frozen))
  }
})

test('Сброс на общем компьютере действует даже при новом входе в прежний профиль',()=>{
  const b=browser()
  b.localStorage.setItem(mark,owner('first'))
  guardLessonTab(b.win)
  b.write()
  b.localStorage.setItem(erased,'43')
  guardLessonTab(b.win)
  b.check(false)
})

test('Перенос, подтверждённый в самой вкладке, сохраняет её первый ответ и после перезагрузки',()=>{
  const b=browser(),bind=guardLessonTab(b.win)
  b.write()
  b.localStorage.setItem(mark,owner('first'))
  bind()
  guardLessonTab(b.win)
  b.check(true)
})

test('Запрет хранилища и повреждённый маркер не мешают открыть курс и не переносят старый ответ',()=>{
  const b=browser()
  b.write()
  b.localStorage.setItem(mark,'{')
  guardLessonTab(b.win)
  b.check(false)
  const blocked={...b.win,get sessionStorage(){throw Error('disabled')}}
  assert.doesNotThrow(()=>guardLessonTab(blocked)())
  b.write()
  const onlyTab={...b.win,get localStorage(){throw Error('disabled')}}
  guardLessonTab(onlyTab)
  b.check(false)
})
