// The existing /order bookmark becomes an access screen for a tester.
// The full bundle is always served by the account server, including reloads.
function createTesterAccess(React,accountUI,path,edition,tickets){
  const h=React.createElement,store='checkout.return.path'
  const intent=route=>courseIntent(route,path,courseTitles,netLessons,appLessons,tickets,topicMap)
  const link=(href,label,style='tr-go')=>h('a',{href,className:style},label)
  function saved(){
    try{return sessionStorage.getItem(store)}catch{return null}
  }
  function forget(){
    try{sessionStorage.removeItem(store)}catch{}
  }
  const route=next=>'/order'+(intent(next)?'?next='+encodeURIComponent(next).replaceAll('%2F','/'):'')
  function Locked({section,id,next}){
    const target=next||'/'+section+'/'+id,chosen=intent(target)
    return h('section',{className:'ac-page ob-locked'},
      chosen&&h('p',{className:'tr-lead'},chosen.name),
      h('h1',null,'Занятие из полного курса'),
      h('p',null,'По приглашению доступны 49 уроков Linux, 15 занятий по сетям и 3 по запуску приложения.'),
      link('/#'+route(target),'Получить доступ'),
      link(chosen?.back||'#/courses','К открытым занятиям','tr-quiet'))
  }
  function Order(){
    const {search}=yn(),state=accountUI.use(true)
    const target=new URLSearchParams(search).get('next')||saved(),chosen=intent(target)
    const here=edition==='full',inside=['in','limited'].includes(state.now)&&accountUI.tester()
    const [expired,expire]=React.useState(false)
    React.useEffect(()=>{
      if(!['off','late'].includes(state.now))return
      const timer=setTimeout(()=>expire(true),6000)
      return ()=>clearTimeout(timer)
    },[state.now])
    React.useEffect(()=>{
      if(inside&&(!here||chosen)){
        forget()
        location.replace('/full/#'+(chosen?target:'/courses'))
      }
    },[inside,target])
    if(state.now==='late'&&accountUI.registration()&&!accountUI.tester())return h(accountUI.SignIn)
    if(state.now==='ask'||['off','late'].includes(state.now)&&!expired)
      return h('section',{className:'ac-page'},h('h1',null,'Доступ к курсу'),
        h('p',{role:'status'},state.now==='ask'?'Заверши перенос прогресса.':'Проверяем профиль…'))
    if(expired&&['off','late'].includes(state.now))return h('section',{className:'ac-page'},h('h1',null,'Нет связи с курсом'),
      h('button',{className:'tr-go',onClick:()=>location.reload()},'Повторить проверку'),link('/#/courses','К открытым занятиям','tr-quiet'))
    if(!inside)return h(accountUI.SignIn)
    return h('section',{className:'ac-page'},
      h(accountUI.Identity),
      h('h1',null,'Все 67 занятий открыты'),
      h('p',null,'Для итога пройди 67 занятий в браузере и выполни 47 работ на виртуальных машинах. Каждую работу засчитает проверяющий.'),
      link((here?'':'/full/')+(chosen?'#'+target:'#/courses'),'Открыть курс'),
      link('/full/#/profile','Мой прогресс','tr-quiet'))
  }
  function LockedLesson(props){
    return h(strictUI.Frame,{section:'courses'},h(Locked,props))
  }
  if(edition==='full'){
    forget()
    let running=false
    async function check(){
      if(running||document.hidden)return
      running=true
      try{
        const r=await fetch('/full/',{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)})
        if(r.status===401||r.status===403){
          // Reopen only an accepted course route. Never relay an arbitrary URL.
          const page=location.hash.slice(1)
          const to=route(page)
          location.replace('/#'+to+(to.includes('?')?'&':'?')+'login=key')
          return
        }
        if(!r.ok)throw Error('offline')
        document.getElementById('pilot-offline')?.remove()
      }catch{
        if(document.getElementById('pilot-offline'))return
        const dialog=document.createElement('dialog'),heading=document.createElement('h2')
        dialog.id='pilot-offline'
        dialog.className='ob-bank'
        heading.id='pilot-issue'
        dialog.setAttribute('aria-labelledby',heading.id)
        heading.textContent='Не удалось проверить доступ'
        const note=document.createElement('p'),retry=document.createElement('button'),back=document.createElement('a')
        note.textContent='Проверь соединение и попробуй снова. Твой профиль сохранён.'
        retry.onclick=check
        retry.textContent='Проверить ещё раз'
        back.href='/#/courses'
        back.textContent='К открытым занятиям'
        dialog.oncancel=e=>e.preventDefault()
        dialog.append(heading,note,retry,back)
        document.body.append(dialog)
        dialog.showModal()
      }finally{running=false}
    }
    for(const event of ['pageshow','focus','hashchange'])window.addEventListener(event,check)
    document.addEventListener('visibilitychange',check)
    window.setInterval(check,10000)
  }
  return {Order,Locked,LockedLesson,route,testers:true}
}
