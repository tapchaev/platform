// Bundle optional course views separately. A direct lesson still initializes
// the account, permission checks, receipts, backups and the original router.
import {readFileSync} from 'node:fs'
import {lessons as networks} from './net/lessons.mjs'
import {networkIndex} from './net/web.mjs'
import {lessons as apps} from './app/lessons.mjs'
import {assessmentGate} from './web-assessment.mjs'

const encoded=data=>JSON.stringify(data).replaceAll('<','\\u003c')
const titles=list=>encoded(list.map(({id,title,minutes})=>({id,title,minutes})))
function styles(rules,cssRules){
  // Only delay exact rules from other screens. Original positions matter for
  // overrides, including media queries. Rebuild the same sheet on first use.
  const optional=new Set([
    'first-login','recall','pilot','reader','student','checkout','tester-login',
    'virtualbox/style','review/review','review/interview','review/lpic',
    'story/story','shop/shop','first-homework','strict/platform','virtualbox/workspace','virtualbox/plan',
    'net/net','virtualbox/room','virtualbox/passage','virtualbox/thing','cabinet/cabinet','lab-progress','trail/scene'
  ].flatMap(name=>cssRules(readFileSync(new URL('./'+name+'.css',import.meta.url),'utf8'))))
  // Some authoring files also style the first lesson's headings, notice
  // and account dialog. Keep complete nested rules for these selectors.
  const immediate=/#root\s*\{|\.ed-links\b|\.nt-before\b|\.sp-(?:far|more|rail)|\.sc-(?:head|play|reference)|\.carry\b|\.ac-(?:announcement|ask|state)|\.ob-(?:bank|account)/
  // The reader, catalogue and other courses also have styles in shared
  // files. Only defer a mixed rule when *all* its selectors are scoped.
  const other=/^(?:#root\s+)?(?:main\.wrap:has\()?(\.(?:studyDesk|ed-home|tr-head|tr-man|nx|cb|fl|co|lp|ridge)\b)/
  const chunks=[''],extra=[]
  for(const rule of rules){
    const scoped=rule.slice(0,rule.indexOf('{')).split(',').every(s=>other.test(s.trim()))
    const late=(optional.has(rule)||scoped)&&!immediate.test(rule)
    if(late===!!(chunks.length%2))chunks.push('')
    chunks[chunks.length-1]+=rule+'\n'
  }
  for(let i=1;i<chunks.length;i+=2){extra.push(chunks[i]);chunks[i]=''}
  return {chunks,extra}
}

export function splitViews(js,asset,free,rules,cssRules,workshopFiles){
  const sections=[]
  const marker=needle=>{
    const i=js.indexOf(needle)
    if(i<0||js.lastIndexOf(needle)!==i)throw Error('Missing or repeated course view marker '+needle.slice(0,55))
    return i
  }
  function change(from,to){
    const at=marker(from)
    js=js.slice(0,at)+to+js.slice(at+from.length)
  }
  function part(start,end,put=''){
    const a=marker(start),b=marker(end)
    if(a>=b)throw Error('Unexpected order for '+start)
    const source=js.slice(a,b)
    js=js.slice(0,a)+put+js.slice(b)
    return source
  }
  const {chunks,extra}=styles(rules,cssRules)
  const payments=js.includes('const paymentNames=')
  if(!free){
    // The full edition loads the file exercise just like other chapters.
    // Keep the shared shell and Tab completion with the introductory course.
    const names='playState,playMissing,playAdvice,playEnter,playLost,PlayShop,playWhy,playOther,playFileHint'
    const data=part('const playLessons=','function playShell(state,line){',
      'const playLessons={}\nlet '+names+'\n'+
      'function filesChapter(load){\n'+
      '  const files=load(P,PlayWindow,playShell,playRescue)\n'+
      '  ;({'+names+'}=files)\n  return Object.assign(playLessons,files.playLessons)\n}\n')
    const ids=Object.keys(JSON.parse(data.slice('const playLessons='.length)))
    if(ids.join()!=='3,4'||ids.some(id=>workshopFiles[id]))throw Error('Unexpected file chapter')
    const module='export function files(P,PlayWindow,playShell,playRescue){\n'+data+
      part('function playState(lesson,n){','function playRescue(step,state,')+
      part('function playMissing(step,state,','function playComplete(state,line){')+
      part('const playEnter=','function workEnter(lesson,n,state){')+
      part('function playLost(page,files,n){','const playBook={key:')+
      part('const playWhy=[','function PlayLesson({id,title,')+
      'return {playLessons,'+names+'}\n}\n'
    const path='./'+asset('lesson-3','js',module).slice('assets/'.length)
    for(const id of ids)workshopFiles[id]=path
    change('Object.assign(workshopLessons,mod.default())',
      'Object.assign(workshopLessons,mod.files?filesChapter(mod.files):mod.default())')
  }
  // HTTP editions use courseLab.Practice. The old stand-alone homework
  // editor and downloadable mail exercise have no callers on these routes.
  if(/\bstudioUI\.(Lab|Practice|Preparation|Archive)\b/.test(js))throw Error('Studio practice is now referenced')
  part('  function Lab(){','  function Pace({done}){')
  part('  function HomeworkIntro({work}){','  function LessonHeader({id}){')
  part('  function CatalogPreview(){','  return {Far,Next,OnServer,Done,Ticket,')
  change('Pace,Lab,Practice,Preparation,Archive,LessonHeader','Pace,LessonHeader')
  // The original reader remains available to exports without a guided
  // simulator. Keep the desk's response store with Studio's transcript.
  sections.push(part('const readerStages=','const deskAnswers='))
  sections.push(part('const wideScreen=','function createChapter('))
  sections.push(part('function createRecallUI(','const recallTasks={}'))
  sections.push(part('const recallUI=createRecallUI(','const draftKey='))
  sections.push(part('function UE({courses:o}){','function FE(){'))
  change('AssessedReader=assessed(UE)','AssessedReader=assessed(props=>p.jsx(LateReader,props))')
  // Door and the automatic return to the lesson must mount immediately.
  // Profile management and legal screens are only rendered by FullPages.
  const accountDeps='React,account,owner,h,on,div,demoMode,registration,tester,openLesson,continuation,returnTo,returnKey,use,limitedText'
  const pages=part('  function Export(){','  return {on,checkout:!!owner.checkout,')
  sections.push('function accountPages({'+accountDeps+'}){\n'+pages+
    '  return {Settings,SignIn,Privacy,Consent}\n}')
  change('Door,Identity,Saved,Status,Settings,SignIn,Privacy,Consent,use}',
    'Door,Identity,Saved,Status,use,complete:fill=>fill({'+accountDeps+'})}')
  sections.push(part('function createBoutiqueStory(','const reviewCards='))
  if(payments){
    sections.push(part('const paymentNames=','function courseIntent('))
    sections.push(part('function PastExample(','function createCheckout('))
  }else{
    sections.push(part('function TesterLogin(','function createAccountUI('))
    sections.push(part('function LabProgress(','function createTesterAccess('))
  }
  sections.push(part(free?'function createQuiz(':'const reviewUI=','const ascentUI='))
  sections.push(part('function createCatalog(','function walkthroughDone('))
  sections.push(part('function createFinish(','function createLabNews('))
  // The legacy network simulator belongs to the landing page. Bind when
  // its template exists, even if the course module has never been opened.
  const focus=free?'':part('function retainNetworkCheck(event){','const netLessons=')
  // Keep the original chapter links and the read-only progress index with
  // Linux. Visiting the first lesson must not require the other courses.
  const helpers=part('  const h=React.createElement,scenes=createNetScenes(React),','  const text=(className,value)=>value.split(',
    '  const scenes=createNetScenes(React)\n'+
    '  const {h,titled,div,rich,before,shortLink,linuxLink,allNet,tipFor,Before}=networkLinks(React,lessons,place,book,course)\n')
  const links='function networkLinks(React,lessons,place,book,course){\n'+
    helpers.replace('scenes=createNetScenes(React),','')+
    part('  const before={','  function finishLinks(lesson,next){')+
    part('  function Before({chapter}){','  return {Page,Before,learned:')+
    '  return {h,titled,div,rich,before,shortLink,linuxLink,allNet,tipFor,Before}\n}\n'
  const network=part(free?'const {netLessons,labStart,':'function createNetScenes(','const strictUI=',
    'const netLessons='+titles(networks)+',appLessons='+titles(apps)+'\n')
  sections.push(network)
  change('id===c.ids[0]&&h(netUI.Before,{chapter:c.id})','id===c.ids[0]&&h(LinuxSuggestion,{chapter:c.id})')

  // Storage needs the same check names and totals as before for validation.
  // Never send exercises from a different edition in the second bundle.
  const lab=marker('const labCards=')
  const full=js.slice(lab,js.indexOf('\n',lab))
  const cards=JSON.parse(full.slice('const labCards='.length))
  const core=cards.map(({lesson,checks})=>({lesson,checks:Object.fromEntries(Object.keys(checks).map(k=>[k,true]))}))
  change(full,'const labCards='+encoded(core))
  const work=marker('const courseLab=createCourseLab(P,schoolPath,')+'const courseLab=createCourseLab(P,schoolPath,'.length
  const source=js.slice(work,marker(',labCards)\ncourseLab.preview='))
  const tasks=JSON.parse(source)
  change('const courseLab=createCourseLab(P,schoolPath,'+source+',labCards)',
    'const workIndex='+encoded(tasks.map(({id,no,kind,count})=>({id,no,kind,count})))+
    '\nconst courseLab=createCourseLab(P,schoolPath,workIndex,labCards)')
  // Keep the training mounted while the assignment is open. Its hidden
  // finish or assessment must not compete with the assignment for retry.
  change('h(React.Fragment,null,children,practiceMode(params)&&h(\'section\'',
    "h(React.Fragment,null,h(inactiveLesson.Provider,{value:practiceMode(params)},children),practiceMode(params)&&h('section'")
  change("h(Practice,{id})))","h(LatePractice,{View:Practice,id})))")

  const setup=part('  const catalog=createCatalog(','  // Networks are the second course.')
  change('  return {Home,Level,Missing,Cabinet,Row,Tempo,Courses,Top,LessonLinks,title,goal,Frame,icon,plural,scene,Thought,Finish,...catalog}',
    '  function complete(){\n'+setup+'    return {Cabinet,Row,Finish,...catalog}\n  }\n'+
    '  return {Home,Level,Missing,Tempo,Courses,Top,LessonLinks,title,goal,Frame,icon,plural,scene,Thought,complete}')
  const checks=part('reviewUI.Page=assessed(reviewUI.Page)','introChapter.Page=assessed(introChapter.Page)')
  change('h(strictUI.Finish,{id,repeated:again,again:back,againLabel})','h(LateFinish,{id,repeated:again,again:back,againLabel})')
  const routes=part('p.jsxs(s_,{children:[p.jsx(Jn,{path:"/"',':i?p.jsx("p",{children:"Загрузка курсов…"})','coursePages(c,d)')
  const lessonAt=routes.indexOf('p.jsx(Jn,{path:"/lesson/:id"')
  const simple=routes.slice(lessonAt,routes.indexOf(',p.jsx(Jn,{path:',lessonAt))
  if(!simple.endsWith('})')||!simple.includes('LinuxRoute'))throw Error('Missing Linux route')
  const reader='networkLinks,LessonHelp,sourceBlocks,deskAnswers,sameCommand,commandHint,Cv,draftKey,vE,gE,yE,LE,j0,Kl,wa,wE,hE,yv,Q1,readPracticeDraft,ch,oi,recallTasks,downloadProgress,'
  const args=reader+'PlayWindow,schoolPath,studioUI,strictUI,PlayTerminal,BE,viewSettings,PlayCommand,P,ri,Wn,p,courseTitles,topicMap,yn,checkoutUI,reviewBook,courseLab,pendingWorkLabel,lessonStarted,courseNavigation,lessonAliases,ox,lessonCall,Ea,e0,recallFirst,walkthroughDone,accountUI,PlayFace,$x,siteStore'+(free?'':',lpicPractice')
  const outputs='UE,accountPages,reviewUI,shopUI,createCatalog,createFinish,createCabinet,netUI,appUI'+
    (payments?',orderRequest,mountOrder,startPayment':'')
  const views=asset('views','js','export const styles='+encoded(extra)+'\nexport '+full+
    '\nexport const practiceTasks='+encoded(tasks)+'\nexport default function createViews({'+args+'}){\n'+
    sections.join('\n')+'\nreturn {'+outputs+'}\n}\n')
  const path='./'+views.slice('assets/'.length)
  const screen=`
let `+outputs+`
`+links+`
const LinuxSuggestion=networkLinks(P,netLessons,id=>netLessons.findIndex(l=>l.id===id)+1,
  (`+networkIndex+`)(netLessons,siteStore,'cyborg.linux.net.v1'),{key:'net',root:'#/net',list:'#/net'}).Before
const later=(`+assessmentGate+`)(P,
  n=>import('`+path+`'+(n?'?retry='+n:document.getElementById('course-views')?.dataset.left?'?retry=visit':'')),module=>{
    ;({`+outputs+`}=module.default({`+args+`}))
    module.labCards.forEach((card,i)=>Object.assign(labCards[i],card))
    module.practiceTasks.forEach((task,i)=>Object.assign(workIndex[i],task))
    Object.assign(accountUI,accountUI.complete(accountPages))
    Object.assign(strictUI,strictUI.complete())
    `+checks+`
    module.styles.forEach((css,i)=>courseStyle[2*i+1]=css)
    activeStyle.textContent=courseStyle.join('')
  },document,({d,failed})=>d==='/profile'&&(failed||/[?&]leave=1(?:&|$)/.test(location.hash))?
    p.jsx(accountUI.Status,{}):null,inactiveLesson)
const LateReader=later(props=>p.jsx(UE,props))
const LateFinish=later(props=>p.jsx(strictUI.Finish,props))
const LatePractice=later(({View,id})=>p.jsx(View,{id}))
const FullPages=later(({c,d})=>`+routes+`)
function coursePages(c,d){
  // The study router stays mounted when the landing page owns the hash.
  if(!location.hash.startsWith('#/'))return null
  const id=Number(d.match(/^\\/lesson\\/([1-9]\\d?)$/)?.[1])
  if(d==='/profile')return p.jsx(accountUI.ProfileScope,{children:p.jsx(FullPages,{c,d})})
  return id>2&&lessonFiles[id]?p.jsx(s_,{children:`+simple+`}):p.jsx(FullPages,{c,d})
}
`
  change('function LinuxRoute({courses}){',screen+'\nfunction LinuxRoute({courses}){')
  js='const courseStyle='+encoded(chunks)+',activeStyle=document.createElement("style")\n'+
    'activeStyle.textContent=courseStyle.join("")\ndocument.getElementById("course-tokens").after(activeStyle);\n'+js
  const preload=`
  if(location.hash.startsWith('#/')&&!/^#\\/lesson\\/(?:[3-9]|[1-4]\\d)(?:\\?|$)/.test(location.hash)){
    const preload=document.createElement('link')
    preload.rel='modulepreload'
    // A student can leave even before React has subscribed. Avoid a
    // failed preload from that visit, but reuse successful transfers.
    preload.id='course-views'
    const leave=()=>preload.dataset.left='1'
    window.addEventListener('hashchange',leave,{once:true})
    preload.onload=()=>window.removeEventListener('hashchange',leave)
    preload.href='`+views+`'
    document.head.appendChild(preload)
  }`
  return {js,preload,focus}
}
