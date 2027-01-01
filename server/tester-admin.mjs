// Local operator only. No listener, sign-in settings or bulk approval.
import {existsSync,lstatSync} from 'node:fs'
import {isAbsolute,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {tasks} from '../lab/practice-only/desktop/tasks.mjs'
import {profileKey} from './accounts.mjs'
import {requireTesterStorage} from './testers.mjs'
import {createLabAccount} from './lab-account.mjs'

const campaign='pilot-2027',limit=5
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const usage='Укажи status, pause, resume, review или confirm --attempt UUID --profile МЕТКА --work НОМЕР --reference ID --vm-checked. Для другой базы добавь --db /абсолютный/путь.'
const denied='Заявка не подтверждена. Сверь метку, номер работы и запись независимой проверки ВМ. Обнови очередь.'
const unavailable='База пилота недоступна или требует восстановления. Проверь состояние службы.'
class OperatorError extends Error{}
function ensure(ok,message=unavailable){
  if(!ok)throw new OperatorError(message)
}
function options(argv){
  const [action,...args]=argv
  ensure(['status','pause','resume','review','confirm'].includes(action),usage)
  const allowed=['--db']
  if(action==='confirm')allowed.push('--attempt','--profile','--work','--reference','--vm-checked')
  const seen=new Map()
  for(let i=0;i<args.length;i++){
    const name=args[i]
    ensure(allowed.includes(name)&&!seen.has(name),usage)
    const value=name==='--vm-checked'?true:args[++i]
    ensure(value,usage)
    seen.set(name,value)
  }
  const file=seen.get('--db')??'/data/accounts.db'
  ensure(isAbsolute(file),usage)
  if(action!=='confirm')return {action,file}
  ensure(allowed.slice(1).every(name=>seen.has(name)),usage)
  const attempt=seen.get('--attempt'),profile=seen.get('--profile')
  const work=seen.get('--work'),reference=seen.get('--reference')
  const task=tasks.find(t=>String(t.no)===work)
  ensure(uuid.test(attempt)&&/^[A-Za-z0-9_-]{5}$/.test(profile)&&task,usage)
  // The reference is an existing entry in an independent review log. Do not
  // accept an attempt ID, a profile label, a device token or a personal key.
  ensure(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,62}$/.test(reference)&&
    reference.toLowerCase()!==profile.toLowerCase()&&
    !/^(?:CO-|[A-Za-z0-9_-]{43}$|[A-Z2-9]{8}$)/i.test(reference),denied)
  return {action,file,attempt,profile,task,reference}
}

function cohort(db){
  requireTesterStorage(db)
  // createLabAccount must find a complete installation. A maintenance
  // command may not create tables or indexes on a damaged pilot database.
  const schema=db.prepare(`SELECT count(*) n FROM sqlite_schema WHERE
    (type='table' AND name IN ('lab_stations','lab_attempts','progress')) OR
    (type='index' AND name IN ('lab_history','lab_pending','lab_expiry'))`).get()
  ensure(schema.n===6)
  const counts=db.prepare('SELECT campaign,issued,paused,generation FROM tester_counts').all()
  ensure(counts.length===1&&counts[0].campaign===campaign)
  const {issued,paused,generation}=counts[0]
  ensure((paused===0||paused===1)&&Number.isSafeInteger(generation)&&generation>=0)
  const {grants,active}=db.prepare('SELECT count(*) grants,count(*) FILTER (WHERE revoked IS NULL) active FROM tester_grants').get()
  ensure(Number.isSafeInteger(issued)&&grants<=issued&&issued<=limit)
  const hasLock=db.prepare("SELECT 1 FROM sqlite_schema WHERE name='recovery_lock' AND type='table'").get()
  const locked=!!hasLock&&!!db.prepare('SELECT 1 FROM recovery_lock').get()
  return {limit,issued,remaining:limit-issued,active,full:issued===limit,locked,paused:!!paused}
}

