import {createAccounts} from './accounts.mjs'
import {createLabAccount} from './lab-account.mjs'
import {createTesters} from './testers.mjs'
import {coursePreview} from './course-preview.mjs'
import {requireStudentStorage} from './student-store.mjs'
import {testerConsent,studentConsent} from '../school/owner.mjs'

// One origin. Only the invitation database can authorize course files or Lab.
// A separately enabled student database is limited to open lessons and sync.
export function createTesterSite({site,free,full,db,pepper,settings,students,now=Date.now}){
  if(site!=='https://cyberobarg.ru'&&!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(site))
    throw Error('Invalid tester origin')
  if(students!==undefined){
    if(!students||students.db===db||students.pepper===pepper||students.demoMail||
       !Object.keys(students).every(key=>['db','pepper','client','secret','sendCode','fetch'].includes(key))||
       site.startsWith('https:')&&students.fetch!==undefined)throw Error('Invalid student service')
    requireStudentStorage(students.db,students)
    students={...students,consent:studentConsent}
  }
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
  return createAccounts({db,site,tester,lab,students,pepper,now,sessionChoice:true,consent:testerConsent,serveCourse:serve,acceptRequest})
}
