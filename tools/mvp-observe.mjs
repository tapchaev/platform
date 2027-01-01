// One rehearsal per invocation. No target URL, account configuration, scheduler or sender.
import {pathToFileURL} from 'node:url'
import {startPreview} from '../server/account-preview.mjs'
import {coursePreview} from '../server/course-preview.mjs'
import {hash,lesson,readPair} from './mvp-edition.mjs'

// Swap the static handler only. Sessions, purchases and progress always come
// from the same temporary account service, even when returning to an older pair.
export async function openRehearsal(pair,{now=Date.now,opens=now()+60000}={}){
  function prepare({free,full}){
    const {guest,paid}=readPair({free,full})
    if(guest.rehearsal)throw Error('Separate bank test edition')
    return {guest,paid,course:coursePreview({free,full,now,opens})}
  }
  let live=prepare(pair)
  const app=await startPreview({port:0,course:{...live.course,serve:(...args)=>live.course.serve(...args)}})
  return {
    site:app.site,close:app.close,
    release:()=>({free:live.guest.id,full:live.paid.id}),
    switchTo:pair=>{live=prepare(pair)},
    observe:options=>observeOnce(app.site,live.guest,options)
  }
}

async function observeOnce(site,expected,{transport=fetch,timeout=3000}={}){
  const checks=[]
  async function check(name,run){
    const start=performance.now(),signal=AbortSignal.timeout(timeout)
    let result='invalid'
    async function get(path,status=200,options={}){
      const response=await transport(site+path,{...options,signal,redirect:'manual',cache:'no-store'})
      if(response.status!==status){
        result='http-'+response.status
        await response.body?.cancel()
        return null
      }
      return response
    }
    try{
      if(await run(get))result='ok'
    }catch(error){
      if(signal.aborted)result='timeout'
      else if(!(error instanceof SyntaxError)&&!result.startsWith('http-'))result='network'
    }
    checks.push({name,ok:result==='ok',result,ms:Math.round(performance.now()-start)})
  }
  const type=(response,mime)=>response?.headers.get('content-type')?.split(';')[0]===mime
  async function json(get,path){
    const response=await get(path)
    if(type(response,'application/json'))return response.json()
    await response?.body?.cancel()
  }
  await check('site',async get=>{
    const response=await get('/')
    return response&&hash(Buffer.from(await response.arrayBuffer()))===expected.index&&type(response,'text/html')
  })
  for(const [name,path] of [['school',expected.school],['course',expected.course],['lesson',expected.chapter]]){
    await check(name,async get=>{
      const response=await get('/'+path)
      if(!response)return false
      const bytes=Buffer.from(await response.arrayBuffer())
      return path.includes('-'+hash(bytes).slice(0,20)+'.')&&
        (name==='lesson'?type(response,'application/json')&&lesson(JSON.parse(bytes)):type(response,'text/javascript'))
    })
  }
  await check('api',async get=>(await json(get,'/api/healthz'))?.ok===true)
  await check('ready',async get=>(await json(get,'/api/readyz'))?.ok===true)
  await check('profile',async get=>(await json(get,'/api/me'))?.in===false)
  await check('login',async get=>{
    const policy=await json(get,'/api/consent')
    if(typeof policy?.version!=='string'||!policy.version||typeof policy.digest!=='string'||!policy.digest)return false
    const response=await get('/api/login',303,{method:'POST',headers:{origin:site},
      body:new URLSearchParams({consent:policy.version,digest:policy.digest})})
    if(!response)return false
    await response.body?.cancel()
    const location=response.headers.get('location')
    if(!location||!URL.canParse(location))return false
    const target=new URL(location)
    return target.origin===site&&!target.username&&!target.password&&target.pathname==='/authorize'&&
      target.searchParams.get('redirect_uri')===site+'/api/login/done'&&!!target.searchParams.get('state')&&
      target.searchParams.get('code_challenge_method')==='S256'&&!!target.searchParams.get('code_challenge')
  })
  await check('access',async get=>{
    const response=await get('/full/',401)
    await response?.body?.cancel()
    return !!response
  })
  return checks
}

export function changes(previous,current){
  const prior=new Map(previous.map(item=>[item.name,item.ok]))
  return current.filter(item=>item.ok?prior.get(item.name)===false:prior.get(item.name)!==false)
    .map(({name,ok,result,ms})=>({name,state:ok?'recovered':'failure',result,ms}))
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  let app
  try{
    if(process.argv.length!==2)throw Error()
    app=await openRehearsal({free:process.env.MVP_FREE_WEB,full:process.env.MVP_FULL_WEB})
    const checks=await app.observe()
    const alerts=changes([],checks)
    console.log(JSON.stringify({release:app.release(),checks,alerts}))
    if(alerts.length)process.exitCode=1
  }catch{
    console.error('Укажите MVP_FREE_WEB и MVP_FULL_WEB из одной локальной сборки с PAIR.json. Адрес сайта не принимается.')
    process.exitCode=1
  }finally{await app?.close()}
}