// See matchesTask in lab-account.mjs. Never turn partial, obsolete or
// revoked attempts into work for an operator. The student sees task.no.
function* pending(db,{action:command,attempt}){
  const withProfile=command!=='status'
  const sql=`SELECT a.attempt,a.lesson,a.n,a.action,a.passed,a.submitted${withProfile?',u.who,u.created':''}
    FROM lab_attempts a JOIN users u ON u.id=a.user JOIN tester_grants g ON g.user=a.user
    WHERE a.status='review' AND a.ticket IS NULL AND a.reference IS NULL AND a.confirmed IS NULL
      AND a.submitted>=a.started AND g.campaign=? AND g.revoked IS NULL`
  const rows=attempt?db.prepare(sql+' AND a.attempt=?').iterate(campaign,attempt):
    db.prepare(sql+' ORDER BY a.submitted,a.attempt').iterate(campaign)
  for(const row of rows){
    const task=tasks.find(t=>t.id===row.lesson&&t.n===row.n)
    if(!task||!uuid.test(row.attempt))continue
    const action=task.restartCheck?(task.n===49?'verify-shop':'verify-restart'):'check'
    if(action!==row.action||JSON.stringify(Object.keys(task.checks))!==row.passed)continue
    yield {attempt:row.attempt,work:task.no,submitted:row.submitted,fullProfile:withProfile?profileKey(row):undefined}
  }
}
function inspect(file,command){
  // A read-only SQLite handle may create WAL sidecars for a stopped service.
  // Read a quiescent file immutably, never ignore a live WAL. Reject a change
  // of the file or a start of the service during this offline read.
  const companions=()=>['-wal','-shm','-journal'].some(s=>existsSync(file+s))
  const before=lstatSync(file,{bigint:true})
  ensure(before.isFile()&&before.size>0n)
  const offline=!companions()
  const path=offline?pathToFileURL(file).href+'?mode=ro&immutable=1':file
  const db=new DatabaseSync(path,{readOnly:true})
  let result
  try{
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN')
    const summary=cohort(db)
    if(command.action==='status'){
      let count=0
      for(const row of pending(db,command))count++
      result={...summary,pending:count}
    }else if(command.action==='pause'||command.action==='resume'){
      ensure(!summary.locked)
    }else if(command.action==='review'){
      result=Array.from(pending(db,command),({attempt,work,fullProfile,submitted})=>({
        attempt,work,profile:fullProfile.slice(0,5),submitted:new Date(submitted).toISOString()
      }))
    }else{
      ensure(!summary.locked)
      const [job]=Array.from(pending(db,command))
      ensure(job&&job.work===command.task.no&&job.fullProfile.slice(0,5)===command.profile,denied)
      const active=db.prepare(`SELECT who,created FROM users u JOIN tester_grants g ON g.user=u.id
        WHERE g.campaign=? AND g.revoked IS NULL`).all(campaign)
      ensure(active.filter(user=>profileKey(user).slice(0,5)===command.profile).length===1,denied)
      ensure(!db.prepare(`SELECT 1 FROM lab_attempts WHERE lower(reference)=lower(?)
        OR lower(attempt)=lower(?)`).get(command.reference,command.reference),denied)
      result=job.fullProfile
    }
  }finally{db.close()}
  if(offline){
    const after=lstatSync(file,{bigint:true})
    ensure(!companions()&&['dev','ino','size','mtimeNs','ctimeNs'].every(k=>before[k]===after[k]))
  }
  return result
}

function enrollment({file,action}){
  const paused=action==='pause'
  const db=new DatabaseSync(pathToFileURL(file).href+'?mode=rw')
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
    const state=cohort(db)
    ensure(!state.locked&&db.prepare('PRAGMA journal_mode').get().journal_mode==='wal'&&
      db.prepare('PRAGMA user_version').get().user_version===1)
    if(paused!==state.paused){
      ensure(db.prepare('UPDATE tester_counts SET paused=?,generation=generation+1 WHERE campaign=?')
        .run(Number(paused),campaign).changes===1)
      const after=cohort(db)
      ensure(after.paused===paused&&after.issued===state.issued&&!after.locked)
    }
    db.exec('COMMIT')
    return {paused}
  }finally{db.close()}
}

function confirm({file,task,reference,attempt},fullProfile){
  // mode=rw refuses to create a missing database. Never run openBase or a
  // credential migration in the operator process.
  const db=new DatabaseSync(pathToFileURL(file).href+'?mode=rw')
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON')
    ensure(!cohort(db).locked&&db.prepare('PRAGMA journal_mode').get().journal_mode==='wal'&&
      db.prepare('PRAGMA user_version').get().user_version===1)
    // The operator API checks the full profile, attempt, current rubric and
    // reference inside BEGIN IMMEDIATE. Check the grant and work inside the
    // very same transaction too. The temporary guard lives on this handle.
    db.exec(`CREATE TEMP TRIGGER pilot_verify_work BEFORE UPDATE OF status ON main.lab_attempts
      WHEN NEW.status='confirmed' AND (OLD.n<>${task.n} OR OLD.lesson<>${task.id}
        OR NOT EXISTS(SELECT 1 FROM tester_grants WHERE user=OLD.user AND campaign='${campaign}' AND revoked IS NULL)
        OR EXISTS(SELECT 1 FROM lab_attempts WHERE lower(reference)=lower(NEW.reference)
          OR lower(attempt)=lower(NEW.reference)))
      BEGIN SELECT RAISE(ABORT,'invalid review'); END`)
    const lab=createLabAccount({db})
    ensure(lab.operator.confirm(fullProfile,attempt,reference)===true,denied)
    return {confirmed:true,attempt,work:task.no}
  }finally{db.close()}
}

export function runTesterAdmin(argv){
  const command=options(argv)
  try{
    const result=inspect(command.file,command)
    if(command.action==='pause'||command.action==='resume')return enrollment(command)
    return command.action==='confirm'?confirm(command,result):result
  }catch(error){
    if(error instanceof OperatorError)throw error
    throw new OperatorError(error?.status===409?denied:unavailable)
  }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(runTesterAdmin(process.argv.slice(2))))}
  catch(error){
    console.error(error instanceof OperatorError?error.message:unavailable)
    process.exitCode=1
  }
}
