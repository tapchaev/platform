// One account binding per Lab process. Only the website knows its owner.
// No filesystem, browser cookies, VM output or shell environment in this module.
import {randomBytes} from 'node:crypto'

const failure=status=>Object.assign(new Error('Lab account unavailable'),{status})
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const matches=(pattern,value)=>typeof value==='string'&&pattern.test(value)
const knownStatus=value=>[401,403,409].includes(value)?value:503
const manual=['check','verify-restart','verify-shop']
const token=/^[A-Za-z0-9_-]{43}$/
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// Project a limited response, including when a newer website returns extra fields.
function readState(data){
  if(!isRecord(data))throw failure(503)
  const {state,code,expires,pair,profile}=data
  if(state==='off')return {state}
  if(expires!==undefined&&(!Number.isSafeInteger(expires)||expires<=0||expires>=8640000000000000))throw failure(503)
  if(state==='waiting'&&matches(/^[A-Z2-9]{8}$/,code)&&expires!==undefined)return {state,code,expires}
  if(['confirm','active'].includes(state)&&matches(uuid,pair)&&matches(/^[a-zA-Z0-9_-]{5}$/,profile))
    return {state,profile,pair,...expires!==undefined?{expires}:{}}
  throw failure(503)
}

export function createAccountLink({site,fetch:request=globalThis.fetch,now=Date.now}){
  if(site!=='tester'&&(!Number.isSafeInteger(site)||site<1024||site>65535||[58618,58715].includes(site)))
    throw Error('Invalid Lab site')
  const origin=site==='tester'?'https://cyberobarg.ru':'http://127.0.0.1:'+site
  const base=origin+'/api/lab-device/'
  let key=null,state={state:'off'},last,busy=false
  function reset(){
    key=null
    state={state:'off'}
    last=undefined
  }
  function view(){
    if(state.expires!==undefined&&state.expires<=now())reset()
    const out={state:state.state}
    if(state.expires!==undefined)out.expires=state.expires
    if(state.state==='waiting')out.code=state.code
    if(state.profile!==undefined)out.profile=state.profile
    if(last)out.last={...last}
    return out
  }
  async function send(op,owner,fields={}){
    let res
    try{
      res=await request(base+op,{
        method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
        headers:{'Content-Type':'application/json','X-Lab-Version':'1'},
        signal:AbortSignal.timeout(3500),body:JSON.stringify({key:owner,...fields})
      })
    }catch{throw failure(503)}
    if(!res?.ok){
      try{await res?.body?.cancel()}catch{}
      throw failure(knownStatus(res?.status))
    }
    try{return await res.json()}catch{throw failure(503)}
  }
  async function manage(action){
    if(!['start','refresh','confirm','unlink'].includes(action))throw failure(400)
    if(busy)throw failure(409)
    view()
    if(action==='start'&&state.state==='waiting')return view()
    if(action==='confirm'&&state.state!=='confirm'||action==='start'&&state.state!=='off')throw failure(409)
    if(!key&&action!=='start')return view()
    if(action==='start'){
      reset()
      key=randomBytes(32).toString('base64url')
    }
    const owner=key,previous=state
    // Detach immediately even if the course is temporarily unavailable.
    if(action==='unlink')reset()
    busy=true
    try{
      const data=await send(action,owner,action==='confirm'?{pair:previous.pair}:{})
      const next=readState(data)
      if(action==='unlink')return view()
      if(owner!==key)throw failure(409)
      if(next.state==='off')reset()
      else{
        // A refresh may recover a lost confirmation response, but may never
        // approve a different profile or jump directly from a code to active.
        if(action==='start'&&next.state!=='waiting'||
           previous.pair&&(next.pair!==previous.pair||next.profile!==previous.profile)||
           next.state==='active'&&previous.pair!==next.pair||
           previous.state==='active'&&next.state!=='active')throw failure(409)
        state=next
      }
      return view()
    }catch(error){
      const status=knownStatus(error?.status)
      if(key===owner&&(action==='start'||status===401||status===409))reset()
      throw failure(status)
    }finally{busy=false}
  }

  // The trusted agent supplies lesson, run and live. The catalogue can only
  // request pairing operations. It cannot provide a result or an endpoint.
  async function check(lesson,action,run,live){
    if(!manual.includes(action))return run()
    const {n,id,restartCheck}=lesson
    // For restart tasks a plain check only prepares the actual verification.
    const expected=restartCheck?(n===49?'verify-shop':'verify-restart'):'check'
    last=undefined
    if(action!==expected)return run()
    const keys=Object.keys(lesson.checks)
    const active=view().state==='active'
    const owner=key,pair=state.pair
    const current=()=>view().state==='active'&&key===owner&&state.pair===pair
    if(!active){
      last={n,status:'closed'}
      return run()
    }
    function failed(error){
      if(!current())return
      const status=knownStatus(error?.status)
      if(status===401)reset()
      last={n,status:status===503?'offline':'closed'}
    }
    let ticket
    try{
      const begin=await send('begin',owner,{n,id,action})
      if(!matches(token,begin?.ticket))throw failure(503)
      ticket=begin.ticket
    }catch(error){failed(error)}
    // A site failure has no effect on the local check. A VM error must still
    // reach the existing agent error handler, without submitting a result.
    const result=await run()
    if(!ticket||!current())return result
    try{
      const passed=result?.passed
      if(result?.installing!==false||!Array.isArray(passed)||!keys.length||
         new Set(passed).size!==passed.length||!passed.every(k=>keys.includes(k))||
         restartCheck&&passed.length===keys.length&&result.verified!==true)throw failure(503)
      const accepted=keys.filter(k=>passed.includes(k))
      if(await live(result)!==true)throw failure(503)
      if(!current())return result
      const data=await send('result',owner,{ticket,passed:accepted})
      if(!current())return result
      const allowed=accepted.length===keys.length?['review','confirmed']:['partial']
      if(!allowed.includes(data?.status))throw failure(503)
      last={n,status:data.status}
    }catch(error){failed(error)}
    return result
  }
  return Object.freeze({site,view,manage,check})
}
