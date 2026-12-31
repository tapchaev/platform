// Check the actual course and cabinet HTML with all requests answered in memory.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {preview,go,fit,history,ids} from './preview.mjs'
import {serveDesk,frameName} from '../lab/pilot/desk/assets.mjs'
import {lessons} from '../lab/pilot/lessons.mjs'
import {machines} from '../lab/pilot/machines.mjs'

const course='http://127.0.0.1:58618',agent='http://127.0.0.1:58715'
const html=readFileSync(new URL('../index.html',import.meta.url))
const state={version:'test',platform:'darwin',arch:'arm64',ram:16,lessons,checks:{},examples:[],
  vms:machines.map(m=>({...m,state:'absent',ready:false}))}
await preview(async({open})=>{
  const p=await open(1440,910),unexpected=[]
  await p.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),path=u.pathname
    if(req.method()==='GET'){
      if(u.origin===course){
        if(path==='/')return r.fulfill({contentType:'text/html',body:html})
        if(path==='/lab-version')return r.fulfill({json:{version:'test',latest:null}})
        if(path==='/lab-status')return r.fulfill({json:{agent:true,diagnosis:'ready',virtualbox:true,mac:true}})
        if(path==='/favicon.ico')return r.fulfill({status:204})
      }else if(u.origin===agent){
        if(path==='/api/state')return r.fulfill({json:state})
        if(path==='/embed/17')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Статус</title>'})
        let response
        if(await serveDesk(path,frameName(path),(status,body,contentType)=>{response={status,body,contentType}},'test',[course]))
          return r.fulfill(response)
      }
    }
    unexpected.push([req.method(),u.origin,path])
    return r.abort()
  })
  const q=sel=>p.locator(sel)
  await p.goto(course+'/#/')
  const start=q('.tr-learn .tr-go[href="#/lesson/1"]').first()
  await start.press('Enter')
  assert.equal(await q('#fl-in').inputValue(),'')
  await go(p,course+'/',ids[16])
  await p.evaluate(()=>document.fonts.ready)
  const left=await q('.sc-instruction').boundingBox(),right=await q('.sc-term').boundingBox()
  assert.ok(right.x>=left.x+left.width-1)
  assert.equal(await p.getByText('Вставить команду').count(),0)
  assert.ok(await q('#sc-in').isVisible())
  const cabinet=async n=>{
    const t=lessons.find(x=>x.no===n)
    await p.goto(course+'/#/lab?lesson='+t.id)
    const f=p.frameLocator('iframe.vm-cabinet[src*="/cabinet/'+t.n+'"]')
    await f.locator('.vm-name h2').filter({hasText:t.ids[0]}).waitFor()
    return f
  }
  const f=await cabinet(47)
  const node=id=>f.locator('[data-do="machine:'+id+'"]')
  const task=lessons.find(t=>t.no===47)
  assert.deepEqual(await f.locator('.machine-caption b').allTextContents(),task.ids)
  for(const width of [1440,390,320]){
    await p.setViewportSize({width,height:800})
    for(const id of ['db-01','monitor-01']){
      await node(id).press('Enter')
      assert.equal(await f.locator('.vm-name h2').innerText(),id)
      const details=f.locator('details.about')
      if(!await details.evaluate(d=>d.open))await details.locator('summary').press('Enter')
      assert.equal(await details.locator('.ip code').innerText(),machines.find(m=>m.id===id).ip)
      assert.ok(await f.locator('html').evaluate(el=>el.scrollWidth<=innerWidth+1),'Сервер '+id+' на '+width)
      await fit(p)
    }
  }
  const g=await cabinet(17)
  const disk=g.locator('details.about')
  if(!await disk.evaluate(d=>d.open))await disk.locator('summary').press('Enter')
  assert.match(await disk.innerText(),/ГиБ/)
  await q('#root .tr-me:visible').press('Enter')
  await q('.co-profile').waitFor()
  await fit(p)
  assert.deepEqual(await history(p),[])
  assert.deepEqual(unexpected,[])
  console.log('Курс и панель Lab, два сервера, адреса и диск, 1440, 390, 320, без операций на ВМ')
})
