// Serialized with the course. All exercises use the same validated module.
// Warm the check after a learner starts typing. Ignore an early failure here,
// so the actual screen can request a fresh copy without losing the lesson.
export function assessmentGate(React,load,install,doc=document,emergency,inactiveLesson){
  let pending,ready=false,attempt=0,subscribers=0
  const h=React.createElement
  function request(){
    if(pending)return pending
    const n=attempt++
    const work=load(n).catch(error=>{
      // WebKit can keep a failed modulepreload across location.reload().
      // Only a failed first import *after* a reload gets a fresh URL.
      if(n||pending!==work||doc.defaultView?.performance?.getEntriesByType?.('navigation')[0]?.type!=='reload')throw error
      return load(Date.now())
    }).then(data=>{
      if(pending!==work)throw Error('Expired assessment request')
      if(!ready){install(data);ready=true}
    })
    return pending=work
  }
  doc.addEventListener('input',function warm(event){
    // The catalogue can wait for the self-check. A first command only
    // prepares the assessment, even if a large section would load slowly.
    if(!event.target.matches?.(emergency?'#sc-check':'#sc-in,.sc-config input'))return
    doc.removeEventListener('input',warm)
    if(ready||pending)return
    const early=request()
    early.catch(()=>{if(pending===early)pending=null})
  })
  return View=>function Assessment(props){
    // A warm request can finish between render and the effect. Subscribe if
    // this render showed the loading state, even to an already settled promise.
    const available=ready
    const inactive=inactiveLesson&&React.useContext(inactiveLesson)
    const [failed,set]=React.useState(false),[retry,again]=React.useReducer(n=>n+1,0)
    React.useEffect(()=>{
      if(available||inactive)return
      if(failed)set(false)
      let live=true
      const work=request()
      subscribers++
      const stop=()=>{
        // A failed shared import must not outlive the route that started it.
        if(pending===work)pending=null
        if(!live)return
        live=false
        set(true)
      }
      const timer=setTimeout(stop,30000)
      work.then(()=>{if(live)again()},stop).finally(()=>clearTimeout(timer))
      return ()=>{
        live=false
        clearTimeout(timer)
        // A quick return must not reuse the abandoned import while it is
        // still in flight. Sibling views may still need the same response.
        subscribers--
        if(!subscribers&&!ready&&pending===work)pending=null
      }
    },[retry,available,props.d,inactive])
    if(available)return h(View,props)
    if(inactive)return null
    const ref=el=>{if(el&&retry&&doc.activeElement===doc.body)el.focus()}
    return h('section',{className:'sp web-opening'},
      h('p',{role:'status','aria-busy':!failed},emergency?(failed?'Не получилось открыть раздел.':'Открываю раздел…'):(failed?'Не получилось загрузить задания.':'Открываю задания…')),
      emergency&&h(emergency,{...props,failed}),
      failed&&h('button',{ref,className:'sp-cta',onClick:retry?()=>location.reload():()=>{set(false);again()}},retry?'Обновить курс':'Попробовать ещё раз'),
      props.d==='/courses'?h('a',{href:'#map',className:'sp-text'},'К дереву курсов →'):
        h('a',{href:'#/courses',className:'sp-text'},'Все главы →'))
  }
}

export function splitAssessment(js,asset,free){
  function at(marker){
    const i=js.indexOf(marker)
    if(i<0||js.lastIndexOf(marker)!==i)throw Error('Missing or repeated assessment marker '+marker)
    return i
  }
  function change(from,to){
    const i=at(from)
    js=js.slice(0,i)+to+js.slice(i+from.length)
  }
  function literal(name){
    const i=at('const '+name+'=')
    return js.slice(i,js.indexOf('\n',i))
  }
  const start=at('const recallTasks='),end=at('const freshCredit=')
  if(start>=end)throw Error('Unexpected assessment order')
  const recall=js.slice(start,end)
  const cards=literal('reviewCards'),bank=free?'':literal('lpicBank')
  // The first half is also a checkpoint. Preserve every task key, the
  // initial directory branch in 3 and the schedule choices in 10 before
  // the check. Install the original tasks into the captured objects later.
  const prefix='const recallFirst=(()=>{\n  const tasks='
  const first=js.slice(at(prefix)+prefix.length,at(",done=new Set(),key='cyborg.recall.first'"))
  const questions=Object.entries(JSON.parse(first))
  const initial=Object.fromEntries(questions.map(([id,task])=>[id,['3','10'].includes(id)?task:{}]))
  change(first,JSON.stringify(initial).replaceAll('<','\\u003c'))
  const methods='terminalReply,checkRecall,practiceResponse,matchesPractice'
  const path=asset('assessment','js','export const firstTasks='+first+'\n'+recall+'\n'+cards+'\n'+bank+
    '\nexport {recallTasks,recallChecker,'+methods+',reviewCards'+(free?'':',lpicBank')+'}\n')
  // Keep the references captured by the views and the local progress readers.
  // The first task stores which half a learner reached before opening any check.
  change(recall,`const recallTasks={}
let ${methods},createAnswerCheck
function recallChecker(tasks){
  let run
  return (...args)=>(run??=createAnswerCheck(tasks))(...args)
}
`)
  change(cards,'const reviewCards=[]')
  if(bank){
    const [{lesson}]=JSON.parse(bank.slice('const lpicBank='.length))
    change(bank,'const lpicBank=[]')
    change('lpicBank[0].lesson',String(lesson))
  }
  const ready=`const inactiveLesson=P.createContext(false)
const assessed=(${assessmentGate})(P,
    n=>import('./${path.slice(7)}'+(n?'?retry='+n:'')),data=>{
      ;({${methods},recallChecker:createAnswerCheck}=data)
      Object.assign(recallTasks,data.recallTasks)
      for(const [id,task] of Object.entries(data.firstTasks))Object.assign(recallFirst.tasks[id],task)
      reviewCards.push(...data.reviewCards)
      ${bank?'lpicBank.push(...data.lpicBank)':''}
    },document,null,inactiveLesson)
const AssessedWork=assessed(WorkCheck),AssessedReader=assessed(UE)
reviewUI.Page=assessed(reviewUI.Page)
reviewUI.AtFinish=assessed(reviewUI.AtFinish)
${bank?'reviewUI.GraduateEntry=assessed(reviewUI.GraduateEntry)':''}
strictUI.Cabinet.Progress=assessed(strictUI.Cabinet.Progress)
strictUI.Finish=assessed(strictUI.Finish)
introChapter.Page=assessed(introChapter.Page)
`
  change('h(WorkCheck,','h(AssessedWork,')
  change('p.jsx(UE,{courses},id)','p.jsx(AssessedReader,{courses},id)')
  change('function LinuxRoute({courses}){',ready+'\nfunction LinuxRoute({courses}){')
  const preload=`
  if(/^#\\/(?:profile|review|lesson\\/[12])(?:\\?|$)/.test(location.hash)){
    const preload=document.createElement('link')
    preload.rel='modulepreload'
    preload.href='${path}'
    document.head.appendChild(preload)
  }`
  return {js,preload}
}
