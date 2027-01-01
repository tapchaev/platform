// No transports or terminals. These messages are plain objects, not a running agent.
import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,storeResult,readResult,receiptFor,frameMessage} from '../lab/practice-only/desktop/receipts.mjs'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'

const task={id:45,n:22,no:21,keys:['ok','also']}
const exam={id:4,n:4,no:4,keys:['photos','copy']}
const report={passed:1,total:2,time:300,example:false,failed:['also']}
function synth(){
  const pending={serial:5,at:210,action:'check'}
  const notice={serial:5,n:22,ok:true,action:'check'}
  const result={time:300,passed:['ok'],installing:false}
  return {pending,notice,result,ready:true}
}

test('only an explicit completed action for this work produces a new local report',()=>{
  assert.deepEqual(receiptFor(task,synth()),report)
  for(const [key,edits] of Object.entries({
    pending:[null,{serial:6},{at:400},{action:'boot'}],
    notice:[null,{ok:false},{serial:7},{n:45},{n:21},{action:'verify-restart'}],
    result:[null,{installing:true},{passed:['ok','ok']},{passed:['unmapped']},{time:0},{time:100}],
  })){
    for(const edit of edits){
      const o=synth()
      o[key]=edit&&{...o[key],...edit}
      assert.equal(receiptFor(task,o),null)
    }
  }
  assert.equal(receiptFor(task,{...synth(),ready:false}),null)
  const o=synth()
  o.notice.action=o.pending.action='verify-restart'
  o.result.passed=['ok','also']
  const restart={...task,restartCheck:true}
  assert.equal(receiptFor(restart,o),null)
  o.result.passed=['ok']
  assert.deepEqual(receiptFor(restart,o),{...report,afterRestart:true})
  o.result.passed=['ok','also']
  o.result.verified=true
  assert.equal(receiptFor(restart,o).verified,true)
  o.pending.action=o.notice.action='check'
  assert.equal(receiptFor(restart,o).verified,undefined,'An ordinary check may carry a cached flag from an earlier boot')
  o.pending.action=o.notice.action='verify-shop'
  assert.equal(receiptFor(restart,o),null)
  assert.equal(receiptFor({...restart,n:49},{...o,notice:{...o.notice,n:49}}).verified,true)
})

test('GRADE-01 · last attempt and strongest full check survive reload in every practice',()=>{
  for(const row of tasks){
    const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
    const item={...row,keys:Object.keys(row.checks)},total=item.keys.length
    const complete={time:100,passed:total,total,failed:[],example:false,...(row.restartCheck?{verified:true}:{})}
    const partial={time:200,passed:total-1,total,failed:[item.keys.at(-1)],example:false}
    // The old format only recorded a flat last attempt.
    const key='daymayr.practice.result.v1.'+item.id
    data.set(key,JSON.stringify(complete))
    assert.deepEqual(readResult(item,storage),complete)
    assert.deepEqual(storeResult(item,{...partial,previous:{time:999}},storage),{...partial,previous:complete})
    assert.deepEqual(readResult(item,storage),{...partial,previous:complete})
    for(const stale of [null,{...partial,time:198},{...complete,time:200},{...partial,time:250,example:true}]){
      assert.deepEqual(storeResult(item,stale,storage),{...partial,previous:complete})
    }
    const ordinary={time:300,passed:total,total,failed:[],example:false}
    storeResult(item,ordinary,storage)
    assert.deepEqual(readResult(item,storage),row.restartCheck?{...ordinary,previous:complete}:ordinary)
    const again={...partial,time:400}
    storeResult(item,again,storage)
    assert.deepEqual(readResult(item,storage),{...again,previous:row.restartCheck?complete:ordinary})
    const retry={...complete,time:500}
    storeResult(item,retry,storage)
    assert.deepEqual(readResult(item,storage),retry)
    assert.deepEqual([...data.keys()],[key])
  }
})

test('GRADE-01 · failed writes and malformed previous results cannot replace verified work',()=>{
  const item={...task,restartCheck:true}
  const full={...report,time:100,failed:[],passed:2,verified:true}
  const saved=JSON.stringify(full)
  let encoded=saved
  const fail=()=>{throw Error('Storage disabled')}
  const storage={getItem:()=>encoded,setItem:fail}
  const transient=storeResult(item,report,storage)
  assert.deepEqual(transient,{...report,previous:full,temporary:true})
  assert.equal(encoded,saved)
  assert.deepEqual(readResult(item,storage),full)
  const unreadable={getItem:fail,setItem:(_,value)=>{encoded=value}}
  const later=storeResult(item,{...report,time:400},unreadable,transient)
  assert.equal(later.temporary,true)
  assert.deepEqual(later.previous,full)
  assert.equal(encoded,saved)
  for(const previous of [{...full,time:report.time},{...full,time:800},{...full,example:true},{...report,time:120}]){
    encoded=JSON.stringify({...report,previous})
    assert.deepEqual(readResult(item,storage),report)
  }
})

test('receipts admit only assigned keys and persist by lesson ID in an isolated namespace',()=>{
  const data=new Map([['cyborg.linux.vbox.last.v1.45','leave'],['cyborg.linux.vbox.earned.v1.45','leave']])
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  for(const edit of [{example:true},{failed:['other']},{passed:0,failed:['ok','ok']},{passed:1.2},{total:1},{time:NaN},{failed:undefined}]){
    assert.equal(normalize(task,{...report,...edit}),null)
  }
  assert.equal(readResult(task,storage),null)
  assert.deepEqual(storeResult(task,{...report,foreign:'private'},storage),report)
  assert.deepEqual(readResult(task,storage),report)
  assert.equal(data.size,3)
  assert(data.has('daymayr.practice.result.v1.45'))
  for(const [k,v] of data)if(k.startsWith('cyborg.'))assert.equal(v,'leave')
  assert.deepEqual(storeResult(task,{...report,time:100},storage),report)
  assert.deepEqual(readResult(task,storage),report)
  assert.equal(readResult({...task,id:22},storage),null)
  assert.equal(readResult({...task,keys:['ok','last']},storage),null)
  assert.deepEqual(normalize(exam,{...report,failed:['photos'],badPhotos:[0,1,1,3,7]}).badPhotos,[1,3])
  assert.equal(normalize(task,{...report,badPhotos:[1],verified:true}).badPhotos,undefined)
  assert.equal(normalize(task,{...report,verified:true}).verified,undefined)
})

test('a failed write keeps the current report visible without replacing the saved one',()=>{
  const blocked=()=>{throw new Error('Storage disabled')}
  const previous={...report,time:100}
  for(const storage of [{getItem:blocked,setItem:blocked},{getItem:()=>JSON.stringify(previous),setItem:blocked}]){
    const result=storeResult(task,report,storage)
    assert.deepEqual(result,{...report,temporary:true})
    assert.deepEqual(readResult(task,storage),storage.getItem===blocked?null:previous)
    assert.deepEqual(normalize(task,result),report)
  }
})

test('messages come only from the active frame and its configured origin',()=>{
  const origin='http://127.0.0.1:58715',frame={contentWindow:{}},type='daymayr.lab.v1'
  const e={source:frame.contentWindow,origin,data:{type,n:22,event:'state'}}
  assert.equal(frameMessage(e,frame,origin,type,22),e.data)
  for(const patch of [{source:{}},{origin:'http://127.0.0.1:4173'},{data:null},{data:{type,n:21}},{data:{type,n:45}},{data:{type:'other',n:22}}]){
    assert.equal(frameMessage({...e,...patch},frame,origin,type,22),null)
  }
  assert.equal(frameMessage(e,null,origin,type,22),null)
})
