import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {chapters,minutes} from '../school/path.mjs'
import {lessons,levels,profiles} from '../audit/catalog.mjs'
import {sources,cases} from '../audit/networks.mjs'
import {followUp} from '../school/student-voice.mjs'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const standalone=read('index.html')
const src=JSON.parse(standalone.slice(standalone.indexOf('ox={"1":{"brief":')+3,standalone.indexOf(',Wn={login:')))
const byId=chapters.flatMap(t=>t.ids)
const segment=runInNewContext(read('school/source-blocks.js')+'\nsourceBlocks')
const key='cyborg.linux.path.v1'
function app(storage){
 const createLinuxPath=runInNewContext(read('school/progress.js')+'\ncreateLinuxPath')
 const path=createLinuxPath(chapters,minutes,{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v})
 const profile={last:1,history:[],choices:{},steps:{}}
 path.initialize([{lessons:byId.map(id=>({id}))}],profile)
 return {profile,path}
}
test('a late write from another lesson keeps the first result and self-mark, without duplicate XP',()=>{
 const storage={}
 const a=app(storage),b=app(storage)
 a.profile.history.push({id:11,time:25})
 a.profile.choices[11]='nnn'
 a.path.sync(11)
 a.path.toggle(11)
 b.profile.history.push({id:15,time:55})
 b.profile.choices[15]='nn'
 b.path.sync(15)
 assert.deepEqual(JSON.parse(storage[key]).history.map(e=>e.id),[11,15])
 a.profile.choices[11]='n'
 a.path.sync(11)
 const check=JSON.parse(storage[key])
 assert.deepEqual(check.checked,[11])
 assert.deepEqual(check.history.map(e=>e.id),[11,15])
 assert.deepEqual(check.choices,{11:'n',15:'nn'})
})
test('display preferences cannot change roles, progress or grading',()=>{
 const create=runInNewContext(read('school/preferences.js')+'\ncreateDisplayPreferences')
 const user={name:'Саид',admin:false,plan:0,hints:true}
 let text=''
 const storage={getItem:()=>text,setItem:(key,v)=>text=v}
 create(user,storage).save({name:' Тест ',admin:true,hints:false,history:[{id:11}],plan:1})
 assert.deepEqual(user,{name:'Тест',admin:false,plan:0,hints:false})
 assert.deepEqual(JSON.parse(text),{name:'Тест',hints:false})
 const fresh={}
 create(fresh,storage)
 assert.deepEqual(fresh,{name:'Тест',hints:false})
 const broken=create(fresh,{getItem:()=>'{',setItem(){throw Error()}})
 broken.save({name:' ',hints:true})
 assert.equal(broken.stored(),false)
 assert.deepEqual(fresh,{name:'Тест',hints:true})
})
test('copy control keeps blank lines inside a here document and excludes explanatory sentences',()=>{
 const code="cat << 'EOF' > file\nпервая\n\nвторая\nEOF"
 const parts=segment('Вступление\n'+code+'\nОкончание')
 assert.equal(parts[1].code,code)
 assert.equal(parts[2].prose,'Окончание')
 assert.equal(segment("cat << 'EOF'\nнет конца"),null)
 assert.equal(segment('sudo echo hello'),null)
})
test('real multiline examples are slices of the export, including both ends',()=>{
 const tags=[['15','PYEOF'],['40','CODE']]
 for(const [id,tag] of tags){
   const parts=segment(src[id].brief)
   const part=parts.find(b=>b.code?.startsWith('cat <<')&&b.code.includes(tag))
   assert.ok(part,id)
   assert.ok(part.code.endsWith('\n'+tag))
   assert.ok(src[id].brief.includes(part.code))
 }
 for(const id of [26,31]){
    const raw=[src[id].brief,...[...src[id].dialogue,...src[id].more?.turns||[]].map(t=>t.text)]
    const parts=raw.flatMap(t=>segment(t)||[])
    assert.ok(parts.some(p=>p.code?.startsWith('cat ')&&p.code.includes('DAYMAYR')&&p.code.endsWith('EOF')),id)
 }
})
test('voice guards reject moved turns, technical changes and repeated navigation cues',()=>{
 const moved=Array.from({length:10},()=>({role:'student',text:'pwd'}))
 assert.throws(()=>followUp(4,moved),/Re-read/)
 for(const id of byId.slice(2)){
   const dialogue=src[id].dialogue
   assert.equal(dialogue.some(t=>['Что дальше?','А дальше?'].includes(t.text)),false,id)
 }
})
test('audit maps all 49 export IDs without moving a single course chapter',()=>{
 assert.equal(Object.keys(lessons).length,49)
 for(const id of byId){
   const row=lessons[id]
   assert.equal(row.length,6)
   assert.ok(levels[row[0]]&&profiles[row[1]]&&row.slice(2).every(t=>t.length>10))
 }
 assert.deepEqual(byId.filter(id=>lessons[id][0]==='stop').map(id=>byId.indexOf(id)+1),[10,18,24,30,33,35,41,48])
 assert.equal(Object.keys(sources).length,17)
 assert.deepEqual(Object.values(cases).map(t=>t.length),[6,6])
})
