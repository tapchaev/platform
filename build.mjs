// Build a standalone landing page with the user's preview and its original hash routes.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {isAbsolute,join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {ascentBundle} from './school/ascent/build.mjs'
import {workshops} from './school/workshops/index.mjs'
import {courseTitles} from './school/lesson-titles.mjs'
import {lessonGoals} from './school/trail/lesson-goals.mjs'
import {chapters,minutes,developer} from './school/path.mjs'
import {buildWeb} from './school/web-build.mjs'
import {installer} from './lab/installer.mjs'
import {editCourse} from './school/course-copy.mjs'
import {materials} from './school/virtualbox/inputs.mjs'
import {talkMinutes} from './school/talk-time.mjs'
import {ids as topicIds} from './school/topics/index.mjs'
import {changes,createChecker,matchesPractice,practiceResponse,terminalReply} from './school/recall.mjs'
import {familiar} from './school/recall-more.mjs'
import {first} from './school/recall-first.mjs'
import {addReader} from './school/reader-build.mjs'
import {createShopModel} from './school/shop/model.mjs'
import {storyAssets} from './school/story/art.mjs'
import {createLabCards} from './school/review/lab-cards.mjs'
import {cards} from './school/review/cards.mjs'
import {createReviewBook} from './school/review/book.mjs'
import {topics,createTopicMap} from './school/cabinet/topics.mjs'
import {fullLpicBank,createLpicPractice} from './school/review/lpic.mjs'
import {lessons as vmLessons} from './lab/pilot/lessons.mjs'
import {freedom} from './school/trail/freedom.mjs'
import {thoughts} from './school/trail/thoughts.mjs'
import {brandMark,headerMarkup,sections} from './school/strict/header.mjs'
import {netCards} from './school/net/cards.mjs'
import {appCards} from './school/app/cards.mjs'
import {createBackup} from './school/backup.mjs'
import {createCarry} from './school/carry.mjs'
import {createAccount,guardLessonTab} from './school/account.mjs'
import {author,owner,checkOwner,testerOwner} from './school/owner.mjs'
// A trial build, for example with the accounts on, never touches the files of the site:
// TRIAL='{"owner":{"accounts":true,"name":"Иван Иванов","since":"1 января 2027"},"out":"/tmp/trial"}' node build.mjs
const testers=!!process.env.TESTER_BUILD
if(testers&&process.env.TRIAL)throw Error('Choose a single course target')
const trial=testers?JSON.parse(process.env.TESTER_BUILD):process.env.TRIAL?JSON.parse(process.env.TRIAL):null
if(testers&&(!['free','full'].includes(trial?.edition)||Object.keys(trial).some(key=>!['out','edition'].includes(key))))
  throw Error('A tester build requires an explicit edition and a separate output')
if(!testers&&trial?.owner?.testers)throw Error('Select the tester target')
if(trial&&(typeof trial.out!=='string'||!isAbsolute(trial.out)))throw Error('TRIAL: out must be a full path')
Object.assign(owner,testers?testerOwner:trial?.owner)
checkOwner(owner)
import {netModule} from './school/net/build.mjs'
import {freeNetModule} from './school/net/free.mjs'
import {limitedExport} from './school/free-export.mjs'
import {freeReview} from './school/review/free.mjs'
import {freeShop} from './school/shop/free.mjs'
import {entryModule,entryMarkup,personaStyle,personaScript} from './school/zahod/build.mjs'
import {lessons as netLessons} from './school/net/lessons.mjs'
import {lessons as appLessons} from './school/app/lessons.mjs'
import {playLessons,playShell,playState,playRescue,playMissing,playAdvice,playEnter,playComplete} from './school/play-lessons.mjs'
import {program,tasks} from './school/trail/program.mjs'
import {ticketTitles} from './school/trial-home.mjs'
import {trialTag,trialSummary} from './school/trial-offer.mjs'
import {practiceTask} from './school/virtualbox/formats.mjs'
import {machines,company} from './lab/pilot/machines.mjs'

