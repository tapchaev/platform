import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {startPreview} from '../server/account-preview.mjs'
import {coursePreview} from '../server/course-preview.mjs'

test('Две сборки. Гость, два покупателя, ожидание, оплаченный доступ и полный возврат',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cyberobarg-content-'))
  let time=Date.now()
  const release=time+60000
  function edition(label){
    const root=join(dir,label)
    mkdirSync(join(root,'assets'),{recursive:true})
    writeFileSync(join(root,'index.html'),label)
    writeFileSync(join(root,'.generated.json'),JSON.stringify([label+'.json',label+'.js']))
    for(const format of ['json','js'])writeFileSync(join(root,'assets',label+'.'+format),label)
    return root
  }
  const course=coursePreview({free:edition('free'),full:edition('owned'),now:()=>time,opens:release})
  const {site,close}=await startPreview({port:0,course})
  t.after(async()=>{await close();rmSync(dir,{recursive:true,force:true})})
  function student(){
    let profile
    const cookies=new Map()
    async function request(url,body,status=200,options={}){
      const response=await fetch(site+url,{method:body?'POST':'GET',headers:{
        'Content-Type':'application/json',origin:site,...(profile?{'X-Profile':profile}:{}),cookie:[...cookies.values()].join('; ')},
        body:body?JSON.stringify(body):undefined,redirect:'manual',...options})
      for(const row of response.headers.getSetCookie())cookies.set(row.split('=')[0],row.split(';')[0])
      assert.equal(response.status,status,url)
      assert.match(response.headers.get('cache-control'),/no-store/)
      return response
    }
    const api=async(path,data,status)=>(await request('/api/'+path,data,status)).json()
    async function login(email){
      const {version,digest}=await api('consent')
      const {demoCode}=await api('email/start',{email,consent:version,digest})
      await api('email/verify',{code:demoCode})
      profile=(await api('me')).profile
      assert.ok(profile)
    }
    return {request,api,login}
  }
  const a=student(),b=student(),guest=student(),files=['/full/','/full/index.html','/full/assets/owned.js','/full/assets/owned.json']
  for(const path of ['/','/assets/free.json'])assert.equal(await (await guest.request(path)).text(),'free')
  for(const path of ['/assets/owned.js','/course','/settings','/.generated.json'])await guest.request(path,null,404)
  for(const path of files)await guest.request(path,null,401)
  await a.login('one@example.test')
  await b.login('two@example.test')
  const before=await a.api('order')
  assert.equal(before.offer.amount,290000)
  const {order}=await a.api('order/buy',{version:before.offer.version,accepted:before.approval})
  assert.equal(order.status,'pending')
  await a.api('order/simulate',{id:order.id,success:true})
  const paid=await a.api('order/check',{id:order.id})
  assert.equal(paid.order.status,'paid')
  assert.equal(paid.access,'waiting')
  for(const path of files)await a.request(path,null,403)
  time=release
  for(const path of files){
    const response=await a.request(path)
    assert.equal(response.headers.get('vary'),'Cookie, Accept-Encoding')
    assert.equal(await response.text(),'owned')
    await b.request(path,null,403)
  }
  await a.request('/full/assets/owned.js',null,200,{method:'HEAD'})
  await a.request('/full/assets/free.json',null,404)
  const refunded=await a.api('order/refund',{id:order.id})
  assert.equal(refunded.order.status,'refunded')
  for(const path of files)await a.request(path,null,403)
  assert.equal((await a.api('order')).access,'closed')
  await a.api('logout',{})
  await a.request('/full/',null,401)
})
