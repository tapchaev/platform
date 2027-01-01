// Local preview only. This module is absent from the separate bank rehearsal.
async function startPayment({order,signal,user,current,fallback}){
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
      el('strong',(order.offer.amount/100).toLocaleString('ru-RU')+' ₽')
      el('p','Деньги не спишутся. Вводить реквизиты не нужно.')
      const methods=el('fieldset',''),legend=document.createElement('legend')
      legend.textContent='Способ оплаты'
      methods.append(legend)
      for(const [code,name] of Object.entries(paymentNames)){
        const label=document.createElement('label'),choice=document.createElement('input')
        choice.type='radio'
        choice.name='ob-method'
        choice.value=code
        choice.checked=code==='bank_card'
        label.append(choice,name)
        methods.append(label)
      }
      const close=value=>{
        if(dialog.open)dialog.close()
        dialog.remove()
        signal.removeEventListener('abort',cancel)
        resolve(value)
      }
      const cancel=()=>close(null)
      el('button','Подтвердить оплату').onclick=()=>close({success:true,method:methods.querySelector('input:checked').value})
      el('button','Отменить заказ').onclick=()=>close({success:false})
      dialog.oncancel=e=>{e.preventDefault();cancel()}
      signal.addEventListener('abort',cancel,{once:true})
      document.body.append(dialog)
      dialog.showModal()
      methods.querySelector('input:checked').focus()
    })
  }
  const decision=await bank(order,signal)
  if(!current()||decision===null)return
  const result=await fetch('/api/order/simulate',{method:'POST',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Profile':user},
    body:JSON.stringify({id:order.id,...decision}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])})
  if(!result.ok)throw Error('simulation failed')
  if(!current())return
  history.replaceState(history.state,'','/#/order?return=1'+(fallback?'&'+fallback:''))
  location.reload()
}
