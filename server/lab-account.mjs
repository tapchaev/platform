// A device link authorizes submissions, never grading. A workstation owned by
// the student is not an independent witness. An operator must check each full
// attempt against the actual VM before confirming it. No such route over HTTP.
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'
import {profileKey} from './accounts.mjs'
import {createCourseOutcome} from './course-outcome.mjs'

const minute=60000
const digest=s=>createHash('sha256').update(s).digest('hex')
const token=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(s)
const requireLab=(ok,status=409)=>{
  if(!ok)throw Object.assign(Error('lab'),{status})
}
function shape(value,names){
  requireLab(value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===names.length&&names.every(k=>Object.hasOwn(value,k)),400)
}
function userCode(key,pair){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const value=createHmac('sha256',key).update(pair).digest()
  return Array.from(value.subarray(0,8),n=>chars[n&31]).join('')
}
const checkAction=task=>task.restartCheck?(task.n===49?'verify-shop':'verify-restart'):'check'
const byId=new Map(tasks.map(t=>[t.id,t]))
function matchesTask(row){
  const task=byId.get(row.lesson)
  return task&&task.n===row.n&&row.action===checkAction(task)&&
    row.passed===JSON.stringify(Object.keys(task.checks))
}
function credited(row){
  return row.status==='confirmed'&&row.confirmed>=row.submitted&&row.submitted>=row.started&&
    !!row.reference&&matchesTask(row)
}
const fields={start:[],refresh:[],unlink:[],confirm:['pair'],begin:['id','n','action'],result:['ticket','passed']}