const dir = fileURLToPath(new URL('.', import.meta.url))
const file = name => readFileSync(join(dir,name),'utf8')
const editionName=trial?.edition,rehearsal=trial?.rehearsal===true
if(rehearsal&&!editionName)throw Error('Rehearsal requires a local course edition')
if(editionName!==undefined&&!['free','full'].includes(editionName))throw Error('TRIAL: unknown edition')
if(editionName){
  if([dir,join(dir,'web')].some(path=>resolve(path)===resolve(trial.out)))throw Error('Trial needs a separate directory')
  if(!testers)Object.assign(owner,{accounts:true,emailLogin:true,checkout:true,demoMail:true,...(rehearsal?{separateInbox:true}:{}),
    name:'Проверка CyberObarg',since:'31 декабря 2026',email:'help@example.test'})
}else if(owner.checkout||owner.demoMail)throw Error('Select a local course edition for simulations')
const free=editionName==='free',accessible=new Set([1,2,3,4])
const publicPart=data=>free?Object.fromEntries(Object.entries(data).filter(([id])=>accessible.has(+id))):data
const recallData=publicPart({...changes,...familiar}),practice=free?vmLessons.filter(item=>accessible.has(item.id)):vmLessons
// Only the regular course with integrated Lab uses follow-up prompts after grading.
const practiceCards=createLabCards(practice)
const rubrics=editionName?practiceCards.map(({id,lesson,checks})=>({id,lesson,checks})):practiceCards
const courseWorkshops=free?{}:workshops
const review=free?freeReview(file):null
const chapterThoughts=free?thoughts.map(([heading,body],i)=>[heading,i===0?body:'']):thoughts
const ascent = ascentBundle(file)
const source = join(dir,'school/platform.html')
const out = trial?.out||dir
mkdirSync(out,{recursive:true})
const output = join(out, 'index.html')
let html = editCourse(readFileSync(source,'utf8'),editionName?materials:null)
if(free)html=limitedExport(html)
function change(marker, value) {
  if (html.split(marker).length !== 2) throw Error('Expected a unique marker: ' + marker)
  html = html.replace(marker, () => value)
}
function changeBetween(from, to, value) {
  const start = html.indexOf(from), end = html.indexOf(to, start)
  if (html.split(from).length !== 2 || end < 0) throw Error('Expected unique bounds: ' + from)
  html = html.slice(0, start) + value + html.slice(end + to.length)
}
const mailBundle = free?'':readFileSync(join(dir,'lab/daymayr-mail.zip')).toString('base64')
const art = readFileSync(join(dir,'assets/engineering-tree.webp')).toString('base64')
// The export meant its own header, but styled every nav on a middle-sized screen.
change('nav{order:3;width:100%;height:50px;justify-content:center}','.header nav{order:3;width:100%;height:50px;justify-content:center}')
change('nav{width:100%;order:3;justify-content:center;height:48px}','.header nav{width:100%;order:3;justify-content:center;height:48px}')
change('c?"Ученик":"Учитель"', 'c?viewSettings.label():"Аслан · учитель"')
change('children:"Ученик"}),p.jsxs("button"', 'children:viewSettings.label()}),p.jsxs("button"')
change('if(c===d)return"Давай начнём урок"', 'if(c===d)return o[d].reply||"Начнём!"')
change('i.push({role:"teacher",text:vx(o[c].text)})','i.push({role:"teacher",text:vx(o[c].text),lead:o[c].lead})')
change('p.jsx(jv,{text:l.text})','p.jsx(studioUI.Talk,{text:l.text,lead:l.lead})')
change('text:"Диалог завершён. Теперь попробуй выполнить самостоятельное задание."', 'text:o[c].farewell||"Если что-то вылетит из головы, вернись сюда. Разберём ещё раз."')
// Update the export by stable lesson ID, before the chapter reorder.
const edited=new Set()
html=html.replace(/(\{id:(\d+),title:"[^"]*",task:)"[^"]*",command:"[^"]*"\}/g,(original,prefix,id)=>{
  const task=changes[id]||familiar[id]
  if(!task)return original
  if(edited.has(id))throw Error('Duplicate exercise '+id)
  edited.add(id)
  return prefix+JSON.stringify(task.task)+',command:'+JSON.stringify(task.command)+'}'
})
if(edited.size!==Object.keys(recallData).length)throw Error('Missing simulator exercise')
change('Готово к проверке · Ctrl + Enter','Введи команду и нажми Enter.')
const photo = readFileSync(join(dir,'assets/daymayr/collection.webp')).toString('base64')
const lab = free?'':'<div id="netlab" hidden><template><style>'+file('school/network.css').replace('var(--studio-photo)','url("data:image/webp;base64,'+photo+'")')+file('school/trail/ticket.css')+'</style>'+file('school/network.html')+'</template></div>'+
  '<div id="linuxlab" hidden><template><style>'+file('school/linux-lab.css')+file('school/trail/ticket.css')+'</style>'+file('school/linux-lab.html')+'</template></div>'
const talk=talkMinutes()
let landing = file('school/landing.html').replace('TRAIL_HEADER',()=>headerMarkup(free?chapters[0].ids.length+3:chapters.flatMap(c=>c.ids).length,owner.accounts,free)).replace('TREE_SOURCE','data:image/webp;base64,' + art)
  .replace('TRAIL_START',()=>file('school/trail/start.html')).replace('TRAIL_METHOD',()=>file('school/trail/method.html').replace('TALK_HOURS',String(Math.round(Object.values(talk).reduce((a,b)=>a+b)/60))).replace('KEEP_PROGRESS',()=>owner.accounts?'Без входа он хранится в этом браузере. Войди через Яндекс ID, и продолжишь на любом устройстве.':'Прогресс хранится в этом браузере. Чтобы продолжить в Lab, нажми «Открыть в Lab» в уроке и подтверди перенос. Для другого устройства открой «Мой прогресс» → «Перенести или стереть» → «Сохранить в файл». На новом устройстве выбери «Загрузить из файла». Файлы учебного сервера в эту копию не входят.').replace('TRAIL_PROGRAM',()=>program(netLessons.length,appLessons.length,vmLessons.length)))
  .replaceAll('AUTHOR_NAME',author.name).replaceAll('AUTHOR_MAIL',author.email).replaceAll('AUTHOR_INSTAGRAM',author.instagram) + lab + entryMarkup(file)
