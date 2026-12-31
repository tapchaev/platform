// Offline only. Keep both stores closed to writers throughout recovery.
// The last known-good registration database must be verified independently.
// A merchant's ledger alone cannot detect an email attached after the copy.
export async function restoreAccounts({db,latest,orders}){
  if(!db?.prepare('SELECT id FROM recovery_lock').get())throw Error('restore lock required')
  const mismatch=()=>{throw Error('account links differ')}
  if(!latest||db===latest||db.location?.()&&db.location()===latest.location?.())mismatch()
  const bindings=base=>base.prepare(
    'SELECT e.identity,e.user,u.who,u.created FROM email_links e LEFT JOIN users u ON e.user=u.id ORDER BY e.identity'
  ).iterate()
  const reference=bindings(latest)
  try{
    for(const row of bindings(db)){
      const other=reference.next().value
      if(!other||!row.who||row.identity!==other.identity||row.user!==other.user||
        row.who!==other.who||row.created!==other.created)mismatch()
    }
    if(!reference.next().done)mismatch()
  }finally{reference.return?.()}
  await orders.resumeAfterRestore()
  if(db.prepare('SELECT id FROM recovery_lock').get())throw Error('restore lock remains')
}
