// A consistent copy of the accounts base while the program keeps working.
// Usage: node server/copy.mjs /data/accounts.db /copy/accounts.db
import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'

const [from,to]=process.argv.slice(2)
if(!from||!to||existsSync(to))throw Error('copy.mjs: a base and a new file are required')
const db=new DatabaseSync(from,{readOnly:true})
db.prepare('VACUUM INTO ?').run(to)
db.close()
const copy=new DatabaseSync(to,{readOnly:true})
const {integrity_check:state}=copy.prepare('PRAGMA integrity_check').get()
if(state!=='ok')throw Error('copy.mjs: '+state)
console.log('accounts: '+copy.prepare('SELECT count(*) n FROM users').get().n)
copy.close()
