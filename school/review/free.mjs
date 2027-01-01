// Local public edition. The full interview and exam never enter this bundle.
import {cards as linux} from './cards.mjs'
import {netCards} from '../net/cards.mjs'

const lessons=[1,2,3,4,'net-1','net-2','net-3']
function adapt(source,changes){
  for(const [from,to,before] of changes){
    if(source.split(from).length!==2)throw Error('Missing unique review marker: '+from)
    if(!before){source=source.replace(from,()=>to);continue}
    const start=source.indexOf(from),end=source.indexOf(before,start+from.length)
    if(end<0||source.indexOf(before,end+before.length)>=0)throw Error('Missing unique review boundary: '+before)
    source=source.slice(0,start)+to+source.slice(end)
  }
  return source
}
export function freeReview(file){
  const cards=[...linux,...netCards].filter(c=>lessons.includes(c.lesson))
  if(lessons.some(id=>!cards.some(c=>c.lesson===id)))throw Error('Missing public review lesson')
  const source=file('school/review/quiz.js')+'\nconst reviewUI=('+createFreeReviewUI.toString()+')(P,schoolPath,topicMap,reviewBook,'+JSON.stringify(lessons)+')\n'
  const cabinet=adapt(file('school/cabinet/ui.js'),[
    ['const list=[],app=path.appAfter()',`const list=[],free=chapters[0].ids,done=path.completedLessons(),after=next
    if(!free.includes(next)||done.has(next))next=free.find(id=>!done.has(id))
    if(!next){
      const net=[1,2,3].find(id=>!netUI.passed(id))
      if(net)list.push(['#/net/'+net,'Сети · Урок '+net+' из 3','Продолжить бесплатный модуль'])
      else list.push(['#/order'+(after?'?next=/lesson/'+after:''),'Условия полного курса','Все семь бесплатных уроков пройдены'])
    }else `,'if(next){\n      const begun=lessonStarted(next,choices)'],
    ['Собеседование с Асланом','Повторение'],
    ['После первого урока здесь появится собеседование с Асланом.','После первого урока здесь появятся вопросы для повторения.'],
    ['if(exam)list.push(', '', 'return h(\'section\',{className:\'cb-steps\''],
    ['const whole=courseLab.preview||done.size>started||netUI.count()>nets||appUI.count()>0||started+nets===free.length+3',
      'const prior=done.size>started||netUI.count()>nets'],
    ['const id of whole?order:free','const id of free'],
    ['const rows=whole?', 'const rows=', "[['Уроки',started+nets,free.length+3"],
    ["whole?'Весь курс':'Бесплатный модуль'","'Бесплатный модуль'"],
    ["whole&&h('p',null,'В программе 67 занятий.",'', "h('ul',{className:'cb-two'}"],
    ["!whole&&h('p',null,'4 урока Linux и 3 урока по сетям')",
      "h('p',null,'4 урока Linux и 3 урока по сетям'),prior&&h('p',null,'Прогресс полного курса сохранён. Здесь показаны только результаты бесплатного модуля.')"],
    // A profile may have finished paid chapters. No available questions
    // must not be interpreted as proof of mastery on the topic map.
    ['topicMap.read(done,next,plan)','reviewUI.visibleTopics(topicMap.read(done,next,plan))'],
    ["t.is==='passed'&&h('p',null,range+'. Вопросов без ответа: '+t.fresh.length+' из '+t.cards.length+'.')",
      "t.is==='passed'&&h('p',null,range+'. '+(!t.cards.length?'Вопросы по теме входят в полный курс.':t.fresh.length?'Осталось ответить на '+amount(t.fresh.length)+' из '+t.cards.length+'.':'На все доступные вопросы есть верный ответ.'))"],
    ["rest&&div('cb-rest'","rest?.id===1&&div('cb-rest'"]
  ])
  const catalog=adapt(file('school/strict/catalog.js'),[
    ['Собеседование с Асланом','Повторение'],
    ['подготовка собеседование собес интервью вопросы карточки повторение работа','вопросы карточки повторение'],
    ['l.command,ox[l.id].project',"l.command||'',ox[l.id]?.project||''"]
  ])
  return {cards,source,cabinet,catalog}
}

