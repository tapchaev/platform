import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const source=readFileSync(new URL('../school/studio.js',import.meta.url),'utf8')
const studio=new Function('courseLab','ox','OE','sessionStorage',source+'\nreturn createStudio')
function tab(){
  const data=new Map()
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}
}

// Remount Practice with fresh hooks and the same tab, without loading a server.
function open(storage,id=3,local=true,count=3){
  const slots=[]
  let at,middle,guide
  const React={
    createElement:(type,props,...children)=>({type,props,children}),
    useState(initial){
      const i=at++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=v}]
    },
    useRef(current){return slots[at++]??={current}},
    useLayoutEffect:f=>f()
  }
  const lab={local,supports:()=>true,instructions:()=>''}
  const {Practice}=studio(lab,{[id]:{homework:{steps:Array(count)}}},()=>'',storage)(React,{order:[id]})
  function draw(){
    at=0
    const page=Practice({id,onStep:value=>{middle=value}})
    const item=page.children.find(c=>c?.props?.key==='guide')
    guide=item?.type(item.props)
  }
  draw()
  return {
    get step(){return guide?.props['data-step']},
    get middle(){return middle},
    click(label){
      const row=guide.children[0]
      const buttons=row.type==='button'?[row]:row.children
      buttons.find(b=>b?.type==='button'&&b.children[0]===label).props.onClick()
      draw()
    }
  }
}

test('Lab · после перезагрузки шаг остаётся у своего урока в этой вкладке',()=>{
  const storage=tab(),page=open(storage)
  page.click('Сделано, к шагу 2')
  assert.equal(page.step,2)
  assert.equal(open(storage).step,2)
  assert.equal(open(storage,5).step,1)
  assert.equal(open(tab()).step,1)
})

test('Lab · самопроверка, возврат назад и сброс через «Все шаги»',()=>{
  const storage=tab(),page=open(storage)
  page.click('Сделано, к шагу 2')
  page.click('Сделано, к шагу 3')
  page.click('Сделано, осталась проверка')
  const check=open(storage)
  assert.equal(check.step,4)
  assert.equal(check.middle,false)
  check.click('Назад')
  assert.equal(open(storage).step,3)
  assert.equal(check.middle,true)
  open(storage,5).click('Сделано, к шагу 2')
  check.click('Все шаги')
  assert.equal(check.step,undefined)
  assert.equal(open(storage).step,1)
  assert.equal(open(storage,5).step,2)
  assert.equal(storage.data.size,1)
  check.click('По шагам с Асланом')
  assert.equal(check.step,1)
})

test('Lab · повреждённая или устаревшая позиция и недоступное хранилище',()=>{
  const storage=tab()
  open(storage).click('Сделано, к шагу 2')
  assert.equal(storage.data.size,1)
  const [key]=storage.data.keys()
  for(const value of ['-1','1.5','4','bad','true','[2]']){
    storage.setItem(key,value)
    assert.equal(open(storage).step,1,value)
  }
  const blocked=()=>{throw Error('disabled')}
  const page=open({getItem:blocked,setItem:blocked,removeItem:blocked})
  page.click('Сделано, к шагу 2')
  assert.equal(page.step,2)
  page.click('Назад')
  assert.equal(page.step,1)
})

test('Сайт и урок без шагов не открывают и не перезаписывают позицию Lab',()=>{
  const storage=tab()
  open(storage).click('Сделано, к шагу 2')
  const web=open(storage,3,false)
  assert.equal(web.step,undefined)
  web.click('По шагам с Асланом')
  assert.equal(web.step,1)
  assert.equal(open(storage,3,true,0).step,undefined)
  assert.equal(open(storage).step,2)
})

test('темп тестера не добавляет обратно уроки из-за отсутствия локальных квитанций',()=>{
  const React={createElement:(type,props,...kids)=>({type,props,kids}),useState:fn=>[fn(),()=>{}]}
  const path={order:[1,2,3,4],chapters:[{ticket:1}],solved:()=>false,time:ids=>ids.length*10,format:n=>n+' мин'}
  const lab={pilot:true,supports:id=>id>2,finished:()=>false}
  const make=new Function('courseLab','strictUI',source+'\nreturn createStudio')(lab,{Row:'row',plural:()=>''})
  const estimate=done=>JSON.stringify(make(React,path).Pace({done}))
  const complete=estimate(()=>true)
  assert.doesNotMatch(complete,/займут ещё|работы на сервере и заявки/)
  assert.match(complete,/Уроки Linux в браузере пройдены/)
  assert.match(estimate(id=>id<4),/10 мин/)
  lab.pilot=false
  assert.match(estimate(()=>true),/займут ещё 45 мин/)
})