let styles = file('school/landing.css') + '\n' + ascent.landingStyle + '\n' + file('school/strict/header.css') + '\n' + personaStyle(file) + file('school/trail/landing.css')
const entryFile=name=>editionName&&name==='school/zahod/site.mjs'
  ?file(name).replace("'https://cyberobarg.ru/#s/'","location.origin+location.pathname+'#s/'"):file(name)
let logic = entryModule(entryFile) + '\n' + (free?['landing']:['studio-stand','linux-stand','linux-lab','network','landing']).map(name=>file('school/'+name+'.js')).join('\n').replace('CHAPTER_THOUGHTS',()=>JSON.stringify(chapterThoughts)).replace('NET_LESSONS',()=>JSON.stringify(netLessons.map(l=>[l.id,l.title])))
if(testers){
  const {testerHome}=await import('./school/tester-home.mjs')
  ;({landing,styles,logic}=testerHome({landing,styles,logic,free}))
}else if(editionName){
  const {trialHome}=await import('./school/trial-home.mjs')
  ;({landing,styles,logic}=trialHome({landing,styles,logic,free,rehearsal}))
}
// Integrate with the preview's React router, user history and XP accounting.
// platform.html holds the React shell and the talks, this file adds everything from school/.
const labRuntime=editionName?(await import('./school/virtualbox/trial.mjs')).trialLab(file,free,testers):`${file('school/virtualbox/plan.js').replace('LAB_RELEASE',()=>JSON.stringify({...JSON.parse(file('lab/pilot/version.json')),edition:'COURSE_EDITION'}))}
${file('school/virtualbox/exam.js')}
${file('school/virtualbox/things.mjs').replace(/^export /gm,'')}
${file('school/virtualbox/thing.js')}
const Thing=createThing(P,things,parts)
${file('school/virtualbox/hands.js')}
${file('school/virtualbox/passage.js').replace('PASSAGE_VIEW','data:image/webp;base64,'+readFileSync(join(dir,'assets/trail/view.webp')).toString('base64'))}
${file('school/virtualbox/ui.js')}`
const recallRuntime=free?(await import('./school/free-recall.mjs')).freeRecall(file):`const recallTasks=${JSON.stringify(recallData).replaceAll('<','\\u003c')}
${terminalReply.toString()}
// Lessons from the export keep their own pass rule, matchesPractice.
const recallChecker=${createChecker.toString()}
const checkRecall=recallChecker(Object.fromEntries(Object.entries(recallTasks).filter(([id])=>!${JSON.stringify(Object.keys(familiar))}.includes(id))))
${practiceResponse.toString()}
${matchesPractice.toString()}
${file('school/recall-steps.js').replace('RECALL_FIRST',()=>JSON.stringify(publicPart(first)).replaceAll('<','\\u003c'))}`
const reviewRuntime=free?'':`${file('school/review/quiz.js')}
${file('school/review/interview.js')}
${file('school/review/lpic-ui.js')}
${file('school/review/ui.js')}`
const lpicSource=free?'':`const lpicBank=${JSON.stringify(fullLpicBank).replaceAll('<','\\u003c')}
const lpicPractice=(${createLpicPractice.toString()})(lpicBank,reviewStore)`
const reviewSource=free?review.source:`const reviewUI=createReviewUI(P,schoolPath,schoolPath.results,topicMap,reviewBook,lpicPractice,lpicBank[0].lesson)`
const shopSource=free?freeShop(chapters):`${file('school/shop/ui.js')}
const shopModel=(${createShopModel.toString()})(schoolPath.chapters)
const shopUI=createShopUI(P,schoolPath,schoolPath.results,shopModel)`
const lessonView = file('school/first-login.js')
const storyArt=storyAssets(free?chapters.slice(0,1):chapters)
change('function UE({courses:o}){', lessonView + `
const introChapter = createChapter(P,ri,Wn)
const viewSettings=window.studentDisplay
Object.assign(Wn,viewSettings.values())
const bindLessonTab=(${guardLessonTab.toString()})(window)
${file('school/student.js')}
${file('school/recall-ui.js')}
${recallRuntime}
const recallUI=createRecallUI(P,recallTasks,recallFirst)
const draftKey=id=>'cyborg.recall.v1.'+id
// A browser may forbid site data. Then the very name localStorage throws, so
// nothing touches it while the course starts. Reads are empty, writes still fail.
const siteStore={
  read(key){try{return localStorage.getItem(key)}catch{return null}},
  getItem:key=>siteStore.read(key),
  setItem:(key,value)=>localStorage.setItem(key,value),
  key:i=>localStorage.key(i),
  get length(){try{return localStorage.length}catch{return 0}}
}
// Migrate old arguments in the editor, leaving storage untouched until Save.
function readPracticeDraft(id){
  // 18 lessons kept drafts under an older name.
  const value=siteStore.read(draftKey(id))??(${JSON.stringify(Object.keys(familiar))}.includes(String(id))?siteStore.read('borz-code-'+id):null)??''
  if(+id===30)return value.replace(/^(\\s*(?:nslookup|host|dig\\s+\\+short)\\s+)mail\\.focus-event\\.pro(\\s*)$/i,'$1mail.daymayr.test$2')
  if(+id===43)return value.replaceAll('/srv/satiysar','/srv/daymayr')
  if(+id===49)return value.replaceAll('satiysar.local','daymayr.test')
  return value
}
${file('school/source-blocks.js')}
${file('school/studio.js').replace('MAIL_BUNDLE_BASE64',mailBundle)}
const schoolPath = window.linuxPath
const courseTitles=${JSON.stringify(courseTitles).replaceAll('<','\\u003c')}
const lessonAliases=new Map(e0.flatMap(c=>c.lessons.map(l=>[l.id,l.title])))
for(const c of e0)for(const l of c.lessons)l.title=courseTitles[l.id]||l.title
schoolPath.initialize(e0,Wn)
${labRuntime}
${file('school/story/ui.js')}
const boutiqueStory=createBoutiqueStory(P,schoolPath,${JSON.stringify(storyArt).replaceAll('<','\\u003c')})
${reviewRuntime}
const reviewCards=${JSON.stringify(free?review.cards:[...cards,...netCards,...appCards]).replaceAll('<','\\u003c')}
const reviewStore={
  getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)
}
const labInventory=${JSON.stringify(editionName?{}:{
  machines:machines.map(({id,title,os,ram,size,ip,port})=>({id,title,os,ram,size,ip,port})),
  company:company.map(({id,role,checks})=>({id,role,services:Object.values(checks)}))
}).replaceAll('<','\\u003c')}
const labCards=${JSON.stringify(rubrics).replaceAll('<','\\u003c')}
const reviewBook=(${createReviewBook.toString()})(reviewCards,reviewStore)
const courseLab=createCourseLab(P,schoolPath,${JSON.stringify(practice.map(practiceTask)).replaceAll('<','\\u003c')},labCards)
${editionName?'courseLab.preview=true':''}
const progressFile=(${createBackup.toString()})(siteStore,schoolPath.order${testers?',true':''})
const carry=${editionName?'{inLab:false,partner:null,answer(){},async receive(){return null},link:()=>({href:"#/lab"})}':'('+createCarry.toString()+')(window,progressFile,viewSettings.normalize)'}
${file('school/carry-ui.js')}
const carryUI=createCarryUI(P,carry,(...forms)=>strictUI.plural(...forms))
// The Lab and a saved file have no accounts.
const account=carry.inLab||!/^https?:$/.test(location.protocol)?null:(${createAccount.toString()})(window,progressFile,{
  normalize:viewSettings.normalize,pilot:${testers},erase:eraseRecords,restart:startAgain,bindTab:bindLessonTab,
  // The page treats news from the account like news from another tab.
  apply:()=>{for(const key of ['cyborg.linux.path.v1','cyborg.linux.display.v1','cyborg.linux.investigations.v1'])window.dispatchEvent(new StorageEvent('storage',{key}))}
})
${testers?file('school/tester-login.js'):''}
${file('school/account-ui.js')}
const accountUI=createAccountUI(P,account,${JSON.stringify(owner)},carryUI.amount)
${testers?['school/course-intent.mjs','school/lab-progress.js','school/tester-access.js'].map(name=>file(name).replace(/^export /gm,'')).join('\n')+'\nconst checkoutUI=createTesterAccess(P,accountUI,schoolPath,'+JSON.stringify(editionName)+','+JSON.stringify(ticketTitles(file)).replaceAll('<','\\u003c')+')':
  editionName?['school/order.mjs','school/course-intent.mjs','school/course-price.mjs','school/previous.js','school/lab-progress.js',rehearsal?'school/rehearsal-payment.mjs':'school/trial-payment.js','school/checkout.js'].map(name=>file(name).replace(/^export /gm,'')).join('\n')+'\nconst checkoutUI=createCheckout(P,accountUI,account,schoolPath,'+JSON.stringify(editionName)+','+JSON.stringify(ticketTitles(file)).replaceAll('<','\\u003c')+','+JSON.stringify(trialSummary)+')':''}
schoolPath.usePractice(courseLab.passedAt)
${lpicSource}
const topicMap=(${createTopicMap.toString()})(${JSON.stringify(topics)},schoolPath.chapters)
${reviewSource}
${shopSource}
${ascent.code}
${file('school/strict/navigation.js')}
${free?review.catalog:file('school/strict/catalog.js')}
${file('school/strict/finish.js')}
${free?review.cabinet:file('school/cabinet/ui.js')}
${editionName?'function createLabNews(){return ()=>null}':file('school/strict/lab-news.js')}
const LabNews=createLabNews(P,carry.inLab)
${file('school/strict/ui.js')}
${free?freeNetModule(file):netModule(file)}
const netUI=createNetUI(P,{lessons:netLessons,labStart,labStop,shopSetup,shopRoads,place},{run,begin,advance,seat,explain,layers},createNetBook(netLessons,siteStore),
  {${free?'Locked:checkoutUI.LockedLesson,':''}key:'net',section:'net',root:'#/net',list:'#/net',name:'Сети руками',machine:'Главная машина',top:'Ты видишь сеть насквозь',beyond:['#networks','Почини шесть поломок сети']})
const appUI=createNetUI(P,{lessons:appLessons,place:id=>appLessons.findIndex(l=>l.id===id)+1},{run,begin,advance,seat,explain:explainer(appWords),layers},createNetBook(appLessons,siteStore,'cyborg.linux.app.v1'),
  {${free?'Locked:checkoutUI.LockedLesson,':''}key:'app',section:'net',root:'#/app',list:'#/dev',name:'Я пишу код',machine:'linux-01',top:'Твоё приложение работает само',beyond:['#/lesson/49','Дальше: сайт по HTTPS'],List:()=>p.jsx(AppGone,{})})
function AppGone(){P.useEffect(()=>{location.replace('#/dev')},[]);return null}
const strictUI=createStrictUI(P,schoolPath,${JSON.stringify(free?freedom.map((line,i)=>i===0?line:''):freedom)},${JSON.stringify(chapterThoughts)},${JSON.stringify({sections,brandMark,developer,freeTasks:tasks,lessonGoals:publicPart(lessonGoals)})})
const studioUI = createStudio(P,schoolPath)
const courseNavigation = createCourseNavigation(P,schoolPath,courseTitles)
const playLessons=${JSON.stringify(publicPart(playLessons)).replaceAll('<','\\u003c')}
${[playShell,playState,playRescue,playMissing,playAdvice,playComplete].map(String).join('\n')}
const playEnter=${playEnter}
${file('school/workshops/engine.mjs').replace(/^export /gm,'')}
const workshopLessons={}
${Object.values(courseWorkshops).map(factory=>'Object.assign(workshopLessons,('+factory.toString().replace(/<\/script/gi,'<\\/script')+')())').join('\n')}
${file('school/workshops/ui.js')}
${file('school/play.js')}
${file('school/pilot.js')}
${free?'function TrialLesson({id}){return schoolPath.order.includes(id)?p.jsx(strictUI.Frame,{section:"courses",children:p.jsx(courseLab.Workspace,{id})}):p.jsx(ch,{})}':''}
function LinuxRoute({courses}) {
  const id = Number($x().id)
  ${free?'if(!playLessons[id]&&id!==1&&id!==2)return p.jsx(TrialLesson,{id})':''}
  if(id===1||id===2)return p.jsx(introChapter.Page,{id,done:Ea(courses).done},id)
  const training=playLessons[id]||workshopLessons[id]?p.jsx(Pilot,{id,done:Ea(courses).done},id):p.jsx(UE,{courses},id)
  return p.jsx(courseLab.Workspace,{id,children:training},'vm-'+id)
}
function UE({courses:o}){`)
change('p.jsx(UE,{courses:c},d)', 'p.jsxs(P.Fragment,{children:[p.jsx(LinuxRoute,{courses:c},d),p.jsx(strictUI.LessonLinks,{})]})')
// Run and complete share one validator. A solution or a hint cannot award XP.
change('if(c.command.trim().replace(/\\s+/g," ")!==d.command)return{error:{status:422,data:{error:"Проверь команду и аргументы."}}};u.output=ox[i].output',
  'if(l==="complete"&&(i===3||i===4)&&!pilotReady(i))return{error:{status:422,data:{error:"Закончи разбор с Асланом."}}};if(l==="run"&&recallFirst.open(i)){const step=recallFirst.run(i,c.command);return step.ok?{data:{output:step.output,first:true}}:{error:{status:422,data:{error:step.error}}}}const result=checkRecall(i,c.command);if(i===1||i===2 ? !introChapter.passed(i,c.attempts) : result?!result.ok:!matchesPractice(i,c.command,d.command))return{error:{status:422,data:{error:result?.error||('+(free?'':'i===26&&/^apt-cache\\s+show\\s+curl$/.test(c.command.trim())?"Через apt-cache тоже можно посмотреть описание. Здесь тренируем именно apt. Попробуй запросить тот же пакет через неё.":')+'(recallTasks[i]?terminalReply(i,c.command,recallTasks[i]):"Проверь команду и аргументы."))}}};u.output=i===1||i===2?ox[i].output:result?.output??practiceResponse(i,c.command,d.command,ox[i].output)')
