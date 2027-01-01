// Loopback checkout only. No fallback to a network transport.
import {randomUUID} from 'node:crypto'

export function createFixture(now=Date.now){
  const payments=new Map(),refunds=new Map(),requests=new Map()
  const counts={created:0,captured:0,refunded:0}
  const shop={account_id:'100500',status:'enabled',test:true,
    payment_methods:['bank_card','sbp','yoo_money','sberbank','tinkoff_bank','alfa_pay']}
  const error=(status=400)=>Response.json({type:'error',code:'invalid_request'},{status})
  const date=()=>new Date(now()).toISOString()

  function decide(id,success,method){
    const p=payments.get(id)
    if(p?.status!=='pending'||typeof success!=='boolean')return false
    const fixed=p.payment_method?.type
    if(method===undefined)method=fixed||(success?'bank_card':undefined)
    if(method!==undefined){
      if(!shop.payment_methods.includes(method)||fixed&&fixed!==method)return false
      p.payment_method={type:method,saved:false}
    }
    delete p.confirmation
    p.status=success?'succeeded':'canceled'
    if(success){
      p.paid=p.refundable=true
      p.captured_at=date()
      counts.captured++
    }else p.cancellation_details={party:'payment_network',reason:'canceled_by_user'}
    return true
  }

  async function fetch(url,options={}){
    options.signal?.throwIfAborted()
    const {pathname,searchParams}=new URL(url,'https://api.yookassa.ru')
    if((options.method??'GET')==='GET'){
      if(pathname==='/v3/me')return Response.json(shop)
      const match=pathname.match(/^\/v3\/(payments|refunds)(?:\/([\w-]+))?$/)
      if(!match)return error(404)
      const entries=match[1]==='payments'?payments:refunds
      if(match[2])return entries.has(match[2])?Response.json(entries.get(match[2])):error(404)
      const filter=searchParams.get('payment_id')
      return Response.json({type:'list',items:[...entries.values()].filter(item=>!filter||item.payment_id===filter)})
    }
    if(options.method!=='POST')return error(405)
    const key=new Headers(options.headers).get('Idempotence-Key')
    if(!key||key.length>64)return error()
    const previous=requests.get(key)
    if(previous)return previous.path===pathname&&previous.body===options.body?Response.json(previous.result):error(409)
    let data
    try{data=JSON.parse(options.body)}catch{return error()}
    if(data?.amount?.currency!=='RUB'||!/^\d+\.\d{2}$/.test(data.amount.value)||Number(data.amount.value)<=0)return error()
    const id=randomUUID(),result={id,amount:data.amount,created_at:date(),status:'succeeded'}
    if(pathname==='/v3/payments'){
      const fixed=data.payment_method_data?.type
      if(data.capture!==true||data.payment_token!==undefined||data.payment_method_id!==undefined||
         data.payment_method_data!==undefined&&(!['sbp','bank_card'].includes(fixed)||Object.keys(data.payment_method_data).length!==1)||
         data.confirmation?.type!=='redirect'||!data.confirmation.return_url)return error()
      const path=fixed==='sbp'?'/checkout/payments/sbp':'/api-pages/v2/payment-confirm/epl'
      Object.assign(result,{status:'pending',paid:false,refundable:false,test:true,metadata:data.metadata??{},
        recipient:{account_id:shop.account_id},
        confirmation:{type:'redirect',confirmation_url:'https://yoomoney.ru'+path+'?orderId='+id}})
      if(fixed)result.payment_method={type:fixed,saved:false}
      payments.set(id,result)
      counts.created++
    }else if(pathname==='/v3/refunds'){
      const p=payments.get(data.payment_id)
      if(!p?.refundable||p.amount.value!==data.amount.value)return error()
      p.refundable=false
      p.refunded_amount=data.amount
      result.payment_id=p.id
      refunds.set(id,result)
      counts.refunded++
    }else return error(404)
    requests.set(key,{path:pathname,body:options.body,result:structuredClone(result)})
    return Response.json(result)
  }
  return {fetch,decide,counts}
}
