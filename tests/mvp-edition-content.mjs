// Run with MVP_FREE_WEB and MVP_FULL_WEB pointing at a pair of existing web/
// directories. Read the manifests and payloads only. Never run exported scripts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync,brotliDecompressSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {editCourse,readLessons} from '../school/course-copy.mjs'
import {chapters} from '../school/path.mjs'
import {lessonGoals} from '../school/trail/lesson-goals.mjs'
import {courseTitles} from '../school/lesson-titles.mjs'
import {changes} from '../school/recall.mjs'
import {familiar} from '../school/recall-more.mjs'
import {first} from '../school/recall-first.mjs'
import {playLessons} from '../school/play-lessons.mjs'
import {workshops} from '../school/workshops/index.mjs'
import {lessons as tasks} from '../lab/pilot/lessons.mjs'
import {practiceTask} from '../school/virtualbox/formats.mjs'
import {materials} from '../school/virtualbox/inputs.mjs'
import {createLabCards} from '../school/review/lab-cards.mjs'
import {cards} from '../school/review/cards.mjs'
import {netCards} from '../school/net/cards.mjs'
import {appCards} from '../school/app/cards.mjs'
import {fullLpicBank} from '../school/review/lpic.mjs'
import {lessons as net} from '../school/net/lessons.mjs'
import {lessons as apps} from '../school/app/lessons.mjs'
import {thoughts} from '../school/trail/thoughts.mjs'
import {scenes} from '../school/story/scenes.mjs'
import {freedom} from '../school/trail/freedom.mjs'
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const linux=readLessons(editCourse(source('school/platform.html'),materials))
const order=chapters.flatMap(c=>c.ids)
const freeIDs=[1,2,3,4],openNet=[1,2,3],openReview=new Set([...freeIDs,...openNet.map(id=>'net-'+id)])
const review=[...cards,...netCards,...appCards]
const recall={...changes,...familiar}
const labs=tasks.map(practiceTask),rubrics=createLabCards(tasks)
const chapterData=Object.values(workshops).map(factory=>({source:'export default '+String(factory).replace(/<\/script/gi,'<\\/script'),data:factory()}))
const json=v=>JSON.stringify(v).replaceAll('<','\\u003c')
const same=(a,b,label)=>assert.ok(JSON.stringify(a)===JSON.stringify(b),label)
const normalized=s=>s.replaceAll('\\u003c','<').replaceAll('\\n','\n').replaceAll('\\t','\t')
  .replaceAll('\\"','"').replaceAll("\\'","'").replaceAll('\\\\','\\').replace(/\s+/gu,' ').trim()

function readEdition(variable,limited){
  const root=process.env[variable]
  assert.ok(root,variable+' must name a generated web directory')
  const files=new Map()
  function collect(dir){
    for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
      const key=dir+entry.name
      if(entry.isDirectory()&&key==='assets'){collect(key+'/');continue}
      assert.ok(entry.isFile(),variable+' unexpected entry '+key)
      files.set(key,readFileSync(join(root,key)))
    }
  }
  collect('')
  const entries=[...files.keys()]
  const text=new Map(entries.filter(n=>/\.(html|js|json)$/.test(n)).map(n=>[n,files.get(n).toString('utf8')]))
  const byPrefix=stem=>entries.filter(n=>new RegExp('^assets/'+stem+'-[a-f0-9]{20}\\.js$').test(n))
  const course=byPrefix('course')
  assert.equal(course.length,1,variable+' course bundle')
  const school=byPrefix('school'),landing=byPrefix('landing')
  assert.equal(school.length,1,variable+' shared guide')
  assert.equal(landing.length,1,variable+' landing bundle')
  assert.ok(text.get(school[0]).includes(landing[0].slice(7)))
  assert.ok(text.get('index.html').includes(landing[0]))
  const questions=byPrefix('assessment')
  assert.equal(questions.length,1,variable+' deferred assessments')
  assert.ok(text.get(course[0]).includes(questions[0].slice(7)))
  assert.ok(text.get('index.html').includes(questions[0]))
  const extra=byPrefix('views')
  assert.equal(extra.length,1,variable+' deferred screens')
  const views=text.get(extra[0])
  assert.ok(text.get(course[0]).includes(extra[0].slice(7)))
  assert.ok(text.get('index.html').includes(extra[0]))
  const network=byPrefix('network')
  assert.equal(network.length,limited?0:1,variable+' deferred network lessons')
  if(!limited){
    assert.ok(views.includes(network[0].slice(7)))
    assert.ok(text.get('index.html').includes(network[0]))
  }
  return {root,limited,files,text,entries,views,course:text.get(course[0]),assessment:text.get(questions[0]),network:text.get(network[0]),ids:limited?freeIDs:order,
    normalized:[...text].map(([key,v])=>[key,normalized(v)])}
}
const free=readEdition('MVP_FREE_WEB',true),full=readEdition('MVP_FULL_WEB',false)