change('B.download="lesson-"+o.id+".sh"','B.download="lesson-"+schoolPath.number(o.id)+".sh"')
change('"borz-code-"+o.id','draftKey(o.id)')
change('localStorage.getItem("borz-code-"+l)||""','readPracticeDraft(l)')
change('className:"workbench",children:[','className:"workbench recall",children:[')
// One terminal for every self-check. The export's numbered editor and separate console are gone.
function replaceBetween(from,to,limit,value){
  const a=html.indexOf(from),b=html.indexOf(to,a)
  if(a<0||b<a||b-a>limit)throw Error('Missing '+from)
  change(html.slice(a,b),value)
}
replaceBetween('p.jsxs("div",{className:"practicePrompt",children:[',',p.jsxs("div",{className:"codeArea"',900,
  'p.jsx(recallUI.Prompt,{id:o.id,input:f,update:v})')
change('placeholder:"Введи команду",maxLength:8192',
  'placeholder:"введи команду и нажми Enter","aria-describedby":"recall-task",readOnly:U,maxLength:8192')
change('onKeyDown:B=>{(B.ctrlKey||B.metaKey)&&B.key==="Enter"&&!U&&S()}',
  'onKeyDown:B=>{if(B.key==="Enter"&&!B.nativeEvent.isComposing&&(!B.shiftKey||B.ctrlKey||B.metaKey)){B.preventDefault();if(!U&&!B.repeat)S()}}')
