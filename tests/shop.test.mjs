import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createShopModel} from '../school/shop/model.mjs'
import {chapters} from '../school/path.mjs'
const shop=createShopModel(chapters)
const sample=n=>shop.state([],()=>false,{},n)
const result=(ids,tickets=[],layout)=>shop.state(ids.map(id=>({id})),t=>tickets.includes(t),layout)
test('every demo frame matches the corresponding real achievements in syllabus order',()=>{
  for(let n=0;n<=15;n++){
    const chaptersDone=chapters.slice(0,n)
    const actual=result(chaptersDone.flatMap(c=>c.ids),chaptersDone.map(c=>c.ticket))
    assert.equal(sample(n).count,n)
    assert.equal(actual.count,n)
    assert.deepEqual(actual.steps,sample(n).steps)
    assert.ok(actual.steps.every(s=>s.effect&&!s.href.includes('undefined')))
    assert.equal(actual.next?.id,n<15?n+1:undefined)
  }
})
test('completed catalogue layout unlocks display, not infrastructure, independently of XP',()=>{
  const layout=Object.fromEntries(shop.files.map((file,i)=>[file,shop.dirs[i]]))
  assert.equal(result([],[],layout).started,false)
  layout.copy=true
  assert.equal(result([],[],layout).next.href,'#linux-lab/1')
  assert.equal(result([1]).next.href,'#/lesson/2')
  assert.equal(result([1,2,3]).next.href,'#/lesson/4')
  assert.equal(result([4]).has(1),true)
  assert.equal(result([], [1]).has(2),true)
  assert.equal(result([], [1]).has(3),false)
  assert.equal(result([], [5]).has(6),true)
  assert.equal(result([], [4]).has(10),true)
  assert.equal(result([], [6]).has(15),false)
  assert.equal(result([49]).has(15),false)
  assert.equal(result([49],[6]).has(15),true)
})
test('cart validates inventory, sizes, branch and checkout before recording a sale',()=>{
  const bag={'0-M':2,'5-42':1}
  const final=sample(15)
  assert.equal(shop.sale(sample(14),bag,{},0),null)
  assert.equal(shop.sale(final,{}, {},0),null)
  assert.equal(shop.sale(final,bag,{},2),null)
  assert.equal(shop.sale(final,bag,{'0-M':2},0),null)
  assert.equal(shop.sale(result([49],[6,3]),bag,{},1),null)
  assert.deepEqual(shop.cleanBag({'5-60':1,'0-M':500,'1-L':'10','0-XL':-1}),{'0-M':3})
  const sale=shop.sale(final,bag,{},1)
  assert.equal(sale.total,18900*0.8*2+12500)
  assert.deepEqual(sale.sold,bag)
  assert.deepEqual(shop.cleanBag(bag,sale.sold),{'0-M':1,'5-42':1})
})
