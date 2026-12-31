// Included only in the two local course editions. No bank URL is followed.
function createCheckout(React,accountUI,account,path,edition){
  const h=React.createElement
  const marker='cyborg.trial.access.v1',target='cyborg.trial.resume.v1'
  const local=location.protocol==='http:'&&location.hostname==='127.0.0.1'
  const valid=route=>/^\/(?:lesson\/[1-9]\d?|app\/[1-3]|net\/[1-9]\d?|courses|dev|net|review|shop|lab)$/.test(route||'')
  function remember(next){
    try{if(valid(next))sessionStorage.setItem(target,next)}catch{}
  }
  function destination(full){
    let route
    try{route=sessionStorage.getItem(target);sessionStorage.removeItem(target)}catch{}
    if(!full){
      const current=path.start().href
      return /^#\/lesson\/[1-4]$/.test(current)?'/'+current:'/#/courses'
    }
    return '/full/'+(valid(route)?'#'+route:path.start().href)
  }
  const link=(href,text,style='tr-go')=>h('a',{href,className:style},text)
  const orderPath=next=>'/#/order'+(valid(next)?'?next='+next:'')
  function Locked({section,id,next}){
    const course=section==='net'?'Сети':section==='app'?'Своё приложение':section==='lesson'?'Linux':'Полный курс'
    return h('section',{className:'ac-page ob-locked'},
      h('p',{className:'tr-lead'},course+(id?' · '+(section==='lesson'?(path.number(id)||id):id):'')),
      h('h1',null,'Это входит в полный курс'),
      h('p',null,'49 уроков Linux, 15 занятий по сетям и 3 задания про своё приложение. На локальном стенде можно проверить предзаказ за 2 900 ₽. Настоящие деньги не списываются.'),
      link(orderPath(next||'/'+section+'/'+id),'Проверить заказ и доступ'),
      link(section==='net'?'#/net':'#/courses','К бесплатным урокам','tr-quiet'))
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
        if(r.status===401||r.status===403){location.replace('/#/order');return}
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
  }
  function bank(order,signal){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog')
      dialog.className='ob-bank'
      dialog.setAttribute('aria-labelledby','ob-title')
      const el=(kind,text)=>{
        const item=document.createElement(kind)
        item.textContent=text;dialog.append(item)
        return item
      }
      el('h2','Учебная оплата').id='ob-title'
      el('p','Это имитация банка. Номер карты и код из сообщения не нужны. Деньги не спишутся.')
      el('strong',(order.offer.amount/100).toLocaleString('ru-RU')+' ₽')
      const close=value=>{
        if(dialog.open)dialog.close()
        dialog.remove()
        signal.removeEventListener('abort',cancel)
        resolve(value)
      }
      const cancel=()=>close(null)
      el('button','Подтвердить оплату').onclick=()=>close(true)
      el('button','Отменить оплату').onclick=()=>close(false)
      const later=el('button','Проверю позже')
      later.onclick=cancel
      dialog.oncancel=e=>{e.preventDefault();cancel()}
      signal.addEventListener('abort',cancel,{once:true})
      document.body.append(dialog)
      dialog.showModal()
      later.focus()
    })
  }
  function Order(){
    const state=accountUI.use(true),root=React.useRef(null),[trouble,failed]=React.useState(false)
    const {search}=yn(),q=new URLSearchParams(search),help=q.has('help')
    const user=state.now==='in'&&account?.profile()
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
      async function redirect(url,order){
        const decision=await bank(order,signal)
        if(!current()||decision===null)return
        const result=await fetch('/api/order/simulate',{method:'POST',redirect:'error',cache:'no-store',
          headers:{'Content-Type':'application/json','X-Profile':user},
          body:JSON.stringify({id:order.id,success:decision}),
          signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])})
        if(!result.ok)throw Error('simulation failed')
        if(!current())return
        history.replaceState(history.state,'','/#/order?return=1')
        location.reload()
      }
      async function resume(access){
        if(!current())return
        if(!account.saved()&&!await account.exchange())return
        if(current())location.assign(destination(access==='open'))
      }
      const stop=mountOrder(root.current,{request,redirect,resume,method:'Учебный предзаказ. Настоящие деньги не списываются.',
        afterReturn:q.has('return'),helpUrl:'#/order?help=1'})
      return ()=>{controller.abort();stop()}
    },[state.now,user,search])
    const page=(...children)=>h('section',{className:'ac-page ob-order'},...children)
    if(!local||!account||trouble||state.now==='late')return page(h('h1',null,'Заказ пока недоступен'),
      h('p',{role:'alert'},'Сервер не ответил. Не оплачивай повторно. Проверь соединение и открой заказ ещё раз.'),
      h('button',{className:'tr-calm',onClick:()=>location.reload()},'Повторить'),link('#/courses','К бесплатным урокам','tr-quiet'))
    if(help)return page(h('h1',null,'Помощь с заказом'),h('p',null,'Сначала проверь статус в «Моём заказе». Если оплату ещё проверяют, второй раз платить не нужно.'),
      h('p',null,'Для обращения хватит номера заказа. Никому не передавай код входа и данные карты. На локальном стенде сообщения не отправляются.'),
      link('#/order','К моему заказу'))
    if(state.now==='out')return page(h('h1',null,'Полный курс за 2 900 ₽'),
      h('p',null,'Войди, чтобы проверить прежнюю покупку или оформить учебный предзаказ. В цену входят 49 уроков Linux, 15 сетевых занятий и 3 занятия про своё приложение.'),
      h('p',null,'При подтверждении в учебном банке появится отметка об оплате. Настоящие деньги не спишутся.'),
      link('#/account?next=/order','Войти и проверить заказ'),
      link('#/courses','Продолжить бесплатно','tr-quiet'))
    if(!user)return page(h('h1',null,'Мой заказ'),h('p',{role:'status'},state.now==='ask'?'Заверши вход, чтобы проверить заказ.':'Проверяем профиль…'))
    return page(h('div',{ref:root,className:'ob-sheet'}))
  }
  return {Order,Locked}
}
