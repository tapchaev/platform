// Независимый аудит учебного маршрута. Node ≥22, Bash и базовые команды Unix.
// Ревизия закреплена. Реальный Lab, сеть, данные учащихся и ВМ не используются.
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {gunzipSync,brotliDecompressSync} from 'node:zlib'
const out=path.resolve(process.argv[3]||'output/launch-audit/baseline')
const root=path.resolve(process.argv[2]||process.cwd())
const revision='8ed2a14bb9c2127dcace135fdfb5a22d80a427cd'
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),revision,'Скрипт предназначен для 8ed2a14')
assert.equal(git('diff','--name-only','HEAD','--','school','lab/pilot','web','build.mjs','index.html'),'','Обнаружены изменения в исходниках')
fs.mkdirSync(out,{recursive:true})
const file=p=>fs.readFileSync(path.join(root,p),'utf8')
const moduleAt=p=>import(pathToFileURL(path.join(root,p)))
const [{chapters,minutes},{lessons},{practiceTask},{courseTitles},{changes,createChecker,matchesPractice},{cards},{createLabCards},{createReviewBook},{createLpicPractice,fullLpicBank},{createShopModel},{stages},{machines,company}]=await Promise.all([
'school/path.mjs','lab/pilot/lessons.mjs','school/virtualbox/formats.mjs','school/lesson-titles.mjs','school/recall.mjs','school/review/cards.mjs','school/review/lab-cards.mjs','school/review/book.mjs','school/review/lpic.mjs','school/shop/model.mjs','school/reader-stages.mjs','lab/pilot/machines.mjs'].map(moduleAt))
const order=chapters.flatMap(c=>c.ids), tasks=lessons.map(practiceTask), labCards=createLabCards(lessons)
const check=createChecker(changes), byN=n=>lessons.find(l=>l.n===n)
const readSh=name=>file('lab/pilot/scripts/'+name+'.sh')
const between=(text,start,end)=>{const a=text.indexOf(start),b=text.indexOf(end,a+start.length);assert(a>=0&&b>a,start);return text.slice(a,b)}
const unique=list=>new Set(list).size
const plain=x=>JSON.parse(JSON.stringify(x))
const dataStore=()=>{const store=new Map();return {store,getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}}
const html=file('index.html'), webFiles=fs.readdirSync(path.join(root,'web/assets'))
const ox=JSON.parse(between(html,'ox={"1":{"brief":',',Wn={login:').slice(3))
const bundle=file('web/assets/'+webFiles.find(name=>/^course-.*\.js$/.test(name)))
const remoteFiles=JSON.parse(between(bundle,'lessonFiles={',',Wn={login:').slice(12))
const exercises=[...bundle.matchAll(/\{id:(\d+),title:"([^"]*)",task:("(?:[^"\\]|\\.)*"),command:("(?:[^"\\]|\\.)*")\}/g)].map(m=>({id:+m[1],task:JSON.parse(m[3]),command:JSON.parse(m[4])}))
const {Cv,OE}=runInNewContext(between(bundle,'function IE(o){','function bx({value:o}')+'\n;({Cv,OE})')
const intro=runInNewContext(file('school/first-login.js')+'\n;createChapter({},null,{history:[]})',{localStorage:dataStore()})
const introCommands=[['hostname','whoami','pwd','hostname'],['ls','cd sites','mkdir catalog','cd catalog','pwd','mkdir images','cd images','pwd']]
for(const [i,cmd]of introCommands.entries()){
  assert(intro.passed(i+1,cmd)); assert(!intro.passed(i+1,cmd.slice(0,-1)))
}
const profile=history=>({history,choices:{},steps:{},last:1})
const createPath=runInNewContext(file('school/progress.js')+'\n;createLinuxPath')
const factory=['plan.js','exam.js','ui.js'].map(x=>file('school/virtualbox/'+x)).join('\n')
// Экспортируем закрытый обработчик только в памяти тестового процесса.
const withRecord=factory.replace('return {...plan,LabRoute,','return {record,last,...plan,LabRoute,')
const React={createElement:(type,props,...children)=>({type,props,children}),useState:init=>[typeof init==='function'?init():init,()=>{}],useRef:()=>({})}
function context(history=[]){
  const store=dataStore(), book=createReviewBook(cards,store,labCards), P=createPath(chapters,minutes,store)
  const Wn=profile(history)
  P.initialize([{lessons:order.map(id=>({id}))}],Wn)
  const Lab=runInNewContext(withRecord+'\n;createCourseLab(React,P,tasks,book)',{React,P,tasks,book,labCards,location:{origin:'http://127.0.0.1:58618'},Wn,localStorage:store,window:{dispatchEvent(){}},Event})
  P.usePractice(Lab.passedAt)
  return {store,P,book,Lab,Wn}
}
const {Lab}=context()
const taskFor=n=>tasks.find(t=>t.n===n)
const productionScripts=new Map()
const grading=between(file('lab/pilot/grading.mjs'),'async function checkResult(','export async function check(')
const checkResult=runInNewContext(grading+'\n;checkResult',{script:async k=>readSh(k),byID:id=>machines.find(m=>m.id===id),AbortSignal})
const notify=between(file('lab/pilot/app.js'),'function notifyCourse(','if(embedded){\n window.addEventListener')
function reportFor(l,report,options={}){
  const action=options.action||'check', serial=101, n=l.n
  const data={checks:{[n]:report},examples:options.example?[n]:[],notice:{serial,action,n,ok:!options.offline}}
  let msg
  runInNewContext(notify+'\n;notifyCourse()',{
    courseOrigin:'mock-course',data,online:true,sending:false,inLesson:true,lockedLesson:n,submitted:options.auto?null:{serial,action,at:1},current:()=>l,get:()=>({ready:!options.offline}),rememberCheck(){},parent:{postMessage:m=>msg=m}
  })
  return plain(msg.result)
}
const chapterOf=id=>chapters.find(c=>c.ids.includes(id))
const records=[], evidence=[], criteria=[], story={}
const fresh=()=>createReviewBook(cards,dataStore(),labCards)
const totals={chapters:chapters.length,lessons:order.length,machines:machines.length,companyServers:company.length,work:lessons.length,formats:{},checks:0,perFormat:{},topics:0,questions:0,lessonsWithHomeworkQuestions:0,recall:0,exact:0,dialogueTurns:0,studentTurns:0,referenceBlocks:0,rawCommandBlocks:0,exactAnswerInDialogue:0,canonicalCommands:0,negativeInputs:0,scoredByUser:0,cardMutations:0,generatedLessonFiles:0,scriptFiles:0,ignoredControlCases:0}
const notes={
  4:'C07. Копия, символическая ссылка и жёсткая ссылка различаются.',
  7:'C04. Счётчики и структура отчёта',
  12:'C03. Максим и доступ к design',
  15:'C02, C04. Перезагрузка, метрики в отчёте',
  19:'C01, C04. Исходные данные и формат результата',
  20:'C08. Сервер в самопроверке DNS',
  22:'C01, C04. Подготовка к сети и сводка',
  24:'C01, C03. Смена доступа и подтверждение входа',
  26:'C05. Дата архива',
  27:'C05. Свежесть и содержимое архива',
  28:'C05, C10. Резервная копия и восстановление',
  29:'C01, C04. Мониторинг и проверка данных',
  33:'C01, C04. Oneshot и полнота двух записей',
  34:'C01. Диски в разборе, пакеты в практике',
  36:'C02. Условие nofail и повторный запуск',
  38:'C02. Дубликат и повторный запуск',
  39:'C02. Автомонтирование RAID',
  41:'C01. Права в разборе, LVM в проекте',
  43:'C05. Актуальность архива',
  44:'Проверка голоса в обе стороны явно оставлена ученику',
  45:'Звонок проверяется вручную, автопроверка конфигурации',
  46:'C04. Числа в отчётах. Доставка письма не входит в зачёт',
  47:'C06. Метрика и триггер, момент проверки',
  48:'Разделены очередь фото в чате и видеоконвертер в Lab',
  49:'C02. Повторный запуск, учебная корзина отделена от сайта на final-01'
}
const templates=[['train','Тренировка'],['exam','Зачёт'],['project','Проект']]
for (const [k] of templates){totals.formats[k]=tasks.filter(t=>t.kind===k).length;totals.perFormat[k]=tasks.filter(t=>t.kind===k).reduce((s,t)=>s+t.count,0)}
assert.equal(order.length,49);assert.equal(unique(order),49);assert.equal(exercises.length,49)
assert.deepEqual(totals.formats,{train:22,exam:12,project:13})
const self={}
for(const [idx,id] of order.entries()){
  const n=idx+1, task=taskFor(n), lesson=byN(n),w=ox[id],ex=exercises.find(e=>e.id===id)
  const c=chapterOf(id), standard=cards.filter(x=>x.lesson===id), lp=fullLpicBank.filter(q=>q.lesson===id)
  assert.equal(standard.filter(s=>s.id==='cmd-'+id).length,1)
  const webPath='web/'+remoteFiles[id],b=fs.readFileSync(path.join(root,webPath))
  assert.deepEqual(JSON.parse(b),w)
  assert.deepEqual(gunzipSync(fs.readFileSync(path.join(root,webPath+'.gz'))),b)
  assert.deepEqual(brotliDecompressSync(fs.readFileSync(path.join(root,webPath+'.br'))),b)
  totals.generatedLessonFiles++
  let display=n<=2?'Симулятор':templates.find(([k])=>k===task.kind)[1]
  let source='',cmdCount=0,qCount=0,steps=0,turns=0,replies=0,mode='Сценарий',first='',last='',topicCount=0,cmdPresent='—'
  if(n>2){
    assert.equal(task.id,id);assert.equal(task.title,courseTitles[id]);assert.equal(lesson.id,id)
    assert.equal(lesson.ids.length,lesson.scripts.length)
    assert(w.homework?.steps?.length>0 && w.brief.trim().length>0)
    steps=w.homework.steps.length
    const cv=Cv(w.dialogue,'n'.repeat(w.dialogue.length))
    assert(!cv.reply);assert.equal(cv.index,w.dialogue.length-1)
    replies=cv.messages.filter(t=>t.role==='student').length
    turns=w.dialogue.length
    if(n>=5){
      const starts=stages[n].map(x=>x[0])
      assert(starts[0]===0&&starts.at(-1)<=replies&&starts.every((v,i)=>!i||v>starts[i-1]))
      first=stages[n][0][1];last=stages[n].at(-1)[1]
    }
    const spoken=w.dialogue.map(t=>t.text).join('\n')
    story[n]=spoken
    totals.dialogueTurns+=turns;totals.studentTurns+=replies
    const canonical=changes[id]
    if(canonical){
      assert.equal(canonical.command,ex.command);assert.equal(canonical.task,ex.task)
      assert(check(id,ex.command)?.ok);totals.recall++;mode='Разбор команды'
    }else{
      assert(matchesPractice(id,ex.command,ex.command));totals.exact++
      mode=[6,25,28,29,7,19,40,32,33,14].includes(id)?'Оговорённые варианты':'Точное совпадение'
    }
    const valid=s=>canonical?check(id,s).ok:matchesPractice(id,s,ex.command)
    assert(!valid(''));assert(!valid('__wrong__'));assert(!valid(ex.command+'\necho 1'))
    totals.negativeInputs+=3;totals.canonicalCommands++
    cmdPresent=spoken.includes(ex.command)?'да':'нет'
    if(cmdPresent==='да')totals.exactAnswerInDialogue++
    const ref=Lab.instructions(id,OE(w.brief)).split('\n')
    const verify=r=>{
      const [a,z]=Array.isArray(r)?r:[r,r]
      assert(Number.isInteger(a)&&Number.isInteger(z)&&a>=0&&z>=a&&z<ref.length,'диапазон №'+n+' '+r)
      let snippet=ref.slice(a,z+1).join('\n').trim()
      assert(snippet.length>0,'пустая ссылка №'+n)
      assert(!snippet.includes('Секретный код:'),'служебная строка №'+n)
      totals.referenceBlocks++;return snippet
    }
    if(n>=6)for(const step of w.homework.steps)for(const part of step.slice(1)){
      if(typeof part==='number'||Array.isArray(part)){verify(part);cmdCount++}
      if(part?.lines)verify(part.lines)
      if(part?.code)cmdCount++
      if(part?.ask){
        assert(part.hint&&part.more&&part.solution?.length>0)
        qCount++;part.solution.forEach(verify)
      }
    }
    if(n<=5){
      const blocks=[...w.brief.matchAll(/^bash\n(.+(?:\n.+)*)/gm)].map(m=>m[1])
      for(const row of w.homework.steps)for(const key of row.blocks||[])assert(blocks[key]?.trim())
    }
    if(n===4)assert(w.homework.tree&&w.brief.match(/^bash\n(.+(?:\n.+)*)/m))
    if(n===19)assert.equal([...w.brief.matchAll(/^cat > data\/raw\/(metrics\.txt|events\.log) << 'EOF'\n([\s\S]*?)\nEOF$/gm)].length>=2,true)
    totals.rawCommandBlocks+=cmdCount;totals.questions+=qCount;if(qCount)totals.lessonsWithHomeworkQuestions++
    if(task.kind==='exam')assert(task.conditions?.length>0)
    const card=labCards.find(x=>x.lesson===id)
    const keys=Object.keys(lesson.checks)
    topicCount=card.topics.length;totals.topics+=topicCount
    assert.deepEqual(card.checks,lesson.checks)
    assert.equal(task.count,keys.length)
    totals.checks+=keys.length
    for(const script of lesson.scripts)productionScripts.set(script,readSh(script))
    const fakeGrade=async missing=>{
      const response=await checkResult(lesson,async vm=>vm.id===lesson.ids[0]?[...keys.filter(k=>k!==missing&&!(n===14&&k==='http')),'domain-ok'].join('\n'):'',async()=>({status:missing==='http'?503:200,headers:{get:()=> 'nginx'}}))
      return {...response,time:1000+idx,verified:false}
    }
    const full=await fakeGrade(null)
    assert.equal(full.passed.length,keys.length)
    const noClick=reportFor(lesson,full,{auto:true}), offline=reportFor(lesson,full,{offline:true})
    const example=reportFor(lesson,full,{example:true}), correct=reportFor(lesson,full)
    assert(noClick===null&&offline===null&&example.example&&correct.failed.length===0)
    const state=context()
    state.Lab.record(id,task,{...example,time:500})
    assert(!state.Lab.credited(id)&&!state.book.labDue(id))
    state.Lab.record(id,task,correct)
    assert(state.Lab.credited(id)&&state.Lab.finished(id)&&state.P.completedLessons().has(id))
    assert.equal(state.Wn.history.length,0); assert(!state.book.labDue(id))
    totals.ignoredControlCases+=3;totals.scoredByUser++
    const firstError=reportFor(lesson, {...await fakeGrade(keys[0]),time:2100})
    state.Lab.record(id,task,firstError)
    assert(state.Lab.credited(id)&&state.Lab.last(id).passed===keys.length-1)
    for(const key of keys){
      const incomplete=await fakeGrade(key)
      const r=reportFor(lesson,incomplete)
      assert.deepEqual(r.failed,[key])
      const book=fresh(), topic=card.topics.find(t=>t.keys.includes(key)),why=lesson.checks[key]
      assert(topic?.question&&topic.answer)
      assert(!book.fromLab(id,{...r,example:true})); assert(!book.fromLab(id,{...r,failed:['unknown']}))
      assert(book.fromLab(id,r));assert(!book.fromLab(id,r))
      const [item]=book.plan([],3000).due
      assert.equal(item.question,topic.question);assert.equal(item.why,why)
      assert(book.rate(item,'good',3000));assert(!book.labDue(id,3100))
      assert(book.fromLab(id,{...r,time:3200}));assert(book.labDue(id,3300))
      assert(!book.fromLab(id,{...correct,time:3400}))
      assert.equal(book.plan([],3500).unlocked.length,1)
      totals.cardMutations++
      const lines=[]
      for(const name of lesson.scripts){
        const body=productionScripts.get(name)
        body.split('\n').forEach((line,i)=>{if(new RegExp('(?:echo |print "?)'+key+'\\b').test(line))lines.push('lab/pilot/scripts/'+name+'.sh:'+String(i+1))})
      }
      if(n===14&&key==='http')lines.push('lab/pilot/grading.mjs:'+String(file('lab/pilot/grading.mjs').split('\n').findIndex(v=>v.includes("passed.add('http')"))+1))
      assert(lines.length>0,'нет маркера '+n+'.'+key)
      criteria.push([n,id,display,key,why,lines.join(' · '),topic.question,topic.answer.replaceAll('\n',' / '),'1 ошибка → повтор → исправление, 1 карточка'])
    }
    if(n===45)assert.equal(reportFor(lesson,{...full,installing:true}),null)
    source=lesson.scripts.join(' + ')
    self[n]={task:ex.task,check:ex.command,homework:w.homework.title||lesson.workTitle}
  }
  records.push([n,id,c.id,courseTitles[id],display,mode,n<=2?introCommands[idx].join(' → '):ex.command,cmdPresent,turns||'—',replies||'—',first||'—',last||'—',steps||'—',n>=6?cmdCount:'—',n>=6?qCount:'—',lesson?.ids.join(' + ')||'—',task?.count||0,topicCount,standard.length,lp.length,c.ticket||'—',source,notes[n]||'',webPath,self[n]?.task||'Вводный сценарий',self[n]?.homework||'—'])
}
totals.scriptFiles=productionScripts.size
assert.equal(totals.checks,247)

// Состояния прогресса без UI и ВМ. История только тестовая.
const history=order.map((id,i)=>({id,time:1000+i})), qstore=dataStore()
const lp=createLpicPractice(fullLpicBank,qstore,()=>0.45), book=createReviewBook(cards,qstore,labCards)
const all=lp.available(history,order), before=lp.available(history.slice(0,-1),order)
assert.equal(all.length,125);assert.equal(before.filter(q=>q.graduateOnly).length,0)
assert.equal(all.filter(q=>!q.graduateOnly).length,47)
assert.equal(unique(all.map(q=>q.id)),125)
assert.equal(unique(cards.map(c=>c.id)),64)
assert.equal(book.plan(history).unlocked.length,64)
for(const card of cards)assert(card.question&&card.answer&&card.why&&order.includes(card.lesson))
for(const q of all){
  if(q.fill){assert(q.prompt&&q.fill.length);for(const answer of q.fill)assert(lp.check(q,' '+answer+' '))}
  else{assert.equal(unique(q.options),4);assert.equal(q.options.filter(a=>lp.check(q,a)).length,1)}
  assert(q.question&&q.why)
  assert(lp.save(q,false,5000));assert(!lp.save(q,true,5100))
}
assert.equal(lp.available(history,order).filter(q=>q.record.ok===false).length,125)
assert.equal(book.plan(history).due.length,64)
for(const q of lp.available(history,order))assert(lp.save(q,true,6000))
assert.equal(lp.available(history,order).filter(q=>q.record.ok===true).length,125)
assert([...qstore.store.keys()].every(k=>k.startsWith(lp.prefix)))
const lc=history.filter(h=>all.some(q=>q.lesson===h.id))
assert.equal(lp.available(lc,order).length,47)
const card=book.plan(history).due[0], now=Date.UTC(2026,11,28,8)
assert(book.rate(card,'again',now));assert(!book.rate(card,'hard',now+1))
assert.equal(book.plan(history,now).next,now+600000)
assert(book.rate(book.plan(history,now+600000).due[0],'hard',now+600000))
assert.equal(book.plan(history,now+600000).due.length,63)
const {P,Lab:guidedLab}=context(history)
const shop=createShopModel(chapters)
const shopCount=(h,t=[])=>shop.state(h,id=>t.includes(id)).count
const tickets=chapters.map(c=>c.ticket).filter(Boolean)
assert.deepEqual([...tickets].sort(),[1,2,3,4,5,6])
assert.equal(shopCount(history,tickets),15)
const shopChecks=[]
for(const c of chapters){
  const missing=history.filter(h=>!c.ids.includes(h.id))
  const removed=c.ticket?tickets.filter(i=>i!==c.ticket):tickets
  if(c.ticket)assert(!shop.state(history,id=>removed.includes(id)).has(c.id))
  if(!c.ticket||c.id===15)assert(!shop.state(missing,()=>true).has(c.id))
  if(c.ticket&&c.id!==15)assert(shop.state([],id=>id===c.ticket).has(c.id))
  shopChecks.push([c.id,c.title,c.ids.map(id=>order.indexOf(id)+1).join(', '),c.ticket||'—',c.id===1?'Разбор или ВМ №4, либо макет':c.id===15?'№49 и заявка 6':c.ticket?'Заявка '+c.ticket:'Все уроки главы',shop.state(history,()=>true).steps[c.id-1].effect])
}
assert(!shop.state([],()=>true).has(15))
assert.equal(shopCount([]),0)
const route={guidedLessons:P.completedLessons().size,practicePassed:guidedLab.total(tasks),examsPassed:guidedLab.total(tasks.filter(t=>t.kind==='exam')),projectsPassed:guidedLab.total(tasks.filter(t=>t.kind==='project')),LPIC:lp.available(P.results(),order).length,shopWithTickets:shopCount(P.results(),tickets),shopWithoutTickets:shopCount(P.results())}
assert.equal(route.practicePassed,22);assert.equal(route.examsPassed,0);assert.equal(route.projectsPassed,0)
const direct=context(history.slice(0,2))
for(const t of tasks)direct.Lab.record(t.id,t,{passed:t.count,total:t.count,time:1300+t.n,example:false,failed:[]})
assert.equal(direct.P.completedLessons().size,49)
assert.equal(direct.Wn.history.length,2)
assert.equal(direct.Lab.total(tasks),47)
const paceSource=between(file('school/studio.js'),'function Pace({done})','const practices=')
const pace=runInNewContext(paceSource+'\n;Pace({done:()=>true})',{
  React,localStorage:direct.store,practices:order.slice(2),courseLab:direct.Lab,
  time:direct.P.time,order,chapters,path:{...direct.P,solved:()=>true},
  h:React.createElement,box:(...children)=>({children}),small:x=>x,cls:x=>x,
  format:direct.P.format,number:direct.P.number
})
const paceText=pace.children.find(node=>node?.props?.['aria-live']==='polite').children[0]
assert.equal(bundle.match(/(?:schoolPath|path)\.toggle\(/g)?.length||0,0)
// Исходные grade и ветка повторной проверки из server.mjs получают только
// подставленные ответы и события. Запускаем обработчики без сервера и VirtualBox.
const {newBoot}=await moduleAt('lab/pilot/lifecycle.mjs')
const serverCode=file('lab/pilot/server.mjs')
const serverGrade=between(serverCode,'async function grade(l,','async function powerDown(vm)')
const restartBranch=between(serverCode,"if(action==='verify-shop'||action==='verify-restart')","if(action==='restart'){")
async function restartSequence(l,action,after,changeBoot=true){
  const checks=new Map(),reports=[],events=[]
  const machine={id:l.ids[0],epoch:'boot-A'}
  const env={l,action,batch:[machine],byID:()=>machine,get:()=>machine,checks,newBoot,
    Date:{now:()=>reports.length?2000:1000},
    bootID:async vm=>vm.epoch,epoch:()=>machine.epoch,progress(){},connection:new Map(),
    checkResult:async()=>({passed:reports.length?after:Object.keys(l.checks),installing:false,details:[]}),
    powerDown:async()=>events.push('mock stop'),start:async()=>events.push('mock start'),
    waitFor:async()=>{},status:async()=>{if(changeBoot)machine.epoch='boot-B'},
    snapshot:()=>reports.push(plain(checks.get(l.n)))}
  const code=serverGrade+'\nasync function verify(){\n'+restartBranch+'\n}\n'+
    '(async()=>{await grade(l);snapshot();await verify();snapshot()})()'
  await runInNewContext(code,env)
  assert.deepEqual(events,['mock stop','mock start'])
  assert(!reports[0].verified&&reports[0].boot==='boot-A'&&reports[1].boot==='boot-B')
  return reports
}
const postRestart=[]
for(const n of [36,38,39,49]){
  const l=byN(n),t=taskFor(n),a=n===49?'verify-shop':'verify-restart',k=Object.keys(l.checks),ctx=context()
  const [full,bad]=await restartSequence(l,a,k.slice(1))
  const [,good]=await restartSequence(l,a,k)
  await assert.rejects(restartSequence(l,a,k,false),/Не удалось подтвердить перезапуск/)
  assert.equal(bad.verified,false);assert.equal(good.verified,true)
  const pass=reportFor(l,full)
  ctx.Lab.record(t.id,t,pass)
  const badReceipt=reportFor(l,bad,{action:a})
  if(badReceipt)ctx.Lab.record(t.id,t,badReceipt)
  const goodReceipt=reportFor(l,good,{action:a})
  postRestart.push({n,initial:pass.passed+'/'+k.length,restart:bad.passed.length+'/'+k.length,receipt:badReceipt,retained:ctx.Lab.last(t.id).passed+'/'+k.length,card:ctx.book.labDue(t.id),recoveryReported:goodReceipt?.verified===true,serverObserved:[full.boot,bad.boot],unchangedBootRejected:true})
  assert.equal(badReceipt,null)
  assert.equal(goodReceipt.verified,true)
}
const byLesson=n=>story[n]||''
const findPrior=(n,regex)=>Object.keys(story).map(Number).filter(x=>x<=n&&regex.test(byLesson(x)))
const introTrace=[
  [19,'grep -c',/\bgrep\s+-c\b/],
  [22,'ip route',/\bip (?:route|r\b)/i],
  [22,'traceroute',/\btraceroute\b/i],
  [22,'ss -',/\bss\s+-/],
  [24,'ssh-keygen',/\bssh-keygen\b/],
  [24,'Fail2ban',/\bfail2ban\b/i],
  [33,'oneshot',/\boneshot\b/i],
  [33,'ps aux --sort',/\bps aux --sort/],
  [33,'crontab',/\bcrontab\b/],
  [41,'lvs / lvcreate',/\blvs\b|\blvcreate\b/]
].map(([n,term,test])=>({n,term,inTalkThroughN:findPrior(n,test)}))
const simulator=[]
for(const [n,cmd]of [
  [19,'grep ./-c ERROR data/raw/events.log'],
  [20,'nslookup git.office.local'],[20,'dig +short git.office.local'],
  [20,'dig @10.0.1.10 git.office.local +short'],
  [49,'curl ./-I http://daymayr.test'],[49,'curl --head http://daymayr.test/']
]){
  simulator.push({n,cmd,ok:check(order[n-1],cmd).ok})
}
const cardsExamples=[]
for(const [n,key]of [[4,'copy'],[12,'files'],[15,'report'],[19,'structure'],[27,'site'],[27,'script'],[36,'auto'],[47,'maria']]){
  const l=byN(n),b=fresh(),total=Object.keys(l.checks).length
  assert(b.fromLab(l.id,{total,passed:total-1,failed:[key],time:1,example:false}))
  const item=b.plan([],5).due[0]
  cardsExamples.push({n,key,criterion:l.checks[key],question:item.question,answer:item.answer})
}
const review={baseCards:cards.length,commands:cards.filter(c=>c.kind==='Команда').length,nonCommand:cards.filter(c=>c.kind!=='Команда').length,labCards:labCards.length,baseQuestions:all.filter(q=>!q.graduateOnly).length,lessonsWithEarlyQuestions:lc.length,extraQuestions:all.filter(q=>q.graduateOnly).length,allQuestions:all.length,input:all.filter(q=>q.fill).length,choice:all.filter(q=>q.options).length,seenCorrectAfterRetry:lp.available(history,order).filter(q=>q.record.ok).length}
const examStats=[...new Set(all.map(q=>q.id.split('.')[0]))].map(code=>({exam:code,count:all.filter(q=>q.id.startsWith(code+'.')).length}))
const rawCards=labCards.map(c=>c.topics).flat()
const restricted={statements:rawCards.length,topicsWithOneCriterion:rawCards.filter(t=>t.keys.length===1).length,topicsWithMoreThanOne:rawCards.filter(t=>t.keys.length>1).length,criteriaSharingTopics:rawCards.filter(t=>t.keys.length>1).reduce((s,t)=>s+t.keys.length,0)}
const projectUsers=tasks.filter(t=>t.kind==='project').map(t=>[t.n,ox[t.id].homework.from])
const allClients=Object.fromEntries([...new Set(Object.values(ox).map(w=>w.homework?.from).filter(Boolean))].map(from=>[from,order.map((id,i)=>ox[id].homework?.from===from?i+1:null).filter(Boolean)]))
const directPractice={lessons:direct.P.completedLessons().size,guidedHistory:direct.Wn.history.length,completedAssignments:direct.Lab.total(tasks),optionalRestoreMarked:direct.P.checked(21),paceText}

// Изолированные проверки отдельных предикатов. Здесь нет вызовов VBox, SSH,
// sudo, служб, установки пакетов или исполнения пользовательских сценариев.
// Временные файлы лежат в подкаталоге рядом со скриптом, затем удаляются.
const copyFeedback=[]
const scratch=fs.mkdtempSync(path.join(out,'.fixtures-'))
try{
  const pathIn=f=>path.join(scratch,f)
  const put=(f,v='')=>{fs.mkdirSync(path.dirname(pathIn(f)),{recursive:true});fs.writeFileSync(pathIn(f),v)}
  const mode=(f,m)=>fs.chmodSync(pathIn(f),m)
  const run=(cmd,args,input='')=>execFileSync(cmd,args,{cwd:scratch,env:{PATH:'/usr/bin:/bin',HOME:scratch,TMPDIR:scratch,LC_ALL:'C',COPYFILE_DISABLE:'1'},input,encoding:'utf8',timeout:5000}).trim()
  const sh=s=>run('/bin/bash',['--noprofile','--norc','-s'],s)
  function sample(n,label,method,s,expected=''){
    const output=sh(s+'\nexit 0\n'), passed=output.split(/\r?\n/).filter(k=>Object.hasOwn(byN(n).checks,k))
    const result={n,label,method,passed,total:Object.keys(byN(n).checks).length}
    if(expected==='all')assert.equal(unique(passed),result.total,label+' '+output)
    if(Array.isArray(expected))assert.deepEqual(passed,expected,label)
    evidence.push(result)
  }
  const linesFor=(name,...keys)=>productionScripts.get(name).split('\n').filter(line=>keys.some(k=>line.endsWith('echo '+k))).join('\n')
  const common=readSh('common').split('\n'), fn=name=>common.find(line=>line.startsWith(name+'(){'))
  // Контроль №4 запускает неизменённый скрипт в новом HOME.
  const layout=['css/style.css','js/script.js','images/photo1.jpg','images/photo2.png','images/photo3.gif','catalog/index.html','catalog/about.html','catalog/contacts.html']
  for(const name of layout)put('project_catalog/'+name,name)

  const orig=pathIn('project_catalog/images/photo1.jpg'),copy=pathIn('project_catalog/catalog/preview.jpg')
  fs.copyFileSync(orig,copy)
  sample(4,'Контроль, настоящая копия','Неизменённый check4.sh, локальные файлы',readSh('check4'),'all')
  for(const method of ['symlinkSync','linkSync']){
    fs.unlinkSync(copy);fs[method](orig,copy)
    copyFeedback.push({method,cmpExit:sh('cmp -s project_catalog/images/photo1.jpg project_catalog/catalog/preview.jpg; echo $?')})
    assert.equal(copyFeedback.at(-1).cmpExit,'0')
    sample(4,method==='linkSync'?'Жёсткая ссылка':'Символическая ссылка','Неизменённый check4.sh, локальные файлы',readSh('check4'),['assets','photos','html','moved'])
  }
  // Значения для ОС и пакетов заранее заданы, строки отчёта разбирает код продукта.
  const helpers7=[
    'asroot(){ if [[ $1 == cat ]]; then cat "$HOME/checklist.txt"; elif [[ $1 == locate ]];then echo /etc/one.conf;else return 0;fi; }',
    'pkg(){ return 0; }',
    'command(){ echo /usr/bin/ping; }'
  ].join('\n')
  const rows7=['Шаг 1 /usr/bin/ping','Шаг 2 /etc/nginx-мимо','Шаг 3 999999999','Шаг 4 888888888 файлов']
  put('checklist.txt',rows7.reverse().join(' ')+'\n')
  sample(7,'Одна строка обратного порядка, произвольные числа, нет /var/log','Текст, подмена пакетов и выдачи find/locate, check7.sh без изменений',helpers7+'\n'+readSh('check7'),'all')
  // Отсутствие членства Максима и неверный суффикс umask.
  put('badprofile','umask 0277\n')
  const groupProbe=linesFor('check12','groups','design','mask').replace('/home/intern_max/.bashrc /home/intern_max/.profile','"$HOME/badprofile"')
  sample(12,'Стажёр вне designers, писать не может, маска 0277','Локальный профиль, группы и права заданы тестом',[
    'member(){ [[ $1 != intern_max ]]; }','id(){ [[ $1 == intern_max ]]; }',
    'perms(){ echo root:designers:775; }',
    'asroot(){ if [[ $1 == grep ]];then "$@";else [[ $2 != intern_max ]];fi; }',groupProbe
  ].join('\n'),['groups','design','mask'])
  put('learning_report.txt','learning.service enabled Mem: load average\n')
  sample(15,'Отчёт без состояния процесса и чисел','Исходный предикат report и локальный файл',linesFor('check15','report'),['report'])
  // Тексты файлов №19 берём из тех же блоков, что и Exam.Inputs.
  const raw19=[...ox[42].brief.matchAll(/^cat > data\/raw\/(metrics\.txt|events\.log) << 'EOF'\n([\s\S]*?)\nEOF$/gm)].slice(0,2)
  const map19=Object.fromEntries(raw19.map(([,file,text])=>[file,text.split('\n')]))
  const folder='filemaster/'
  const mk19=(metrics,events)=>{
    const build=(f,lines)=>put(folder+f,lines.join('\n')+'\n')
    fs.mkdirSync(pathIn(folder+'logs'),{recursive:true})
    put(folder+'scripts/analyze.sh');put(folder+'reports/daily_report.txt')
    put(folder+'scripts/config.env','LOG_LEVEL=debug\nOUTPUT_DIR=./reports\n')
    build('data/raw/metrics.txt',metrics);build('data/raw/events.log',events)
    build('reports/errors.txt',events.filter(e=>e.includes('ERROR')))
    build('reports/issues.txt',events.filter(e=>/ERROR|WARNING/.test(e)))
    build('data/processed/metrics_sorted.txt',metrics.slice().sort((a,b)=>parseInt(b.split('=')[1])-parseInt(a.split('=')[1])))
    build('data/archive/metrics_2024-01-15.txt',metrics);build('data/archive/events_2024-01-15.log',events)
  }
  const probe19="wc(){ /usr/bin/wc \"$@\" | awk '{print $1}'; }\n"+fn('same')+'\n'+readSh('check19')
  mk19(map19['metrics.txt'],map19['events.log'])
  sample(19,'Контроль, исходные данные из задания','Неизменённый check19.sh, локальные файлы, без отступа BSD wc -l',probe19,'all')
  mk19(Array(10).fill('нет метрик'),['ERROR','ERROR','ERROR','WARNING',...Array(6).fill('нет событий')])
  sample(19,'Все значения CPU отсутствуют, исходники заменены короткими строками','Неизменённый check19.sh, локальные файлы, без отступа BSD wc -l',probe19,'all')
  mk19(map19['metrics.txt'],map19['events.log'])
  put(folder+'data/raw/metrics.txt',map19['metrics.txt'].join('\n'))
  put(folder+'data/archive/metrics_2024-01-15.txt',map19['metrics.txt'].join('\n'))
  sample(19,'Последняя метрика без завершающего перевода строки','Неизменённый check19.sh, локальные файлы, без отступа BSD wc -l',probe19)
  put('network_summary.txt','192.168.56.20 default LISTEN\n')
  sample(22,'В сводке нет адреса шлюза и номеров портов','Исходный предикат summary, изменено расположение файла',linesFor('check22-client-01','summary').replace('/tmp/network_summary.txt','"$HOME/network_summary.txt"'),['summary'])
  // Данные архива являются инертными текстами.
  for(const name of ['index.html','style.css','app.js'])put('old/'+name,'старая версия\n')
  fs.mkdirSync(pathIn('archives'),{recursive:true})
  run('/usr/bin/tar',['-czf','archives/daymayr_blog_backup_2000-01-01.tar.gz','-C','old','index.html','style.css','app.js'])
  for(const name of ['index.html','style.css','app.js'])put('blog/'+name,'новая версия\n')
  put('blog_backup.sh','# В работе\n# /var/www/daymayr-blog\n# /opt/backups\n')
  const local27=readSh('check27').replace('"/var/www/daymayr-blog/$f"','"$HOME/blog/$f"').replace('in /opt/backups/','in "$HOME"/archives/')
  sample(27,'Архив за 2000 год с устаревшими файлами, скрипт из комментариев','Локальные пути вместо системных. tar без sudo, исходные условия', ['asroot(){ "$@"; }',fn('archive_has'),local27].join('\n'),'all')
  put('istore/server_monitor.sh','# Только справка --help --disk --mem --output\n')
  put('istore/file_stats.sh','# Заглушка\n')
  mode('istore/server_monitor.sh',0o700);mode('istore/file_stats.sh',0o700)
  put('my_report.txt','дисков памяти CPU сервисов Топ-5\n')
  sample(29,'Две пустые по смыслу программы, только заголовки отчёта','Домашний каталог изолирован, active ssh смоделирован, asroot без sudo',[
    'asroot(){ "$@"; }','active(){ return 0; }',fn('has'),readSh('check29').replaceAll('/tmp/my_report.txt','"$HOME/my_report.txt"')
  ].join('\n'),'all')
  put('server_check.log','Server Check: 12:00\nLoad average: 0.1\nMemory: 30\nDisk: 10\nServer Check: 12:01\n')
  sample(33,'Второй запуск без данных','Предикат log с локальным путём и без sudo',[
    'asroot(){ "$@"; }',fn('has'),linesFor('check33','log').replaceAll('/var/log/server_check.log','"$HOME/server_check.log"')
  ].join('\n'),['log'])
  const mountUUID=fn('mountuuid').replace('/etc/fstab','"$HOME/fstab"')
  for(const options of ['defaults','defaults,nofail','defaults,nofail,noauto']){
    put('fstab','UUID=LAB /var/log/apache2 ext4 '+options+' 0 2\n')
    const body=['asroot(){ echo LAB; }','p=/var/log/apache2; d=LAB',mountUUID,'findmnt(){ awk \'{print $4}\' "$HOME/fstab"; }',linesFor('check36','persist','auto')].join('\n')
    sample(36,'Опции '+options,'Локальный fstab, подмена blkid и выдачи findmnt',body,options.includes('noauto')?['persist']:['persist','auto'])
  }
  put('fstab','/var/lib/daymayr/38.img /data ext4 defaults,loop,nofail 0 0\n/var/lib/daymayr/38.img /data ext4 defaults,loop 0 0\n')
  sample(38,'Две записи для одного образа. Во второй нет nofail','Оригинальная функция valid и тестовый fstab',readSh('check38').split('\n').slice(0,2).join('\n')+'\nvalid "$HOME/fstab" && echo fstab',['fstab'])
  put('fstab','UUID=LAB /srv/backup ext4 defaults,noauto 0 2\n')
  sample(39,'Включено noauto','Локальный fstab, подмена blkid',[
    'asroot(){ echo LAB; }','dev=LAB',mountUUID,linesFor('check39','auto')
  ].join('\n'),['auto'])
  put('audit/audit.sh','# Здесь только комментарий\n')
  mode('audit/audit.sh',0o700)
  const onlyTitles='Имя хоста IP-адреса Версия ОС Процессор Оперативная память Дисковое пространство Uptime и нагрузка mail.daymayr.test Europe/Moscow\n'
  put('audit/audit_report_1.txt',onlyTitles);put('audit/audit_report_2.txt',onlyTitles)
  // Bash 3.2 на Mac не поддерживает [-1]. Перекладываем только индексы двух файлов.
  const local46=readSh('check46').replaceAll('files[-1]','files[1]').replaceAll('files[-2]','files[0]')
  sample(46,'Два одинаковых отчёта с заголовками без значений, нет даты','Ровно два тестовых файла, заменены отрицательные индексы Bash 3.2. hostname и timedatectl смоделированы',[
    'hostname(){ echo mail.daymayr.test; }','timedatectl(){ echo Europe/Moscow; }',local46
  ].join('\n'),'all')
  // Две независимые метрики. За текущий интервал есть число только у первой,
  // High задан на вторую, которая обновляется каждую минуту и имеет значение ноль.
  const mock47=[
    'sql(){ case "$1" in',
    '  *"SELECT h.hostid"*) echo 17;;',
    '  *"SELECT t.host"*) echo "Linux by Zabbix agent";;',
    '  *"SELECT itemid"*"mariadbd"*) echo "100 15";;',
    '  *"SELECT itemid"*"mysqld"*) echo "200 60";;',
    '  *"SELECT value"*"itemid=100"*) echo 1;;',
    '  *"SELECT value"*"itemid=200"*) echo 0;;',
    '  *"SELECT t.expression"*"itemid=200"*) echo "{9}=0 9";;',
    'esac; }',
    readSh('check47-monitor').split('\n').slice(3).join('\n')
  ].join('\n')
  sample(47,'Метрика 100 живая с интервалом 15 с, High только у другой, нулевой с интервалом 60 с','Фрагмент check47-monitor.sh с подставленными строками SQL',mock47,['host','template','item','fresh','trigger'])
}finally{fs.rmSync(scratch,{recursive:true,force:true})}

// Сводные артефакты. Содержимое CSV не содержит исполняемых формул.
const save=(name,text)=>fs.writeFileSync(path.join(out,name),text)
function csv(name,header,rows){
  const cell=value=>{let s=String(value??'');if(/^[\t\r\n =+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
  save(name,'\uFEFF'+[header,...rows].map(row=>{assert.equal(row.length,header.length);return row.map(cell).join(',')}).join('\n')+'\n')
}
csv('lessons.csv',['№','ID','Глава','Название','Формат','Самопроверка','Контрольный ввод (симулятор)','Ввод встречается в диалоге дословно','Реплики исходника','Ответы по сценарию','Начало разбора по этапам','Конец разбора по этапам','Шаги с Асланом','Блоки кода по ссылке или полю code','Вопросы с отложенным решением','Машины','Критерии','Темы ошибок','Обычные карточки','LPIC-1 по ходу курса','Заявка главы','Файлы проверок','Выборочное замечание','Сборка','Условие самопроверки','Работа с Асланом'],records)
csv('criteria.csv',['№','ID','Формат','Ключ','Критерий','Источник сигнала','Тема карточки','Ответ','Тест на подставленных сигналах'],criteria)
csv('daymayr.csv',['Глава','Название','Уроки','Заявка','Условие открытия','Изменение витрины'],shopChecks)
// Сравнение счётчика карты и обзора на одной и той же истории.
const cold=createPath(chapters,minutes,direct.store)
const mapSource=between(file('school/ascent/map.js'),'const earned=()=>',' button.onclick=')
const historyLine=file('school/ascent/build.mjs').split('\n').find(line=>line.includes('})(P,schoolPath,'))
assert(historyLine.includes('()=>Wn.history'))
const fields=new Map()
const view=sel=>{if(!fields.has(sel))fields.set(sel,{});return fields.get(sel)}
runInNewContext(mapSource+'}\nprogress(path.chapters[0])',{
  historyOf:()=>direct.Wn.history,path:direct.P,location:{hash:'#/'},$:view,icon:()=>''})
let appended=0
for(const hash of ['#ridge/1','#/lesson/3']){
  const count=appended
  runInNewContext(between(file('school/web-build.mjs'),'function startWeb(course)','export function buildWeb')+'\nstartWeb("local-file")',{
    window:{addEventListener(){}},location:{hash},document:{createElement:()=>({}),head:{appendChild:()=>appended++}}})
  assert.equal(appended-count,hash.startsWith('#/')?1:0)
}
const routeCompare={overview:direct.P.completedLessons().size,overlay:view('#credit').textContent,overlayResume:view('#resume').innerHTML,coldLanding:cold.completedLessons().size,coldResume:cold.start().href,readyResume:direct.P.start().href,mapListenerInLanding:file('web/index.html').includes("addEventListener('linux-ascent'"),mapListenerInBundle:bundle.includes("addEventListener('linux-ascent'")}
assert.equal(routeCompare.overlay,'2 из 49 уроков');assert.equal(routeCompare.coldLanding,2)
assert.equal(routeCompare.mapListenerInLanding,false);assert.equal(routeCompare.mapListenerInBundle,true)
const monitorEvidence=evidence.find(x=>x.n===47)
const mistaken=await checkResult(byN(47),async m=>m.id==='monitor-01'?[...monitorEvidence.passed,'probe','zabbix'].join('\n'):'maria\nagent',async()=>{throw Error('HTTP запрещён')})
const experimental=reportFor(byN(47),{passed:Object.keys(byN(47).checks).filter(k=>!['maria','fresh'].includes(k)),time:1000,verified:false,installing:false})
const testBook=fresh()
testBook.fromLab(byN(47).id,experimental)
const monitor={mixedItemsTotal:mistaken.passed.length,experimentFailed:experimental.failed,experimentCard:testBook.plan([],2000).due[0].question}
assert.equal(monitor.mixedItemsTotal,9)
function introCount(n){
  const copy=ox[order[n-1]].homework
  return {n,directBlocks:records[n-1][13],delayedAnswers:records[n-1][14],sender:copy.from,where:copy.where}
}
const guidance=tasks.filter(t=>t.kind==='project').map(t=>introCount(t.n))
const typicalIds=records.filter(row=>row[5]==='Точное совпадение').map(row=>row[0])
const assistance={
  exactOnly:typicalIds,projectWork:guidance,projectQuestions:guidance.reduce((s,v)=>s+v.delayedAnswers,0),
  projectWithNoHiddenAnswer:guidance.filter(g=>g.delayedAnswers===0).map(g=>g.n),
  projectWithNoCopyBlock:guidance.filter(g=>g.directBlocks===0).map(g=>g.n)
}


const diag={revision,node:process.version,platform:process.platform+' '+process.arch,source:'Только код. Обработчики в памяти, подставленные ответы и временные файлы. Реальных ВМ, браузера и сети нет.',totals,review,examStats,restricted,route,directPractice,projectUsers,allClients,routeCompare,assistance,monitor,copyFeedback,postRestart,introTrace,simulator,cardsExamples,fixtures:evidence}
save('evidence.json',JSON.stringify(diag,null,2)+'\n')
console.log(JSON.stringify({revision,totals,review,examStats,restricted,route,directPractice,postRestart,introTrace,simulator,projectUsers,routeCompare,assistance,monitor,copyFeedback,fixtures:evidence.map(x=>[x.n,x.label,x.passed.join(',')])},null,2))
