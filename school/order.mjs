export function orderRequest(profile){
  if(typeof profile!=='string'||!profile)throw Error('profile')
  return async (action,body)=>{
    if(!['read','buy','check','refund'].includes(action))throw Error('action')
    const read=action==='read'
    const response=await fetch(read?'/api/order':'/api/order/'+action,{
      method:read?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{'X-Profile':profile,...(read?{}:{'Content-Type':'application/json'})},
      body:read?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)
    })
    if(!response.ok)throw Error('order '+response.status)
    return response.json()
  }
}

// The host supplies an authenticated, profile-bound transport and the payment redirect.
// Only a fresh buy response may navigate. Returning to the page only reads the order.
export function mountOrder(root,{request,redirect,resume,method,helpUrl,afterReturn=false}){
  let busy=false,closed=false,support='',knownId=''
  const heading=document.createElement('h1'),status=document.createElement('p'),body=document.createElement('div')
  heading.tabIndex=-1
  heading.textContent='Мой заказ'
  status.setAttribute('role','status')
  root.replaceChildren(heading,status,body)
  function add(tag,text){
    const node=document.createElement(tag)
    node.textContent=text
    body.append(node)
    return node
  }
  function button(label,click){
    const b=add('button',label)
    b.type='button'
    b.onclick=click
    return b
  }
  function secure(url){
    const to=new URL(url)
    if(to.protocol!=='https:'||to.username||to.password)throw Error('address')
    return to.href
  }
  const date=ms=>new Date(ms).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:method?'medium':'short'})
  const states={pending:'Проверяем оплату',paid:'Оплачено',cancelled:'Оплата отменена',refunding:'Проверяем возврат',refund_failed:'Возврат отклонён',refunded:'Деньги возвращены'}
  function show(data,confirm=false,restore=false){
    const {order,access}=data
    knownId=order?.id||''
    const offer=order?order.offer:data.offer
    body.replaceChildren()
    heading.textContent=order?'Мой заказ':'Предзаказ'
    if(data.recovering){
      status.textContent='Сверяем заказы после восстановления. Оплата и возвраты временно недоступны.'
      button('Проверить статус',()=>run('read'))
      return
    }
    if(!order&&!offer){
      status.textContent='Предзаказ пока недоступен.'
      button('Обновить',()=>run('read'))
      return
    }
    support=helpUrl||secure(offer.support)
    const price=(offer.amount/100).toLocaleString('ru-RU',{style:'currency',currency:offer.currency,currencyDisplay:'code',minimumFractionDigits:2,maximumFractionDigits:2})
    status.textContent=order?states[order.status]||'Уточняем статус заказа':method?'Тестовая оплата. Реальные деньги не спишутся.':'Деньги спишутся при оплате предзаказа.'
    add('h2',offer.title)
    add('strong',price)
    if(method)add('p',method)
    add('p',offer.description)
    add('p','Открытие курса — '+date(offer.opens)+' по местному времени.')
    if(order){
      add('p','Заказ № '+order.id+' от '+date(order.created))
      if(order.paidAt)add('p','Дата оплаты — '+date(order.paidAt))
      for(const receipt of order.receipts||[]){
        if(receipt.kind==='refunded')add('p','Возврат подтверждён — '+date(receipt.created))
      }
      if(order.status==='pending')add('p',method?'Если завершил тестовую оплату, проверь статус заказа.':'Если деньги уже списались, повторно платить не нужно. Проверь статус заказа.')
      if(order.status==='paid')add('p',access==='open'?'Курс доступен.':access==='waiting'?'Доступ появится в день открытия.':'Доступ пока не подтверждён. Проверь статус или напиши в поддержку.')
      if(order.status==='refund_failed')add('p','Банк не подтвердил возврат. Деньги не возвращены. Обратись в поддержку с номером заказа.')
      if(order.status==='refunding')add('p','Запрос уже отправлен. Проверь статус позже.')
      if(order.status==='refunded')add('p','Доступ по этому заказу закрыт.')
      if(order.status==='cancelled')add('p',method?'Тестовый платёж отменён. Доступ не выдан.':'Чтобы оформить новый заказ, напиши в поддержку.')
    }
    add('h3','Условия предзаказа · '+offer.version)
    add('p',offer.terms).style.whiteSpace='pre-line'
    const purchase={version:offer.version}
    if(data.approval)purchase.accepted=data.approval
    if(!order){
      if(data.approval){
        add('p','Уже покупал курс? Проверь, что вошёл тем же способом. Если заказ не виден, не оплачивай повторно.')
        const form=add('form',''),label=document.createElement('label')
        const input=document.createElement('input')
        input.type='checkbox'
        input.required=true
        label.append(input,'Принимаю условия предзаказа и подтверждаю сумму '+price)
        const pay=document.createElement('button')
        pay.textContent=method?'Перейти к оплате · '+price:'Перейти к оплате'
        form.append(label,pay)
        form.onsubmit=event=>{event.preventDefault();if(input.checked)run('buy',purchase)}
      }else button('Перейти к оплате',()=>run('buy',purchase))
    }
    else if(confirm){
      add('p','Запросить возврат '+price+'? После возврата доступ по этому заказу закроется.')
      button('Подтвердить возврат',()=>run('refund',{id:order.id}))
      button('Отмена',()=>show(data,false,true)).focus()
    }else if(!['cancelled','refunded'].includes(order.status)){
      if(access==='open'&&resume)button('Вернуться к уроку',()=>resume(access))
      button('Проверить статус',()=>run('check',{id:order.id}))
      if(order.status==='pending'&&(order.retry||order.url))
        button('Продолжить оплату этого заказа',()=>run('buy',purchase))
      if(order.status==='paid'){
        const refund=button('Запросить возврат',()=>show(data,true))
        if(restore)refund.focus()
      }
    }
    if(resume&&access!=='open'&&!confirm)button('Вернуться к текущему уроку',()=>resume(access))
    if(order)add('p','Для поддержки достаточно номера заказа. Данные карты и коды сообщать не нужно.')
    const help=add('a','Поддержка')
    help.href=support
    help.rel='noreferrer'
  }
  async function run(action,params){
    if(closed||busy)return
    busy=true
    body.replaceChildren()
    status.textContent=action==='buy'?'Готовим оплату…':action==='refund'?'Отправляем запрос на возврат…':'Проверяем заказ…'
    try{
      let data=await request(action,params)
      if(afterReturn&&action==='read'&&data.order?.status==='pending'){
        afterReturn=false
        data=await request('check',{id:data.order.id})
      }
      if(closed)return
      if(action==='buy'&&data.order?.status==='pending'&&data.order.url){
        status.textContent='Переходим к оплате…'
        await redirect(secure(data.order.url),data.order)
        if(closed)return
      }
      show(data)
    }catch{
      if(closed)return
      body.replaceChildren()
      heading.textContent='Мой заказ'
      status.textContent=action==='refund'?'Не удалось проверить возврат. Проверь статус заказа перед повторным запросом.':'Не удалось проверить заказ. Проверь связь и войди снова, если нужно. Не оплачивай повторно.'
      button('Проверить статус',()=>knownId?run('check',{id:knownId}):run('read'))
      if(support)add('a','Поддержка').href=support
    }finally{
      busy=false
      if(!closed&&action!=='read')heading.focus()
    }
  }
  const hide=()=>{
    body.replaceChildren()
    knownId=support=''
    status.textContent='Проверяем заказ…'
  }
  const refresh=event=>{if(event.persisted)location.reload()}
  window.addEventListener('pagehide',hide)
  window.addEventListener('pageshow',refresh)
  run('read')
  return ()=>{
    closed=true
    window.removeEventListener('pagehide',hide)
    window.removeEventListener('pageshow',refresh)
    root.replaceChildren()
  }
}
