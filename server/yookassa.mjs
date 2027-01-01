// Test stores only. The network sandbox supports cards and YooMoney.
// https://yookassa.ru/developers/payment-acceptance/testing-and-going-live/testing
import {createHash} from 'node:crypto'

const origin='https://yoomoney.ru'
const source='cyberobarg-ext'
const testMethods=['bank_card','yoo_money']
const localMethods=[...testMethods,'sbp','sberbank','tinkoff_bank','alfa_pay']
const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value)
function check(ok){
  if(!ok)throw Error('ЮKassa: проверка тестовой операции не пройдена')
}
function money(n){
  check(Number.isSafeInteger(n)&&n>=100&&n<=70000000)
  return {value:Math.floor(n/100)+'.'+String(n%100).padStart(2,'0'),currency:'RUB'}
}
function amount(obj){
  check(obj?.currency==='RUB'&&typeof obj.value==='string'&&/^\d{1,8}\.\d\d$/.test(obj.value))
  const n=Number(obj.value.replace('.',''))
  check(Number.isSafeInteger(n))
  return n
}
// A timestamp without a zone would use the host's local clock. Date.parse
// also normalizes e.g. February 29 on a non-leap year to March 1.
function timestamp(text){
  if(typeof text!=='string'||!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(text))return NaN
  const ymd=text.slice(0,10),day=Date.parse(ymd+'T00:00:00Z')
  if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==ymd)return NaN
  return Date.parse(text)
}
function time(text){
  const n=timestamp(text)
  check(n>0)
  return n
}
function validRefund(r,p){
  check(validId(r.id)&&r.payment_id===p.id&&amount(r.amount)===amount(p.amount)&&r.status==='succeeded')
  return {refund:r.id,refundedAt:time(r.created_at),status:'refunded'}
}
function matchesOrder(payment,input){
  return ['id','attempt','product','merchant','amount','currency','capture'].every(key=>payment[key]===input[key])
}

