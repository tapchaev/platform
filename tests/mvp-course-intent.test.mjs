import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {courseIntent} from '../school/course-intent.mjs'
import {resumePreview} from '../school/web-build.mjs'
import {ticketTitles} from '../school/trial-home.mjs'
import {chapters} from '../school/path.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {lessons as net} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'

const order=chapters.flatMap(c=>c.ids)
const path={order,number:id=>order.indexOf(id)+1,chapterOf:id=>chapters.find(c=>c.ids.includes(id)),
  forTicket:n=>chapters.find(c=>c.ticket===n)}
const tickets=ticketTitles(name=>readFileSync(new URL('../'+name,import.meta.url),'utf8'))
const intent=route=>courseIntent(route,path,courseTitles,net,apps,tickets)

test('Прямая закладка открывается после входа, фрагмент не задаёт адрес перенаправления',()=>{
  for(const [search,expected] of [['?resume=login','/#/account?next=/order'],['?resume=order','/#/order']]){
    for(const route of ['/lesson/11','/lesson/3?lab=1','/net/7','/app/1','/review?mode=lpic1','networks/6',
      'https://example.test/','//example.test','/account','/order','/lesson/11?from=/app/2']){
      const store=new Map([['checkout.return.path','/lesson/2']])
      let destination
      const page={location:{search,hash:'#'+route},history:{replaceState:(_,__,url)=>{destination=url}},
        sessionStorage:{setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}}
      resumePreview(page)
      assert.equal(destination,expected)
      assert.equal(store.get('checkout.return.path'),intent(route)?route:undefined)
      Object.defineProperty(page,'sessionStorage',{get(){throw Error('disabled')}})
      resumePreview(page)
      const url=new URL(destination,'http://127.0.0.1:4173')
      assert.equal(url.pathname,'/')
      assert.equal(url.search,'')
      if(!intent(route))assert.equal(destination,expected)
      else{
        const next=url.hash.slice(1)
        const order=search==='?resume=login'?new URLSearchParams(next.split('?')[1]).get('next'):next
        assert.equal(order,'/order?next='+encodeURIComponent(route))
      }
    }
  }
  for(const id of order.filter(id=>id>=3)){
    const match=intent('/lesson/'+id+'?lab=1')
    assert.equal(match.name,'Практика · '+path.number(id)+'. '+courseTitles[id])
  }
  for(const route of ['/lesson/2?lab=1','/lesson/50?lab=1','/net/2?lab=1'])assert.equal(intent(route),null)
})

test('Возврат из заказа сохраняет номер и название каждой из 67 страниц курса',()=>{
  for(const [i,id] of order.entries())assert.deepEqual(intent('/lesson/'+id),
    {name:'Linux · '+(i+1)+'. '+courseTitles[id],back:'#/courses/'+path.chapterOf(id).id})
  for(const [i,item] of net.entries())assert.deepEqual(intent('/net/'+item.id),
    {name:'Сети · '+(i+1)+'. '+item.title,back:'#/net'})
  for(const [i,item] of apps.entries())assert.deepEqual(intent('/app/'+item.id),
    {name:'Своё приложение · '+(i+1)+'. '+item.title,back:'#/dev'})
})
test('У всех 12 заданий остаётся название и ссылка на программу',()=>{
  for(const key of ['networks','linux-lab']){
    assert.ok(intent(key))
    for(const [i,title] of tickets[key].entries()){
      const chosen=intent(key+'/'+(i+1))
      assert.ok(chosen.name.endsWith((i+1)+'. '+title))
      assert.equal(chosen.back,key==='networks'?'#/net':'#/courses/'+path.forTicket(i+1).id)
    }
  }
  assert.equal(intent('/review?mode=lpic1').name,'Вопросы LPIC-1')
  for(const page of ['shop','project','courses','lab','dev','net','review'])assert.ok(intent('/'+page))
})
test('Для возврата подходят только существующие разделы и канонические номера',()=>{
  for(const route of [null,42,'','lesson/3','/lesson/50','/net/0','/app/4','networks/7','linux-lab/03',
      '/review?mode=lpic1&extra=1','https://example.test/','//example.test','/order','/account','constructor','/lab#x',
      '/lesson/3?next=/review','/net/1\n','/lesson/03','networks/1?fallback=1','/net/9999999999999999']){
    assert.equal(intent(route),null,route)
  }
})
