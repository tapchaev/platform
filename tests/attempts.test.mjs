// Read and feed receipts only. No Lab, VM, external communication or real storage.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {lessons} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'
import {chapters,minutes} from '../school/path.mjs'
import {createBackup} from '../school/backup.mjs'

const read=name=>readFileSync(new URL('../school/'+name,import.meta.url),'utf8')
const source=read('virtualbox/ui.js'),work=lessons.map(practiceTask),cards=createLabCards(lessons)
const order=chapters.flatMap(c=>c.ids),criteria=Object.fromEntries(work.map(t=>[t.id,t.count]))
const path=runInNewContext(read('progress.js')+'\ncreateLinuxPath')
const receipt=(total,time,rest={})=>({passed:total,total,time,example:false,...rest})
const prefix='cyborg.linux.vbox.'
function browser(data=new Map()){
  const store={get length(){return data.size},key:n=>[...data.keys()][n],
    getItem:key=>data.get(key)??null,setItem:(key,v)=>data.set(key,v)}
  // Use the receipt logic itself, stopping before any React hooks or iframe.
  let events=0
  const factory=runInNewContext(source.slice(0,source.indexOf('  function useReceipt('))+
    'return {last,credited,passedAt,record,earlier}}\ncreateCourseLab',{
    location:{origin:'http://127.0.0.1:8000'},localStorage:store,Event,window:{dispatchEvent(){events++}}})
  const lab=factory({}, {}, work,cards)
  const record=(id,r)=>lab.record(id,work.find(t=>t.id===id),r)
  return {lab,record,data,events:()=>events,copy:createBackup(store,order),path:path(chapters,minutes,store,criteria)}
}
for(const id of [21,35,49])test('старый полный зачёт до нового критерия · '+id,()=>{
  const total=criteria[id],old=receipt(total-1,15)
  for(const key of ['last','earned']){
    const b=browser(new Map([[prefix+key+'.v1.'+id,JSON.stringify(old)]]))
    assert.ok(b.path.completedLessons().has(id))
    assert.equal(b.lab.passedAt(id),15)
    assert.equal(b.lab.earlier(id).time,15)
    assert.equal(b.lab.last(id),null)
    b.record(id,receipt(total,16,{example:true}))
    const fresh=browser(b.data)
    assert.equal(fresh.lab.passedAt(id),15)
    assert.equal(fresh.lab.last(id).example,true)
    const issue=Object.keys(cards.find(t=>t.lesson===id).checks).at(-1)
    fresh.record(id,receipt(total,17,{passed:total-1,failed:[issue]}))
    const after=browser(fresh.data)
    assert.equal(after.lab.passedAt(id),15)
    assert.equal(after.lab.last(id).failed[0],issue)
    after.record(id,receipt(total,18,{failed:[]}))
    assert.equal(after.lab.passedAt(id),18)
    assert.equal(after.lab.earlier(id),null)
    assert.equal(after.lab.last(id).passed,total)
    const legacy=browser(new Map([[prefix+'earned.v1.'+id,JSON.stringify(old)]]))
    assert.ok(legacy.copy.add(legacy.copy.open(after.copy.save())))
    assert.equal(browser(legacy.data).lab.passedAt(id),18)
  }
})
test('47 работ · пересдача, причина ошибки, перезагрузка, старый отчёт и пример',()=>{
  for(const {id,count,n} of work){
    const b=browser(),first=Object.keys(cards.find(t=>t.lesson===id).checks)[0]
    b.record(id,receipt(count,10,{example:true}))
    assert.equal(b.lab.credited(id),false)
    b.record(id,receipt(count,20,{verified:true,failed:[]}))
    assert.equal(b.lab.last(id).verified===true,[15,36,38,39,49].includes(n))
    b.record(id,receipt(count,30,{passed:count-1,failed:[first]}))
    assert.equal(b.lab.passedAt(id),20)
    const second=browser(b.data)
    assert.equal(second.lab.last(id).failed[0],first)
    assert.ok(second.path.completedLessons().has(id))
    for(const stale of [29,30])assert.equal(second.record(id,receipt(count,stale)),undefined)
    assert.equal(second.events(),0)
    assert.equal(second.lab.last(id).passed,count-1)
    assert.equal(second.lab.passedAt(id),20)
    const merged=browser()
    assert.ok(merged.copy.add(merged.copy.open(second.copy.save())))
    assert.equal(merged.lab.passedAt(id),20)
    assert.equal(merged.lab.last(id).failed[0],first)
    second.record(id,receipt(count,40,{example:true}))
    assert.equal(second.lab.last(id).failed,undefined)
    assert.equal(second.lab.passedAt(id),20)
  }
})
test('неизвестный критерий, дубли и противоречивые счётчики не дают зачёт',()=>{
  const id=3,total=criteria[id],b=browser()
  for(const patch of [{passed:total+1},{passed:-1},{passed:total-1,failed:['unknown']},
    {passed:total-2,failed:['dirs','dirs']},{failed:['dirs']},{time:-1},{failed:'dirs'},{example:1}])
    assert.equal(b.record(id,receipt(total,10,patch)),undefined)
  assert.equal(b.events(),0)
  assert.equal(b.lab.last(id),null)
  b.data.set(prefix+'last.v1.3',JSON.stringify(receipt(total,9,{failed:['dirs']})))
  assert.ok(!b.lab.credited(id)&&!b.path.completedLessons().has(id))
})
test('две вкладки видят один и тот же самый дальний шаг',()=>{
  const store=new Map(),api={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  const tab=()=>{
    const tracker=path(chapters,minutes,api,criteria),user={last:3,steps:{},choices:{},history:[]}
    tracker.initialize([{lessons:order.map(id=>({id}))}],user)
    return step=>{user.choices[3]='nn';user.steps[3]=step;tracker.sync(3);return user.steps[3]}
  }
  const older=tab(),newer=tab()
  assert.equal(newer(507),507)
  assert.equal(older(506),507)
  assert.equal(JSON.parse(store.get('cyborg.linux.path.v1')).steps[3],507)
})