export function createYooKassa({db,shopId,key,returnUrl,fetch:send=globalThis.fetch,method='bank_card',shopCreatedAt,now=Date.now}){
  check(typeof shopId==='string'&&/^\d+$/.test(shopId)&&typeof key==='string'&&/^test_[\w-]+$/.test(key))
  const back=new URL(returnUrl)
  check(!back.username&&!back.password&&(back.protocol==='https:'||
    back.protocol==='http:'&&['127.0.0.1','localhost'].includes(back.hostname)))
  const smart=method==='smart',local=send!==globalThis.fetch
  check(smart||method==='bank_card'||method==='sbp'&&local)
  const supported=smart?(local?localMethods:testMethods):[method]
  let methods=smart?null:supported
  const authorization='Basic '+Buffer.from(shopId+':'+key).toString('base64')
  db.exec(`CREATE TABLE IF NOT EXISTS yoo_requests(
    request TEXT PRIMARY KEY, started INTEGER NOT NULL, digest TEXT NOT NULL, remote TEXT
  ) STRICT`)
  const prior=db.prepare('SELECT * FROM yoo_requests WHERE request=?')
  const remember=db.prepare('UPDATE yoo_requests SET remote=? WHERE request=? AND (remote IS NULL OR remote=?)')
  async function api(path,signal,post){
    const headers={Authorization:authorization,Accept:'application/json'}
    if(post){
      headers['Idempotence-Key']=post.key
      headers['Content-Type']='application/json'
    }
    const res=await send('https://api.yookassa.ru/v3/'+path,{
      method:post?'POST':'GET',signal,redirect:'error',headers,body:post?.body
    })
    check(res.ok)
    return res.json()
  }
  async function ready(signal=AbortSignal.timeout(8000)){
    const me=await api('me',signal)
    check(me.test===true&&me.account_id===shopId&&me.status==='enabled')
    const listed=me.payment_methods===undefined?supported:me.payment_methods
    check(Array.isArray(listed))
    const enabled=supported.filter(type=>listed.includes(type))
    check(enabled.length>0)
    methods=enabled
  }
  async function list(path,signal){
    const all=[],seen=new Set()
    let cursor=''
    do{
      const query=new URLSearchParams({limit:'100'})
      if(cursor)query.set('cursor',cursor)
      const page=await api(path+(path.includes('?')?'&':'?')+query,signal)
      check(page.type==='list'&&Array.isArray(page.items))
      all.push(...page.items)
      cursor=page.next_cursor
      check(cursor===undefined||typeof cursor==='string'&&cursor.length>0&&!seen.has(cursor))
      seen.add(cursor)
    }while(cursor)
    return all
  }
  // The key expires at the provider after 24 hours. Never start a second
  // operation when an old response was lost or the request body changed.
  async function post(path,id,data,signal){
    check(validId(id))
    await ready(signal)
    const body=JSON.stringify(data)
    const digest=createHash('sha256').update(shopId+path+body).digest('hex')
    db.prepare('INSERT OR IGNORE INTO yoo_requests VALUES(?,?,?,NULL)').run(id,now(),digest)
    const row=prior.get(id),age=now()-row.started
    check(row.digest===digest&&age>=0&&age<23*3600000)
    if(row.remote){
      const saved=await api(path+'/'+row.remote,signal)
      check(saved.id===row.remote)
      return saved
    }
    const result=await api(path,signal,{key:id,body})
    check(validId(result.id)&&remember.run(result.id,id,result.id).changes===1)
    return result
  }
  async function getPayment(id,signal){
    check(validId(id))
    const result=await api('payments/'+id,signal)
    check(result.id===id)
    return result
  }
  async function payment(p,signal){
    const m=p.metadata
    check(p.test===true&&p.recipient?.account_id===shopId&&
      validId(p.id)&&m?.source===source&&validId(m.attempt)&&validId(m.order_id)&&typeof m.product==='string')
    const result={id:m.order_id,attempt:m.attempt,product:m.product,merchant:shopId,amount:amount(p.amount),
      currency:p.amount.currency,payment:p.id,capture:true}
    if(!methods)await ready(signal)
    // The hosted page can offer a retry with a different method until capture.
    if(smart&&p.payment_method===undefined)check(p.status==='pending'||p.status==='canceled')
    else{
      check(methods.includes(p.payment_method?.type))
      result.method=p.payment_method.type
    }
    if(p.status==='pending'&&p.paid===false){
      const link=p.confirmation?.confirmation_url
      if(link){
        check(typeof link==='string'&&p.confirmation.type==='redirect')
        const url=new URL(link)
        check(url.protocol==='https:'&&url.origin===origin&&!url.username&&!url.password)
        result.url=url.href
      }
      return {...result,status:'pending'}
    }
    if(p.status==='canceled'&&p.paid===false)return {...result,status:'cancelled'}
    check(p.status==='succeeded'&&p.paid===true)
    result.paidAt=time(p.captured_at)
    if(p.created_at!==undefined)check(time(p.created_at)<=result.paidAt)
    if(p.refunded_amount&&amount(p.refunded_amount)>0){
      check(amount(p.refunded_amount)===result.amount)
      const refunds=await list('refunds?payment_id='+p.id,signal)
      const done=refunds.filter(r=>r.payment_id===p.id&&r.status==='succeeded')
      check(done.length===1)
      return {...result,...validRefund(done[0],p)}
    }
    return {...result,status:'paid'}
  }
  async function find(attempt,signal){
    const row=prior.get(attempt)
    const order=db.prepare('SELECT payment FROM orders WHERE attempt=?').get(attempt)
    let id=order?.payment||row?.remote
    if(!id){
      if(!row)return null
      const matches=(await list('payments',signal)).filter(p=>p.metadata?.attempt===attempt)
      check(matches.length<=1)
      if(!matches.length){
        check(now()-row.started<23*3600000)
        return null
      }
      id=matches[0].id
    }
    const result=await payment(await getPayment(id,signal),signal)
    check(result.attempt===attempt)
    if(row)check(remember.run(id,attempt,id).changes===1)
    return result
  }
  async function create(input,signal){
    check(input.capture===true&&input.currency==='RUB'&&input.merchant===shopId)
    const p=await post('payments',input.attempt,{
      amount:money(input.amount),capture:true,payment_method_data:smart?undefined:{type:method},
      confirmation:{type:'redirect',return_url:back.href},
      description:'Тестовый предзаказ CyberObarg '+input.id,
      metadata:{source,order_id:input.id,product:input.product,attempt:input.attempt}
    },signal)
    // An immediate success also requires a fresh authenticated lookup.
    const result=await payment(p.status==='pending'?p:await getPayment(p.id,signal),signal)
    check(matchesOrder(result,input))
    return result
  }
  async function refund(input,signal){
    const p=await getPayment(input.payment,signal),base=await payment(p,signal)
    check(base.status==='paid'&&matchesOrder(base,input)&&(input.method===undefined||base.method===input.method))
    const r=await post('refunds',input.request,{payment_id:p.id,amount:money(input.amount)},signal)
    if(r.status==='pending')return {status:'pending'}
    const verified=await api('refunds/'+r.id,signal)
    check(verified.id===r.id&&verified.payment_id===p.id&&amount(verified.amount)===base.amount)
    if(verified.status==='canceled')return {...base,request:input.request,refund:r.id,status:'refund_failed'}
    return {...base,request:input.request,...validRefund(verified,p)}
  }
  async function findRefund(request,signal){
    const row=prior.get(request)
    if(!row)return null
    const order=db.prepare('SELECT payment FROM orders JOIN refunds ON orders.id=refunds.sale WHERE request=?').get(request)
    check(order?.payment)
    const p=await getPayment(order.payment,signal)
    const base=await payment(p,signal)
    // payment() has already matched one completed full refund to this
    // payment. Earlier canceled requests cannot reverse that result.
    if(base.status==='refunded')return {...base,request}
    let r
    if(row.remote){
      r=await api('refunds/'+row.remote,signal)
      check(r.id===row.remote)
    }else{
      const replies=await list('refunds?payment_id='+p.id,signal)
      check(replies.length<=1)
      if(!replies.length){
        check(now()-row.started<23*3600000)
        return null
      }
      r=replies[0]
    }
    check(r.payment_id===p.id&&validId(r.id))
    check(amount(r.amount)===base.amount)
    if(r.status==='canceled')return {...base,request,refund:r.id,status:'refund_failed'}
    if(r.status!=='succeeded')return {status:'pending'}
    return {...base,request,...validRefund(r,p)}
  }
  async function verify({raw},signal){
    let event
    try{event=JSON.parse(raw.toString('utf8'))}catch{return null}
    const obj=event?.object
    if(event?.type!=='notification'||!validId(obj?.id))return null
    let p
    if(event.event==='refund.succeeded'){
      const r=await api('refunds/'+obj.id,signal)
      if(r.id!==obj.id||r.status!=='succeeded'||obj.status!==r.status||r.payment_id!==obj.payment_id)return null
      p=await getPayment(r.payment_id,signal)
      // The payment summary can lag behind the verified refund resource.
      const base=await payment(p,signal)
      check(base.status==='paid'||base.status==='refunded'&&base.refund===r.id)
      return {...base,...validRefund(r,p)}
    }else{
      if(!['payment.succeeded','payment.canceled'].includes(event.event))return null
      p=await getPayment(obj.id,signal)
      if(event.event!=='payment.'+p.status||obj.status!==p.status)return null
    }
    // This is the authenticated, current payment, not a notification body.
    // A second read may fail after this one has already confirmed a refund.
    return payment(p,signal)
  }
  async function ledger(scope,signal){
    await ready(signal)
    check(scope.merchant===shopId)
    const entries=[]
    const refunds=new Map()
    for(const r of await list('refunds',signal)){
      check(validId(r.payment_id)&&validId(r.id))
      if(!refunds.has(r.payment_id))refunds.set(r.payment_id,[])
      refunds.get(r.payment_id).push(r)
    }
    let consistent=true
    for(const p of await list('payments',signal)){
      if(p.metadata?.source!==source||p.metadata.product!==scope.product)continue
      const entry=await payment(p,signal),related=refunds.get(p.id)||[]
      const active=related.filter(r=>r.status!=='canceled')
      if(entry.status==='refunded'){
        if(active.length!==1||active[0].id!==entry.refund||validRefund(active[0],p).refundedAt!==entry.refundedAt)consistent=false
      }else if(active.length)consistent=false
      entries.push({...entry,refundAbsent:related.length===0})
    }
    // The payments list only covers three years. Absence outside this window
    // must not unlock an old backup. Require a known shop creation date.
    const since=timestamp(shopCreatedAt)
    const complete=consistent&&since>0&&since<=now()&&now()-since<1095*86400000
    return {...scope,complete,entries}
  }
  return {ready,create,find,refund,findRefund,verify,ledger,checkoutOrigin:origin}
}
