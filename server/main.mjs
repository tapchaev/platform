// Starts the accounts program. Secrets come from files, never from the command line.
import {readFileSync} from 'node:fs'
import {createAccounts,openBase} from './accounts.mjs'

const {SITE='https://cyberobarg.ru',PORT='8090',BASE='/data/accounts.db',SECRETS='/run/secrets/accounts.json'}=process.env
// {"client":"…","secret":"…","pepper":"…"}; losing the pepper means losing every account.
const {client,secret,pepper,consent}=JSON.parse(readFileSync(SECRETS,'utf8'))
const db=openBase(BASE)
const server=createAccounts({db,site:SITE,client,secret,pepper,consent})
server.listen(Number(PORT),()=>console.log('accounts: port '+PORT))
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{
  server.close(()=>{db.close();process.exit(0)})
  server.closeIdleConnections()
})
