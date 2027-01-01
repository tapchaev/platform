// Private HTTP integration rehearsal. No CLI, network transports, public document root,
// account shared by visitors, in-band mail code or customer-operated bank decision.
import {randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {join} from 'node:path'
import {checkPair} from '../tools/mvp-pair.mjs'
import {createAccounts,openBase} from './accounts.mjs'
import {coursePreview} from './course-preview.mjs'
import {createOrders} from './orders.mjs'
import {createLabAccount} from './lab-account.mjs'
import {listenOnLoopback,openRehearsal} from './course-files.mjs'
import {restoreAccounts} from './restore-accounts.mjs'
import {pastLessons} from './past-lessons.mjs'
import {createYooKassa} from './yookassa.mjs'

const random=()=>randomBytes(32).toString('base64url')
const relative=send=>(url,options)=>{
  const {pathname,search}=new URL(url)
  return send(pathname+search,options)
}

// Supply the receipt saved by the trusted builder separately from the immutable
// candidate package. All three callbacks belong to the in-process test harness.
export async function startCourseStand({root,expected,identity,deliver,bank,store,reference,now:clock=Date.now,...extra}={}){
  if(typeof root!=='string'||!root||!expected?.sha256||Object.keys(extra).length||
    ![identity,deliver,bank,clock].every(fn=>typeof fn==='function'&&fn!==globalThis.fetch))
    throw Error('Invalid local course configuration')
  const now=()=>{
    const time=clock()
    if(!Number.isSafeInteger(time)||time<=0||!Number.isFinite(new Date(time).getTime()))
      throw Object.assign(Error('Invalid clock'),{status:503})
    return time
  }
  checkPair(root,expected,{rehearsal:true})
  const course=coursePreview({free:join(root,'free','web'),full:join(root,'full','web'),now})
  const host='127.0.0.1',merchant='100500'
  let authority,api
  const server=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    // Same-site form POST needs its Origin for the consent check.
    // The following cross-site navigation must not receive the course URL.
    res.setHeader('Referrer-Policy','same-origin')
    if(!api||req.headers.host!==authority||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\')){
      res.writeHead(403)
      return res.end()
    }
    api.emit('request',req,res)
  })
  // Only an opaque handle issued by this process can select disposable files.
  // Neither environment variables nor callers can supply a filesystem path.
  let state
  try{
    state=store===undefined?{db:openBase(':memory:'),pepper:random()}:openRehearsal(store)
    if(reference!==undefined&&store===undefined)throw Error()
  }catch{state?.db.close();throw Error('Invalid local course configuration')}
  const {db,pepper,shopCreatedAt}=state
  const close=async()=>{
    await new Promise(resolve=>server.close(resolve))
    api?.close()
    db.close()
  }
  try{
    await listenOnLoopback(server,db)
    authority=host+':'+server.address().port
    const site='http://'+authority
    const provider=createYooKassa({db,shopId:merchant,key:'test_fixture',method:'smart',now,shopCreatedAt,
      returnUrl:site+'/#/order?return=1',fetch:relative(bank)})
    await provider.ready()
    const orders=createOrders({db,merchant,offer:course.offer,change:course.change,provider,now,
      requireAcceptance:true,allowRepeat:true})
    const past=pastLessons({db,now})
    const lab=createLabAccount({db,now,access:user=>orders.access(user,course.offer.product)==='open'})
    if(reference!==undefined){
      const source=openRehearsal(reference)
      try{
        if(source.pepper!==pepper||!orders.recovering())throw Error('Invalid rehearsal reference')
        await restoreAccounts({db,orders,latest:source.db})
      }finally{source.db.close()}
    }
    api=createAccounts({db,orders,site,past:past.read,lab,oauth:site,login:site,fetch:relative(identity),
      client:'stand',secret:random(),pepper,cookieScope:'stand'+server.address().port+'-',
      sessionChoice:true,consent:course.consent,now,serveCourse:course.serve,
      sendCode(to,code){
        if(!to.endsWith('@example.test'))throw Error('Local mailbox required')
        return deliver(to,code)
      }})
    return {site,close,pastOperator:past.operator,labOperator:lab.operator}
  }catch(error){await close();throw error}
}
