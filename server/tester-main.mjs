import {readFileSync} from 'node:fs'
import {openTesterStore} from './tester-store.mjs'
import {createTesterSite} from './tester-site.mjs'

// Mounted by the pilot playbook. Never fall back to a real login provider,
// another database, a preview, or an unlimited enrollment campaign.
const {pepper,settings}=JSON.parse(readFileSync('/run/secrets/accounts.json','utf8'))
if(settings?.campaign!=='pilot-2027'||settings.limit!==5)throw Error('Incorrect pilot cohort')
const db=openTesterStore('/data',settings.campaign,settings.limit)
const server=createTesterSite({site:'https://cyberobarg.ru',db,pepper,settings,
  free:'/app/free/web',full:'/app/full/web'})
server.listen(8090,()=>console.log('tester profiles ready'))
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{
  server.close(()=>{db.close();process.exit(0)})
  server.closeIdleConnections()
})
