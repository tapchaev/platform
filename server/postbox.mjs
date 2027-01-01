// https://yandex.cloud/ru/docs/iam/operations/iam-token/create-for-sa
// One sender per accounts process. Only this process holds the IAM cache and quotas.
import {constants,createPrivateKey,createPublicKey,sign} from 'node:crypto'
import {postboxTransport} from './mail.mjs'

const iam='https://iam.api.cloud.yandex.net/iam/v1/tokens'
const hour=3600000,day=24*hour
const fields=['id','service_account_id','private_key','public_key','key_algorithm','created_at','description','last_used_at']
const record=(value,allowed)=>value&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).every(key=>allowed.includes(key))
const identifier=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,49}$/.test(value)
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
const timestamp=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/

function signingKey(config){
  // Parse the authorized-key JSON exported by yc. Do not retain the raw PEM.
  try{
    if(!record(config,['from','serviceAccount'])||!record(config.serviceAccount,fields))throw Error()
    const {id,service_account_id,private_key,public_key,key_algorithm}=config.serviceAccount
    if(!identifier(id)||!identifier(service_account_id)||typeof private_key!=='string')throw Error()
    // The optional yc metadata line must name the same signing key.
    const header=private_key.match(/^PLEASE DO NOT REMOVE THIS LINE! Yandex\.Cloud SA Key ID ([\w-]+)\r?\n/)
    if(header&&header[1]!==id)throw Error()
    const pem=private_key.slice(header?.[0].length??0)
    if(!/^-----BEGIN (?:RSA )?PRIVATE KEY-----\r?\n/.test(pem))throw Error()
    const key=createPrivateKey(pem)
    const bits=key.asymmetricKeyDetails?.modulusLength
    if(key.asymmetricKeyType!=='rsa'||![2048,4096].includes(bits)||
       key_algorithm!==undefined&&key_algorithm!=='RSA_'+bits)throw Error()
    if(public_key!==undefined){
      if(typeof public_key!=='string'||!public_key.startsWith('-----BEGIN PUBLIC KEY-----'))throw Error()
      const supplied=createPublicKey(public_key)
      // Check the type before comparing. Otherwise Node 24 can retain a
      // different-key-types error when the next valid file is opened.
      if(supplied.asymmetricKeyType!=='rsa'||!createPublicKey(key).equals(supplied))throw Error()
    }
    return {key,kid:id,iss:service_account_id}
  }catch{throw Error('invalid Postbox configuration')}
}

async function exchange({key,kid,iss},fetch,now){
  const iat=Math.floor(now()/1000)
  const data=encode({alg:'PS256',typ:'JWT',kid})+'.'+encode({iss,aud:iam,iat,exp:iat+300})
  const signature=sign('sha256',Buffer.from(data),{key,padding:constants.RSA_PKCS1_PSS_PADDING,
    saltLength:constants.RSA_PSS_SALTLEN_DIGEST})
  const response=await fetch(iam,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jwt:data+'.'+signature.toString('base64url')}),
    redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!response.ok){
    await response.body?.cancel()
    throw Object.assign(Error(),{status:response.status})
  }
  const {iamToken,expiresAt}=await response.json()
  const at=now(),expires=Date.parse(expiresAt)
  if(typeof iamToken!=='string'||!/^[!-~]+$/.test(iamToken)||typeof expiresAt!=='string'||!timestamp.test(expiresAt)||
     !Number.isFinite(expires)||expires<=at+8000)throw Error()
  // Ask for a new token on demand, at most an hour apart during active use.
  const margin=Math.max(8000,Math.min(60000,(expires-at)/10))
  return {value:iamToken,refresh:Math.min(at+hour,expires-margin)}
}

export function createPostboxSender(config,{fetch=globalThis.fetch,now=Date.now}={}){
  const credentials=signingKey(config)
  if(typeof now!=='function')throw Error('invalid Postbox configuration')
  const requests=[]
  let cached,pending=false,next=0
  async function token(){
    const at=now()
    while(requests.length&&requests[0]<=at-day)requests.shift()
    // Reserve admission before yielding. Slow IAM responses cannot release a burst.
    if(pending||at<next||requests.length>=200)throw Object.assign(Error(),{status:429})
    next=at+1000
    if(!cached||at>=cached.refresh){
      pending=true
      try{cached=await exchange(credentials,fetch,now)}finally{pending=false}
    }
    // Count attempts at actual dispatch, including ambiguous delivery failures.
    const sent=now()
    requests.push(sent)
    next=sent+1000
    return cached.value
  }
  function invalidate(value){
    // A late rejection must not evict a newer token or retry an email.
    if(cached?.value===value)cached=undefined
  }
  return postboxTransport({from:config.from,fetch,token,invalidate})
}