replaceBetween('p.jsxs("div",{className:"tips",children:[',',T&&p.jsx("button",{className:"primary full"',1800,
  'p.jsx(recallUI.Feedback,{id:o.id,passed:T,log:b})')
// Old output must not stay under a command that is being edited.
change('setInput:X=>{E(X),j("")}','setInput:X=>{E(X),j(""),R("")}')
change('case"settings":Object.assign(Wn,c);break;', 'case"settings":viewSettings.save(c);Object.assign(Wn,viewSettings.values());break;')
change('function ch(){return p.jsxs(p.Fragment,{children:[p.jsx("h1",{children:"Страница не найдена"}),p.jsx(st,{className:"text",to:"/",children:"В кабинет"})]})}','function ch(){return p.jsx(strictUI.Missing,{})}')
change('path:"/profile",element:p.jsx(StudentSettings,{})','path:"/profile",element:p.jsx(strictUI.Frame,{section:"profile",children:p.jsx(strictUI.Cabinet,{children:p.jsx(StudentSettings,{})})})')
change('p.jsx(Jn,{path:"/profile",','p.jsx(Jn,{path:"/register",element:p.jsx(strictUI.Frame,{section:"register",children:p.jsx(StudentWelcome,{})})}),p.jsx(Jn,{path:"/profile",')
change('p.jsx(Jn,{path:"/register",','p.jsx(Jn,{path:"/account",element:p.jsx(strictUI.Frame,{section:"account",children:p.jsx(accountUI.SignIn,{})})}),p.jsx(Jn,{path:"/privacy",element:p.jsx(strictUI.Frame,{section:"account",children:p.jsx(accountUI.Privacy,{})})}),p.jsx(Jn,{path:"/consent",element:p.jsx(strictUI.Frame,{section:"account",children:p.jsx(accountUI.Consent,{})})}),p.jsx(Jn,{path:"/dev",element:p.jsx(strictUI.Dev,{courses:c})}),p.jsx(Jn,{path:"/level",element:p.jsx(strictUI.Level,{})}),p.jsx(Jn,{path:"/net",element:p.jsx(netUI.Page,{})}),p.jsx(Jn,{path:"/app",element:p.jsx(appUI.Page,{})}),p.jsx(Jn,{path:"/app/:id",element:p.jsx(appUI.Page,{})}),p.jsx(Jn,{path:"/net/:id",element:p.jsx(netUI.Page,{})}),p.jsx(Jn,{path:"/project",element:p.jsx(studioUI.Board,{courses:c,mode:"project"})}),p.jsx(Jn,{path:"/lab",element:p.jsx(strictUI.Frame,{section:"lab",children:p.jsx(courseLab.LabRoute,{})})}),p.jsx(Jn,{path:"/shop",element:p.jsx(shopUI.Page,{})}),p.jsx(Jn,{path:"/review",element:p.jsx(strictUI.Frame,{section:"review",children:p.jsx(reviewUI.Page,{})})}),p.jsx(Jn,{path:"/register",')
if(editionName){
  change('p.jsx(Jn,{path:"/account",','p.jsx(Jn,{path:"/order",element:p.jsx(strictUI.Frame,{section:"profile",children:p.jsx(checkoutUI.Order,{})})}),p.jsx(Jn,{path:"/account",')
  if(free){
    const locked=next=>'p.jsx(strictUI.Frame,{section:"courses",children:p.jsx(checkoutUI.Locked,{next:'+JSON.stringify(next)+'})})'
    change('p.jsx(studioUI.Board,{courses:c,mode:"project"})',locked('/project'))
    change('p.jsx(shopUI.Page,{})',locked('/shop'))
    change('p.jsx(Jn,{path:"/order",','p.jsx(Jn,{path:"/locked",element:'+locked('')+'}),p.jsx(Jn,{path:"/order",')
  }
}
change('Установка Wordpress в виртуальную машину",task:"Узнай имя виртуальной машины перед установкой WordPress.',
  'Куда я подключился?",task:"Определи сервер, пользователя и рабочую папку.')
