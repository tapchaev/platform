// The full HTTP preview keeps the course index and the suggestions next
// to Linux lessons. Only an actual network or app screen needs the models.
import {lessons as networks} from './lessons.mjs'
import {lessons as apps} from '../app/lessons.mjs'

// A read-only view of the same keys as createNetBook. Never repair records
// from this view. Only the complete module may write progress and drafts.
export function networkIndex(lessons,store,key){
  const ids=lessons.map(l=>l.id)
  function read(){
    let data
    try{data=JSON.parse(store.getItem(key))}catch{}
    const done={}
    for(const id of ids){
      const time=data?.done?.[id]
      if(!Array.isArray(data?.done)&&Number.isSafeInteger(time)&&time>0&&time<864e13)done[id]=time
    }
    return {done,last:ids.includes(data?.last)?data.last:0}
  }
  function next(b=read()){
    const from=b.last?ids.slice(ids.indexOf(b.last)):ids
    return from.find(id=>!b.done[id]&&id!==ids.at(-1))??ids.find(id=>!b.done[id])??0
  }
  return {key,read,next,total:ids.length,count:()=>Object.keys(read().done).length}
}

function additionalCourses(React,store,createNetUI,networkIndex,catalogue,load,build){
  const first=window.firstNetwork
  delete window.firstNetwork
  // A direct link normally finishes the smaller request before React starts.
  // Mount the real screen immediately to keep its heading and keyboard focus.
  if(first?.data){
    const value=build(first.data)
    return {netUI:value.net,appUI:value.app}
  }
  const h=React.createElement
  let pending,ready,attempt=0
  function request(){
    // A speculative import belongs to the original visit only. The learner
    // may have left the page before React mounted a single network screen.
    if(!attempt&&first?.abandoned)attempt++
    const n=attempt++
    return !n&&first?first.request:load(n)
  }
  function page(area,part){
    return function Section(props){
      const [retry,again]=React.useReducer(n=>n+1,0)
      const [result,set]=React.useState(()=>ready)
      React.useEffect(()=>{
        if(ready){set(ready);return}
        let live=true
        const work=pending??=request().then(data=>{
          if(pending!==work)throw Error('Expired network request')
          return build(data)
        })
        const failed=()=>{
          // A route that left before rejection must not poison the next visit.
          if(pending===work)pending=null
          if(!live)return
          live=false
          set(false)
        }
        const timer=setTimeout(failed,30000)
        work.then(value=>{
          if(!live)return
          ready=value
          set(value)
        },failed).finally(()=>clearTimeout(timer))
        return ()=>{live=false;clearTimeout(timer)}
      },[retry])
      if(result)return h(result[area][part],props)
      const failed=result===false
      const waiting=area==='net'?'Открываю сети…':'Открываю занятия по приложению…'
      const problem=retry?'Занятия не загрузились. Проверь соединение и обнови курс.':'Не получилось загрузить занятия.'
      const resume=retry?()=>location.reload():()=>{set(null);again()}
      return h('section',{className:'sp web-opening','aria-busy':!failed},
        h('p',{role:'status'},failed?problem:waiting),
        failed&&h('button',{className:'sp-cta',onClick:resume},retry?'Обновить курс':'Попробовать ещё раз'),
        h('a',{href:'#/courses',className:'sp-text'},'Все главы →'))
    }
  }
  function index(key,lessons){
    const place=id=>lessons.findIndex(l=>l.id===id)+1
    const book=networkIndex(lessons,store,'cyborg.linux.'+key+'.v1')
    const ui=createNetUI(React,{lessons,place},{},book,{key,root:'#/'+key,list:'#/'+key})
    return {...ui,Page:page(key,'Page'),Rows:page(key,'Rows')}
  }
  return {netUI:index('net',catalogue.net),appUI:index('app',catalogue.app)}
}

const summary=lessons=>lessons.map(({id,title,minutes})=>({id,title,minutes}))
export function splitNetworks(js,asset){
  function marker(text){
    const at=js.indexOf(text)
    if(at<0||at!==js.lastIndexOf(text))throw Error('Missing or repeated route marker '+text)
    return at
  }
  const start=marker('const {netLessons,labStart,labStop,shopSetup,shopRoads,place,')
  const views=marker('function createNetScenes(')
  const init=marker('const netUI=createNetUI(P,')
  const end=marker('const strictUI=createStrictUI(P,')
  if(!(start<views&&views<init&&init<end))throw Error('Network module order changed')
  const names='netLessons,labStart,labStop,shopSetup,shopRoads,place,run,begin,advance,seat,explain,explainer,layers,createNetBook,appLessons,appWords'
  const network=asset('network','js',js.slice(start,views)+'\nexport {'+names+',netTraining}\n')
  // Course code is already inside assets/. Direct preloads start in the HTML.
  const path='./'+network.slice('assets/'.length)
  const module=`
const netLessons=${JSON.stringify(summary(networks))}
const appLessons=${JSON.stringify(summary(apps))}
let netTraining
const {netUI,appUI}=(${additionalCourses})(P,siteStore,createNetUI,${networkIndex},{net:netLessons,app:appLessons},
  attempt=>import('${path}'+(attempt?'?retry='+attempt:'')),
  ({${names},netTraining:engine})=>{
    netTraining=engine
    ${js.slice(init,end)}
    return {net:netUI,app:appUI}
  })
`
  const preload=`
  ;(()=>{
    function prepare(){
      if(!location.hash.startsWith('#/'))return
      window.removeEventListener('hashchange',prepare)
      if(!/^#\\/(?:net|app|dev)(?:\\/|\\?|$)/.test(location.hash))return
      const first=window.firstNetwork={request:import('./${network}')}
      window.addEventListener('hashchange',()=>{first.abandoned=true},{once:true})
      first.request.then(data=>{first.data=data},()=>{})
    }
    window.addEventListener('hashchange',prepare)
    prepare()
  })()`
  return {js:js.slice(0,start)+js.slice(views,init)+module+js.slice(end),preload}
}
