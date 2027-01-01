// Included only in the two local course editions. No bank URL is followed.
function createCheckout(React,accountUI,account,path,edition,tickets,config){
  const h=React.createElement
  const {syllabus,completion}=config
  function useOffer(){
    const source=globalThis.coursePrice
    const [value,setValue]=React.useState(source?.get()||priceView(config))
    React.useEffect(()=>source?.follow(setValue),[source])
    return value
  }
  const marker='cyborg.trial.access.v1',target='checkout.return.path'
  const local=location.protocol==='http:'&&location.hostname==='127.0.0.1'
  const intent=route=>courseIntent(route,path,courseTitles,netLessons,appLessons,tickets,topicMap)
  const valid=route=>!!intent(route)
  function remember(next){
    try{if(valid(next))sessionStorage.setItem(target,next)}catch{}
  }
  function selected(){
    try{return sessionStorage.getItem(target)}catch{return null}
  }
  function destination(full,route){
    if(full)try{sessionStorage.removeItem(target)}catch{}
    if(!full){
      if(intent(route))return intent(route).back==='#/net'?'/#/net':'/#/courses'
      const current=path.start().href
      return /^#\/lesson\/[1-4]$/.test(current)?'/'+current:'/#/courses'
    }
    return '/full/'+(valid(route)?'#'+route:path.start().href)
  }
  const link=(href,text,style='tr-go')=>h('a',{href,className:style},text)
  const orderPath=next=>'/#/order'+(valid(next)?'?next='+encodeURIComponent(next).replaceAll('%2F','/'):'')
  function Locked({section,id,next}){
    const quote=useOffer()
    const course=section==='net'?'Сети':section==='app'?'Своё приложение':section==='lesson'?'Linux':'Полный курс'
    const route=next||'/'+section+'/'+id,chosen=intent(route)
    return h('section',{className:'ac-page ob-locked'},
      h('p',{className:'tr-lead'},chosen?.name||course),
      h('h1',null,'Это входит в полный курс'),
      h('p',null,syllabus),
      h('p',{className:'ob-cost'},quote.title),
      h('p',null,[quote.note,quote.access].filter(Boolean).join(' ')),
      h('p',{className:'ob-preview'},'Учебная оплата. Деньги не спишутся. '+quote.revision),
      link(orderPath(route),'Проверить доступ'),
      link(chosen?.back||'#/courses','К программе','tr-quiet'),
      h('p',{className:'ob-preview'},completion))
  }
  // An order may change in a second tab. The server independently checks
  // every request for the protected index, scripts, lesson data and images.
  if(local&&edition==='full'){
    let checking=false,again=false
    async function check(){
      if(checking){again=true;return}
      checking=true
      try{
        const r=await fetch('/full/',{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)})
        if(r.status===401||r.status===403){
          remember(location.hash.slice(1))
          location.replace('/#/order')
          return
        }
        if(!r.ok)throw Error('offline')
        document.getElementById('ob-connection')?.remove()
      }catch{
        const dialog=document.getElementById('ob-connection')||document.createElement('dialog')
        if(!dialog.isConnected){
          dialog.id='ob-connection'
          dialog.className='ob-bank'
          dialog.setAttribute('aria-labelledby','ob-unavailable')
          const title=document.createElement('h2'),note=document.createElement('p'),retry=document.createElement('button'),back=document.createElement('a')
          title.id='ob-unavailable';title.textContent='Не удалось проверить доступ'
          note.textContent='Проверь соединение и повтори запрос. Заново оплачивать курс не нужно.'
          retry.textContent='Проверить ещё раз';retry.onclick=check
          back.href='/#/courses';back.textContent='К бесплатным урокам'
          dialog.append(title,note,retry,back)
          dialog.oncancel=event=>event.preventDefault()
          document.body.append(dialog)
          dialog.showModal()
        }
      }finally{
        checking=false
        if(again){again=false;check()}
      }
    }
    const show=()=>{if(!document.hidden)check()}
    window.addEventListener('pageshow',show)
    window.addEventListener('focus',show)
    window.addEventListener('hashchange',show)
    window.addEventListener('storage',e=>{if(e.key===marker||e.key===null)check()})
    document.addEventListener('visibilitychange',show)
    // A refund from another device produces no local focus or storage event.
    // The preview also revalidates an already open page, without loading content.
    window.setInterval(show,4000)
  }
  function Order(){
    const quote=useOffer()
    const state=accountUI.use(true),root=React.useRef(null),[trouble,failed]=React.useState(false)
    const {search}=yn(),q=new URLSearchParams(search),help=q.has('help')
    const route=q.get('next')||selected()
    const chosen=intent(route)
    const fallback=chosen&&route!==selected()?'next='+encodeURIComponent(route):''
    const accountPath=fallback?'#/account?next='+encodeURIComponent('/order?'+fallback):'#/account?next=/order'
    const targetLine=chosen&&h('p',{className:'ob-target'},chosen.name)
    const user=state.now==='in'&&account?.profile()
    // Help and the order share a route. The router does not reset scroll
    // when only the query changes.
    React.useLayoutEffect(()=>{
      window.scrollTo({top:0,behavior:'instant'})
      if(help)document.querySelector('.ob-order h1')?.focus({preventScroll:true})
    },[help])
    React.useEffect(()=>{remember(q.get('next'))},[search])
    React.useEffect(()=>{
      if(edition==='full'){location.replace('/#/order'+search);return}
      if(!local||!account)return
      if(state.now==='off'){
        let active=true
        account.open(true).then(()=>{if(active&&account.get().now==='off')failed(true)})
        return ()=>{active=false}
      }
      if(!user||help||!root.current)return
      const controller=new AbortController(),signal=controller.signal
      const read=orderRequest(user)
      const current=()=>!signal.aborted&&user===account.profile()
      async function request(action,data){
        if(!current())throw Error('session changed')
        const result=await read(action,data)
        if(!current())throw Error('session changed')
        if(action!=='read')try{localStorage.setItem(marker,String(Date.now()))}catch{}
        return result
      }
      const redirect=(url,order)=>startPayment({url,order,signal,user,current,fallback})
      async function resume(access){
        if(!current())return
        if(!account.saved()&&!await account.exchange())return
        if(current())location.assign(destination(access==='open',route))
      }
      const resumeText=route?.startsWith('linux-lab')?'К заявке Амины':route?.startsWith('networks')?'К поломке сети':
        route==='/project'?'К проекту':route==='/shop'?'К витрине':route?.startsWith('/review')?'К повторению':route?.endsWith('?lab=1')?'К заданию':'Вернуться к уроку'
      const stop=mountOrder(root.current,{request,redirect,resume,resumeText,method:'Учебная оплата. Деньги не спишутся.',
        afterReturn:q.has('return'),helpUrl:'#/order?help=1'+(fallback?'&'+fallback:'')})
      return ()=>{controller.abort();stop()}
    },[state.now,user,search])
    const page=(...children)=>h('section',{className:'ac-page ob-order'},...children)
    if(!local||!account||trouble||state.now==='late')return page(h('h1',null,'Заказ пока недоступен'),
      h('p',{role:'alert'},'Сервер не ответил. Не оплачивай повторно. Проверь соединение и открой заказ ещё раз.'),
      h('button',{className:'tr-calm',onClick:()=>location.reload()},'Повторить'),link('#/courses','К бесплатным урокам','tr-quiet'))
    if(help)return page(h('h1',{tabIndex:-1},'Помощь с заказом'),h('p',null,'Сначала проверь статус в «Моём заказе». Если оплату ещё проверяют, второй раз платить не нужно.'),
      h('p',null,'Для обращения хватит номера заказа. Никому не передавай код входа и данные карты. На локальном стенде сообщения не отправляются.'),
      link(fallback?'#/order?'+fallback:'#/order','К моему заказу'))
    if(state.now==='limited')return page(h('h1',null,'Заказ пока недоступен'),
      h('p',{role:'alert'},'Вход выполнен, но браузер не даёт сохранить профиль. Разреши хранение данных и обнови страницу или выйди из аккаунта.'),
      link('#/profile','К профилю'),link('#/courses','К бесплатным урокам','tr-quiet'))
    if(state.now==='out')return page(targetLine,h('h1',null,quote.title),
      quote.note&&h('p',{className:'ob-price-change'},quote.note),
      h('p',null,syllabus+' '+quote.access),
      h('p',{className:'ob-preview'},'Карта, СБП и ещё 4 способа. Учебная оплата. Деньги не спишутся.'),
      link(accountPath,'Войти и продолжить'),
      link(chosen?.back||'#/courses',chosen?'К программе':'Продолжить бесплатно','tr-quiet'),
      h('p',{className:'ob-preview'},completion),
      h('p',{className:'ob-preview ob-help'},'Уже оплатил? Войди тем же способом, чтобы найти заказ.'),
      quote.revision&&h('p',{className:'ob-preview'},quote.revision))
    if(!user)return page(h('h1',null,'Мой заказ'),h('p',{role:'status'},state.now==='ask'?'Заверши вход, чтобы проверить заказ.':'Проверяем профиль…'))
    return page(h(accountUI.Identity),targetLine,h('div',{ref:root,className:'ob-sheet'}))
  }
  function LockedLesson(props){
    return h(strictUI.Frame,{section:'courses'},h(Locked,props))
  }
  return {Order,Locked,LockedLesson}
}