change('Работа с командной строкой",task:"Покажи полный путь к текущему каталогу.',
  'Папка для сайта",task:"Создай папку для каталога одежды и проверь путь к ней.')
change('Освой командную строку, Bash и настройку сервисов на примерах WordPress, Samba и Asterisk.',
  'Начни с первого входа на сервер. Затем переходи к файлам, Bash и настройке сервисов.')
// Keep the exported router, editor, lessons and account actions intact.
for (const [component,mode] of [['qE','home'],['$E','all'],['VE','chapter']]){
  change('p.jsx('+component+',{courses:c})','p.jsx(studioUI.Board,{courses:c,mode:"'+mode+'"})')
}
change('p.jsx(jv,{text:OE(d)})','p.jsx(studioUI.Brief,{text:OE(d)})')
// Opening a lesson does not move the bookmark. The first answer or command does.
// Many dialogues open on step 1, so only answers count there. Lessons 1 and 2
// have no answers, their steps are accepted commands.
change('case"open":Wn.last=i,Wn.steps[i]=c.step,Wn.choices[i]=c.choices;break;',
  'case"open":if(i>2?(c.choices||"")===(Wn.choices[i]||"")&&c.step===Wn.steps[i]:(c.step||0)===(Wn.steps[i]||0))break;Wn.last=i,Wn.steps[i]=c.step,Wn.choices[i]=c.choices;schoolPath.sync(i);break;')
