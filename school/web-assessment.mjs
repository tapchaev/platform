// Serialized with the course. All exercises use the same validated module.
// Warm the check after a learner starts typing. Ignore an early failure here,
// so the actual screen can request a fresh copy without losing the lesson.
export function assessmentGate(React,load,install,doc=document){
  let pending,ready=false,attempt=0
  const h=React.createElement
  function request(){
    if(pending)return pending
    const work=load(attempt++).then(data=>{
      if(pending!==work)throw Error('Expired assessment request')
      if(!ready){install(data);ready=true}
    })
    return pending=work
  }
  doc.addEventListener('input',function warm(event){
    if(!event.target.matches?.('#sc-in,.sc-config input'))return
    doc.removeEventListener('input',warm)
    if(ready||pending)return
    const early=request()
    early.catch(()=>{if(pending===early)pending=null})
  })
  return View=>function Assessment(props){
    // A warm request can finish between render and the effect. Subscribe if
    // this render showed the loading state, even to an already settled promise.
    const available=ready
    const [failed,set]=React.useState(false),[retry,again]=React.useReducer(n=>n+1,0)
    React.useEffect(()=>{
      if(available)return
      let live=true
      const work=request()
      const stop=()=>{
        // A failed shared import must not outlive the route that started it.
        if(pending===work)pending=null
        if(!live)return
        live=false
        set(true)
      }
      const timer=setTimeout(stop,30000)
      work.then(()=>{if(live)again()},stop).finally(()=>clearTimeout(timer))
      return ()=>{live=false;clearTimeout(timer)}
    },[retry,available])
    if(available)return h(View,props)
    return h('section',{className:'sp web-opening','aria-busy':!failed},
      h('p',{role:'status'},failed?'Не получилось загрузить задания.':'Открываю задания…'),
      failed&&h('button',{className:'sp-cta',onClick:retry?()=>location.reload():()=>{set(false);again()}},retry?'Обновить курс':'Попробовать ещё раз'),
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
  const methods='terminalReply,checkRecall,practiceResponse,matchesPractice'
  const path=asset('assessment','js',recall+'\n'+cards+'\n'+bank+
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
  const ready=`const assessed=(${assessmentGate})(P,
    n=>import('./${path.slice(7)}'+(n?'?retry='+n:'')),data=>{
      ;({${methods},recallChecker:createAnswerCheck}=data)
      Object.assign(recallTasks,data.recallTasks)
      reviewCards.push(...data.reviewCards)
      ${bank?'lpicBank.push(...data.lpicBank)':''}
    })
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
