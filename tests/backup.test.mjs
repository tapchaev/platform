import test from 'node:test'
import assert from 'node:assert/strict'
import {createBackup} from '../school/backup.mjs'

function memory(entries={}){
  const map=new Map(Object.entries(entries).map(([k,v])=>[k,JSON.stringify(v)]))
  return {map,get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem(k,v){map.set(k,v)},read:k=>JSON.parse(map.get(k)??'null')}
}
const order=[1,2,3,4,11],path='cyborg.linux.path.v1',net='cyborg.linux.net.v1',cases='cyborg.linux.investigations.v1'
const file=(data,extra)=>JSON.stringify({app:'cyborg-obarg-progress',version:1,saved:5000,data,...extra})

test('a new browser receives the whole progress',()=>{
  const old=memory({[path]:{steps:{1:4},choices:{3:'nnn'},last:3,history:[{id:1,time:10},{id:2,time:20}]},[net]:{done:{1:30},steps:{2:3},last:2},
    'cyborg.linux.display.v1':{name:'Марат',hints:true},'cyborg.linux.vbox.earned.v1.3':{passed:2,total:2,time:9,example:false},'private.other':{secret:1}})
  const text=createBackup(old,order).save(5000),fresh=memory(),backup=createBackup(fresh,order)
  assert.equal(text.includes('secret'),false)
  const opened=backup.open(text)
  assert.deepEqual([opened.file,opened.here,opened.saved],[{lessons:2,net:1,works:1},{lessons:0,net:0,works:0},5000])
  assert.equal(backup.add(opened),true)
  assert.equal(fresh.read(path).last,3)
  assert.equal(fresh.read(path).choices[3],'nnn')
  assert.deepEqual(fresh.read(net),{steps:{2:3},done:{1:30},last:2})
  assert.equal(fresh.read('cyborg.linux.display.v1').name,'Марат')
  assert.equal(fresh.read('cyborg.linux.vbox.earned.v1.3').passed,2)
})
test('loading an older file never takes anything back',()=>{
  const store=memory({[path]:{steps:{},choices:{4:'nnnn'},last:4,history:[{id:1,time:10},{id:2,time:20},{id:3,time:30}]},[net]:{done:{1:1,2:2},steps:{3:4},last:3},'cyborg.linux.display.v1':{name:'Аня'}})
  const backup=createBackup(store,order)
  const opened=backup.open(file({[path]:{choices:{4:'n'},last:1,history:[{id:1,time:99},{id:11,time:40}]},[net]:{done:{1:9},steps:{3:1,2:5},last:1},'cyborg.linux.display.v1':{name:'Марат'}}))
  backup.add(opened)
  assert.deepEqual(store.read(path).history,[{id:1,time:10},{id:2,time:20},{id:3,time:30},{id:11,time:40}])
  assert.equal(store.read(path).choices[4],'nnnn');assert.equal(store.read(path).last,4)
  assert.deepEqual(store.read(net),{steps:{3:4},done:{1:1,2:2},last:3})
  assert.equal(store.read('cyborg.linux.display.v1').name,'Аня')
  const before=JSON.stringify([...store.map]);backup.add(opened);assert.equal(JSON.stringify([...store.map]),before)
})
test('foreign and damaged files are refused in plain words',()=>{
  const backup=createBackup(memory(),order)
  for(const text of ['','{','[]','null','{"app":"other","data":{}}',file(null),'x'.repeat(2e6+1),undefined])assert.match(backup.open(text).error,/не файл прогресса/)
  assert.match(backup.open(file({},{version:2})).error,/более новой/)
})
test('a file cannot smuggle unknown keys, prototypes or simulator text',()=>{
  const store=memory(),backup=createBackup(store,order)
  const evil=`{"app":"cyborg-obarg-progress","version":1,"saved":1,"data":{"__proto__":{"x":1},"cyborg.linux.theme.v1":"dark","evil":1,"${path}":{"steps":{"__proto__":{"y":1},"1":2},"history":[{"id":777,"time":1},{"id":1,"time":"1"}],"last":"<img>"},"${cases}":{"cases":[{"done":true,"tests":"<img onerror=1>"}]}}}`
  backup.add(backup.open(evil))
  assert.deepEqual([...store.map.keys()].sort(),[cases,path].sort())
  assert.equal(store.map.get(cases).includes('img'),false)
  assert.deepEqual(store.read(cases).medals,[true,false,false,false,false,false])
  assert.deepEqual(store.read(path).history,[]);assert.equal(store.read(path).last,undefined);assert.equal({}.y,undefined)
})
test('work inside the simulator stays when only its medals grow',()=>{
  const mine={index:2,cases:[1,2,3,4,5,6].map(n=>({n})),medals:[true]},store=memory({[cases]:mine}),backup=createBackup(store,order)
  backup.add(backup.open(file({[cases]:{medals:[false,true]}})))
  assert.deepEqual(store.read(cases).cases,mine.cases);assert.deepEqual(store.read(cases).medals.slice(0,3),[true,true,false])
})
test('a full storage is reported',()=>{
  const store=memory();store.setItem=()=>{throw Error('quota')}
  const backup=createBackup(store,order)
  assert.equal(backup.add(backup.open(file({[net]:{done:{1:1}}}))),false)
})
