import {statSync} from 'node:fs'
import {requireStudentSnapshot,requireStudentStorage} from './student-store.mjs'
import {requireTesterStorage} from './testers.mjs'

// Stream ordered rows so progress files are never collected in memory.
// Only report the name of the mismatched record set, not any user data.
function compare(db,latest,name,query){
  const mismatch=()=>{throw Error(name+' differ')}
  const reference=latest.prepare(query).iterate()
  try{
    for(const row of db.prepare(query).iterate()){
      const other=reference.next().value
      if(!other||Object.keys(row).some(key=>row[key]!==other[key]))mismatch()
    }
    if(!reference.next().done)mismatch()
  }finally{reference.return?.()}
}
function sameFile(a,b){
  const left=a.location(),right=b.location()
  if(!left||!right)return false // independent in-memory stores
  const first=statSync(left,{bigint:true}),second=statSync(right,{bigint:true})
  return first.dev===second.dev&&first.ino===second.ino
}

// The provider can attest a completed refund, never a request that has not
// reached it. Reconcile under the same transaction that releases the lock.
function refundRequests(db,latest){
  const completed=latest.prepare('SELECT * FROM refunds WHERE refundedAt IS NOT NULL')
  const current=db.prepare('SELECT refund,refundedAt FROM refunds WHERE sale=?')
  const keep=db.prepare("UPDATE refunds SET request=?,requested=? WHERE sale=? AND request='external:'||refund")
  for(const entry of completed.iterate()){
    const saved=current.get(entry.sale)
    if(!saved||!entry.refund||saved.refund!==entry.refund||saved.refundedAt!==entry.refundedAt)
      throw Error('confirmed refunds differ')
    // A snapshot taken before the request can only learn this refund from
    // the ledger. Preserve the verified source's original key and timestamp.
    if(!entry.request.startsWith('external:'))keep.run(entry.request,entry.requested,entry.sale)
  }
  compare(db,latest,'refund requests',
    "SELECT sale,request,requested FROM refunds WHERE request NOT GLOB 'external:*' ORDER BY sale")
}

function compareProfiles(db,latest){
  if(!db?.prepare('SELECT id FROM recovery_lock').get())throw Error('restore lock required')
  if(!latest||db===latest||sameFile(db,latest))throw Error('account links differ')
  for(const base of [db,latest]){
    if(base.prepare('PRAGMA foreign_key_check').get())throw Error('account links differ')
  }
  compare(db,latest,'account links',
    'SELECT e.identity,e.user,u.who,u.created FROM email_links e JOIN users u ON e.user=u.id ORDER BY e.identity')
  compare(db,latest,'users','SELECT id,who,created,seen FROM users ORDER BY id')
  compare(db,latest,'consents','SELECT user,version,digest,accepted FROM consents ORDER BY user,version,digest')
  compare(db,latest,'progress','SELECT user,version,changed,data FROM progress ORDER BY user')
  // Compare immutable ownership and accepted terms. The provider may know
  // about later captures or refunds, so keep payment state in the ledger pass.
  const has=(base,name)=>base.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name)
  if(has(db,'tester_counts')||has(latest,'tester_counts')||has(db,'tester_grants')||has(latest,'tester_grants')){
    if(![db,latest].every(base=>has(base,'tester_counts')&&has(base,'tester_grants')))throw Error('tester grants differ')
    compare(db,latest,'tester grants','SELECT user,campaign,granted,revoked FROM tester_grants ORDER BY user')
    compare(db,latest,'tester counts','SELECT campaign,issued,paused,generation FROM tester_counts ORDER BY campaign')
  }
  if(has(db,'lab_attempts')||has(latest,'lab_attempts')){
    if(!has(db,'lab_attempts')||!has(latest,'lab_attempts'))throw Error('lab attempts differ')
    compare(db,latest,'lab attempts',
      "SELECT attempt,user,pair,lesson,n,action,started,submitted,passed,status,confirmed,reference FROM lab_attempts WHERE status<>'checking' ORDER BY attempt")
    // Neither an old station credential nor an unfinished VM check may
    // survive recovery. Preserve the completed records and their ownership.
    db.exec("DELETE FROM lab_stations; DELETE FROM lab_attempts WHERE status='checking'")
  }
  if(has(db,'past_lessons')||has(latest,'past_lessons')){
    if(!has(db,'past_lessons')||!has(latest,'past_lessons'))throw Error('past lessons differ')
    compare(db,latest,'past lessons','SELECT user,track,lesson,reference,approved,revoked FROM past_lessons ORDER BY user,track,lesson')
  }
  return has
}

// Offline only. Keep both stores closed to writers throughout recovery.
// Verify the reference independently and run this check before the first
// login or profile expiry. A merchant ledger cannot recover these records.
export async function restoreAccounts({db,latest,orders}){
  const has=compareProfiles(db,latest)
  if(has(db,'orders')||has(latest,'orders')){
    const linked=base=>base.prepare('PRAGMA table_info(orders)').all().some(col=>col.name==='previous')
    if(linked(db)!==linked(latest))throw Error('orders differ')
    compare(db,latest,'orders','SELECT id,user,product,snapshot,merchant,created,attempt'+(linked(db)?',previous':'')+' FROM orders ORDER BY id')
  }
  if(has(db,'order_acceptances')||has(latest,'order_acceptances'))
    compare(db,latest,'order acceptances','SELECT sale,digest,accepted FROM order_acceptances ORDER BY sale')
  const refunds=has(db,'refunds')||has(latest,'refunds')
  await orders.resumeAfterRestore(refunds?()=>refundRequests(db,latest):undefined)
  if(db.prepare('SELECT id FROM recovery_lock').get())throw Error('restore lock remains')
}

// The pilot has no merchant. Never allow this routine to unlock a database
// with purchases, other kinds of identities or unknown enrollment history.
export function restoreTesters({db,latest}){
  db.exec('BEGIN IMMEDIATE')
  try{
    compareProfiles(db,latest)
    for(const base of [db,latest]){
      requireTesterStorage(base)
      if(base.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('tester database required')
    }
    db.exec('DELETE FROM sessions; DELETE FROM logins; DELETE FROM recovery_lock; COMMIT')
  }finally{if(db.isTransaction)db.exec('ROLLBACK')}
}

// Offline only. Open the locked copy with openBase to restore WAL mode first.
// The operator supplies an independently verified, current read-only reference.
export function restoreStudents({db,latest,pepper,client}){
  if(!latest||db===latest||sameFile(db,latest))throw Error('Independent student reference required')
  const config={pepper,client}
  latest.exec('BEGIN')
  try{
    db.exec('BEGIN IMMEDIATE')
    try{
      requireStudentSnapshot(db,config)
      requireStudentStorage(latest,config)
      for(const base of [db,latest]){
        if(base.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Invalid student database')
      }
      compare(db,latest,'student identity settings','SELECT id,client,proof FROM student_store ORDER BY id')
      compareProfiles(db,latest)
      db.exec('DELETE FROM sessions; DELETE FROM logins; DELETE FROM recovery_lock; COMMIT')
    }finally{if(db.isTransaction)db.exec('ROLLBACK')}
  }finally{latest.exec('ROLLBACK')}
}
