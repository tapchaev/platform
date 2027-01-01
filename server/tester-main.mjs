import {readFileSync} from 'node:fs'
import {openTesterStore} from './tester-store.mjs'
import {createTesterSite} from './tester-site.mjs'
import {openStudentStore} from './student-store.mjs'
import {readStudentConfig} from './student-config.mjs'

// Mounted by the pilot playbook. Never fall back to a real login provider,
// another database, a preview, or an unlimited enrollment campaign.
const {pepper,settings}=JSON.parse(readFileSync('/run/secrets/accounts.json','utf8'))
if(settings?.campaign!=='pilot-2027'||settings.limit!==5)throw Error('Incorrect pilot cohort')
const mode=process.env.REGISTRATION??'off'
if(!['off','students-2027'].includes(mode))throw Error('Unknown registration mode')
const students=mode==='students-2027'?readStudentConfig('/run/secrets/students.json'):undefined
if(students?.pepper===pepper)throw Error('Separate identity keys required')
const db=openTesterStore('/data',settings.campaign,settings.limit)
if(students)students.db=openStudentStore('/students',students)
const server=createTesterSite({site:'https://cyberobarg.ru',db,pepper,settings,students,
  free:'/app/free/web',full:'/app/full/web'})
server.listen(8090,()=>console.log('tester profiles ready'))
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{
  server.close(()=>{students?.db.close();db.close();process.exit(0)})
  server.closeIdleConnections()
})