export function createLabAccount({db,now=Date.now,access=()=>false}){
  db.exec(`CREATE TABLE IF NOT EXISTS lab_stations(
    pair TEXT PRIMARY KEY, device TEXT NOT NULL UNIQUE, code TEXT UNIQUE,
    user INTEGER UNIQUE REFERENCES users ON DELETE CASCADE,
    state TEXT NOT NULL CHECK(state IN ('waiting','confirm','active')),
    created INTEGER NOT NULL, expires INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS lab_attempts(
    attempt TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    pair TEXT NOT NULL, ticket TEXT UNIQUE, lesson INTEGER NOT NULL, n INTEGER NOT NULL,
    action TEXT NOT NULL, started INTEGER NOT NULL, submitted INTEGER, passed TEXT,
    status TEXT NOT NULL CHECK(status IN ('checking','partial','review','confirmed')),
    confirmed INTEGER, reference TEXT UNIQUE
  ) STRICT;
  CREATE INDEX IF NOT EXISTS lab_history ON lab_attempts(user,lesson,submitted);
  CREATE INDEX IF NOT EXISTS lab_pending ON lab_attempts(started) WHERE status='checking';
  CREATE INDEX IF NOT EXISTS lab_expiry ON lab_stations(expires)`)
  const owner=db.prepare('SELECT id,who,created FROM users WHERE id=?')
  const paired=db.prepare('SELECT * FROM lab_stations WHERE user=?')
  const deviceByKey=db.prepare('SELECT * FROM lab_stations WHERE device=?')
  const hasLock=db.prepare("SELECT 1 FROM sqlite_schema WHERE name='recovery_lock' AND type='table'")
  const posted=db.prepare(`SELECT attempt,lesson,n,action,started,submitted,passed,status,confirmed,reference
    FROM lab_attempts WHERE user=? AND submitted IS NOT NULL ORDER BY submitted DESC,rowid DESC`)
  const verified=db.prepare("SELECT * FROM lab_attempts WHERE user=? AND status='confirmed'")
  const outcome=createCourseOutcome({db,readVerifiedWorks:user=>verified.all(user).filter(credited).map(row=>row.lesson)})
  const trials=new Map()
  function transaction(work){
    db.exec('BEGIN IMMEDIATE')
    try{
      const at=now()
      requireLab(Number.isSafeInteger(at)&&at>0,503)
      requireLab(!hasLock.get()||!db.prepare('SELECT 1 FROM recovery_lock').get(),503)
      db.prepare('DELETE FROM lab_stations WHERE expires<=?').run(at)
      db.prepare("DELETE FROM lab_attempts WHERE status='checking' AND started<=?").run(at-20*minute)
      const result=work(at)
      db.exec('COMMIT')
      return result
    }finally{if(db.isTransaction)db.exec('ROLLBACK')}
  }
  function unlink(pair){
    db.prepare("DELETE FROM lab_attempts WHERE pair=? AND status='checking'").run(pair)
    db.prepare('DELETE FROM lab_stations WHERE pair=?').run(pair)
    return {state:'off'}
  }
  function describe(row,key){
    const {state,pair,expires}=row
    if(state==='waiting')return {state,expires,code:userCode(key,pair)}
    return {state,pair,expires,profile:profileKey(owner.get(row.user)).slice(0,5)}
  }
  function device(action,body){
    requireLab(Object.hasOwn(fields,action),404)
    shape(body,['key',...fields[action]])
    const {key}=body
    requireLab(token(key),401)
    const device=digest(key)
    return transaction(at=>{
      let row=deviceByKey.get(device)
      if(action==='start'&&!row){
        requireLab(db.prepare("SELECT count(*) n FROM lab_stations WHERE state='waiting'").get().n<150,429)
        const pair=randomUUID(),code=digest(userCode(key,pair))
        db.prepare("INSERT INTO lab_stations VALUES(?,?,?,NULL,'waiting',?,?)")
          .run(pair,device,code,at,at+10*minute)
        row=deviceByKey.get(device)
      }
      requireLab(row&&row.created<=at,401)
      if(action==='unlink')return unlink(row.pair)
      if(action==='refresh'||action==='start')return describe(row,key)
      if(action==='confirm'){
        requireLab(row.state==='confirm'&&row.pair===body.pair)
        db.prepare("UPDATE lab_stations SET state='active',expires=? WHERE pair=?").run(at+12*60*minute,row.pair)
        return describe(deviceByKey.get(device),key)
      }
      requireLab(row.state==='active',403)
      const {user,pair}=row
      if(action==='begin'){
        const task=byId.get(body.id)
        requireLab(task&&task.n===body.n&&checkAction(task)===body.action,400)
        requireLab(task.no<=4||access(user)===true,403)
        const ticket=randomBytes(32).toString('base64url')
        // Only one VM action can run at a time in this agent. Beginning a
        // new check cancels delivery by any earlier unfinished attempt.
        db.prepare("DELETE FROM lab_attempts WHERE pair=? AND status='checking'").run(pair)
        db.prepare(`INSERT INTO lab_attempts(attempt,user,pair,ticket,lesson,n,action,started,status)
          VALUES(?,?,?,?,?,?,?,?,'checking')`).run(randomUUID(),user,pair,digest(ticket),task.id,task.n,body.action,at)
        return {ticket}
      }
      requireLab(token(body.ticket),400)
      const job=db.prepare("SELECT * FROM lab_attempts WHERE ticket=? AND user=? AND pair=? AND status='checking'")
        .get(digest(body.ticket),user,pair)
      requireLab(job&&job.started<=at&&at<job.started+20*minute)
      const task=byId.get(job.lesson)
      requireLab(task&&task.n===job.n&&checkAction(task)===job.action)
      requireLab(task.no<=4||access(user)===true,403)
      const keys=Object.keys(task.checks),passed=body.passed
      requireLab(Array.isArray(passed)&&new Set(passed).size===passed.length&&passed.every(k=>keys.includes(k)),400)
      const status=passed.length===keys.length?'review':'partial'
      db.prepare("UPDATE lab_attempts SET ticket=NULL,submitted=?,passed=?,status=? WHERE attempt=?")
        .run(at,JSON.stringify(keys.filter(k=>passed.includes(k))),status,job.attempt)
      return {status}
    })
  }
  function summary(user){
    const station=paired.get(user)
    const byLesson=new Map()
    for(const entry of posted.iterate(user)){
      const task=byId.get(entry.lesson)
      if(!task||task.n!==entry.n)continue
      const old=byLesson.get(entry.lesson)
      if(old){if(credited(entry))old.credited=true;continue}
      const {attempt,lesson:id,n,submitted}=entry
      const stale=entry.status==='confirmed'&&!credited(entry)||entry.status==='review'&&!matchesTask(entry)
      const status=stale?'outdated':entry.status
      byLesson.set(id,{attempt,id,n,no:task.no,status,submitted,credited:!!credited(entry),
        passed:JSON.parse(entry.passed).length,total:Object.keys(task.checks).length})
    }
    return {station:station?describe(station):null,works:[...byLesson.values()],outcome:outcome(user)}
  }
  function student(user,action,body={}){
    requireLab(Number.isSafeInteger(user)&&user>0&&owner.get(user),401)
    return transaction(at=>{
      if(action==='pair'){
        shape(body,['code'])
        for(const [id,rate] of trials)if(rate.until<=at)trials.delete(id)
        const rate=trials.get(user)||{n:0,until:at+10*minute}
        trials.set(user,rate)
        requireLab(++rate.n<=5,429)
        requireLab(typeof body.code==='string'&&/^[A-Z2-9]{8}$/.test(body.code),400)
        requireLab(!paired.get(user))
        const bind=db.prepare("UPDATE lab_stations SET user=?,code=NULL,state='confirm' WHERE code=? AND state='waiting' AND created<=?")
        requireLab(bind.run(user,digest(body.code),at).changes===1)
        trials.delete(user)
      }else if(action==='unlink'){
        shape(body,['pair'])
        const row=paired.get(user)
        requireLab(row&&row.pair===body.pair)
        unlink(row.pair)
      }else{
        requireLab(action==='read',404)
        shape(body,[])
      }
      return summary(user)
    })
  }
  const operator=Object.freeze({
    confirm(profile,attempt,reference){
      requireLab(typeof reference==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,62}$/.test(reference),400)
      return transaction(at=>{
        const job=db.prepare('SELECT * FROM lab_attempts WHERE attempt=?').get(attempt)
        requireLab(job&&job.status==='review'&&job.submitted<=at&&profileKey(owner.get(job.user))===profile)
        requireLab(matchesTask(job))
        requireLab(!db.prepare('SELECT 1 FROM lab_attempts WHERE reference=?').get(reference))
        db.prepare("UPDATE lab_attempts SET status='confirmed',confirmed=?,reference=? WHERE attempt=?").run(at,reference,attempt)
        return true
      })
    }
  })
  // Called in the same SQLite transaction as the web sessions. Even if the
  // workstation was just renewed the account has asked to close all devices.
  function disconnect(user){
    const row=paired.get(user)
    if(row)unlink(row.pair)
  }
  return {device,student,operator,disconnect}
}