// Only the short quiz and the per-question scheduler are shared with the full course.
function createFreeReviewUI(React,path,topicMap,book,lessons){
  const h=React.createElement,{Round,Again,rich}=createQuiz(React)
  const link=(href,text,className='tr-go')=>h('a',{href,className},text)
  const actions=(...children)=>h('div',{className:'qz-act'},...children)
  const learned=topic=>path.results().concat(netUI.learned()).filter(({id})=>
    lessons.includes(id)&&(!topic||topicMap.of(id)===topic))
  const visibleTopics=list=>list.map(t=>t.is==='know'&&(!t.cards.length||t.ids.some(id=>!lessons.includes(id)))?{...t,is:'passed'}:t)
  const label=c=>c.net?'Сети · Урок '+c.net:'Linux · Урок '+path.number(c.lesson)
  function save(card,ok){
    if(!lessons.includes(card.lesson))return
    if(book.rate(card,ok))window.dispatchEvent(new Event('cyborg:review-rate'))
  }
  function useRefresh(){
    const [,update]=React.useReducer(n=>n+1,0)
    React.useEffect(()=>{
      const names=['storage','cyborg:review-rate','cyborg:display','focus']
      const refresh=e=>{
        if(!e.key||e.key.startsWith(book.prefix)||['cyborg.linux.path.v1','cyborg.linux.display.v1',netUI.key].includes(e.key))update()
      }
      for(const name of names)window.addEventListener(name,refresh)
      return ()=>{for(const name of names)window.removeEventListener(name,refresh)}
    },[])
    return update
  }
  function AtFinish({id,next}){
    const [deck]=React.useState(()=>lessons.includes(id)?book.after(id,learned()):[])
    if(!deck.length)return null
    return h('section',{className:'qz','aria-label':'Повторение'},
      h(Round,{deck,save,calm:true,label,
        end:({missed,again})=>actions(next||link('#/review','Ещё вопросы'),h(Again,{missed,again}))}))
  }
  function Practice({topic}){
    function deal(asked=[]){
      const ids=learned(topic)
      if(topic&&!asked.length){
        const {missed}=book.plan(ids)
        if(missed.length)return missed.slice(0,5)
      }
      return book.practice(ids,asked)
    }
    const [deck,setDeck]=React.useState(()=>deal())
    // A completed lesson in another tab unlocks a previously empty page.
    React.useEffect(()=>{
      if(deck.length)return
      const next=deal()
      if(next.length)setDeck(next)
    })
    if(!deck.length)return h('div',{className:'qz-end'},
      h('p',null,topic?'Вопросы появятся, когда ты закончишь первый урок по этой теме.':'Вопросы появятся после первого урока Linux или сетей.'),
      actions(topic?.id==='net'?link('#/net/1','Начать первый урок по сетям'):link('#/lesson/1','Начать первый урок Linux'),
        !topic&&link('#/net/1','Начать с сетей','tr-quiet')))
    return h(Round,{deck,save,label,end:({missed,again,start,asked})=>actions(
      h(Again,{missed,again}),
      book.plan(learned(topic)).unlocked.some(c=>!asked.some(a=>a.id===c.id))&&
        h('button',{type:'button',className:'tr-go',onClick:()=>start(deal(asked.map(c=>c.id)))},'Ещё вопросы'),
      link('#/profile','К моему прогрессу','tr-quiet'))})
  }
  function Page(){
    useRefresh()
    const params=new URLSearchParams(yn().search),topic=topicMap.find(params.get('topic'))
    if(['mode','exam','retry'].some(k=>params.has(k))||
       params.has('topic')&&(!topic||!lessons.some(id=>topicMap.of(id)===topic)))
      return h(checkoutUI.Locked,{section:'review',next:params.get('mode')==='lpic1'?'/review?mode=lpic1':topic?'/review?topic='+topic.id:'/review'})
    return h('section',{className:'qz-page'},link('#/profile','← Мой прогресс','co-back'),
      h('div',{className:'co-heading'},h('h1',null,topic?topic.name:'Повторение')),
      h(Practice,{key:topic?.id||'all',topic}),
      !book.saved()&&h('p',{role:'alert'},'Браузер не даёт сохранить ответы. Они останутся только до перезагрузки.'))
  }
  return {Page,rich,AtFinish,useRefresh,visibleTopics,plan:()=>book.plan(learned()),exam:()=>null,GraduateEntry:()=>null}
}
