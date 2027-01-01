import {createAccounts} from './accounts.mjs'
import {createLabAccount} from './lab-account.mjs'
import {createTesters} from './testers.mjs'
import {coursePreview} from './course-preview.mjs'
import {testerConsent} from '../school/owner.mjs'

// One origin and one isolated cohort database. No merchant, simulated
// provider, billing or reading of previous students' personal archives.
export function createTesterSite({site,free,full,db,pepper,settings,now=Date.now}){
  if(site!=='https://cyberobarg.ru'&&!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(site))
    throw Error('Invalid tester origin')
  const {serve}=coursePreview({free,full,testers:true})
  const tester=createTesters({db,pepper,settings,now})
  const lab=createLabAccount({db,now,access:tester.active})
  // Validate Host before application routing. The health path used by Docker
  // is deliberately stateless and does not issue session cookies.
  const allowed=new URL(site).host
  function acceptRequest(req,res){
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('X-Robots-Tag','noindex')
    res.setHeader('Cache-Control','private, no-store')
    if((req.headers.host!==allowed&&!(req.method==='GET'&&['/api/healthz','/api/readyz'].includes(req.url)))||
       !req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\')){
      res.writeHead(403)
      res.end()
      return false
    }
    return true
  }
  return createAccounts({db,site,tester,lab,pepper,now,sessionChoice:true,consent:testerConsent,serveCourse:serve,acceptRequest})
}
