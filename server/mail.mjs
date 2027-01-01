// Passwordless sign-in for the single-process accounts service. Only a
// provider-specific identifier reaches SQLite. A restart expires all codes.
import {createHmac,randomBytes,randomInt,timingSafeEqual} from 'node:crypto'
import {domainToASCII} from 'node:url'
import {readFileSync} from 'node:fs'

const minute=60000,maxActive=5000
function address(value){
  if(typeof value!=='string'||value.length>254||/[\s\p{C}]/u.test(value))return
  const [name,host,...extra]=value.split('@')
  if(!name||name.length>64||!host||extra.length||/[^a-z0-9.!#$%&'*+/=?^_`{|}~-]/i.test(name)||
    /(^\.|\.$|\.\.)/.test(name)||/[^\p{L}\p{M}\p{N}.-]/u.test(host))return
  const domain=domainToASCII(host).toLowerCase()
  if(!domain.includes('.')||!/[a-z]/.test(domain.split('.').at(-1))||
    !domain.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)))return
  const mailbox=name+'@'+domain
  if(mailbox.length<=254)return mailbox
}

export function createMail({sendCode,demoMail,site,pepper,now}){
  if(demoMail&&(sendCode||!/^http:\/\/127\.0\.0\.1:\d+$/.test(site)))throw Error('demo mail requires isolated loopback')
  if(!sendCode&&!demoMail)return null
  const secret=randomBytes(32)
  const digest=(key,code)=>createHmac('sha256',secret).update(key).update(code).digest()
  const records=new Map(),addresses=new Map(),recent=new Map()
  function prune(){
    const at=now()
    for(const [key,row] of records)if(row.expires<=at)records.delete(key)
    for(const [id,r] of addresses)if(r.until<=at&&r.next<=at&&!records.has(r.key))addresses.delete(id)
    for(const [key,until] of recent)if(until<=at)recent.delete(key)
  }
  function signedIn(session){
    prune()
    if(recent.size<maxActive)recent.set(session,now()+15*minute)
  }
  const fresh=key=>(recent.get(key)||0)>now()
  async function issue(value,{session,temporary}){
    const to=address(value)
    if(!to||demoMail&&!to.endsWith('@example.test'))return {status:400}
    const id='mail.'+createHmac('sha256',pepper).update('mail\0'+to).digest('base64url')
    prune()
    const at=now(),old=addresses.get(id)
    const n=old?.until>at?old.n:0
    if(old?.next>at||n>=5||!old&&addresses.size>=maxActive)return {status:429}
    if(old)records.delete(old.key)
    const key=randomBytes(32).toString('base64url')
    const code=String(randomInt(1000000)).padStart(6,'0')
    // Reserve the cooldown before yielding to the mail provider. Do not retain
    // either a delivery address or a plain code, even when delivery fails.
    addresses.set(id,{key,n:n+1,until:n?old.until:at+10*minute,next:at+minute})
    if(!demoMail)try{await sendCode(to,code)}catch(error){return {status:error?.status===429?429:503}}
    if(addresses.get(id)?.key!==key||at+5*minute<=now())return {status:503}
    records.set(key,{id,session,temporary,expires:at+5*minute,remaining:5,expected:digest(key,code)})
    return {key,...(demoMail?{demoCode:code}:{})}
  }
  function redeem(key,code,session,confirmed){
    const row=records.get(key)
    if(!row||row.expires<=now()){records.delete(key);return {status:400}}
    if(row.session!==session||row.session&&(!confirmed||!fresh(row.session)))return {status:403}
    if(--row.remaining===0)records.delete(key)
    if(typeof code!=='string'||!/^\d{6}$/.test(code)||!timingSafeEqual(row.expected,digest(key,code)))return {status:400}
    records.delete(key)
    return {id:row.id,temporary:row.temporary}
  }
  return {issue,redeem,signedIn,fresh,prune}
}

// The file-based adapter still reads an externally rotated token for each request.
export function postbox({from,tokenFile},send=globalThis.fetch){
  if(!address(from)||typeof tokenFile!=='string'||!tokenFile.startsWith('/'))throw Error('mail sender and token file required')
  return postboxTransport({from,fetch:send,token:()=>readFileSync(tokenFile,'utf8').trim()})
}

// Both IAM sources share a fixed destination and identical message validation.
// A MessageId confirms acceptance by Postbox, not delivery to the mailbox.
export function postboxTransport({from,fetch,token,invalidate}){
  const sender=address(from)
  if(!sender||typeof fetch!=='function'||typeof token!=='function')throw Error('invalid Postbox configuration')
  return async(to,code)=>{
    const recipient=address(to)
    if(!recipient||typeof code!=='string'||!/^\d{6}$/.test(code))throw Error('invalid mail request')
    const text=Data=>({Data,Charset:'UTF-8'})
    const message={FromEmailAddress:sender,Destination:{ToAddresses:[recipient]},Content:{Simple:{
      Subject:text('Код для входа в CyberObarg'),
      Body:{Text:text('Код для входа или привязки почты в CyberObarg — '+code+'. Срок действия 5 минут. Никому не передавай этот код. Если ты не запрашивал код, просто проигнорируй письмо.')}
    }}}
    try{
      const iam=await token()
      if(typeof iam!=='string'||!/^[!-~]+$/.test(iam))throw Error()
      const response=await fetch('https://postbox.cloud.yandex.net/v2/email/outbound-emails',{
        method:'POST',headers:{'Content-Type':'application/json','X-YaCloud-SubjectToken':iam},
        redirect:'error',signal:AbortSignal.timeout(8000),body:JSON.stringify(message)})
      if(!response.ok){
        if(response.status===401||response.status===403)invalidate?.(iam)
        const quota=response.status===400&&(await response.json())?.Code==='LimitExceededException'
        if(response.status!==400)await response.body?.cancel()
        throw Object.assign(Error(),{status:quota?429:response.status})
      }
      const id=(await response.json())?.MessageId
      if(typeof id!=='string'||!id.trim())throw Error()
    }catch(error){
      // Transport failures can contain headers, request bodies or local file paths.
      if(error?.status===429)throw Object.assign(Error('mail rate limit'),{status:429})
      throw Error('mail unavailable')
    }
  }
}
