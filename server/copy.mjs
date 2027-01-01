// node server/copy.mjs source.db new.db [--restore]
// Always write a separate file. Both a new snapshot and a legacy snapshot
// prepared with --restore must be safe to install without a second command.
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {closeSync,openSync,linkSync,unlinkSync} from 'node:fs'

const [from,to,mode,...extra]=process.argv.slice(2)
if(!from||!to||extra.length||mode!==undefined&&mode!=='--restore')
  throw Error('copy.mjs: a base and a new file are required')
const temp=to+'.'+randomUUID()
closeSync(openSync(temp,'wx',0o600))
try{
  const db=new DatabaseSync(from,{readOnly:true})
  try{db.prepare('VACUUM INTO ?').run(temp)}finally{db.close()}
  const copy=new DatabaseSync(temp)
  let count
  try{
    if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||
       copy.prepare('PRAGMA foreign_key_check').get())throw Error('invalid copy')
    // The existing restore script can install this file directly. No live
    // sessions, pending sign-ins or purchase rights before reconciliation.
    copy.exec(`PRAGMA secure_delete=ON; BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS recovery_lock(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT;
      INSERT OR IGNORE INTO recovery_lock VALUES(1);
      DELETE FROM sessions; DELETE FROM logins;`)
    if(copy.prepare("SELECT 1 FROM sqlite_schema WHERE name='lab_stations'").get())
      copy.exec("DELETE FROM lab_stations; DELETE FROM lab_attempts WHERE status='checking'")
    copy.exec('COMMIT')
    count=copy.prepare('SELECT count(*) n FROM users').get().n
  }finally{copy.close()}
  // Atomic publication without replacing another backup, even during a race.
  linkSync(temp,to)
  console.log('accounts: '+count)
}finally{unlinkSync(temp)}