// The right answer earns the lesson at once. Closing the tab before the last
// button loses nothing, and the finish still greets it as the first time.
change(',l==="complete"&&(u.xp=Wn.history.some(h=>h.id===i)?0:100,u.xp&&Wn.history.push({id:i,time:Date.now()}));break}',
  ';if((l==="complete"||i>2&&(i>4||pilotReady(i)))&&!Wn.history.some(h=>h.id===i))Wn.history.push({id:i,time:Date.now()}),freshCredit.add(i),u.credited=true,schoolPath.sync();if(l==="complete")u.xp=freshCredit.delete(i)?100:0;break}')
change('["settings","complete","open"].includes(i)?["User"]:[]','(l?.credited||["settings","complete","open"].includes(i))?["User"]:[]')
change('J=p.jsxs(st,{className:"back",to:"/courses/"+v.id,children:[p.jsx(ev,{}),v.title]})','J=p.jsx(studioUI.LessonHeader,{id:l})')
addReader(change,file,changeBetween,free?accessible:undefined)
change('className:"between heading",children:[p.jsx("h1",{children:f.title})',
  'className:"between heading",children:[p.jsx(boutiqueStory.Heading,{id:l,title:f.title})')
change('p.jsx(boutiqueStory.Heading,{id:l,title:f.title}),u(l)?','p.jsx(boutiqueStory.Heading,{id:l,title:f.title}),u(l)&&!C?')
const favicon=readFileSync(join(dir,'assets/mark.svg')).toString('base64')
const description=testers&&free
  ? '<meta name="description" content="Без регистрации доступны четыре урока Linux и три по сетям. Вводи команды в браузере и подготовь магазин Амины к открытию.">'
  : ''
change('<title>CyberObarg</title>', '<title>CyberObarg — школа инженеров</title>'+description+
  '<link rel="icon" href="data:image/svg+xml;base64,'+favicon+'"><meta name="theme-color" content="#050b0b">')
