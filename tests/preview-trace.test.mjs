import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import test from 'node:test'
import {collectPages,keepSteps} from './preview-trace.mjs'

for(const [existing,path] of [[true,'3'],[false,'/lesson/19']]){
  test('pageerror retains only anonymous steps after closing #'+path,async()=>{
    const size={width:375,height:812},steps=[[12,'click','BUTTON',2]]
    const page=Object.assign(new EventEmitter(),{
      url:()=>'about:blank#'+path+'?private=query',
      viewportSize:()=>size,
      evaluate(){throw Error('already closed')}
    })
    const pages=existing?[page]:[]
    const browser={contexts:()=>pages.length?[context]:[]}
    let record
    const context=Object.assign(new EventEmitter(),{
      exposeBinding(name,callback){record=callback},
      browser:()=>browser,pages:()=>pages,addInitScript(){}
    })
    await keepSteps(context)
    if(!existing){
      pages.push(page)
      context.emit('page',page)
    }
    record({page},...steps[0])
    record({page},13,'click','private text',2)
    record({page},'private name','focusin','INPUT',1)
    page.emit('pageerror',Error('private error text'))
    record({page},15,'change','SELECT',4)
    if(existing)assert.deepEqual(await collectPages(browser),[{path,size,steps}])
    pages.pop()
    assert.deepEqual(await collectPages(browser),[{path,size,steps}])
    assert.deepEqual(await collectPages({contexts:()=>[]}),[])
  })
}
