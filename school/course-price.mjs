// Guest labels are advisory. Only the server can issue an agreement.
// With no live quote, show the full dated schedule and no guessed current price.
export function priceView(config,quote){
  const valid=quote&&Number.isSafeInteger(quote.now)&&Number.isSafeInteger(quote.opens)&&
    quote.ends===config.ends&&quote.currency==='RUB'
  const early=valid&&quote.now<quote.ends
  const current=early?config.price:config.later
  const version=early?config.early:config.standard
  const opening=at=>new Date(at).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'})
  if(!valid||quote.version!==version||quote.amount!==(early?config.discount:config.regular))
    return {link:'Цена и оплата курса',title:'Linux и сети',note:config.calendar,revision:'',
      access:'Доступ на 1 год с '+opening(config.opens)+' или с оплаты, если платишь позже.'}
  const pre=quote.now<quote.opens
  return {link:(pre?'Предзапись':early?'До 31 января':'Полный курс')+' · '+current,
    title:'Linux и сети за '+current,price:current,
    note:early?'До 31 января включительно. С 1 февраля — '+config.later+'.':'',
    access:pre?'Оплата сразу. Доступ на 1 год с '+opening(quote.opens)+' по Москве.':'Доступ на 1 год сразу после оплаты.',
    revision:'Редакция условий '+version.replace(/^local-/,'')}
}

export function mountPrice(root,config,view){
  const listeners=new Set()
  let current=view(config),busy=false,timer,again=false
  function accessLinks(){
    let known=false
    try{known=!!JSON.parse(localStorage.getItem('cyborg.account.v1'))?.profile}catch{}
    const lead=root.querySelector('a.trial-lead')
    if(lead)lead.textContent=known?'Мой заказ и оплата':current.link
    const order=root.querySelector('[data-trial-order]')
    if(order)order.textContent=known?'Мой заказ':'Условия и оплата'
  }
  function display(next){
    current=next
    for(const element of root.querySelectorAll('[data-trial-price]')){
      const text=current[element.dataset.trialPrice]
      element.textContent=text||''
      element.hidden=!text
    }
    accessLinks()
    for(const listener of listeners)listener(current)
  }
  async function refresh(){
    if(busy){again=true;return}
    busy=true
    clearTimeout(timer)
    let delay=60000
    try{
      const response=await fetch('/course-price.json',{credentials:'omit',cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(6000)})
      if(!response.ok)throw Error('schedule unavailable')
      const data=await response.json(),next=view(config,data)
      display(next)
      if(next.price){
        const upcoming=[data.opens,data.ends].filter(ms=>ms>data.now)
        delay=upcoming.length?Math.min(2147000000,Math.min(...upcoming)-data.now+20):0
      }
    }catch{display(view(config))}
    finally{
      busy=false
      if(again){again=false;refresh()}
      else if(delay)timer=setTimeout(refresh,delay)
    }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh()})
  window.addEventListener('online',refresh)
  window.addEventListener('storage',e=>{if(e.key==='cyborg.account.v1'||e.key===null)accessLinks()})
  window.addEventListener('hashchange',accessLinks)
  accessLinks()
  refresh()
  return {get:()=>current,refresh,follow(listener){
    listeners.add(listener)
    listener(current)
    return ()=>listeners.delete(listener)
  }}
}
