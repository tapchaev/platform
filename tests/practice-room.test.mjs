import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chapters,minutes,developer} from '../school/path.mjs'
import {requireBudget} from '../lab/pilot/host-memory.mjs'
import {serveDesk} from '../lab/pilot/desk/assets.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const GiB=2**30,server=read('lab/pilot/server.mjs')

test('a launch refusal keeps its own words, raw tool output never reaches the page',()=>{
  const own=new Function('return '+server.match(/export const ownMessage=(.+)/)[1])()
  assert.ok(own('Mac сейчас перегружен. Подожди снижения нагрузки и повтори запуск.'))
  assert.ok(own('Память Mac переполнена: 12,6 ГиБ ушло в подкачку на диск.'))
  assert.ok(!own('VBoxManage: error: Код возврата NS_ERROR_FAILURE'))
  assert.ok(!own('ssh: connect to host 127.0.0.1 port 2222: Connection refused'))
  assert.ok(!own('Я'.repeat(300)))
})
test('a memory refusal carries the three numbers the panel draws',async()=>{
  const vms=[{id:'linux-01',ram:2,state:'poweroff'}]
  const mac=over=>async()=>({platform:'darwin',total:16*GiB,available:4*GiB,pressure:1,swap:0,load:1,cpus:8,guests:0,...over})
  const refused=await requireBudget(vms,['linux-01'],[],mac({swap:12*GiB})).then(()=>null,e=>e)
  assert.match(refused.message,/^Память Mac переполнена/)
  assert.deepEqual(refused.memory,{total:16,available:4,required:3})
  const low=await requireBudget(vms,['linux-01'],[],mac({pressure:2})).then(()=>null,e=>e)
  assert.equal(low.memory.required,3)
})
test('the practice room finds its character and letters inside the installed Lab',async()=>{
  const pack=read('lab/package-local.py')
  for(const [url,file] of [['/geologica-cyr.woff2','assets/trail/geologica-cyr.woff2'],['/geologica-lat.woff2','assets/trail/geologica-lat.woff2']]){
    let sent;await serveDesk(url,null,(status,body)=>{sent=[status,body.length]},'t',[])
    assert.equal(sent[0],200,url);assert.ok(sent[1]>1000,url)
    assert.ok(pack.includes("'"+file+"'"),file)
  }
})
test('one main button at a time, and a finished training stays quiet',()=>{
  const ui=read('school/virtualbox/ui.js'),studio=read('school/studio.js'),css=read('school/virtualbox/room.css')
  assert.match(ui,/quietly=success&&won===receipt\.time&&task\.kind==='train'/)
  assert.match(studio,/'Сделано, осталась проверка':'Сделано, к шагу '/)
  // The way back to an earlier lesson is never called a skip.
  const createPath=new Function(read('school/progress.js')+';return createLinuxPath')()
  const createStudio=new Function('courseLab',studio+';return createStudio')({supports:()=>false})
  const dev=developer.flatMap(g=>g.ids)
  for(const [route,ids] of [['all',chapters.flatMap(g=>g.ids)],['dev',dev]]){
    const history=ids.slice(1).map(id=>({id,time:id}))
    const store={getItem:k=>k==='cyborg.linux.path.v1'?JSON.stringify({route,history}):null}
    const path=createPath(chapters,minutes,store,{},[],minutes,dev)
    const {Next}=createStudio({createElement:(_,props,text)=>[props.href,text]},path)
    assert.deepEqual(Next({id:ids.at(-1),skip:true}),['#/lesson/'+ids[0],'К пропущенному уроку 1'])
    history.length=0
    assert.deepEqual(Next({id:ids[0],skip:true}),['#/lesson/'+ids[1],'Пропустить, к уроку 2'])
  }
  assert.match(css,/\[data-done=true\] \.vm-brief>\.sp-practice\{display:none\}/)
  assert.ok(!/style=/.test(read('lab/pilot/desk/console.html')),'the frame forbids inline styles')
})
