export const paymentNames=Object.freeze({
  bank_card:'Карта',sbp:'СБП',sberbank:'SberPay',tinkoff_bank:'T-Pay',yoo_money:'ЮMoney',alfa_pay:'Alfa Pay'
})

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
    if(!response.ok)throw Object.assign(Error('order '+response.status),{status:response.status})
    return response.json()
  }
}

// The host supplies an authenticated, profile-bound transport and the payment redirect.
// Only a fresh buy response may navigate. Returning to the page only reads the order.
export function mountOrder(root,{request,redirect,resume,method,helpUrl,afterReturn=false,resumeText='Вернуться к уроку'}){
  let busy=false,closed=false,support='',knownId=''
  let boundary
  const heading=document.createElement('h1'),status=document.createElement('p'),body=document.createElement('div')
  heading.tabIndex=-1
  heading.textContent='Мой заказ'
  status.setAttribute('role','status')
  root.replaceChildren(heading,status,body)
  function add(tag,text,parent=body){
    const node=document.createElement(tag)
    node.textContent=text
    parent.append(node)
    return node
  }
  function button(label,click,primary=false,parent=body){
    const b=add('button',label,parent)
    b.type='button'
    if(primary)b.className='ob-primary'
    b.onclick=click
    return b
  }
  function secure(url){
    const to=new URL(url)
    if(to.protocol!=='https:'||to.username||to.password)throw Error('address')
    return to.href
  }
  const date=ms=>new Date(ms).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:method?'medium':'short'})
  const revision=offer=>'Редакция условий '+offer.version.replace(/^local-(\d+)$/,'$1')
  const startsAt=ms=>'Открытие курса — '+new Date(ms).toLocaleString('ru-RU',{
    dateStyle:'long',timeStyle:'short',timeZone:'Europe/Moscow'}).replace(/\sг\./,'\u00a0г.')+' по Москве.'
  const endDate=ms=>new Date(ms).toLocaleString('ru-RU',{
    dateStyle:'long',timeStyle:ms%60000?'medium':'short',timeZone:'Europe/Moscow'}).replace(/\sг\./,'\u00a0г.')+' по Москве'
  const cost=offer=>(offer.amount/100).toLocaleString('ru-RU',{style:'currency',currency:offer.currency,
    minimumFractionDigits:offer.amount%100?2:0,maximumFractionDigits:2})
  function confirmation(order,price,parent=body){
    // The local bank does not issue fiscal documents. The learner can
    // keep the two confirmed events without exposing a profile or session.
    const records=[]
    for(const [kind,label] of [['paid','Оплата подтверждена'],['refunded','Возврат подтверждён']]){
      const event=order.receipts?.find(r=>r.kind===kind&&Number.isSafeInteger(r.created)&&r.created>0)
      if(event)records.push({text:label+' · '+price+' · ',time:event.created})
    }
    if(!records.length)return
    const box=add('details','',parent),summary=document.createElement('summary')
    box.className=parent===body?'ob-receipts':'ob-previous-receipts'
    const label=records.length===2?'Оплата и возврат':'Подтверждение оплаты'
    summary.textContent=parent===body?label:'Прошлый заказ …'+order.id.slice(-6)+' · '+label.toLowerCase()
    const note=document.createElement('p'),events=document.createElement('ul'),link=document.createElement('a')
    const caption='Учебный документ. Фискальный чек не выдаётся.'
    note.textContent=caption+' Указано местное время.'
    for(const {text,time} of records){
      const row=document.createElement('li')
      row.textContent=text+date(time)
      events.append(row)
    }
    const contents=['CyberObarg',caption+' Время операций указано в UTC.','Заказ № '+order.id,order.offer.title,
      ...(paymentNames[order.method]?['Способ оплаты — '+paymentNames[order.method]]:[]),
      ...records.map(({text,time})=>text+new Date(time).toISOString()),'',revision(order.offer),order.offer.description,
      'Открытие курса — '+new Date(order.offer.opens).toISOString(),
      ...(order.accessUntil?['Начало срока — '+new Date(order.accessFrom).toISOString(),
        'Конец срока — '+new Date(order.accessUntil).toISOString()]:[]),order.offer.terms].join('\n')
    link.textContent='Сохранить подтверждение'
    link.download='cyberobarg-demo-'+order.id+'.txt'
    link.href='data:text/plain;charset=utf-8,'+encodeURIComponent(contents)
    box.append(summary,note,events,link)
    box.ontoggle=()=>{
      if(!box.open||!box.isConnected)return
      const bottom=document.querySelector('#root .tr-tabs')?.getBoundingClientRect().top||innerHeight
      if(box.getBoundingClientRect().bottom+8>bottom)
        summary.scrollIntoView({block:'start',behavior:'instant'})
    }
  }
  const states={pending:'Проверяем оплату',paid:'Оплачено',cancelled:'Оплата отменена',refunding:'Проверяем возврат',refund_failed:'Возврат отклонён',refunded:'Деньги возвращены'}
  if(method&&resume){
    states.pending='Оплата не подтверждена'
    states.refunded='Учебный возврат подтверждён'
  }
  function orderNumber(order,parent){
    const number=add('p','Заказ № '+order.id,parent)
    if(parent===body)number.className='ob-number'
    if(method&&resume){
      const label=parent===body?'Скопировать номер':'Скопировать номер прошлого заказа'
      const copy=button(label,async()=>{
        try{await navigator.clipboard.writeText(order.id);info.textContent='Номер скопирован.'}
        catch{
          const range=document.createRange(),selection=window.getSelection()
          range.setStart(number.firstChild,number.textContent.length-order.id.length)
          range.setEnd(number.firstChild,number.textContent.length)
          selection.removeAllRanges()
          selection.addRange(range)
          info.textContent='Скопируй выделенный номер.'
        }
      },false,parent)
      copy.className='ob-copy'
      const info=add('span','',parent)
      info.setAttribute('role','status')
    }
  }
  function priorOrders(orders){
    const history=add('details','')
    history.className='ob-history'
    add('summary','Предыдущие заказы · '+orders.length,history)
    for(const entry of orders){
      const card=add('article','',history),price=cost(entry.offer)
      add('h3',states[entry.status]+' · '+price,card)
      orderNumber(entry,card)
      add('p',entry.offer.title+' · '+date(entry.created),card)
      if(entry.accessUntil&&entry.status==='paid')add('p','Срок доступа закончился '+endDate(entry.accessUntil)+'.',card)
      if(paymentNames[entry.method])add('p','Оплата · '+paymentNames[entry.method],card)
      confirmation(entry,price,card)
      const terms=add('details','',card)
      terms.className='ob-old-terms'
      add('summary','Условия на дату заказа',terms)
      add('p',revision(entry.offer),terms)
      add('p',entry.offer.description,terms)
      add('p',startsAt(entry.offer.opens),terms)
      add('p',entry.offer.terms,terms)
    }
  }
  function show(data,confirm=false,restore=false){
    const {order,access}=data
    clearTimeout(boundary)
    // Keep an idle order tab current across opening and expiration. No client
    // clock can grant access. Re-read only, never buy or change a pending form.
    const next=access==='waiting'?order?.accessFrom:access==='open'?order?.accessUntil:null
    if(!confirm&&next>data.serverTime&&Number.isSafeInteger(data.serverTime)){
      const delay=Math.min(2147000000,Math.max(500,next-data.serverTime+20))
      boundary=setTimeout(()=>run('read'),delay)
    }
    knownId=order?.id||''
    const offer=order?order.offer:data.offer
    body.replaceChildren()
    heading.textContent=order?'Мой заказ':data.former?'Новый учебный заказ':
      method&&resume?(data.started?'Оплата курса':'Предзапись'):'Предзаказ'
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
    const price=cost(offer)
    const expired=access==='expired'&&!!order?.accessUntil
    status.textContent=expired?'Доступ закончился':order?states[order.status]||'Уточняем статус заказа':method||'Деньги спишутся при оплате предзаказа.'
    if(order&&data.unavailable)
      add('p','Не удалось сверить статус с банком. Показаны последние сохранённые данные. Нажми «Проверить статус» ещё раз.').setAttribute('role','alert')
    if(order&&method)add('p',resume?'Учебная оплата. Списаний нет.':method).className='ob-demo'
    const terms=method&&resume?'Условия на дату заказа':'Условия предзаказа · '+offer.version
    const waiting=method&&resume&&access==='waiting'&&order?.status==='paid'
    const preview=!order&&method&&resume&&data.approval
    const row=preview?add('div',''):body
    if(preview)row.className='ob-quote'
    const about=preview?add('div','',row):body
    const payHere=preview?add('div','',row):body
    add('h2',offer.title,about)
    if(!preview&&!expired)add('strong',price)
    const opening=method&&resume?startsAt(offer.opens):'Открытие курса — '+date(offer.opens)+' по местному времени.'
    if(order){
      if(order.status==='pending')add('p',method&&resume?
        (order.retry||order.url?'Цена заказа зафиксирована. Уже оплатил? Проверь статус, не плати повторно.':
          'Чтобы продолжить оплату, проверь статус. Цена зафиксирована. Не плати повторно.'):
        method?'Уже подтвердил учебную оплату? Проверь статус. Повторно платить не нужно.':'Если деньги уже списались, повторно платить не нужно. Проверь статус заказа.')
      const active=order.status==='paid'&&access==='open'&&!!order.accessUntil
      if(order.status==='paid'&&!waiting&&!expired&&!active)add('p',access==='open'?'Курс доступен.':access==='waiting'?'Доступ появится в день открытия.':
        method&&resume?'Доступ пока не подтверждён. Проверь статус ещё раз. Повторно платить не нужно.':'Доступ пока не подтверждён. Проверь статус или напиши в поддержку.')
      if(access==='waiting')add('p',opening).className='ob-waiting'
      if(expired){
        add('p','Годовой доступ действовал до '+endDate(order.accessUntil)+'.').className='ob-waiting'
        add('p','Прогресс сохранён. Автоматического продления нет.')
        if(data.reorder?.approval&&data.offer)add('strong',cost(data.offer))
      }else if(order.accessUntil&&['open','waiting'].includes(access)){
        const label=active?'Курс доступен до ':'Доступ до '
        add('p',label+endDate(order.accessUntil)+'.').className='ob-term'
      }
      if(order.status==='refund_failed')add('p',method&&resume?'Учебный банк отклонил возврат. Деньги не списывались. Проверь статус заказа.':'Банк не подтвердил возврат. Деньги не возвращены. Обратись в поддержку с номером заказа.')
      if(order.status==='refunding')add('p','Запрос сохранён. Проверь статус позже.')
      if(order.status==='refunded')add('p','Доступ по этому заказу закрыт.')
      if(order.status==='cancelled')add('p',method?'Тестовый платёж отменён. Доступ не выдан.':'Чтобы оформить новый заказ, напиши в поддержку.')
    }else if(preview){
      add('p',offer.description,about)
      add('p',data.started?(offer.accessYears?'Доступ на 1 год после оплаты.':'Доступ сразу после оплаты.'):opening,about).className='ob-date'
      add('h3',revision(offer),about)
      add('p',offer.terms,about).className='ob-conditions'
      add('strong',price,payHere)
      add('p','Карта, СБП, SberPay, T-Pay, ЮMoney или Alfa Pay.',payHere).className='ob-ways'
    }else{
      add('p',offer.description)
      add('p',opening)
      add('h3',terms)
      add('p',offer.terms).style.whiteSpace='pre-line'
    }
    const purchase={version:offer.version}
    if(data.approval)purchase.accepted=data.approval
    if(data.former||order?.replaces)purchase.replaces=data.former?.order.id||order.replaces
    if(!order){
      if(data.approval){
        add('p',data.former?'Прошлый заказ закрыт. Проверь условия нового.':'Уже оплатил курс? Проверь, тем ли способом ты вошёл. Не плати второй раз.',payHere).className='ob-reminder'
        const form=add('form','',payHere),label=document.createElement('label')
        const input=document.createElement('input')
        input.type='checkbox'
        input.required=true
        label.append(input,(method&&resume?'Принимаю условия и подтверждаю сумму ':'Принимаю условия предзаказа и подтверждаю сумму ')+price)
        const pay=document.createElement('button')
        pay.textContent=method?'Перейти к оплате · '+price:'Перейти к оплате'
        const error=document.createElement('p')
        error.id='ob-accept-error'
        error.hidden=true
        error.setAttribute('role','alert')
        input.oninvalid=event=>{
          event.preventDefault()
          error.hidden=false
          error.textContent='Подтверди сумму и прими условия, чтобы перейти к оплате.'
          input.setAttribute('aria-invalid','true')
          input.setAttribute('aria-describedby',error.id)
          input.focus({preventScroll:true})
          input.scrollIntoView({block:'center'})
        }
        input.onchange=()=>{
          error.hidden=true
          input.removeAttribute('aria-invalid')
          input.removeAttribute('aria-describedby')
        }
        form.append(label,error,pay)
        form.onsubmit=event=>{event.preventDefault();if(input.checked)run('buy',purchase,price)}
        if(data.former)button('К прошлому заказу',()=>show(data.former,false,true),false,payHere)
      }else button('Перейти к оплате',()=>run('buy',purchase),true)
    }
    else if(confirm){
      add('p',(method&&resume?'Учебный возврат на сумму '+price+'. Денег на карту не поступит.':'Запросить возврат '+price+'?')+' После возврата доступ по этому заказу закроется.')
      button(method&&resume?'Подтвердить учебный возврат':'Подтвердить возврат',()=>run('refund',{id:order.id}))
      button('Отмена',()=>show(data,false,true)).focus()
    }else if(!expired&&!['cancelled','refunded'].includes(order.status)){
      if(access==='open'&&resume)button(resumeText,()=>resume(access),true)
      if(waiting)button('К бесплатным урокам',()=>resume(access),true)
      button('Проверить статус',()=>run('check',{id:order.id}),!waiting&&(access!=='open'||!resume))
      if(!data.unavailable&&order.status==='pending'&&(order.retry||order.url))
        button(method&&resume?'Продолжить оплату':'Продолжить оплату этого заказа',()=>run('buy',purchase))
    }else if(expired&&!data.reorder){
      button('Проверить статус',()=>run('check',{id:order.id}),true)
    }else if(data.reorder?.approval&&method&&resume){
      const next=button(expired?'Купить ещё на год':'Новый учебный заказ',()=>{
        show({offer:data.offer,approval:data.reorder.approval,former:data,started:data.started})
        heading.focus()
      },expired)
      if(restore)next.focus()
    }
    if(resume&&access!=='open'&&!waiting&&!confirm)button(method?'К бесплатным урокам':'Вернуться к текущему уроку',()=>resume(access))
    if(!confirm&&!expired&&order?.status==='paid'){
      const refund=button('Запросить возврат',()=>show(data,true))
      if(restore)refund.focus()
    }
    if(order){
      orderNumber(order,body)
      if(expired)add('p','Оплачено за прошлый год · '+price)
      if(paymentNames[order.method])add('p','Оплата · '+paymentNames[order.method])
      add('p','Оформлен '+date(order.created))
      if(method&&resume)confirmation(order,price)
      if(order.paidAt)add('p','Дата оплаты — '+date(order.paidAt))
      for(const receipt of order.receipts||[]){
        if(receipt.kind==='refunded')add('p','Возврат подтверждён — '+date(receipt.created))
      }
      const details=add('details',''),summary=document.createElement('summary')
      summary.textContent=terms
      details.append(summary)
      if(method&&resume)add('p',revision(offer),details)
      for(const text of [offer.description,opening,offer.terms]){
        const note=document.createElement('p')
        note.textContent=text
        note.style.whiteSpace='pre-line'
        details.append(note)
      }
      add('p',method&&resume?'В этой версии сообщения не отправляются. Коды входа и данные карты никому не передавай.':'Для поддержки достаточно номера заказа. Данные карты и коды сообщать не нужно.')
      if(method&&resume&&data.history?.length)priorOrders(data.history)
    }
    const help=add('a','Поддержка')
    help.href=support
    help.rel='noreferrer'
  }
  async function run(action,params,previousPrice){
    if(closed||busy)return
    clearTimeout(boundary)
    busy=true
    const returned=afterReturn&&action==='read'
    if(returned)afterReturn=false
    body.replaceChildren()
    status.textContent=action==='buy'?'Готовим оплату…':action==='refund'?'Отправляем запрос на возврат…':'Проверяем заказ…'
    try{
      // Another tab may already have replaced this closed order. Only
      // refresh the screen. Never repeat a purchase or refund here.
      let data,refreshed=false
      try{data=await request(action,params)}
      catch(error){
        if(closed||action==='read'||![404,409].includes(error.status))throw error
        refreshed=true
        data=await request('read')
      }
      if(returned&&data.order?.status==='pending'){
        data=await request('check',{id:data.order.id})
      }
      if(closed)return
      if(!refreshed&&action==='buy'&&data.order?.status==='pending'&&data.order.url){
        status.textContent='Переходим к оплате…'
        await redirect(secure(data.order.url),data.order)
        if(closed)return
      }
      // The former order still belongs to this user. If only the proposed
      // replacement changed, return to its form with a fresh, empty checkbox.
      if(refreshed&&action==='buy'&&params.replaces&&data.order?.id===params.replaces&&data.reorder?.approval&&data.offer)
        data={offer:data.offer,approval:data.reorder.approval,former:data,started:data.started}
      show(data)
      if(refreshed&&action==='buy'&&!data.order&&data.offer&&data.approval){
        const changed=data.approval!==params.accepted||data.offer.version!==params.version
        const newPrice=cost(data.offer)
        const reason=previousPrice&&previousPrice!==newPrice?'Цена изменилась с '+previousPrice+' до '+newPrice+'.':'Условия изменились.'
        status.textContent=(changed?reason+' Подтверди сумму и условия заново. ':
          'Заказ не создан. Проверь условия и попробуй ещё раз. ')+status.textContent
      }
    }catch{
      if(closed)return
      body.replaceChildren()
      heading.textContent='Мой заказ'
      status.textContent=action==='refund'?'Не удалось проверить возврат. Проверь статус заказа перед повторным запросом.':'Не удалось проверить заказ. Проверь связь и войди снова, если нужно. Не оплачивай повторно.'
      button('Проверить статус',()=>knownId?run('check',{id:knownId}):run('read'))
      if(support)add('a','Поддержка').href=support
    }finally{
      busy=false
      if(!closed&&returned&&resume&&document.activeElement===document.body){
        status.tabIndex=-1
        status.focus({preventScroll:true})
      }else if(!closed&&action!=='read')heading.focus()
    }
  }
  const hide=()=>{
    clearTimeout(boundary)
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
    clearTimeout(boundary)
    window.removeEventListener('pagehide',hide)
    window.removeEventListener('pageshow',refresh)
    root.replaceChildren()
  }
}
