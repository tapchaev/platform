import test from 'node:test'
import assert from 'node:assert/strict'
import {startLanding} from '../school/web-landing.mjs'

const settle=()=>new Promise(resolve=>setImmediate(resolve))
function page(load){
  const events=new EventTarget(),timers=new Map(),buttons=new Set()
  const env=Object.assign(events,{
    linuxPath:{screenTitle:()=> 'Мой урок'},
    location:{hash:'#map',reload(){env.reloaded=true}},
    document:{
      body:{setAttribute(){},removeAttribute(){}},
      createElement(tag){return {tag,remove(){buttons.delete(this)},focus(){env.focus=this}}}
    },
    setTimeout(fn,delay){assert.equal(delay,30000);timers.set(fn,delay);return fn},
    clearTimeout(id){timers.delete(id)}
  })
  const root={prepend:b=>buttons.add(b)}
  startLanding('./landing.js',{},root,{},load,env)
  return Object.assign(env,{
    go(hash){env.location.hash=hash;env.dispatchEvent(new Event('hashchange'))},
    expire(){for(const fn of [...timers.keys()]){timers.delete(fn);fn()}},
    timers,buttons
  })
}

test('Долгое ожидание главной оставляет одну кнопку. Опоздавший ответ не меняет страницу',async()=>{
  const late=Promise.withResolvers()
  let started=0
  const p=page(()=>late.promise)
  p.go('#start')
  assert.equal(p.timers.size,1)
  p.expire()
  assert.equal(p.buttons.size,1)
  assert.equal(p.focus.tag,'button')
  p.focus.onclick()
  assert.equal(p.reloaded,true)
  late.resolve({default(){started++}})
  await settle()
  assert.equal(started,0)
  assert.equal(p.buttons.size,1)
})

test('Уход в урок отменяет ожидание. Ответ старой попытки не забирает фокус у ученика',async()=>{
  const late=Promise.withResolvers()
  let calls=0,started=0
  const ok={default(){started++}}
  const p=page(()=>++calls===1?late.promise:Promise.resolve(ok))
  p.go('#/lesson/3')
  assert.equal(p.timers.size,0)
  assert.equal(p.document.title,'Мой урок — Linux')
  p.expire()
  late.resolve(ok)
  await settle()
  assert.equal(p.focus,undefined)
  assert.equal(started,0)
  p.go('#map')
  await settle()
  p.go('#start')
  assert.equal(started,1)
  assert.equal(p.buttons.size,0)
  assert.equal(p.timers.size,0)
})

test('Ошибка при запуске главной предлагает перезагрузку и сохраняет переход в урок',async()=>{
  let starts=0
  const p=page(async()=>({default(){starts++;throw Error('init')}}))
  await settle()
  assert.equal(p.timers.size,0)
  assert.equal(p.buttons.size,1)
  p.go('#/lesson/3')
  assert.equal(p.buttons.size,0)
  assert.equal(p.document.title,'Мой урок — Linux')
  p.go('#map')
  await settle()
  assert.equal(starts,1,'avoid installing listeners twice after partial initialization')
  assert.equal(p.buttons.size,1)
})

test('Два сетевых отказа показывают одну кнопку. Свежая попытка открывает главную',async()=>{
  const loads=[]
  let started=0
  const p=page(async path=>{
    loads.push(path)
    if(loads.length<=2)throw Error('offline')
    return {default(){started++}}
  })
  await settle()
  assert.equal(p.buttons.size,1)
  assert.equal(loads.length,2)
  assert.notEqual(loads[0],loads[1])
  p.go('#/lesson/3')
  p.go('#map')
  await settle()
  assert.equal(p.buttons.size,0)
  assert.equal(p.timers.size,0)
  assert.equal(new Set(loads).size,3)
  assert.equal(started,1)
})