change('location.hash||(location.hash="/lesson/1");','')
change('  </head>\n  <body>', `<style>
  body[data-school] {margin:0;background:#050b0b}
  body[data-school] #root, body[data-school] #lesson-banner, body:not([data-school]) #school {display:none!important}
  #lesson-banner a {color:inherit;text-decoration:underline;font-weight:600;padding:5px 12px;display:inline-block}
  ${file('school/first-login.css')}
  ${file('school/recall.css')}
  ${file('school/pilot.css')}
  ${file('school/reader.css')}
  ${file('school/studio.css').replace('STUDIO_IMAGE','data:image/webp;base64,'+photo)}
  ${file('school/student.css')}${editionName?file('school/checkout.css'):''}${testers?file('school/tester-login.css'):''}
  ${personaStyle(file)}
  ${file('school/virtualbox/style.css')}
  ${file('school/review/review.css')}
  ${file('school/review/interview.css')}
  ${file('school/review/lpic.css')}
  ${file('school/story/story.css')}
  ${file('school/shop/shop.css').replace(/SHOP_(FACADE|ITEMS)/g,(_,name)=>
    'data:image/webp;base64,'+readFileSync(join(dir,'assets/daymayr/'+(name==='FACADE'?'facade':'goods')+'.webp')).toString('base64'))}
  ${ascent.styles}
  ${file('school/first-homework.css')}
  ${file('school/strict/desk.css')}
  ${file('school/strict/lesson.css')}
  ${file('school/virtualbox/workspace.css')}
  ${file('school/strict/platform.css').replace('CO_STORE_IMAGE','data:image/webp;base64,'+photo)}
  ${file('school/virtualbox/plan.css').replace(/VM_(HOST|CLIENT)/g,(_,name)=>
    'data:image/webp;base64,'+readFileSync(join(dir,'lab/pilot/desk/'+name.toLowerCase()+'.webp')).toString('base64'))}
  #root{${file('school/strict/header.css')}}
  ${(file('school/trail/theme.css')+file('school/trail/talk.css')+file('school/trail/play.css')+file('school/net/net.css')+file('school/virtualbox/room.css')+file('school/virtualbox/passage.css').replace('PASSAGE_MARK','data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'+brandMark+'</svg>').toString('base64'))+file('school/virtualbox/thing.css')+file('school/cabinet/cabinet.css')+(editionName?file('school/lab-progress.css'):'')+file('school/trail/scene.css').replace(/VM_(HOST|CLIENT)/g,(_,name)=>
    'data:image/webp;base64,'+readFileSync(join(dir,'lab/pilot/desk/'+name.toLowerCase()+'.webp')).toString('base64'))).replace(/TRAIL_SIGN_(CYR|LAT)/g,(_,name)=>'data:font/woff2;base64,'+readFileSync(join(dir,'assets/trail/geologica-'+name.toLowerCase()+'.woff2')).toString('base64'))
    .replace('TRAIL_WALKER','data:image/svg+xml;base64,'+readFileSync(join(dir,'assets/ascent/walker.svg')).toString('base64'))}
</style></head>\n  <body>`)
change('<body><div style="background:#173932;', `<body data-school>
  <script>
    ${file('school/preferences.js')}
    window.studentDisplay=createDisplayPreferences({name:'',hints:true},{
      getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)
    })
    ${file('school/progress.js')}
    window.linuxPath=createLinuxPath(${JSON.stringify(chapters)},${JSON.stringify(minutes)},{
      getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)
    },${JSON.stringify(Object.fromEntries(vmLessons.map(l=>[l.id,Object.keys(l.checks).length])))},${JSON.stringify(topicIds)},${JSON.stringify(talk)},${JSON.stringify(developer.flatMap(p=>p.ids))}${testers?','+JSON.stringify({free,net:netLessons.map(l=>l.id)}):free?',undefined,true':''})
  </script>
  <div id="school"><template shadowrootmode="open"><style>${styles}</style>${landing}</template></div>
  <div id="lesson-banner" role="navigation" aria-label="Школа инженеров" style="background:#173932;`)
change('>Просмотр · без списаний и отправки сообщений · изменения до перезагрузки', '><span id="local-profile" hidden></span><span id="path-storage" hidden>Хранилище недоступно. Прогресс сохранится до перезагрузки.</span>')
change('    <div id="root"></div>', `    <div id="root"></div>
  <script>(()=>{${logic}})()</script>`)
// Keep the notices in the offline file and in every matching course module.
// All three families currently share exactly the same license body.
const notices=['ascent/cormorant-LICENSE','ascent/golos-text-LICENSE','trail/geologica-OFL.txt'].map(path=>file('assets/'+path))
const licenses=new Set(notices.map(note=>note.slice(note.indexOf('SIL OPEN FONT LICENSE Version 1.1')).trimEnd()))
const fonts=[...notices.map(note=>note.split('\n')[0]),'',...licenses].join('\n')
if(notices.some(note=>!note.startsWith('Copyright ')||!note.includes('SIL OPEN FONT LICENSE Version 1.1'))||
  /<\/script|\*\//i.test(fonts))throw Error('Check font notices')
const moduleTag='<script type="module" crossorigin>'
change(moduleTag,moduleTag+'\n/*!\n'+fonts+'\n*/\n')
// The site and Lab can show different lessons even with the same app version.
const edition=createHash('sha256').update(html).digest('hex').slice(0,10)
if(!editionName)change('COURSE_EDITION',edition)
const meta=testers?'<meta name="course-pilot" content="invite">':
  '<meta name="course-offer" content="'+trialTag+'">'+(rehearsal?'<meta name="course-rehearsal" content="separate">':'')
change('<meta charset="UTF-8" />','<meta charset="UTF-8" /><meta name="course-edition" content="'+edition+'">'+(editionName?'<meta name="course-access" content="'+editionName+'">'+meta:''))
writeFileSync(output, html)
console.log('Built index.html')
// The Lab shows the same character while its server sleeps and starts.
if(!trial){
  writeFileSync(join(dir,'lab/pilot/desk/persona.js'),personaScript(file))
  writeFileSync(join(dir,'lab/pilot/desk/persona.css'),personaStyle(file))
}
console.log('Built web/index.html ·',buildWeb(html,dir,out,courseWorkshops,free?[...accessible]:undefined),'assets')
// What curl gets from cyberobarg.ru/install. The archives themselves are not in Git.
if(!editionName)writeFileSync(join(out,'web/install'),installer(file('lab/install.sh'),JSON.parse(file('lab/release.json'))))
// The same release in a form the installed Lab reads to learn about a new version.
if(!editionName)writeFileSync(join(out,'web/latest.json'),JSON.stringify(JSON.parse(file('lab/release.json')))+'\n')
