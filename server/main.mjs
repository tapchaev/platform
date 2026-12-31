// Starts the accounts program. Secrets come from files, never from the command line.
import {readFileSync} from 'node:fs'
import {createAccounts,openBase} from './accounts.mjs'
import {postbox} from './mail.mjs'

const {SITE='https://cyberobarg.ru',PORT='8090',BASE='/data/accounts.db',SECRETS='/run/secrets/accounts.json'}=process.env
// Login stays unavailable until consent.version and consent.text are configured.
// Losing the pepper means losing every account.
const {client,secret,pepper,consent,mail}=JSON.parse(readFileSync(SECRETS,'utf8'))
const db=openBase(BASE)
const server=createAccounts({db,site:SITE,client,secret,pepper,consent,sessionChoice:true,sendCode:mail?postbox(mail):undefined})
server.listen(Number(PORT),()=>console.log('accounts: port '+PORT))
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{
  server.close(()=>{db.close();process.exit(0)})
  server.closeIdleConnections()
})
