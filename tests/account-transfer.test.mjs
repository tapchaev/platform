import test from 'node:test'
import assert from 'node:assert/strict'
import {createAccount} from '../school/account.mjs'
import {createBackup} from '../school/backup.mjs'

const path='cyborg.linux.path.v1',mark='cyborg.account.v1'
const history=(...ids)=>JSON.stringify({history:ids.map(id=>({id,time:id*1000}))})
function guest(...responses){
  const data=new Map([[path,history(1,2)]])
  const storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  const backup=createBackup(storage,[1,2,3,4],true),progress=backup.save()
  data.set(path,history(3))
  const calls=[]
  const win={localStorage:storage,document:{addEventListener(){},removeEventListener(){}},
    setInterval:()=>1,clearInterval(){},
    async fetch(url,{method,headers,body}){
      calls.push([method,url,headers['X-Profile']])
      if(url==='/api/me')return Response.json({in:true,profile:'first',registration:{yandex:true}})
      if(url==='/api/logout')return Response.json({ok:true})
      if(method==='PUT')return Response.json({version:2,progress:JSON.parse(body).progress})
      const reply=responses.shift()
      const status=typeof reply==='function'?reply(data):reply
      if(status==='offline')throw TypeError('offline')
      return Response.json(status===200?{progress}:{},{status:status==='invalid'?200:status})
    }}
  const load=(restart)=>createAccount(win,backup,{pilot:true,normalize:n=>n,apply(){},erase:()=>data.clear(),restart})
  return {account:load(),load,data,calls}
}

test('После одного сбоя перед переносом видны обе истории, отправка ждёт согласия',async()=>{
  for(const first of [503,'offline']){
    const {account,data,calls}=guest(first,200)
    const state=await account.open(true)
    assert.equal(state.now,'ask')
    assert.deepEqual([state.here.lessons,state.account.lessons],[1,2])
    assert.equal(data.has(mark),false)
    assert.equal(data.get(path),history(3))
    assert.deepEqual(calls.slice(1),[['GET','/api/progress','first'],['GET','/api/progress','first']])
    await account.settle(true)
    assert.equal(account.get().now,'in')
    assert.deepEqual(calls.slice(3),[['PUT','/api/progress','first']])
  }
})

test('Обновление профиля после сбоя снова предлагает выбор, пока гость не вышел',async()=>{
  const {account,load,data,calls}=guest('offline','invalid',200)
  assert.equal((await account.open(true)).now,'limited')
  const after=load()
  assert.equal((await after.open(true)).now,'ask')
  assert.deepEqual([...data],[[path,history(3)]])
  assert.ok(calls.every(([method])=>method==='GET'))
})

test('При недоступности истории сохраняется выход без записи прогресса гостя',async()=>{
  const {account,data,calls}=guest(503,503)
  const state=await account.open(true)
  assert.equal(state.now,'limited')
  assert.equal(state.progressUnavailable,true)
  await account.settle(true)
  assert.equal(await account.exchange(true),false)
  assert.equal(await account.leave(),true)
  assert.deepEqual(calls.slice(1),[['GET','/api/progress','first'],['GET','/api/progress','first'],['POST','/api/logout','first']])
  assert.deepEqual([...data],[[path,history(3)]])
})

test('Истёкший или сменившийся сеанс прерывает сравнение и не допускает перенос',async()=>{
  for(const replies of [[401],[409],[503,401],[503,409]]){
    const {account,data,calls}=guest(...replies)
    const state=await account.open(true)
    assert.equal(state.now,'out')
    assert.equal(state.lost,true)
    await account.settle(true)
    assert.deepEqual(calls.slice(1),replies.map(()=>['GET','/api/progress','first']))
    assert.deepEqual([...data],[[path,history(3)]])
  }
})

test('Запоздалый отказ не снимает новую привязку соседней вкладки даже у того же ученика',async()=>{
  for(const status of [401,409])for(const profile of ['first','other']){
    const updated=[[path,history(4)],[mark,JSON.stringify({profile})]]
    const {load,data,calls}=guest(503,store=>{
      for(const [key,value] of updated)store.set(key,value)
      return status
    })
    let restarts=0
    const account=load(()=>restarts++)
    await account.open(true)
    assert.deepEqual([...data],updated)
    assert.equal(restarts,1)
    assert.deepEqual(calls.slice(1),[['GET','/api/progress','first'],['GET','/api/progress','first']])
  }
})