function after(js,marker,end='\n'){
  const pos=js.indexOf(marker)
  assert.ok(pos>=0&&pos===js.lastIndexOf(marker),'Expected one '+marker)
  const start=pos+marker.length,stop=js.indexOf(end,start)
  assert.ok(stop>start,'Missing boundary after '+marker)
  return js.slice(start,stop)
}
const jsonAfter=(js,marker,end)=>JSON.parse(after(js,marker,end))
const pick=(data,e)=>Object.fromEntries(Object.entries(data).filter(([id])=>e.ids.includes(+id)))

for(const e of [free,full]){
  const label=e.limited?'Бесплатная':'Полная'
  const {entries,files,course,ids,text}=e
  test(label+' версия содержит только заявленные файлы и одинаковые копии gzip и Brotli',t=>{
    const names=JSON.parse(text.get('.generated.json'))
    const expected=['.generated.json','index.html','index.html.br','index.html.gz']
    for(const name of names){
      assert.match(name,/^(?:(?:course|school|network|landing|assessment|views)-[a-f0-9]{20}\.js|lesson-\d+-[a-f0-9]{20}\.(?:json|js)|(?:art|tree|tree-mobile)-[a-f0-9]{20}\.(?:png|webp)|font-[a-f0-9]{20}\.woff2)$/)
      const key='assets/'+name
      expected.push(key)
      if(/\.(?:json|js)$/.test(name))expected.push(key+'.br',key+'.gz')
      const digest=createHash('sha256').update(files.get(key)).digest('hex').slice(0,20)
      assert.ok(name.endsWith('-'+digest+'.'+name.split('.').at(-1)),'Unexpected contents of '+key)
    }
    assert.deepEqual([...entries].sort(),expected.sort())
    for(const [key,bytes] of files){
      if(key.endsWith('.gz')||key.endsWith('.br')){
        const raw=key.endsWith('.gz')?gunzipSync(bytes):brotliDecompressSync(bytes)
        assert.ok(raw.equals(files.get(key.slice(0,-3))),'Packed copy differs from '+key)
      }
    }
    t.diagnostic(e.root+' · '+entries.length+' файлов')
  })

  test(label+' версия выдаёт точную выборку Linux, включая диалоги, домашние работы, подсказки и модели глав',()=>{
    const lessons=jsonAfter(course,',lessonFiles=',',Wn=')
    const index=jsonAfter(course,',ox=',',lessonFiles=')
    const filesByLesson=jsonAfter(course,'const workshopLessons={},workshopFiles=')
    const direct=Object.fromEntries(Object.entries(lessons).map(([id,path])=>
      [id,filesByLesson[id]?[path,'assets/'+filesByLesson[id].slice(2)]:[path]]))
    assert.ok(text.get('index.html').includes(','+JSON.stringify(direct)+')</script></body>'),'Ссылки для первого перехода ведут к ресурсам этой редакции')
    const expectedIDs=[...ids].sort((a,b)=>a-b)
    for(const dataset of [lessons,index])assert.deepEqual(Object.keys(dataset).map(Number),expectedIDs)
    const expectedNames=[]
    for(const id of ids){
      const name=lessons[id]
      assert.ok(name.startsWith('assets/lesson-'+id+'-')&&name.endsWith('.json'))
      assert.equal(text.get(name)===JSON.stringify(linux[id]),true,'Lesson content '+id)
      assert.equal(index[id].project,linux[id].project)
      expectedNames.push(name)
    }
    const modelIDs=e.limited?[]:expectedIDs.filter(id=>id>2)
    assert.deepEqual(Object.keys(filesByLesson).map(Number),modelIDs)
    if(!e.limited){
      assert.equal(filesByLesson[3],filesByLesson[4])
      const path='assets/'+filesByLesson[3].slice(2)
      assert.match(path,/^assets\/lesson-3-[0-9a-f]{20}\.js$/)
      expectedNames.push(path)
      same(jsonAfter(text.get(path),'const playLessons='),pick(playLessons,e),'Guided lessons')
    }
    if(!e.limited)for(const model of chapterData){
      const urls=new Set(Object.keys(model.data).map(id=>filesByLesson[id]))
      assert.equal(urls.size,1)
      const name='assets/'+[...urls][0].slice(2)
      expectedNames.push(name)
      assert.equal(text.get(name)===model.source,true,'Chapter content '+name)
    }
    assert.deepEqual(entries.filter(n=>/^assets\/lesson-.*\.(js|json)$/.test(n)).sort(),expectedNames.sort())
    const original=after(course,'const e0=',',ox=')
    const catalogue=JSON.parse(original.replace(/([{,])(id|title|category|difficulty|about|lessons|task|command):/g,'$1"$2":'))
    const rows=catalogue.flatMap(group=>group.lessons)
    assert.deepEqual(rows.map(x=>x.id).sort((a,b)=>a-b),[...order].sort((a,b)=>a-b))
    for(const row of rows){
      if(!ids.includes(row.id))assert.deepEqual(Object.keys(row),['id','title'])
      else if(row.id>2){
        assert.equal(row.task,recall[row.id].task)
        assert.equal(row.command,recall[row.id].command)
      }else assert.equal(row.command,row.id===1?'hostname':'pwd')
    }
    same(jsonAfter(e.assessment,'const recallTasks='),pick(recall,e),'Recall data')
    same(jsonAfter(e.assessment,'const firstTasks='),pick(first,e),'First tasks')
    const entry=jsonAfter(course,'const recallFirst=(()=>{\n  const tasks=',",done=new Set(),key='cyborg.recall.first'")
    same(Object.keys(entry),Object.keys(pick(first,e)),'First checkpoints')
    for(const [id,task] of Object.entries(entry))same(task,['3','10'].includes(id)?first[id]:{},'Initial checkpoint '+id)
    same(jsonAfter(course,'const playLessons='),e.limited?pick(playLessons,e):{},'Embedded guided lessons')
  })

  test(label+' версия содержит только положенные работы, проверки, вопросы и разборы ошибок',t=>{
    const selected=tasks.filter(x=>ids.includes(x.id))
    const expectedCards=review.filter(c=>!e.limited||openReview.has(c.lesson))
    same(jsonAfter(e.assessment,'const reviewCards='),expectedCards,'Question bank')
    for(const bank of [expectedCards,pick(recall,e),fullLpicBank])assert.ok(!course.includes(json(bank)),'Duplicated assessment payload')
    const cards=selected.map(({id,checks})=>({id:'lab-'+id,lesson:id,checks}))
    const work=selected.map(practiceTask)
    same(jsonAfter(e.views,'const labCards='),cards,'All checks in order, without the offline feedback deck')
    same(jsonAfter(e.views,'const practiceTasks='),work,'Practice tasks')
    same(jsonAfter(course,'const labCards='),cards.map(({lesson,checks})=>({lesson,
      checks:Object.fromEntries(Object.keys(checks).map(key=>[key,true]))})),'Receipt keys on entry')
    same(jsonAfter(course,'const workIndex='),work.map(({id,no,kind,count})=>({id,no,kind,count})),'Task totals on entry')
    if(e.limited)assert.ok(!course.includes('const lpicBank=')&&!e.assessment.includes('const lpicBank='))
    else same(jsonAfter(e.assessment,'const lpicBank='),fullLpicBank,'LPIC bank')
    t.diagnostic(expectedCards.length+' вопросов для повторения, '+(e.limited?0:fullLpicBank.length)+' экзаменационных, '+'работ — '+selected.length+', критериев — '+selected.reduce((sum,t)=>sum+Object.keys(t.checks).length,0))
  })
}

// Serialized network exercises include small callbacks. Compare their complete
// source representation, without invoking any callback or loading a JS asset.
function literal(v){
  if(typeof v==='function')return '('+String(v).replace(/<\/script/gi,'<\\/script')+')'
  if(Array.isArray(v))return '['+v.map(literal).join(',')+']'
  if(v&&typeof v==='object')return '{'+Object.entries(v).map(([k,value])=>json(k)+':'+literal(value)).join(',')+'}'
  return v===undefined?'undefined':json(v)
}
test('Сети и приложение включают только разрешённые упражнения и названия остальных занятий',()=>{
  const header=t=>({id:t.id,title:t.title,minutes:t.minutes,stepCount:t.steps.length,locked:true})
  const filtered=net.map(t=>openNet.includes(t.id)?t:header(t))
  assert.ok(free.views.includes('const lessons='+literal(filtered)+',place='),'Network lessons 1–3 and locked index')
  assert.ok(free.views.includes('const lessons='+json(apps.map(header))+'\n'),'Locked application index')
  for(const name of ['school/net/lessons.mjs','school/net/protocols.mjs','school/app/lessons.mjs','school/app/words.mjs']){
    const module=source(name).replace(/^export /gm,'').replace(/^import .*\n/gm,'')
    assert.ok(full.network.includes(module),name+' missing in full')
    assert.ok(!full.course.includes(module)&&!full.views.includes(module),name+' loaded twice')
    assert.ok(!free.course.includes(module)&&!free.views.includes(module),name+' leaked into free')
  }
  for(const name of ['school/linux-stand.js','school/studio-stand.js','school/linux-lab.js','school/network.js']){
    const module=source(name)
    assert.ok([...full.text.values()].some(s=>s.includes(module)),name+' missing in full')
    assert.ok(![...free.text.values()].some(s=>s.includes(module)),name+' leaked into free')
  }
})

test('Иллюстрации, подписи и этапы чтения доступны только для разрешённых уроков',t=>{
  for(const e of [free,full]){
    const story=jsonAfter(e.views,'const boutiqueStory=createBoutiqueStory(P,schoolPath,',')\n')
    const stages=jsonAfter(e.views,'const readerStages=',';\n')
    const thumbnails=jsonAfter(e.views,'const previews=',';function thumb(id){')
    assert.deepEqual(Object.keys(story.lessons).map(Number),[...e.ids].sort((a,b)=>a-b))
    assert.deepEqual(Object.keys(stages).map(Number),e.ids.map((_,i)=>i+1).slice(2))
    if(e.limited)for(const id of Object.keys(stages)){
      same(stages[id],jsonAfter(full.views,'const readerStages=',';\n')[id],'Changed reading stages '+id)
    }
    let paidArt=0
    for(const [id,scene] of Object.entries(story.lessons)){
      const [name,copy,alt]=scenes[id]
      same([scene.name,scene.copy,scene.alt],[name,copy,alt],'Unexpected story caption '+id)
      assert.ok(e.files.has(scene.src),'Missing illustration '+id)
      if(!freeIDs.includes(+id)){
        paidArt++
        for(const key of [scene.src,thumbnails[scene.src]].filter(Boolean)){
          assert.ok(!free.files.has(key),'Closed illustration '+id+' found in free assets')
        }
      }
    }
    const headings=Object.entries(stages).filter(([id])=>+id>4).reduce((sum,[,list])=>sum+list.length,0)
    t.diagnostic((e.limited?'free':'full')+' · иллюстраций и подписей альбома к урокам 5–49 — '+paidArt+', заголовков этапов — '+headings)
  }
})

// Additional check across all shipped text, including the landing page. Match
// full teaching sentences and distinct quoted values in nested arrays, not
// substrings of generic commands or labels like "Проверка настройки".
function collectStrings(){
  const allowed=new Set(),paid=new Map()
  function add(data,key,open=false){
    if(typeof data==='string'){
      const value=normalized(data)
      if(value.length<15)return
      if(open)allowed.add(value)
      else if(value.length>=38||!/\.(?:title|topic|name)$/.test(key))paid.set(value,key)
    }else if(data&&typeof data==='object'){
      for(const [k,v] of Object.entries(data))add(v,key+'.'+k,open)
    }
  }
  for(const [name,data] of Object.entries({linux,lessonGoals,recall,first,playLessons})){
    for(const [id,obj] of Object.entries(data))add(obj,name+'.'+id,freeIDs.includes(+id))
  }
  for(const [group,list] of Object.entries({review,labs,rubrics}))for(const row of list){
    const id=row.lesson??row.id
    add(row,group+'.'+id,openReview.has(id))
  }
  for(const row of net)add(row,'net.'+row.id,openNet.includes(row.id))
  add(apps,'apps')
  add(fullLpicBank,'lpic')
  for(const chapter of chapterData)add(chapter.data,'workshop')
  add(thoughts.slice(1).map(a=>a[1]),'thoughts')
  add(freedom.slice(1),'freedom')
  for(const path of ['/home/student/project_catalog/winter/coat.jpg','vdc1[1] vdb1[0]','vdb1[1] vdc1[0]'])add(path,'recall-steps')
  add([courseTitles,chapters,net.map(t=>t.title),apps.map(t=>t.title),thoughts.map(t=>t[0])],'titles',true)
  // Hints from conditional branches are not part of the JSON question bank.
  function lines(name,code,predicate=()=>true){
    for(const [i,line] of code.split('\n').entries()){
      if(!predicate(line))continue
      for(const [,value] of line.matchAll(/'((?:[^'\\]|\\.)+)'/g)){
        if(value.length>=38&&/[а-яё]{3}/i.test(value))add(value,name+'.'+(i+1))
      }
    }
  }
  for(const name of ['school/studio-stand.js','school/linux-stand.js','school/linux-lab.js','school/network.js',
    'school/review/interview.js','school/review/lpic-ui.js','school/net/protocols.mjs','school/app/lessons.mjs','school/app/words.mjs'])lines(name,source(name))
  // Match a paid id branch and its indented body. Neighbouring general
  // command syntax tips can be shared by the four public lessons.
  let branch=-1
  lines('school/recall.mjs',source('school/recall.mjs'),line=>{
    const indent=line.search(/\S/)
    if(indent<0)return false
    if(indent<=branch)branch=-1
    const id=line.match(/^\s*if\(\(?id===(\d+)\b/)
    if((id&&!freeIDs.includes(Number(id[1])%1000))||/^\s*if\(ex\.editor/.test(line))branch=indent
    return branch>=0
  })
  for(const v of allowed)paid.delete(v)
  return paid
}

test('В общих файлах нет отдельных ответов, платных подсказок и фрагментов заданий',t=>{
  const locked=collectStrings()
  assert.ok(locked.size>14000,'Incomplete sample of private source material')
  const samples=normalized(['photos','service','shop','site'].map(name=>source('school/zahod/'+name+'.mjs')).join('\n'))
  const found=[]
  for(const [value,key] of locked){
    for(const [file,text] of free.normalized){
      if(!text.includes(value))continue
      if(value.length<38&&!text.includes("'"+value+"'")&&!text.includes('"'+value+'"'))continue
      // React Router uses two literal fallback origins even in a blank app.
      // Exclude only those two expressions. A third quoted origin, including
      // a copy of the HTTP exercise, must still trip the scan.
      if(value==='http://localhost'&&file.startsWith('assets/course-')){
        const rest=text.replace('let i="http://localhost";o&&(i=o.location.origin','')
          .replace('var wx=new URL("http://localhost");function U0(o)','')
        if(!/['"]http:\/\/localhost['"]/.test(rest))continue
      }
      if(file.startsWith('assets/landing-')&&samples.includes(value))continue
      found.push({key,file,value})
    }
  }
  t.diagnostic('Уникальных контрольных строк — '+locked.size+', совпадений — '+found.length)
  const groups=new Map()
  for(const {file,key,value} of found){
    const group=file+' · '+key.split('.')[0]
    if(!groups.has(group))groups.set(group,[])
    groups.get(group).push(key+' «'+value.slice(0,46)+'»')
  }
  for(const [group,hits] of groups)t.diagnostic(group+' · '+hits.length+' · '+hits.slice(0,3).join(', '))
  assert.equal(found.length,0,'Restricted values found in the free edition')
})
